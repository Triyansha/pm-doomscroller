// Seeds the `sources` and `items` tables from the Markdown library (the source of truth).
// Idempotent: sources upsert on slug, items on normalized_url. CLI: `npx tsx tools/seed-sources.ts` (needs DATABASE_URL).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { sql } from 'drizzle-orm';
import { getDb, type Db } from '../server/db/client.js';
import { items, sources } from '../server/db/schema.js';
import { parseCompanyFile, parseFrontmatter, parsePublicationFile } from '../server/library/parse.js';
import { normalizeUrl, registrableDomain } from '../shared/url.js';

type SourceRow = typeof sources.$inferInsert;
type ItemRow = Omit<typeof items.$inferInsert, 'sourceId'> & { sourceSlug: string };

const slugify = (s: string) =>
  s.toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const host = (u?: string | null) => {
  try { return u ? new URL(u).hostname.replace(/^www\./, '') : null; } catch { return null; }
};
/** 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD' -> Date (UTC), or null. */
function toDate(d?: string): Date | null {
  if (!d) return null;
  const [y, m = '01', day = '01'] = d.split('-');
  const t = new Date(`${y}-${m}-${day}T00:00:00Z`);
  return Number.isNaN(t.getTime()) ? null : t;
}
const mdFiles = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort() : []);

export async function seedSources(
  db: Db,
  root = '.',
  opts: { warn?: (m: string) => void } = {},
): Promise<{ sources: number; items: number }> {
  const warn = opts.warn ?? ((m: string) => console.warn(m));
  const srcRows = new Map<string, SourceRow>();
  const itemRows = new Map<string, ItemRow>(); // keyed by normalized_url; first occurrence wins
  const addItem = (r: Omit<ItemRow, 'normalizedUrl'>, where: string) => {
    const norm = normalizeUrl(r.url);
    if (!norm) return warn(`${where}: unparseable URL, skipped: ${r.url}`);
    const prev = itemRows.get(norm);
    if (prev) prev.companySlugs = [...new Set([...(prev.companySlugs ?? []), ...(r.companySlugs ?? [])])];
    else itemRows.set(norm, { ...r, normalizedUrl: norm });
  };

  const cdir = path.join(root, 'library/companies');
  for (const f of mdFiles(cdir)) {
    const md = fs.readFileSync(path.join(cdir, f), 'utf8');
    const fm = parseFrontmatter(md);
    const slug = fm.slug || f.replace('.md', '');
    const c = parseCompanyFile(md, slug, { file: `library/companies/${f}`, warn });
    const home = c.primary[0]?.url ?? (fm.domain ? `https://${fm.domain}` : undefined);
    srcRows.set(slug, {
      slug, name: fm.name || slug, kind: 'company', homepageUrl: home ?? null, domain: fm.domain || host(home),
      companySlug: slug, category: 'company', origin: 'library', libraryPath: `library/companies/${f}`,
    });
    for (const e of c.events) {
      addItem({ sourceSlug: slug, kind: e.kind, companySlugs: [slug], url: e.url, title: e.title, publishedAt: toDate(e.date), origin: 'library' }, `library/companies/${f}`);
    }
  }

  const pdir = path.join(root, 'library/publications');
  for (const f of mdFiles(pdir)) {
    const category = f.replace('.md', '');
    const rel = `library/publications/${f}`;
    for (const p of parsePublicationFile(fs.readFileSync(path.join(pdir, f), 'utf8'), category, { file: rel, warn })) {
      // A write-back row is the same registry row the paste created (submit.ts names it user-<registrable domain>).
      let slug = p.userSubmitted ? `user-${slugify(registrableDomain(p.homepage) || host(p.homepage) || p.name)}` : slugify(p.name);
      if (!p.userSubmitted && srcRows.has(slug)) slug = `${slug}-${category}`;
      srcRows.set(slug, {
        slug, name: p.name, kind: 'publication', homepageUrl: p.homepage, feedUrl: p.feed ?? null, domain: host(p.homepage),
        category, paywall: p.paywall, embedPolicy: p.embedPolicy, imageReuse: p.imageReuse, origin: p.userSubmitted ? 'user' : 'library', libraryPath: rel,
      });
      for (const post of p.posts) {
        addItem({ sourceSlug: slug, kind: 'article', companySlugs: [], url: post.url, title: post.title, publishedAt: toDate(post.date), paywalled: p.paywall === 'full', origin: 'library' }, rel);
      }
    }
  }

  const idBySlug = new Map<string, string>();
  const srcList = [...srcRows.values()];
  for (let i = 0; i < srcList.length; i += 100) {
    const rows = await db
      .insert(sources)
      .values(srcList.slice(i, i + 100))
      .onConflictDoUpdate({
        target: sources.slug,
        set: {
          name: sql`excluded.name`, kind: sql`excluded.kind`, homepageUrl: sql`excluded.homepage_url`, feedUrl: sql`excluded.feed_url`,
          domain: sql`excluded.domain`, companySlug: sql`excluded.company_slug`, category: sql`excluded.category`,
          paywall: sql`excluded.paywall`, embedPolicy: sql`excluded.embed_policy`, imageReuse: sql`excluded.image_reuse`,
          libraryPath: sql`excluded.library_path`,
        },
      })
      .returning({ id: sources.id, slug: sources.slug });
    for (const r of rows) idBySlug.set(r.slug, r.id);
  }

  const itemList = [...itemRows.values()];
  for (let i = 0; i < itemList.length; i += 200) {
    await db
      .insert(items)
      .values(itemList.slice(i, i + 200).map(({ sourceSlug, ...r }) => ({ ...r, sourceId: idBySlug.get(sourceSlug)! })))
      .onConflictDoUpdate({
        target: items.normalizedUrl,
        set: { title: sql`excluded.title`, kind: sql`excluded.kind`, companySlugs: sql`excluded.company_slugs`, publishedAt: sql`excluded.published_at`, url: sql`excluded.url` },
      });
  }
  return { sources: srcList.length, items: itemList.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedSources(getDb()).then((r) => {
    console.log(`seeded ${r.sources} sources, ${r.items} items`);
    process.exit(0);
  }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
