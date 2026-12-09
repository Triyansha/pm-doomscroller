import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { makeRunDetail } from '../../server/routes/runs';
import { makeFeed } from '../../server/routes/feed';
import { makeAuditResult } from '../../server/routes/audit/result';
import { costLedger, runs, stories } from '../../server/db/schema';
import { bumpCounts, CANONICAL_COUNTS } from '../../server/counts';
import { makeRunCtx, startRun } from '../../server/run';
import { staleBanner } from '../../server/health';
import { fakeLlm } from '../helpers/fake-llm';
import { makeTestDb } from '../helpers/db';
import VALID from '../fixtures/stories/valid.json';
import type { Db } from '../../server/db/client';
import type { Story } from '../../shared/schema';

const KEY = 'test-owner-key-0123456789';
const cookie = `pmds_owner=${createHmac('sha256', KEY).update('pmds-owner-v1').digest('hex')}`;
const SLOT = new Date('2027-07-01T15:10:00Z'); // LA 08:10
const story = (id: string): Story => ({ ...(structuredClone(VALID) as Story), id });

let db: Db;
beforeEach(async () => {
  vi.stubEnv('OWNER_KEY', KEY);
  vi.stubEnv('AUDIT_SECRET', 'audit-secret-0123456789');
  db = await makeTestDb();
});
afterEach(() => vi.unstubAllEnvs());

const detail = (id: string) =>
  makeRunDetail({ getDb: () => db })(new Request(`https://app.test/api/runs/${id}`, { headers: { cookie } }));
const ctxFor = (runId: string) => makeRunCtx({ db, llm: fakeLlm({}), fetcher: fetch, runId, now: SLOT });

describe('run counts and log', () => {
  it('counts include fetched, failed, new, duplicate, near_duplicate, triaged, selected, generated, lint_failed, retried, published, usd', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    const res = await detail(runId);
    expect(res.status).toBe(200);
    const b = (await res.json()) as { run: { counts: Record<string, number> } };
    for (const k of CANONICAL_COUNTS) expect(b.run.counts, k).toHaveProperty(k, 0);
    expect([...CANONICAL_COUNTS]).toEqual(['fetched', 'failed', 'new', 'duplicate', 'near_duplicate', 'triaged', 'selected', 'generated', 'lint_failed', 'retried', 'published', 'usd']);
  });

  it('bumpCounts adds to a key and keeps nested keys', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    await db.update(runs).set({ counts: sql`counts || '{"generation":{"items":{"a":1}},"fetchCursor":"c1"}'::jsonb` }).where(eq(runs.id, runId));
    const ctx = ctxFor(runId);
    await bumpCounts(ctx, { triaged: 3, selected: 2 });
    await bumpCounts(ctx, { triaged: 4 });
    const [r] = await db.select().from(runs).where(eq(runs.id, runId));
    expect(r!.counts).toMatchObject({ triaged: 7, selected: 2, fetchCursor: 'c1', generation: { items: { a: 1 } } });
  });

  it('log lines start with HH:MM:SS in LA time', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    await ctxFor(runId).log('fetch 3 feeds');
    const [r] = await db.select().from(runs).where(eq(runs.id, runId));
    expect(r!.log).toMatch(/^08:1\d:\d\d fetch 3 feeds\n$/);
  });

  it('usd is the sum of the run ledger, computed on read', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    for (const usd of ['0.1250', '0.0500'])
      await db.insert(costLedger).values({ runId, provider: 'anthropic', model: 'm', kind: 'story', usd });
    const b = (await (await detail(runId)).json()) as { run: { counts: { usd: number } } };
    expect(b.run.counts.usd).toBeCloseTo(0.175, 4);
  });

  it('audit result bumps the run published count', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    await db.insert(stories).values({ json: story('a'), status: 'pending_audit', runId });
    const post = makeAuditResult({ getDb: () => db, now: () => SLOT });
    const res = await post(new Request('https://app.test/x', { method: 'POST', headers: { authorization: 'Bearer audit-secret-0123456789' }, body: JSON.stringify({ id: 'a', issues: [] }) }));
    expect(res.status).toBe(200);
    const b = (await (await detail(runId)).json()) as { run: { counts: { published: number } } };
    expect(b.run.counts.published).toBe(1);
  });
});

