// ============================================================
// SPLITFINITY WORKER — RECEIPT SCANNING
// A port of server.py's /parse and /parse_multi: the same
// prompt, schema, normalisation and merge rules, calling the
// Gemini REST API with fetch.
//
// CPU budget (Workers Free: 10 ms per request). Receipt photos
// arrive as multi-megabyte base64 strings inside JSON. Parsing
// that JSON, re-validating the base64 and serialising it again
// would cost several ms per MB, so the image data is never
// parsed or decoded here:
//   • the body is read as bytes;
//   • each "image_b64" string is located with native byte
//     searches and checked to contain no escape sequences;
//   • the small remainder (with the images replaced by
//     placeholders) is validated with the normal JSON parser;
//   • the image's first bytes are decoded to check its real
//     file type;
//   • the untouched base64 bytes are spliced straight into the
//     Gemini request body.
// Nothing is stored; uploads exist only for the request.
// ============================================================

export const MAX_REQUEST_BYTES = 16 * 1024 * 1024;   // same as server.py
export const MAX_IMAGES = 8;

const PROMPT =
  'You are a receipt parser. Look at this receipt and extract every purchased item.\n' +
  'Return ONLY a JSON object matching the provided schema.\n\n' +
  'Rules:\n' +
  '- Human-readable item names (Green Grapes not GRN GRPS)\n' +
  '- price = TOTAL line price (unit price × qty, after discounts)\n' +
  '- qty = quantity of that item (default 1 if not shown)\n' +
  '- discount = total savings/instant savings shown on receipt (informational)\n' +
  '- Do NOT include subtotal/total/tax/tip rows as items\n' +
  '- Round all numbers to 2 decimals\n' +
  '- Use 0 for unknown numeric values, 1 for unknown qty\n';

const RECEIPT_SCHEMA = {
  type: 'object',
  properties: {
    store: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          price: { type: 'number' },
          qty: { type: 'number' }
        },
        required: ['name', 'price', 'qty'],
        additionalProperties: false
      }
    },
    tax: { type: 'number' },
    discount: { type: 'number' },
    tip: { type: 'number' },
    total: { type: 'number' }
  },
  required: ['store', 'items', 'tax', 'discount', 'tip', 'total'],
  additionalProperties: false
};

const GENERATION_CONFIG = {
  responseMimeType: 'application/json',
  responseJsonSchema: RECEIPT_SCHEMA,
  temperature: 0.2
};


// ── Errors shown to the user (never internal details) ──────────

