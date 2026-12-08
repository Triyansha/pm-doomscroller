// Copies specs/banned-phrases.json (the source of truth) byte for byte to shared/banned-phrases.json, which the
// lint, the generator prompt and the app import. `--check` writes nothing and exits 1 if they differ (CI).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'specs/banned-phrases.json');
const dst = path.join(root, 'shared/banned-phrases.json');
const want = fs.readFileSync(src, 'utf8');
JSON.parse(want); // refuse to copy a broken file
const have = fs.existsSync(dst) ? fs.readFileSync(dst, 'utf8') : null;

if (process.argv.includes('--check')) {
  if (have !== want) {
    console.error('shared/banned-phrases.json is out of date with specs/banned-phrases.json. Run: node tools/sync-banned.mjs');
    process.exit(1);
  }
  console.log('banned phrases in sync');
} else {
  fs.writeFileSync(dst, want);
  console.log(`wrote ${path.relative(root, dst)}`);
}
