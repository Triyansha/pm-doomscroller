import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { items, runs, sources, submissions } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import { fromDbSimhash } from '../../server/db/simhash-codec';
import { advanceRun, defaultSteps, makeRunCtx, startRun } from '../../server/run';
import { FEED_UA, fetchFeeds, isForbiddenFeed, readCapped } from '../../server/pipeline/fetch';
import { MIN_FINGERPRINT_WORDS, dedupeItem, fingerprint, type ItemCandidate } from '../../server/pipeline/dedupe';
import { hamming, simhash64 } from '../../shared/simhash';
import { makeTestDb } from '../helpers/db';
import { fakeLlm } from '../helpers/fake-llm';

const SLOT = new Date('2027-07-01T15:10:00Z'); // LA 08:10; the default window starts 2027-06-24
const SINCE = new Date('2027-06-24T15:10:00Z');
const ONBOARDING_TEXT =
  'We cut onboarding from nine steps to three after watching forty new users stall at the workspace invite screen. Activation rose eleven points in a month. The biggest win was letting people skip the invite step entirely and come back to it later from a checklist, which removed the moment where a new user had to guess who else on their team should join before they had seen the product do anything useful at all.';
/** A text over MIN_FINGERPRINT_WORDS, distinct per seed. */
const long = (seed: string) => Array.from({ length: 60 }, (_, i) => `${seed}${i % 9} word${i}`).join(' ');
const fixture = (f: string) => fs.readFileSync(fileURLToPath(new URL(`../fixtures/feeds/${f}`, import.meta.url)), 'utf8');

/** Fake DNS: every name resolves to a public address (feeds are fetched through safeFetch). */
const publicDns = async () => [{ address: '93.184.216.34', family: 4 }];
let db: Db;
beforeEach(async () => {
  db = await makeTestDb();
});
afterEach(() => vi.unstubAllEnvs());

type Handler = (req: Request) => Response | Promise<Response>;
/** Fake fetcher: routes by exact URL and records every request. Unknown URLs reject like a DNS failure. */
function fakeFetcher(routes: Record<string, Handler>) {
  const requests: Request[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    requests.push(req);
    const h = routes[req.url];
    if (!h) throw new TypeError(`fetch failed: ${req.url}`);
    return h(req);
  }) as typeof fetch;
  return { fetcher, requests };
}
const xml = (body: string, headers: Record<string, string> = {}) => () =>
  new Response(body, { status: 200, headers: { 'content-type': 'application/rss+xml', ...headers } });

async function addSource(slug: string, feedUrl: string | null, extra: Partial<typeof sources.$inferInsert> = {}) {
  const [s] = await db
    .insert(sources)
    .values({ slug, name: slug, kind: 'publication', feedUrl, domain: feedUrl ? new URL(feedUrl).hostname : null, ...extra })
    .returning();
  return s!;
}
async function newRun(fetcher: typeof fetch) {
  const { runId } = (await startRun(db, 'cron', SLOT))!;
  return makeRunCtx({ db, llm: fakeLlm({}), fetcher, runId, now: SLOT, lookup: publicDns });
}
const allItems = () => db.select().from(items);
const sourceRow = async (id: string) => (await db.select().from(sources).where(eq(sources.id, id)))[0]!;

