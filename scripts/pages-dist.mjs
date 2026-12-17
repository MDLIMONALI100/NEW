// Cloudflare Pages build step: copies the public website into dist/, leaving out
// source and tooling files that visitors should not be able to download.
// Cloudflare Pages settings: build command "node scripts/pages-dist.mjs", output directory "dist".
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist');

// paths relative to the repo root that are never published
const SKIP = new Set([
  '.git', '.github', 'dist', 'node_modules', 'scripts',
  'LICENSE', 'CNAME', 'README.md',
  'images/image-map.json',   // build-time lookup table; the site uses assets/js/img-map.js
  'photos/photos.json',      // build-time input for /photos/
]);

fs.rmSync(out, { recursive: true, force: true });
let files = 0, bytes = 0;
(function copy(rel) {
  for (const name of fs.readdirSync(path.join(root, rel))) {
    const r = rel ? `${rel}/${name}` : name;
    if (SKIP.has(r)) continue;
    const src = path.join(root, r), dst = path.join(out, r);
    const st = fs.statSync(src);
    if (st.isDirectory()) { copy(r); continue; }
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    files++; bytes += st.size;
  }
})('');
if (!fs.existsSync(path.join(out, 'index.html'))) throw new Error('dist/index.html missing');
console.log(`dist: ${files} files, ${(bytes / 1048576).toFixed(1)} MB`);
