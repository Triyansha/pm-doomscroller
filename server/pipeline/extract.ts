// Extract (TD §4.3, research/embedding-permissions.md §2, §4): article text under each
// platform's terms. Runs at the start of the `triaging` step, so triage sees extracted text.
//
// | Platform (platformOf)            | What we read                                         | mode       |
// |----------------------------------|------------------------------------------------------|------------|
// | Substack, Medium, Medium-hosted  | the feed's content:encoded only; never the post page | rss / none |
// | Stratechery                      | nothing beyond the feed summary (items.excerpt)      | none       |
// | Company blogs and the rest       | one page fetch if robots.txt allows; Defuddle on     | page       |
// |                                  | jsdom, Readability fallback; 403/406 → none          | (rss/none) |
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
import { FEED_UA, decode, htmlToText } from './fetch.js';
import { MIN_FINGERPRINT_WORDS, TEXT_TTL_MS, refingerprintItem } from './dedupe.js';
import { platformOf, robotsAllows } from './platform.js';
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
};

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
const fromFeed = (item: Item, reason: NoTextReason): ExtractResult =>
  item.text ? { text: item.text, mode: 'rss' } : { text: null, mode: 'none', reason };

/** One page fetch (robots.txt permitting), then Defuddle/Readability. */
async function fromPage(ctx: RunCtx, item: Item, deps: ExtractDeps): Promise<ExtractResult> {
  if (!(await robotsAllows(ctx, item.url))) return fromFeed(item, 'robots');
  let res: Response;
  try {
    res = await safeFetch(item.url, {
      fetcher: ctx.fetcher,
      lookup: ctx.lookup,
      headers: { 'user-agent': FEED_UA, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' },
    });
  } catch (e) {
    await ctx.log(`extract ${item.url}: ${e instanceof Error ? e.message : String(e)}`);
    return fromFeed(item, 'failed');
  }
  // Bot walls (Medium-hosted 403, Uber's 406) and auth walls: no retries with other agents.
  if (res.status === 402) return fromFeed(item, 'paywalled');
  if (res.status === 401 || res.status === 403 || res.status === 406 || res.status === 429) return fromFeed(item, 'blocked');
  if (!res.ok) return fromFeed(item, 'failed');
  const type = res.headers.get('content-type') ?? '';
  if (type && !/html/i.test(type)) return fromFeed(item, 'failed');
  const html = decode(new Uint8Array(await res.arrayBuffer()), type);
  const parsed = await parseArticle(html, res.url || item.url, deps);
  const text = parsed ? htmlToText(parsed.html).slice(0, MAX_TEXT_CHARS) : '';
  if (!parsed || !text) return fromFeed(item, 'failed');
  return {
    text,
    mode: 'page',
    title: clean(parsed.title),
    author: clean(parsed.author),
    publishedAt: iso(clean(parsed.published)),
  };
}

/**
 * Text for one item under its platform's terms (table at the top of this file). Never throws for
 * network trouble: a failed page fetch falls back to the feed's own text, else mode `none`.
 * Company blogs fall back to the feed's content:encoded (published for exactly this use) when
 * robots.txt disallows the page or the page can't be read.
 */
export async function extractItem(ctx: RunCtx, item: Item, source: Source, deps: ExtractDeps = {}): Promise<ExtractResult> {
  if (source.paywall === 'full') return { text: null, mode: 'none', reason: 'paywalled' };
  switch (platformOf(source, item.url)) {
    case 'substack':
    case 'medium':
      return fromFeed(item, 'platform');
    case 'stratechery':
      return { text: null, mode: 'none', reason: 'platform' };
    case 'company':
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
const pending = and(isNull(items.extractMode), eq(items.status, 'new'));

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
 * in parallel), plus up to EMBED_CHECKS_PER_STEP stale embed-policy checks for those items'
 * sources. Results are written one item at a time (dedupe isn't concurrency-safe). Safe to repeat:
 * a written item is no longer pending.
 */
export async function extractPending(ctx: RunCtx, deps: ExtractDeps = {}): Promise<{ done: number; remaining: number }> {
  const rows = await ctx.db
    .select({ item: items, source: sources })
    .from(items)
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .where(pending)
    .orderBy(asc(items.fetchedAt), asc(items.id))
    .limit(EXTRACT_ITEMS_PER_STEP);
  let network = 0;
  const take = rows.filter(({ item, source }) => {
    const needsPage = source.paywall !== 'full' && platformOf(source, item.url) === 'company';
    if (!needsPage) return true;
    return ++network <= EXTRACT_NETWORK_PER_STEP;
  });

  // Embed policy for the sources in this chunk whose check is missing or older than 30 days.
  const stale = new Map<string, { url: string; source: Source }>();
  for (const { item, source } of take) {
    if (stale.size >= EMBED_CHECKS_PER_STEP) break;
    const fresh = source.embedCheckedAt && ctx.now.getTime() - source.embedCheckedAt.getTime() < EMBED_RECHECK_MS;
    if (!fresh && !stale.has(source.id)) stale.set(source.id, { url: item.url, source });
  }
  const embedChecks = pool([...stale.values()], EXTRACT_CONCURRENCY, ({ url, source }) =>
    checkEmbedPolicy(ctx, url, source).catch(async (e) => {
      await ctx.log(`embed check ${source.slug} failed: ${e instanceof Error ? e.message : String(e)}`);
    }),
  );

  const results = await pool(take, EXTRACT_CONCURRENCY, async ({ item, source }) => {
    try {
      return await extractItem(ctx, item, source, deps);
    } catch (e) {
      await ctx.log(`extract ${item.url} failed: ${e instanceof Error ? e.message : String(e)}`);
      return { text: null, mode: 'none', reason: 'failed' } satisfies ExtractResult;
    }
  });
  await embedChecks;

  const tally: Record<ExtractMode, number> = { rss: 0, page: 0, none: 0 };
  for (let i = 0; i < take.length; i++) {
    await apply(ctx, take[i]!.item, results[i]!);
    tally[results[i]!.mode]++;
  }
  const [{ n }] = (await ctx.db.select({ n: count() }).from(items).where(pending)) as [{ n: number }];
  const remaining = Number(n);
  await ctx.log(
    `extract ${take.length} items (${tally.page} page, ${tally.rss} rss, ${tally.none} none)${remaining ? `, ${remaining} remaining` : ''}`,
  );
  return { done: take.length, remaining };
}

/**
 * The run's `triaging` step: purge expired text, extract one chunk, and stay `triaging` while
 * items remain to extract. Then triage (Task 15) and move on.
 */
export async function triageStep(ctx: RunCtx): Promise<RunStatus> {
  const purged = await purgeExpiredText(ctx.db, ctx.now);
  if (purged) await ctx.log(`purged expired text from ${purged} items`);
  const { remaining } = await extractPending(ctx);
  if (remaining > 0) return 'triaging';
  // Task 15: triage here.
  return 'selecting';
}
