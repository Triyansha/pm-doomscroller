// A company's business model, as approved in round 3 of the mockups
// (research/business-model-mockups/round-3.html, owner 2026-12-12). One validated JSON file per company in
// library/business/<slug>.json; tools/build-companies.mjs bundles them into the app, tools/business-model.ts
// writes them.
//
// Rules the schema enforces (docs/superpowers/plans/2026-12-12-company-business-model.md):
//   - every row, quarter change and tagged number cites at least one source (`src`, indexes into `sources`);
//   - any other text with a figure in it (a digit) cites a source too;
//   - shares are 0 to 100, and a public company's rows carry a share, a private company's a list price;
//   - every early bet says why we call it a bet.
import { z } from 'zod';

/** Indexes into `sources`. */
const Src = z.array(z.number().int().min(0)).default([]);
/** `si:<slug>`: a Simple Icons mark, inlined at build time. Anything else gets a monogram tile. */
const Logo = z.string().regex(/^si:[a-z0-9]+$/, 'logo must be si:<simple-icons slug>').optional();
/** Monogram tile text, one to three characters (Amazon's "FBA" is the longest). */
const Mono = z.string().min(1).max(3).optional();

const Mark = { logo: Logo, mono: Mono };

export const DetailSchema = z.object({
  /** Label, e.g. "Charges", "Q3 2026", "Stage". */
  k: z.string().min(1).max(24),
  v: z.string().min(1).max(160),
  tone: z.enum(['up', 'down']).optional(),
});

export const RowSchema = z.object({
  /** Stable key for the line, e.g. "aws". */
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1).max(60),
  ...Mark,
  /** Approximate share of revenue, public companies. */
  share: z.number().min(0).max(100).optional(),
  /** List price, private companies (revenue split not published). */
  price: z.object({ amount: z.string().min(1).max(32), unit: z.string().min(1).max(40) }).optional(),
  /** One line on what the business is. */
  text: z.string().min(1).max(220),
  details: z.array(DetailSchema).max(6).default([]),
  /** A business being wound down ("Sunsetting, read-only Mar 2029") or already shut. */
  state: z.object({ kind: z.enum(['sunsetting', 'shut']), label: z.string().min(1).max(60) }).optional(),
  /** Products sold inside this line, as small logos. */
  inside: z.array(z.object({ name: z.string().min(1).max(40), ...Mark })).max(8).optional(),
  storyIds: z.array(z.string().min(1)).default([]),
  src: Src,
});

export const QUARTER_KINDS = ['up', 'down', 'new', 'price', 'bet', 'shut', 'fund', 'grow'] as const;
export const QuarterItemSchema = z.object({ kind: z.enum(QUARTER_KINDS), text: z.string().min(1).max(240), src: Src });

export const TAGS = ['filing', 'company', 'investor', 'estimate'] as const;
export type Tag = (typeof TAGS)[number];
/** A number for a private company. No tag means "not published" (and needs no source). */
export const StatSchema = z.object({
  value: z.string().min(1).max(60),
  note: z.string().min(1).max(140),
  tag: z.enum(TAGS).optional(),
  /** Who said it, shown after the tag: "Estimate, Sacra". */
  by: z.string().min(1).max(30).optional(),
  src: Src,
});

export const ChartPointSchema = z.object({
  /** YYYY-MM */
  date: z.string().regex(/^\d{4}-\d{2}$/),
  /** In millions of dollars. */
  value: z.number().positive(),
  label: z.string().min(1).max(16),
  tag: z.enum(TAGS),
  by: z.string().max(30).optional(),
  /** "at least": drawn as a filled triangle, not a hollow dot. */
  floor: z.boolean().optional(),
  src: Src,
});

export const NumbersSchema = z.object({
  /** The three numbers shown on the first screen. */
  stats: z.array(StatSchema).min(1).max(4),
  /** "The numbers in full": an optional revenue chart, then groups such as Funding and Who pays. */
  full: z
    .object({
      sub: z.string().max(60),
      chart: z.object({ title: z.string().max(40), sub: z.string().max(40), label: z.string().max(400), points: z.array(ChartPointSchema).min(2).max(8) }).optional(),
      groups: z.array(z.object({ title: z.string().min(1).max(40), sub: z.string().max(60), stats: z.array(StatSchema).min(1).max(8) })).max(4),
    })
    .optional(),
});

