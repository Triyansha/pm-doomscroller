// Paste-a-URL (PRD §3.11 U1, Task 21). submitUrl normalises, dedupes, classifies and logs one link.
//
//  1. Not an http(s) URL, or an address safeFetch refuses (private, loopback, link-local; also a
//     redirect into one) -> `invalid`.
//  2. Already an item, a source (feed or homepage) or a queued submission -> `duplicate`,
//     "Already in your registry".
//  3. A paywalled host (Stratechery, or a source with paywall = full) -> `rejected`,
//     "paywalled, link only". No request is made.
//  4. One safeFetch of the URL (SSRF-checked, 5 redirects, 10 s, 5 MB):
//       - the response is itself an RSS/Atom feed, or the URL is a site root whose page links
//         <link rel=alternate type=application/rss+xml|atom+xml> -> a *publication*: refused when
//         isForbiddenFeed ("refused by platform rule"), a duplicate when the feed is known,
//         otherwise an active `sources` row (polled every run) and the submission is `ingested`;
//       - anything else is an *article*: robots.txt must allow it ("robots.txt disallows"),
//         then it is `queued`; the fetch step (Task 13) takes queued articles before any feed,
//         and select (Task 16) always keeps one whose item scores >= 10.
//     A deeper URL is never taken for a publication just because its site has a feed: every
//     article page carries the site's feed link. If the page cannot be fetched (not an unsafe
//     address), the link is still queued and the run tries again.
import Parser from 'rss-parser';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type { Db } from './db/client.js';
import { items, sources, stories, submissions } from './db/schema.js';
import { isForbiddenFeed } from './pipeline/fetch.js';
import { platformOf } from './pipeline/platform.js';
import { robotsAllows } from './pipeline/robots.js';
import { safeFetch, UnsafeUrlError, type LookupFn } from './http.js';
import { FEED_UA } from './ua.js';
import { normalizeUrl, registrableDomain } from '../shared/url.js';

export type SubmitStatus = 'queued' | 'duplicate' | 'invalid' | 'rejected' | 'ingested';
export interface SubmitResult {
  status: SubmitStatus;
  reason: string;
  id: string;
}
export interface SubmitCtx {
  fetcher: typeof fetch;
  lookup?: LookupFn;
  now: Date;
}

/** Longest URL accepted, by the API schema and by submitUrl. */
export const MAX_URL_LENGTH = 2048;
const ALREADY = 'Already in your registry';

const slugPart = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const attr = (tag: string, name: string): string | null =>
  new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)?.slice(1).find((x) => x !== undefined) ?? null;
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&#38;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** The first RSS or Atom <link rel=alternate> in an HTML page, resolved against the page URL. */
export function discoverFeed(htmlText: string, base: string): string | null {
  for (const tag of htmlText.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/\balternate\b/i.test(attr(tag, 'rel') ?? '')) continue;
    if (!/^application\/(rss|atom)\+xml\b/i.test(attr(tag, 'type') ?? '')) continue;
    const href = attr(tag, 'href');
    if (!href) continue;
    try {
      const u = new URL(decode(href), base);
      if (/^https?:$/.test(u.protocol)) return u.toString();
    } catch {
      // try the next link
    }
  }
  return null;
}

const looksLikeFeed = (contentType: string, body: string): boolean =>
  /(rss|atom)\+xml/i.test(contentType) || /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<(rss|feed|rdf:RDF)\b/i.test(body.slice(0, 2000));

const titleOf = (htmlOrXml: string): string | null => {
  const m = /<title[^>]*>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/title>/i.exec(htmlOrXml);
  const t = m ? decode(m[1]!.replace(/\s+/g, ' ').trim()) : '';
  return t ? t.slice(0, 120) : null;
};

const feedParser = new Parser();

/** Postgres unique_violation (23505), however drizzle wrapped it. */
function isUniqueViolation(e: unknown): boolean {
  for (let x: unknown = e, i = 0; x && typeof x === 'object' && i < 4; x = (x as { cause?: unknown }).cause, i++)
    if ((x as { code?: unknown }).code === '23505') return true;
  return false;
}

/**
 * Fetches a feed URL through safeFetch and parses it. 'unsafe' for an address safeFetch refuses,
 * 'not_feed' when it is unreachable, not OK, or not RSS/Atom.
 */
