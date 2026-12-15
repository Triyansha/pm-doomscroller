// Lists published stories whose source article is older than a cutoff (default 2026-01-01), so the
// owner can see the stale ones before deciding to retire them (tools/retire-stale-stories.ts).
// READ ONLY: the query runs in a READ ONLY transaction, so Postgres refuses any write.
//
//   npx tsx --env-file=.env.local tools/list-stale-stories.ts                     before 2026-01-01
//   npx tsx --env-file=.env.local tools/list-stale-stories.ts --before 2026-03-01
//   npx tsx --env-file=.env.local tools/list-stale-stories.ts --json              machine-readable
//
// A story with no source date is listed separately (it cannot be placed before or after the cutoff).
import { pathToFileURL } from 'node:url';
import { eq } from 'drizzle-orm';
import { getDb, type Db } from '../server/db/client.js';
import { stories } from '../server/db/schema.js';

export type StaleRow = { rowId: string; id: string; title: string; date: string; publisher: string; subjects: string[] };

export const DEFAULT_CUTOFF = '2026-01-01';

/** True when an ISO date (YYYY-MM-DD or longer) is before the cutoff day. Empty or unparseable dates are not stale. */
export function isBefore(date: string | undefined, cutoff: string): boolean {
  if (!date || !/^\d{4}-\d{2}-\d{2}/.test(date)) return false;
  return date.slice(0, 10) < cutoff;
}

/** Published stories, split into stale (source date before the cutoff) and undated. Read only. */
export async function listStale(db: Db, cutoff: string): Promise<{ stale: StaleRow[]; undated: StaleRow[]; total: number }> {
  const rows = await db.transaction(
    (tx) => tx.select({ rowId: stories.id, json: stories.json }).from(stories).where(eq(stories.status, 'published')),
    { accessMode: 'read only' },
  );
  const all: StaleRow[] = rows.map((r) => {
    const j = r.json as { id?: string; slides?: { h?: string }[]; source?: { title?: string; date?: string; publisher?: string }; subjects?: string[] };
    return {
      rowId: r.rowId,
      id: j.id ?? '',
      title: j.slides?.[0]?.h || j.source?.title || '',
      date: j.source?.date ?? '',
      publisher: j.source?.publisher ?? '',
      subjects: j.subjects ?? [],
    };
  });
  const byDate = (a: StaleRow, b: StaleRow) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
  return {
    stale: all.filter((r) => isBefore(r.date, cutoff)).sort(byDate),
    undated: all.filter((r) => !/^\d{4}-\d{2}-\d{2}/.test(r.date)).sort(byDate),
    total: all.length,
  };
}

export function argCutoff(argv: string[]): string {
  const i = argv.indexOf('--before');
  const v = i >= 0 ? argv[i + 1] : undefined;
  if (v === undefined) return DEFAULT_CUTOFF;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(`--before needs YYYY-MM-DD, got ${v}`);
  return v;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cutoff = argCutoff(process.argv);
  listStale(getDb(), cutoff).then(
    ({ stale, undated, total }) => {
      if (process.argv.includes('--json')) console.log(JSON.stringify({ cutoff, total, stale, undated }, null, 1));
      else {
        console.log(`${stale.length} of ${total} published stories have a source dated before ${cutoff}:`);
        for (const r of stale) console.log(`${r.date}  ${r.id}  ${r.title}  (${r.publisher})`);
        if (undated.length) {
          console.log(`\n${undated.length} published stories have no source date:`);
          for (const r of undated) console.log(`  ${r.id}  ${r.title}`);
        }
      }
      process.exit(0);
    },
    (e) => {
      console.error(e);
      process.exit(1);
    },
  );
}