describe('fetchFeeds', () => {
  it('a digest newsletter (TLDR) stores the articles it links to, never its issues', async () => {
    await addSource('tldr-ai', 'https://tldr.tech/api/rss/ai');
    const feed = `<?xml version="1.0"?><rss version="2.0"><channel><title>TLDR AI</title>
      <item><title>Nano Banana 3, Muse Ember 1.1</title><link>https://tldr.tech/ai/2027-06-30</link><pubDate>Wed, 30 Jun 2027 00:00:00 GMT</pubDate></item>
    </channel></rss>`;
    const issue = fs.readFileSync(fileURLToPath(new URL('../fixtures/digest/tldr-ai-issue.html', import.meta.url)), 'utf8');
    const { fetcher } = fakeFetcher({
      'https://tldr.tech/api/rss/ai': xml(feed),
      'https://tldr.tech/ai/2027-06-30': () => new Response(issue, { status: 200, headers: { 'content-type': 'text/html' } }),
    });
    const r = await fetchFeeds(await newRun(fetcher), SINCE);
    expect(r.newItems).toBe(3);
    const got = await allItems();
    expect(got.map((i) => i.normalizedUrl)).not.toContain('https://tldr.tech/ai/2027-06-30');
    const nano = got.find((i) => i.title === 'Nano Banana 3')!;
    expect(nano).toMatchObject({ origin: 'discovered', status: 'new' });
    expect(nano.url).toBe('https://blog.example.com/models/nano-banana-3/');
    expect(await sourceRow(nano.sourceId!)).toMatchObject({ origin: 'discovered', domain: 'example.com', slug: 'found-example-com' });
  });

  it('a digest issue dated midnight UTC before the last run is still opened (TLDR dates issues by day)', async () => {
    await addSource('tldr-ai', 'https://tldr.tech/api/rss/ai');
    // the run window starts 2027-06-30 01:00 UTC (6 p.m. LA); the issue is stamped that day's 00:00 UTC
    const feed = `<?xml version="1.0"?><rss version="2.0"><channel><title>TLDR AI</title>
      <item><title>Nano Banana 3, Muse Ember 1.1</title><link>https://tldr.tech/ai/2027-06-30</link><pubDate>Wed, 30 Jun 2027 00:00:00 GMT</pubDate></item>
      <item><title>Old issue</title><link>https://tldr.tech/ai/2027-06-01</link><pubDate>Tue, 01 Jun 2027 00:00:00 GMT</pubDate></item>
    </channel></rss>`;
    const issue = fs.readFileSync(fileURLToPath(new URL('../fixtures/digest/tldr-ai-issue.html', import.meta.url)), 'utf8');
    const { fetcher, requests } = fakeFetcher({
      'https://tldr.tech/api/rss/ai': xml(feed),
      'https://tldr.tech/ai/2027-06-30': () => new Response(issue, { status: 200, headers: { 'content-type': 'text/html' } }),
    });
    const r = await fetchFeeds(await newRun(fetcher), new Date('2027-06-30T01:00:00Z'));
    expect(r.newItems).toBe(3);
    expect(requests.map(String).join(' ')).not.toMatch(/2027-06-01/);
  });

  it('never polls a feed whose address is private (sources can come from pasted URLs)', async () => {
    await addSource('inside', 'https://inside.example.com/feed.xml');
    const { fetcher, requests } = fakeFetcher({ 'https://inside.example.com/feed.xml': xml(fixture('valid.xml')) });
    const ctx = await newRun(fetcher);
    ctx.lookup = async () => [{ address: '10.0.0.5', family: 4 }];
    const r = await fetchFeeds(ctx, SINCE);
    expect(r.failed.join(' ')).toMatch(/inside.*blocked address/);
    expect(requests).toHaveLength(0);
  });

  it('fetchFeeds isolates a failing feed', async () => {
    const bad = await addSource('broken', 'https://broken.example.com/feed.xml');
    const denied = await addSource('denied', 'https://denied.example.com/rss');
    const ok = await addSource('valid', 'https://valid.example.com/feed', { failStreak: 2 });
    const { fetcher } = fakeFetcher({
      'https://broken.example.com/feed.xml': xml(fixture('malformed.xml')),
      'https://denied.example.com/rss': () => new Response('Forbidden', { status: 403 }),
      'https://valid.example.com/feed': xml(fixture('valid.xml'), { etag: '"v1"', 'last-modified': 'Wed, 30 Jun 2027 16:00:00 GMT' }),
    });
    const ctx = await newRun(fetcher);

    const r = await fetchFeeds(ctx, SINCE);
    expect(r.newItems).toBe(2); // the third post is older than the window
    expect(r.failed).toHaveLength(2);
    expect(r.failed.join(' ')).toMatch(/broken/);
    expect(r.failed.join(' ')).toMatch(/denied.*403/);
    expect(r.fetched).toBe(1);

    const got = await allItems();
    expect(got.map((i) => i.normalizedUrl).sort()).toEqual([
      'https://valid.example.com/posts/onboarding',
      'https://valid.example.com/posts/pricing',
    ]);
    const onboarding = got.find((i) => i.normalizedUrl.endsWith('onboarding'))!;
    expect(onboarding).toMatchObject({
      sourceId: ok.id, kind: 'article', status: 'new', title: 'How we rebuilt onboarding', author: 'Ada Lovelace', origin: 'library',
    });
    expect(onboarding.publishedAt?.toISOString()).toBe('2027-06-30T16:00:00.000Z');
    expect(onboarding.contentHash).toMatch(/^[0-9a-f]{64}$/);
    expect(onboarding.excerpt).toMatch(/^We cut onboarding from nine steps/);
    expect(fromDbSimhash(onboarding.simhash!)).toBe(
      simhash64(ONBOARDING_TEXT),
    );

    expect(await sourceRow(ok.id)).toMatchObject({ failStreak: 0, etag: '"v1"', lastModified: 'Wed, 30 Jun 2027 16:00:00 GMT' });
    expect((await sourceRow(ok.id)).lastOkAt?.toISOString()).toBe(SLOT.toISOString());
    expect((await sourceRow(bad.id)).failStreak).toBe(1);
    expect((await sourceRow(denied.id)).failStreak).toBe(1);

    // The step wraps fetchFeeds: the run moves on (never `failed`), and re-running it within the
    // same run adds nothing and doesn't count the failures twice.
    expect(await advanceRun(ctx, defaultSteps)).toBe('triaging');
    const run = (await db.select().from(runs).where(eq(runs.id, ctx.runId)))[0]!;
    expect(run.status).toBe('triaging');
    expect(run.counts).toMatchObject({ feedsFetched: 1, feedsFailed: 2, newItems: 2, fetched: 1, failed: 2, new: 2 });
    expect(run.log).toMatch(/fetch .*1 feeds, 2 failed, 2 new/);
    expect(await allItems()).toHaveLength(2);
    expect((await sourceRow(bad.id)).failStreak).toBe(1);
  });

  it('sends an honest UA and conditional GET headers; a 304 response creates nothing', async () => {
    const s = await addSource('valid', 'https://valid.example.com/feed', {
      etag: '"v1"', lastModified: 'Wed, 30 Jun 2027 16:00:00 GMT', failStreak: 3,
    });
    const { fetcher, requests } = fakeFetcher({ 'https://valid.example.com/feed': () => new Response(null, { status: 304 }) });
    const r = await fetchFeeds(await newRun(fetcher), SINCE);
    expect(r).toMatchObject({ fetched: 1, failed: [], newItems: 0 });
    expect(await allItems()).toHaveLength(0);
    expect(requests).toHaveLength(1);
    expect(requests[0]!.headers.get('user-agent')).toBe('PMDoomscroller/1.0 (+https://github.com/Triyansha/pm-doomscroller)');
    expect(FEED_UA).toBe('PMDoomscroller/1.0 (+https://github.com/Triyansha/pm-doomscroller)');
    expect(requests[0]!.headers.get('if-none-match')).toBe('"v1"');
    expect(requests[0]!.headers.get('if-modified-since')).toBe('Wed, 30 Jun 2027 16:00:00 GMT');
    expect(await sourceRow(s.id)).toMatchObject({ failStreak: 0, etag: '"v1"' });
  });

  it('skips inactive sources and sources without a feed', async () => {
    await addSource('off', 'https://off.example.com/feed', { active: false });
    await addSource('nofeed', null);
    const { fetcher, requests } = fakeFetcher({});
    expect(await fetchFeeds(await newRun(fetcher), SINCE)).toMatchObject({ fetched: 0, failed: [], newItems: 0 });
    expect(requests).toHaveLength(0);
  });

  it('flags a source in the run log at its fifth failure in a row, and never disables it', async () => {
    const s = await addSource('flaky', 'https://flaky.example.com/feed', { failStreak: 4 });
    const { fetcher } = fakeFetcher({ 'https://flaky.example.com/feed': () => new Response('oops', { status: 500 }) });
    const ctx = await newRun(fetcher);
    await fetchFeeds(ctx, SINCE);
    expect(await sourceRow(s.id)).toMatchObject({ failStreak: 5, active: true });
    const run = (await db.select().from(runs).where(eq(runs.id, ctx.runId)))[0]!;
    expect(run.log).toMatch(/flagged flaky: 5 failed runs in a row/);
  });

  it('a feed that never answers times out instead of hanging the step', async () => {
    await addSource('slow', 'https://slow.example.com/feed');
    const { fetcher } = fakeFetcher({
      'https://slow.example.com/feed': (req) =>
        new Promise((_, reject) => req.signal.addEventListener('abort', () => reject(req.signal.reason))),
    });
    const r = await fetchFeeds(await newRun(fetcher), SINCE, { timeoutMs: 50 });
    expect(r.failed).toEqual(['slow: timed out after 50 ms']);
  });

  it('caps the work per step and continues from a cursor on the next call', async () => {
    const routes: Record<string, Handler> = {};
    for (let i = 0; i < 5; i++) {
      await addSource(`s${i}`, `https://s${i}.example.com/feed`);
      routes[`https://s${i}.example.com/feed`] = () => new Response(null, { status: 304 });
    }
    const { fetcher, requests } = fakeFetcher(routes);
    const ctx = await newRun(fetcher);
    expect(await fetchFeeds(ctx, SINCE, { limit: 2 })).toMatchObject({ fetched: 2, more: true });
    expect(await fetchFeeds(ctx, SINCE, { limit: 2 })).toMatchObject({ fetched: 2, more: true });
    expect(await fetchFeeds(ctx, SINCE, { limit: 2 })).toMatchObject({ fetched: 1, more: false });
    expect(await fetchFeeds(ctx, SINCE, { limit: 2 })).toMatchObject({ fetched: 0, more: false });
    expect(new Set(requests.map((r) => r.url)).size).toBe(5);
    expect(requests).toHaveLength(5);
  });

  it('takes queued article submissions first and maps them to a source by registrable domain', async () => {
    const lenny = await addSource('lenny', 'https://www.lennysnewsletter.com/feed', { domain: 'lennysnewsletter.com' });
    const { fetcher, requests } = fakeFetcher({
      'https://www.lennysnewsletter.com/feed': (req) => {
        // by the time any feed is requested, the submission is already an item
        return db.select().from(items).then((rows) => {
          expect(rows.map((r) => r.origin)).toContain('user');
          return new Response(null, { status: 304 });
        });
      },
    });
    const [sub] = await db
      .insert(submissions)
      .values({ rawUrl: 'https://lennysnewsletter.com/p/how-to-price?utm_source=x', normalizedUrl: 'https://lennysnewsletter.com/p/how-to-price', kind: 'article', status: 'queued' })
      .returning();
    const [other] = await db
      .insert(submissions)
      .values({ rawUrl: 'https://unknown-blog.dev/post', normalizedUrl: 'https://unknown-blog.dev/post', kind: 'article', status: 'queued' })
      .returning();
    await db.insert(submissions).values({ normalizedUrl: 'https://x.example.com', kind: 'publication', status: 'queued' });
    const ctx = await newRun(fetcher);
    const r = await fetchFeeds(ctx, SINCE);
    expect(r.newItems).toBe(2);
    expect(requests).toHaveLength(1);

    const it1 = (await db.select().from(items).where(eq(items.normalizedUrl, 'https://lennysnewsletter.com/p/how-to-price')))[0]!;
    expect(it1).toMatchObject({ sourceId: lenny.id, origin: 'user', kind: 'article', status: 'new' });
    const s1 = (await db.select().from(submissions).where(eq(submissions.id, sub!.id)))[0]!;
    expect(s1).toMatchObject({ status: 'ingested', itemId: it1.id, runId: ctx.runId });

    const it2 = (await db.select().from(items).where(eq(items.normalizedUrl, 'https://unknown-blog.dev/post')))[0]!;
    const src2 = await sourceRow(it2.sourceId);
    expect(src2).toMatchObject({ origin: 'user', domain: 'unknown-blog.dev', feedUrl: null });
    expect((await db.select().from(submissions).where(eq(submissions.id, other!.id)))[0]!.status).toBe('ingested');
    // the publication submission isn't this step's job
    expect((await db.select().from(submissions).where(eq(submissions.kind, 'publication')))[0]!.status).toBe('queued');
  });

  it('runs fine with no sources and an empty submissions table', async () => {
    const { fetcher } = fakeFetcher({});
    expect(await fetchFeeds(await newRun(fetcher), SINCE)).toMatchObject({ fetched: 0, failed: [], newItems: 0, more: false });
  });

  it('parses Atom feeds too; two different URLs with the same short description both stay new', async () => {
    await addSource('valid', 'https://valid.example.com/feed');
    await addSource('atom', 'https://atom.example.com/feed.atom');
    const { fetcher } = fakeFetcher({
      'https://valid.example.com/feed': xml(fixture('valid.xml')),
      'https://atom.example.com/feed.atom': xml(fixture('atom.xml')),
    });
    const r = await fetchFeeds(await newRun(fetcher), SINCE);
    expect(r).toMatchObject({ fetched: 2, newItems: 3, duplicates: 0, nearDuplicates: 0 });
    const atomItem = (await db.select().from(items).where(eq(items.normalizedUrl, 'https://atom.example.com/blog/search-ranking')))[0]!;
    const pricing = (await db.select().from(items).where(eq(items.normalizedUrl, 'https://valid.example.com/posts/pricing')))[0]!;
    // same 16-word description: under MIN_FINGERPRINT_WORDS, so keyed by URL alone
    expect(atomItem.excerpt).toBe(pricing.excerpt);
    expect(atomItem).toMatchObject({ status: 'new', dupOf: null, contentHash: null, simhash: null, title: 'Shipping the new search ranking' });
    expect(pricing).toMatchObject({ status: 'new', dupOf: null, contentHash: null, simhash: null });
  });

  it('never writes full feed text for Stratechery or fully paywalled sources, duplicates included', async () => {
    const body = long('strat');
    const rss = (link: string) => `<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>t</title>
      <item><title>Post</title><link>${link}</link><pubDate>Wed, 30 Jun 2027 16:00:00 GMT</pubDate>
      <description>Short summary.</description><content:encoded><![CDATA[<p>${body}</p>]]></content:encoded></item></channel></rss>`;
    const other = await addSource('other', 'https://other.example.com/feed.xml');
    // Already stored with the same text, so the Stratechery copy is a duplicate at fetch time.
    await dedupeItem(db, {
      sourceId: other.id, kind: 'article', url: 'https://other.example.com/a', normalizedUrl: 'https://other.example.com/a',
      title: 'a', fetchedAt: SLOT, ...fingerprint(body),
    });
    await addSource('stratechery', 'https://stratechery.com/feed/');
    await addSource('locked', 'https://locked.example.com/feed', { paywall: 'full' });
    await addSource('open', 'https://open.example.com/feed.xml');
    const { fetcher } = fakeFetcher({
      'https://stratechery.com/feed/': xml(rss('https://stratechery.com/2027/aggregation/')),
      'https://locked.example.com/feed': xml(rss('https://locked.example.com/2027/x')),
      'https://open.example.com/feed.xml': xml(rss('https://open.example.com/2027/x')),
    });
    await fetchFeeds(await newRun(fetcher), SINCE);
    const byUrl = async (u: string) => (await db.select().from(items).where(eq(items.normalizedUrl, u)))[0]!;
    const strat = await byUrl('https://stratechery.com/2027/aggregation');
    expect(strat).toMatchObject({ status: 'duplicate', text: null, textExpiresAt: null });
    expect(strat.excerpt!.length).toBeLessThanOrEqual(300);
    expect(await byUrl('https://locked.example.com/2027/x')).toMatchObject({ text: null });
    expect((await byUrl('https://open.example.com/2027/x')).text).toContain('strat0 word0');
  });

  it('refuses a feed whose path contains /feed/private, without counting it as a failure', async () => {
    const s = await addSource('priv', 'https://news.example.com/Feed/Private/abc123.xml', { failStreak: 1 });
    const { fetcher, requests } = fakeFetcher({});
    const ctx = await newRun(fetcher);
    const r = await fetchFeeds(ctx, SINCE);
    expect(requests).toHaveLength(0);
    expect(r).toMatchObject({ fetched: 0, failed: [], refused: ['priv: refused by platform rule'] });
    expect((await sourceRow(s.id)).failStreak).toBe(1);
    const run = (await db.select().from(runs).where(eq(runs.id, ctx.runId)))[0]!;
    expect(run.log).toMatch(/fetch refused priv .*refused by platform rule/);
  });

  it('refuses a feed with passport in its host or path, case-insensitive', async () => {
    const a = await addSource('pp-host', 'https://Passport.example.com/rss');
    const b = await addSource('pp-path', 'https://example.org/auth/PassPort/feed.xml');
    const { fetcher, requests } = fakeFetcher({});
    const r = await fetchFeeds(await newRun(fetcher), SINCE);
    expect(requests).toHaveLength(0);
    expect(r.refused.sort()).toEqual(['pp-host: refused by platform rule', 'pp-path: refused by platform rule']);
    expect(r.failed).toEqual([]);
    expect((await sourceRow(a.id)).failStreak).toBe(0);
    expect((await sourceRow(b.id)).failStreak).toBe(0);
  });
});