export class ScanError extends Error {
  constructor(status, message, code = 'scan_error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const bad = message => new ScanError(400, message, 'bad_request');


// ── Normalisation (identical rules to server.py) ───────────────

export function clampMoney(x) {
  const v = typeof x === 'number' ? x : Number(x);
  if (!Number.isFinite(v) || v < 0) return 0;
  return Math.round((v + 1e-9) * 100) / 100;
}

const SKIP_WORDS = ['SUBTOTAL', 'TOTAL', 'TAX', 'TIP', 'CHANGE', 'BALANCE DUE'];

export function normalizeReceipt(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) {
    throw new ScanError(502, 'The receipt could not be understood. Try again or add the items manually.', 'model_output');
  }

  const out = {
    store: String(d.store || '').trim() || 'Receipt',
    items: [],
    tax: clampMoney(d.tax ?? 0),
    discount: clampMoney(d.discount ?? 0),
    tip: clampMoney(d.tip ?? 0),
    total: clampMoney(d.total ?? 0)
  };

  const items = Array.isArray(d.items) ? d.items : [];

  for (const it of items) {
    if (!it || typeof it !== 'object' || Array.isArray(it)) continue;

    const name = String(it.name || '').trim();
    if (!name) continue;

    const upper = name.toUpperCase();
    if (SKIP_WORDS.some(k => upper.includes(k))) continue;

    const q = Math.trunc(Number(it.qty ?? 1) || 1);

    out.items.push({
      name,
      price: clampMoney(it.price ?? 0),
      qty: Math.max(1, Number.isFinite(q) ? q : 1)
    });
  }

  return out;
}

export function mergeReceipts(receipts) {
  const merged = { store: 'Receipt', items: [], tax: 0, discount: 0, tip: 0, total: 0 };

  for (const r of receipts) {
    if (r.store && merged.store === 'Receipt') merged.store = r.store;
    merged.items.push(...(r.items || []));

    for (const k of ['tax', 'discount', 'tip', 'total']) {
      const v = clampMoney(r[k] ?? 0);
      if (v > 0) merged[k] = v;
    }
  }

  for (const k of ['tax', 'discount', 'tip', 'total']) merged[k] = clampMoney(merged[k]);

  return merged;
}


// ── Request body: images located without parsing them ──────────

const enc = new TextEncoder();
const dec = new TextDecoder();
const KEY = enc.encode('"image_b64"');
const QUOTE = 0x22;
const BACKSLASH = 0x5c;
const WS = new Set([0x20, 0x09, 0x0a, 0x0d]);

function findKey(bytes, from) {
  let i = from;

  while ((i = bytes.indexOf(QUOTE, i)) !== -1) {
    let match = i + KEY.length <= bytes.length && bytes[i - 1] !== BACKSLASH;

    for (let k = 1; match && k < KEY.length; k++) {
      if (bytes[i + k] !== KEY[k]) match = false;
    }

    if (match) return i;
    i++;
  }

  return -1;
}

// Position of the first quote or backslash at or after `from`
// (-1 if none). This is the only pass over the image data, so it
// reads four bytes at a time: TypedArray.indexOf is a plain byte
// loop in V8, too slow for the free plan's 10 ms CPU budget.
const HI = 0x80808080;
const LO = 0x01010101;
const Q4 = 0x22222222;
const B4 = 0x5c5c5c5c;

function stringEnd(bytes, from) {
  let i = from;
  const n = bytes.length;
  const abs = bytes.byteOffset;

  while (i < n && (abs + i) % 4 !== 0) {
    if (bytes[i] === QUOTE || bytes[i] === BACKSLASH) return i;
    i++;
  }

  const words = new Uint32Array(bytes.buffer, abs + i, (n - i) >>> 2);
  const count = words.length;
  let k = 0;

  for (; k < count; k++) {
    const v = words[k];
    const q = v ^ Q4;
    const b = v ^ B4;
    // Non-zero when any byte of q or b is zero, i.e. any byte of
    // v is a quote or backslash.
    if ((((q - LO) & ~q) | ((b - LO) & ~b)) & HI) break;
  }

  for (i += k * 4; i < n; i++) {
    if (bytes[i] === QUOTE || bytes[i] === BACKSLASH) return i;
  }

  return -1;
}

/**
 * Splits a JSON request body into a small skeleton (validated
 * with JSON.parse) and the raw base64 image segments, which are
 * kept as byte views and never copied or decoded.
 */
export function splitBody(bytes) {
  const parts = [];
  const segments = [];
  let last = 0;
  let pos = 0;
  let i;

  while ((i = findKey(bytes, pos)) !== -1) {
    let j = i + KEY.length;
    while (WS.has(bytes[j])) j++;
    if (bytes[j] !== 0x3a) { pos = i + 1; continue; }   // not a key (no colon)
    j++;
    while (WS.has(bytes[j])) j++;
    if (bytes[j] !== QUOTE) throw bad('image_b64 must be a string');

    const start = j + 1;
    const end = stringEnd(bytes, start);
    if (end === -1) throw bad('Invalid JSON body');
    if (bytes[end] !== QUOTE) throw bad('Invalid image data');   // escape sequence in base64

    const seg = bytes.subarray(start, end);

    parts.push(dec.decode(bytes.subarray(last, start)), `#${segments.length}`);
    segments.push(seg);
    last = end;
    pos = end + 1;
  }

  parts.push(dec.decode(bytes.subarray(last)));

  let skeleton;
  try {
    skeleton = JSON.parse(parts.join(''));
  } catch {
    throw bad('Invalid JSON body');
  }

  if (!skeleton || typeof skeleton !== 'object' || Array.isArray(skeleton)) throw bad('Invalid JSON body');

  return { skeleton, segments };
}

function segmentFor(value, segments) {
  if (typeof value !== 'string' || !/^#\d+$/.test(value)) return null;
  return segments[Number(value.slice(1))] || null;
}


// ── File type: decided from the bytes, not the label ───────────

export const ALLOWED_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'
]);

const HEIF_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1']);

