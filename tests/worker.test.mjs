// ============================================================
// SPLITFINITY — CLOUDFLARE WORKER TESTS (node --test)
// Gemini and the static asset store are mocked: no network, no
// API key, no Cloudflare account needed.
//   node --test tests/worker.test.mjs
// ============================================================

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, test } from 'node:test';

import worker from '../worker/index.js';
import { _resetMemoryLimiter, issueToken, readToken } from '../worker/auth.js';
import { clampMoney, mergeReceipts, normalizeReceipt, sniffType, splitBody } from '../worker/receipt.js';

// The prompt and schema exactly as server.py defines them.
const SERVER_PY = JSON.parse(execFileSync('python', ['-c',
  'import json, server; print(json.dumps({"prompt": server.PROMPT, "schema": server.RECEIPT_SCHEMA}))'
], { cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' } }).toString());

const ORIGIN = 'https://splitfinity.example.workers.dev';
const PASSWORD = 'correct horse battery';

// Minimal real file headers, base64.
const b64 = bytes => Buffer.from(bytes).toString('base64');
const JPEG = b64([0xff, 0xd8, 0xff, 0xe0, ...Array(60).fill(7)]);
const PNG = b64([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array(56).fill(1)]);
const PDF = b64([...Buffer.from('%PDF-1.7\n'), ...Array(63).fill(32)]);
const HEIC = b64([0, 0, 0, 24, ...Buffer.from('ftypheic'), ...Array(60).fill(0)]);
const EXE = b64([0x4d, 0x5a, 0x90, 0x00, ...Array(60).fill(0)]);

// ── Mocks ──────────────────────────────────────────────────────

const ASSET_TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };

function makeEnv(extra = {}) {
  return {
    APP_PASSWORD: PASSWORD,
    SESSION_SECRET: 'x'.repeat(48),
    GEMINI_API_KEY: 'test-key-not-real',
    GEMINI_MODEL: 'gemini-test-model',
    SESSION_DAYS: '30',
    ASSETS: {
      async fetch(request) {
        const path = new URL(request.url).pathname;
        const file = path === '/' ? 'index.html' : path.slice(1);
        const ext = file.split('.').pop();
        if (!ASSET_TYPES[ext]) return new Response('Not found', { status: 404 });
        return new Response(`asset:${file}`, { status: 200, headers: { 'content-type': ASSET_TYPES[ext] } });
      }
    },
    ...extra
  };
}

let geminiCalls = [];
let geminiReply = null;

function receiptReply(data) {
  return () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: 'thinking…', thought: true }, { text: JSON.stringify(data) }] } }]
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

globalThis.fetch = async (url, init) => {
  const raw = init.body instanceof Blob ? await init.body.arrayBuffer() : init.body;
  const body = Buffer.from(raw).toString('utf8');
  geminiCalls.push({ url: String(url), headers: init.headers, body: JSON.parse(body) });
  return geminiReply(url, init);
};

beforeEach(() => {
  _resetMemoryLimiter();
  geminiCalls = [];
  geminiReply = receiptReply({ store: 'Costco', items: [{ name: 'Milk', price: 3.49, qty: 2 }], tax: 0.5, discount: 0, tip: 0, total: 7.48 });
});

const call = (path, init = {}, env = makeEnv()) => worker.fetch(new Request(ORIGIN + path, init), env);

async function signIn(env = makeEnv()) {
  const res = await call('/auth/login', {
    method: 'POST',
    headers: { origin: ORIGIN, 'content-type': 'application/x-www-form-urlencoded', 'cf-connecting-ip': '203.0.113.9' },
    body: new URLSearchParams({ password: PASSWORD })
  }, env);
  const cookie = res.headers.get('set-cookie');
  return cookie.split(';')[0];
}

const scanInit = (cookie, payload, extraHeaders = {}) => ({
  method: 'POST',
  headers: { origin: ORIGIN, cookie, 'content-type': 'application/json', ...extraHeaders },
  body: typeof payload === 'string' ? payload : JSON.stringify(payload)
});


// ── Sign-in ────────────────────────────────────────────────────

