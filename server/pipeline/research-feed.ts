// Research papers every day (owner, 2026-12-14 "a separate workstream of ingesting research papers",
// picking from credible signals such as AlphaSignal; 2026-12-21: "5 a day").
//
// At the first fetch step of a run, the newest papers on AlphaSignal (its RSS feed's /paper/ entries,
// newest first) are queued as submissions under the research-papers source, until RESEARCH_PER_DAY were
// queued in the last RESEARCH_WINDOW_MS (so the 8 a.m. run takes the day's papers and the 6 p.m. run only
// tops up). The link queued is the paper's own arXiv page, its HTML version (the full text, as for the
// hand-picked papers of 2026-12-15); a paper with no arXiv link is passed over. From there a paper is an
// ordinary research submission: triage never skips it and the story is an explainer (RESEARCH_BLOCK).
// select counts papers outside the run's story budget, so they never push news stories out.
// Never throws: a failure is logged and the run goes on without new papers.
import Parser from 'rss-parser';
import { and, count, eq, gte, or } from 'drizzle-orm';
import { items, sources, submissions } from '../db/schema.js';
import { safeFetch } from '../http.js';
import type { RunCtx } from '../run.js';
import { normalizeUrl } from '../../shared/url.js';
import { FEED_UA } from '../ua.js';

export const RESEARCH_PER_DAY = 5;
export const RESEARCH_WINDOW_MS = 20 * 3_600_000;
export const ALPHASIGNAL_FEED = 'https://alphasignal.ai/feed.xml';
export const RESEARCH_SOURCE_SLUG = 'research-papers';
/** Most AlphaSignal paper pages read per run. */
const MAX_PAGES = 10;

/** The HTML (full-text) arXiv URL for an arXiv abs, pdf or html link, else null. */
export function arxivHtml(href: string): string | null {
  const m = /^https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf|html)\/(\d{4}\.\d{4,5})(?:v\d+)?(?:[/?#.]|$)/i.exec(href.trim());
  return m ? `https://arxiv.org/html/${m[1]}` : null;
}

/** The first arXiv paper an AlphaSignal paper page links to, as its HTML URL. */
export function paperLinkIn(html: string): string | null {
  for (const m of html.matchAll(/href\s*=\s*"([^"]+)"/gi)) {
    const u = arxivHtml(m[1]!.replace(/&amp;/g, '&'));
    if (u) return u;
  }
  return null;
}

const parser = new Parser();

async function getText(ctx: RunCtx, url: string, accept: string): Promise<string> {
  const res = await safeFetch(url, { fetcher: ctx.fetcher, lookup: ctx.lookup, headers: { 'user-agent': FEED_UA, accept } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

/** Queues today's papers. Returns how many were queued. */
export async function queueDailyPapers(ctx: RunCtx): Promise<number> {
  try {
    const [src] = await ctx.db.select({ id: sources.id }).from(sources).where(eq(sources.slug, RESEARCH_SOURCE_SLUG));
    if (!src) return 0;
    const since = new Date(ctx.now.getTime() - RESEARCH_WINDOW_MS);
    const [{ n }] = await ctx.db.select({ n: count() }).from(submissions).where(and(eq(submissions.sourceId, src.id), gte(submissions.createdAt, since)));
    let want = RESEARCH_PER_DAY - Number(n);
    if (want <= 0) return 0;

    const feed = await parser.parseString(await getText(ctx, ALPHASIGNAL_FEED, 'application/rss+xml, application/xml;q=0.9, */*;q=0.5'));
    const pages = feed.items
      .map((it) => it.link ?? '')
      .filter((l) => /^https:\/\/alphasignal\.ai\/paper\//.test(l))
      .slice(0, MAX_PAGES);
    let queued = 0;
    for (const page of pages) {
      if (want <= 0) break;
      let link: string | null;
      try {
        link = paperLinkIn(await getText(ctx, page, 'text/html'));
      } catch (e) {
        await ctx.log(`research: ${page} unreadable (${e instanceof Error ? e.message : String(e)})`);
        continue;
      }
      const norm = link ? normalizeUrl(link) : null;
      if (!link || !norm) continue;
      const [item] = await ctx.db.select({ id: items.id }).from(items).where(eq(items.normalizedUrl, norm));
      if (item) continue;
      const [seen] = await ctx.db.select({ id: submissions.id }).from(submissions)
        .where(or(eq(submissions.normalizedUrl, norm), eq(submissions.rawUrl, link)));
      if (seen) continue;
      const got = await ctx.db.insert(submissions)
        .values({ rawUrl: link, normalizedUrl: norm, kind: 'article', status: 'queued', reason: 'Queued for the next run.', sourceId: src.id, createdAt: ctx.now })
        .onConflictDoNothing()
        .returning({ id: submissions.id });
      if (!got.length) continue;
      queued++;
      want--;
    }
    await ctx.log(`research: queued ${queued} paper(s) from AlphaSignal`);
    return queued;
  } catch (e) {
    await ctx.log(`research: no new papers this run (${e instanceof Error ? e.message : String(e)})`);
    return 0;
  }
}