describe('GET /api/runs/:id', () => {
  it('requires the owner cookie, 404s on unknown ids', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    const anon = await makeRunDetail({ getDb: () => db })(new Request(`https://app.test/api/runs/${runId}`));
    expect(anon.status).toBe(401);
    expect((await detail('00000000-0000-0000-0000-000000000000')).status).toBe(404);
    expect((await detail('not-a-uuid')).status).toBe(404);
  });

  it('returns the log, discarded stories with their rules, and the budget decision', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    const budget = { forecast: 12, level: 1, stories: 3, tenSlideModel: 'm', generate: true, reason: 'tight' };
    await db.update(runs).set({ budget, log: '08:10:00 fetch 1 feeds\n' }).where(eq(runs.id, runId));
    await db.insert(stories).values([
      { json: story('lf'), status: 'lint_failed', runId, lintReport: { ok: false, errors: [{ rule: 'banned-phrase', text: 'x' }, { rule: 'slide-count', text: 'y' }], warnings: [] } },
      { json: story('af'), status: 'audit_failed', runId, lintReport: { ok: true, errors: [], warnings: [], audit: { at: 'z', issues: [{ kind: 'sideways' }, { kind: 'sideways' }] } } },
      { json: story('ok'), status: 'published', runId },
    ]);
    const b = (await (await detail(runId)).json()) as { run: { id: string; log?: unknown }; log: string; discarded: { itemId: string | null; storyId: string; rules: string[] }[]; budget: unknown };
    expect(b.run.id).toBe(runId);
    expect(b.log).toBe('08:10:00 fetch 1 feeds\n');
    expect(b.budget).toEqual(budget);
    expect(b.discarded.map((d) => [d.storyId, d.rules]).sort()).toEqual([
      ['af', ['sideways']],
      ['lf', ['banned-phrase', 'slide-count']],
    ]);
  });
});

describe('staleBanner', () => {
  const insertRun = (key: string, startedAt: string) => db.insert(runs).values({ runKey: key, trigger: 'cron', status: 'done', startedAt: new Date(startedAt) });
  const publish = (id: string, at: string) => db.insert(stories).values({ json: story(id), status: 'published', publishedAt: new Date(at) });

  it('stale banner after 10:01 LA with no 08 publish', async () => {
    await insertRun('2027-06-30-18', '2027-07-01T01:00:00Z');
    await publish('y', '2027-07-01T01:30:00Z'); // yesterday 18:30 LA
    const now = new Date('2027-07-01T17:01:00Z'); // 10:01 LA
    expect(await staleBanner(db, now)).toBe("The 8 a.m. run hasn't finished. Last good run: yesterday 6 p.m.");
  });

  it('stale banner when no run exists for the slot at all (crons off)', async () => {
    await insertRun('2027-06-30-18', '2027-07-01T01:00:00Z');
    await publish('y', '2027-07-01T01:30:00Z');
    expect(await staleBanner(db, new Date('2027-07-02T03:30:00Z'))).toBe("The 6 p.m. run hasn't finished. Last good run: yesterday 6 p.m."); // 20:30 LA
  });

  it('no banner at 09:30', async () => {
    await insertRun('2027-06-30-18', '2027-07-01T01:00:00Z');
    await publish('y', '2027-07-01T01:30:00Z');
    expect(await staleBanner(db, new Date('2027-07-01T16:30:00Z'))).toBeUndefined();
  });

  it('no banner once the slot has published', async () => {
    await insertRun('2027-07-01-08', '2027-07-01T15:00:00Z');
    await publish('m', '2027-07-01T16:00:00Z');
    expect(await staleBanner(db, new Date('2027-07-01T17:01:00Z'))).toBeUndefined();
  });

  it('no banner on a fresh deploy with zero runs', async () => {
    expect(await staleBanner(db, new Date('2027-07-01T17:01:00Z'))).toBeUndefined();
  });

  it('backfill runs do not count: only backfill runs is still a fresh deploy (quiet)', async () => {
    await insertRun('backfill-2027-06', '2027-07-01T05:00:00Z');
    expect(await staleBanner(db, new Date('2027-07-01T17:01:00Z'))).toBeUndefined();
  });

  it('a backfill story published after the slot does not mark the slot published or the last good run', async () => {
    await insertRun('2027-06-30-18', '2027-07-01T01:00:00Z');
    await publish('y', '2027-07-01T01:30:00Z'); // yesterday 18:30 LA, a daily story
    const [bf] = await db.insert(runs).values({ runKey: 'backfill-2027-06', trigger: 'manual', status: 'done', startedAt: new Date('2027-07-01T05:00:00Z') }).returning();
    await db.insert(stories).values({ json: story('bf'), status: 'published', publishedAt: new Date('2027-07-01T16:00:00Z'), runId: bf!.id });
    expect(await staleBanner(db, new Date('2027-07-01T17:01:00Z'))).toBe("The 8 a.m. run hasn't finished. Last good run: yesterday 6 p.m.");
  });

  it('says so when nothing has ever published', async () => {
    await insertRun('2027-07-01-08', '2027-07-01T15:00:00Z');
    expect(await staleBanner(db, new Date('2027-07-01T17:01:00Z'))).toBe("The 8 a.m. run hasn't finished. Last good run: none yet.");
  });

  it('GET /api/feed returns stale', async () => {
    await insertRun('2027-06-30-18', '2027-07-01T01:00:00Z');
    await publish('y', '2027-07-01T01:30:00Z');
    const res = await makeFeed({ getDb: () => db, now: () => new Date('2027-07-01T17:01:00Z'), waitUntil: () => {} })(new Request('https://app.test/api/feed', { headers: { cookie } }));
    const b = (await res.json()) as { stale?: string };
    expect(b.stale).toContain("The 8 a.m. run hasn't finished.");
  });
});
