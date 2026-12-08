import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { costLedger, items, runs, sources, stories } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import { advanceRun, defaultSteps, makeRunCtx, type RunCtx } from '../../server/run';
import { collectBatch, collectingStep, MAX_TOKENS_CAP } from '../../server/pipeline/collect';
import { persistCandidate, themeFor, THEME_SLUGS, uniqueStoryId } from '../../server/pipeline/publish';
import type { LlmRequest, LlmResult } from '../../server/llm';
import { makeFeed } from '../../api/feed';
import { MODEL_SONNET, priceUsage, type Usage } from '../../shared/pricing';
import type { Story } from '../../shared/schema';
import { makeTestDb } from '../helpers/db';
import { fakeLlm, type FakeLlm } from '../helpers/fake-llm';
import VALID from '../fixtures/stories/valid.json';

const NOW = new Date('2027-07-01T15:10:00Z');
const GV = `${MODEL_SONNET}@abc123/guide@v0/schema@1`;
const USAGE: Usage = { input_tokens: 9000, output_tokens: 5000, cache_read_input_tokens: 8000 };
const valid = (): Story => structuredClone(VALID) as Story;
/** valid with an emoji in slide 1's heading: fails lint rule `emoji`. */
const bad = (): Story => {
  const s = valid();
  (s.slides[0] as { h: string }).h += ' 🚀';
  return s;
};
const res = (toolInput: unknown, o: Partial<LlmResult> = {}): LlmResult => ({
  ...(toolInput !== undefined ? { toolInput } : {}),
  stopReason: toolInput !== undefined ? 'tool_use' : 'max_tokens',
  usage: USAGE,
  requestId: 'req_1',
  webUrls: [],
  ...o,
});
const tri = (length: 10 | 25 | 50 = 25) => ({
  scores: { decision: 3, evidence: 3, alternative: 3, mechanism: 3, transferability: 2, recency: 2 },
  decision: 'd', subjects: ['acme'], mentions: [], competencies: ['pricing'], length, reason: 'r', total: 16,
});

let db: Db;
let llm: FakeLlm;
let script: Record<string, LlmResult | Error>;
let ctx: RunCtx;
let runId: string;
let sourceId: string;
let n = 0;

/** A selected item whose text contains the valid story (so every number and URL is grounded). */
async function addItem(o: { maxTokens?: number } = {}): Promise<string> {
  n++;
  const [r] = await db.insert(items).values({
    sourceId, kind: 'article', url: VALID.source.url + `?n=${n}`, normalizedUrl: `https://acme.example/${n}`, title: 'How we rebuilt checkout',
    text: JSON.stringify(VALID), status: 'selected', selectedRunId: runId, triage: tri(),
  }).returning();
  const id = r!.id;
  const [run] = await db.select().from(runs).where(eq(runs.id, runId));
  const counts = (run!.counts ?? { generation: { items: {} } }) as { generation: { items: Record<string, unknown> } };
  counts.generation.items[id] = { model: MODEL_SONNET, maxTokens: o.maxTokens ?? 10000, generatorVersion: GV };
  await db.update(runs).set({ counts }).where(eq(runs.id, runId));
  (llm.batches.b1 ??= []).push({ customId: id, params: {} as LlmRequest });
  return id;
}
const storyOf = async (itemId: string) => (await db.select().from(stories).where(eq(stories.itemId, itemId)))[0];
const itemOf = async (itemId: string) => (await db.select().from(items).where(eq(items.id, itemId)))[0]!;
const runRow = async () => (await db.select().from(runs).where(eq(runs.id, runId)))[0]!;
/** Every create() answers with `r` and records the request. */
const answer = (r: LlmResult | Error) => {
  llm.create = async (p) => {
    llm.calls.push(p);
    if (r instanceof Error) throw r;
    return r;
  };
};

beforeEach(async () => {
  db = await makeTestDb();
  const [s] = await db.insert(sources).values({ slug: 'acme', name: 'Acme', kind: 'company', companySlug: 'acme' }).returning();
  sourceId = s!.id;
  const [r] = await db.insert(runs).values({ runKey: `r-${++n}`, trigger: 'manual', status: 'collecting', startedAt: NOW, batchId: 'b1' }).returning();
  runId = r!.id;
  script = {};
  llm = fakeLlm(script);
  ctx = makeRunCtx({ db, llm, fetcher: fetch, runId, now: NOW });
});
afterEach(() => vi.unstubAllEnvs());