describe('isForbiddenFeed', () => {
  it('matches /feed/private in the path', () => {
    expect(isForbiddenFeed('https://x.example.com/feed/private/123')).toBe(true);
    expect(isForbiddenFeed('https://x.example.com/FEED/PRIVATE')).toBe(true);
    expect(isForbiddenFeed('https://x.example.com/feed/public')).toBe(false);
    expect(isForbiddenFeed('https://x.example.com/feed')).toBe(false);
  });

  it('matches passport in the host or path, any case', () => {
    expect(isForbiddenFeed('https://passport.example.com/rss')).toBe(true);
    expect(isForbiddenFeed('https://example.com/PASSPORT/rss')).toBe(true);
    expect(isForbiddenFeed('https://example.com/rss?next=passport')).toBe(false); // query isn't host or path
    expect(isForbiddenFeed('https://example.com/rss')).toBe(false);
  });
});

describe('readCapped', () => {
  it('enforces the byte cap while streaming, even without a Content-Length', async () => {
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        c.enqueue(new Uint8Array(400).fill(65));
      },
    });
    await expect(readCapped(new Response(body), 1000)).rejects.toThrow(/larger than 1000 bytes/);
    expect(await readCapped(new Response('hello'), 1000)).toBe('hello');
  });

  it('rejects a declared Content-Length over the cap before reading', async () => {
    const res = new Response('x'.repeat(10), { headers: { 'content-length': '5000' } });
    await expect(readCapped(res, 1000)).rejects.toThrow(/larger than 1000 bytes/);
  });
});

