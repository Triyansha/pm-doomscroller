import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { items, sources, stories, submissions } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import { listSubmissions, submitUrl } from '../../server/submit';
import VALID from '../fixtures/stories/valid.json';
import { makeSubmit } from '../../server/routes/submit';
import { makeSubmissions } from '../../server/routes/submissions';
import type { LookupFn } from '../../server/http';
import { fetchFeeds } from '../../server/pipeline/fetch';
import { startRun, makeRunCtx } from '../../server/run';
import { ownerCookieValue, OWNER_COOKIE } from '../../server/auth';
import { makeTestDb } from '../helpers/db';
import { fakeLlm } from '../helpers/fake-llm';

let db: Db;
beforeEach(async () => {
  db = await makeTestDb();
});

const PUBLIC = '93.184.216.34';
const lookup: LookupFn = async (host) => {
  if (host === 'localhost') return [{ address: '127.0.0.1', family: 4 }];
  if (host === 'internal.example.com') return [{ address: '10.1.2.3', family: 4 }];
  return [{ address: PUBLIC, family: 4 }];
};
type Handler = (req: Request) => Response | Promise<Response>;
function fakeFetcher(routes: Record<string, Handler>) {
  const requests: string[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    requests.push(req.url);
    const h = routes[req.url];
    if (!h) return new Response('not found', { status: 404 });
    return h(req);
  }) as typeof fetch;
  return { fetcher, requests };
}
const html = (body: string) => () => new Response(body, { status: 200, headers: { 'content-type': 'text/html' } });
const text = (body: string) => () => new Response(body, { status: 200, headers: { 'content-type': 'text/plain' } });
const NOW = new Date('2027-07-01T15:10:00Z');
const ctxOf = (routes: Record<string, Handler> = {}) => {
  const f = fakeFetcher(routes);
  return { ...f, ctx: { fetcher: f.fetcher, lookup, now: NOW } };
};
const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title>Acme Feed</title><link>https://acme.example.com/</link><item><title>One</title><link>https://acme.example.com/1</link></item></channel></rss>`;
const rss = () => new Response(RSS, { headers: { 'content-type': 'application/rss+xml' } });
const FEED_PAGE = `<html><head><title>Acme Product Blog</title><link rel="alternate" type="application/rss+xml" href="/feed.xml"></head><body></body></html>`;

