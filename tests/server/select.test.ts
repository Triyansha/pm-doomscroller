import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { items, runs, sources, stories, submissions } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import { makeRunCtx, type RunCtx } from '../../server/run';
import { MAX_ITEM_AGE_DAYS, selectItems, tooOld } from '../../server/pipeline/select';
import type { BudgetDecision } from '../../server/budget';
import { makeTestDb } from '../helpers/db';
import { fakeLlm } from '../helpers/fake-llm';

const NOW = new Date('2027-07-01T15:10:00Z');
const DAY = 86_400_000;
let db: Db;
let sourceId: string;
let ctx: RunCtx;
let n = 0;
const dec = (stories: 5 | 3 | 0 = 5, generate = true): BudgetDecision => ({
  forecast: 10, level: 0, stories, tenSlideModel: 'x' as never, generate, reason: 't',
});
beforeEach(async () => {
  db = await makeTestDb();
  const [s] = await db.insert(sources).values({ slug: 'netflix', name: 'Netflix Tech', kind: 'company' }).returning();
  sourceId = s!.id;
  const [r] = await db.insert(runs).values({ runKey: `r-${++n}`, trigger: 'manual', status: 'selecting', startedAt: NOW }).returning();
  ctx = makeRunCtx({ db, llm: fakeLlm({}), fetcher: fetch, runId: r!.id, now: NOW });
});

/** total = sum of six scores; spread a total over the six slots (max 18). */
function scoresFor(total: number) {
  const k = ['decision', 'evidence', 'alternative', 'mechanism', 'transferability', 'recency'] as const;
  const o: Record<string, number> = {};
  let left = total;
  for (const key of k) { o[key] = Math.min(3, left); left -= o[key]!; }
  return o;
}
async function add(total: number, o: { subjects?: string[]; competencies?: string[]; status?: string; sub?: boolean; daysOld?: number } = {}) {
  n++;
  const [r] = await db.insert(items).values({
    sourceId, kind: 'article', url: `https://x.test/${n}`, normalizedUrl: `https://x.test/${n}`, title: `P${n}`,
    status: o.status ?? 'triaged',
    ...(o.daysOld !== undefined ? { publishedAt: new Date(NOW.getTime() - o.daysOld * DAY) } : {}),
    triage: { scores: scoresFor(total), decision: 'd', subjects: o.subjects ?? [`s${n}`], mentions: [], competencies: o.competencies ?? ['strategy'], length: 25, reason: 'r' },
  }).returning();
  if (o.sub) await db.insert(submissions).values({ kind: 'article', status: 'ingested', itemId: r!.id });
  return r!.id;
}
async function publish(competencies: string[], daysAgo: number) {
  await db.insert(stories).values({ json: {} as never, competencies, status: 'published', publishedAt: new Date(NOW.getTime() - daysAgo * DAY) });
}
const status = async (id: string) => (await db.select().from(items).where(eq(items.id, id)))[0]!.status;

describe('freshness guard', () => {
  it('tooOld: past the limit is old; undated is never old', () => {
    expect(tooOld(new Date(NOW.getTime() - (MAX_ITEM_AGE_DAYS + 1) * DAY), NOW)).toBe(true);
    expect(tooOld(new Date(NOW.getTime() - (MAX_ITEM_AGE_DAYS - 1) * DAY), NOW)).toBe(false);
    expect(tooOld(null, NOW)).toBe(false);
  });
  it('a twice-daily run leaves out feed items older than the limit, whatever they score', async () => {
    const old = await add(18, { daysOld: MAX_ITEM_AGE_DAYS + 30 });
    const fresh = await add(10, { daysOld: 2 });
    const undated = await add(9);
    expect(await selectItems(ctx, dec(3))).toEqual([fresh, undated]);
    expect(await status(old)).toBe('triaged');
  });
  it('an old submission is still taken (every link the owner adds is ingested)', async () => {
    const s = await add(5, { sub: true, daysOld: 400 });
    expect(await selectItems(ctx, dec(3))).toEqual([s]);
  });
});

