// Simple Icons subset for the business-model pages (plan 2026-12-12, Task 2). The models name marks as
// `si:<slug>`; build-companies.mjs inlines just those paths into prototype/src/data/business.generated.ts, so
// the app makes no third-party requests. A slug Simple Icons does not have is reported and the tile falls
// back to a monogram in the app (never a drawn approximation).

/** Every `si:<slug>` referenced anywhere in the models, sorted. */
export function collectLogoSlugs(models) {
  const out = new Set();
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (k === 'logo' && typeof x === 'string' && x.startsWith('si:')) out.add(x.slice(3));
        else walk(x);
      }
    }
  };
  walk(models);
  return [...out].sort();
}

/**
 * `icons`: the simple-icons module namespace (or any iterable of { slug, title, path }).
 * Returns the paths for the slugs that exist, and the slugs that do not.
 */
export function resolveLogos(slugs, icons) {
  const bySlug = new Map();
  for (const i of Object.values(icons)) if (i && typeof i === 'object' && typeof i.slug === 'string' && typeof i.path === 'string') bySlug.set(i.slug, i);
  const logos = {};
  const missing = [];
  for (const s of slugs) {
    const i = bySlug.get(s);
    if (i) logos[s] = { title: i.title, path: i.path };
    else missing.push(s);
  }
  return { logos, missing };
}
