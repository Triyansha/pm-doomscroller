// Extract (TD §4.3, research/embedding-permissions.md §2, §4): article text under each
// platform's terms. Runs at the start of the `triaging` step, so triage sees extracted text.
//
// | Platform (platformOf)            | What we read                                         | mode       |
// |----------------------------------|------------------------------------------------------|------------|
// | Substack, Medium, Medium-hosted  | the feed's content:encoded only; never the post page | rss / none |
// | Stratechery                      | nothing beyond the feed summary (items.excerpt)      | none       |
// | Company blogs and the rest       | one page fetch if robots.txt allows; Defuddle on     | page       |
// |                                  | jsdom, Readability fallback. robots disallow, 401/   | none       |
// |                                  | 402/403/406/429, ToS restricted → link only; only a  | (rss on a  |
// |                                  | transient failure falls back to feed content:encoded | transient) |
//
// A fully paywalled source (paywall `full`) is link-only everywhere. Text is kept for 30 days
// (text_expires_at = fetched_at + 30 d) and nulled by purgeExpiredText.
// jsdom, Defuddle and Readability are loaded on first use (dynamic import): api/feed imports the
// run framework, and the feed endpoint's cold start shouldn't pay for jsdom.
import { and, asc, count, eq, isNotNull, isNull, lt } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { items, sources, submissions } from '../db/schema.js';
import type { RunCtx, RunStatus } from '../run.js';
import { safeFetch } from '../http.js';
import { decode, htmlToText } from './fetch.js';
import { FEED_UA } from '../ua.js';
import { MIN_FINGERPRINT_WORDS, TEXT_TTL_MS, refingerprintItem } from './dedupe.js';
import { platformOf } from './platform.js';
import { robotsAllows, type RobotsCtx } from './robots.js';
import { triagePending } from './triage.js';
import { inWindow, type ItemWindow } from './window.js';
import { checkEmbedPolicy, EMBED_RECHECK_MS } from './embed-policy.js';

export { platformOf, type Platform } from './platform.js';

type Item = typeof items.$inferSelect;
type Source = typeof sources.$inferSelect;

export type ExtractMode = 'rss' | 'page' | 'none';
/** Why there is no text (mode `none`), for the run log and the submission log (PRD U1 AC5). */
export type NoTextReason = 'paywalled' | 'platform' | 'robots' | 'blocked' | 'failed';
export type ExtractResult = {
  text: string | null;
  author?: string;
  /** ISO 8601. */
  publishedAt?: string;
  title?: string;
  mode: ExtractMode;
  reason?: NoTextReason;
  /**
   * The article GET, when extraction made one: its status and headers (reused by the embed
   * check so each article is requested at most once), or 'failed' when the request didn't complete.
   */
  page?: PageFetch;
};
/** What checkEmbedPolicy needs from an article GET already made, or 'failed' (no response). */
export type PageFetch = { status: number; headers: Headers } | 'failed';

/** Parsed article: HTML content plus metadata, or null when nothing article-like was found. */
export type Parsed = { html: string; title?: string; author?: string; published?: string } | null;
export type ExtractDeps = {
  /** Defuddle on a jsdom Document; tests replace it to exercise the Readability fallback. */
  defuddle?: (doc: Document, url: string) => Promise<Parsed>;
};

/** Network extractions (page fetches) per extractPending call: 2 waves of 8 × (robots + page, 10 s each) ≈ 40 s worst case. */
export const EXTRACT_NETWORK_PER_STEP = 16;
export const EXTRACT_CONCURRENCY = 8;
/** Items without network work (feed-only platforms) handled per call. */
export const EXTRACT_ITEMS_PER_STEP = 200;
/** Stale embed policies re-checked per call (each is one page fetch, plus robots.txt). */
export const EMBED_CHECKS_PER_STEP = 8;
/** Extracted text longer than this is cut (about 30k words; far beyond any article we summarise). */
export const MAX_TEXT_CHARS = 200_000;

const words = (t: string) => t.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
const clean = (s: string | null | undefined) => (s && s.trim() ? s.trim() : undefined);
const iso = (s: string | undefined) => {
  if (!s) return undefined;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
};

const runDefuddle = async (doc: Document, url: string): Promise<Parsed> => {
  const { Defuddle } = await import('defuddle/node');
  const r = await Defuddle(doc, url);
  return r.content ? { html: r.content, title: r.title, author: r.author, published: r.published } : null;
};