describe('submitUrl', () => {
  it('invalid: not a link, and the log keeps the attempt', async () => {
    const { ctx } = ctxOf();
    const r = await submitUrl(db, ctx, 'ftp://x.com/a');
    expect(r.status).toBe('invalid');
    const [row] = await db.select().from(submissions).where(eq(submissions.id, r.id));
    expect(row!.status).toBe('invalid');
    expect(row!.rawUrl).toBe('ftp://x.com/a');
  });

  it('a normal article is queued as kind article, with the normalised url', async () => {
    const { ctx } = ctxOf({
      'https://blog.example.com/post-1': html('<html><body>hi</body></html>'),
      'https://blog.example.com/robots.txt': text('User-agent: *\nAllow: /'),
    });
    const r = await submitUrl(db, ctx, 'https://www.blog.example.com/post-1?utm_source=x#top');
    expect(r.status).toBe('queued');
    const [row] = await db.select().from(submissions).where(eq(submissions.id, r.id));
    expect(row).toMatchObject({ kind: 'article', status: 'queued', normalizedUrl: 'https://blog.example.com/post-1' });
  });

  it('same URL with utm params is duplicate', async () => {
    const { ctx } = ctxOf({
      'https://blog.example.com/post-1': html('<p>x</p>'),
      'https://blog.example.com/robots.txt': text(''),
    });
    expect((await submitUrl(db, ctx, 'https://blog.example.com/post-1')).status).toBe('queued');
    const again = await submitUrl(db, ctx, 'https://www.blog.example.com/post-1/?utm_campaign=a&fbclid=z');
    expect(again).toMatchObject({ status: 'duplicate', reason: 'Already in your registry' });
    // and an item already in the registry
    const [src] = await db.insert(sources).values({ slug: 's', name: 's', kind: 'publication' }).returning();
    await db.insert(items).values({ sourceId: src!.id, kind: 'article', url: 'https://x.com/a', normalizedUrl: 'https://x.com/a', title: 't', fetchedAt: NOW });
    expect((await submitUrl(db, ctx, 'https://x.com/a?ref=tw')).status).toBe('duplicate');
  });

  it('a URL with a feed is a publication and becomes an active source', async () => {
    const { ctx } = ctxOf({ 'https://acme.example.com/': html(FEED_PAGE), 'https://acme.example.com/feed.xml': rss });
    const r = await submitUrl(db, ctx, 'https://acme.example.com');
    expect(r.status).toBe('ingested');
    const [row] = await db.select().from(submissions).where(eq(submissions.id, r.id));
    expect(row!.kind).toBe('publication');
    const [src] = await db.select().from(sources).where(eq(sources.id, row!.sourceId!));
    expect(src).toMatchObject({ feedUrl: 'https://acme.example.com/feed.xml', active: true, origin: 'user', kind: 'publication', name: 'Acme Feed' });
    // the same publication again, by its feed or its homepage, is a duplicate
    expect((await submitUrl(db, ctx, 'https://acme.example.com/')).status).toBe('duplicate');
    expect((await submitUrl(db, ctx, 'https://acme.example.com/feed.xml?utm_source=x')).status).toBe('duplicate');
  });

  it('a page that advertises a feed on a private address is refused, and nothing is created', async () => {
    const page = `<html><head><link rel="alternate" type="application/rss+xml" href="https://internal.example.com/feed.xml"></head></html>`;
    const { ctx, requests } = ctxOf({ 'https://evil.example.com/': html(page) });
    const r = await submitUrl(db, ctx, 'https://evil.example.com/');
    expect(r.status).toBe('invalid');
    expect(requests).toEqual(['https://evil.example.com/']);
    expect(await db.select().from(sources)).toHaveLength(0);
  });

  it('an advertised feed that is not a feed leaves the link as a queued article', async () => {
    const { ctx } = ctxOf({
      'https://acme.example.com/': html(FEED_PAGE),
      'https://acme.example.com/feed.xml': html('<html>not a feed</html>'),
      'https://acme.example.com/robots.txt': text(''),
    });
    const r = await submitUrl(db, ctx, 'https://acme.example.com/');
    expect(r.status).toBe('queued');
    expect(await db.select().from(sources)).toHaveLength(0);
  });

  it('two concurrent pastes of the same URL leave exactly one queued row', async () => {
    const { ctx } = ctxOf({ 'https://blog.example.com/race': html('<p>x</p>'), 'https://blog.example.com/robots.txt': text('') });
    const rs = await Promise.all([submitUrl(db, ctx, 'https://blog.example.com/race'), submitUrl(db, ctx, 'https://www.blog.example.com/race?utm_source=a')]);
    expect(rs.map((r) => r.status).sort()).toEqual(['duplicate', 'queued']);
    const rows = await db.select().from(submissions).where(eq(submissions.status, 'queued'));
    expect(rows).toHaveLength(1);
  });

  it('two concurrent pastes of one publication leave one source', async () => {
    const { ctx } = ctxOf({ 'https://acme.example.com/': html(FEED_PAGE), 'https://acme.example.com/feed.xml': rss });
    const rs = await Promise.all([submitUrl(db, ctx, 'https://acme.example.com/'), submitUrl(db, ctx, 'https://acme.example.com')]);
    expect(rs.map((r) => r.status).sort()).toEqual(['duplicate', 'ingested']);
    expect(await db.select().from(sources)).toHaveLength(1);
  });

  it('a URL that is itself a feed is a publication', async () => {
    const { ctx } = ctxOf({
      'https://x.example.com/rss': () => new Response('<?xml version="1.0"?><rss version="2.0"><channel><title>X Feed</title></channel></rss>', { headers: { 'content-type': 'application/rss+xml' } }),
    });
    const r = await submitUrl(db, ctx, 'https://x.example.com/rss');
    expect(r.status).toBe('ingested');
    const [s] = await db.select().from(sources);
    expect(s!.feedUrl).toBe('https://x.example.com/rss');
  });

  it('an article page with a site feed link stays an article', async () => {
    const { ctx } = ctxOf({
      'https://acme.example.com/p/launch': html(FEED_PAGE),
      'https://acme.example.com/robots.txt': text(''),
    });
    expect((await submitUrl(db, ctx, 'https://acme.example.com/p/launch')).status).toBe('queued');
  });

  it('private-IP URL is invalid and never fetched', async () => {
    const { ctx, requests } = ctxOf();
    for (const u of ['http://localhost/admin', 'https://internal.example.com/x', 'http://169.254.169.254/latest', 'http://127.0.0.1:8080/']) {
      const r = await submitUrl(db, ctx, u);
      expect(r.status, u).toBe('invalid');
    }
    expect(requests).toEqual([]);
  });

  it('a redirect into a private address is invalid', async () => {
    const { ctx } = ctxOf({ 'https://short.example.com/a': () => new Response(null, { status: 302, headers: { location: 'http://localhost/secret' } }) });
    expect((await submitUrl(db, ctx, 'https://short.example.com/a')).status).toBe('invalid');
  });

  it('paywalled hosts are rejected "paywalled, link only"', async () => {
    const { ctx, requests } = ctxOf();
    const r = await submitUrl(db, ctx, 'https://stratechery.com/2027/some-post');
    expect(r).toMatchObject({ status: 'rejected', reason: 'paywalled, link only' });
    expect(requests).toEqual([]);
    await db.insert(sources).values({ slug: 'wsj', name: 'WSJ', kind: 'publisher', domain: 'wsj.com', paywall: 'full' });
    expect((await submitUrl(db, ctx, 'https://www.wsj.com/articles/a')).reason).toBe('paywalled, link only');
  });

  it('robots.txt disallow is rejected', async () => {
    const { ctx } = ctxOf({
      'https://closed.example.com/post': html('<p>x</p>'),
      'https://closed.example.com/robots.txt': text('User-agent: *\nDisallow: /'),
    });
    expect(await submitUrl(db, ctx, 'https://closed.example.com/post')).toMatchObject({ status: 'rejected', reason: 'robots.txt disallows' });
  });

  it('forbidden feeds are refused by platform rule', async () => {
    const { ctx } = ctxOf({ 'https://writer.substack.com/feed/private': () => new Response('<rss></rss>', { headers: { 'content-type': 'application/rss+xml' } }) });
    expect(await submitUrl(db, ctx, 'https://writer.substack.com/feed/private')).toMatchObject({ status: 'rejected', reason: 'refused by platform rule' });
    expect(await db.select().from(sources)).toHaveLength(0);
  });

  it('a site that cannot be reached still queues the article for the run to try', async () => {
    const { ctx } = ctxOf({
      'https://down.example.com/p': () => {
        throw new TypeError('fetch failed');
      },
    });
    expect((await submitUrl(db, ctx, 'https://down.example.com/p')).status).toBe('queued');
  });

  it('queued article is fetched first in the next run, and is selectable at the cutoff', async () => {
    const { ctx } = ctxOf({
      'https://blog.example.com/post-1': html('<p>x</p>'),
      'https://blog.example.com/robots.txt': text(''),
    });
    const r = await submitUrl(db, ctx, 'https://blog.example.com/post-1?utm_medium=z');
    const { runId } = (await startRun(db, 'cron', NOW))!;
    const rctx = makeRunCtx({ db, llm: fakeLlm({}), fetcher: ctx.fetcher, runId, now: NOW, lookup });
    await fetchFeeds(rctx, new Date('2027-06-24T15:10:00Z'));
    const [sub] = await db.select().from(submissions).where(eq(submissions.id, r.id));
    expect(sub!.status).toBe('ingested');
    expect(sub!.itemId).toBeTruthy();
    const [it] = await db.select().from(items).where(eq(items.id, sub!.itemId!));
    expect(it).toMatchObject({ normalizedUrl: 'https://blog.example.com/post-1', origin: 'user' });
  });
});