// ---- dedupe ----

let srcId: string;
const cand = (url: string, text: string | null, extra: Partial<ItemCandidate> = {}): ItemCandidate => ({
  sourceId: srcId, kind: 'article', url, normalizedUrl: url, title: url, fetchedAt: SLOT, ...fingerprint(text), ...extra,
});

describe('dedupeItem', () => {
  beforeEach(async () => {
    srcId = (await addSource('d', null)).id;
  });

  it('same URL twice is one item', async () => {
    expect(await dedupeItem(db, cand('https://a.example.com/x', 'first text body here'))).toBe('new');
    expect(await dedupeItem(db, cand('https://a.example.com/x', 'a different body'))).toBe('duplicate');
    expect(await allItems()).toHaveLength(1);
  });

  it('same text at two URLs is duplicate with dup_of set', async () => {
    const text = `Launching   the new API today. It is FAST and cheap. ${long('api')}`;
    expect(await dedupeItem(db, cand('https://a.example.com/launch', text))).toBe('new');
    expect(await dedupeItem(db, cand('https://mirror.example.net/launch', text.toLowerCase().replace(/\s+/g, ' ')))).toBe('duplicate');
    const [orig] = await db.select().from(items).where(eq(items.normalizedUrl, 'https://a.example.com/launch'));
    const [copy] = await db.select().from(items).where(eq(items.normalizedUrl, 'https://mirror.example.net/launch'));
    expect(copy).toMatchObject({ status: 'duplicate', dupOf: orig!.id });
    expect(orig).toMatchObject({ status: 'new', dupOf: null });
    // a third copy points at the original, not at the copy
    await dedupeItem(db, cand('https://third.example.org/launch', text));
    const [third] = await db.select().from(items).where(eq(items.normalizedUrl, 'https://third.example.org/launch'));
    expect(third!.dupOf).toBe(orig!.id);
  });

  it('a near-duplicate within 30 days is near_duplicate; an older one is not compared', async () => {
    const base = Array.from({ length: 200 }, (_, i) => `word${i % 37} token${i % 11} item${i}`).join(' ');
    const near = `${base} republished with permission`;
    const old = await dedupeItem(db, cand('https://old.example.com/a', base, { fetchedAt: new Date('2027-05-01T00:00:00Z') }));
    expect(old).toBe('new');
    // the old copy is 61 days back: outside the window
    expect(await dedupeItem(db, cand('https://new.example.com/a', near))).toBe('new');
    expect(await dedupeItem(db, cand('https://newer.example.com/a', `${base} via our syndication partner`))).toBe('near_duplicate');
    const [n] = await db.select().from(items).where(eq(items.normalizedUrl, 'https://newer.example.com/a'));
    const [first] = await db.select().from(items).where(eq(items.normalizedUrl, 'https://new.example.com/a'));
    expect(n).toMatchObject({ status: 'near_duplicate', dupOf: first!.id });
  });

  it('stores the simhash signed through the codec with four 16-bit bands', async () => {
    await dedupeItem(db, cand('https://a.example.com/s', long('bits')));
    const [r] = await allItems();
    const h = fromDbSimhash(r!.simhash!);
    expect([r!.simhashB0, r!.simhashB1, r!.simhashB2, r!.simhashB3]).toEqual([
      Number(h & 0xffffn), Number((h >> 16n) & 0xffffn), Number((h >> 32n) & 0xffffn), Number((h >> 48n) & 0xffffn),
    ]);
    expect(r!.simhash! >= -(1n << 63n) && r!.simhash! < 1n << 63n).toBe(true);
  });

  it('items with no text or fewer than MIN_FINGERPRINT_WORDS words get a null hash and skip the content checks', async () => {
    expect(MIN_FINGERPRINT_WORDS).toBe(50);
    const short = Array.from({ length: 49 }, (_, i) => `w${i}`).join(' ');
    expect(fingerprint(short)).toEqual({ contentHash: null, simhash: null });
    expect(fingerprint(`${short} w49`).contentHash).toMatch(/^[0-9a-f]{64}$/);
    expect(await dedupeItem(db, cand('https://a.example.com/1', null))).toBe('new');
    expect(await dedupeItem(db, cand('https://a.example.com/2', '   '))).toBe('new');
    expect(await dedupeItem(db, cand('https://a.example.com/3', short))).toBe('new');
    expect(await dedupeItem(db, cand('https://a.example.com/4', short))).toBe('new');
    const rows = await allItems();
    expect(rows.every((r) => r.contentHash === null && r.simhash === null && r.simhashB0 === null)).toBe(true);
  });

  it('reads the near-duplicate threshold from SIMHASH_MAX_DISTANCE', async () => {
    const base = Array.from({ length: 200 }, (_, i) => `alpha${i % 13} beta${i % 7} gamma${i}`).join(' ');
    const footer = `${base} republished with permission`;
    expect(hamming(simhash64(base), simhash64(footer))).toBe(2);
    await dedupeItem(db, cand('https://a.example.com/t', base));
    vi.stubEnv('SIMHASH_MAX_DISTANCE', '1');
    expect(await dedupeItem(db, cand('https://b.example.com/t', footer))).toBe('new');
    vi.stubEnv('SIMHASH_MAX_DISTANCE', '');
    expect(await dedupeItem(db, cand('https://c.example.com/t', footer))).not.toBe('new'); // default 3 (exact-hash dup of b)
    expect(await dedupeItem(db, cand('https://d.example.com/t', `${base} originally appeared on the company blog`))).toBe('near_duplicate');
  });
});