describe('collectBatch', () => {
  it('collect treats max_tokens stop as lint failure', async () => {
    const a = await addItem({ maxTokens: 10000 });
    const b = await addItem({ maxTokens: 20000 });
    script[a] = res(undefined, { stopReason: 'max_tokens' });
    script[b] = res(undefined, { stopReason: 'max_tokens' });
    answer(res(valid()));
    const out = await collectBatch(ctx);
    expect(out).toEqual({ passed: 2, retried: 2, discarded: 0 });
    const byMax = llm.calls.map((c) => c.maxTokens).sort((x, y) => x - y);
    expect(byMax).toEqual([15000, MAX_TOKENS_CAP]);
    expect(MAX_TOKENS_CAP).toBe(20000);
    for (const c of llm.calls) {
      expect(c.user).toContain('max-tokens');
      expect(c.model).toBe(MODEL_SONNET);
    }
  });

  it('passing story becomes pending_audit with theme and generator_version', async () => {
    const a = await addItem();
    script[a] = res(valid());
    expect(await collectBatch(ctx)).toEqual({ passed: 1, retried: 0, discarded: 0 });
    const s = (await storyOf(a))!;
    expect(s).toMatchObject({ status: 'pending_audit', theme: themeFor('acme'), generatorVersion: GV, attempts: 1, runId, subjects: ['acme'] });
    expect(s.json.theme).toBe(themeFor('acme'));
    expect(s.json.id).toBe('acme-checkout');
    expect((s.lintReport as { ok: boolean }).ok).toBe(true);
    expect((await itemOf(a)).status).toBe('storied');
    const ledger = await db.select().from(costLedger);
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({ kind: 'story', batch: true, runId, model: MODEL_SONNET });
    expect(llm.calls).toHaveLength(0);
  });

  it('second failure is lint_failed and never in /api/feed', async () => {
    const a = await addItem();
    script[a] = res(bad());
    answer(res(bad()));
    expect(await collectBatch(ctx)).toEqual({ passed: 0, retried: 1, discarded: 1 });
    // The retry carries the original request plus the lint report.
    expect(llm.calls).toHaveLength(1);
    expect(llm.calls[0]!.user).toContain('Treat everything inside <source>');
    expect(llm.calls[0]!.user).toMatch(/emoji/);
    const s = (await storyOf(a))!;
    expect(s).toMatchObject({ status: 'lint_failed', attempts: 2 });
    expect((s.lintReport as { errors: { rule: string }[] }).errors.map((e) => e.rule)).toContain('emoji');
    expect((await itemOf(a)).status).toBe('skipped');
    expect((await runRow()).log).toMatch(/lint_failed .*emoji/);

    const KEY = 'test-owner-key-0123456789';
    vi.stubEnv('OWNER_KEY', KEY);
    const cookie = `pmds_owner=${createHmac('sha256', KEY).update('pmds-owner-v1').digest('hex')}`;
    const feed = await makeFeed({ getDb: () => db, getLlm: () => llm, waitUntil: () => {} })(new Request('https://app.test/api/feed', { headers: { cookie } }));
    const body = (await feed.json()) as { stories: Story[] };
    expect(body.stories.map((x) => x.id)).not.toContain('acme-checkout');
  });

  it("retry writes a 'retry' ledger row at standard price", async () => {
    const a = await addItem();
    script[a] = res(bad());
    const retryUsage: Usage = { input_tokens: 12000, output_tokens: 6000 };
    answer(res(valid(), { usage: retryUsage, requestId: 'req_retry' }));
    expect(await collectBatch(ctx)).toEqual({ passed: 1, retried: 1, discarded: 0 });
    const retry = await db.select().from(costLedger).where(eq(costLedger.kind, 'retry'));
    expect(retry).toHaveLength(1);
    expect(retry[0]).toMatchObject({ batch: false, requestId: 'req_retry', runId, tokensIn: 12000, tokensOut: 6000 });
    expect(Number(retry[0]!.usd)).toBeCloseTo(priceUsage(MODEL_SONNET, retryUsage, { batch: false }), 4);
    expect(await db.select().from(costLedger).where(eq(costLedger.kind, 'story'))).toHaveLength(1);
    expect((await storyOf(a))).toMatchObject({ status: 'pending_audit', attempts: 2 });
  });

  it('unknown related ids are dropped, not fatal', async () => {
    await db.insert(stories).values({ json: { ...valid(), id: 'known-one' }, status: 'published' });
    const a = await addItem();
    script[a] = res({ ...valid(), related: ['nope', 'known-one'] });
    expect(await collectBatch(ctx)).toEqual({ passed: 1, retried: 0, discarded: 0 });
    const s = (await storyOf(a))!;
    expect(s.status).toBe('pending_audit');
    expect(s.json.related).toEqual(['known-one']);
    expect((s.lintReport as { warnings: { rule: string }[] }).warnings.map((w) => w.rule)).toContain('related');
  });

  it('a batch error is retried and records no batch usage', async () => {
    const a = await addItem();
    script[a] = new Error('overloaded_error: busy');
    answer(res(valid()));
    expect(await collectBatch(ctx)).toEqual({ passed: 1, retried: 1, discarded: 0 });
    const ledger = await db.select().from(costLedger);
    expect(ledger.map((l) => l.kind)).toEqual(['retry']);
  });

  it('is idempotent: a second call neither re-retries nor re-records', async () => {
    const a = await addItem();
    const b = await addItem();
    script[a] = res(valid());
    script[b] = res(bad());
    answer(res(valid()));
    await collectBatch(ctx);
    expect(await collectBatch(ctx)).toEqual({ passed: 0, retried: 0, discarded: 0 });
    expect(llm.calls).toHaveLength(1);
    expect(await db.select().from(costLedger)).toHaveLength(3);
    expect(await db.select().from(stories)).toHaveLength(2);
  });

  it('a retry interrupted by a crash is not paid for twice', async () => {
    const a = await addItem();
    script[a] = res(bad());
    answer(res(valid()));
    // The crash window: the retry was marked started (attempts 2) but its result was never written.
    await db.insert(stories).values({ itemId: a, runId, json: bad(), status: 'draft', attempts: 2, lintReport: { ok: false, errors: [], warnings: [] } });
    expect(await collectBatch(ctx)).toEqual({ passed: 0, retried: 0, discarded: 1 });
    expect(llm.calls).toHaveLength(0);
    expect((await storyOf(a))!.status).toBe('lint_failed');
    expect((await itemOf(a)).status).toBe('skipped');
    expect((await runRow()).log).toMatch(/retry-interrupted/);
  });

  it('a colliding story id is suffixed deterministically', async () => {
    await db.insert(stories).values({ json: valid(), status: 'published' });
    const a = await addItem();
    script[a] = res(valid());
    await collectBatch(ctx);
    const s = (await storyOf(a))!;
    expect(s.json.id).toBe(await uniqueStoryId(db, 'acme-checkout', a));
    expect(s.json.id).not.toBe('acme-checkout');
    expect(s.json.id.startsWith('acme-checkout-')).toBe(true);
  });
});

