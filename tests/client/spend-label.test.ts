import { describe, expect, it } from 'vitest';
import { spendLabel } from '../../prototype/src/components/spend';

describe('top bar spend label', () => {
  it('shows "$12 /100" with the full amount as the accessible name', () => {
    const l = spendLabel({ mtd: 12.4, cap: 100 });
    expect(l.text).toBe('$12 /100');
    expect(l.name).toBe('Spend this month: $12.40 of $100');
    expect(l.duotone).toBe(false);
  });
  it('switches to the duotone icon at 80% of the budget', () => {
    expect(spendLabel({ mtd: 79.99, cap: 100 }).duotone).toBe(false);
    expect(spendLabel({ mtd: 80, cap: 100 }).duotone).toBe(true);
  });
  it('says so when the cost is unavailable', () => {
    expect(spendLabel(null).name).toContain('unavailable');
  });
});
