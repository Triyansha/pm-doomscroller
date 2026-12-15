// Which company marks would a story render as a monogram (no logo file) or as a bare slug (no company
// at all)? Checks every published story in the live database (READ ONLY transaction) plus the bundled
// stories in prototype/src/data/stories, against the app's company list (prototype/src/data/companies.ts,
// aliases included).
// Slugs checked: subjects (story chips, related-story cards), mentions, source.publisherSlug.
//
//   npx tsx --env-file=.env.local tools/audit-story-logos.ts            summary
//   npx tsx --env-file=.env.local tools/audit-story-logos.ts --stories  also each story's gaps
//   npx tsx tools/audit-story-logos.ts --bundled                        bundled stories only, no database
//   ... --as-retagged   also show the database as it would be after tools/retag-subjects.ts --yes (read only)
import { pathToFileURL } from 'node:url';
import { eq } from 'drizzle-orm';
import { getDb } from '../server/db/client.js';
import { stories } from '../server/db/schema.js';
import { companyBySlug } from '../prototype/src/data/companies.js';
import { STORIES as BUNDLED } from '../prototype/src/data/stories/index.eager.js';
import { PUBLISHER_SLUG, RETAG } from './retag-subjects.js';

type S = { id: string; subjects?: string[]; mentions?: string[]; source?: { publisher?: string; publisherSlug?: string } };
export type Gap = { slug: string; role: 'subject' | 'mention' | 'publisher'; problem: 'monogram' | 'unknown' };

export function gaps(s: S): Gap[] {
  const out: Gap[] = [];
  const check = (slug: string, role: Gap['role']) => {
    const c = companyBySlug(slug);
    if (!c) out.push({ slug, role, problem: 'unknown' });
    else if (!c.logo) out.push({ slug, role, problem: 'monogram' });
  };
  for (const x of s.subjects ?? []) check(x, 'subject');
  for (const x of s.mentions ?? []) check(x, 'mention');
  if (s.source?.publisherSlug) check(s.source.publisherSlug, 'publisher');
  return out;
}

export function summarize(list: S[]) {
  const per = list.map((s) => ({ id: s.id, gaps: gaps(s) }));
  const tally = new Map<string, { problem: Gap['problem']; roles: Set<string>; stories: number }>();
  for (const p of per)
    for (const g of p.gaps) {
      const t = tally.get(g.slug) ?? { problem: g.problem, roles: new Set<string>(), stories: 0 };
      t.roles.add(g.role);
      t.stories++;
      tally.set(g.slug, t);
    }
  return {
    total: list.length,
    withGap: per.filter((p) => p.gaps.length).length,
    subjectGap: per.filter((p) => p.gaps.some((g) => g.role === 'subject')).length,
    noSubject: list.filter((s) => !s.subjects?.length).map((s) => s.id),
    // no real mark anywhere on the story: no subject with a logo and no publisher with a logo
    noLogo: list.filter((s) => ![...(s.subjects ?? []), s.source?.publisherSlug ?? ''].some((x) => x && companyBySlug(x)?.logo)).map((s) => s.id),
    per: per.filter((p) => p.gaps.length),
    tally: [...tally].sort((a, b) => b[1].stories - a[1].stories),
  };
}

function print(label: string, r: ReturnType<typeof summarize>, detail: boolean) {
  console.log(`\n== ${label}: ${r.total} stories; ${r.withGap} render at least one mark without a logo; ${r.subjectGap} have a subject without a logo; ${r.noSubject.length} have no subject at all; ${r.noLogo.length} show no real logo anywhere (subject or publisher)`);
  for (const [slug, t] of r.tally) console.log(`  ${slug.padEnd(28)} ${t.problem.padEnd(8)} ${[...t.roles].join('+').padEnd(26)} ${t.stories} stories`);
  if (detail && r.noLogo.length) console.log(`  no logo anywhere: ${r.noLogo.join(', ')}`);
  if (detail && r.noSubject.length) console.log(`  no subject: ${r.noSubject.join(', ')}`);
  if (detail) for (const p of r.per) console.log(`  - ${p.id}: ${p.gaps.map((g) => `${g.slug} (${g.role}, ${g.problem})`).join(', ')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const detail = process.argv.includes('--stories');
  print('bundled (prototype/src/data/stories)', summarize(BUNDLED as S[]), detail);
  if (process.argv.includes('--bundled')) process.exit(0);
  const db = getDb();
  db.transaction((tx) => tx.select({ json: stories.json }).from(stories).where(eq(stories.status, 'published')), { accessMode: 'read only' }).then(
    (rows) => {
      const list = rows.map((r) => r.json as S);
      print('live database, published', summarize(list), detail);
      if (process.argv.includes('--as-retagged'))
        print('live database, as it would be after tools/retag-subjects.ts --yes', summarize(list.map((s) => ({
          ...s,
          subjects: s.subjects?.length ? s.subjects : RETAG[s.id] ?? [],
          source: { ...s.source, publisherSlug: s.source?.publisherSlug || (s.source?.publisher ? PUBLISHER_SLUG[s.source.publisher] : undefined) },
        }))), detail);
      process.exit(0);
    },
    (e) => {
      console.error(e);
      process.exit(1);
    },
  );
}
