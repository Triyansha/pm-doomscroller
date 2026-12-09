import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { items, runs, sources, submissions } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import { fromDbSimhash } from '../../server/db/simhash-codec';
import { advanceRun, defaultSteps, makeRunCtx, type RunCtx } from '../../server/run';
import type { LookupFn } from '../../server/http';
import { FEED_UA } from '../../server/pipeline/fetch';
import { fingerprint, TEXT_TTL_MS } from '../../server/pipeline/dedupe';
import { extractItem, extractPending, platformOf, purgeExpiredText, EXTRACT_NETWORK_PER_STEP } from '../../server/pipeline/extract';
import { checkEmbedPolicy, EMBED_RECHECK_MS } from '../../server/pipeline/embed-policy';
import { simhash64 } from '../../shared/simhash';
import { makeTestDb } from '../helpers/db';
import { fakeLlm } from '../helpers/fake-llm';

const SLOT = new Date('2027-07-01T15:10:00Z');
const DAY = 24 * 3_600_000;
/** A text over MIN_FINGERPRINT_WORDS, distinct per seed. */
const long = (seed: string) => Array.from({ length: 80 }, (_, i) => `${seed}${i % 7} word${i}`).join(' ');

let db: Db;
beforeEach(async () => {
  db = await makeTestDb();
});

type Handler = (req: Request) => Response | Promise<Response>;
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
/** Every name resolves to one public address. */
const publicDns: LookupFn = async () => [{ address: '93.184.216.34', family: 4 }];
const html = (body: string, headers: Record<string, string> = {}) => () =>
  new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', ...headers } });
const robots = (body: string) => () => new Response(body, { status: 200, headers: { 'content-type': 'text/plain' } });

const ARTICLE_BODY = long('launch');
const articlePage = (title = 'How we shipped usage pricing') => `<!doctype html><html><head><title>${title} | Example Blog</title>
<meta name="author" content="Grace Hopper"><meta property="article:published_time" content="2027-06-29T10:00:00Z">
<meta property="og:title" content="${title}"></head>
<body><nav><a href="/">Home</a> <a href="/about">About</a></nav>
<article><h1>${title}</h1><p>${ARTICLE_BODY}</p><p>${ARTICLE_BODY.split(' ').reverse().join(' ')}</p></article>
<footer>© Example Inc.</footer><script>window.evil = 1</script></body></html>`;

type SourceInsert = typeof sources.$inferInsert;
async function addSource(slug: string, feedUrl: string | null, extra: Partial<SourceInsert> = {}) {
  const [s] = await db
    .insert(sources)
    .values({ slug, name: slug, kind: 'publication', feedUrl, domain: feedUrl ? new URL(feedUrl).hostname : null, ...extra })
    .returning();
  return s!;
}
async function addItem(sourceId: string, url: string, extra: Partial<typeof items.$inferInsert> = {}) {
  const [i] = await db
    .insert(items)
    .values({ sourceId, kind: 'article', url, normalizedUrl: url, title: 'Feed title', fetchedAt: SLOT, ...extra })
    .returning();
  return i!;
}
let runSeq = 0;
/** A fresh run (its own robots.txt cache) at `now`. */
async function newRun(fetcher: typeof fetch, lookup: LookupFn = publicDns, now = SLOT): Promise<RunCtx> {
  const [r] = await db.insert(runs).values({ runKey: `test-${++runSeq}`, trigger: 'manual', status: 'fetching', startedAt: now }).returning();
  return makeRunCtx({ db, llm: fakeLlm({}), fetcher, runId: r!.id, now, lookup });
}
const itemRow = async (id: string) => (await db.select().from(items).where(eq(items.id, id)))[0]!;
const sourceRow = async (id: string) => (await db.select().from(sources).where(eq(sources.id, id)))[0]!;

