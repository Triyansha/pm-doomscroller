import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { costLedger, items, runs, sources, stories } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import type { BatchEntry, Llm, LlmRequest, LlmResult } from '../../server/llm';
import { medianRunCost } from '../../server/forecast';
import { collectIfEnded, makeRunCtx, resumableRun } from '../../server/run';
import { selectItems } from '../../server/pipeline/select';
import { triagePending } from '../../server/pipeline/triage';
import { markBackfillItems } from '../../server/pipeline/window';
import { MODEL_SONNET } from '../../shared/pricing';
import type { Story } from '../../shared/schema';
import {
  estimateBackfill, formatEstimate, generatedSoFar, libraryItems, main, planChunks, rangeOf, runBackfill, type PlanItem,
} from '../../tools/backfill';
import { makeTestDb } from '../helpers/db';
import VALID from '../fixtures/stories/valid.json';

const NOW = new Date('2027-07-01T15:10:00Z');
const FROM = '2027-01-01';
const TO = '2027-03-31';
const publicDns = async () => [{ address: '93.184.216.34', family: 4 }];
const fixture = (f: string) => fs.readFileSync(fileURLToPath(new URL(`../fixtures/feeds/${f}`, import.meta.url)), 'utf8');

const TRIAGE = {
  scores: { decision: 3, evidence: 3, alternative: 3, mechanism: 3, transferability: 2, recency: 2 },
  decision: 'd', subjects: ['acme'], mentions: [], competencies: ['pricing'], length: 25, reason: 'r',
};
const result = (toolInput: unknown, usage = { input_tokens: 3000, output_tokens: 300 }): LlmResult => ({
  toolInput, stopReason: 'tool_use', usage, requestId: 'req', webUrls: [],
});

/** Fake LLM for the backfill: triage batches answer with a passing triage, story batches with the valid story. */
function backfillLlm(triageAnswer: (id: string) => BatchEntry | 'omit' | undefined = () => undefined): Llm & { batches: { tool: string; ids: string[] }[]; creates: number } {
  const batches: { tool: string; ids: string[] }[] = [];
  const byId = new Map<string, string>();
  let creates = 0;
  return {
    batches,
    get creates() { return creates; },
    async create() { creates++; throw new Error('the backfill must not make standard calls'); },
    async submitBatch(reqs: { customId: string; params: LlmRequest }[]) {
      const id = `batch_${batches.length + 1}`;
      batches.push({ tool: reqs[0]!.params.tool!.name, ids: reqs.map((r) => r.customId) });
      byId.set(id, reqs[0]!.params.tool!.name);
      return id;
    },
    async batchStatus() { return 'ended'; },
    async batchResults(id): Promise<BatchEntry[]> {
      const b = batches[Number(id.split('_')[1]) - 1]!;
      return b.ids.flatMap((customId): BatchEntry[] => {
        if (b.tool !== 'emit_triage') return [{ customId, result: result(VALID, { input_tokens: 9000, output_tokens: 5000 }) }];
        const o = triageAnswer(customId);
        if (o === 'omit') return [];
        return [o ?? { customId, result: result(TRIAGE) }];
      });
    },
  };
}

let db: Db;
let sourceId: string;
let n = 0;
beforeEach(async () => {
  db = await makeTestDb();
  const [s] = await db.insert(sources).values({ slug: 'acme', name: 'Acme', kind: 'company', companySlug: 'acme' }).returning();
  sourceId = s!.id;
});

/** A pending (extracted, new) item whose text holds the valid story, so every number and URL is grounded. */
async function addItem(publishedAt: string | null, extra: Partial<typeof items.$inferInsert> = {}) {
  n++;
  const [r] = await db.insert(items).values({
    sourceId, kind: 'article', url: `${VALID.source.url}?n=${n}`, normalizedUrl: `https://acme.example/${n}`, title: `Post ${n}`,
    text: JSON.stringify(VALID), extractMode: 'rss', publishedAt: publishedAt ? new Date(publishedAt) : null, ...extra,
  }).returning();
  return r!;
}
const count = async (t: Parameters<Db['select']>[0] extends never ? never : typeof items | typeof runs | typeof costLedger | typeof stories | typeof sources) =>
  (await db.select({ n: sql<number>`count(*)::int` }).from(t))[0]!.n;