describe('sign-in', () => {
  test('correct password sets a secure session cookie and redirects to the app', async () => {
    const res = await call('/auth/login', {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ password: PASSWORD })
    });
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), '/');
    const cookie = res.headers.get('set-cookie');
    assert.match(cookie, /^__Host-sf_session=[\w-]+\.[\w-]+;/);
    for (const flag of ['Path=/', 'Secure', 'HttpOnly', 'SameSite=Lax', 'Max-Age=2592000']) assert.ok(cookie.includes(flag), flag);
    assert.ok(!cookie.includes(PASSWORD));
  });

  test('JSON login body works too', async () => {
    const res = await call('/auth/login', {
      method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify({ password: PASSWORD })
    });
    assert.equal(res.headers.get('location'), '/');
  });

  test('wrong password: no cookie, back to the sign-in page', async () => {
    const res = await call('/auth/login', {
      method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/x-www-form-urlencoded' }, body: 'password=nope'
    });
    assert.equal(res.headers.get('location'), '/login?e=1');
    assert.equal(res.headers.get('set-cookie'), null);
  });

  test('cross-site login form is refused', async () => {
    const res = await call('/auth/login', {
      method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ password: PASSWORD })
    });
    assert.equal(res.headers.get('location'), '/login?e=origin');
    assert.equal(res.headers.get('set-cookie'), null);
  });

  test('login attempts are rate limited per IP (5 per minute)', async () => {
    const attempt = ip => call('/auth/login', {
      method: 'POST', headers: { origin: ORIGIN, 'cf-connecting-ip': ip, 'content-type': 'application/x-www-form-urlencoded' }, body: 'password=wrong'
    });
    for (let i = 0; i < 5; i++) assert.equal((await attempt('198.51.100.1')).headers.get('location'), '/login?e=1');
    assert.equal((await attempt('198.51.100.1')).headers.get('location'), '/login?e=rate');
    // Other people are unaffected.
    assert.equal((await attempt('198.51.100.2')).headers.get('location'), '/login?e=1');
  });

  test('a configured rate-limit binding is used when present', async () => {
    const env = makeEnv({ LOGIN_LIMITER: { limit: async () => ({ success: false }) } });
    const res = await call('/auth/login', {
      method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ password: PASSWORD })
    }, env);
    assert.equal(res.headers.get('location'), '/login?e=rate');
  });

  test('login page is public, has no scripts and a strict CSP', async () => {
    const res = await call('/login', { headers: { accept: 'text/html' } });
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.ok(text.includes('action="/auth/login"'));
    assert.ok(!/<script/i.test(text));
    assert.match(res.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
  });

  test('error codes on the login page are fixed messages (no reflection)', async () => {
    const text = await (await call('/login?e=%3Cscript%3Ealert(1)%3C/script%3E')).text();
    assert.ok(!text.includes('<script>alert'));
  });
});


// ── Sessions ───────────────────────────────────────────────────