describe('platformOf', () => {
  const src = (feedUrl: string | null, domain?: string) => ({ feedUrl, domain: domain ?? (feedUrl ? new URL(feedUrl).hostname : null), homepageUrl: null });
  it.each([
    [src('https://andrewchen.substack.com/feed'), 'https://andrewchen.substack.com/p/agents', 'substack'],
    [src('https://www.lennysnewsletter.com/feed'), 'https://www.lennysnewsletter.com/p/how-to-price', 'substack'],
    [src(null, 'example.org'), 'https://example.org/p/some-post', 'substack'],
    [src('https://medium.com/feed/airbnb-engineering'), 'https://medium.com/airbnb-engineering/x-8e7891a1d486', 'medium'],
    [src('https://netflixtechblog.com/feed'), 'https://netflixtechblog.com/some-post-1a2b3c4d5e6f', 'medium'],
    [src('https://eng.lyft.com/feed'), 'https://eng.lyft.com/anything', 'medium'],
    [src('https://custom.blog/feed'), 'https://custom.blog/rebuilding-search-0123456789ab', 'medium'],
    [src('https://stratechery.com/feed/'), 'https://stratechery.com/2027/aggregation/', 'stratechery'],
    [src('https://github.blog/feed/'), 'https://github.blog/2027-06-01-copilot/', 'company'],
    [src('https://www.svpg.com/feed/'), 'https://www.svpg.com/p/not-substack/', 'company'], // WordPress `/feed/`, not Substack's `/feed`
  ] as const)('case %#', (s, url, want) => expect(platformOf(s, url), url).toBe(want));
});