const deps = (llm: Llm) => ({ db, llm, fetcher: fetch, now: () => NOW, sleep: async () => {}, maxTicksPerRun: 300 });

describe('dry run', () => {
  it('dry run estimates without ledger rows', async () => {
    const feedUrl = 'https://valid.example.com/feed';
    await db.update(sources).set({ feedUrl }).where(eq(sources.id, sourceId));
    await addItem('2027-01-10T00:00:00Z');
    await addItem('2027-02-10T00:00:00Z');
    await addItem('2027-02-11T00:00:00Z', { status: 'storied' });
    const before = { items: await count(items), runs: await count(runs), ledger: await count(costLedger), stories: await count(stories), sources: await count(sources) };
    const [src] = await db.select().from(sources);
    const etagBefore = src!.etag;
    // Hard proof: from here the session refuses every write, so a single INSERT/UPDATE/DELETE in the dry run would throw.
    await db.execute(sql`set default_transaction_read_only = on`);
    const refused = await db.insert(runs).values({ runKey: 'x', trigger: 'manual', status: 'fetching' }).then(() => null, (e: Error) => `${e.message} ${String((e as { cause?: unknown }).cause)}`);
    expect(refused).toMatch(/read-only/);
    // ... and the function opens every phase as `begin read only` itself, whatever the session says.
    const configs: unknown[] = [];
    const watched = new Proxy(db, {
      get(t, p, r) {
        if (p === 'transaction') return (f: never, cfg: unknown) => { configs.push(cfg); return t.transaction(f, cfg as never); };
        return Reflect.get(t, p, r);
      },
    }) as Db;
    const fetched: string[] = [];
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = new Request(input, init);
      fetched.push(req.url);
      return new Response(fixture('valid.xml'), { status: 200, headers: { 'content-type': 'application/rss+xml' } });
    }) as typeof fetch;

    const e = await estimateBackfill(watched, { fetcher, lookup: publicDns, root: '/nonexistent' }, { from: '2027-06-01', to: '2027-06-30', cap: 300 }, NOW);
    expect(configs.length).toBeGreaterThan(0);
    expect(configs.every((c) => (c as { accessMode?: string }).accessMode === 'read only')).toBe(true);
    expect(fetched).toEqual([feedUrl]);
    // two in-window feed posts (the March post is older than --from); both are new
    expect(e.found['registry feeds']).toBe(2);
    expect(e.toTriage['registry feeds']).toBe(2);
    expect(e.total.worstUsd).toBeGreaterThan(e.total.expectedUsd);
    expect(e.total.expectedUsd).toBeGreaterThan(0);
    expect(formatEstimate(e)).toContain('TOTAL');

    const e2 = await estimateBackfill(watched, { fetcher, lookup: publicDns, root: '/nonexistent' }, { from: FROM, to: TO, cap: 300 }, NOW);
    expect(e2.toTriage['stored, untriaged']).toBe(2); // the storied item is skipped, the two pending ones count
    expect(e2.alreadyHandled).toBe(0);

    await db.execute(sql`set default_transaction_read_only = off`);
    expect({ items: await count(items), runs: await count(runs), ledger: await count(costLedger), stories: await count(stories), sources: await count(sources) }).toEqual(before);
    expect((await db.select().from(sources))[0]!.etag).toBe(etagBefore);
  });

  it('reads the library: posts and company timelines in the date range', () => {
    const lib = libraryItems('.');
    expect(lib.filter((l) => l.type === 'publication posts').length).toBeGreaterThan(200);
    expect(lib.filter((l) => l.type === 'company timelines').length).toBeGreaterThan(50);
    const r = rangeOf({ from: '2025-12-07', to: '2026-12-07' });
    expect(lib.filter((l) => l.at && l.at >= r.from && l.at < r.end).length).toBeGreaterThan(100);
  });
});

