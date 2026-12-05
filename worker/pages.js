// ============================================================
// SPLITFINITY WORKER — SIGN-IN AND STATUS PAGES
// Self-contained HTML (inline styles, no scripts, system fonts)
// so it works before any app asset may be loaded.
// ============================================================

const MESSAGES = {
  '1': 'That password is not right. Try again.',
  rate: 'Too many attempts. Wait a minute, then try again.',
  expired: 'Your session has ended. Sign in again to continue.',
  out: 'You have signed out.',
  origin: 'Please sign in from the Splitfinity page itself.'
};

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const MARK = `<svg viewBox="0 0 48 24" width="44" height="22" aria-hidden="true"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#499BFF"/><stop offset=".2" stop-color="#FFD84B"/><stop offset=".4" stop-color="#FF5151"/><stop offset=".6" stop-color="#B76AFF"/><stop offset=".8" stop-color="#41E58A"/><stop offset="1" stop-color="#FF963D"/></linearGradient></defs><path d="M24 12c-4-5.4-8-8-12-8a8 8 0 0 0 0 16c4 0 8-2.6 12-8zm0 0c4 5.4 8 8 12 8a8 8 0 0 0 0-16c-4 0-8 2.6-12 8z" fill="none" stroke="url(#g)" stroke-width="2.6" stroke-linecap="round"/></svg>`;

const SHELL = (title, body) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
<meta name="theme-color" content="#06050f"/>
<meta name="color-scheme" content="dark"/>
<meta name="apple-mobile-web-app-capable" content="yes"/>
<meta name="mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>
<meta name="apple-mobile-web-app-title" content="Splitfinity"/>
<meta name="robots" content="noindex,nofollow"/>
<link rel="manifest" href="/manifest.webmanifest"/>
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml"/>
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png"/>
<title>${esc(title)}</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;min-height:100%;background:#05040b;color:#ece9ff;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
  body{min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:calc(24px + env(safe-area-inset-top)) 20px calc(24px + env(safe-area-inset-bottom));
       background:radial-gradient(60% 40% at 50% 30%,rgba(120,90,255,.16),transparent 70%),radial-gradient(50% 35% at 50% 85%,rgba(73,155,255,.10),transparent 70%),#05040b}
  main{width:100%;max-width:360px;text-align:center}
  .brand{display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:28px}
  .word{font-weight:800;letter-spacing:.16em;font-size:17px;background:linear-gradient(180deg,#fff,#e3ddff 40%,#9a8ce0 52%,#f3f0ff);-webkit-background-clip:text;background-clip:text;color:transparent}
  h1{font-size:20px;margin:0 0 6px;font-weight:700}
  p{margin:0 0 22px;color:#a9a3cf;font-size:14px}
  form{display:grid;gap:12px}
  input{width:100%;padding:14px 16px;border-radius:14px;border:1px solid rgba(196,186,255,.22);background:rgba(10,9,22,.9);color:#fff;font-size:16px;outline:none}
  input:focus{border-color:#9d8cff;box-shadow:0 0 0 3px rgba(157,140,255,.25)}
  button{padding:14px 16px;border:0;border-radius:14px;font-size:16px;font-weight:700;color:#0b0a18;cursor:pointer;background:linear-gradient(90deg,#9d8cff,#5fd3ff)}
  .msg{margin:0 0 14px;padding:10px 12px;border-radius:12px;font-size:14px;background:rgba(255,81,81,.12);border:1px solid rgba(255,81,81,.35);color:#ffd2d2}
  .msg.ok{background:rgba(65,229,138,.1);border-color:rgba(65,229,138,.35);color:#c9ffe0}
  .foot{margin-top:26px;font-size:12px;color:#6f6a93}
</style>
</head>
<body>
<main>
  <div class="brand">${MARK}<span class="word">SPLITFINITY</span></div>
  ${body}
  <div class="foot">Perfectly balanced, as all bills should be.</div>
</main>
</body>
</html>`;

export function loginPage(code) {
  const msg = MESSAGES[code];
  const cls = code === 'out' ? 'msg ok' : 'msg';
  return SHELL('Sign in · Splitfinity', `
  <h1>Private access</h1>
  <p>Enter the shared password to open Splitfinity.</p>
  ${msg ? `<div class="${cls}" role="alert">${esc(msg)}</div>` : ''}
  <form method="post" action="/auth/login" autocomplete="on">
    <input type="text" name="username" value="splitfinity" autocomplete="username" hidden readonly/>
    <input type="password" name="password" placeholder="Password" autocomplete="current-password" required maxlength="256" autofocus aria-label="Password"/>
    <button type="submit">Enter</button>
  </form>`);
}

export function notConfiguredPage() {
  return SHELL('Splitfinity', `
  <h1>Not configured yet</h1>
  <p>The app owner still needs to set the APP_PASSWORD and SESSION_SECRET secrets.</p>`);
}
