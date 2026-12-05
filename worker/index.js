// ============================================================
// SPLITFINITY — CLOUDFLARE WORKER
// Runs first for every request (assets.run_worker_first) so the
// app, its scripts and its artwork are only served after
// sign-in. Endpoints, same origin as the app:
//
//   GET  /login            sign-in page (public)
//   POST /auth/login       shared password → session cookie
//   POST /auth/logout      clears the cookie and site data
//   GET  /auth/session     { authenticated, expires }
//   GET  /health           status (details only when signed in)
//   POST /parse            one receipt image or PDF   (server.py contract)
//   POST /parse_multi      several photos of one receipt
//   GET  *                 static assets (signed in), except the
//                          few public files a browser needs to
//                          install the app (manifest, icons, sw.js)
//
// Secrets (wrangler secret put): APP_PASSWORD, SESSION_SECRET,
// GEMINI_API_KEY. Vars: GEMINI_MODEL, SESSION_DAYS.
// Never logged: passwords, keys, cookies, receipt contents.
// ============================================================

import {
  allow, authConfigured, checkPassword, clearCookie, getSession, issueToken, sessionCookie, sessionDays
} from './auth.js';
import { loginPage, notConfiguredPage } from './pages.js';
import { handleParse, MAX_REQUEST_BYTES, ScanError } from './receipt.js';

// Files a browser may fetch before sign-in (install metadata).
const PUBLIC_FILES = new Set([
  '/manifest.webmanifest',
  '/sw.js',
  '/assets/icon.svg',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
  '/assets/apple-touch-icon.png'
]);

const LOGIN_LIMIT = 5;    // attempts per minute per IP
const SCAN_LIMIT = 10;    // scans per minute per session

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000',
  'Permissions-Policy': 'geolocation=(), microphone=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin'
};

// The app uses inline event handlers and inline styles, and
// Google Fonts. Everything else is same-origin.
const APP_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join('; ');

const PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";


// ── Response helpers ───────────────────────────────────────────

function withHeaders(res, extra = {}) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries({ ...BASE_HEADERS, ...extra })) out.headers.set(k, v);
  return out;
}

const json = (status, data, extra = {}) => withHeaders(new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
}), extra);

const html = (status, body, extra = {}) => withHeaders(new Response(body, {
  status,
  headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': PAGE_CSP }
}), extra);

const redirect = (location, extra = {}) => withHeaders(new Response(null, {
  status: 303,
  headers: { Location: location, 'Cache-Control': 'no-store' }
}), extra);

const sameOrigin = (request, url) => request.headers.get('origin') === url.origin;

const wantsHtml = (request, path) =>
  request.method === 'GET' &&
  (request.headers.get('sec-fetch-mode') === 'navigate' ||
   (request.headers.get('accept') || '').includes('text/html') ||
   path === '/' || path.endsWith('.html'));

const clientIp = request => request.headers.get('cf-connecting-ip') || 'local';


// ── Static assets ──────────────────────────────────────────────

async function serveAsset(request, env, isPublic) {
  const res = await env.ASSETS.fetch(request);
  const type = res.headers.get('content-type') || '';
  const extra = {
    // Private assets must never be kept by shared caches.
    'Cache-Control': isPublic ? 'public, max-age=3600' : 'private, no-cache'
  };

  if (type.includes('text/html')) extra['Content-Security-Policy'] = APP_CSP;
  if (new URL(request.url).pathname === '/sw.js') {
    extra['Cache-Control'] = 'no-cache';
    extra['Service-Worker-Allowed'] = '/';
  }

  return withHeaders(res, extra);
}


// ── Auth endpoints ─────────────────────────────────────────────

async function login(request, env, url) {
  if (!sameOrigin(request, url)) return redirect('/login?e=origin');

  if (!(await allow(env.LOGIN_LIMITER, `login:${clientIp(request)}`, LOGIN_LIMIT, 60))) {
    return redirect('/login?e=rate');
  }

  const length = Number(request.headers.get('content-length') || 0);
  if (length > 4096) return redirect('/login?e=1');

  let password = '';
  try {
    const type = request.headers.get('content-type') || '';
    if (type.includes('application/json')) {
      password = String((await request.json()).password || '');
    } else {
      password = String((await request.formData()).get('password') || '');
    }
  } catch {
    password = '';
  }

  if (!(await checkPassword(env, password))) {
    console.log(JSON.stringify({ evt: 'login', ok: false }));
    return redirect('/login?e=1');
  }

  console.log(JSON.stringify({ evt: 'login', ok: true }));
  return redirect('/', { 'Set-Cookie': sessionCookie(env, await issueToken(env)) });
}

function logout(request, url) {
  if (!sameOrigin(request, url)) return json(403, { error: 'Forbidden' });

  const extra = {
    'Set-Cookie': clearCookie(),
    // Removes the cached app (service worker and Cache Storage)
    // from this device as well.
    'Clear-Site-Data': '"cache", "cookies", "storage"'
  };

  return (request.headers.get('accept') || '').includes('application/json')
    ? json(200, { ok: true }, extra)
    : redirect('/login?e=out', extra);
}


// ── Receipt scanning ───────────────────────────────────────────