describe('extractItem', () => {
  it('substack items never fetch the page', async () => {
    const s = await addSource('lenny', 'https://www.lennysnewsletter.com/feed', { paywall: 'partial', tosAutomation: 'restricted' });
    const feedText = long('substack');
    const it1 = await addItem(s.id, 'https://www.lennysnewsletter.com/p/how-to-price', { text: feedText });
    const { fetcher, requests } = fakeFetcher({});
    const ctx = await newRun(fetcher);
    const r = await extractItem(ctx, it1, s);
    expect(r).toMatchObject({ mode: 'rss', text: feedText });
    // A Substack post without content:encoded text is link-only.
    const it2 = await addItem(s.id, 'https://www.lennysnewsletter.com/p/paid-only');
    expect(await extractItem(ctx, it2, s)).toMatchObject({ mode: 'none', text: null });
    expect(await checkEmbedPolicy(ctx, it1.url, s)).toBe('reader');
    expect(requests.map((r) => r.url)).toEqual([]);
  });

  it('medium items use the feed only, policy external', async () => {
    const s = await addSource('netflix', 'https://netflixtechblog.com/feed');
    const it1 = await addItem(s.id, 'https://netflixtechblog.com/a-post-0123456789ab', { text: long('medium') });
    const { fetcher, requests } = fakeFetcher({});
    const ctx = await newRun(fetcher);
    expect((await extractItem(ctx, it1, s)).mode).toBe('rss');
    expect(await checkEmbedPolicy(ctx, it1.url, s)).toBe('external');
    expect(requests).toHaveLength(0);
  });

  it('stratechery mode is none and policy is external', async () => {
    const s = await addSource('stratechery', 'https://stratechery.com/feed/', { embedPolicy: 'iframe' });
    const it1 = await addItem(s.id, 'https://stratechery.com/2027/aggregation-again/', { text: long('strat') });
    const { fetcher, requests } = fakeFetcher({});
    const ctx = await newRun(fetcher);
    expect(await extractItem(ctx, it1, s)).toMatchObject({ mode: 'none', text: null });
    expect(await checkEmbedPolicy(ctx, it1.url, s)).toBe('external');
    expect((await sourceRow(s.id)).embedPolicy).toBe('external');
    expect(requests).toHaveLength(0);
  });

  it('robots disallow → mode none, even when the feed carried the full text', async () => {
    const s = await addSource('blog', 'https://blog.example.com/feed.xml');
    const it1 = await addItem(s.id, 'https://blog.example.com/posts/usage-pricing', { text: long('feedfull'), excerpt: 'short summary' });
    const { fetcher, requests } = fakeFetcher({
      'https://blog.example.com/robots.txt': robots('User-agent: *\nAllow: /\n\nUser-agent: PMDoomscroller\nDisallow: /posts/\n'),
      'https://blog.example.com/posts/usage-pricing': html(articlePage()),
    });
    const ctx = await newRun(fetcher);
    expect(await extractItem(ctx, it1, s)).toMatchObject({ mode: 'none', text: null, reason: 'robots' });
    expect(requests.map((r) => r.url)).toEqual(['https://blog.example.com/robots.txt']);
  });

  it('company blog: one page fetch with the honest UA, Defuddle on jsdom, author and date', async () => {
    const s = await addSource('blog', 'https://blog.example.com/feed.xml');
    const it1 = await addItem(s.id, 'https://blog.example.com/posts/usage-pricing');
    const { fetcher, requests } = fakeFetcher({
      'https://blog.example.com/robots.txt': robots('User-agent: *\nDisallow: /admin\n'),
      'https://blog.example.com/posts/usage-pricing': html(articlePage()),
    });
    const ctx = await newRun(fetcher);
    const r = await extractItem(ctx, it1, s);
    expect(r.mode).toBe('page');
    expect(r.text).toContain('launch0 word0');
    expect(r.text).not.toMatch(/Home|About|Example Inc|evil/);
    expect(r).toMatchObject({ author: 'Grace Hopper', title: 'How we shipped usage pricing' });
    expect(r.publishedAt).toBe('2027-06-29T10:00:00.000Z');
    const page = requests.filter((q) => q.url === it1.url);
    expect(page).toHaveLength(1);
    expect(page[0]!.headers.get('user-agent')).toBe(FEED_UA);
  });

  it('falls back to Readability when Defuddle finds too little', async () => {
    const s = await addSource('blog', 'https://blog.example.com/feed.xml');
    const it1 = await addItem(s.id, 'https://blog.example.com/posts/x');
    const { fetcher } = fakeFetcher({
      'https://blog.example.com/robots.txt': () => new Response('nope', { status: 404 }),
      'https://blog.example.com/posts/x': html(articlePage()),
    });
    const ctx = await newRun(fetcher);
    const r = await extractItem(ctx, it1, s, { defuddle: async () => null });
    expect(r.mode).toBe('page');
    expect(r.text).toContain('launch0 word0');
  });

  it.each([401, 402, 403, 406, 429])('a %i wall → mode none, no retries, even with full feed text', async (status) => {
    const s = await addSource('walled', 'https://walled.example.com/feed');
    const it1 = await addItem(s.id, 'https://walled.example.com/2027/post', { text: long('feedfull') });
    const { fetcher, requests } = fakeFetcher({
      'https://walled.example.com/robots.txt': robots('User-agent: *\nAllow: /\n'),
      'https://walled.example.com/2027/post': () => new Response('denied', { status }),
    });
    const ctx = await newRun(fetcher);
    expect(await extractItem(ctx, it1, s)).toMatchObject({ mode: 'none', text: null, reason: status === 402 ? 'paywalled' : 'blocked' });
    expect(requests.filter((q) => q.url === it1.url)).toHaveLength(1);
  });

  it('only a transient failure falls back to the feed text', async () => {
    const s = await addSource('flaky', 'https://flaky.example.com/feed');
    const feedText = long('feedfull');
    const a = await addItem(s.id, 'https://flaky.example.com/a', { text: feedText });
    const b = await addItem(s.id, 'https://flaky.example.com/b', { text: feedText.replace('feedfull0', 'other') });
    const c = await addItem(s.id, 'https://flaky.example.com/c');
    const { fetcher } = fakeFetcher({
      'https://flaky.example.com/robots.txt': robots('User-agent: *\nAllow: /\n'),
      'https://flaky.example.com/a': () => new Response('oops', { status: 503 }),
      // b: network error (no route)
      'https://flaky.example.com/c': () => new Response('{}', { headers: { 'content-type': 'application/json' } }),
    });
    const ctx = await newRun(fetcher);
    expect(await extractItem(ctx, a, s)).toMatchObject({ mode: 'rss', text: feedText });
    expect((await extractItem(ctx, b, s)).mode).toBe('rss');
    expect(await extractItem(ctx, c, s)).toMatchObject({ mode: 'none', text: null, reason: 'failed' });
  });

  it('a source whose terms restrict automation gets no page fetch', async () => {
    const s = await addSource('strict', 'https://strict.example.com/feed', { tosAutomation: 'restricted' });
    const it1 = await addItem(s.id, 'https://strict.example.com/x', { text: long('feedfull') });
    const { fetcher, requests } = fakeFetcher({});
    expect(await extractItem(await newRun(fetcher), it1, s)).toMatchObject({ mode: 'none', text: null });
    expect(requests).toHaveLength(0);
  });

  it('robots.txt is fetched once per host per run', async () => {
    const s = await addSource('blog', 'https://blog.example.com/feed.xml');
    const a = await addItem(s.id, 'https://blog.example.com/posts/a');
    const b = await addItem(s.id, 'https://blog.example.com/posts/b');
    const { fetcher, requests } = fakeFetcher({
      'https://blog.example.com/robots.txt': robots('User-agent: *\nDisallow: /posts/\n'),
    });
    const ctx = await newRun(fetcher);
    await extractItem(ctx, a, s);
    await extractItem(ctx, b, s);
    expect(requests.filter((q) => q.url.endsWith('/robots.txt'))).toHaveLength(1);
  });

  it('a page that resolves to a private address is never fetched', async () => {
    const s = await addSource('blog', 'https://blog.example.com/feed.xml');
    const it1 = await addItem(s.id, 'https://blog.example.com/posts/a');
    const { fetcher, requests } = fakeFetcher({});
    const ctx = await newRun(fetcher, async () => [{ address: '10.0.0.7', family: 4 }]);
    expect((await extractItem(ctx, it1, s)).mode).toBe('none');
    expect(requests).toHaveLength(0);
  });
});