describe('api/submit and api/submissions', () => {
  const KEY = 'k';
  const authed = (url: string, init: RequestInit = {}) =>
    new Request(url, { ...init, headers: { cookie: `${OWNER_COOKIE}=${ownerCookieValue(KEY)}`, 'content-type': 'application/json' } });
  beforeEach(() => vi.stubEnv('OWNER_KEY', KEY));

  it('refuses an oversized body with 413 and a too-long URL with 400', async () => {
    const POST = makeSubmit({ getDb: () => db, lookup });
    expect((await POST(authed('http://x/api/submit', { method: 'POST', body: JSON.stringify({ url: 'https://a.example.com/' + 'x'.repeat(20_000) }) }))).status).toBe(413);
    expect((await POST(authed('http://x/api/submit', { method: 'POST', body: JSON.stringify({ url: 'https://a.example.com/' + 'x'.repeat(2100) }) }))).status).toBe(400);
  });

  it('requires the owner, validates the body, then logs', async () => {
    const f = fakeFetcher({ 'https://blog.example.com/a': html('x'), 'https://blog.example.com/robots.txt': text('') });
    const POST = makeSubmit({ getDb: () => db, fetcher: f.fetcher, lookup, now: () => NOW });
    const GET = makeSubmissions({ getDb: () => db });
    expect((await POST(new Request('http://x/api/submit', { method: 'POST', body: '{}' }))).status).toBe(401);
    expect((await POST(authed('http://x/api/submit', { method: 'POST', body: '{}' }))).status).toBe(400);
    const res = await POST(authed('http://x/api/submit', { method: 'POST', body: JSON.stringify({ url: 'https://blog.example.com/a' }) }));
    expect(await res.json()).toMatchObject({ status: 'queued' });
    const again = await POST(authed('http://x/api/submit', { method: 'POST', body: JSON.stringify({ url: 'https://blog.example.com/a?utm_source=q' }) }));
    expect(await again.json()).toMatchObject({ status: 'duplicate' });
    expect((await GET(new Request('http://x/api/submissions'))).status).toBe(401);
    const list = (await (await GET(authed('http://x/api/submissions'))).json()) as { submissions: { status: string; commitSha: string | null; reason: string | null }[] };
    expect(list.submissions.map((s) => s.status)).toEqual(['duplicate', 'queued']);
    expect(list.submissions[0]).toHaveProperty('commitSha', null);
  });
});