describe('plan', () => {
  const plan = (perMonth: number[]): PlanItem[] =>
    perMonth.flatMap((k, m) => Array.from({ length: k }, (_, i) => ({ at: new Date(Date.UTC(2026, m, 1 + (i % 27))), pending: true })));

  it('cap stops at 300 generated: the sub-run quotas sum to the cap, never more', () => {
    const r = rangeOf({ from: '2026-01-01', to: '2026-12-31' });
    const chunks = planChunks(plan(Array(12).fill(3000)), r, 300, 5, { triageUsd: 0.0001, storyUsd: 0.05 });
    expect(chunks.reduce((a, c) => a + c.quota, 0)).toBe(300);
    expect(chunks.map((c) => c.key)).toEqual(Array.from({ length: 12 }, (_, i) => `backfill-2026-${String(i + 1).padStart(2, '0')}`));
    const few = planChunks(plan([2, 1]), rangeOf({ from: '2026-01-01', to: '2026-02-28' }), 300, 5, { triageUsd: 0.0001, storyUsd: 0.05 });
    expect(few.reduce((a, c) => a + c.quota, 0)).toBe(3); // never more stories than items
  });

  it('every sub-run stays at or under the $5 per-run cap: a heavy month is bisected by days', () => {
    const r = rangeOf({ from: '2026-01-01', to: '2026-03-31' });
    const u = { triageUsd: 0.002, storyUsd: 0.07 };
    const chunks = planChunks(plan([4000, 300, 300]), r, 300, 5, u);
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.every((c) => c.estUsd <= 5 && !c.overCap)).toBe(true);
    expect(chunks.some((c) => /backfill-2026-01-\d\d/.test(c.key))).toBe(true);
    expect(new Set(chunks.map((c) => c.key)).size).toBe(chunks.length);
    // the windows tile the range exactly
    expect(chunks[0]!.start).toEqual(r.from);
    expect(chunks.at(-1)!.end).toEqual(r.end);
    chunks.slice(1).forEach((c, i) => expect(c.start).toEqual(chunks[i]!.end));
  });
});

