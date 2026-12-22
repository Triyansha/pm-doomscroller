// Fetch step (TD §4.1): queued article submissions first, then every active source with a feed.
// Conditional GET (ETag / If-Modified-Since), 10 s timeout, 5 MB cap, 8 feeds in parallel, an
// honest user agent. A failing feed is isolated: it bumps sources.fail_streak (flagged in the run
// log from 5 in a row, never disabled) and the run carries on.
//
// Work cap per step: at most FEEDS_PER_STEP (48) feeds per call. With 8 in parallel and a 10 s
// timeout that is 6 waves, so ~60 s in the worst case (every feed hanging). Progress is a cursor
// (last source id, sources taken in id order) in runs.counts, so the step returns 'fetching' while
// feeds remain; /api/run's loop runs the next chunk straight away, or the next tick resumes it.
// Today's registry has 71 feeds: two chunks.
import Parser from 'rss-parser';
import { and, asc, eq, gt, inArray, isNotNull, sql } from 'drizzle-orm';
import { items, runs, sources, submissions } from '../db/schema.js';
import { safeFetch } from '../http.js';
import type { RunCtx, RunStatus } from '../run.js';
import { normalizeUrl, registrableDomain } from '../../shared/url.js';
import { FEED_UA } from '../ua.js';
import { platformOf } from './platform.js';
import { dedupeItem, fingerprint, TEXT_TTL_MS, type DedupeResult, type ItemCandidate } from './dedupe.js';
import { DIGEST_LOOKBACK_MS, digestTag, expandDigest } from './digest.js';
import { queueDailyPapers } from './research-feed.js';

export { FEED_UA };
export const FEED_TIMEOUT_MS = 10_000;
export const FEED_MAX_BYTES = 5 * 1024 * 1024;
export const FEED_CONCURRENCY = 8;
export const FEEDS_PER_STEP = 48;
/** fail_streak at which a source is flagged in the run log (TD §12). */
export const FLAG_STREAK = 5;
const EXCERPT_CHARS = 300;

export type FetchResult = {
  /** Feeds fetched successfully this call (a 304 counts). */
  fetched: number;
  /** "slug: reason" for each feed that failed this call. */
  failed: string[];
  /** "slug: reason" for each feed not fetched because a platform rule forbids it (not a failure). */
  refused: string[];
  newItems: number;
  duplicates: number;
  nearDuplicates: number;
  /** True when feeds remain for this run beyond this call's cap. */
  more: boolean;
};
export type FetchOpts = { limit?: number; timeoutMs?: number };

/** Run counters kept in runs.counts (merged with other steps' keys). */
type FetchCounts = {
  feedsFetched: number;
  feedsFailed: number;
  newItems: number;
  duplicates: number;
  nearDuplicates: number;
  submissions: number;
  fetchCursor: string | null;
};

export type Source = typeof sources.$inferSelect;
export type FeedOutcome =
  | { source: Source; kind: 'not_modified' }
  | { source: Source; kind: 'ok'; feed: Parser.Output<Record<string, unknown>>; etag: string | null; lastModified: string | null }
  | { source: Source; kind: 'failed'; reason: string }
  | { source: Source; kind: 'refused'; reason: string };

export const REFUSED_REASON = 'refused by platform rule';

/**
 * Feeds the platform rules forbid fetching: a path containing `/feed/private`, or `passport`
 * anywhere in the host or path (case-insensitive). Unparseable URLs are refused too.
 * Task 21 reuses this at submission time.
 */
export function isForbiddenFeed(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return true;
  }
  const host = u.hostname.toLowerCase();
  let path = u.pathname.toLowerCase();
  try {
    path = decodeURIComponent(path);
  } catch {
    // keep the raw path
  }
  return path.includes('/feed/private') || host.includes('passport') || path.includes('passport');
}

const parser = new Parser();

/**
 * Body bytes of `res`, refusing more than `cap` bytes: a declared Content-Length over the cap is
 * rejected up front, and the stream is cancelled as soon as the running total passes it.
 * safeFetch (server/http.ts) reuses this.
 */
