// One-off 12-month backfill (TD §4.12, PRD B1): on launch day the feed already holds up to 300
// stories from the last year. Runs locally against the production database (longer than a 300 s
// Vercel function), reusing the twice-daily pipeline's steps and guards.
//
//   npx tsx --env-file=.env.local tools/backfill.ts --from 2025-12-07 --to 2026-12-07 --cap 300 --dry-run
//   npx tsx --env-file=.env.local tools/backfill.ts --from 2025-12-07 --to 2026-12-07 --cap 300 --yes
//
// --dry-run reads only: it opens every database phase as a READ ONLY transaction (Postgres refuses
// any write), makes no LLM client at all, and prints the item counts, the cost estimate and the
// sub-run split. A real run needs --yes (and DATABASE_URL, ANTHROPIC_API_KEY).
//
// DESIGN
//  - It drives the real run state machine: each sub-run is a `runs` row advanced by tryAdvanceRun
//    (lease, compare-and-set status writes, onRunFailed cleanup, write-back at done) with a step
//    registry that reuses fetchFeeds, extractPending, applyTriage, selectItems, submitGeneration,
//    waitForBatch and collectingStep. Only the steps whose scope differs are new: triage goes
//    through the Batch API (server/pipeline/triage-batch.ts) and selection is limited to the
//    sub-run's date window with its own story count (decideForBackfill).
//  - Runs: `backfill-ingest-<from>` (fetch every registry feed once, `since` = from) then one
//    sub-run per calendar month of the range, run_key `backfill-YYYY-MM`. A month whose estimate
//    would pass the $5 per-run cap is bisected by days (`backfill-YYYY-MM-DD`), so EVERY sub-run
//    stays at or under PER_RUN_CAP; there is no per-run override. The $100 monthly cap holds
//    because every sub-run asks decideBudget with the real month-to-date spend first.
//  - All spend is tagged `backfill` in cost_ledger (RunCtx.ledgerKind) and the sub-runs are left
//    out of the slot-sized median that forecasts the twice-daily runs (server/forecast.ts).
//  - Stories are written exactly as a normal run writes them: lint, one retry batch, then
//    `pending_audit` for the GitHub audit worker, which publishes them.
//  - Rerun safety: an item that has a story is never selected again (selection only takes
//    `triaged` items); an already-triaged item is never triaged again; a sub-run whose window
//    overlaps an already finished backfill run is skipped; a `failed` sub-run with no batch in
//    flight is reopened, one with a batch in flight is left for the owner.
import { digestTag } from '../server/pipeline/digest.js';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { and, eq, gte, inArray, isNotNull, like, lt, notInArray, notLike, or, sql } from 'drizzle-orm';
import { getDb, type Db } from '../server/db/client.js';
import { items, runs, sources, stories } from '../server/db/schema.js';
import { PER_RUN_CAP } from '../server/budget.js';
import { zeroCounts } from '../server/counts.js';
import { medianRunCost, remainingRuns } from '../server/forecast.js';
import { monthToDate, runCost } from '../server/ledger.js';
import { anthropicLlm, type Llm } from '../server/llm.js';
import { makeRunCtx, tryAdvanceRun, waitForBatch, type RunStatus, type StepRegistry } from '../server/run.js';
import { candidates, fetchFeed, fetchFeeds, isForbiddenFeed, type Source } from '../server/pipeline/fetch.js';
import { collectingStep } from '../server/pipeline/collect.js';
import { decideForBackfill, itemCost, prefixChars, RELATED_ALLOWANCE, submitGeneration } from '../server/pipeline/generate.js';
import { selectItems } from '../server/pipeline/select.js';
import { MAX_TRIAGE_CHARS, systemText, triageInputSchema } from '../server/pipeline/triage.js';
import { backfillTriagingStep, triageItemUsd } from '../server/pipeline/triage-batch.js';
import { buildSystemPrompt } from '../server/pipeline/prompt.js';
import { markBackfillItems, type ItemWindow } from '../server/pipeline/window.js';
import { parseCompanyFile, parseFrontmatter, parsePublicationFile } from '../server/library/parse.js';
import { MODEL_HAIKU, MODEL_SONNET, priceUsage } from '../shared/pricing.js';
import { normalizeUrl } from '../shared/url.js';
import { withKnownCompanies } from '../server/library/known-companies.js';

export const RUN_PREFIX = 'backfill-';
export const MONTHLY_CAP_USD = 100;
const DAY = 86_400_000;

export type BackfillOpts = { from: string; to: string; cap: number; perRunCap?: number };
type Range = { from: Date; end: Date };