describe('sessions', () => {
  test('tokens expire', async () => {
    const env = makeEnv({ SESSION_DAYS: '1' });
    const now = Date.now();
    const token = await issueToken(env, now);
    assert.ok(await readToken(env, token, now + 1000));
    assert.equal(await readToken(env, token, now + 86400 * 1000 + 1000), null);
  });

  test('tampered tokens are rejected', async () => {
    const env = makeEnv();
    const token = await issueToken(env);
    const [payload, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url')), exp: 9999999999 })).toString('base64url');
    assert.equal(await readToken(env, `${forged}.${sig}`), null);
    assert.equal(await readToken(env, 'garbage'), null);
  });

  test('changing the password or secret signs everyone out', async () => {
    const token = await issueToken(makeEnv());
    assert.ok(await readToken(makeEnv(), token));
    assert.equal(await readToken(makeEnv({ APP_PASSWORD: 'a different password' }), token), null);
    assert.equal(await readToken(makeEnv({ SESSION_SECRET: 'y'.repeat(48) }), token), null);
  });

  test('/auth/session reports state', async () => {
    assert.deepEqual(await (await call('/auth/session')).json(), { authenticated: false });
    const cookie = await signIn();
    const body = await (await call('/auth/session', { headers: { cookie } })).json();
    assert.equal(body.authenticated, true);
    assert.ok(body.expires > Date.now() / 1000);
  });

  test('/auth/session renews the cookie after half its lifetime (installed app)', async () => {
    const env = makeEnv();
    const old = await issueToken(env, Date.now() - 20 * 86400 * 1000);
    const res = await call('/auth/session', { headers: { cookie: `__Host-sf_session=${old}` } }, env);
    assert.equal((await res.json()).authenticated, true);
    assert.match(res.headers.get('set-cookie') || '', /__Host-sf_session=[\w-]+\.[\w-]+; .*HttpOnly/);
    assert.equal(res.headers.get('cache-control'), 'no-store');

    const fresh = await signIn(env);
    assert.equal((await call('/auth/session', { headers: { cookie: fresh } }, env)).headers.get('set-cookie'), null);

    const expired = await issueToken(env, Date.now() - 31 * 86400 * 1000);
    const gone = await call('/auth/session', { headers: { cookie: `__Host-sf_session=${expired}` } }, env);
    assert.deepEqual(await gone.json(), { authenticated: false });
    assert.equal(gone.headers.get('set-cookie'), null);
  });

  test('logout clears the cookie and all site data', async () => {
    const cookie = await signIn();
    const res = await call('/auth/logout', { method: 'POST', headers: { origin: ORIGIN, cookie, accept: 'application/json' } });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('set-cookie'), /__Host-sf_session=; .*Max-Age=0/);
    assert.equal(res.headers.get('clear-site-data'), '"cache", "cookies", "storage"');
  });

  test('logout via form redirects to the sign-in page', async () => {
    const res = await call('/auth/logout', { method: 'POST', headers: { origin: ORIGIN } });
    assert.equal(res.headers.get('location'), '/login?e=out');
  });

  test('cross-site logout is refused, GET logout is not allowed', async () => {
    assert.equal((await call('/auth/logout', { method: 'POST', headers: { origin: 'https://evil.example' } })).status, 403);
    assert.equal((await call('/auth/logout')).status, 405);
  });
});


// ── App files ──────────────────────────────────────────────────

describe('app files', () => {
  test('signed out: the app, scripts and artwork are not served', async () => {
    const page = await call('/', { headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' } });
    assert.equal(page.status, 401);
    assert.ok((await page.text()).includes('action="/auth/login"'));

    for (const path of ['/js/app.js', '/css/styles.css', '/js/vendor/jspdf.umd.min.js', '/assets/artwork/web/infinity-emblem.webp', '/index.html']) {
      const res = await call(path);
      assert.equal(res.status, 401, path);
      assert.ok(!(await res.text()).startsWith('asset:'), path);
    }
  });

  test('install files are public (manifest, icons, service worker)', async () => {
    for (const path of ['/manifest.webmanifest', '/assets/apple-touch-icon.png', '/assets/icon-192.png']) {
      assert.equal((await call(path)).status, 200, path);
    }
    const sw = await call('/sw.js');
    assert.equal(sw.headers.get('service-worker-allowed'), '/');
    assert.equal(sw.headers.get('cache-control'), 'no-cache');
  });

  test('signed in: app served privately with the app CSP', async () => {
    const cookie = await signIn();
    const page = await call('/', { headers: { cookie, accept: 'text/html' } });
    assert.equal(page.status, 200);
    assert.equal(await page.text(), 'asset:index.html');
    assert.equal(page.headers.get('cache-control'), 'private, no-cache');
    assert.match(page.headers.get('content-security-policy'), /script-src 'self' 'unsafe-inline'/);
    assert.match(page.headers.get('content-security-policy'), /connect-src 'self'/);

    const js = await call('/js/app.js', { headers: { cookie } });
    assert.equal(await js.text(), 'asset:js/app.js');
    assert.equal(js.headers.get('x-content-type-options'), 'nosniff');
  });

  test('session cookie is refreshed after half its lifetime', async () => {
    const env = makeEnv();
    const old = await issueToken(env, Date.now() - 20 * 86400 * 1000);
    const res = await call('/', { headers: { cookie: `__Host-sf_session=${old}`, accept: 'text/html' } }, env);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('set-cookie') || '', /__Host-sf_session=/);

    const fresh = await signIn(env);
    const res2 = await call('/', { headers: { cookie: fresh, accept: 'text/html' } }, env);
    assert.equal(res2.headers.get('set-cookie'), null);
  });

  test('writes to app files are refused', async () => {
    const cookie = await signIn();
    assert.equal((await call('/js/app.js', { method: 'POST', headers: { cookie } })).status, 405);
  });

  test('fails closed when the secrets are missing', async () => {
    const env = makeEnv({ APP_PASSWORD: undefined });
    const res = await call('/', { headers: { accept: 'text/html' } }, env);
    assert.equal(res.status, 503);
    assert.equal((await call('/parse', { method: 'POST' }, env)).status, 503);
    assert.equal((await call('/js/app.js', {}, env)).status, 503);
    // Too-short secrets count as missing.
    assert.equal((await call('/', {}, makeEnv({ SESSION_SECRET: 'short' }))).status, 503);
  });
});


// ── /health ────────────────────────────────────────────────────

describe('/health', () => {
  test('public answer reveals nothing', async () => {
    assert.deepEqual(await (await call('/health')).json(), { ok: true });
  });

  test('signed-in answer matches server.py fields, never the key', async () => {
    const cookie = await signIn();
    const res = await call('/health', { headers: { cookie } });
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.has_key, true);
    assert.equal(body.model, 'gemini-test-model');
    assert.ok(!JSON.stringify(body).includes('test-key-not-real'));
    assert.equal(res.headers.get('cache-control'), 'no-store');
  });
});