export async function readCappedBytes(res: Response, cap: number): Promise<Uint8Array> {
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > cap) {
    await res.body?.cancel().catch(() => {});
    throw new Error(`body larger than ${cap} bytes`);
  }
  if (!res.body) return new Uint8Array(0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > cap) {
      await reader.cancel().catch(() => {});
      throw new Error(`body larger than ${cap} bytes`);
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    buf.set(c, off);
    off += c.byteLength;
  }
  return buf;
}

/** Body text of `res` (readCappedBytes, then decoded by charset). */
export async function readCapped(res: Response, cap: number): Promise<string> {
  return decode(await readCappedBytes(res, cap), res.headers.get('content-type'));
}

/** Charset from Content-Type, else from the XML declaration, else UTF-8. */
export function decode(buf: Uint8Array, contentType: string | null): string {
  const head = new TextDecoder('latin1').decode(buf.subarray(0, 200));
  const label =
    /charset=["']?([\w-]+)/i.exec(contentType ?? '')?.[1] ?? /<\?xml[^>]*encoding=["']([\w-]+)["']/i.exec(head)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(label).decode(buf);
  } catch {
    return new TextDecoder('utf-8').decode(buf);
  }
}

/** Runs `work` with an abort signal that fires after `ms`; rejects at the deadline even if `work` ignores the signal. */
async function withTimeout<T>(ms: number, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error(`timed out after ${ms} ms`)), ms);
  try {
    return await Promise.race([
      work(ac.signal),
      new Promise<never>((_, reject) => ac.signal.addEventListener('abort', () => reject(ac.signal.reason), { once: true })),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** One feed GET (conditional on the source's ETag), parsed. Needs only the fetcher and resolver, so a read-only estimate can use it. */
export async function fetchFeed(ctx: Pick<RunCtx, 'fetcher' | 'lookup'>, source: Source, timeoutMs: number): Promise<FeedOutcome> {
  if (isForbiddenFeed(source.feedUrl!)) return { source, kind: 'refused', reason: REFUSED_REASON };
  try {
    return await withTimeout(timeoutMs, async (signal) => {
      const headers: Record<string, string> = {
        'user-agent': FEED_UA,
        accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5',
      };
      if (source.etag) headers['if-none-match'] = source.etag;
      if (source.lastModified) headers['if-modified-since'] = source.lastModified;
      // safeFetch: a source can come from a pasted URL (Task 21), so every poll is SSRF-checked
      const res = await safeFetch(source.feedUrl!, { headers, signal, fetcher: ctx.fetcher, lookup: ctx.lookup, timeoutMs, maxBytes: FEED_MAX_BYTES });
      if (res.status === 304) {
        await res.body?.cancel().catch(() => {});
        return { source, kind: 'not_modified' as const };
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        return { source, kind: 'failed' as const, reason: `HTTP ${res.status}` };
      }
      const text = await readCapped(res, FEED_MAX_BYTES);
      const feed = await parser.parseString(text);
      return { source, kind: 'ok' as const, feed, etag: res.headers.get('etag'), lastModified: res.headers.get('last-modified') };
    });
  } catch (e) {
    return { source, kind: 'failed', reason: e instanceof Error ? e.message : String(e) };
  }
}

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

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
/** Plain text of an HTML fragment (feed content, or Defuddle/Readability output in Task 14). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

type FeedItem = Parser.Item & Record<string, unknown>;
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined);

/** Candidate rows for a feed's items published inside the window (undated items are kept). */
export function candidates(ctx: Pick<RunCtx, 'now'>, source: Source, feed: Parser.Output<Record<string, unknown>>, since: Date): ItemCandidate[] {
  const out: ItemCandidate[] = [];
  for (const it of feed.items as FeedItem[]) {
    const url = str(it.link) ?? (str(it.guid)?.startsWith('http') ? it.guid : undefined);
    const normalizedUrl = url ? normalizeUrl(url) : null;
    if (!url || !normalizedUrl) continue;
    const date = str(it.isoDate) ?? str(it.pubDate);
    const publishedAt = date && !Number.isNaN(new Date(date).getTime()) ? new Date(date) : null;
    if (publishedAt && publishedAt < since) continue;
    const encoded = str(it['content:encoded']);
    const html = encoded ?? str(it.content) ?? str(it.summary) ?? str(it.contentSnippet) ?? '';
    const text = htmlToText(html);
    // The feed's full text (RSS content:encoded only) is kept for extraction (Task 14), except
    // where the terms allow only a summary: Stratechery (EP §2.2) and fully paywalled sources keep
    // just the short excerpt, and their full text is never written.
    const keepText = encoded && source.paywall !== 'full' && platformOf(source, url) !== 'stratechery';
    const feedText = keepText ? htmlToText(encoded) : null;
    out.push({
      sourceId: source.id,
      kind: 'article',
      companySlugs: source.companySlug ? [source.companySlug] : [],
      url: url.trim(),
      normalizedUrl,
      title: htmlToText(str(it.title) ?? '') || normalizedUrl,
      author: str(it.creator) ?? str(it.author) ?? null,
      publishedAt,
      fetchedAt: ctx.now,
      excerpt: text ? text.slice(0, EXCERPT_CHARS) : null,
      text: feedText || null,
      textExpiresAt: feedText ? new Date(ctx.now.getTime() + TEXT_TTL_MS) : null,
      paywalled: source.paywall === 'full',
      origin: source.origin,
      ...fingerprint(text),
    });
  }
  return out;
}

type Tally = { newItems: number; duplicates: number; nearDuplicates: number };
const bump = (t: Tally, r: DedupeResult) => {
  if (r === 'new') t.newItems++;
  else if (r === 'duplicate') t.duplicates++;
  else t.nearDuplicates++;
};

/** Inserts a feed's candidates one at a time; URLs already stored are skipped without counting. */
async function ingest(ctx: RunCtx, cands: ItemCandidate[], t: Tally): Promise<void> {
  if (!cands.length) return;
  const known = new Set(
    (await ctx.db.select({ u: items.normalizedUrl }).from(items).where(inArray(items.normalizedUrl, cands.map((c) => c.normalizedUrl)))).map(
      (r) => r.u,
    ),
  );
  for (const c of cands) {
    if (known.has(c.normalizedUrl)) continue;
    known.add(c.normalizedUrl);
    bump(t, await dedupeItem(ctx.db, c));
  }
}

const slugPart = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The source a submitted link belongs to: same host first, then same registrable domain, else a new `user` source. */
async function sourceForUrl(ctx: RunCtx, url: string, origin: 'user' | 'discovered' = 'user'): Promise<string> {
  const host = new URL(url).hostname.replace(/^www\./, '');
  const reg = registrableDomain(url);
  const rows = await ctx.db.select({ id: sources.id, domain: sources.domain }).from(sources).where(isNotNull(sources.domain));
  const hit =
    rows.find((r) => r.domain!.replace(/^www\./, '').toLowerCase() === host) ??
    rows.find((r) => registrableDomain(`https://${r.domain}`) === reg);
  if (hit) return hit.id;
  const slug = `${origin === 'user' ? 'user' : 'found'}-${slugPart(reg)}`;
  await ctx.db
    .insert(sources)
    .values({ slug, name: reg, kind: 'publisher', homepageUrl: `https://${reg}`, domain: reg, origin })
    .onConflictDoNothing({ target: sources.slug });
  const [s] = await ctx.db.select({ id: sources.id }).from(sources).where(eq(sources.slug, slug));
  return s!.id;
}

/**
 * Queued article submissions (Task 21 fills the table) become items before any feed is fetched,
 * under the submission's own source_id when it has one, else the source matching the URL's host.
 * The item has no text yet (extraction, Task 14, fetches the page); the submission moves to
 * `ingested` (or `duplicate` when the link is already an item, `invalid` when it isn't a URL).
 */
async function takeSubmissions(ctx: RunCtx, t: Tally): Promise<number> {
  const queued = await ctx.db
    .select()
    .from(submissions)
    .where(and(eq(submissions.status, 'queued'), eq(submissions.kind, 'article')))
    .orderBy(asc(submissions.createdAt));
  for (const s of queued) {
    const url = s.normalizedUrl ?? (s.rawUrl ? normalizeUrl(s.rawUrl) : null);
    if (!url || !normalizeUrl(url)) {
      await ctx.db.update(submissions).set({ status: 'invalid', reason: 'not an http(s) URL', runId: ctx.runId }).where(eq(submissions.id, s.id));
      continue;
    }
    const [existing] = await ctx.db.select({ id: items.id }).from(items).where(eq(items.normalizedUrl, url));
    let result: DedupeResult = 'duplicate';
    if (!existing) {
      result = await dedupeItem(ctx.db, {
        // a submission queued with its source already chosen (tools/add-research-papers.ts) keeps it
        sourceId: s.sourceId ?? (await sourceForUrl(ctx, url)),
        kind: 'article',
        url: s.rawUrl?.trim() || url,
        normalizedUrl: url,
        title: url,
        fetchedAt: ctx.now,
        origin: 'user',
        ...fingerprint(null),
      });
      bump(t, result);
    }
    const [row] = await ctx.db.select({ id: items.id }).from(items).where(eq(items.normalizedUrl, url));
    await ctx.db
      .update(submissions)
      .set(
        existing
          ? { status: 'duplicate', reason: 'Already in your registry', itemId: row!.id, runId: ctx.runId }
          : { status: 'ingested', itemId: row!.id, runId: ctx.runId },
      )
      .where(eq(submissions.id, s.id));
  }
  return queued.length;
}

async function recordOutcome(ctx: RunCtx, o: FeedOutcome): Promise<void> {
  if (o.kind === 'refused') {
    // Not a feed failure: fail_streak, ETag and last_ok_at are left as they are.
    await ctx.log(`fetch refused ${o.source.slug} (${o.source.feedUrl}): ${o.reason}`);
    return;
  }
  if (o.kind === 'failed') {
    const [s] = await ctx.db
      .update(sources)
      .set({ failStreak: sql`${sources.failStreak} + 1` })
      .where(eq(sources.id, o.source.id))
      .returning({ failStreak: sources.failStreak });
    const streak = s?.failStreak ?? 0;
    if (streak >= FLAG_STREAK) await ctx.log(`fetch: flagged ${o.source.slug}: ${streak} failed runs in a row (${o.reason})`);
    return;
  }
  await ctx.db
    .update(sources)
    .set({
      failStreak: 0,
      lastOkAt: ctx.now,
      ...(o.kind === 'ok' ? { etag: o.etag, lastModified: o.lastModified } : {}),
    })
    .where(eq(sources.id, o.source.id));
}

const ZERO: FetchCounts = { feedsFetched: 0, feedsFailed: 0, newItems: 0, duplicates: 0, nearDuplicates: 0, submissions: 0, fetchCursor: null };

/**
 * One chunk of the fetch step for this run: queued submissions, then up to `limit` feeds after the
 * run's cursor. Items go through dedupeItem one at a time (fetching is parallel, inserting is not).
 * Re-running is safe: items are keyed by normalized URL, and a finished chunk's cursor is stored
 * in runs.counts, so a repeated call in the same run picks up where the last one stopped.
 */
export async function fetchFeeds(ctx: RunCtx, since: Date, opts: FetchOpts = {}): Promise<FetchResult> {
  const limit = opts.limit ?? FEEDS_PER_STEP;
  const [run] = await ctx.db.select({ counts: runs.counts }).from(runs).where(eq(runs.id, ctx.runId));
  if (!run) throw new Error(`run ${ctx.runId} not found`);
  const counts: FetchCounts = { ...ZERO, ...((run.counts as Partial<FetchCounts> | null) ?? {}) };

  const t: Tally = { newItems: 0, duplicates: 0, nearDuplicates: 0 };
  // the run's first fetch step queues the day's research papers, so this step already takes them in
  if (counts.fetchCursor === null && counts.feedsFetched === 0 && counts.feedsFailed === 0) await queueDailyPapers(ctx);
  const subs = await takeSubmissions(ctx, t);

  const batch = await ctx.db
    .select()
    .from(sources)
    .where(
      and(
        eq(sources.active, true),
        isNotNull(sources.feedUrl),
        counts.fetchCursor ? gt(sources.id, counts.fetchCursor) : undefined,
      ),
    )
    .orderBy(asc(sources.id))
    .limit(limit + 1);
  const more = batch.length > limit;
  const chunk = batch.slice(0, limit);

  const outcomes = await pool(chunk, FEED_CONCURRENCY, (s) => fetchFeed(ctx, s, opts.timeoutMs ?? FEED_TIMEOUT_MS));
  const failed: string[] = [];
  const refused: string[] = [];
  let fetched = 0;
  for (const o of outcomes) {
    if (o.kind === 'ok') {
      // a digest newsletter (TLDR): the articles it links to are the candidates, not its issues (digest.ts).
      // Its issues are dated by day (00:00 UTC, i.e. before the run that follows), so the window opens
      // DIGEST_LOOKBACK_MS earlier; links already stored are dropped as duplicates.
      const tag = digestTag(o.source.feedUrl);
      const cands = candidates(ctx, o.source, o.feed, tag ? new Date(since.getTime() - DIGEST_LOOKBACK_MS) : since);
      await ingest(ctx, tag ? await expandDigest({ ...ctx, sourceFor: (u) => sourceForUrl(ctx, u, 'discovered'), log: ctx.log }, tag, cands) : cands, t);
    }
    // Items first, then the source's ETag: a crash in between refetches the feed rather than missing it.
    await recordOutcome(ctx, o);
    if (o.kind === 'failed') failed.push(`${o.source.slug}: ${o.reason}`);
    else if (o.kind === 'refused') refused.push(`${o.source.slug}: ${o.reason}`);
    else fetched++;
  }

  const next: FetchCounts = {
    feedsFetched: counts.feedsFetched + fetched,
    feedsFailed: counts.feedsFailed + failed.length,
    newItems: counts.newItems + t.newItems,
    duplicates: counts.duplicates + t.duplicates,
    nearDuplicates: counts.nearDuplicates + t.nearDuplicates,
    submissions: counts.submissions + subs,
    fetchCursor: chunk.at(-1)?.id ?? counts.fetchCursor,
  };
  await ctx.db
    .update(runs)
    // The canonical keys (TD §12) mirror the running totals above.
    .set({ counts: sql`coalesce(${runs.counts}, '{}'::jsonb) || ${JSON.stringify({ ...next, fetched: next.feedsFetched, failed: next.feedsFailed, new: next.newItems, duplicate: next.duplicates, near_duplicate: next.nearDuplicates })}::jsonb` })
    .where(eq(runs.id, ctx.runId));
  const parts = [
    `fetch ${fetched} feeds`,
    `${failed.length} failed`,
    ...(refused.length ? [`${refused.length} refused`] : []),
    `${t.newItems} new`,
    `${t.duplicates} dup`,
    `${t.nearDuplicates} near-dup`,
    ...(subs ? [`${subs} submissions`] : []),
    ...(more ? ['more to fetch'] : []),
  ];
  await ctx.log(parts.join(', '));
  for (const f of failed) await ctx.log(`fetch failed ${f}`);
  return { fetched, failed, refused, ...t, more };
}

/** The run's `fetching` step: one chunk per call; stays `fetching` while feeds remain. */
export async function fetchStep(ctx: RunCtx, since: Date): Promise<RunStatus> {
  const r = await fetchFeeds(ctx, since);
  return r.more ? 'fetching' : 'triaging';
}
