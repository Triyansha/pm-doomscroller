import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { costLedger, items, runs, sources, stories } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import { makeRunCtx, type RunCtx } from '../../server/run';
import type { BudgetDecision } from '../../server/budget';
import {
  estimateLevels, medianRunCost, relatedCandidates, remainingRuns, selectingStep, submitGeneration, STORY_TOOL,
} from '../../server/pipeline/generate';
import { buildSystemPrompt } from '../../server/pipeline/prompt';
import { MODEL_HAIKU, MODEL_SONNET, priceUsage } from '../../shared/pricing';
import { SCHEMA_VERSION, storyJsonSchema } from '../../shared/schema';
import { makeTestDb } from '../helpers/db';
import { fakeLlm, type FakeLlm } from '../helpers/fake-llm';

const NOW = new Date('2027-07-01T15:10:00Z'); // 08:10 LA, 1 July
let db: Db;
let llm: FakeLlm;
let ctx: RunCtx;
let runId: string;
let sourceId: string;
let n = 0;

const dec = (o: Partial<BudgetDecision> = {}): BudgetDecision => ({
  forecast: 10, level: 0, stories: 5, tenSlideModel: MODEL_SONNET, generate: true, reason: 'ok', ...o,
});
const tri = (length: 10 | 25 | 50, o: { subjects?: string[]; competencies?: string[]; total?: number } = {}) => ({
  scores: { decision: 3, evidence: 3, alternative: 3, mechanism: 3, transferability: 2, recency: 2 },
  decision: 'd', subjects: o.subjects ?? ['exa'], mentions: [], competencies: o.competencies ?? ['pricing'], length, reason: 'r', total: 16,
});
async function add(length: 10 | 25 | 50, o: { status?: string; text?: string; subjects?: string[] } = {}) {
  n++;
  const [r] = await db.insert(items).values({
    sourceId, kind: 'article', url: `https://x.test/${n}`, normalizedUrl: `https://x.test/${n}`, title: `T${n}`,
    text: o.text ?? `Body ${n}`, status: o.status ?? 'selected', triage: tri(length, { subjects: o.subjects }),
  }).returning();
  return r!.id;
}
const run = async () => (await db.select().from(runs).where(eq(runs.id, runId)))[0]!;

beforeEach(async () => {
  db = await makeTestDb();
  const [s] = await db.insert(sources).values({ slug: 'exa', name: 'Exa blog', kind: 'company', companySlug: 'exa' }).returning();
  sourceId = s!.id;
  const [r] = await db.insert(runs).values({ runKey: `r-${++n}`, trigger: 'manual', status: 'selecting', startedAt: NOW }).returning();
  runId = r!.id;
  llm = fakeLlm({});
  ctx = makeRunCtx({ db, llm, fetcher: fetch, runId, now: NOW });
});

describe('submitGeneration', () => {
  it('system prompt is marked for caching', async () => {
    const id = await add(25);
    const batchId = await submitGeneration(ctx, [id], dec());
    const [req] = llm.batches[batchId]!;
    expect(req!.params.system).toHaveLength(1);
    expect(req!.params.system[0]!.cache).toBe(true);
    expect(req!.params.system[0]!.text).toBe(buildSystemPrompt('.', ['exa']).text);
  });
  it('a 50-slide item gets maxTokens 20000', async () => {
    const a = await add(50);
    const b = await add(10);
    const c = await add(25);
    const batchId = await submitGeneration(ctx, [a, b, c], dec());
    const reqs = llm.batches[batchId]!;
    expect(reqs.map((r) => r.customId)).toEqual([a, b, c]);
    expect(reqs.map((r) => r.params.maxTokens)).toEqual([20000, 4000, 10000]);
    for (const r of reqs) {
      expect(r.params.tool).toEqual({ name: STORY_TOOL, inputSchema: storyJsonSchema() });
      expect(r.params.webSearch).toBeUndefined();
      expect(r.params.model).toBe(MODEL_SONNET);
    }
  });
  it('at level 2 only 10-slide cases use the Haiku model', async () => {
    const a = await add(10);
    const b = await add(25);
    const batchId = await submitGeneration(ctx, [a, b], dec({ level: 2, stories: 3, tenSlideModel: MODEL_HAIKU }));
    expect(llm.batches[batchId]!.map((r) => r.params.model)).toEqual([MODEL_HAIKU, MODEL_SONNET]);
  });
  it('stores batch_id and the per-item generator_version on the run', async () => {
    const a = await add(25);
    const batchId = await submitGeneration(ctx, [a], dec());
    const r = await run();
    expect(r.batchId).toBe(batchId);
    const g = (r.counts as { generation: { items: Record<string, { generatorVersion: string; model: string; maxTokens: number }> } }).generation;
    const { version } = buildSystemPrompt('.', ['exa']);
    expect(g.items[a]).toEqual({ model: MODEL_SONNET, maxTokens: 10000, generatorVersion: `${MODEL_SONNET}@${version}/guide@v0/schema@${SCHEMA_VERSION}` });
  });
  it('is a no-op when the run already has a batch', async () => {
    const a = await add(25);
    await db.update(runs).set({ batchId: 'existing' }).where(eq(runs.id, runId));
    expect(await submitGeneration(ctx, [a], dec())).toBe('existing');
    expect(Object.keys(llm.batches)).toHaveLength(0);
  });
});