// ── Scanning ───────────────────────────────────────────────────

describe('/parse', () => {
  test('signed out: 401 and Gemini is not called', async () => {
    const res = await call('/parse', scanInit('', { image_b64: JPEG, media_type: 'image/jpeg' }));
    assert.equal(res.status, 401);
    assert.match((await res.json()).error, /Sign in again/);
    assert.equal(geminiCalls.length, 0);
  });

  test('one receipt: same response contract as server.py', async () => {
    const cookie = await signIn();
    const res = await call('/parse', scanInit(cookie, { image_b64: JPEG, media_type: 'image/jpeg' }));
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {
      ok: true,
      data: { store: 'Costco', items: [{ name: 'Milk', price: 3.49, qty: 2 }], tax: 0.5, discount: 0, tip: 0, total: 7.48 }
    });
    assert.equal(res.headers.get('cache-control'), 'no-store');

    // The request to Gemini: model from env, key in a header,
    // image bytes passed through unchanged, JSON schema output.
    const [g] = geminiCalls;
    assert.match(g.url, /\/v1beta\/models\/gemini-test-model:generateContent$/);
    assert.equal(g.headers['x-goog-api-key'], 'test-key-not-real');
    assert.ok(!g.url.includes('key='));
    const parts = g.body.contents[0].parts;
    assert.deepEqual(parts[0].inlineData, { mimeType: 'image/jpeg', data: JPEG });
    assert.equal(parts[1].text, SERVER_PY.prompt);
    assert.equal(g.body.generationConfig.responseMimeType, 'application/json');
    assert.deepEqual(g.body.generationConfig.responseJsonSchema, SERVER_PY.schema);
  });

  test('GEMINI_API_BASE override is honoured (local mock server)', async () => {
    const env = makeEnv({ GEMINI_API_BASE: 'http://127.0.0.1:9999/' });
    const cookie = await signIn(env);
    await call('/parse', scanInit(cookie, { image_b64: PNG, media_type: 'image/png' }), env);
    assert.ok(geminiCalls[0].url.startsWith('http://127.0.0.1:9999/v1beta/'));
  });

  test('PDF, PNG and HEIC accepted; the bytes decide the type', async () => {
    const cookie = await signIn();
    for (const [data, label, expected] of [[PDF, 'application/pdf', 'application/pdf'], [PNG, 'image/jpeg', 'image/png'], [HEIC, 'image/heic', 'image/heic'], [HEIC, 'image/heif', 'image/heif']]) {
      geminiCalls = [];
      const res = await call('/parse', scanInit(cookie, { image_b64: data, media_type: label }));
      assert.equal(res.status, 200, label);
      assert.equal(geminiCalls[0].body.contents[0].parts[0].inlineData.mimeType, expected);
    }
  });

  test('upload validation', async () => {
    const cookie = await signIn();
    const cases = [
      [{ image_b64: EXE, media_type: 'image/jpeg' }, 415],                 // not an image
      [{ image_b64: 'aGVsbG8=', media_type: 'image/png' }, 415],          // too small to be one
      [{ media_type: 'image/jpeg' }, 400],                               // missing
      [{ image_b64: 42 }, 400],                                          // wrong type
      [{ image_b64: JPEG.slice(0, 20) + '\\u0041' + JPEG.slice(20) }, 400], // escapes
      ['{"image_b64":"' + JPEG + '"', 400],                              // broken JSON
      ['[1,2]', 400],                                                    // not an object
      ['', 400]                                                          // empty
    ];
    for (const [payload, status] of cases) {
      const res = await call('/parse', scanInit(cookie, payload));
      assert.equal(res.status, status, JSON.stringify(payload).slice(0, 60));
      assert.ok((await res.json()).error);
    }
    assert.equal(geminiCalls.length, 0);
  });

  test('non-JSON content type is refused', async () => {
    const cookie = await signIn();
    const res = await call('/parse', scanInit(cookie, { image_b64: JPEG }, { 'content-type': 'text/plain' }));
    assert.equal(res.status, 415);
  });

  test('requests over 16 MB are refused before reading them', async () => {
    const cookie = await signIn();
    const res = await call('/parse', scanInit(cookie, '{}', { 'content-length': String(17 * 1024 * 1024) }));
    assert.equal(res.status, 413);
  });

  test('streamed bodies over 16 MB are cut off', async () => {
    const cookie = await signIn();
    const chunk = new Uint8Array(1024 * 1024).fill(65);
    let sent = 0;
    const body = new ReadableStream({
      pull(controller) {
        if (sent++ < 17) controller.enqueue(chunk); else controller.close();
      }
    });
    const res = await worker.fetch(new Request(ORIGIN + '/parse', {
      method: 'POST', headers: { origin: ORIGIN, cookie, 'content-type': 'application/json' }, body, duplex: 'half'
    }), makeEnv());
    assert.equal(res.status, 413);
  });

  test('cross-site scan requests are refused', async () => {
    const cookie = await signIn();
    const res = await call('/parse', scanInit(cookie, { image_b64: JPEG }, { origin: 'https://evil.example' }));
    assert.equal(res.status, 403);
    assert.equal(geminiCalls.length, 0);
  });

  test('scans are rate limited per session (10 per minute)', async () => {
    const cookie = await signIn();
    for (let i = 0; i < 10; i++) assert.equal((await call('/parse', scanInit(cookie, { image_b64: JPEG }))).status, 200);
    const res = await call('/parse', scanInit(cookie, { image_b64: JPEG }));
    assert.equal(res.status, 429);
    assert.match((await res.json()).error, /Wait a minute/);
  });

  test('missing Gemini key: clear 503', async () => {
    const env = makeEnv({ GEMINI_API_KEY: '' });
    const cookie = await signIn(env);
    const res = await call('/parse', scanInit(cookie, { image_b64: JPEG }), env);
    assert.equal(res.status, 503);
    assert.match((await res.json()).error, /not configured/);
  });

  test('Gemini errors become friendly messages', async () => {
    const cookie = await signIn();
    const cases = [
      [429, 'RESOURCE_EXHAUSTED', 429, /free usage limit/],
      [400, 'INVALID_ARGUMENT', 422, /could not be read/],
      [403, 'PERMISSION_DENIED', 503, /API key/],
      [404, 'NOT_FOUND', 503, /GEMINI_MODEL/],
      [500, 'INTERNAL', 503, /busy/]
    ];
    for (const [upstream, reason, status, message] of cases) {
      _resetMemoryLimiter();
      geminiReply = () => new Response(JSON.stringify({ error: { code: upstream, status: reason, message: 'secret details' } }), { status: upstream });
      const res = await call('/parse', scanInit(cookie, { image_b64: JPEG }));
      assert.equal(res.status, status, String(upstream));
      const { error } = await res.json();
      assert.match(error, message);
      assert.ok(!error.includes('secret details'));
    }
  });

  test('network failure and bad model output', async () => {
    const cookie = await signIn();
    geminiReply = () => { throw new TypeError('fetch failed'); };
    assert.equal((await call('/parse', scanInit(cookie, { image_b64: JPEG }))).status, 504);

    geminiReply = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'not json' }] } }] }), { status: 200 });
    assert.equal((await call('/parse', scanInit(cookie, { image_b64: JPEG }))).status, 502);

    geminiReply = () => new Response(JSON.stringify({ candidates: [] }), { status: 200 });
    assert.equal((await call('/parse', scanInit(cookie, { image_b64: JPEG }))).status, 502);
  });
});