describe('checkEmbedPolicy', () => {
  const page = (headers: Record<string, string>) => html(articlePage(), headers);
  async function policyWith(headers: Record<string, string>, extra: Partial<SourceInsert> = {}) {
    const slug = `blog-${Math.random().toString(36).slice(2, 8)}`; // feed_url is unique per source
    const s = await addSource(slug, `https://blog.example.com/${slug}/feed.xml`, extra);
    const { fetcher } = fakeFetcher({
      'https://blog.example.com/robots.txt': robots('User-agent: *\nAllow: /\n'),
      'https://blog.example.com/posts/a': page(headers),
    });
    return checkEmbedPolicy(await newRun(fetcher), 'https://blog.example.com/posts/a', s);
  }

  it('X-Frame-Options DENY → external or reader, never iframe', async () => {
    for (const xfo of ['DENY', 'deny', 'SAMEORIGIN', 'ALLOW-FROM https://x.example']) {
      const p = await policyWith({ 'x-frame-options': xfo });
      expect(p, xfo).not.toBe('iframe');
      expect(['external', 'reader']).toContain(p);
    }
    expect(await policyWith({ 'x-frame-options': 'DENY' })).toBe('reader');
  });

  it("frame-ancestors decides over X-Frame-Options; 'none' or 'self' blocks, * allows", async () => {
    expect(await policyWith({ 'content-security-policy': "frame-ancestors 'none'" })).toBe('reader');
    expect(await policyWith({ 'content-security-policy': "default-src 'self'; frame-ancestors 'self' https://*.substack.com" })).toBe('reader');
    expect(await policyWith({ 'content-security-policy': 'frame-ancestors *' })).toBe('iframe');
    expect(await policyWith({})).toBe('iframe');
  });

  it('paywalled or terms-restricted sources are external; partly paywalled ones are never iframed', async () => {
    expect(await policyWith({}, { paywall: 'full' })).toBe('external');
    expect(await policyWith({}, { tosAutomation: 'restricted' })).toBe('external');
    expect(await policyWith({}, { paywall: 'partial' })).toBe('reader');
  });

  it('a bot wall or a robots.txt disallow is external', async () => {
    const s = await addSource('walled', 'https://walled.example.com/feed');
    const { fetcher } = fakeFetcher({
      'https://walled.example.com/robots.txt': robots('User-agent: *\nAllow: /\n'),
      'https://walled.example.com/p1': () => new Response('denied', { status: 406 }),
    });
    expect(await checkEmbedPolicy(await newRun(fetcher), 'https://walled.example.com/p1', s)).toBe('external');

    const s2 = await addSource('closed', 'https://closed.example.com/feed');
    const f2 = fakeFetcher({
      'https://closed.example.com/robots.txt': robots('User-agent: PMDoomscroller\nDisallow: /\n'),
      'https://closed.example.com/p1': page({ 'x-frame-options': 'DENY' }),
    });
    expect(await checkEmbedPolicy(await newRun(f2.fetcher), 'https://closed.example.com/p1', s2)).toBe('external');
  });

  it('is cached on sources.embed_checked_at and refreshed after 30 days', async () => {
    const s = await addSource('blog', 'https://blog.example.com/feed.xml', { embedPolicy: 'external' });
    const { fetcher, requests } = fakeFetcher({
      'https://blog.example.com/robots.txt': robots('User-agent: *\nAllow: /\n'),
      'https://blog.example.com/posts/a': page({}),
    });
    const ctx = await newRun(fetcher);
    expect(await checkEmbedPolicy(ctx, 'https://blog.example.com/posts/a', s)).toBe('iframe');
    const row = await sourceRow(s.id);
    expect(row).toMatchObject({ embedPolicy: 'iframe' });
    expect(row.embedCheckedAt?.toISOString()).toBe(SLOT.toISOString());
    const n = requests.length;

    // Within 30 days: no request, the stored value.
    const later = { ...ctx, now: new Date(SLOT.getTime() + EMBED_RECHECK_MS - 1) };
    expect(await checkEmbedPolicy(later, 'https://blog.example.com/posts/a', row)).toBe('iframe');
    expect(requests.length).toBe(n);

    // After 30 days: re-checked.
    const stale = { ...ctx, now: new Date(SLOT.getTime() + EMBED_RECHECK_MS + 1) };
    await checkEmbedPolicy(stale, 'https://blog.example.com/posts/a', row);
    expect(requests.length).toBeGreaterThan(n);
  });
});