describe('real run (fake LLM, pglite)', () => {
  async function seedTwoMonths() {
    for (const d of ['2027-01-05', '2027-01-12', '2027-01-20', '2027-02-03', '2027-02-14', '2027-02-21']) await addItem(`${d}T00:00:00Z`, { companySlugs: ['acme'] });
    // outside the range, and already storied: neither may be touched
    await addItem('2026-06-01T00:00:00Z');
    await addItem('2027-01-25T00:00:00Z', { status: 'storied' });
  }

  it('generates up to the cap through the run state machine, tagged backfill, stories pending_audit', async () => {
    await seedTwoMonths();
    const llm = backfillLlm();
    const res = await runBackfill(deps(llm), { from: FROM, to: '2027-02-28', cap: 4 });
    expect(res.runs.map((r) => [r.key, r.status])).toEqual([
      ['backfill-ingest-2027-01-01', 'done'], ['backfill-2027-01', 'done'], ['backfill-2027-02', 'done'],
    ]);
    expect(res.generated).toBe(4); // two per month: MAX_PER_SUBJECT, all items are about acme
    expect(llm.creates).toBe(0);
    const rows = await db.select().from(stories);
    expect(rows).toHaveLength(4);
    expect(rows.every((s) => s.status === 'pending_audit')).toBe(true);
    // triage and generation both by batch; every ledger row is backfill, batch
    const ledger = await db.select().from(costLedger);
    expect(ledger.length).toBe(6 + 4);
    expect(ledger.every((l) => l.kind === 'backfill' && l.batch)).toBe(true);
    // the in-range non-storied items were triaged, the out-of-range and storied ones never
    const tri = llm.batches.filter((b) => b.tool === 'emit_triage').flatMap((b) => b.ids);
    expect(tri).toHaveLength(6);
    const all = await db.select().from(items);
    expect(all.find((i) => i.title.endsWith('7'))).toBeDefined();
    expect(all.filter((i) => i.status === 'new')).toHaveLength(1); // 2026-06-01, outside
    expect(all.filter((i) => i.status === 'storied').length).toBeGreaterThanOrEqual(1);
    // every sub-run is at or under the per-run cap and under the monthly cap
    const perRun = await db.select({ k: runs.runKey, usd: sql<number>`sum(${costLedger.usd})::float8` }).from(costLedger).innerJoin(runs, eq(runs.id, costLedger.runId)).groupBy(runs.runKey);
    expect(perRun.every((r) => r.usd <= 5)).toBe(true);
    expect(perRun.reduce((a, r) => a + r.usd, 0)).toBeLessThan(100);
  });

  it('rerun skips already-storied items and finished months', async () => {
    await seedTwoMonths();
    const llm = backfillLlm();
    await runBackfill(deps(llm), { from: FROM, to: '2027-02-28', cap: 4 });
    const batches = llm.batches.length;
    const ledger = await count(costLedger);
    const storyCount = await count(stories);
    const again = await runBackfill(deps(llm), { from: FROM, to: '2027-02-28', cap: 4 });
    expect(again.runs.map((r) => r.status)).toEqual(['skipped']); // the ingest run is finished and the cap is already met: nothing else starts
    expect(llm.batches.length).toBe(batches);
    expect(await count(costLedger)).toBe(ledger);
    expect(await count(stories)).toBe(storyCount);
    expect(await generatedSoFar(db)).toBe(4);
    // a higher cap on a rerun still leaves the finished months alone (no item is storied twice)
    const more = await runBackfill(deps(llm), { from: FROM, to: '2027-02-28', cap: 300 });
    expect(more.runs.map((r) => r.status)).toEqual(['skipped', 'skipped', 'skipped']);
    expect(await count(stories)).toBe(storyCount);
  });

  it('an item that already has a story is never triaged or selected again', async () => {
    await seedTwoMonths();
    const [storied] = await db.select().from(items).where(eq(items.status, 'storied'));
    const llm = backfillLlm();
    await runBackfill(deps(llm), { from: FROM, to: '2027-02-28', cap: 300 });
    expect(llm.batches.flatMap((b) => b.ids)).not.toContain(storied!.id);
    expect((await db.select().from(stories)).filter((x) => x.itemId === storied!.id)).toHaveLength(0);
    expect((await db.select().from(items).where(eq(items.id, storied!.id)))[0]!.status).toBe('storied');
  });

  it('a failed run with no batch in flight is reopened; one with a batch is left for the owner', async () => {
    await seedTwoMonths();
    await db.insert(runs).values({ runKey: 'backfill-ingest-2027-01-01', trigger: 'manual', status: 'failed', error: 'boom', startedAt: NOW });
    const llm = backfillLlm();
    const res = await runBackfill(deps(llm), { from: FROM, to: '2027-02-28', cap: 4 });
    expect(res.runs[0]).toMatchObject({ key: 'backfill-ingest-2027-01-01', status: 'done' });
    await db.update(runs).set({ status: 'failed', error: 'late', batchId: 'batch_x' }).where(eq(runs.runKey, 'backfill-2027-02'));
    const again = await runBackfill(deps(llm), { from: FROM, to: '2027-02-28', cap: 300 });
    expect(again.runs.at(-1)).toMatchObject({ key: 'backfill-2027-02', status: 'left-for-owner' });
  });

  it('the monthly cap holds: a month already at the cap gets no generation, only triage', async () => {
    await seedTwoMonths();
    const [r] = await db.insert(runs).values({ runKey: '2027-07-01-08', trigger: 'cron', status: 'done', startedAt: NOW }).returning();
    await db.insert(costLedger).values({ runId: r!.id, provider: 'anthropic', model: MODEL_SONNET, kind: 'story', batch: true, tokensIn: 1, tokensOut: 1, usd: '149.9900', priceVersion: 'x', at: NOW });
    const llm = backfillLlm();
    const res = await runBackfill(deps(llm), { from: FROM, to: '2027-02-28', cap: 300 });
    expect(res.generated).toBe(0);
    expect(llm.batches.every((b) => b.tool === 'emit_triage')).toBe(true);
    expect(res.runs.every((x) => x.status === 'done')).toBe(true);
    const log = (await db.select().from(runs).where(eq(runs.runKey, 'backfill-2027-01')))[0]!.log;
    expect(log).toMatch(/no generation/);
  });

  it('backfill runs do not move the per-slot median that forecasts the twice-daily runs', async () => {
    const mk = async (key: string, usd: string, at: string) => {
      const [r] = await db.insert(runs).values({ runKey: key, trigger: 'cron', status: 'done', startedAt: new Date(at) }).returning();
      await db.insert(costLedger).values({ runId: r!.id, provider: 'anthropic', model: MODEL_SONNET, kind: key.startsWith('backfill-') ? 'backfill' : 'story', batch: true, tokensIn: 1, tokensOut: 1, usd, priceVersion: 'x' });
    };
    await mk('2027-06-30-08', '0.5000', '2027-06-30T15:00:00Z');
    await mk('backfill-2027-01', '4.9000', '2027-07-01T15:00:00Z');
    expect(await medianRunCost(db)).toBeCloseTo(0.5);
  });
});

