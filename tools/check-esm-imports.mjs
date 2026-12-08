#!/usr/bin/env node
// Vercel runs api/ functions as native ESM (root package is "type": "module") and does not
// rewrite import specifiers, so every relative import under api/, server/ and shared/ must name
// its file: './x.js' for a TypeScript module (never '.ts'), and JSON needs `with { type: 'json' }`.
// Usage: node tools/check-esm-imports.mjs   (exit 1 on any offending import)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['api', 'server', 'shared'];
// static `import ... from '...'`, `export ... from '...'`, bare `import '...'`, and dynamic `import('...')`
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)(['"])(\.{1,2}\/[^'"]*)\1([^;\n]*)/gm;

function* walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules') yield* walk(p);
    } else if (/\.(ts|tsx|mts|js|mjs)$/.test(e.name) && !e.name.endsWith('.d.ts')) yield p;
  }
}

const problems = [];
for (const d of DIRS) {
  for (const file of walk(path.join(root, d))) {
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(SPEC)) {
      const spec = m[2];
      const rest = m[3] ?? '';
      const line = src.slice(0, m.index).split('\n').length;
      const where = `${path.relative(root, file)}:${line}`;
      if (/\.(ts|tsx|mts)$/.test(spec)) problems.push(`${where} '${spec}' uses a .ts extension; use .js`);
      else if (spec.endsWith('.json')) {
        if (!/with\s*\{\s*type:\s*['"]json['"]/.test(rest)) problems.push(`${where} '${spec}' needs with { type: 'json' }`);
      } else if (!/\.(js|mjs|cjs)$/.test(spec)) problems.push(`${where} '${spec}' has no file extension; use '${spec}.js'`);
    }
  }
}

if (problems.length) {
  console.error(`ESM import check failed (${problems.length}):\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log('ESM imports ok (api/, server/, shared/)');
