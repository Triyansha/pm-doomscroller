import { describe, expect, it } from 'vitest';
import { laSlot, nextRunAt, nextRunLabel } from '../../shared/schedule';

describe('laSlot', () => {
  it('laSlot 15:00Z in July is LA 8 with key 2027-07-01-08', () => {
    expect(laSlot(new Date('2027-07-01T15:00:00Z'))).toEqual({ laHour: 8, runKey: '2027-07-01-08' });
  });

  it('laSlot 15:00Z in January is LA 7 and null', () => {
    expect(laSlot(new Date('2027-01-15T15:00:00Z'))).toEqual({ laHour: 7, runKey: null });
  });

  it('keys the evening slot by the LA date, not the UTC date', () => {
    expect(laSlot(new Date('2027-07-02T01:30:00Z'))).toEqual({ laHour: 18, runKey: '2027-07-01-18' });
    expect(laSlot(new Date('2027-01-16T02:10:00Z'))).toEqual({ laHour: 18, runKey: '2027-01-15-18' });
  });

  it('laSlot on DST transition days', () => {
    // vercel.json crons: 15:00, 16:00, 01:00 (+1 day), 02:00 (+1 day) UTC, each with up to ±59 min jitter.
    for (const day of ['2027-03-14', '2027-11-07']) {
      const base = Date.parse(`${day}T00:00:00Z`);
      const H = 3_600_000;
      const crons = [15 * H, 16 * H, 25 * H, 26 * H];
      const keys = new Set<string>();
      for (const c of crons) {
        for (let m = -59; m <= 59; m++) {
          const k = laSlot(new Date(base + c + m * 60_000)).runKey;
          if (k) keys.add(k);
        }
      }
      expect([...keys].sort()).toEqual([`${day}-08`, `${day}-18`]);
    }
  });

  it('exactly one of the two twin crons fires per slot on transition days (no jitter)', () => {
    const fires = (iso: string) => laSlot(new Date(iso)).runKey !== null;
    // 2027-03-14: PDT from 02:00 local, so 15:00Z and 01:00Z are the real ones.
    expect([fires('2027-03-14T15:00:00Z'), fires('2027-03-14T16:00:00Z')]).toEqual([true, false]);
    expect([fires('2027-03-15T01:00:00Z'), fires('2027-03-15T02:00:00Z')]).toEqual([true, false]);
    // 2027-11-07: PST from 02:00 local, so 16:00Z and 02:00Z are the real ones.
    expect([fires('2027-11-07T15:00:00Z'), fires('2027-11-07T16:00:00Z')]).toEqual([false, true]);
    expect([fires('2027-11-08T01:00:00Z'), fires('2027-11-08T02:00:00Z')]).toEqual([false, true]);
  });
});

describe('nextRunAt', () => {
  it('finds 08:00 LA in standard time (16:00 UTC)', () => {
    expect(nextRunAt(new Date('2026-12-08T10:00:00Z'))).toBe('2026-12-08T16:00:00.000Z');
  });
  it('finds 18:00 LA in daylight time (01:00 UTC next day)', () => {
    expect(nextRunAt(new Date('2027-07-01T16:30:00Z'))).toBe('2027-07-02T01:00:00.000Z');
  });
  it('is strictly after now', () => {
    expect(nextRunAt(new Date('2026-12-08T16:00:00Z'))).toBe('2026-12-09T02:00:00.000Z');
  });
});

describe('nextRunLabel', () => {
  it('before 08:00 LA is today 8 a.m.', () => {
    expect(nextRunLabel(new Date('2026-12-08T14:00:00Z'))).toBe('today 8 a.m. Pacific'); // 06:00 PST
  });
  it('between slots is today 6 p.m.', () => {
    expect(nextRunLabel(new Date('2027-07-01T20:00:00Z'))).toBe('today 6 p.m. Pacific'); // 13:00 PDT
  });
  it('at or after 18:00 LA is tomorrow 8 a.m.', () => {
    expect(nextRunLabel(new Date('2026-12-09T03:00:00Z'))).toBe('tomorrow 8 a.m. Pacific'); // 19:00 PST
  });
  it('at exactly 08:00 LA the next one is 6 p.m.', () => {
    expect(nextRunLabel(new Date('2026-12-08T16:00:00Z'))).toBe('today 6 p.m. Pacific');
  });
});