describe('selectItems', () => {
  it('accepts the triage jsonb as triage stores it (with total)', async () => {
    const a = await add(15);
    const [row] = await db.select().from(items).where(eq(items.id, a));
    await db.update(items).set({ triage: { ...(row!.triage as object), total: 15 } }).where(eq(items.id, a));
    expect(await selectItems(ctx, dec(3))).toEqual([a]);
  });
  it('three Netflix items at the top yield only two Netflix picks', async () => {
    const a = await add(18, { subjects: ['netflix'] });
    const b = await add(17, { subjects: ['netflix'] });
    const c = await add(16, { subjects: ['netflix'] });
    const d = await add(11, { subjects: ['uber'] });
    const got = await selectItems(ctx, dec(3));
    expect(got).toEqual([a, b, d]);
    expect(await status(c)).toBe('triaged');
    expect(await status(a)).toBe('selected');
  });
  it('an item covering two subjects uses a slot for each', async () => {
    const a = await add(18, { subjects: ['netflix', 'uber'] });
    const b = await add(17, { subjects: ['netflix', 'uber'] });
    const c = await add(16, { subjects: ['uber'] });
    const d = await add(15, { subjects: ['netflix'] });
    const e = await add(12, { subjects: ['other'] });
    expect(await selectItems(ctx, dec(5))).toEqual([a, b, e]);
    expect(await status(c)).toBe('triaged');
    expect(await status(d)).toBe('triaged');
  });
  it('a submission scoring 10 beats a feed item scoring 16', async () => {
    await add(16); await add(16); await add(16);
    const s = await add(10, { sub: true });
    const got = await selectItems(ctx, dec(3));
    expect(got[0]).toBe(s);
    expect(got).toHaveLength(3);
  });
  it('submissions over the budget are all kept and the overflow is logged', async () => {
    for (let i = 0; i < 4; i++) await add(10 + i, { sub: true });
    await add(18);
    const got = await selectItems(ctx, dec(3));
    expect(got).toHaveLength(4);
    const [r] = await db.select().from(runs).where(eq(runs.id, ctx.runId));
    expect(r!.log).toMatch(/submissions exceed/);
  });
  it('a submission always makes the cut, however low it scores', async () => {
    const s = await add(3, { sub: true });
    const a = await add(14); const b = await add(13); const c = await add(12);
    expect(await selectItems(ctx, dec(3))).toEqual([s, a, b]); // forced first, over higher feed items
    expect(await status(c)).toBe('triaged');
  });
  it('thin competency gets +2, once, and not for recently covered ones', async () => {
    await publish(['strategy'], 10);
    await publish(['pricing'], 40); // too old: pricing is thin
    const covered = await add(14, { competencies: ['strategy'] });
    const thin = await add(13, { competencies: ['pricing'] });
    const two = await add(11, { competencies: ['pricing', 'metrics'] }); // +2 once: 13, not 15
    const got = await selectItems(ctx, dec(3));
    expect(got).toEqual([thin, covered, two]); // 15, 14, 13
  });
  it('a draft or unpublished story does not cover a competency', async () => {
    await db.insert(stories).values({ json: {} as never, competencies: ['pricing'], status: 'draft', publishedAt: new Date(NOW.getTime() - DAY) });
    const a = await add(13, { competencies: ['strategy'] });
    const b = await add(12, { competencies: ['pricing'] });
    await publish(['strategy'], 1);
    expect(await selectItems(ctx, dec(3))).toEqual([b, a]);
  });
  it('decision.stories 0 or generate false selects nothing', async () => {
    const a = await add(18);
    expect(await selectItems(ctx, dec(0))).toEqual([]);
    expect(await selectItems(ctx, dec(5, false))).toEqual([]);
    expect(await status(a)).toBe('triaged');
  });
  it('only triaged items are eligible', async () => {
    await add(18, { status: 'skipped' }); await add(18, { status: 'new' }); await add(18, { status: 'storied' });
    const t = await add(11);
    expect(await selectItems(ctx, dec(5))).toEqual([t]);
  });
  it('is idempotent per run and leaves other triaged items for later runs', async () => {
    const a = await add(18); const b = await add(17); const c = await add(16);
    const first = await selectItems(ctx, dec(3));
    await add(18);
    expect(await selectItems(ctx, dec(3))).toEqual(first);
    expect(first).toEqual([a, b, c]);
    const [r] = await db.insert(runs).values({ runKey: 'r-later', trigger: 'manual', status: 'selecting', startedAt: NOW }).returning();
    const later = makeRunCtx({ db, llm: fakeLlm({}), fetcher: fetch, runId: r!.id, now: NOW });
    expect(await selectItems(later, dec(3))).toHaveLength(1);
  });
  it('replays after status advances, in the original order, selecting nothing new', async () => {
    const a = await add(12); const b = await add(18); const c = await add(15);
    const first = await selectItems(ctx, dec(3));
    expect(first).toEqual([b, c, a]);
    await db.update(items).set({ status: 'storied' }).where(eq(items.id, b));
    await add(18);
    expect(await selectItems(ctx, dec(3))).toEqual(first);
    expect(await selectItems(ctx, dec(5))).toEqual(first);
  });
  it('an item already claimed by another run is not returned or overwritten', async () => {
    const a = await add(18); const b = await add(17);
    const [r] = await db.insert(runs).values({ runKey: 'r-other', trigger: 'manual', status: 'selecting', startedAt: NOW }).returning();
    await db.update(items).set({ status: 'selected', selectedRunId: r!.id, selectedRank: 0 }).where(eq(items.id, a));
    expect(await selectItems(ctx, dec(3))).toEqual([b]);
    expect((await db.select().from(items).where(eq(items.id, a)))[0]!.selectedRunId).toBe(r!.id);
  });
});

describe('research papers are outside the story budget (owner, 2026-12-21: 5 a day)', () => {
  it('papers are all taken and the feed still fills the run\'s 3 slots', async () => {
    const [rs] = await db.insert(sources).values({ slug: 'research-papers', name: 'Research papers', kind: 'publication', category: 'research-papers' }).returning();
    const papers: string[] = [];
    for (let i = 0; i < 5; i++) {
      n++;
      const [r] = await db.insert(items).values({
        sourceId: rs!.id, kind: 'article', url: `https://arxiv.org/html/${n}`, normalizedUrl: `https://arxiv.org/html/${n}`, title: `paper ${n}`, status: 'triaged',
        triage: { scores: scoresFor(8), decision: '', subjects: [], mentions: [], competencies: ['technical'], length: 50, reason: 'r' },
      }).returning();
      await db.insert(submissions).values({ kind: 'article', status: 'ingested', itemId: r!.id, sourceId: rs!.id });
      papers.push(r!.id);
    }
    const feed = [await add(15), await add(14), await add(13), await add(12)];
    const got = await selectItems(ctx, dec(3));
    expect(new Set(got)).toEqual(new Set([...papers, ...feed.slice(0, 3)]));
  });
  it('no papers either when the budget allows no stories', async () => {
    expect(await selectItems(ctx, dec(0))).toEqual([]);
  });
});
