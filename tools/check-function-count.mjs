#!/usr/bin/env node
// Vercel Hobby deploys at most 12 Serverless Functions, and every file under api/ is one. The
// design (Task 24b) is exactly ONE: api/router.ts, which dispatches every /api path to a handler
// in server/routes/ (see ROUTES in server/router.ts). Add endpoints there, not as files in api/.
// Usage: node tools/check-function-count.mjs   (exit 1 when api/ holds anything but router.ts)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const api = path.join(root, 'api');
const ALLOWED = ['api/router.ts'];
const HOBBY_LIMIT = 12;

function* walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else yield path.relative(root, p).split(path.sep).join('/');
  }
}

// Vercel turns every source file under api/ into a function, except names starting with _ or .
const fns = [...walk(api)].filter((f) => /\.(ts|tsx|mts|js|mjs|cjs)$/.test(f) && !f.endsWith('.d.ts') && !/\/[_.]/.test(f.slice(3)));
const extra = fns.filter((f) => !ALLOWED.includes(f));
const missing = ALLOWED.filter((f) => !fns.includes(f));
if (extra.length || missing.length) {
  console.error(
    `Function count check failed: api/ must hold only ${ALLOWED.join(', ')} (found ${fns.length}; Hobby limit ${HOBBY_LIMIT}).` +
      (extra.length ? `\n  move into server/routes/ and add to ROUTES in server/router.ts:\n    ${extra.join('\n    ')}` : '') +
      (missing.length ? `\n  missing: ${missing.join(', ')}` : ''),
  );
  process.exit(1);
}
console.log(`Function count ok: ${fns.length} (${fns.join(', ')})`);