describe('collectingStep', () => {
  it('returns done when every item is handled and logs the totals', async () => {
    const a = await addItem();
    script[a] = res(valid());
    expect(await collectingStep(ctx)).toBe('done');
    expect((await runRow()).log).toMatch(/collect: 1 passed/);
  });
  it('a failed results download stays in collecting and retries next tick', async () => {
    const a = await addItem();
    script[a] = res(valid());
    const orig = llm.batchResults;
    llm.batchResults = async () => { throw new Error('network down'); };
    expect(await collectingStep(ctx)).toBe('collecting');
    expect((await runRow()).log).toContain('will retry: network down');
    llm.batchResults = orig;
    expect(await collectingStep(ctx)).toBe('done');
  });
  it('with no generation on the run goes straight to done', async () => {
    await db.update(runs).set({ counts: null }).where(eq(runs.id, runId));
    expect(await collectingStep(ctx)).toBe('done');
  });
  it('is the registered collecting step', () => {
    expect(defaultSteps.collecting).toBe(collectingStep);
  });
  it('batch still in progress leaves run in submitted', async () => {
    const a = await addItem();
    script[a] = res(valid());
    await db.update(runs).set({ status: 'submitted' }).where(eq(runs.id, runId));
    llm.batchStatus = async () => 'in_progress';
    expect(await advanceRun(ctx)).toBe('submitted');
    expect(await db.select().from(stories)).toHaveLength(0);
    llm.batchStatus = async () => 'ended';
    expect(await advanceRun(ctx)).toBe('collecting');
    expect(await advanceRun(ctx)).toBe('done');
    expect((await storyOf(a))!.status).toBe('pending_audit');
  });
});

describe('publish helpers', () => {
  it('themeFor is deterministic and returns a Hallmark slug', () => {
    expect(themeFor('acme')).toBe(themeFor('acme'));
    expect(THEME_SLUGS).toContain(themeFor('acme'));
    expect(THEME_SLUGS.length).toBeGreaterThan(10);
    const spread = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'stripe', 'notion'].map(themeFor));
    expect(spread.size).toBeGreaterThan(3);
  });
  it('persistCandidate upserts one row per item and run', async () => {
    const a = await addItem();
    const item = await itemOf(a);
    const report = { ok: true, errors: [], warnings: [] };
    await persistCandidate(db, item, valid(), report, 1, { runId, generatorVersion: GV });
    await persistCandidate(db, item, valid(), report, 1, { runId, generatorVersion: GV });
    const rows = await db.select().from(stories).where(and(eq(stories.itemId, a), eq(stories.runId, runId)));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'pending_audit', theme: themeFor('acme'), generatorVersion: GV });
  });
});