describe('stories from an added link', () => {
  const src = async (slug: string, feedUrl: string | null = null) =>
    (await db.insert(sources).values({ slug, name: slug, kind: 'publication', origin: 'user', feedUrl, homepageUrl: null } as never).returning({ id: sources.id }))[0]!.id;
  const item = async (sourceId: string, url: string, dupOf: string | null = null) =>
    (await db.insert(items).values({ sourceId, url, normalizedUrl: url, title: url, origin: 'user', kind: 'article', dupOf } as never).returning({ id: items.id }))[0]!.id;
  const story = async (itemId: string, id: string, status = 'published') =>
    db.insert(stories).values({ itemId, status, publishedAt: NOW, json: { ...structuredClone(VALID), id } as never });

  it('lists the published stories each link led to: article, duplicate of a stored article, publication, and a repeat paste', async () => {
    const pub = await src('user-acme', 'https://acme.example.com/feed.xml');
    const other = await src('user-other');
    const a1 = await item(other, 'https://other.example.com/a');
    const orig = await item(other, 'https://other.example.com/orig');
    const copy = await item(other, 'https://other.example.com/copy', orig);
    const p1 = await item(pub, 'https://acme.example.com/1');
    await story(a1, 'story-a');
    await story(orig, 'story-orig');
    await story(p1, 'story-pub');
    await story(p1, 'story-draft', 'draft');
    await db.insert(submissions).values([
      { rawUrl: 'https://other.example.com/a', normalizedUrl: 'https://other.example.com/a', kind: 'article', status: 'ingested', itemId: a1 },
      { rawUrl: 'https://other.example.com/copy', normalizedUrl: 'https://other.example.com/copy', kind: 'article', status: 'ingested', itemId: copy },
      { rawUrl: 'https://acme.example.com/feed.xml', normalizedUrl: 'https://acme.example.com/feed.xml', kind: 'publication', status: 'ingested', sourceId: pub },
      { rawUrl: 'https://acme.example.com/feed.xml?x', normalizedUrl: 'https://acme.example.com/feed.xml', kind: 'publication', status: 'duplicate' },
      { rawUrl: 'https://new.example.com/q', normalizedUrl: 'https://new.example.com/q', kind: 'article', status: 'queued' },
    ] as never);
    const rows = await listSubmissions(db);
    const by = (raw: string) => rows.find((r) => r.rawUrl === raw)!.stories.map((s) => s.id);
    expect(by('https://other.example.com/a')).toEqual(['story-a']);
    expect(by('https://other.example.com/copy')).toEqual(['story-orig']);
    expect(by('https://acme.example.com/feed.xml')).toEqual(['story-pub']);
    expect(by('https://acme.example.com/feed.xml?x')).toEqual(['story-pub']);
    expect(by('https://new.example.com/q')).toEqual([]);
    expect(rows.find((r) => r.rawUrl === 'https://other.example.com/a')!.stories[0]!.title).toBe(VALID.slides[0]!.h);
  });
});