describe('purgeExpiredText', () => {
  it('expired text is nulled by purgeExpiredText(db, now)', async () => {
    const s = await addSource('blog', 'https://blog.example.com/feed.xml');
    const old = await addItem(s.id, 'https://blog.example.com/old', { text: 'old text', textExpiresAt: new Date(SLOT.getTime() - 1) });
    const fresh = await addItem(s.id, 'https://blog.example.com/fresh', { text: 'fresh text', textExpiresAt: new Date(SLOT.getTime() + DAY) });
    expect(await purgeExpiredText(db, SLOT)).toBe(1);
    expect((await itemRow(old.id)).text).toBeNull();
    expect((await itemRow(fresh.id)).text).toBe('fresh text');
  });
});

describe('extractPending and the triaging step', () => {
  it('writes text with a 30-day expiry, re-fingerprints from the extracted text and re-checks duplicates', async () => {
    const blog = await addSource('blog', 'https://blog.example.com/feed.xml');
    const mirror = await addSource('mirror', 'https://mirror.example.net/feed');
    const pageText = (await (async () => {
      // The text the page extracts to, stored on an earlier item from another source.
      const { fetcher } = fakeFetcher({
        'https://blog.example.com/robots.txt': robots('User-agent: *\nAllow: /\n'),
        'https://blog.example.com/posts/a': html(articlePage()),
      });
      const probe = await addItem(blog.id, 'https://blog.example.com/posts/a');
      const r = await extractItem(await newRun(fetcher, publicDns, new Date(SLOT.getTime() - DAY)), probe, blog);
      await db.delete(items).where(eq(items.id, probe.id));
      return r.text!;
    })());
    const original = await addItem(mirror.id, 'https://mirror.example.net/a', {
      text: pageText, fetchedAt: new Date(SLOT.getTime() - DAY), ...dbPrint(pageText), status: 'new',
    });
    const it1 = await addItem(blog.id, 'https://blog.example.com/posts/a', { excerpt: 'short summary' });

    const { fetcher } = fakeFetcher({
      'https://blog.example.com/robots.txt': robots('User-agent: *\nAllow: /\n'),
      'https://blog.example.com/posts/a': html(articlePage()),
    });
    const ctx = await newRun(fetcher);
    // The pre-seeded original is already extracted (mode rss) so only it1 is pending.
    await db.update(items).set({ extractMode: 'rss' }).where(eq(items.id, original.id));
    expect(await extractPending(ctx)).toEqual({ done: 1, remaining: 0 });

    const row = await itemRow(it1.id);
    expect(row.text).toBe(pageText);
    expect(row.extractMode).toBe('page');
    expect(row.textExpiresAt?.toISOString()).toBe(new Date(SLOT.getTime() + TEXT_TTL_MS).toISOString());
    expect(row.contentHash).toBe(fingerprint(pageText).contentHash);
    expect(fromDbSimhash(row.simhash!)).toBe(simhash64(pageText.replace(/\s+/g, ' ').trim().toLowerCase()));
    expect(row).toMatchObject({ status: 'duplicate', dupOf: original.id, author: 'Grace Hopper' });
    expect(TEXT_TTL_MS).toBe(30 * DAY);
  });

  it('overwrites a submission placeholder title; rejects robots-disallowed and paywalled submissions', async () => {
    const blog = await addSource('blog', 'https://blog.example.com/feed.xml', { origin: 'user' });
    const pw = await addSource('pw', 'https://pw.example.com/feed', { paywall: 'full' });
    const okUrl = 'https://blog.example.com/posts/ok';
    const noUrl = 'https://blog.example.com/private/no';
    const pwUrl = 'https://pw.example.com/2027/locked';
    const mk = async (sourceId: string, url: string) => {
      const i = await addItem(sourceId, url, { title: url, origin: 'user' });
      await db.insert(submissions).values({ rawUrl: url, normalizedUrl: url, kind: 'article', status: 'ingested', itemId: i.id });
      return i;
    };
    const ok = await mk(blog.id, okUrl);
    const no = await mk(blog.id, noUrl);
    const locked = await mk(pw.id, pwUrl);
    const { fetcher, requests } = fakeFetcher({
      'https://blog.example.com/robots.txt': robots('User-agent: *\nDisallow: /private/\n'),
      [okUrl]: html(articlePage('A real title')),
    });
    const ctx = await newRun(fetcher);
    await extractPending(ctx);

    expect((await itemRow(ok.id)).title).toBe('A real title');
    const sub = async (itemId: string) => (await db.select().from(submissions).where(eq(submissions.itemId, itemId)))[0]!;
    expect(await sub(ok.id)).toMatchObject({ status: 'ingested' });
    expect(await sub(no.id)).toMatchObject({ status: 'rejected', reason: 'robots.txt disallows' });
    expect(await sub(locked.id)).toMatchObject({ status: 'rejected', reason: 'paywalled, link only' });
    expect((await itemRow(no.id)).status).toBe('skipped');
    expect(requests.some((q) => q.url === pwUrl)).toBe(false);
  });

  it('in a chunk each article is requested at most once, and a robots-disallowed article never', async () => {
    const blog = await addSource('blog', 'https://blog.example.com/feed.xml');
    const closed = await addSource('closed', 'https://closed.example.com/feed');
    const walled = await addSource('walled', 'https://walled.example.com/feed');
    const urls = {
      a: 'https://blog.example.com/posts/a',
      b: 'https://blog.example.com/posts/b',
      priv: 'https://blog.example.com/private/x',
      closed: 'https://closed.example.com/p1',
      walled: 'https://walled.example.com/p1',
    };
    for (const [src, u] of [[blog, urls.priv], [blog, urls.a], [blog, urls.b], [closed, urls.closed], [walled, urls.walled]] as const) {
      await addItem(src.id, u, { text: long('feedfull') + u });
    }
    const { fetcher, requests } = fakeFetcher({
      'https://blog.example.com/robots.txt': robots('User-agent: *\nDisallow: /private/\n'),
      'https://closed.example.com/robots.txt': robots('User-agent: PMDoomscroller\nDisallow: /\n'),
      'https://walled.example.com/robots.txt': robots('User-agent: *\nAllow: /\n'),
      [urls.a]: html(articlePage('A'), { 'x-frame-options': 'DENY' }),
      [urls.b]: html(articlePage('B'), { 'x-frame-options': 'DENY' }),
      [urls.walled]: () => new Response('no', { status: 403 }),
    });
    const ctx = await newRun(fetcher);
    await extractPending(ctx);
    const hits = (u: string) => requests.filter((q) => q.url === u).length;
    expect(hits(urls.a)).toBe(1);
    expect(hits(urls.b)).toBe(1);
    expect(hits(urls.walled)).toBe(1);
    expect(hits(urls.priv)).toBe(0);
    expect(hits(urls.closed)).toBe(0);
    expect((await sourceRow(blog.id)).embedPolicy).toBe('reader');
    expect((await sourceRow(closed.id)).embedPolicy).toBe('external');
    expect((await sourceRow(walled.id)).embedPolicy).toBe('external');
    for (const u of [urls.priv, urls.closed, urls.walled]) {
      const [row] = await db.select().from(items).where(eq(items.normalizedUrl, u));
      expect(row, u).toMatchObject({ extractMode: 'none', text: null });
    }
  });

  it('a database error on one item is logged; the item is marked none and the chunk carries on', async () => {
    const blog = await addSource('blog', 'https://blog.example.com/feed.xml');
    const bad = await addItem(blog.id, 'https://blog.example.com/posts/bad');
    const good = await addItem(blog.id, 'https://blog.example.com/posts/good');
    const { fetcher } = fakeFetcher({
      'https://blog.example.com/robots.txt': robots('User-agent: *\nAllow: /\n'),
      [bad.url]: html(articlePage('Bad')),
      [good.url]: html(articlePage('Good')),
    });
    const ctx = await newRun(fetcher);
    // Postgres rejects NUL bytes in text, so writing this item's text fails.
    const defuddle = async (doc: Document) =>
      doc.URL.endsWith('/bad') ? { html: `<p>${ARTICLE_BODY}\u0000</p>` } : { html: `<p>${ARTICLE_BODY} good</p>` };
    expect(await extractPending(ctx, { defuddle })).toEqual({ done: 2, remaining: 0 });
    expect(await itemRow(bad.id)).toMatchObject({ extractMode: 'none', text: null });
    expect((await itemRow(good.id)).extractMode).toBe('page');
    const [run] = await db.select().from(runs).where(eq(runs.id, ctx.runId));
    expect(run!.log).toMatch(/posts\/bad: write failed/);
  });

  it('caps network work per call; the triaging step purges, extracts, stays triaging while items remain, then moves on', async () => {
    const blog = await addSource('blog', 'https://blog.example.com/feed.xml');
    const n = EXTRACT_NETWORK_PER_STEP + 2;
    const routes: Record<string, Handler> = { 'https://blog.example.com/robots.txt': robots('User-agent: *\nAllow: /\n') };
    for (let i = 0; i < n; i++) {
      await addItem(blog.id, `https://blog.example.com/posts/${i}`);
      routes[`https://blog.example.com/posts/${i}`] = html(articlePage(`Post ${i}`));
    }
    const expired = await addItem(blog.id, 'https://blog.example.com/old', {
      text: 'stale', textExpiresAt: new Date(SLOT.getTime() - 1), extractMode: 'page', status: 'triaged',
    });
    const { fetcher } = fakeFetcher(routes);
    const ctx = await newRun(fetcher);
    await db.update(runs).set({ status: 'triaging' }).where(eq(runs.id, ctx.runId));

    expect(await advanceRun(ctx, defaultSteps)).toBe('triaging');
    expect((await itemRow(expired.id)).text).toBeNull();
    // The articles are identical, so all but one dedupe; that one is triaged (no LLM script: it fails) and the step moves on.
    expect(await advanceRun(ctx, defaultSteps)).toBe('selecting');
    const rows = await db.select().from(items).where(eq(items.sourceId, blog.id));
    expect(rows.filter((r) => r.extractMode === null)).toHaveLength(0);
  });

  it('skips backfill items (items.backfill = true): the daily path never extracts them', async () => {
    const blog = await addSource('blog', 'https://blog.example.com/feed.xml');
    const bf = await addItem(blog.id, 'https://blog.example.com/posts/old', { status: 'new', backfill: true });
    const { fetcher, requests } = fakeFetcher({});
    const ctx = await newRun(fetcher);
    expect(await extractPending(ctx)).toEqual({ done: 0, remaining: 0 });
    expect(requests).toHaveLength(0);
    expect((await itemRow(bf.id)).extractMode).toBeNull();
  });
});

/** Database columns for an item's fingerprint (what dedupeItem would store). */
function dbPrint(text: string) {
  const f = fingerprint(text);
  return { contentHash: f.contentHash };
}
