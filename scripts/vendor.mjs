// Copies third-party browser libraries from node_modules into
// js/vendor so the app (Python server, Worker build and offline
// PWA) never depends on a CDN. Run after `npm install`.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'js', 'vendor');
mkdirSync(out, { recursive: true });

const files = [
  ['node_modules/jspdf/dist/jspdf.umd.min.js', 'jspdf.umd.min.js'],
  ['node_modules/jspdf/LICENSE', 'jspdf.LICENSE.txt']
];

for (const [from, to] of files) {
  copyFileSync(join(root, from), join(out, to));
  console.log(`vendored ${to}`);
}
