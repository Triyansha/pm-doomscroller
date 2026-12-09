import type { CostPayload } from '../../../shared/cost';

/** The top bar's spend chip: "$12 /100", the accessible name, and whether the icon turns duotone (>= 80% of the cap, K1 AC5). */
export function spendLabel(c: Pick<CostPayload, 'mtd' | 'cap'> | null): { text: string; name: string; duotone: boolean } {
  const cap = c?.cap ?? 100;
  if (!c) return { text: '$– /100', name: `Spend this month: unavailable, budget $${cap}`, duotone: false };
  return {
    text: `$${c.mtd.toFixed(0)} /${cap}`,
    name: `Spend this month: $${c.mtd.toFixed(2)} of $${cap}`,
    duotone: c.mtd >= 0.8 * cap,
  };
}
