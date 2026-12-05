# Deploying Splitfinity on Cloudflare (free)

Splitfinity runs as one Cloudflare Worker that serves the app and scans receipts with Gemini. You do not need a laptop running anything, and everything fits in the free plans of Cloudflare and Google AI Studio.

```
iPhone (installed PWA)
   │  HTTPS, same origin
   ▼
Cloudflare Worker  (worker/index.js)
   ├─ /login, /auth/*      shared password → signed, HttpOnly session cookie
   ├─ /parse, /parse_multi → Gemini REST API (key stays on Cloudflare)
   └─ everything else      → dist/ static files, only after sign-in
```

The local Python server (`python server.py`) still works exactly as before; nothing here changes it.

---

## What you need

- Node.js 20 or newer (`node --version`)
- A free Cloudflare account: <https://dash.cloudflare.com/sign-up>
- A Gemini API key from <https://aistudio.google.com/apikey>. Create it in a Google Cloud project **without billing enabled**, so it can never be charged, only rate-limited.

All commands below are **Windows PowerShell**, run from the project folder:

```powershell
cd "D:\Aspire_Tech\Software_Engineer\Last_Dance\Projects\SplitIT\split_it"
```

---

## 1. One-time setup

```powershell
npm install                 # wrangler + jsPDF (dev tools only, nothing is uploaded)
npx wrangler login          # opens the browser; approve access to your Cloudflare account
npx wrangler whoami         # confirms which account you are signed in to
```

### Secrets (stored encrypted on Cloudflare, never in files or Git)

Each command asks you to type or paste the value. Run them once; the Worker must exist first, so if wrangler offers to create it, answer **yes**.

```powershell
# The password you share with your friends (8+ characters; longer is better)
npx wrangler secret put APP_PASSWORD

# A random signing key. Generate it and pipe it in, so you never see or copy it:
$b = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
[Convert]::ToBase64String($b) | npx wrangler secret put SESSION_SECRET
Remove-Variable b

# Your Gemini API key
npx wrangler secret put GEMINI_API_KEY

npx wrangler secret list    # shows the names only, never the values
```

Changing `APP_PASSWORD` or `SESSION_SECRET` later signs everyone out immediately.

---

## 2. Build

The Worker serves only the `dist/` folder, which the build assembles from an allowlist of browser files: no Python, tests, secrets, `.git`, `node_modules`, or artwork originals. The build refuses to finish if any of those, or anything that looks like a key, ends up in `dist/`.

```powershell
npm run build        # app without the cinematic artwork (placeholders hide themselves)
npm run build:art    # app + the optimised artwork in assets/artwork/web/*.webp
```

**About the artwork:** it is excluded from Git and only exists on your laptop. `build:art` uploads the web copies (about 0.7 MB) to your Worker, where they are served **only to signed-in users** and never to the public. Use it only if you are comfortable hosting those images privately; otherwise use `npm run build`, and the app works without them.

---

## 3. Try it locally first (optional)

Create a file called `.dev.vars` in the project folder (it is gitignored; do not commit it):

```
APP_PASSWORD=pick-a-local-test-password
SESSION_SECRET=any-random-text-at-least-32-characters-long
GEMINI_API_KEY=your-gemini-key
```

Then:

```powershell
npm run dev          # or: npm run dev:art
```

Open <http://localhost:8787>. Stop with `Ctrl+C`. Real scans use your Gemini quota.

---

## 4. Deploy

```powershell
npm run deploy       # or: npm run deploy:art   (build + upload)
```

The first time, wrangler asks you to choose a `workers.dev` subdomain. The app is then live at:

```
https://splitfinity.<your-subdomain>.workers.dev
```

Each deploy produces a new build ID. Installed iPhones pick up the update the next time the app is opened online, then use it from the following launch.

**If deploy fails mentioning `ratelimits`**, your account cannot use rate-limit bindings. Delete the `"ratelimits": [...]` block from `wrangler.jsonc` and deploy again. The Worker automatically falls back to its own in-memory limiter, which is weaker but still slows down password guessing.

---

## 5. Install on iPhone

