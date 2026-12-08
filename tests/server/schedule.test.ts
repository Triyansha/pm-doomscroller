import { describe, expect, it } from 'vitest';
import { nextRunAt } from '../../server/schedule';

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
