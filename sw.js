// ============================================================
// SPLITFINITY — SERVICE WORKER (Cloudflare build only)
// scripts/build.mjs fills in BUILD and the file lists.
//
//   • Install: precache the complete app for this build, so
//     later launches are instant and manual splitting, the
//     Balance Protocol and PDFs work offline.
//   • Cache-first for app files and page loads; each build has
//     its own cache and older ones are deleted on activation,
//     so files from different versions are never mixed.
//   • Never cached: sign-in, sign-out, session checks, health
//     and receipt scanning (all requests that are not app files).
//   • Sign-out sends Clear-Site-Data, which removes this worker
//     and every cache from the device.
// ============================================================

'use strict';

const BUILD = '__BUILD__';
const CACHE = `splitfinity-${BUILD}`;
const FONT_CACHE = 'splitfinity-fonts';

// Required app files (the install fails without them) and
// optional ones (artwork, which may be absent from a build).
const CORE = __CORE__;
const OPTIONAL = __OPTIONAL__;

const NEVER = /^\/(auth\/|parse|health|login|sw\.js)/;

async function put(cache, path) {
  const res = await fetch(path, { cache: 'reload', credentials: 'same-origin', redirect: 'follow' });
  // Only real app files: never a sign-in page or an error.
  if (!res.ok || res.redirected || res.type !== 'basic') throw new Error(`precache ${path}: ${res.status}`);
  await cache.put(path, res);
}

async function precache(strict) {
  const cache = await caches.open(CACHE);
  await Promise.all(CORE.map(path => strict ? put(cache, path) : put(cache, path).catch(() => {})));
  await Promise.all(OPTIONAL.map(path => put(cache, path).catch(() => {})));
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    await precache(true);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(k => k.startsWith('splitfinity-') && k !== CACHE && k !== FONT_CACHE)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Google Fonts: keep a copy so the app looks the same offline.
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith((async () => {
      const cache = await caches.open(FONT_CACHE);
      const hit = await cache.match(req);
      const refresh = fetch(req).then(res => {
        if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
        return res;
      }).catch(() => hit);
      return hit || refresh;
    })());
    return;
  }

  if (url.origin !== self.location.origin || NEVER.test(url.pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);

    // Page loads always get this build's app shell, instantly.
    // (js/app.js then confirms the session once the page is up.)
    if (req.mode === 'navigate') {
      const shell = await cache.match('/');
      if (shell) return shell;
      // No offline copy (e.g. signed in again after a session
      // ended): keep the app page, never the sign-in page (401).
      const res = await fetch(req);
      if (url.pathname === '/' && res.status === 200 && res.type === 'basic' && !res.redirected) {
        cache.put('/', res.clone());
        event.waitUntil(precache(false));  // refill the offline copy
      }
      return res;
    }

    // App files: the URL's ?v= tag is ignored; the cache itself
    // is the version.
    const hit = await cache.match(url.pathname, { ignoreSearch: true });
    if (hit) return hit;

    const res = await fetch(req);
    if (res.ok && res.type === 'basic' && !res.redirected) cache.put(url.pathname, res.clone());
    return res;
  })());
});