export const DiagramSchema = z.object({
  /** Short title, read by screen readers with `label`. */
  title: z.string().min(1).max(60),
  /** A full sentence describing the picture, for screen readers. */
  label: z.string().min(1).max(400),
  caption: z.string().min(1).max(240),
  nodes: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        label: z.string().min(1).max(18),
        sub: z.string().max(26).optional(),
        /** Column, left to right. Nodes in a column stack top to bottom in order. */
        col: z.number().int().min(0).max(3),
        /** src: the business that feeds the others; ending: dashed, being wound down. */
        style: z.enum(['src', 'line', 'ending']).default('line'),
      }),
    )
    .min(2)
    .max(8),
  edges: z.array(z.object({ from: z.string(), to: z.string(), label: z.string().max(22).optional(), faint: z.boolean().optional() })).min(1).max(10),
});

export const MapItemSchema = z.object({
  name: z.string().min(1).max(60),
  what: z.string().min(1).max(200),
  earn: z.string().min(1).max(80),
  ...Mark,
  src: Src,
});
export const MapGroupSchema = z.object({
  name: z.string().min(1).max(40),
  /** Reported lines (row names) it feeds, shown as "feeds Prime, shopping, ads". */
  feeds: z.array(z.string().min(1).max(30)).max(4).default([]),
  how: z.string().min(1).max(200),
  /** The shut-down group: last, names struck through. */
  shut: z.boolean().optional(),
  items: z.array(MapItemSchema).min(1).max(12),
});

export const BetSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1).max(40),
  ...Mark,
  /** "pre-revenue", "not reported", "bundled", "not published". */
  stage: z.string().min(1).max(24),
  text: z.string().min(1).max(220),
  /** Why we call it a bet: our judgement, one line. */
  why: z.string().min(1).max(160),
  charges: z.string().min(1).max(60),
  storyIds: z.array(z.string().min(1)).default([]),
  src: Src,
});

export const SourceSchema = z.object({ title: z.string().min(1).max(140), url: z.string().url() });

const BusinessModelBase = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1).max(60),
  ...Mark,
  kind: z.enum(['public', 'private']),
  /** The day the figures were checked, YYYY-MM-DD. */
  checked: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Under the name: "Public. Updated after Q3 2026 results." */
  sub: z.string().min(1).max(80),
  /** What the company does, for whom, and why a PM should care. Aim for 50 to 60 words. */
  explainer: z.string().min(1).max(600),
  /** How it makes money, one sentence. */
  how: z.string().min(1).max(240),
  mix: z.object({ title: z.string().min(1).max(40), sub: z.string().min(1).max(60), note: z.string().max(240).optional() }),
  rows: z.array(RowSchema).min(1).max(12),
  /** A SaaS pricing table, folded under the rows. */
  pricing: z
    .object({ title: z.string().min(1).max(40), sub: z.string().max(60), columns: z.array(z.string().max(24)).min(2).max(4), rows: z.array(z.array(z.string().max(60))).min(1).max(8), note: z.string().max(300).optional(), src: Src })
    .optional(),
  /** Private companies: the numbers we have, each tagged with who said it. */
  numbers: NumbersSchema.optional(),
  quarter: z.object({ title: z.string().min(1).max(50), sub: z.string().max(80), items: z.array(QuarterItemSchema).min(1).max(8) }),
  map: z.object({ sub: z.string().max(60), diagram: DiagramSchema.optional(), groups: z.array(MapGroupSchema).max(8) }),
  bets: z.object({ sub: z.string().max(40), items: z.array(BetSchema).max(6) }),
  /** "About these numbers": where they come from and when they are refreshed. */
  asOf: z.string().min(1).max(300),
  sources: z.array(SourceSchema).min(1).max(30),
});

const hasFigure = (s: string) => /\d/.test(s);
const words = (s: string) => s.trim().split(/\s+/).length;
export const EXPLAINER_MAX_WORDS = 75;