/** `--from` .. `--to` (both inclusive, YYYY-MM-DD) as a half-open UTC range. */
export function rangeOf(o: Pick<BackfillOpts, 'from' | 'to'>): Range {
  const day = (s: string) => {
    const d = new Date(`${s}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime())) throw new Error(`not a YYYY-MM-DD date: ${s}`);
    return d;
  };
  const from = day(o.from);
  const end = new Date(day(o.to).getTime() + DAY);
  if (end <= from) throw new Error('--to must not be before --from');
  return { from, end };
}

// ---------- plan: month chunks, bisected while a chunk's estimate passes the per-run cap ----------

export type PlanItem = { at: Date; pending: boolean };
export type Chunk = { key: string; start: Date; end: Date; items: number; pending: number; quota: number; estUsd: number; overCap: boolean };
export type Units = { triageUsd: number; storyUsd: number };

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const ym = (d: Date) => d.toISOString().slice(0, 7);

/** Largest-remainder split of `total` by `weights` (sums to min(total, sum of weights) when weights cap each share). */
function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!sum) return weights.map(() => 0);
  const t = Math.min(total, sum);
  const raw = weights.map((w) => (w / sum) * t);
  const out = raw.map(Math.floor);
  let left = t - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (left <= 0) break;
    if (out[i]! < weights[i]!) { out[i]!++; left--; }
  }
  return out;
}

/**
 * Splits the range by calendar month (UTC). A chunk's worst-case estimate is its pending items x
 * the triage unit cost plus its quota x the story unit cost; while that passes `perRunCap` the
 * chunk is cut at the middle day and each half gets its share of the quota. Quotas sum to
 * min(cap, items). A one-day chunk still over the cap has its quota cut to fit; if triage alone
 * is over, it is flagged `overCap` (the run would fail before submitting anything).
 */
export function planChunks(plan: PlanItem[], r: Range, cap: number, perRunCap: number, u: Units): Chunk[] {
  const months: { start: Date; end: Date }[] = [];
  for (let s = r.from; s < r.end; ) {
    const next = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 1));
    const e = next < r.end ? next : r.end;
    months.push({ start: s, end: e });
    s = e;
  }
  const inRange = (c: { start: Date; end: Date }) => plan.filter((p) => p.at >= c.start && p.at < c.end);
  const quotas = allocate(cap, months.map((m) => inRange(m).length));
  const out: Chunk[] = [];
  const build = (start: Date, end: Date, quota: number, bisected: boolean, monthKey: string) => {
    const its = inRange({ start, end });
    const pending = its.filter((p) => p.pending).length;
    const est = (q: number) => pending * u.triageUsd + q * u.storyUsd;
    if (est(quota) > perRunCap && end.getTime() - start.getTime() > DAY) {
      const mid = new Date(start.getTime() + Math.floor((end.getTime() - start.getTime()) / DAY / 2) * DAY);
      const a = inRange({ start, end: mid }).length;
      const b = inRange({ start: mid, end }).length;
      const [qa, qb] = allocate(quota, [a, b]);
      build(start, mid, qa!, true, monthKey);
      build(mid, end, qb!, true, monthKey);
      return;
    }
    let q = quota;
    while (q > 0 && est(q) > perRunCap) q--;
    out.push({
      key: bisected ? `${RUN_PREFIX}${ymd(start)}` : `${RUN_PREFIX}${monthKey}`,
      start, end, items: its.length, pending, quota: q, estUsd: est(q), overCap: est(q) > perRunCap,
    });
  };
  months.forEach((m, i) => build(m.start, m.end, quotas[i]!, false, ym(m.start)));
  return out;
}

// ---------- unit costs: the budget guard's own helpers ----------

/** Per-item and per-story worst-case USD (the guard's basis) and the TD §10 expected figures. */
export async function unitCosts(db: Db): Promise<{ worst: Units; expected: Units; triagePrefixChars: number; storyPrefixChars: number; companySlugs: number }> {
  const rows = await db.select({ s: sources.companySlug }).from(sources);
  const slugs = withKnownCompanies(rows.map((r) => r.s).filter((s): s is string => !!s));
  const triagePrefixChars = systemText(slugs).length + JSON.stringify(triageInputSchema()).length;
  const storyPrefixChars = prefixChars(buildSystemPrompt('.', slugs).text);
  const worst: Units = {
    // every item at the full MAX_TRIAGE_CHARS text (+ the fence), max_tokens output
    triageUsd: triageItemUsd(triagePrefixChars, MAX_TRIAGE_CHARS + 500),
    // a standard 25-slide story: ~9K input tokens of source (TD §10 basis), the length's max_tokens out
    storyUsd: itemCost(MODEL_SONNET, { length: 25, userChars: 9_000 * 3.5 + RELATED_ALLOWANCE }, storyPrefixChars),
  };
  const expected: Units = {
    // TD §10: 2.5K in, 300 out per triage item; 9K in, 5K out per story; both at batch price
    triageUsd: priceUsage(MODEL_HAIKU, { input_tokens: 2_500, output_tokens: 300 }, { batch: true }),
    storyUsd: priceUsage(MODEL_SONNET, { input_tokens: 9_000, output_tokens: 5_000 }, { batch: true }),
  };
  return { worst, expected, triagePrefixChars, storyPrefixChars, companySlugs: slugs.length };
}

// ---------- dry run: reads only ----------

export type ItemType = 'registry feeds' | 'publication posts' | 'company timelines' | 'stored, untriaged';
export type Estimate = {
  range: { from: string; to: string };
  feeds: { active: number; fetched: number; failed: number; refused: number };
  found: Record<ItemType, number>;
  undatedOrOutOfRange: { feedUndated: number; libraryUndated: number };
  alreadyHandled: number;
  /** Of toTriageTotal: items already stored (e.g. the library seed) that are still `new`. */
  storedPending: number;
  contentDuplicates: number;
  toTriage: Record<ItemType, number>;
  toTriageTotal: number;
  perMonth: { month: string; items: number }[];
  chunks: Chunk[];
  triage: { worstUsd: number; expectedUsd: number };
  generation: { stories: number; worstUsd: number; expectedUsd: number };
  total: { worstUsd: number; expectedUsd: number };
  budget: { mtd: number; remainingRuns: number; medianRunCost: number; forecastWorst: number; monthlyCap: number; perRunCap: number };
  units: { worst: Units; expected: Units };
};

const LIB_TYPES: { dir: string; type: ItemType }[] = [
  { dir: 'library/publications', type: 'publication posts' },
  { dir: 'library/companies', type: 'company timelines' },
];
const mdFiles = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort() : []);
/** 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD' -> UTC Date, or null (the seed's rule). */
function toDate(d?: string): Date | null {
  if (!d) return null;
  const [y, m = '01', day = '01'] = d.split('-');
  const t = new Date(`${y}-${m}-${day}T00:00:00Z`);
  return Number.isNaN(t.getTime()) ? null : t;
}

/** The dated links the library holds: every post in library/publications and every decision or coverage link in library/companies. */
export function libraryItems(root: string): { url: string; normalizedUrl: string; at: Date | null; type: ItemType }[] {
  const out: { url: string; normalizedUrl: string; at: Date | null; type: ItemType }[] = [];
  const quiet = { warn: () => {} };
  const add = (url: string, date: string | undefined, type: ItemType) => {
    const n = normalizeUrl(url);
    if (n) out.push({ url, normalizedUrl: n, at: toDate(date), type });
  };
  for (const f of mdFiles(path.join(root, LIB_TYPES[0]!.dir))) {
    const md = fs.readFileSync(path.join(root, LIB_TYPES[0]!.dir, f), 'utf8');
    for (const p of parsePublicationFile(md, f.replace('.md', ''), quiet)) {
      if (p.userSubmitted) continue;
      for (const post of p.posts) add(post.url, post.date, 'publication posts');
    }
  }
  for (const f of mdFiles(path.join(root, LIB_TYPES[1]!.dir))) {
    const md = fs.readFileSync(path.join(root, LIB_TYPES[1]!.dir, f), 'utf8');
    const slug = parseFrontmatter(md).slug || f.replace('.md', '');
    for (const e of parseCompanyFile(md, slug, quiet).events) add(e.url, e.date, 'company timelines');
  }
  return out;
}

export type EstimateDeps = {
  fetcher: typeof fetch;
  lookup?: Parameters<typeof fetchFeed>[0]['lookup'];
  root?: string;
  /** Report progress lines (the CLI prints them). */
  log?: (s: string) => void;
};

/**
 * The dry run. Every database phase is a READ ONLY transaction (accessMode 'read only', so
 * Postgres itself refuses an INSERT/UPDATE/DELETE), there is no LLM parameter, and feeds are
 * fetched with plain GETs (no conditional headers) that are parsed but never stored.
 */
export async function estimateBackfill(db: Db, deps: EstimateDeps, opts: BackfillOpts, now: Date = new Date()): Promise<Estimate> {
  const ro = <T>(f: (tx: Db) => Promise<T>): Promise<T> => db.transaction((tx) => f(tx as unknown as Db), { accessMode: 'read only' });
  const log = deps.log ?? (() => {});
  const r = rangeOf(opts);
  const window: ItemWindow = { from: r.from, to: r.end };
  const perRunCap = opts.perRunCap ?? PER_RUN_CAP;

  const srcs = await ro((tx) => tx.select().from(sources).where(and(eq(sources.active, true), isNotNull(sources.feedUrl))));
  log(`fetching ${srcs.length} feeds (read-only GETs, nothing stored)...`);
  const feedCands = new Map<string, { at: Date | null; contentHash: string | null }>();
  const feeds = { active: srcs.length, fetched: 0, failed: 0, refused: 0 };
  const failures: string[] = [];
  let feedUndated = 0;
  let next = 0;
  const worker = async () => {
    while (next < srcs.length) {
      const s: Source = { ...srcs[next++]!, etag: null, lastModified: null }; // full feed, not a 304
      if (isForbiddenFeed(s.feedUrl!)) { feeds.refused++; continue; }
      if (digestTag(s.feedUrl)) continue; // digest newsletters (TLDR) feed the live runs only: their issues are not stories
      const o = await fetchFeed({ fetcher: deps.fetcher, lookup: deps.lookup }, s, 10_000);
      if (o.kind !== 'ok') { feeds.failed++; failures.push(`${s.slug}: ${o.kind === 'failed' ? o.reason : o.kind}`); continue; }
      feeds.fetched++;
      for (const c of candidates({ now }, s, o.feed, r.from)) {
        if (!c.publishedAt) { feedUndated++; continue; }
        if (c.publishedAt >= r.end) continue;
        if (!feedCands.has(c.normalizedUrl)) feedCands.set(c.normalizedUrl, { at: c.publishedAt, contentHash: c.contentHash ?? null });
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  for (const f of failures) log(`  feed not read: ${f}`);

  const lib = libraryItems(deps.root ?? '.');
  const libUndated = lib.filter((l) => !l.at).length;
  const libInRange = lib.filter((l) => l.at && l.at >= r.from && l.at < r.end);

  const found: Record<ItemType, number> = { 'registry feeds': 0, 'publication posts': 0, 'company timelines': 0, 'stored, untriaged': 0 };
  const toTriage: Record<ItemType, number> = { ...found };
  const plan: PlanItem[] = [];
  let alreadyHandled = 0;
  let storedPending = 0;
  let contentDuplicates = 0;
  const units = await ro((tx) => unitCosts(tx));

  await ro(async (tx) => {
    // One map of every URL we care about: type by priority timeline > posts > feed (a URL counts once).
    type Cand = { at: Date; type: ItemType; contentHash: string | null };
    const all = new Map<string, Cand>();
    for (const l of libInRange) if (l.type === 'company timelines') all.set(l.normalizedUrl, { at: l.at!, type: l.type, contentHash: null });
    for (const l of libInRange) if (!all.has(l.normalizedUrl)) all.set(l.normalizedUrl, { at: l.at!, type: l.type, contentHash: null });
    for (const [u, c] of feedCands) if (!all.has(u)) all.set(u, { at: c.at!, type: 'registry feeds', contentHash: c.contentHash });
    for (const c of all.values()) found[c.type]++;

    // Stored rows: what is already triaged or storied is skipped; what is still pending counts.
    const urls = [...all.keys()];
    const stored = new Map<string, { status: string; attempts: number }>();
    for (let i = 0; i < urls.length; i += 500) {
      const rows = await tx
        .select({ u: items.normalizedUrl, status: items.status, triage: items.triage })
        .from(items)
        .where(inArray(items.normalizedUrl, urls.slice(i, i + 500)));
      for (const x of rows) stored.set(x.u, { status: x.status, attempts: (x.triage as { attempts?: number } | null)?.attempts ?? 0 });
    }
    const hashes = [...new Set([...all.values()].filter((c) => c.type === 'registry feeds' && c.contentHash).map((c) => c.contentHash!))];
    const knownHashes = new Set<string>();
    for (let i = 0; i < hashes.length; i += 500) {
      const rows = await tx.select({ h: items.contentHash }).from(items).where(inArray(items.contentHash, hashes.slice(i, i + 500)));
      for (const x of rows) if (x.h) knownHashes.add(x.h);
    }
    const pendingStatus = (s: { status: string; attempts: number }) => s.status === 'new' || (s.status === 'triage_failed' && s.attempts < 2);
    for (const [u, c] of all) {
      const st = stored.get(u);
      if (st) {
        if (!pendingStatus(st)) { alreadyHandled++; continue; }
        storedPending++;
      } else if (c.contentHash && knownHashes.has(c.contentHash)) { contentDuplicates++; continue; }
      toTriage[c.type]++;
      plan.push({ at: c.at, pending: true });
    }
    // Stored, untriaged, in the window, and not in the library files or this feed read.
    const rows = await tx
      .select({ u: items.normalizedUrl, at: items.publishedAt, status: items.status, triage: items.triage })
      .from(items)
      .where(and(or(eq(items.status, 'new'), eq(items.status, 'triage_failed')), gte(items.publishedAt, r.from), lt(items.publishedAt, r.end)));
    for (const x of rows) {
      if (all.has(x.u)) continue;
      if (!pendingStatus({ status: x.status, attempts: (x.triage as { attempts?: number } | null)?.attempts ?? 0 })) continue;
      found['stored, untriaged']++;
      storedPending++;
      toTriage['stored, untriaged']++;
      plan.push({ at: x.at!, pending: true });
    }
    // Items already triaged still take a share of the story quota (so the split is stable on a rerun).
    const done = await tx
      .select({ at: items.publishedAt })
      .from(items)
      .where(and(notInArray(items.status, ['new', 'triage_failed', 'duplicate', 'near_duplicate']), gte(items.publishedAt, r.from), lt(items.publishedAt, r.end)));
    for (const x of done) plan.push({ at: x.at!, pending: false });
  });

  const toTriageTotal = Object.values(toTriage).reduce((a, b) => a + b, 0);
  const chunks = planChunks(plan, r, opts.cap, perRunCap, units.worst);
  const stories = chunks.reduce((a, c) => a + c.quota, 0);
  const perMonthMap = new Map<string, number>();
  for (const p of plan) perMonthMap.set(ym(p.at), (perMonthMap.get(ym(p.at)) ?? 0) + 1);
  const perMonth = [...perMonthMap].sort().map(([month, n]) => ({ month, items: n }));

  const triage = { worstUsd: toTriageTotal * units.worst.triageUsd, expectedUsd: toTriageTotal * units.expected.triageUsd };
  const generation = { stories, worstUsd: stories * units.worst.storyUsd, expectedUsd: stories * units.expected.storyUsd };
  const [mtd, median] = await ro(async (tx) => [await monthToDate(tx, now), await medianRunCost(tx)] as const);
  const left = remainingRuns(now);
  const total = { worstUsd: triage.worstUsd + generation.worstUsd, expectedUsd: triage.expectedUsd + generation.expectedUsd };
  return {
    range: { from: opts.from, to: opts.to },
    feeds,
    found,
    undatedOrOutOfRange: { feedUndated, libraryUndated: libUndated },
    alreadyHandled,
    storedPending,
    contentDuplicates,
    toTriage,
    toTriageTotal,
    perMonth,
    chunks,
    triage,
    generation,
    total,
    budget: { mtd, remainingRuns: left, medianRunCost: median, forecastWorst: mtd + total.worstUsd + left * median, monthlyCap: MONTHLY_CAP_USD, perRunCap },
    units: { worst: units.worst, expected: units.expected },
  };
}

const usd = (n: number) => `$${n.toFixed(2)}`;
const usd4 = (n: number) => `$${n.toFixed(4)}`;
export function formatEstimate(e: Estimate): string {
  const L: string[] = [];
  const row = (k: string, v: string | number) => L.push(`  ${k.padEnd(34)} ${v}`);
  L.push(`Backfill dry run: ${e.range.from} .. ${e.range.to} (nothing was written, no LLM call was made)`);
  L.push('', 'Feeds');
  row('active registry feeds', e.feeds.active);
  row('read', e.feeds.fetched);
  row('failed', e.feeds.failed);
  row('refused (platform rule)', e.feeds.refused);
  L.push('', 'Items found in the date range, by source type');
  for (const k of Object.keys(e.found) as ItemType[]) row(k, e.found[k]);
  row('feed items with no date (left out)', e.undatedOrOutOfRange.feedUndated);
  row('library links with no date (left out)', e.undatedOrOutOfRange.libraryUndated);
  L.push('', 'After dedupe (against the items already stored)');
  row('already triaged / storied / duplicate', e.alreadyHandled);
  row('same content as a stored item', e.contentDuplicates);
  row('already stored, still pending', e.storedPending);
  for (const k of Object.keys(e.toTriage) as ItemType[]) row(`to triage: ${k}`, e.toTriage[k]);
  row('to triage: total', e.toTriageTotal);
  L.push('', 'Items per month (pending + already handled)');
  for (const m of e.perMonth) row(m.month, m.items);
  L.push('', `Cost estimate (Batch API both steps; "worst" = the budget guard's basis, "expected" = TD §10 token assumptions)`);
  row('triage unit, worst / expected', `${usd4(e.units.worst.triageUsd)} / ${usd4(e.units.expected.triageUsd)} per item`);
  row('story unit, worst / expected', `${usd4(e.units.worst.storyUsd)} / ${usd4(e.units.expected.storyUsd)} per story`);
  row(`triage, ${e.toTriageTotal} items`, `${usd(e.triage.worstUsd)} worst / ${usd(e.triage.expectedUsd)} expected`);
  row(`generation, ${e.generation.stories} stories`, `${usd(e.generation.worstUsd)} worst / ${usd(e.generation.expectedUsd)} expected`);
  row('TOTAL', `${usd(e.total.worstUsd)} worst / ${usd(e.total.expectedUsd)} expected (TD §10: $17.40)`);
  L.push('', 'Budget guard');
  row('month to date (ledger)', usd(e.budget.mtd));
  row('slots left this month x median', `${e.budget.remainingRuns} x ${usd(e.budget.medianRunCost)}`);
  row(`forecast with all of it (worst)`, `${usd(e.budget.forecastWorst)} vs $${e.budget.monthlyCap} monthly cap`);
  L.push('', `Sub-runs (each at or under the $${e.budget.perRunCap} per-run cap; plus run backfill-ingest-${e.range.from} that fetches the feeds)`);
  L.push(`  ${'run_key'.padEnd(22)} ${'window'.padEnd(23)} ${'items'.padStart(6)} ${'pending'.padStart(8)} ${'stories'.padStart(8)} ${'worst'.padStart(8)}`);
  for (const c of e.chunks) {
    L.push(`  ${c.key.padEnd(22)} ${`${ymd(c.start)}..${ymd(new Date(c.end.getTime() - DAY))}`.padEnd(23)} ${String(c.items).padStart(6)} ${String(c.pending).padStart(8)} ${String(c.quota).padStart(8)} ${usd(c.estUsd).padStart(8)}${c.overCap ? '  OVER CAP' : ''}`);
  }
  L.push('', 'Stories is an upper bound: the quota is spent only on items whose triage passes (total score 10+ with a decision and an alternative).');
  return L.join('\n');
}

// ---------- real run: drives the state machine ----------

export type RunDeps = {
  db: Db;
  llm: Llm;
  fetcher: typeof fetch;
  lookup?: Parameters<typeof fetchFeed>[0]['lookup'];
  now?: () => Date;
  /** Waits between ticks while a batch is in flight (default 30 s). */
  sleep?: (ms: number) => Promise<void>;
  /** Called once before anything else: the CLI seeds sources and library items here. */
  seed?: (db: Db) => Promise<unknown>;
  log?: (s: string) => void;
  maxTicksPerRun?: number;
};

export type ChunkResult = { key: string; status: RunStatus | 'skipped' | 'left-for-owner'; note?: string };
export type BackfillResult = { runs: ChunkResult[]; generated: number };

const STORY_STATES = ['pending_audit', 'published', 'audit_failed'];

/** Stories the backfill has made so far (lint failures do not count against the cap). */
export async function generatedSoFar(db: Db): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(stories)
    .innerJoin(runs, eq(runs.id, stories.runId))
    .where(and(like(runs.runKey, `${RUN_PREFIX}%`), inArray(stories.status, STORY_STATES)));
  return r?.n ?? 0;
}

type Scope = { window: ItemWindow; cap: number; rangeEnd: Date; perRunCap: number };

/** This chunk's story count: the remaining cap, split by how many of the remaining items fall in the chunk. */
async function chunkQuota(db: Db, s: Scope): Promise<number> {
  const left = s.cap - (await generatedSoFar(db));
  if (left <= 0) return 0;
  const live = notInArray(items.status, ['duplicate', 'near_duplicate']);
  const count = async (from: Date, to: Date) =>
    (await db.select({ n: sql<number>`count(*)::int` }).from(items).where(and(live, gte(items.publishedAt, from), lt(items.publishedAt, to))))[0]!.n;
  const mine = await count(s.window.from, s.window.to);
  const rest = await count(s.window.from, s.rangeEnd);
  if (!mine || !rest) return 0;
  return Math.min(left, Math.ceil((left * mine) / rest));
}

/** Steps of one month sub-run. Fetching already happened in the ingest run. */
function chunkSteps(s: Scope): StepRegistry {
  return {
    fetching: async () => 'triaging',
    triaging: (ctx) => backfillTriagingStep(ctx, s.window, s.perRunCap),
    selecting: async (ctx) => {
      const [run] = await ctx.db.select({ batchId: runs.batchId, budget: runs.budget }).from(runs).where(eq(runs.id, ctx.runId));
      if (!run) throw new Error(`run ${ctx.runId} not found`);
      if (run.batchId) return 'submitted';
      const room = async () => s.perRunCap - (await runCost(ctx.db, ctx.runId));
      let decision = run.budget as Awaited<ReturnType<typeof decideForBackfill>>['decision'] | null;
      if (!decision) {
        const d = await decideForBackfill(ctx, { window: s.window, quota: await chunkQuota(ctx.db, s), perRunCap: await room() });
        decision = d.decision;
        await ctx.db.update(runs).set({ budget: decision }).where(eq(runs.id, ctx.runId));
        await ctx.log(d.note);
      }
      if (!decision.generate) {
        await ctx.log(decision.reason.startsWith('no generation') ? decision.reason : `no generation: ${decision.reason}`);
        return 'done';
      }
      const ids = await selectItems(ctx, decision, { window: s.window });
      if (!ids.length) {
        await ctx.log('no generation: nothing selected');
        return 'done';
      }
      const batchId = await submitGeneration(ctx, ids, decision, await room());
      if (!batchId) {
        await ctx.log('no generation: nothing fits the per-run cap');
        return 'done';
      }
      // The batch may take hours; the 24 h give-up clocks (waitForBatch, collect) start at started_at.
      await ctx.db.update(runs).set({ startedAt: ctx.now }).where(eq(runs.id, ctx.runId));
      return 'submitted';
    },
    submitted: waitForBatch,
    collecting: collectingStep,
  };
}

/** Steps of the ingest run: every registry feed at its full depth since `from`, then done. */
function ingestSteps(from: Date, end: Date): StepRegistry {
  const never = async (): Promise<RunStatus> => { throw new Error('ingest run has no such step'); };
  return {
    fetching: async (ctx) => {
      const r = await fetchFeeds(ctx, from);
      // Keep the daily runs away from everything in the range (also what this chunk just inserted).
      await markBackfillItems(ctx.db, { from, to: end });
      return r.more ? 'fetching' : 'triaging';
    },
    triaging: async () => 'done',
    selecting: never,
    submitted: never,
    collecting: never,
  };
}

const TERMINAL = new Set(['done', 'failed']);

async function waiting(db: Db, runId: string): Promise<boolean> {
  const [r] = await db.select({ status: runs.status, counts: runs.counts }).from(runs).where(eq(runs.id, runId));
  if (!r) return false;
  return r.status === 'submitted' || r.status === 'collecting' || !!(r.counts as { triageBatch?: { batchId?: string } } | null)?.triageBatch?.batchId;
}

/** Did the run write any story row (whatever its status)? */
async function hasStories(db: Db, runId: string): Promise<boolean> {
  const [r] = await db.select({ id: stories.id }).from(stories).where(eq(stories.runId, runId)).limit(1);
  return !!r;
}

/** Creates (or reopens a failed, batch-free) run row and drives it to a terminal status. */
async function drive(d: Required<Pick<RunDeps, 'db' | 'llm' | 'fetcher' | 'now' | 'sleep' | 'log' | 'maxTicksPerRun'>> & Pick<RunDeps, 'lookup'>, key: string, win: { from: Date; to: Date }, steps: StepRegistry, startAt: RunStatus, reopenEmpty = false): Promise<ChunkResult> {
  const { db } = d;
  const [have] = await db.select().from(runs).where(eq(runs.runKey, key));
  let runId: string;
  if (!have) {
    [{ id: runId }] = (await db
      .insert(runs)
      .values({ runKey: key, trigger: 'manual', status: startAt, startedAt: d.now(), counts: { ...zeroCounts(), backfill: { from: win.from.toISOString(), to: win.to.toISOString() } } })
      .returning({ id: runs.id })) as [{ id: string }];
    d.log(`${key}: started`);
  } else {
    runId = have.id;
    if (have.status === 'done') {
      if (!reopenEmpty || (await hasStories(db, runId))) return { key, status: 'skipped', note: 'already finished' };
      // Finished without a single story (budget refusal, quota 0, nothing passed triage): try again, with a fresh decision.
      await db.update(runs).set({ status: startAt, error: null, finishedAt: null, leaseUntil: null, budget: null }).where(eq(runs.id, runId));
      d.log(`${key}: reopened, it finished with no stories`);
    } else
    if (have.status === 'failed') {
      const c = have.counts as { generation?: { submittingAt?: string }; triageBatch?: unknown; retry?: unknown } | null;
      if (have.batchId || c?.generation?.submittingAt || c?.triageBatch || c?.retry) {
        return { key, status: 'left-for-owner', note: `failed with a batch in flight or started (${have.error ?? 'no error'}); check the Anthropic console, then decide` };
      }
      await db.update(runs).set({ status: startAt, error: null, finishedAt: null, leaseUntil: null, budget: null }).where(eq(runs.id, runId));
      d.log(`${key}: reopened after failure (${have.error ?? 'no error'})`);
    } else d.log(`${key}: resuming at ${have.status}`);
  }
  for (let tick = 0; tick < d.maxTicksPerRun; tick++) {
    const ctx = makeRunCtx({ db, llm: d.llm, fetcher: d.fetcher, lookup: d.lookup, runId, now: d.now(), ledgerKind: 'backfill' });
    const r = await tryAdvanceRun(ctx, steps);
    if (TERMINAL.has(r.status)) {
      const [row] = await db.select({ error: runs.error }).from(runs).where(eq(runs.id, runId));
      d.log(`${key}: ${r.status}${row?.error ? ` (${row.error})` : ''}`);
      return { key, status: r.status, note: row?.error ?? undefined };
    }
    if (!r.executed || (await waiting(db, runId))) await d.sleep(30_000);
  }
  throw new Error(`${key}: still not finished after ${d.maxTicksPerRun} steps`);
}

/** Overlap with a finished backfill run's window (so a rerun with a different split still skips finished months). */
async function finishedOverlap(db: Db, w: { from: Date; to: Date }): Promise<string | null> {
  const rows = await db.select({ id: runs.id, key: runs.runKey, counts: runs.counts }).from(runs).where(and(like(runs.runKey, `${RUN_PREFIX}%`), notLike(runs.runKey, `${RUN_PREFIX}ingest-%`), eq(runs.status, 'done')));
  for (const r of rows) {
    const b = (r.counts as { backfill?: { from: string; to: string } } | null)?.backfill;
    // A month that finished with no stories is not covered: it is tried again.
    if (b && new Date(b.from) < w.to && new Date(b.to) > w.from && (await hasStories(db, r.id))) return r.key;
  }
  return null;
}

/** The planning input from the database after the ingest run: every non-duplicate item in the range. */
async function planInput(db: Db, r: Range): Promise<PlanItem[]> {
  const rows = await db
    .select({ at: items.publishedAt, status: items.status, triage: items.triage })
    .from(items)
    .where(and(notInArray(items.status, ['duplicate', 'near_duplicate']), gte(items.publishedAt, r.from), lt(items.publishedAt, r.end)));
  return rows.map((x) => ({
    at: x.at!,
    pending: x.status === 'new' || (x.status === 'triage_failed' && ((x.triage as { attempts?: number } | null)?.attempts ?? 0) < 2),
  }));
}

export async function runBackfill(deps: RunDeps, opts: BackfillOpts): Promise<BackfillResult> {
  const d = {
    db: deps.db, llm: deps.llm, fetcher: deps.fetcher, lookup: deps.lookup,
    now: deps.now ?? (() => new Date()),
    sleep: deps.sleep ?? ((ms: number) => new Promise<void>((res) => setTimeout(res, ms))),
    log: deps.log ?? (() => {}),
    maxTicksPerRun: deps.maxTicksPerRun ?? 100_000,
  };
  const r = rangeOf(opts);
  const perRunCap = opts.perRunCap ?? PER_RUN_CAP;
  const results: ChunkResult[] = [];
  if (deps.seed) await deps.seed(d.db);
  // The seeded library items (and anything already stored) in the range belong to the backfill from here on.
  const flagged = await markBackfillItems(d.db, { from: r.from, to: r.end });
  d.log(`flagged ${flagged} stored items in the range as backfill items (the daily runs skip them)`);

  const ingest = await drive(d, `${RUN_PREFIX}ingest-${opts.from}`, { from: r.from, to: r.end }, ingestSteps(r.from, r.end), 'fetching');
  results.push(ingest);
  if (ingest.status !== 'done' && ingest.status !== 'skipped') return { runs: results, generated: await generatedSoFar(d.db) };

  const units = await unitCosts(d.db);
  const chunks = planChunks(await planInput(d.db, r), r, opts.cap, perRunCap, units.worst);
  for (const c of chunks) {
    if ((await generatedSoFar(d.db)) >= opts.cap) { d.log(`cap of ${opts.cap} stories reached; stopping`); break; }
    const win = { from: c.start, to: c.end };
    const overlap = await finishedOverlap(d.db, win);
    if (overlap) { results.push({ key: c.key, status: 'skipped', note: `window already covered by finished run ${overlap}` }); d.log(`${c.key}: skipped, ${overlap} already finished`); continue; }
    const res = await drive(d, c.key, win, chunkSteps({ window: win, cap: opts.cap, rangeEnd: r.end, perRunCap }), 'triaging', true);
    results.push(res);
    if (res.status === 'failed' || res.status === 'left-for-owner') { d.log(`stopping: ${c.key} ${res.status}`); break; }
  }
  return { runs: results, generated: await generatedSoFar(d.db) };
}

// ---------- CLI ----------

function arg(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  if (i < 0) return undefined;
  const v = argv[i + 1];
  if (v === undefined || v.startsWith('--')) throw new Error(`${name} needs a value`);
  return v;
}

export async function main(argv: string[]): Promise<number> {
  const opts: BackfillOpts = {
    from: arg(argv, '--from') ?? '2025-12-07',
    to: arg(argv, '--to') ?? '2026-12-07',
    cap: Number(arg(argv, '--cap') ?? 300),
  };
  if (!Number.isInteger(opts.cap) || opts.cap < 0) throw new Error('--cap must be a whole number');
  const dry = argv.includes('--dry-run');
  if (!dry && !argv.includes('--yes')) {
    console.error('Refusing to run for real without --yes. This calls the Anthropic API and writes runs, items, stories and ledger rows.\nRun with --dry-run first.');
    return 2;
  }
  const db = getDb();
  if (dry) {
    const e = await estimateBackfill(db, { fetcher: fetch, log: (s) => console.error(s) }, opts);
    console.log(formatEstimate(e));
    return 0;
  }
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
  const { seedSources } = await import('./seed-sources.js');
  const res = await runBackfill(
    { db, llm: anthropicLlm(key), fetcher: fetch, seed: (x) => seedSources(x), log: (s) => console.log(`${new Date().toISOString()} ${s}`) },
    opts,
  );
  console.log(JSON.stringify(res, null, 2));
  return res.runs.some((x) => x.status === 'failed' || x.status === 'left-for-owner') ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e); process.exit(1); });
}