describe('relatedCandidates', () => {
  it('up to 10 published stories, same subject first, then a shared competency', async () => {
    const mk = (id: string, subjects: string[], competencies: string[], status = 'published') =>
      db.insert(stories).values({ json: { id, slides: [{ kind: 'text', id: 's1', h: `H ${id}` }] } as never, subjects, competencies, status });
    await mk('comp-only', ['uber'], ['pricing']);
    await mk('same-subj', ['exa'], ['strategy']);
    await mk('draft', ['exa'], ['pricing'], 'draft');
    await mk('unrelated', ['uber'], ['critique']);
    for (let i = 0; i < 10; i++) await mk(`more-${i}`, ['lyft'], ['pricing']);
    const got = await relatedCandidates(db, tri(25));
    expect(got).toHaveLength(10);
    expect(got[0]).toEqual({ id: 'same-subj', h: 'H same-subj', subjects: ['exa'] });
    expect(got.map((g) => g.id)).not.toContain('draft');
    expect(got.map((g) => g.id)).not.toContain('unrelated');
  });
});

describe('budget inputs', () => {
  it('estimateLevels: worst-case 5 / 3 at Sonnet batch, 3 with 10-slide at Haiku', () => {
    const sys = 35_000;
    const c = [
      { length: 50 as const, userChars: 7_000 },
      { length: 25 as const, userChars: 7_000 },
      { length: 10 as const, userChars: 7_000 },
      { length: 10 as const, userChars: 3_500 },
    ];
    const cost = (model: typeof MODEL_SONNET | typeof MODEL_HAIKU, chars: number, out: number) =>
      priceUsage(model, { input_tokens: Math.ceil(chars / 3.5), output_tokens: out }, { batch: true });
    const e = estimateLevels(c, sys);
    const s50 = cost(MODEL_SONNET, 42_000, 20000), s25 = cost(MODEL_SONNET, 42_000, 10000);
    const s10 = cost(MODEL_SONNET, 42_000, 4000), s10b = cost(MODEL_SONNET, 38_500, 4000);
    expect(e.l0).toBeCloseTo(s50 + s25 + s10 + s10b, 6);
    expect(e.l1).toBeCloseTo(s50 + s25 + s10, 6);
    expect(e.l2).toBeCloseTo(s50 + s25 + cost(MODEL_HAIKU, 42_000, 4000), 6);
    expect(estimateLevels([], sys)).toEqual({ l0: 0, l1: 0, l2: 0 });
  });
  it('remainingRuns counts 08:00 and 18:00 LA slots left this LA month after now', () => {
    expect(remainingRuns(new Date('2027-07-31T15:10:00Z'))).toBe(1); // 31 Jul 08:10 LA: only 18:00 left
    expect(remainingRuns(new Date('2027-08-01T01:10:00Z'))).toBe(0); // 31 Jul 18:10 LA
    expect(remainingRuns(NOW)).toBe(61); // 1 Jul 08:10 LA: 18:00 today + 30 days x 2
  });
  it('medianRunCost: median of the last 10 runs with spend, 0 with no history', async () => {
    expect(await medianRunCost(db, runId)).toBe(0);
    for (const [i, usd] of [1, 2, 3, 10].entries()) {
      const [r] = await db.insert(runs).values({ runKey: `old-${i}`, trigger: 'cron', status: 'done', startedAt: new Date(NOW.getTime() - (i + 1) * 3_600_000) }).returning();
      await db.insert(costLedger).values([
        { runId: r!.id, provider: 'anthropic', model: MODEL_SONNET, kind: 'story', usd: (usd / 2).toFixed(4) },
        { runId: r!.id, provider: 'anthropic', model: MODEL_SONNET, kind: 'story', usd: (usd / 2).toFixed(4) },
      ]);
    }
    await db.insert(costLedger).values({ runId, provider: 'anthropic', model: MODEL_HAIKU, kind: 'triage', usd: '50.0000' });
    expect(await medianRunCost(db, runId)).toBeCloseTo(2.5, 6);
  });
});

describe('selectingStep', () => {
  it('decides the budget, selects, submits and moves to submitted', async () => {
    const a = await add(25, { status: 'triaged' });
    expect(await selectingStep(ctx)).toBe('submitted');
    const r = await run();
    expect(r.batchId).toBe('fake_batch_1');
    expect((r.budget as BudgetDecision).level).toBe(0);
    expect(llm.batches.fake_batch_1!.map((x) => x.customId)).toEqual([a]);
    expect(r.log).toContain('budget: level 0');
  });
  it('is a no-op once batch_id is set', async () => {
    await add(25, { status: 'triaged' });
    await db.update(runs).set({ batchId: 'b1' }).where(eq(runs.id, runId));
    expect(await selectingStep(ctx)).toBe('submitted');
    expect(Object.keys(llm.batches)).toHaveLength(0);
  });
  it('goes to done without a batch when the budget says no generation', async () => {
    await add(25, { status: 'triaged' });
    await db.insert(costLedger).values({ provider: 'anthropic', model: MODEL_SONNET, kind: 'story', usd: '100.0000', at: NOW });
    expect(await selectingStep(ctx)).toBe('done');
    const r = await run();
    expect(r.batchId).toBeNull();
    expect((r.budget as BudgetDecision).generate).toBe(false);
    expect(r.log).toContain('no generation:');
    expect(Object.keys(llm.batches)).toHaveLength(0);
  });
  it('goes to done when nothing is selected', async () => {
    expect(await selectingStep(ctx)).toBe('done');
    expect((await run()).log).toContain('no generation: nothing selected');
    expect(Object.keys(llm.batches)).toHaveLength(0);
  });
  it('reuses the stored decision on a re-run', async () => {
    await add(25, { status: 'triaged' });
    const stored = dec({ level: 1, stories: 3, reason: 'stored' });
    await db.update(runs).set({ budget: stored }).where(eq(runs.id, runId));
    expect(await selectingStep(ctx)).toBe('submitted');
    expect((await run()).budget).toEqual(stored);
  });
});
