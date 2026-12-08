// Run with tsx (imports the TypeScript helpers): npx tsx tools/build-library-urls.mjs
// Writes server/generated/library-urls.json: every URL in library/**/*.md, normalised with
// normalizeUrl, sorted and de-duplicated. The collect step (server/pipeline/collect.ts) unions it
// with the database's library URLs for grounding, so a cite to a URL that only appears in library
// prose (a company's later primary links, its mission URL) still counts as grounded.
// CI regenerates it and fails on any diff, so it cannot go stale.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeUrl, urlsIn } from '../shared/url-normalize.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIB = path.join(ROOT, 'library');
const OUT = path.join(ROOT, 'server/generated/library-urls.json');

function* md(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* md(p);
    else if (e.name.endsWith('.md')) yield p;
  }
}

const urls = new Set();
for (const f of md(LIB)) for (const u of urlsIn(fs.readFileSync(f, 'utf8'))) {
  const n = normalizeUrl(u);
  if (n) urls.add(n);
}
const body = JSON.stringify([...urls].sort(), null, 1) + '\n';
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, body);
console.log(`wrote ${urls.size} URLs to server/generated/library-urls.json`);
