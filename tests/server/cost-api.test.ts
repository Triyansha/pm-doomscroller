import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { makeCost } from '../../server/routes/cost';
import { costLedger, runs } from '../../server/db/schema';
import { makeTestDb } from '../helpers/db';
import type { Db } from '../../server/db/client';
import type { CostPayload } from '../../shared/cost';
import { MODEL_SONNET } from '../../shared/pricing';

const KEY = 'test-owner-key-0123456789';
const cookie = `pmds_owner=${createHmac('sha256', KEY).update('pmds-owner-v1').digest('hex')}`;
const NOW = new Date('2026-12-07T20:00:00Z'); // 12:00 LA, 7 Dec: 49 run slots left in the month
let db: Db;
beforeEach(async () => {
  vi.stubEnv('OWNER_KEY', KEY);
  db = await makeTestDb();
});
afterEach(() => vi.unstubAllEnvs());

const get = async (headers: Record<string, string> = { cookie }) => {
  const res = await makeCost({ getDb: () => db, now: () => NOW })(new Request('https://app.test/api/cost', { headers }));
  return { res, body: (await res.json()) as CostPayload };
};
const row = (usd: number, kind: string, at: string, runId?: string) =>
  ({ runId, provider: 'anthropic', model: MODEL_SONNET, kind, usd: usd.toFixed(4), at: new Date(at) });
/** Ten November runs of $2 each (a median of 2, none of it in December's spend). */
async function tenRuns() {
  for (let i = 0; i < 10; i++) {
    const [r] = await db.insert(runs).values({ runKey: `nov-${i}`, trigger: 'cron', status: 'done', startedAt: new Date(`2026-11-${10 + i}T15:00:00Z`), counts: { published: i === 9 ? 3 : 0 } }).returning();
    await db.insert(costLedger).values(row(2, 'story', `2026-11-${10 + i}T15:30:00Z`, r!.id));
  }
}

describe('GET /api/cost', () => {
  it('401 without the owner cookie', async () => {
    expect((await get({})).res.status).toBe(401);
  });

  it('mtd sums only this LA month, split by line', async () => {
    await db.insert(costLedger).values([
      row(1, 'story', '2026-12-03T10:00:00Z'),
      row(0.5, 'triage', '2026-12-05T10:00:00Z'),
      row(0.08, 'pdf', '2026-12-06T10:00:00Z'),
      row(7, 'story', '2026-12-01T05:00:00Z'), // 30 Nov 21:00 in LA: last month
      row(9, 'story', '2027-01-01T08:00:00Z'), // 00:00 on 1 Jan in LA: next month
    ]);
    const { body } = await get();
    expect(body.mtd).toBeCloseTo(1.58, 6);
    expect(body.byLine).toEqual({ story: 1, triage: 0.5, retry: 0, pdf: 0.08, backfill: 0, hosting: 0, ask: 0 });
    expect(body.cap).toBe(150);
    expect(body.nextRunPlan).toBeUndefined();
  });

  it('forecast uses the median of the last 10 runs', async () => {
    await tenRuns();
    await db.insert(costLedger).values(row(5, 'hosting', '2026-12-02T10:00:00Z'));
    const { body } = await get();
    expect(body.mtd).toBe(5);
    expect(body.forecast).toBeCloseTo(5 + 49 * 2, 6);
    expect(body.runs).toHaveLength(10);
    expect(body.runs[0]).toMatchObject({ runKey: 'nov-9', usd: 2, published: 3 });
    expect(body.runs[1]).toMatchObject({ runKey: 'nov-8', published: 0 });
  });

  it('no plan when the forecast is under the cap', async () => {
    await tenRuns();
    await db.insert(costLedger).values(row(1, 'hosting', '2026-12-02T10:00:00Z'));
    const { body } = await get();
    expect(body.forecast).toBeLessThan(150);
    expect(body.nextRunPlan).toBeUndefined();
    expect(body.lastRunNote).toBeUndefined();
  });

  it('gives the generic level-free sentence when the forecast is over the cap', async () => {
    await tenRuns();
    await db.insert(costLedger).values(row(60, 'hosting', '2026-12-02T10:00:00Z'));
    const { body } = await get();
    expect(body.forecast).toBeGreaterThan(150);
    expect(body.nextRunPlan).toBe('The forecast is over the monthly budget, so the next run will cut back: fewer stories, a cheaper model, or no new stories, depending on how much is left.');
    expect(body.lastRunNote).toBeUndefined();
  });

  it('adds the latest run\'s stored decision as history', async () => {
    await tenRuns();
    await db.insert(costLedger).values(row(60, 'hosting', '2026-12-02T10:00:00Z'));
    await db.update(runs).set({ budget: { forecast: 99, level: 1, stories: 3, tenSlideModel: MODEL_SONNET, generate: true, reason: 'x' } }).where(eq(runs.runKey, 'nov-9'));
    const { body } = await get();
    expect(body.lastRunNote).toBe('Last run: wrote 3 stories instead of 5 (budget guard).');
  });

  it('the runs list and the last-run note ignore backfill runs, even newer ones', async () => {
    await tenRuns();
    await db.insert(costLedger).values(row(60, 'hosting', '2026-12-02T10:00:00Z'));
    await db.update(runs).set({ budget: { forecast: 99, level: 1, stories: 3, tenSlideModel: MODEL_SONNET, generate: true, reason: 'x' } }).where(eq(runs.runKey, 'nov-9'));
    await db.insert(runs).values({
      runKey: 'backfill-2026-01', trigger: 'manual', status: 'done', startedAt: new Date('2026-12-06T15:00:00Z'),
      budget: { forecast: 99, level: 2, stories: 0, tenSlideModel: MODEL_SONNET, generate: false, reason: 'backfill' },
    });
    const { body } = await get();
    expect(body.runs.map((r) => r.runKey)).not.toContain('backfill-2026-01');
    expect(body.runs[0]).toMatchObject({ runKey: 'nov-9' });
    expect(body.lastRunNote).toBe('Last run: wrote 3 stories instead of 5 (budget guard).');
  });
});