export const BusinessModelSchema = BusinessModelBase.superRefine((m, ctx) => {
  const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
  const cite = (path: (string | number)[], src: number[], required: boolean, what: string) => {
    if (required && !src.length) issue([...path, 'src'], `${what} needs a source`);
    for (const i of src) if (i >= m.sources.length) issue([...path, 'src'], `source ${i} does not exist (${m.sources.length} sources)`);
  };
  if (words(m.explainer) > EXPLAINER_MAX_WORDS) issue(['explainer'], `explainer is ${words(m.explainer)} words, at most ${EXPLAINER_MAX_WORDS}`);
  m.rows.forEach((r, i) => {
    cite(['rows', i], r.src, true, `row "${r.name}"`);
    // A public company that reports no split (e.g. Figma, one segment) lists its products by price, like a private one.
    if (m.kind === 'public' && !byPrice(m) && r.share === undefined) issue(['rows', i, 'share'], `row "${r.name}" needs a share (give every row a share, or none and list them by price)`);
    if (m.kind === 'private' && r.share !== undefined) issue(['rows', i, 'share'], `row "${r.name}": a private company publishes no shares`);
  });
  const total = m.rows.reduce((a, r) => a + (r.share ?? 0), 0);
  if (total > 105) issue(['rows'], `shares add to ${total}%, more than rounding allows`);
  if (m.pricing) cite(['pricing'], m.pricing.src, true, 'the pricing table');
  m.quarter.items.forEach((q, i) => cite(['quarter', 'items', i], q.src, true, 'a quarter change'));
  const stat = (path: (string | number)[], s: z.infer<typeof StatSchema>) => cite(path, s.src, !!s.tag, `number "${s.value}"`);
  m.numbers?.stats.forEach((s, i) => stat(['numbers', 'stats', i], s));
  m.numbers?.full?.groups.forEach((g, gi) => g.stats.forEach((s, i) => stat(['numbers', 'full', 'groups', gi, 'stats', i], s)));
  m.numbers?.full?.chart?.points.forEach((p, i) => cite(['numbers', 'full', 'chart', 'points', i], p.src, true, `chart point ${p.label}`));
  if (m.kind === 'private' && !m.numbers) issue(['numbers'], 'a private company shows the numbers we have');
  m.map.groups.forEach((g, gi) => g.items.forEach((it, i) => cite(['map', 'groups', gi, 'items', i], it.src, hasFigure(it.what + it.earn), `map item "${it.name}" has a figure`)));
  m.bets.items.forEach((b, i) => cite(['bets', 'items', i], b.src, hasFigure(b.text + b.charges), `bet "${b.name}" has a figure`));
  const d = m.map.diagram;
  if (d) {
    const ids = new Set(d.nodes.map((n) => n.id));
    d.edges.forEach((e, i) => {
      if (!ids.has(e.from) || !ids.has(e.to)) issue(['map', 'diagram', 'edges', i], `edge ${e.from} -> ${e.to} names a node that does not exist`);
    });
  }
});

export type BusinessModel = z.infer<typeof BusinessModelSchema>;
export type BusinessRow = z.infer<typeof RowSchema>;
export type BusinessBet = z.infer<typeof BetSchema>;
export type BusinessStat = z.infer<typeof StatSchema>;
export type BusinessDiagram = z.infer<typeof DiagramSchema>;
export type BusinessMapGroup = z.infer<typeof MapGroupSchema>;

/** First screen: rows over 5% of revenue, at most four (owner's default, 2026-12-12). A private company has no
 * shares, so its first three products by list price show. Shut-down rows always fold. */
export const FIRST_SCREEN_SHARE = 5;
export const FIRST_SCREEN_MAX = 4;
export const FIRST_SCREEN_PRIVATE = 3;
/** Rows listed by price, not share: every private company, and a public one that reports no split. */
export function byPrice(m: Pick<BusinessModel, 'kind' | 'rows'>): boolean {
  return m.kind === 'private' || m.rows.every((r) => r.share === undefined);
}

export function splitRows(m: Pick<BusinessModel, 'kind' | 'rows'>): { top: BusinessRow[]; rest: BusinessRow[] } {
  if (byPrice(m)) {
    const live = m.rows.filter((r) => r.state?.kind !== 'shut');
    const top = live.slice(0, FIRST_SCREEN_PRIVATE);
    return { top, rest: m.rows.filter((r) => !top.includes(r)) };
  }
  const ranked = [...m.rows].sort((a, b) => (b.share ?? 0) - (a.share ?? 0));
  const top = ranked.filter((r) => (r.share ?? 0) > FIRST_SCREEN_SHARE && r.state?.kind !== 'shut').slice(0, FIRST_SCREEN_MAX);
  return { top, rest: ranked.filter((r) => !top.includes(r)) };
}

/** "~11% together": the folded rows' shares, rounded once (each share is already approximate). */
export const togetherShare = (rows: BusinessRow[]) => Math.round(rows.reduce((a, r) => a + (r.share ?? 0), 0));
