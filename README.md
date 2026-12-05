# Splitfinity — The Infinity Experience

An AI-powered, receipt-first expense-splitting progressive web application with deterministic financial calculations, intelligent tax allocation, premium PDF reports and serverless cloud hosting.

[![Release](https://img.shields.io/badge/release-v2.0.0-6f42c1)](https://github.com/poorna-sai-pedapudi/split_it/tree/v2.0.0)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?logo=javascript&logoColor=black)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Google-Gemini_API-4285F4?logo=googlegemini&logoColor=white)
![Python](https://img.shields.io/badge/Python-dev_server-3776AB?logo=python&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8?logo=pwa&logoColor=white)

---

## Contents

- [Why Splitfinity](#why-splitfinity)
- [Key features](#key-features)
- [Technology stack](#technology-stack)
- [System architecture](#system-architecture)
- [Receipt processing workflow](#receipt-processing-workflow)
- [Financial correctness](#financial-correctness)
- [Repository structure](#repository-structure)
- [Local development](#local-development)
- [Deployment](#deployment)
- [Security and privacy](#security-and-privacy)
- [Testing and reliability](#testing-and-reliability)
- [Engineering decisions](#engineering-decisions)
- [Development approach](#development-approach)
- [Current limitations](#current-limitations)
- [Future roadmap](#future-roadmap)
- [Artwork and acknowledgments](#artwork-and-acknowledgments)

---

## Why Splitfinity

Splitfinity was built to simplify everyday shared grocery and household expenses. A single receipt often contains products shared by different subsets of people: milk for everyone, snacks for two, a personal item for one. Working out each person's share by hand, including tax, is slow and error-prone.

Splitfinity's goals are to:

- **Reduce manual data entry** by extracting items and prices from a photo or PDF of the receipt.
- **Calculate each participant's share exactly**, down to the cent, with item-level assignments and a choice of tax allocation methods.
- **Produce a clear report** that can be shared with the group in a few taps.

Established platforms such as Splitwise serve broader needs: ongoing expense tracking, group balances and settlement. Splitfinity is narrower by design. It focuses on a customizable, receipt-first workflow, item-level allocation and report generation for one bill at a time. It complements such tools rather than replacing them, and includes a shortcut to open Splitwise once a split is done.

---

## Key features

### Receipt processing
- AI-powered receipt extraction using the Google Gemini API.
- Single-image scanning, and multi-image scanning for one long receipt.
- PDF receipt uploads.
- Client-side image preparation: large photos are re-encoded in the browser before upload, with readability floors (at least 1600 px on the short side, JPEG quality at least 0.75). Small photos and PDFs are sent unchanged.
- Manual expense entry, with or without a scan.

### Financial calculations
- Item-level participant assignments, with equal splitting of each item.
- Integer-cent arithmetic and deterministic remainder allocation.
- Three tax allocation methods: **equal**, **proportional** (to each person's product subtotal) and **custom** (validated exact amounts).
- Receipt total reconciliation and unassigned-item detection.
- **Balance Protocol**: a validation state that must be satisfied before a report can be exported.

### Reporting
- Three PDF report formats: **Quick Summary**, **Detailed** and **Custom**.
- PDFs are generated entirely on the device with jsPDF.
- Native sharing through the Web Share API where supported, which includes sharing to WhatsApp through the device share sheet.
- Download fallback when file sharing is not available.

### User experience
- Responsive, mobile-first interface with a cinematic, Infinity-inspired theme.
- Animated chapter navigation and visual balance indicators.
- **The Snap**: a two-stage confirmed reset of the current expense, with an optional "share the report first" step and a progressive ash-disintegration animation drawn on a Canvas.
- Reduced-motion support (animations are replaced by short fades).
- Installable progressive web application.

### Infrastructure (Cloudflare build)
- A single Cloudflare Worker serves the app and proxies receipt scanning.
- Password-protected access with signed, expiring session cookies.
- API secrets held server-side as Worker secrets.
- Rate limiting for sign-in attempts and scans.
- Service worker caching, so manual splitting, the Balance Protocol and PDF generation work offline.

---

## Technology stack

| Area | Technology | Use in Splitfinity |
|---|---|---|
| Markup and styling | HTML5, CSS3 | Single-page interface, responsive layout, animations |
| Application logic | Vanilla JavaScript | UI state, calculation engine, reports; no framework |
| Graphics | Canvas API | Client-side image preparation, The Snap's ash particles |
| AI extraction | Google Gemini API | Structured receipt data from images and PDFs |
| Production backend | Cloudflare Workers (JavaScript) | Authentication, static assets, receipt scanning proxy |
| Tooling | Wrangler, Node.js and npm | Local Worker development, build, deployment, tests |
| PDF generation | jsPDF (vendored) | Report PDFs generated in the browser |
| Offline and install | Service Workers, Web App Manifest | Offline copy of the app, home-screen installation |
| Sharing | Web Share API | Native share sheet for PDF reports |
| Original backend | Python (standard library HTTP server and `google-genai`) | Local development server, the project's first backend |
| Version control | Git and GitHub | Source control, CodeQL code scanning workflow |

**Two backends, one contract.** `server.py` is the original Python development server. `worker/` is the production backend on Cloudflare Workers, a JavaScript port of the same `/parse` and `/parse_multi` contract (same prompt, schema, normalization and merge rules), with authentication added. The frontend works with either.

---

## System architecture

```mermaid
flowchart LR
    subgraph Device["iPhone PWA / desktop browser"]
        UI["Frontend UI and application state"]
        IMG["Client-side image preparation"]
        CALC["Deterministic calculation engine"]
        BAL["Balance validation"]
        PDF["PDF generation (jsPDF)"]
        OUT["Native share sheet or file download"]
        SW["Service worker offline copy"]
    end

    subgraph CF["Cloudflare"]
        W["Cloudflare Worker: auth, validation, rate limits"]
        A["Static assets (served after sign-in)"]
    end

    G["Google Gemini API"]

    UI --> IMG --> W
    W -->|"server-side API key"| G
    G -->|"structured receipt JSON"| W
    W -->|"normalized receipt"| UI

    UI --> CALC --> BAL --> PDF --> OUT

    W --> A
    A -. "cached on install" .-> SW
    SW -. "offline launches" .-> UI
```

- **Authentication.** Every request reaches the Worker first (`run_worker_first`). Without a valid session the Worker serves only the sign-in page and the few public files a browser needs to install the app (manifest, icons, service worker).
- **Static assets.** The app is built into `dist/` from an allowlist and served by the Worker only to signed-in users.
- **Secrets.** `APP_PASSWORD`, `SESSION_SECRET` and `GEMINI_API_KEY` are Cloudflare Worker secrets. They never appear in frontend code, the repository or browser storage.
- **Offline path.** After sign-in the service worker caches the complete app for that build. Manual splitting, validation and PDF generation then run without a network connection; only scanning needs one.
- **No database.** Expense state lives in the page for the current bill. There is no server-side storage, synchronized ledger or account system.

---

## Receipt processing workflow

1. **Upload.** The user takes a photo, chooses photos of one receipt, or selects a PDF.
2. **Prepare.** Large photos are re-encoded on the device to keep the request small. Originals are never modified.
3. **Authenticate.** The request is sent to the Worker with the session cookie. The Worker checks the session, the request origin and the scan rate limit.
4. **Validate and extract.** The Worker caps the request size (16 MB), checks each file's real type from its bytes and calls Gemini with a fixed prompt and response schema.
5. **Normalize.** Amounts are clamped and rounded. Multi-photo results are merged into a single receipt.
6. **Review.** The user checks the extracted store, items and prices, and corrects them as needed.
7. **Configure.** Participants are added and each item is assigned. A tax method (equal, proportional or custom) is chosen.
8. **Validate.** The calculation engine computes every share and the Balance Protocol confirms the bill is complete and matches the receipt.
9. **Report.** A PDF report is generated locally in the chosen format.
10. **Share.** The report is shared through the device share sheet or downloaded.
11. **The Snap.** After two explicit confirmations, the current expense is cleared, ready for the next receipt.

> **AI extraction is not guaranteed to be accurate.** Receipts vary in layout and print quality, and the model can misread items or prices. The review step is part of the workflow, and the reconciliation checks help surface mismatches.

---

## Financial correctness

Ordinary floating-point arithmetic cannot represent most decimal amounts exactly (`0.1 + 0.2 !== 0.3` in JavaScript). Repeated rounding of such values can make the shares disagree with the bill by a cent or more. Splitfinity therefore converts every amount to **integer cents** (with exact decimal parsing) before any calculation, and converts back only for display.

**Deterministic remainder distribution.** When an amount cannot be divided evenly, the leftover cents go to participants in a fixed order, so the shares always add up to the original total and the same input always produces the same result. For example, $10.00 split among three participants:

| Participant | Share |
|---|---|
| First | $3.34 |
| Second | $3.33 |
| Third | $3.33 |
| **Total** | **$10.00** |

**Proportional tax allocation.** Tax is divided in proportion to each participant's product subtotal (tax lines themselves are excluded). The calculation uses the largest-remainder method on integer cents: each person receives the whole-cent part of their share, then the remaining cents go to the largest fractional remainders, with participant order breaking ties. If nobody has purchased anything, it falls back to an equal split.

**Validation before export.** A report can be exported only when:

- a store name and a valid purchase date are present;
- there is at least one participant;
- every item is assigned to at least one participant;
- every tax allocation is valid (custom amounts must add up exactly to the tax);
- the allocated shares equal the bill total;
- the items match the receipt total when one is available.

---

## Repository structure

```text
split_it/
├── index.html               # Single-page application shell
├── manifest.webmanifest     # PWA install metadata
├── sw.js                    # Service worker template (filled in by the build)
├── css/
│   └── styles.css           # Theme, layout and animations
├── js/
│   ├── app.js               # Application state, receipt scanning, UI rendering
│   ├── calculations.js      # Deterministic integer-cent calculation engine
│   ├── export.js            # Export validation, PDF export and sharing
│   ├── pdf-report.js        # PDF report layouts (Quick, Detailed, Custom)
│   ├── receipt-image.js     # Client-side image preparation
│   ├── the-snap.js          # The Snap: confirmations, ash animation, reset
│   ├── shell.js             # Navigation, chapter shell and keyboard state
│   ├── scenes.js            # Scroll-linked SVG environment scenes
│   ├── cosmos.js            # Atmosphere particle canvas
│   ├── finale.js            # Gauntlet finale and balance-linked visuals
│   ├── gems.js              # Gemstone indicator component
│   ├── artifacts.js         # Scene artwork placement (artwork is optional)
│   └── vendor/              # jsPDF build and its license
├── assets/                  # App icons (artwork is not tracked)
├── worker/
│   ├── index.js             # Worker entry: routing, headers, sessions, rate limits
│   ├── auth.js              # Shared-password sign-in and signed session tokens
│   ├── receipt.js           # /parse and /parse_multi: validation, Gemini, normalization
│   └── pages.js             # Sign-in page
├── scripts/
│   ├── build.mjs            # Allowlisted build into dist/, secret and private-file checks
│   └── vendor.mjs           # Copies jsPDF into js/vendor
├── tests/
│   ├── calculations.test.js # Calculation engine tests
│   └── worker.test.mjs      # Worker tests (node:test)
├── server.py                # Original Python development server
├── requirements.txt         # Python dependency (google-genai)
├── render.yaml              # Render configuration for the Python server
├── wrangler.jsonc           # Cloudflare Worker configuration (no secrets)
├── package.json             # npm scripts and dev dependencies
├── DEPLOYMENT.md            # Detailed Cloudflare deployment guide
└── .github/workflows/
    └── codeql.yml           # GitHub CodeQL code scanning
```

---

## Local development

### Prerequisites

- Node.js 20 or newer and npm, for the Worker, the build and the tests.
- Python 3, for the original development server.
- A Google Gemini API key from Google AI Studio, for receipt scanning. Manual entry works without one.

### Option A: original Python development server

The Python server is the simplest way to run the app locally. It has **no authentication** and is intended for local development only.

```powershell
pip install -r requirements.txt

# Windows PowerShell
$env:GEMINI_API_KEY = "your-gemini-api-key"
python server.py
```

```bash
# macOS / Linux
GEMINI_API_KEY=your-gemini-api-key python3 server.py
```

Open <http://localhost:8765>. Optional variables: `PORT` (default `8765`) and `GEMINI_MODEL`.

### Option B: local Cloudflare Worker

This runs the production backend locally, with sign-in, sessions and the service worker.

```bash
npm install
```

Create a `.dev.vars` file in the project root. It is gitignored; never commit it.

```ini
APP_PASSWORD=choose-a-local-test-password
SESSION_SECRET=any-random-text-at-least-32-characters-long
GEMINI_API_KEY=your-gemini-api-key
```

```bash
npm run dev        # build dist/ and start wrangler dev
```

Open <http://localhost:8787> and sign in with your local test password.

| Variable | Kind | Purpose |
|---|---|---|
| `APP_PASSWORD` | Secret | Shared sign-in password |
| `SESSION_SECRET` | Secret | Key material for signing session cookies |
| `GEMINI_API_KEY` | Secret | Gemini API access, used only by the Worker |
| `GEMINI_MODEL` | Variable (`wrangler.jsonc`) | Gemini model name |
| `SESSION_DAYS` | Variable (`wrangler.jsonc`) | Session length in days (default 30) |

### Tests

```bash
npm test
```

### Build

```bash
npm run build       # dist/ without artwork
npm run build:art   # dist/ including locally available web artwork
```

---

## Deployment

Production runs on **Cloudflare Workers** (Free plan): one Worker serves the authenticated app and proxies receipt scanning to Gemini. Secrets are set once with `npx wrangler secret put` and never stored in files.

```bash
npm run deploy       # build + deploy, without artwork
npm run deploy:art   # build + deploy, including the web artwork
```

`deploy:art` requires the artwork files to be present locally in `assets/artwork/web/`. They are deliberately excluded from Git, and should only be deployed by someone who has permission to use them. Without them, the app works normally and hides the artwork placeholders.

See **[DEPLOYMENT.md](DEPLOYMENT.md)** for one-time setup, secret management, iPhone installation, free-tier limits, logs and rollback.

---

## Security and privacy

- **Shared-password authentication.** One password, held as a Worker secret, protects the whole app. Sign-in attempts are rate-limited per IP address, and the password check is constant-time.
- **Signed session cookies.** After sign-in the browser receives a `Secure`, `HttpOnly`, `SameSite=Lax` cookie. It contains an expiring token signed with HMAC-SHA256, using a key derived from both `SESSION_SECRET` and `APP_PASSWORD`, so changing either secret signs everyone out. Sessions last 30 days by default and renew when the app is opened online.
- **Server-side secrets.** The Gemini API key is used only inside the Worker. The browser never sees it.
- **Request validation.** State-changing and scanning requests must come from the app's own origin. Scan requests are size-capped and limited to 8 images, and file types are checked from their content. Responses carry a Content Security Policy and standard hardening headers.
- **Rate limiting.** Five sign-in attempts per minute per IP address and ten scans per minute per session, using Cloudflare rate-limit bindings with an in-memory fallback.
- **External AI processing.** Receipt images are sent to Google's Gemini API for extraction. On Gemini's free tier, Google may use submitted content to improve its products; avoid scanning anything you would not want shared with Google.
- **Data retention.** The Worker stores nothing: receipts are passed to Gemini and discarded, and there is no database. Expense data lives only in the open page. Logs contain event names, status codes and timings, never passwords, cookies, keys or receipt contents.
- **Sign-out.** Sign-out clears the session cookie and asks the browser to delete the app's cached data (`Clear-Site-Data`).

**Limitations.** A shared password does not identify individual users and cannot be revoked for one person; changing it signs everyone out. The offline copy is available on a device after sign-in, including while offline, until the session ends or the user signs out. Splitfinity has not received an independent security audit and makes no claim of enterprise-grade security, end-to-end encryption or regulatory compliance.

---

## Testing and reliability

`npm test` runs both automated suites in this repository:

| Suite | File | Coverage |
|---|---|---|
| Calculation engine | `tests/calculations.test.js` | Currency conversion and exact decimal parsing; equal splitting and remainder distribution; small, zero and invalid amounts; discounts; complete bills; unassigned-item detection; receipt reconciliation; equal, proportional and custom tax; overflow and participant-change handling; an exhaustive check of 20,020 allocation combinations |
| Cloudflare Worker | `tests/worker.test.mjs` (`node:test`) | Sign-in and sessions, protected app files, `/health`, `/parse` and `/parse_multi` request validation and error handling, and parity of receipt rules with `server.py` |

At the v2.0.0 release, these suites contain 30 calculation checks and 44 Worker tests, all passing.

**Historical local testing.** During development, additional browser scenarios were exercised with temporary Playwright scripts that are **not tracked in this repository**. These covered The Snap (cancellation paths, share outcomes, offline use, stale scans, reduced motion and others), image preparation and the Worker build. In the final local run, 208 of 209 Snap scenario checks passed; the remaining check failed only because the Python development server has no offline copy for artwork images. Those runs used desktop Chrome, including mobile viewport emulation. They are not equivalent to real-device testing. The deployed app has been used manually on an iPhone, but there is no automated real-device test suite.

The repository also runs GitHub CodeQL code scanning on pushes and pull requests to `main`.

---

## Engineering decisions

- **Vanilla JavaScript.** The app is a single screen with modest state. Plain JavaScript keeps it dependency-light, fast to load on phones and easy to serve as static files, with no build framework required.
- **A Python prototype first.** A small Python server was the quickest way to prove the receipt-extraction idea end to end with the Gemini SDK.
- **Cloudflare Workers for production.** Workers provide free, always-on hosting near users, built-in secret storage and rate limiting, and a single origin for the app and its API. That made it possible to add authentication without running a server.
- **No database in the first release.** Each bill is self-contained: scan, split, share, clear. Without accounts or history, persistence would add cost, privacy obligations and complexity without serving the core workflow.
- **AI extraction kept separate from financial calculations.** The model only proposes data; every amount is then computed by deterministic, tested code. AI output can be reviewed and corrected, and the same inputs always give the same shares.
- **Image preparation and PDF generation on the device.** Smaller uploads are faster on mobile data and stay within the Worker's CPU budget. Generating PDFs locally means expense data never needs to leave the device for reporting, and reports work offline.
- **The Snap preserves authentication and offline resources.** Resetting a bill clears only expense state. It deliberately leaves sign-in, the offline copy, the service worker and app settings untouched, so starting the next bill is instant and works offline.

---

## Development approach

Splitfinity was developed with an AI-assisted software engineering workflow. The project owner defined the requirements and architectural constraints, directed implementation, evaluated functionality, managed deployment and tested the user experience. AI tools, ChatGPT and Claude Code, assisted with planning, implementation, debugging and testing. Not every line was authored by hand, and AI-assisted changes have not been independently security-audited.

The commit history also includes contributions from other collaborators; see the repository's contributor list.

---

## Current limitations

- No synchronized, multi-user expense history.
- No individual user accounts; access uses one shared password.
- No shared debt ledger, settlement tracking or payment processing.
- An internet connection is required for AI receipt scanning.
- Hosting and AI usage are subject to Cloudflare and Gemini service quotas.
- The offline copy lives in browser storage and may be evicted by the browser.
- AI receipt extraction requires human review.

---

## Future roadmap

Version 2.0.0 is feature-frozen. The items below are **proposals only; none of them are implemented.**

- Individual accounts and group management.
- Shared household expense history with a persistent database.
- Payer tracking, running balances and settlement tracking.
- More extensive real-device testing and additional end-to-end regression tests.
- Systematic evaluation of receipt-extraction accuracy.
- Improved observability.

---

## Artwork and acknowledgments

Splitfinity's cinematic visual theme is inspired by the Avengers and the Infinity Saga. Splitfinity is an independent personal project and is **not affiliated with, endorsed by or sponsored by Marvel, Disney or Splitwise**. All third-party characters, names, logos and artwork belong to their respective owners, and no ownership of them is claimed.

Artwork files are not part of this repository. Their inclusion in a private deployment does not grant permission to redistribute them.

- PDF generation uses [jsPDF](https://github.com/parallax/jsPDF); its license is included at `js/vendor/jspdf.LICENSE.txt`.
- Receipt extraction uses the [Google Gemini API](https://ai.google.dev/).
- Hosting uses [Cloudflare Workers](https://workers.cloudflare.com/).

No open-source license has been assigned to this repository.
