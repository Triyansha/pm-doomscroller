import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { runs, sources, submissions } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import { makeRunCtx } from '../../server/run';
import type { LookupFn } from '../../server/http';
import { ALPHASIGNAL_FEED, arxivHtml, paperLinkIn, queueDailyPapers, RESEARCH_PER_DAY } from '../../server/pipeline/research-feed';
import { makeTestDb } from '../helpers/db';
import { fakeLlm } from '../helpers/fake-llm';

const NOW = new Date('2027-07-01T15:10:00Z');
const lookup: LookupFn = async () => [{ address: '93.184.216.34', family: 4 }];
let db: Db;
let sourceId: string;

const feedXml = (slugs: string[]) => `<?xml version="1.0"?><rss version="2.0"><channel><title>AlphaSignal</title>${slugs
  .map((s) => `<item><title>${s}</title><link>https://alphasignal.ai/${s}?utm_source=rss</link></item>`).join('')}</channel></rss>`;
const page = (arxiv: string | null) => `<html><a href="/topic/llms">x</a>${arxiv ? `<a href="${arxiv}">Paper</a>` : '<a href="https://github.com/x/y">code</a>'}</html>`;

function fetcherFor(pages: Record<string, string>, feed: string): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const u = String(input instanceof Request ? input.url : input);
    if (u === ALPHASIGNAL_FEED) return new Response(feed, { status: 200, headers: { 'content-type': 'application/rss+xml' } });
    const key = Object.keys(pages).find((k) => u.startsWith(`https://alphasignal.ai/${k}`));
    return key ? new Response(pages[key], { status: 200, headers: { 'content-type': 'text/html' } }) : new Response('no', { status: 404 });
  }) as typeof fetch;
}

beforeEach(async () => {
  db = await makeTestDb();
  const [s] = await db.insert(sources).values({ slug: 'research-papers', name: 'Research papers', kind: 'publication', category: 'research-papers', active: false }).returning();
  sourceId = s!.id;
});

async function ctxWith(fetcher: typeof fetch, key = 'r1', now = NOW) {
  const [r] = await db.insert(runs).values({ runKey: key, trigger: 'manual', status: 'fetching', startedAt: now }).returning();
  return makeRunCtx({ db, llm: fakeLlm({}), fetcher, lookup, runId: r!.id, now });
}

describe('arXiv links', () => {
  it('abs, pdf and versioned links become the html (full text) page', () => {
    expect(arxivHtml('https://arxiv.org/abs/2612.25922v1?utm_source=alphasignal')).toBe('https://arxiv.org/html/2612.25922');
    expect(arxivHtml('https://arxiv.org/pdf/2607.13292')).toBe('https://arxiv.org/html/2607.13292');
    expect(arxivHtml('https://github.com/x/y')).toBeNull();
    expect(paperLinkIn(page('https://arxiv.org/abs/2612.00001v2'))).toBe('https://arxiv.org/html/2612.00001');
    expect(paperLinkIn(page(null))).toBeNull();
  });
});

describe('queueDailyPapers', () => {
  it('queues the newest papers, at most 5 a day, skipping news, non-arXiv papers and ones already queued', async () => {
    const slugs = ['news/a', 'paper/p1', 'paper/p2', 'model/m', 'paper/nogit', 'paper/p3', 'paper/p4', 'paper/p5', 'paper/p6', 'paper/p7'];
    const pages: Record<string, string> = { 'paper/nogit': page(null) };
    ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'].forEach((p, i) => (pages[`paper/${p}`] = page(`https://arxiv.org/abs/2612.1000${i}v1`)));
    await db.insert(submissions).values({ rawUrl: 'https://arxiv.org/html/2612.10001', normalizedUrl: 'https://arxiv.org/html/2612.10001', kind: 'article', status: 'ingested', sourceId, createdAt: new Date('2027-06-01') });
    const ctx = await ctxWith(fetcherFor(pages, feedXml(slugs)));
    expect(await queueDailyPapers(ctx)).toBe(RESEARCH_PER_DAY);
    const q = await db.select().from(submissions).where(eq(submissions.status, 'queued'));
    expect(q.map((s) => s.rawUrl).sort()).toEqual(['10000', '10002', '10003', '10004', '10005'].map((x) => `https://arxiv.org/html/2612.${x}`));
    expect(q.every((s) => s.sourceId === sourceId && s.kind === 'article')).toBe(true);
    // the evening run the same day adds nothing more
    expect(await queueDailyPapers(await ctxWith(fetcherFor(pages, feedXml(slugs)), 'r2', new Date(NOW.getTime() + 10 * 3_600_000)))).toBe(0);
  });
  it('a feed that fails is logged, never thrown', async () => {
    const ctx = await ctxWith((async () => new Response('down', { status: 503 })) as typeof fetch);
    expect(await queueDailyPapers(ctx)).toBe(0);
  });
});