/** Readability on its own Document (it mutates the tree). */
async function runReadability(html: string, url: string): Promise<Parsed> {
  const [{ JSDOM }, { Readability }] = await Promise.all([import('jsdom'), import('@mozilla/readability')]);
  const dom = new JSDOM(html, { url });
  try {
    const r = new Readability(dom.window.document).parse();
    return r?.content
      ? { html: r.content, title: r.title ?? undefined, author: r.byline ?? undefined, published: r.publishedTime ?? undefined }
      : null;
  } finally {
    dom.window.close();
  }
}

/**
 * Defuddle, then Readability when Defuddle fails or finds fewer than MIN_FINGERPRINT_WORDS words.
 * jsdom runs no scripts and loads no subresources (its defaults).
 */
async function parseArticle(html: string, url: string, deps: ExtractDeps): Promise<Parsed> {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM(html, { url });
  let first: Parsed = null;
  try {
    first = await (deps.defuddle ?? runDefuddle)(dom.window.document, url);
  } catch {
    first = null;
  } finally {
    dom.window.close();
  }
  if (first && words(htmlToText(first.html)) >= MIN_FINGERPRINT_WORDS) return first;
  let second: Parsed = null;
  try {
    second = await runReadability(html, url);
  } catch {
    second = null;
  }
  if (second && words(htmlToText(second.html)) >= (first ? words(htmlToText(first.html)) : 0)) {
    // Keep metadata Defuddle found but Readability didn't.
    return { ...second, author: second.author ?? first?.author, published: second.published ?? first?.published, title: second.title ?? first?.title };
  }
  return first;
}

/** Feed text (content:encoded, stored by the fetch step) as an `rss` result, else `none` for `reason`. */
const fromFeed = (item: Item, reason: NoTextReason, page?: PageFetch): ExtractResult =>
  item.text ? { text: item.text, mode: 'rss', page } : { text: null, mode: 'none', reason, page };
/** Link only: no full text at all (the item keeps its short feed excerpt). */
const linkOnly = (reason: NoTextReason, page?: PageFetch): ExtractResult => ({ text: null, mode: 'none', reason, page });

/**
 * One page fetch (robots.txt permitting), then Defuddle/Readability, for a bare URL. `failed` says
 * what a transient failure becomes (an item falls back to its feed text; a bare URL has none).
 */