describe('/parse_multi', () => {
  test('photos are scanned one by one and merged', async () => {
    const cookie = await signIn();
    const replies = [
      { store: 'Walmart', items: [{ name: 'Bread', price: 2.5, qty: 1 }], tax: 0, total: 0 },
      { store: '', items: [{ name: 'Eggs', price: 4, qty: 1 }, { name: 'SUBTOTAL', price: 6.5 }], tax: 0.52, total: 7.02 }
    ];
    let n = 0;
    geminiReply = () => receiptReply(replies[n++])();

    const res = await call('/parse_multi', scanInit(cookie, { images: [{ image_b64: JPEG, media_type: 'image/jpeg' }, { image_b64: PNG, media_type: 'image/png' }] }));
    assert.equal(res.status, 200);
    assert.deepEqual((await res.json()).data, {
      store: 'Walmart',
      items: [{ name: 'Bread', price: 2.5, qty: 1 }, { name: 'Eggs', price: 4, qty: 1 }],
      tax: 0.52, discount: 0, tip: 0, total: 7.02
    });
    assert.equal(geminiCalls.length, 2);
  });

  test('every photo is checked before any is sent', async () => {
    const cookie = await signIn();
    const res = await call('/parse_multi', scanInit(cookie, { images: [{ image_b64: JPEG }, { image_b64: EXE }] }));
    assert.equal(res.status, 415);
    assert.equal(geminiCalls.length, 0);
  });

  test('missing, empty and oversized lists', async () => {
    const cookie = await signIn();
    for (const [payload, status] of [[{}, 400], [{ images: [] }, 400], [{ images: [{}] }, 400], [{ images: Array(9).fill({ image_b64: JPEG }) }, 400]]) {
      assert.equal((await call('/parse_multi', scanInit(cookie, payload))).status, status);
    }
    assert.equal(geminiCalls.length, 0);
  });
});


