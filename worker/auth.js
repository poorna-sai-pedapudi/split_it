// ============================================================
// SPLITFINITY WORKER — SHARED-PASSWORD SESSIONS
//
// One shared password (Worker secret APP_PASSWORD) for a small
// private group. No accounts, no database.
//
// Session cookie: "__Host-sf_session", Secure, HttpOnly,
// SameSite=Lax, Path=/. Its value is a signed, expiring token:
//   base64url(payload) "." base64url(HMAC-SHA256(key, payload))
// The signing key is derived from SESSION_SECRET *and*
// APP_PASSWORD, so changing either secret signs everyone out.
// Tokens carry no personal data and nothing is stored
// server-side, so there is nothing to leak or clean up.
// ============================================================

export const COOKIE = '__Host-sf_session';
const DEFAULT_DAYS = 30;
const enc = new TextEncoder();

const b64url = bytes => {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromB64url = str => {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, c => c.charCodeAt(0));
};

// Constant-time comparison of two equal-length byte arrays.
function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

const hmacKey = raw => crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
const sign = async (key, text) => new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text)));

// Derived keys are cached per isolate, per secret pair.
let cached = { id: '', key: null };

async function sessionKey(env) {
  const id = `${env.SESSION_SECRET}\u0000${env.APP_PASSWORD}`;
  if (cached.id !== id) {
    const base = await hmacKey(enc.encode(env.SESSION_SECRET));
    const derived = await sign(base, `splitfinity-session-v1\u0000${env.APP_PASSWORD}`);
    cached = { id, key: await hmacKey(derived) };
  }
  return cached.key;
}

export function authConfigured(env) {
  return typeof env.APP_PASSWORD === 'string' && env.APP_PASSWORD.length >= 8 &&
         typeof env.SESSION_SECRET === 'string' && env.SESSION_SECRET.length >= 32;
}

export const sessionDays = env => Math.min(90, Math.max(1, Number(env.SESSION_DAYS) || DEFAULT_DAYS));


// ── Password ───────────────────────────────────────────────────

export async function checkPassword(env, candidate) {
  if (typeof candidate !== 'string' || !candidate || candidate.length > 256) return false;
  // Compare MACs of both values: equal length, constant time,
  // and the password length is not revealed.
  const key = await sessionKey(env);
  const [a, b] = await Promise.all([sign(key, `pw\u0000${candidate}`), sign(key, `pw\u0000${env.APP_PASSWORD}`)]);
  return same(a, b);
}


// ── Tokens ─────────────────────────────────────────────────────

export async function issueToken(env, now = Date.now()) {
  const sid = b64url(crypto.getRandomValues(new Uint8Array(12)));
  const payload = b64url(enc.encode(JSON.stringify({
    v: 1,
    sid,
    iat: Math.floor(now / 1000),
    exp: Math.floor(now / 1000) + sessionDays(env) * 86400
  })));
  const mac = b64url(await sign(await sessionKey(env), payload));
  return `${payload}.${mac}`;
}

export async function readToken(env, token, now = Date.now()) {
  if (typeof token !== 'string' || token.length > 512) return null;

  const dot = token.indexOf('.');
  if (dot < 1) return null;

  const payload = token.slice(0, dot);
  let mac;
  try {
    mac = fromB64url(token.slice(dot + 1));
  } catch {
    return null;
  }

  const expected = await sign(await sessionKey(env), payload);
  if (!same(mac, expected)) return null;

  let data;
  try {
    data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
  } catch {
    return null;
  }

  if (!data || data.v !== 1 || typeof data.exp !== 'number' || data.exp * 1000 <= now) return null;
  return data;
}


// ── Cookies ────────────────────────────────────────────────────

export function getCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

export const sessionCookie = (env, token) =>
  `${COOKIE}=${token}; Path=/; Max-Age=${sessionDays(env) * 86400}; Secure; HttpOnly; SameSite=Lax`;

export const clearCookie = () =>
  `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`;

export async function getSession(request, env) {
  if (!authConfigured(env)) return null;
  return readToken(env, getCookie(request, COOKIE));
}


// ── Rate limiting ──────────────────────────────────────────────
// Uses a Workers Rate Limiting binding when one is configured
// (approximate, per Cloudflare location). Without a binding it
// falls back to a per-isolate memory window: weaker, but still
// slows down guessing within an isolate.

const memory = new Map();

function memoryLimit(key, limit, periodMs, now) {
  const hits = (memory.get(key) || []).filter(t => now - t < periodMs);
  if (hits.length >= limit) {
    memory.set(key, hits);
    return false;
  }
  hits.push(now);
  memory.set(key, hits);
  if (memory.size > 5000) memory.clear();
  return true;
}

export async function allow(binding, key, limit, periodSeconds, now = Date.now()) {
  if (binding && typeof binding.limit === 'function') {
    try {
      const { success } = await binding.limit({ key });
      return success;
    } catch {
      // fall through to the memory limiter
    }
  }
  return memoryLimit(key, limit, periodSeconds * 1000, now);
}

export function _resetMemoryLimiter() {
  memory.clear();
}