async function checkFeed(ctx: SubmitCtx, url: string, known?: string): Promise<{ kind: 'unsafe' | 'not_feed' } | { kind: 'ok'; title: string | null }> {
  try {
    let text = known;
    if (text === undefined) {
      const res = await safeFetch(url, { fetcher: ctx.fetcher, lookup: ctx.lookup, headers: { 'user-agent': FEED_UA, accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.5' } });
      if (!res.ok) return { kind: 'not_feed' };
      text = await res.text();
    }
    const feed = await feedParser.parseString(text);
    return { kind: 'ok', title: feed.title?.trim().slice(0, 120) || null };
  } catch (e) {
    return { kind: e instanceof UnsafeUrlError ? 'unsafe' : 'not_feed' };
  }
}

async function record(db: Db, row: typeof submissions.$inferInsert): Promise<string> {
  const [r] = await db.insert(submissions).values(row).returning({ id: submissions.id });
  return r!.id;
}

/** Is this normalised URL already an item, a source's feed or homepage, or a queued submission? */
async function isKnown(db: Db, norm: string): Promise<boolean> {
  const [item] = await db.select({ id: items.id }).from(items).where(eq(items.normalizedUrl, norm)).limit(1);
  if (item) return true;
  const [queued] = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(sql`${submissions.normalizedUrl} = ${norm} and ${submissions.status} in ('queued', 'ingested')`)
    .limit(1);
  if (queued) return true;
  const rows = await db.select({ feedUrl: sources.feedUrl, homepageUrl: sources.homepageUrl }).from(sources);
  return rows.some((r) => [r.feedUrl, r.homepageUrl].some((u) => u && normalizeUrl(u) === norm));
}

/** Stratechery, or a source with paywall = full on the URL's registrable domain. Also used by the ask job (server/ask/job.ts). */
export async function isPaywalled(db: Db, url: string): Promise<boolean> {
  if (platformOf({ feedUrl: null, domain: null, homepageUrl: null }, url) === 'stratechery') return true;
  const reg = registrableDomain(url);
  const rows = await db.select({ domain: sources.domain, homepageUrl: sources.homepageUrl }).from(sources).where(eq(sources.paywall, 'full'));
  return rows.some((r) => [r.domain && `https://${r.domain}`, r.homepageUrl].some((u) => u && registrableDomain(u) === reg));
}

async function newSource(db: Db, o: { feedUrl: string; homepage: string; name: string }): Promise<string> {
  const host = new URL(o.homepage).hostname.replace(/^www\./, '');
  const base = `user-${slugPart(registrableDomain(o.homepage) || host)}`;
  for (let n = 0; ; n++) {
    const slug = n ? `${base}-${n + 1}` : base;
    const [row] = await db
      .insert(sources)
      .values({ slug, name: o.name, kind: 'publication', homepageUrl: o.homepage, feedUrl: o.feedUrl, domain: host, origin: 'user', active: true })
      .onConflictDoNothing({ target: sources.slug })
      .returning({ id: sources.id });
    if (row) return row.id;
  }
}

export async function submitUrl(db: Db, ctx: SubmitCtx, raw: string): Promise<SubmitResult> {
  const rawUrl = raw.slice(0, MAX_URL_LENGTH);
  const done = async (status: SubmitStatus, reason: string, extra: Partial<typeof submissions.$inferInsert> = {}): Promise<SubmitResult> => ({
    status,
    reason,
    id: await record(db, { rawUrl, kind: 'article', status, reason, ...extra }),
  });

  const norm = raw.length > MAX_URL_LENGTH ? null : normalizeUrl(raw);
  if (!norm) return done('invalid', 'That does not look like an http(s) link.');
  const set = { normalizedUrl: norm };

  if (await isKnown(db, norm)) return done('duplicate', ALREADY, set);
  if (await isPaywalled(db, norm)) return done('rejected', 'paywalled, link only', set);

  let res: Response | null = null;
  let body = '';
  try {
    res = await safeFetch(norm, {
      fetcher: ctx.fetcher,
      lookup: ctx.lookup,
      headers: { 'user-agent': FEED_UA, accept: 'text/html, application/rss+xml, application/atom+xml;q=0.9, */*;q=0.5' },
    });
    if (res.ok) body = await res.text();
  } catch (e) {
    if (e instanceof UnsafeUrlError) return done('invalid', 'That address is not allowed (private or unsafe).', set);
    res = null; // unreachable right now: queue it and let the run try
  }

  // publication: the URL is itself a feed, or a site root that links one
  let feedUrl: string | null = null;
  let name: string | null = null;
  if (res?.ok && body) {
    const final = res.url || norm;
    if (looksLikeFeed(res.headers.get('content-type') ?? '', body)) {
      feedUrl = final;
      name = titleOf(body);
    } else if (new URL(norm).pathname === '/' && new URL(norm).search === '') {
      feedUrl = discoverFeed(body, final);
      name = titleOf(body);
    }
  }
  if (feedUrl) {
    const pub = { ...set, kind: 'publication' };
    if (isForbiddenFeed(feedUrl) || isForbiddenFeed(norm)) return done('rejected', 'refused by platform rule', pub);
    const feedNorm = normalizeUrl(feedUrl) ?? feedUrl;
    if (feedNorm !== norm && (await isKnown(db, feedNorm))) return done('duplicate', ALREADY, pub);
    // the feed (it may be a different host from the page) is checked and parsed before a source exists
    const check = await checkFeed(ctx, feedUrl, feedUrl === (res?.url || norm) ? body : undefined);
    if (check.kind === 'unsafe') return done('invalid', 'That address is not allowed (private or unsafe).', pub);
    if (check.kind === 'ok') {
      try {
        const sourceId = await newSource(db, { feedUrl, homepage: new URL(norm).origin, name: check.title ?? name ?? registrableDomain(norm) });
        return await done('ingested', 'Added as a publication. It is read on every run.', { ...pub, sourceId });
      } catch (e) {
        if (isUniqueViolation(e)) return done('duplicate', ALREADY, pub);
        throw e;
      }
    }
    // not a readable feed after all: treat the link as an article
  }

  if (!(await robotsAllows({ runId: `submit:${norm}:${ctx.now.getTime()}`, fetcher: ctx.fetcher, lookup: ctx.lookup, log: async () => {} }, norm)))
    return done('rejected', 'robots.txt disallows', set);
  try {
    return await done('queued', 'Queued for the next run.', set);
  } catch (e) {
    // a concurrent paste of the same URL won the partial unique index
    if (isUniqueViolation(e)) return done('duplicate', ALREADY, set);
    throw e;
  }
}

export type LinkStory = { id: string; title: string };

/**
 * The published stories each submission led to, for the log's "stories" button.
 * An article: the story of its item, or of the item it duplicated. A publication: every story from its source.
 * A duplicate paste (no item or source of its own): the stored item or source feed with the same URL.
 */
export async function storiesForSubmissions(
  db: Db,
  subs: { id: string; itemId: string | null; sourceId: string | null; normalizedUrl: string | null }[],
): Promise<Map<string, LinkStory[]>> {
  const out = new Map<string, LinkStory[]>(subs.map((s) => [s.id, []]));
  const urls = subs.filter((s) => !s.itemId && !s.sourceId && s.normalizedUrl).map((s) => s.normalizedUrl!);
  const byUrlItem = new Map<string, string>();
  const byUrlSource = new Map<string, string>();
  if (urls.length) {
    for (const r of await db.select({ id: items.id, u: items.normalizedUrl }).from(items).where(inArray(items.normalizedUrl, urls))) byUrlItem.set(r.u, r.id);
    for (const r of await db.select({ id: sources.id, f: sources.feedUrl, h: sources.homepageUrl }).from(sources)
      .where(or(inArray(sources.feedUrl, urls), inArray(sources.homepageUrl, urls)))) {
      if (r.f) byUrlSource.set(r.f, r.id);
      if (r.h) byUrlSource.set(r.h, r.id);
    }
  }
  const itemOf = (s: (typeof subs)[number]) => s.itemId ?? (s.normalizedUrl ? byUrlItem.get(s.normalizedUrl) : undefined);
  const sourceOf = (s: (typeof subs)[number]) => (itemOf(s) ? undefined : s.sourceId ?? (s.normalizedUrl ? byUrlSource.get(s.normalizedUrl) : undefined));
  const itemIds = [...new Set(subs.map(itemOf).filter((x): x is string => !!x))];
  const sourceIds = [...new Set(subs.map(sourceOf).filter((x): x is string => !!x))];
  // an article that duplicated a stored one: its story is the original's
  const dupOf = new Map<string, string>();
  if (itemIds.length) {
    for (const r of await db.select({ id: items.id, d: items.dupOf }).from(items).where(inArray(items.id, itemIds))) if (r.d) dupOf.set(r.id, r.d);
  }
  const wantItems = [...new Set([...itemIds, ...dupOf.values()])];
  if (!wantItems.length && !sourceIds.length) return out;
  const conds = [];
  if (wantItems.length) conds.push(inArray(stories.itemId, wantItems));
  if (sourceIds.length) conds.push(inArray(items.sourceId, sourceIds));
  const rows = await db.select({ id: stories.id, json: stories.json, itemId: stories.itemId, sourceId: items.sourceId, at: stories.publishedAt })
    .from(stories).innerJoin(items, eq(stories.itemId, items.id))
    .where(and(eq(stories.status, 'published'), or(...conds)))
    .orderBy(desc(stories.publishedAt));
  for (const s of subs) {
    const it = itemOf(s);
    const want = it ? new Set([it, dupOf.get(it)].filter(Boolean)) : null;
    const src = sourceOf(s);
    out.set(s.id, rows
      .filter((r) => (want ? want.has(r.itemId!) : src ? r.sourceId === src : false))
      .map((r) => ({ id: r.json.id ?? r.id, title: r.json.slides?.[0]?.h ?? r.json.source?.title ?? 'Untitled' })));
  }
  return out;
}

export async function listSubmissions(db: Db, limit = 100) {
  const rows = await db.select().from(submissions).orderBy(desc(submissions.createdAt), desc(submissions.id)).limit(limit);
  const found = await storiesForSubmissions(db, rows);
  return rows.map((r) => ({
    id: r.id,
    url: r.normalizedUrl ?? r.rawUrl,
    rawUrl: r.rawUrl,
    kind: r.kind,
    status: r.status,
    reason: r.reason,
    commitSha: r.commitSha,
    createdAt: r.createdAt.toISOString(),
    stories: found.get(r.id) ?? [],
  }));
}
