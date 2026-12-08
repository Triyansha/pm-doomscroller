import { describe, expect, it } from 'vitest';
import { makeTestDb } from '../helpers/db';
import { costLedger } from '../../server/db/schema';
import { decideBudget } from '../../server/budget';
import { monthToDate, recordUsage } from '../../server/ledger';
import { MODEL_HAIKU, MODEL_SONNET } from '../../shared/pricing';

const base = { runEstimate: 1, remainingRuns: 10, medianRunCost: 1 };

describe('decideBudget', () => {
  it('level 0 under cap', () => {
    const d = decideBudget({ ...base, mtd: 10 });
    expect(d).toMatchObject({ level: 0, stories: 5, tenSlideModel: MODEL_SONNET, generate: true });
    expect(d.forecast).toBeCloseTo(20);
  });
  it('level 1 cuts to 3 stories when forecast > 100', () => {
    const d = decideBudget({ ...base, mtd: 92 });
    expect(d).toMatchObject({ level: 1, stories: 3, tenSlideModel: MODEL_SONNET, generate: true });
  });
  it('level 2 switches 10-slide cases to Haiku', () => {
    const d = decideBudget({ ...base, mtd: 95 });
    expect(d).toMatchObject({ level: 2, stories: 3, tenSlideModel: MODEL_HAIKU, generate: true });
  });
  it('level 3 skips generation', () => {
    const d = decideBudget({ ...base, mtd: 99 });
    expect(d).toMatchObject({ level: 3, stories: 0, generate: false });
  });
  it('runEstimate above $5 forces generate=false', () => {
    const d = decideBudget({ mtd: 0, runEstimate: 6, remainingRuns: 1, medianRunCost: 1 });
    expect(d.generate).toBe(false);
    expect(d.reason).toMatch(/per-run cap/);
  });
});

describe('ledger', () => {
  const usage = { input_tokens: 9000, output_tokens: 5000 };

  it('recordUsage writes a priced row', async () => {
    const db = await makeTestDb();
    const usd = await recordUsage(db, { model: MODEL_SONNET, kind: 'story', batch: false, usage });
    expect(usd).toBeCloseTo(0.068, 4);
    expect(await monthToDate(db, new Date())).toBeCloseTo(0.068, 4);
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