async function readPage(
  ctx: RobotsCtx, url: string, deps: ExtractDeps, failed: (page?: PageFetch) => ExtractResult,
): Promise<ExtractResult> {
  // robots.txt and bot walls are the publisher saying no: link only, never the feed's full text.
  if (!(await robotsAllows(ctx, url))) return linkOnly('robots');
  let res: Response;
  try {
    res = await safeFetch(url, {
      fetcher: ctx.fetcher,
      lookup: ctx.lookup,
      headers: { 'user-agent': FEED_UA, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' },
    });
  } catch (e) {
    await ctx.log(`extract ${url}: ${e instanceof Error ? e.message : String(e)}`);
    return failed('failed');
  }
  const page: PageFetch = { status: res.status, headers: res.headers };
  // Bot walls (Medium-hosted 403, Uber's 406), auth and paywalls: no retries with other agents.
  if (res.status === 402) return linkOnly('paywalled', page);
  if (res.status === 401 || res.status === 403 || res.status === 406 || res.status === 429) return linkOnly('blocked', page);
  // Transient trouble (server error, not HTML, nothing parseable): the feed's own text if any.
  if (!res.ok) return failed(page);
  const type = res.headers.get('content-type') ?? '';
  if (type && !/html/i.test(type)) return failed(page);
  let parsed: Parsed = null;
  try {
    const html = decode(new Uint8Array(await res.arrayBuffer()), type);
    parsed = await parseArticle(html, res.url || url, deps);
  } catch {
    parsed = null;
  }
  const text = parsed ? htmlToText(parsed.html).slice(0, MAX_TEXT_CHARS) : '';
  if (!parsed || !text) return failed(page);
  return {
    page,
    text,
    mode: 'page',
    title: clean(parsed.title),
    author: clean(parsed.author),
    publishedAt: iso(clean(parsed.published)),
  };
}

const fromPage = (ctx: RunCtx, item: Item, deps: ExtractDeps): Promise<ExtractResult> =>
  readPage(ctx, item.url, deps, (page) => fromFeed(item, 'failed', page));

/** Text of one article at a bare URL (no items row): robots check, safe fetch, Defuddle/Readability. Never throws for network trouble. */
export const readArticle = (ctx: RobotsCtx, url: string, deps: ExtractDeps = {}): Promise<ExtractResult> =>
  readPage(ctx, url, deps, (page) => linkOnly('failed', page));

/**
 * Text for one item under its platform's terms (table at the top of this file). Never throws for
 * network trouble. Link only (mode `none`, text null; the item keeps its short excerpt) when the
 * source is fully paywalled or its terms restrict automation, when robots.txt disallows the page,
 * and on 401/402/403/406/429. Only transient failures (network error, non-2xx otherwise, non-HTML,
 * nothing parseable) fall back to the feed's own content:encoded text.
 */
export async function extractItem(ctx: RunCtx, item: Item, source: Source, deps: ExtractDeps = {}): Promise<ExtractResult> {
  if (source.paywall === 'full') return linkOnly('paywalled');
  switch (platformOf(source, item.url)) {
    case 'substack':
    case 'medium':
      return fromFeed(item, 'platform');
    case 'stratechery':
      return { text: null, mode: 'none', reason: 'platform' };
    case 'company':
      if (source.tosAutomation === 'restricted') return linkOnly('platform');
      return fromPage(ctx, item, deps);
  }
}

/** Nulls items.text whose text_expires_at has passed. Returns how many were nulled. Runs at the start of every run's triaging step. */
export async function purgeExpiredText(db: Db, now: Date): Promise<number> {
  const rows = await db
    .update(items)
    .set({ text: null })
    .where(and(isNotNull(items.text), lt(items.textExpiresAt, now)))
    .returning({ id: items.id });
  return rows.length;
}

/** The submission log's reasons for a link-only result (PRD U1 AC5). */
export const REJECT_REASONS: Record<NoTextReason, string> = {
  paywalled: 'paywalled, link only',
  robots: 'robots.txt disallows',
  platform: 'platform terms, link only',
  blocked: 'the site blocks automated reading, link only',
  failed: 'could not read the page, link only',
};

/** Pending: not yet extracted (extract_mode null) and still `new` (duplicates are never extracted). */
const pendingFor = (w?: ItemWindow) => and(isNull(items.extractMode), eq(items.status, 'new'), w ? inWindow(w) : eq(items.backfill, false));

/** Runs `fn` over `xs` with at most `n` in flight; results keep the input order. */
async function pool<T, R>(xs: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(xs.length);
  let next = 0;
  const worker = async () => {
    while (next < xs.length) {
      const i = next++;
      out[i] = await fn(xs[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, xs.length) }, worker));
  return out;
}

/**
 * apply() guarded: a database error on one item is logged and the item is still marked
 * extract_mode 'none' where possible, so one bad row neither fails the run nor loops forever.
 */
async function applySafely(ctx: RunCtx, item: Item, r: ExtractResult): Promise<ExtractMode> {
  try {
    await apply(ctx, item, r);
    return r.mode;
  } catch (e) {
    // The message can quote the failing parameters; keep it short and loggable (no NUL bytes).
    const msg = (e instanceof Error ? e.message : String(e)).replace(/\0/g, '').slice(0, 300);
    await ctx.log(`extract ${item.url}: write failed: ${msg}`).catch(() => {});
    await ctx.db
      .update(items)
      .set({ extractMode: 'none', text: null, textExpiresAt: null })
      .where(eq(items.id, item.id))
      .catch(() => {});
    return 'none';
  }
}

/** Writes one item's extraction result, re-fingerprints it, and settles its submission (if any). */
async function apply(ctx: RunCtx, item: Item, r: ExtractResult): Promise<void> {
  const placeholderTitle = item.title === item.url || item.title === item.normalizedUrl;
  await ctx.db
    .update(items)
    .set({
      text: r.text,
      textExpiresAt: r.text ? new Date(item.fetchedAt.getTime() + TEXT_TTL_MS) : null,
      extractMode: r.mode,
      ...(r.title && placeholderTitle ? { title: r.title } : {}),
      ...(r.author && !item.author ? { author: r.author } : {}),
      ...(r.publishedAt && !item.publishedAt ? { publishedAt: new Date(r.publishedAt) } : {}),
    })
    .where(eq(items.id, item.id));
  // Fingerprint and duplicate check from the text we now hold (the page's, when we fetched it).
  if (r.text) await refingerprintItem(ctx.db, item, r.text);
  if (item.origin !== 'user') return;
  const [sub] = await ctx.db
    .select({ id: submissions.id })
    .from(submissions)
    .where(and(eq(submissions.itemId, item.id), eq(submissions.status, 'ingested')));
  if (!sub || r.mode !== 'none') return;
  await ctx.db
    .update(submissions)
    .set({ status: 'rejected', reason: REJECT_REASONS[r.reason ?? 'failed'] })
    .where(eq(submissions.id, sub.id));
  // A rejected submission has nothing to triage from.
  await ctx.db.update(items).set({ status: 'skipped' }).where(and(eq(items.id, item.id), eq(items.status, 'new')));
}

/**
 * One chunk of extraction for pending items (oldest first): every feed-only item in the first
 * EXTRACT_ITEMS_PER_STEP, but at most EXTRACT_NETWORK_PER_STEP page fetches (EXTRACT_CONCURRENCY
 * in parallel), then up to EMBED_CHECKS_PER_STEP stale embed-policy checks for those items'
 * sources, reusing extraction's article GETs. Results are written one item at a time (dedupe isn't
 * concurrency-safe); a failed write is logged and doesn't stop the chunk. Safe to repeat: a
 * written item is no longer pending.
 */
export async function extractPending(ctx: RunCtx, deps: ExtractDeps = {}, window?: ItemWindow): Promise<{ done: number; remaining: number }> {
  const pending = pendingFor(window);
  const rows = await ctx.db
    .select({ item: items, source: sources })
    .from(items)
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .where(pending)
    .orderBy(asc(items.fetchedAt), asc(items.id))
    .limit(EXTRACT_ITEMS_PER_STEP);
  let network = 0;
  const take = rows.filter(({ item, source }) => {
    const needsPage =
      source.paywall !== 'full' && source.tosAutomation !== 'restricted' && platformOf(source, item.url) === 'company';
    if (!needsPage) return true;
    return ++network <= EXTRACT_NETWORK_PER_STEP;
  });

  const results = await pool(take, EXTRACT_CONCURRENCY, async ({ item, source }) => {
    try {
      return await extractItem(ctx, item, source, deps);
    } catch (e) {
      await ctx.log(`extract ${item.url} failed: ${e instanceof Error ? e.message : String(e)}`);
      return { text: null, mode: 'none', reason: 'failed' } satisfies ExtractResult;
    }
  });

  // Embed policy for the sources in this chunk whose check is missing or older than 30 days,
  // after extraction so the check reuses the article GET extraction already made (each article is
  // requested at most once). Prefer an item that was fetched.
  const stale = new Map<string, { url: string; source: Source; page?: PageFetch }>();
  take.forEach(({ item, source }, i) => {
    const fresh = source.embedCheckedAt && ctx.now.getTime() - source.embedCheckedAt.getTime() < EMBED_RECHECK_MS;
    if (fresh) return;
    const page = results[i]!.page;
    const have = stale.get(source.id);
    if (!have ? stale.size < EMBED_CHECKS_PER_STEP : !have.page && page) stale.set(source.id, { url: item.url, source, page });
  });
  await pool([...stale.values()], EXTRACT_CONCURRENCY, ({ url, source, page }) =>
    checkEmbedPolicy(ctx, url, source, page).catch(async (e) => {
      await ctx.log(`embed check ${source.slug} failed: ${e instanceof Error ? e.message : String(e)}`);
    }),
  );

  const tally: Record<ExtractMode, number> = { rss: 0, page: 0, none: 0 };
  for (let i = 0; i < take.length; i++) tally[await applySafely(ctx, take[i]!.item, results[i]!)]++;
  const [{ n }] = (await ctx.db.select({ n: count() }).from(items).where(pending)) as [{ n: number }];
  const remaining = Number(n);
  await ctx.log(
    `extract ${take.length} items (${tally.page} page, ${tally.rss} rss, ${tally.none} none)${remaining ? `, ${remaining} remaining` : ''}`,
  );
  return { done: take.length, remaining };
}

/**
 * The run's `triaging` step: purge expired text, extract one chunk, and stay `triaging` while
 * items remain to extract, then triage a chunk (staying triaging while items remain) and move on.
 */
export async function triageStep(ctx: RunCtx): Promise<RunStatus> {
  const purged = await purgeExpiredText(ctx.db, ctx.now);
  if (purged) await ctx.log(`purged expired text from ${purged} items`);
  const { remaining } = await extractPending(ctx);
  if (remaining > 0) return 'triaging';
  const { remaining: left } = await triagePending(ctx);
  return left > 0 ? 'triaging' : 'selecting';
}