describe('the daily paths leave the backfill alone', () => {
  it('a backfill run in flight is not advanced or collected by the daily paths', async () => {
    const mk = async (key: string, status: string, batchId?: string) =>
      (await db.insert(runs).values({ runKey: key, trigger: 'manual', status, startedAt: NOW, batchId }).returning())[0]!;
    const sub = await mk('backfill-2027-01', 'submitted', 'batch_1');
    const trg = await mk('backfill-2027-02', 'triaging');
    const llm = backfillLlm();
    const out = await collectIfEnded({ db, getLlm: () => llm, fetcher: fetch, now: NOW });
    expect(out).toEqual([]);
    expect(await resumableRun(db)).toBeNull();
    expect(llm.batches).toHaveLength(0);
    expect((await db.select().from(runs).where(eq(runs.id, sub.id)))[0]!.status).toBe('submitted');
    expect((await db.select().from(runs).where(eq(runs.id, trg.id)))[0]!.status).toBe('triaging');
    // a daily run beside them is still picked up
    const daily = await mk('2027-07-01-08', 'selecting');
    expect(await resumableRun(db)).toBe(daily.id);
  });

  it('daily triage and selection ignore backfill-marked items; a window sees them', async () => {
    const [run] = await db.insert(runs).values({ runKey: '2027-07-01-08', trigger: 'cron', status: 'triaging', startedAt: NOW }).returning();
    const llm = backfillLlm();
    const ctx = makeRunCtx({ db, llm, fetcher: fetch, runId: run!.id, now: NOW });
    const marked = await addItem('2027-01-10T00:00:00Z');
    expect(await markBackfillItems(db, { from: new Date('2027-01-01T00:00:00Z'), to: new Date('2027-02-01T00:00:00Z') })).toBe(1);
    expect(await markBackfillItems(db, { from: new Date('2027-01-01T00:00:00Z'), to: new Date('2027-02-01T00:00:00Z') })).toBe(0);
    const plain = await addItem('2027-06-20T00:00:00Z');
    // the daily triage (no window) would call the LLM for `plain` only; it is not marked
    const calls: string[] = [];
    ctx.llm = { ...llm, create: async (p) => { calls.push(p.user); return result(TRIAGE) as never; } };
    const r = await triagePending(ctx);
    expect(calls).toHaveLength(1);
    expect(r.remaining).toBe(0);
    const rows = await db.select().from(items);
    expect(rows.find((i) => i.id === marked.id)!.status).toBe('new');
    expect(rows.find((i) => i.id === plain.id)!.status).toBe('triaged');
    // selection: a triaged backfill item is not picked by the daily pass
    await db.update(items).set({ status: 'triaged', triage: { ...TRIAGE, total: 16 } }).where(eq(items.id, marked.id));
    const decision = { forecast: 0, level: 0 as const, stories: 5, tenSlideModel: MODEL_SONNET, generate: true, reason: 'x' };
    expect(await selectItems(ctx, decision)).toEqual([plain.id]);
  });

  it('runBackfill flags the stored items of the range as backfill items', async () => {
    const stored = await addItem('2027-01-10T00:00:00Z');
    await runBackfill(deps(backfillLlm()), { from: FROM, to: TO, cap: 0 });
    expect((await db.select().from(items).where(eq(items.id, stored.id)))[0]!.backfill).toBe(true);
  });
});