async function readCapped(request, max) {
  const declared = Number(request.headers.get('content-length'));
  if (declared > max) throw new ScanError(413, 'Request too large (>16 MB). Use smaller images.', 'too_large');
  if (!request.body) return new Uint8Array(0);

  // Size known and within the limit (browsers always send it):
  // let the runtime buffer the body natively, which costs far
  // less CPU than collecting chunks here.
  if (request.headers.has('content-length') && declared <= max) {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length > max) throw new ScanError(413, 'Request too large (>16 MB). Use smaller images.', 'too_large');
    return bytes;
  }

  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      throw new ScanError(413, 'Request too large (>16 MB). Use smaller images.', 'too_large');
    }
    chunks.push(value);
  }

  if (chunks.length === 1) return chunks[0];

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return bytes;
}

async function scan(request, env, url, session, multi) {
  const started = Date.now();

  try {
    if (!sameOrigin(request, url)) throw new ScanError(403, 'Forbidden', 'origin');

    if (!(await allow(env.SCAN_LIMITER, `scan:${session.sid}`, SCAN_LIMIT, 60))) {
      throw new ScanError(429, 'Too many scans in a short time. Wait a minute and try again.', 'rate');
    }

    if (!env.GEMINI_API_KEY) {
      throw new ScanError(503, 'Receipt scanning is not configured (missing GEMINI_API_KEY secret).', 'config');
    }

    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
      throw new ScanError(415, 'Invalid request: expected JSON.', 'bad_request');
    }

    const bytes = await readCapped(request, MAX_REQUEST_BYTES);
    if (!bytes.length) throw new ScanError(400, 'Empty request body', 'bad_request');

    const data = await handleParse(bytes, env, multi);

    console.log(JSON.stringify({ evt: 'scan', ok: true, multi, items: data.items.length, ms: Date.now() - started }));
    return json(200, { ok: true, data });

  } catch (e) {
    const known = e instanceof ScanError;
    console.log(JSON.stringify({ evt: 'scan', ok: false, multi, code: known ? e.code : 'internal', ms: Date.now() - started }));
    return known
      ? json(e.status, { error: e.message })
      : json(500, { error: 'The receipt could not be processed. Please try again.' });
  }
}


// ── Router ─────────────────────────────────────────────────────

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (path === '/health' && method === 'GET') {
    const session = await getSession(request, env);
    return json(200, session
      ? { ok: true, has_sdk: true, has_key: Boolean(env.GEMINI_API_KEY), model: env.GEMINI_MODEL || 'gemini-3-flash-preview', configured: authConfigured(env) }
      : { ok: true });
  }

  // Fail closed: without its secrets the app serves nothing.
  if (!authConfigured(env)) {
    if (PUBLIC_FILES.has(path) && (method === 'GET' || method === 'HEAD')) return serveAsset(request, env, true);
    return path.startsWith('/parse') || path.startsWith('/auth/')
      ? json(503, { error: 'Splitfinity is not configured yet.' })
      : html(503, notConfiguredPage());
  }

  if (PUBLIC_FILES.has(path)) {
    return method === 'GET' || method === 'HEAD'
      ? serveAsset(request, env, true)
      : json(405, { error: 'Method not allowed' });
  }

  if (path === '/auth/login') {
    return method === 'POST' ? login(request, env, url) : redirect('/login');
  }

  if (path === '/auth/logout') {
    return method === 'POST' ? logout(request, url) : json(405, { error: 'Method not allowed' });
  }

  const session = await getSession(request, env);

  if (path === '/login') {
    if (method !== 'GET') return json(405, { error: 'Method not allowed' });
    return session ? redirect('/') : html(200, loginPage(url.searchParams.get('e')));
  }

  if (path === '/auth/session') {
    if (!session) return json(200, { authenticated: false });

    // The installed app launches from its offline copy, so page
    // loads rarely reach the Worker; its background session check
    // (sw.js) keeps regular users signed in instead.
    const res = json(200, { authenticated: true, expires: session.exp });
    if (halfExpired(env, session)) {
      res.headers.append('Set-Cookie', sessionCookie(env, await issueToken(env)));
    }
    return res;
  }

  if (path === '/parse' || path === '/parse_multi') {
    if (method !== 'POST') return json(405, { error: 'Method not allowed' });
    if (!session) return json(401, { error: 'Your session has ended. Sign in again to scan receipts.' });
    return scan(request, env, url, session, path === '/parse_multi');
  }

  // Everything else is the private app.
  if (method !== 'GET' && method !== 'HEAD') return json(405, { error: 'Method not allowed' });

  if (!session) {
    return wantsHtml(request, path)
      ? html(401, loginPage(getCookieless(request) ? null : 'expired'))
      : json(401, { error: 'Sign in required' });
  }

  const res = await serveAsset(request, env, false);

  // Keep regular users signed in: refresh the cookie on page
  // loads once half of its lifetime has passed.
  if (wantsHtml(request, path) && halfExpired(env, session)) {
    res.headers.append('Set-Cookie', sessionCookie(env, await issueToken(env)));
  }

  return res;
}

// Less than half of the session's lifetime left.
const halfExpired = (env, session) =>
  session.exp - Date.now() / 1000 < sessionDays(env) * 43200;

// True when the request carries no session cookie at all (a
// first visit), as opposed to an expired or invalid one.
const getCookieless = request => !(request.headers.get('cookie') || '').includes('__Host-sf_session=');


export default {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch (e) {
      console.log(JSON.stringify({ evt: 'error', name: e && e.name }));
      return json(500, { error: 'Something went wrong. Please try again.' });
    }
  }
};
