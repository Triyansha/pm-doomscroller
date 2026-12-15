// Takes stale stories out of the feed: published stories whose source article is dated before a cutoff
// (default 2026-01-01; owner 2026-12-15: 2025 news is "not needed"). Reversible: the row's status goes
// from 'published' to 'retired' (stories.status already allows it; the feed, story and health routes
// read only 'published'). Nothing else changes: the story JSON, published_at and every reader's
// progress stay, so --restore puts a story back exactly where it was in the feed.
//
//   npx tsx --env-file=.env.local tools/retire-stale-stories.ts                         dry run: lists what would be retired
//   npx tsx --env-file=.env.local tools/retire-stale-stories.ts --yes                   retire every published story dated before 2026-01-01
//   npx tsx --env-file=.env.local tools/retire-stale-stories.ts --ids a,b --yes         only these story ids (each must still be stale)
//   npx tsx --env-file=.env.local tools/retire-stale-stories.ts --before 2026-02-01     another cutoff
//   npx tsx --env-file=.env.local tools/retire-stale-stories.ts --restore a,b --yes     undo: 'retired' back to 'published'
//
// Prints story ids, dates and titles only.
import { pathToFileURL } from 'node:url';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { getDb, type Db } from '../server/db/client.js';
import { stories } from '../server/db/schema.js';
import { argCutoff, listStale } from './list-stale-stories.js';

const idList = (argv: string[], flag: string): string[] | undefined => {
  const i = argv.indexOf(flag);
  if (i < 0) return undefined;
  const v = argv[i + 1];
  if (!v || v.startsWith('--')) throw new Error(`${flag} needs a comma-separated list of story ids`);
  return v.split(',').map((s) => s.trim()).filter(Boolean);
};

export async function retireStale(db: Db, o: { cutoff: string; ids?: string[]; write: boolean }, log: (s: string) => void): Promise<string[]> {
  const { stale } = await listStale(db, o.cutoff);
  const pick = o.ids ? stale.filter((r) => o.ids!.includes(r.id)) : stale;
  for (const id of o.ids ?? []) if (!pick.some((r) => r.id === id)) log(`skip ${id}: not a published story dated before ${o.cutoff}`);
  for (const r of pick) log(`${o.write ? 'retire' : 'would retire'}  ${r.date}  ${r.id}  ${r.title}`);
  if (o.write && pick.length) {
    const rowIds = pick.map((r) => r.rowId);
    const got = await db.update(stories).set({ status: 'retired' }).where(and(inArray(stories.id, rowIds), eq(stories.status, 'published'))).returning({ id: stories.id });
    log(`retired ${got.length} stories. Undo: tools/retire-stale-stories.ts --restore ${pick.map((r) => r.id).join(',')} --yes`);
  } else log(`${pick.length} stories would be retired (dry run; add --yes to write)`);
  return pick.map((r) => r.id);
}

export async function restore(db: Db, ids: string[], write: boolean, log: (s: string) => void): Promise<number> {
  const where = and(eq(stories.status, 'retired'), inArray(sql<string>`${stories.json}->>'id'`, ids));
  if (!write) {
    const rows = await db.select({ id: sql<string>`${stories.json}->>'id'` }).from(stories).where(where);
    log(`${rows.length} retired stories would be published again (dry run; add --yes): ${rows.map((r) => r.id).join(', ')}`);
    return rows.length;
  }
  const got = await db.update(stories).set({ status: 'published' }).where(where).returning({ id: stories.id });
  log(`published ${got.length} stories again`);
  return got.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv;
  const write = argv.includes('--yes');
  const back = idList(argv, '--restore');
  const job = back ? restore(getDb(), back, write, console.log) : retireStale(getDb(), { cutoff: argCutoff(argv), ids: idList(argv, '--ids'), write }, console.log);
  job.then(
    () => process.exit(0),
    (e) => {
      console.error(e);
      process.exit(1);
    },
  );
}
