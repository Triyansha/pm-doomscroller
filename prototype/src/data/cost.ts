// SIMULATED ledger for the prototype, sized from specs/provider-research.md (checked 2026-12-06):
// Sonnet 5.5 $2/$10 per 1M tokens, Batch API half price; Haiku 5.5 $0.10/$0.50; Vercel Hobby and Neon free tier $0.
// The full build writes one row per API call (tokens x published price) and per hosting charge.
export const BUDGET = 100;
export interface CostRow { cat: string; usd: number; run?: string; note: string }
export const COST_LEDGER: CostRow[] = [
  { cat: 'Story writing (Sonnet 5.5, batch)', usd: 0.19, run: 'Dec 6, 8 a.m.', note: '5 stories, 104 slides' },
  { cat: 'Triage & scoring (Haiku 5.5)', usd: 0.01, run: 'Dec 6, 8 a.m.', note: '61 new items from 118 feeds' },
  { cat: 'Story writing (Sonnet 5.5, batch)', usd: 0.15, run: 'Dec 5, 6 p.m.', note: '4 stories, 86 slides' },
  { cat: 'Triage & scoring (Haiku 5.5)', usd: 0.01, run: 'Dec 5, 6 p.m.', note: '54 new items' },
  { cat: 'Story writing (Sonnet 5.5, batch)', usd: 1.52, note: 'Dec 1 to Dec 5, earlier runs' },
  { cat: 'Triage & scoring (Haiku 5.5)', usd: 0.09, note: 'Dec 1 to Dec 5, earlier runs' },
  { cat: 'Hosting (Vercel Hobby)', usd: 0, note: 'free tier' },
  { cat: 'Database (Neon free tier)', usd: 0, note: 'free tier' },
];