export function sniffType(seg) {
  if (seg.length < 16 || seg.length % 4 !== 0) return null;

  let head;
  try {
    head = atob(dec.decode(seg.subarray(0, 24)));
  } catch {
    return null;
  }

  const b = i => head.charCodeAt(i);

  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'image/jpeg';
  if (head.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') return 'image/webp';
  if (head.startsWith('%PDF-')) return 'application/pdf';
  if (head.slice(4, 8) === 'ftyp') {
    const brand = head.slice(8, 12);
    if (HEIF_BRANDS.has(brand)) return brand === 'mif1' || brand === 'msf1' ? 'image/heif' : 'image/heic';
  }

  return null;
}

function checkImage(seg, declared) {
  const label = typeof declared === 'string' && declared ? declared.toLowerCase() : 'image/jpeg';
  const actual = sniffType(seg);

  if (!actual || !ALLOWED_TYPES.has(actual)) {
    throw new ScanError(415, 'Unsupported file. Use a JPG, PNG, WEBP or HEIC photo, or a PDF.', 'unsupported_type');
  }

  // Browsers sometimes mislabel photos (e.g. HEIC reported as
  // JPEG after conversion); the bytes decide. HEIC vs HEIF is
  // the same container, so either label is accepted.
  return label === 'image/heif' && actual === 'image/heic' ? 'image/heif' : actual;
}


// ── Gemini REST call ───────────────────────────────────────────

const DEFAULT_API_BASE = 'https://generativelanguage.googleapis.com';

function geminiBody(mimeType, seg) {
  const head = enc.encode(
    `{"contents":[{"role":"user","parts":[{"inlineData":{"mimeType":${JSON.stringify(mimeType)},"data":"`
  );
  const tail = enc.encode(
    `"}},{"text":${JSON.stringify(PROMPT)}}]}],"generationConfig":${JSON.stringify(GENERATION_CONFIG)}}`
  );
  // A Blob joins the parts outside the JavaScript heap: no large
  // copy or garbage collection counted against the CPU budget.
  return new Blob([head, seg, tail]);
}

function mapGeminiError(status, reason) {
  if (status === 429 || reason === 'RESOURCE_EXHAUSTED') {
    return new ScanError(429, 'The AI scanner has reached its free usage limit for now. Try again later, or add the items manually.', 'quota');
  }
  if (status === 400) {
    return new ScanError(422, 'The receipt image could not be read. Try a clearer photo, or add the items manually.', 'unreadable');
  }
  if (status === 401 || status === 403) {
    return new ScanError(503, 'Receipt scanning is not configured correctly (API key). Ask the app owner to check it.', 'config');
  }
  if (status === 404) {
    return new ScanError(503, 'Receipt scanning is not configured correctly (model). Ask the app owner to check GEMINI_MODEL.', 'config');
  }
  return new ScanError(503, 'The AI scanner is busy right now. Please try again in a moment.', 'upstream');
}

export async function parseWithGemini(env, seg, mimeType, fetchImpl = fetch) {
  const base = (env.GEMINI_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '');
  const model = env.GEMINI_MODEL || 'gemini-3-flash-preview';

  let res;
  try {
    res = await fetchImpl(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: geminiBody(mimeType, seg),
      signal: AbortSignal.timeout(Number(env.GEMINI_TIMEOUT_MS) || 90000)
    });
  } catch (e) {
    throw new ScanError(504, 'Could not reach the AI scanner. Check your connection and try again.', 'upstream');
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }

  if (!res.ok) {
    throw mapGeminiError(res.status, json && json.error && json.error.status);
  }

  const parts = json?.candidates?.[0]?.content?.parts || [];
  const text = parts.filter(p => typeof p.text === 'string' && !p.thought).map(p => p.text).join('').trim();

  if (!text) {
    throw new ScanError(502, 'The receipt could not be read. Try a clearer photo, or add the items manually.', 'empty');
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ScanError(502, 'The receipt could not be understood. Try again or add the items manually.', 'model_output');
  }

  return normalizeReceipt(data);
}


// ── Endpoints ──────────────────────────────────────────────────

export async function handleParse(bytes, env, multi, fetchImpl = fetch) {
  const { skeleton, segments } = splitBody(bytes);

  if (!multi) {
    const seg = segmentFor(skeleton.image_b64, segments);
    if (!seg || !seg.length) throw bad('Missing image_b64');
    const type = checkImage(seg, skeleton.media_type);
    return parseWithGemini(env, seg, type, fetchImpl);
  }

  const images = skeleton.images;
  if (!Array.isArray(images) || !images.length) throw bad('Missing images[]');
  if (images.length > MAX_IMAGES) throw bad(`Too many images (maximum ${MAX_IMAGES} per receipt).`);

  // Validate every image before calling the model for any.
  const jobs = [];
  for (const item of images) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const seg = segmentFor(item.image_b64, segments);
    if (!seg || !seg.length) continue;
    jobs.push([seg, checkImage(seg, item.media_type)]);
  }

  if (!jobs.length) throw bad('No valid images in images[]');

  // One at a time, like server.py: gentler on the free tier's
  // per-minute model limits.
  const receipts = [];
  for (const [seg, type] of jobs) receipts.push(await parseWithGemini(env, seg, type, fetchImpl));

  return mergeReceipts(receipts);
}
