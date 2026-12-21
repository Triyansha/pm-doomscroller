// Writes the short version of the newest stories by hand (owner, 2026-12-16: "the first version is
// everything explained in 10 slides max", first for the latest 50 stories). New stories get theirs
// automatically (server/short.ts shortTick); this tool is for older ones. One Sonnet request per story
// in a single Message Batch; answers that fail lint are left out, and running again retries only the
// stories still without a short version.
//
//   npx tsx --env-file=.env.tmp tools/write-short.ts --dry-run [--latest 50]
//   npx tsx --env-file=.env.tmp tools/write-short.ts --yes [--latest 50] [--since 2026-12-17] [--max-usd 8] [--batch <id>]
//   (--since: only stories published on or after that date, e.g. to catch up after missed ticks)
//
// Prints counts, ids and costs only; never story text or secrets.
import { pathToFileURL } from 'node:url';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { getDb, type Db } from '../server/db/client.js';
import { stories } from '../server/db/schema.js';
import { anthropicLlm, type Llm, type LlmRequest } from '../server/llm.js';
import { buildSystemPrompt } from '../server/pipeline/prompt.js';
import { applyShortResults, shortCustomId, shortRequest, shortWorstUsd } from '../server/short.js';
import type { Story } from '../shared/schema.js';

export { checkShort, SHORT_TOOL, shortRequest } from '../server/short.js';

type Row = { id: string; story: Story };

async function latest(db: Db, n: number, since?: Date): Promise<Row[]> {
  const rows = await db
    .select({ id: stories.id, json: stories.json })
    .from(stories)
    .where(and(
      eq(stories.status, 'published'),
      sql`coalesce((${stories.json}->>'private')::boolean, false) = false`,
      since ? gte(stories.publishedAt, since) : undefined,
    ))
    .orderBy(desc(sql`${stories.json}->'source'->>'date'`), desc(stories.publishedAt))
    .limit(n);
  return rows.map((r) => ({ id: r.id, story: r.json }));
}

export type ShortDeps = { db: Db; llm?: Llm; log: (s: string) => void; sleep?: (ms: number) => Promise<void> };
export type ShortOpts = { dryRun: boolean; latest: number; maxUsd: number; batchId?: string; since?: Date };

export async function writeShort(d: ShortDeps, o: ShortOpts) {
  const sum = { considered: 0, already: 0, sent: 0, written: 0, failed: 0, skipped: 0, worstUsd: 0, usd: 0, batchId: undefined as string | undefined };
  const rows = await latest(d.db, o.latest, o.since);
  sum.considered = rows.length;
  const system = buildSystemPrompt('.').text;
  const reqs: { customId: string; params: LlmRequest }[] = [];
  for (const r of rows) {
    if (r.story.short?.length) { sum.already++; continue; }
    const params = shortRequest(system, r.story);
    const worst = shortWorstUsd(params);
    if (sum.worstUsd + worst > o.maxUsd) { sum.skipped++; continue; }
    sum.worstUsd += worst;
    reqs.push({ customId: shortCustomId(r.id), params });
  }
  d.log(`short: ${rows.length} newest stories; ${sum.already} already have one; ${reqs.length} to write (worst case $${sum.worstUsd.toFixed(2)}); ${sum.skipped} over the cap`);
  if (o.dryRun || (!reqs.length && !o.batchId)) return sum;
  if (!d.llm) throw new Error('short: no LLM client');

  const batchId = o.batchId ?? (await d.llm.submitBatch(reqs));
  sum.batchId = batchId;
  sum.sent = reqs.length;
  d.log(`short: batch ${batchId} with ${reqs.length} requests (resume with --batch ${batchId})`);
  const sleep = d.sleep ?? ((ms: number) => new Promise<void>((res) => setTimeout(res, ms)));
  while ((await d.llm.batchStatus(batchId)) !== 'ended') await sleep(30_000);
  const r = await applyShortResults(d.db, await d.llm.batchResults(batchId), d.log);
  Object.assign(sum, { written: r.written, failed: r.failed, usd: r.usd });
  d.log(`short: ${sum.written} written, ${sum.failed} failed, $${sum.usd.toFixed(2)} spent`);
  return sum;
}

async function main(argv: string[]): Promise<number> {
  const dryRun = argv.includes('--dry-run');
  if (!dryRun && !argv.includes('--yes')) {
    console.error('Refusing to run for real without --yes (calls the Anthropic API). Run with --dry-run first.');
    return 2;
  }
  const arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const latestN = Number(arg('--latest') ?? 50);
  const maxUsd = Number(arg('--max-usd') ?? 8);
  if (!(latestN > 0) || !(maxUsd > 0)) throw new Error('--latest and --max-usd must be positive');
  const key = process.env.ANTHROPIC_API_KEY;
  if (!dryRun && !key) throw new Error('ANTHROPIC_API_KEY is not set');
  const res = await writeShort(
    { db: getDb(), llm: key ? anthropicLlm(key) : undefined, log: (s) => console.log(`${new Date().toISOString()} ${s}`) },
    { dryRun, latest: latestN, maxUsd, batchId: arg('--batch'), since: arg('--since') ? new Date(arg('--since')!) : undefined },
  );
  console.log(JSON.stringify(res));
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e); process.exit(1); });
}