// ── Normalisation and merge: same rules as server.py ──────────

describe('receipt rules (parity with server.py)', () => {
  test('clamp_money', () => {
    assert.equal(clampMoney(1.005), 1.01);
    assert.equal(clampMoney(-3), 0);
    assert.equal(clampMoney('2.499'), 2.5);
    assert.equal(clampMoney('abc'), 0);
    assert.equal(clampMoney(null), 0);
  });

  test('normalize_receipt', () => {
    assert.deepEqual(normalizeReceipt({
      store: '  ', tax: -1, total: '10.004',
      items: [{ name: ' Apple ', price: 1.239, qty: 2.7 }, { name: 'Sales Tax', price: 1 }, { name: '', price: 3 }, { name: 'Pear', qty: 0 }, 'junk']
    }), { store: 'Receipt', items: [{ name: 'Apple', price: 1.24, qty: 2 }, { name: 'Pear', price: 0, qty: 1 }], tax: 0, discount: 0, tip: 0, total: 10 });
  });

  test('merge_receipts keeps the first store and the last non-zero totals', () => {
    assert.deepEqual(mergeReceipts([
      { store: 'Receipt', items: [{ name: 'A', price: 1, qty: 1 }], tax: 1, discount: 0, tip: 0, total: 5 },
      { store: 'Target', items: [], tax: 0, discount: 2, tip: 0, total: 9 }
    ]), { store: 'Target', items: [{ name: 'A', price: 1, qty: 1 }], tax: 1, discount: 2, tip: 0, total: 9 });
  });

  test('image data is located without parsing it', () => {
    const body = new TextEncoder().encode(JSON.stringify({ images: [{ image_b64: JPEG, media_type: 'image/jpeg' }, { image_b64: PNG }] }));
    const { skeleton, segments } = splitBody(body);
    assert.deepEqual(skeleton, { images: [{ image_b64: '#0', media_type: 'image/jpeg' }, { image_b64: '#1' }] });
    assert.equal(new TextDecoder().decode(segments[1]), PNG);
    assert.equal(sniffType(segments[0]), 'image/jpeg');
  });
});
