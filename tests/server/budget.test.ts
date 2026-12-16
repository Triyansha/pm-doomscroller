import { describe, expect, it } from 'vitest';
import { makeTestDb } from '../helpers/db';
import { costLedger } from '../../server/db/schema';
import { decideBudget } from '../../server/budget';
import { monthToDate, recordUsage } from '../../server/ledger';
import { MODEL_HAIKU, MODEL_SONNET, PRICE_VERSION } from '../../shared/pricing';

const base = { estimates: { l0: 1, l1: 0.6, l2: 0.3 }, remainingRuns: 9, medianRunCost: 1, cap: 100 };

describe('decideBudget', () => {
  it('level 0 under cap', () => {
    const d = decideBudget({ ...base, mtd: 10 });
    expect(d).toMatchObject({ level: 0, stories: 5, tenSlideModel: MODEL_SONNET, generate: true });
    expect(d.forecast).toBeCloseTo(20);
  });
  it('level 1 cuts to 3 stories when forecast > 100', () => {
    const d = decideBudget({ ...base, mtd: 90.2 });
    expect(d).toMatchObject({ level: 1, stories: 3, tenSlideModel: MODEL_SONNET, generate: true });
  });
  it('level 2 switches 10-slide cases to Haiku', () => {
    const d = decideBudget({ ...base, mtd: 90.6 });
    expect(d).toMatchObject({ level: 2, stories: 3, tenSlideModel: MODEL_HAIKU, generate: true });
  });
  it('level 3 skips generation and names the monthly cap', () => {
    const d = decideBudget({ ...base, mtd: 99 });
    expect(d).toMatchObject({ level: 3, stories: 0, generate: false });
    expect(d.reason).toMatch(/monthly forecast \$\d+\.\d+ over \$100/);
  });
  it('future runs are never scaled by level (TD 9 reviewer case)', () => {
    const input = { mtd: 60, estimates: { l0: 2, l1: 1.5, l2: 1 }, remainingRuns: 30, medianRunCost: 2, cap: 100 };
    const d = decideBudget(input);
    expect(d).toMatchObject({ level: 3, stories: 0, generate: false });
    const fits = decideBudget({ ...input, cap: 122 });
    expect(fits).toMatchObject({ level: 0, generate: true });
    expect(fits.forecast).toBeCloseTo(122);
  });
  it('run estimate above $5 at every level forces generate=false, at any mtd', () => {
    for (const mtd of [0, 95]) {
      const d = decideBudget({ mtd, estimates: { l0: 7, l1: 7, l2: 7 }, remainingRuns: 0, medianRunCost: 1, cap: 100 });
      expect(d).toMatchObject({ level: 3, stories: 0, generate: false });
      expect(d.reason).toMatch(/run estimate \$7\.00 over \$5 per-run cap/);
    }
  });
  it('per-run cap is monotonic: a lower level is allowed only if its forecast fits too', () => {
    const estimates = { l0: 7, l1: 4.2, l2: 2 };
    const run = (mtd: number) => decideBudget({ mtd, estimates, remainingRuns: 0, medianRunCost: 1, cap: 100 });
    expect(run(10)).toMatchObject({ level: 1, generate: true });
    expect(run(96)).toMatchObject({ level: 2, generate: true });
    expect(run(99)).toMatchObject({ level: 3, generate: false });
  });
});

describe('ledger', () => {
  const usage = { input_tokens: 9000, output_tokens: 5000 };

  it('recordUsage writes a priced row', async () => {
    const db = await makeTestDb();
    const usd = await recordUsage(db, { model: MODEL_SONNET, kind: 'story', batch: false, usage });
    expect(usd).toBeCloseTo(0.068, 4);
    const [row] = await db.select().from(costLedger);
    expect(row!.priceVersion).toBe(PRICE_VERSION);
    expect(await monthToDate(db, row!.at)).toBeCloseTo(0.068, 4);
  });

  it('monthToDate sums numerically, not by string concatenation', async () => {
    const db = await makeTestDb();
    const now = new Date('2026-12-15T12:00:00Z');
    for (const usd of ['0.0123', '0.0456', '10.0000']) {
      await db.insert(costLedger).values({ provider: 'anthropic', model: MODEL_SONNET, kind: 'story', usd, at: new Date('2026-12-10T12:00:00Z') });
    }
    expect(await monthToDate(db, now)).toBeCloseTo(10.0579, 4);
  });

  it('is 0 with no rows and uses the LA month boundary', async () => {
    const db = await makeTestDb();
    const now = new Date('2026-12-15T12:00:00Z');
    expect(await monthToDate(db, now)).toBe(0);
    const row = (usd: string, at: string) =>
      db.insert(costLedger).values({ provider: 'anthropic', model: MODEL_SONNET, kind: 'story', usd, at: new Date(at) });
    await row('1.0000', '2026-12-01T07:30Z'); // Nov 30 23:30 in LA: excluded
    await row('2.0000', '2026-12-01T08:00Z'); // Dec 1 00:00 PST: included
    await row('4.0000', '2027-01-01T07:59Z'); // Dec 31 23:59 PST: included
    await row('8.0000', '2027-01-01T08:00Z'); // Jan: excluded
    expect(await monthToDate(db, now)).toBeCloseTo(6, 4);
  });

  it('handles DST months (PDT start is 07:00Z)', async () => {
    const db = await makeTestDb();
    const row = (usd: string, at: string) =>
      db.insert(costLedger).values({ provider: 'anthropic', model: MODEL_SONNET, kind: 'story', usd, at: new Date(at) });
    await row('1.0000', '2026-07-01T06:59Z');
    await row('2.0000', '2026-07-01T07:00Z');
    expect(await monthToDate(db, new Date('2026-07-20T00:00:00Z'))).toBeCloseTo(2, 4);
  });
});
