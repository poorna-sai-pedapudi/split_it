// ============================================================
// SPLITFINITY — DEPLOYMENT BUILD
// Assembles dist/, the ONLY folder Cloudflare serves, from an
// explicit allowlist of browser files. The repository itself
// (server code, tests, secrets, .git, artwork originals) is
// never exposed.
//
//   node scripts/build.mjs                 app without artwork
//   node scripts/build.mjs --with-artwork  + assets/artwork/web/*.webp
//
// Artwork is opt-in: it is excluded from Git, and only the
// optimised web copies are ever included (never the originals,
// transparent or processed folders). Without it, the app hides
// the artwork placeholders and works normally.
// ============================================================

import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const withArtwork = process.argv.includes('--with-artwork');

const COPY = [
  'manifest.webmanifest',
  'css',
  'js',
  'assets/icon.svg',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/apple-touch-icon.png'
];

const ART_SRC = 'assets/artwork/web';

// Anything matching these must never reach dist/.
const FORBIDDEN = [
  /\.py$/i, /\.pyc$/i, /(^|\/)\.env/i, /(^|\/)\.dev\.vars/i, /(^|\/)\.git(\/|$)/,
  /(^|\/)node_modules\//, /(^|\/)\.venv\//, /(^|\/)tests?\//, /(^|\/)worker\//,
  /artwork\/(original|originals|transparent|processed)\//i, /wrangler\.json/i, /package(-lock)?\.json$/
];
const SECRET_PATTERNS = [/AIza[0-9A-Za-z_-]{30,}/, /GEMINI_API_KEY\s*=/, /APP_PASSWORD\s*=/, /SESSION_SECRET\s*=/];

const posix = p => p.split(sep).join('/');

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

for (const item of COPY) {
  cpSync(join(ROOT, item), join(DIST, item), { recursive: true });
}

// The page tells the app it runs on the Worker (service worker,
// sign-out). The Python server serves the unmodified file.
const indexSrc = readFileSync(join(ROOT, 'index.html'), 'utf8');
const marker = '<meta name="splitfinity-deploy" content="worker"/>';
if (!indexSrc.includes('<meta charset="utf-8"/>')) throw new Error('index.html: charset meta not found');
writeFileSync(join(DIST, 'index.html'), indexSrc.replace('<meta charset="utf-8"/>', `<meta charset="utf-8"/>\n${marker}`));

let artwork = [];
if (withArtwork) {
  const src = join(ROOT, ART_SRC);
  if (existsSync(src)) {
    mkdirSync(join(DIST, ART_SRC), { recursive: true });
    for (const name of readdirSync(src).filter(n => n.endsWith('.webp'))) {
      cpSync(join(src, name), join(DIST, ART_SRC, name));
      artwork.push(`/${ART_SRC}/${name}`);
    }
  } else {
    console.warn(`! --with-artwork: ${ART_SRC} not found; building without artwork`);
  }
}

// Service worker: version = hash of every file in the build.
const files = walk(DIST).map(f => posix(relative(DIST, f))).sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(join(DIST, f)));
hash.update(readFileSync(join(ROOT, 'sw.js')));  // a service worker change is a new build too
const build = hash.digest('hex').slice(0, 12);

const core = ['/', ...files
  .filter(f => f !== 'index.html' && !f.endsWith('.txt') && !f.startsWith(`${ART_SRC}/`))
  .map(f => `/${f}`)];

const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8')
  .replace("'__BUILD__'", JSON.stringify(build))
  .replace('__CORE__', JSON.stringify(core, null, 2))
  .replace('__OPTIONAL__', JSON.stringify(artwork, null, 2));
if (sw.includes('__BUILD__') || sw.includes('__CORE__')) throw new Error('sw.js placeholders not replaced');
writeFileSync(join(DIST, 'sw.js'), sw);

// Safety checks: nothing private, nothing secret.
const all = walk(DIST).map(f => posix(relative(DIST, f)));
const leaked = all.filter(f => FORBIDDEN.some(re => re.test(f)));
if (leaked.length) throw new Error(`Refusing to build, forbidden files in dist/: ${leaked.join(', ')}`);

for (const f of all.filter(f => /\.(html|js|css|json|webmanifest|txt|svg)$/.test(f))) {
  const text = readFileSync(join(DIST, f), 'utf8');
  if (SECRET_PATTERNS.some(re => re.test(text))) throw new Error(`Refusing to build, secret-like text in ${f}`);
}

const size = all.reduce((s, f) => s + statSync(join(DIST, f)).size, 0);
console.log(`dist/ built: ${all.length} files, ${(size / 1024).toFixed(0)} KB, build ${build}`);
console.log(`artwork: ${withArtwork ? `${artwork.length} web images included` : 'not included (run with --with-artwork to add it)'}`);