describe('batch triage failures and reruns of empty months', () => {
  it('an errored, refused or missing triage answer becomes triage_failed (one retry later), never a crash', async () => {
    const a = await addItem('2027-01-05T00:00:00Z');
    const b = await addItem('2027-01-06T00:00:00Z');
    const c = await addItem('2027-01-07T00:00:00Z');
    const d = await addItem('2027-01-08T00:00:00Z');
    const llm = backfillLlm((id) => {
      if (id === a.id) return { customId: id, error: 'overloaded_error: try later' };
      if (id === b.id) return { customId: id, result: { stopReason: 'refusal', stopDetail: 'refusal: x', usage: { input_tokens: 100, output_tokens: 5 }, requestId: 'r', webUrls: [] } };
      if (id === c.id) return 'omit';
      return undefined;
    });
    const res = await runBackfill(deps(llm), { from: FROM, to: '2027-01-31', cap: 10 });
    expect(res.runs.every((r) => r.status === 'done')).toBe(true);
    const by = async (id: string) => (await db.select().from(items).where(eq(items.id, id)))[0]!;
    for (const x of [a, b, c]) {
      const row = await by(x.id);
      expect(row.status).toBe('triage_failed');
      expect((row.triage as { attempts: number }).attempts).toBe(1);
    }
    expect((await by(d.id)).status).not.toBe('triage_failed');
    // only the refusal produced a priced answer
    expect((await db.select().from(costLedger).where(eq(costLedger.kind, 'backfill'))).length).toBeGreaterThanOrEqual(2);
  });

  it('an orphan triage batch (submit started, no batch id) fails the run without submitting again', async () => {
    await addItem('2027-01-05T00:00:00Z');
    await db.insert(runs).values({ runKey: 'backfill-2027-01', trigger: 'manual', status: 'triaging', startedAt: NOW, counts: { triageBatch: { submittingAt: NOW.toISOString() } } });
    const llm = backfillLlm();
    const res = await runBackfill(deps(llm), { from: FROM, to: '2027-01-31', cap: 10 });
    expect(res.runs.at(-1)).toMatchObject({ key: 'backfill-2027-01', status: 'failed' });
    expect(res.runs.at(-1)!.note).toMatch(/possible orphan triage batch/);
    expect(llm.batches).toHaveLength(0);
  });

  it('a month that finished with no stories (budget refusal) is not skipped forever: it runs again with a fresh decision', async () => {
    for (const d of ['2027-01-05', '2027-01-12']) await addItem(`${d}T00:00:00Z`);
    const [r] = await db.insert(runs).values({ runKey: '2027-07-01-08', trigger: 'cron', status: 'done', startedAt: NOW }).returning();
    const [led] = await db.insert(costLedger).values({ runId: r!.id, provider: 'anthropic', model: MODEL_SONNET, kind: 'story', batch: true, tokensIn: 1, tokensOut: 1, usd: '149.9900', priceVersion: 'x', at: NOW }).returning();
    const llm = backfillLlm();
    const first = await runBackfill(deps(llm), { from: FROM, to: '2027-01-31', cap: 10 });
    expect(first.generated).toBe(0);
    const jan = (await db.select().from(runs).where(eq(runs.runKey, 'backfill-2027-01')))[0]!;
    expect(jan.status).toBe('done');
    expect((jan.budget as { generate: boolean }).generate).toBe(false);
    await db.delete(costLedger).where(eq(costLedger.id, led!.id)); // budget freed
    const second = await runBackfill(deps(llm), { from: FROM, to: '2027-01-31', cap: 10 });
    expect(second.runs.at(-1)).toMatchObject({ key: 'backfill-2027-01', status: 'done' });
    expect(second.generated).toBe(2);
  });
});

describe('cli', () => {
  it('a flag is not taken as the value of the previous flag', async () => {
    await expect(main(['--from', '--cap', '5', '--dry-run'])).rejects.toThrow(/--from needs a value/);
  });
});