1. Open the `workers.dev` link in **Safari**.
2. Sign in with the shared password.
3. Tap **Share** → **Add to Home Screen** → **Add**.
4. Open Splitfinity from the Home Screen. If it asks for the password once more, sign in again; on some iOS versions the installed app has its own separate sign-in.
5. Open it once while online, so it saves itself for offline use.

Offline, the app opens, manual splitting, the Balance Protocol and PDF export all work. Only receipt scanning needs a connection, and it says so. The session lasts 30 days and renews itself whenever the app is opened online. To change the length, edit `SESSION_DAYS` in `wrangler.jsonc` (maximum 90).

**Sign out** (link at the bottom of the app) ends the session and deletes the saved offline copy from that device.

---

## 6. Day-to-day commands

| Task | Command |
|---|---|
| Live logs while someone uses it | `npx wrangler tail` (or `npm run tail`), `Ctrl+C` to stop |
| Deploy a change | `npm run deploy` (or `npm run deploy:art`) |
| List recent deployments | `npx wrangler deployments list` |
| Roll back to the previous version | `npx wrangler rollback` |
| Roll back to a specific version | `npx wrangler versions list`, then `npx wrangler rollback <version-id>` |
| Change the password | `npx wrangler secret put APP_PASSWORD` (signs everyone out) |
| Rotate the Gemini key | `npx wrangler secret put GEMINI_API_KEY` |
| Use a different Gemini model | edit `GEMINI_MODEL` in `wrangler.jsonc`, then `npm run deploy` |
| Run the tests | `npm test` |
| Update jsPDF | `npm install jspdf@latest`, `npm run vendor`, bump `?v=` in `index.html` |

Logs contain only event names, status codes and timings, never passwords, cookies, keys or receipt contents. Receipts are never stored: each image is passed straight to Gemini and discarded.

### Gemini model

The default `gemini-3-flash-preview` matches `server.py`. Preview models can be retired; if scans start failing with "check GEMINI_MODEL", change it to a stable free-tier model listed at <https://ai.google.dev/gemini-api/docs/models> that accepts images and PDFs, for example `gemini-3.6-flash`, and redeploy.

---

## 7. Free-tier limits (what to expect)

| Resource | Free allowance | Splitfinity usage |
|---|---|---|
| Worker requests | 100,000 / day | about 30 per app launch when the cache is cold, about 2 when it is warm, plus 1 per scan |
| Worker CPU | 10 ms per request | measured locally (not on Cloudflare): about 2–4 ms for one photo, 3–7 ms for two, 6–11 ms for four |
| Request size | 100 MB | the Worker limits scans to 16 MB, like `server.py` |
| Static files | 20,000 files, 25 MB each | 20–31 files |
| Gemini API (free tier) | per-minute and per-day limits set by Google for each model | 1 request per photo |

Before scanning, the app makes smaller copies of large photos on the phone (`js/receipt-image.js`). Photos under the target, and PDFs, are sent exactly as uploaded, and the originals are never changed. The targets are up to 2 MB per photo for one or two pages, and about 4.5 MB in total for more pages. Photos keep their orientation and are never reduced below 1600 px on the short side or JPEG quality 0.75, so small print stays readable. Photos the browser cannot open (HEIC outside Safari) are sent unchanged. If a scan is still too large to send, the app asks you to scan fewer pages at a time.

These CPU figures were measured on a laptop with Node.js, which uses the same JavaScript engine as Cloudflare. Real Cloudflare usage can differ; `npx wrangler tail` shows how each scan behaves. If Cloudflare stops a scan anyway, the app shows a server error; scan the pages in smaller groups.

When Gemini's free quota runs out, the app says so, and manual entry keeps working. The Worker also limits scans to 10 per minute per session and sign-in attempts to 5 per minute per IP address.

Persistent "Workers Logs" are turned off (`observability.enabled: false`) because they are billed separately; use `npx wrangler tail` for live logs instead.

**Privacy note:** on Gemini's free tier, Google may use submitted content to improve its products (see the Gemini API terms). Avoid scanning anything you would not want Google to see.
