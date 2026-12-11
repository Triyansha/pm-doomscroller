// Digest newsletters (owner request 2026-12-09): for a roundup like TLDR, the stories are the articles
// it links to, not the issue itself. A digest source's feed lists one item per issue; instead of the
// issue, each new issue page is fetched and its picked articles become the candidates, each judged by
// triage on its own like any other article.
//
// TLDR marks its own picks with utm_source=tldr<edition> (tldrai, tldrproduct, ...); sponsors and
// TLDR's own pages use other tags or hosts, so the tag is the filter. Each pick's headline and blurb
// come from the issue; the article page itself is fetched later by the extract step.
import type { RunCtx } from '../run.js';
import { safeFetch } from '../http.js';
import { normalizeUrl } from '../../shared/url.js';
import { FEED_UA } from '../ua.js';
import { fingerprint, type ItemCandidate } from './dedupe.js';

/** Newest issues opened per digest feed per run; older ones were seen by earlier runs. */
export const DIGEST_ISSUES_PER_RUN = 2;
/** Most picks taken from one issue (a TLDR issue has ~10-18). */
export const DIGEST_LINKS_PER_ISSUE = 20;
/** Issues are dated by day at 00:00 UTC; the fetch window for a digest opens this much earlier. */
export const DIGEST_LOOKBACK_MS = 36 * 3_600_000;
const ISSUE_TIMEOUT_MS = 10_000;
const ISSUE_MAX_BYTES = 2 * 1024 * 1024;
const BLURB_CHARS = 300;
/** Hosts that are never a story: the digest's own pages and social posts. */
const SKIP_HOSTS = /(^|\.)(tldr\.tech|tldrnewsletter\.com|x\.com|twitter\.com|linkedin\.com|youtube\.com|youtu\.be)$/;

/** The tracking tag a digest feed marks its picks with, or null when the feed is not a digest. */
export function digestTag(feedUrl: string | null | undefined): string | null {
  if (!feedUrl) return null;
  const m = /^https:\/\/tldr\.tech\/api\/rss\/([a-z]+)\/?$/.exec(feedUrl.trim());
  return m ? `tldr${m[1]}` : null;
}

const decodeEntities = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
const plain = (html: string) => decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/** The URL without tracking parameters (utm_*), or null when it is not http(s). */
export function stripTracking(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  for (const k of [...u.searchParams.keys()]) if (k.toLowerCase().startsWith('utm_')) u.searchParams.delete(k);
  return u.toString();
}

export type DigestPick = { url: string; title: string; blurb: string | null };

/**
 * The picks in one issue page: each `<article>` whose first link carries utm_source=<tag>, is not a
 * sponsor, and is not on a skipped host. Titles lose TLDR's "(N minute read)" suffix. In page order,
 * deduplicated, at most DIGEST_LINKS_PER_ISSUE.
 */
export function parseDigestIssue(html: string, tag: string): DigestPick[] {
  const out: DigestPick[] = [];
  const seen = new Set<string>();
  for (const block of html.split(/<article\b/i).slice(1)) {
    const body = block.split(/<\/article>/i)[0] ?? '';
    const a = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(body);
    if (!a) continue;
    const href = decodeEntities(a[1]!);
    let u: URL;
    try {
      u = new URL(href);
    } catch {
      continue;
    }
    if (u.searchParams.get('utm_source') !== tag) continue;
    if (SKIP_HOSTS.test(u.hostname.replace(/^www\./, ''))) continue;
    const title = plain(a[2]!).replace(/\s*\((\d+\s+minute\s+read|GitHub Repo|Website)\)\s*$/i, '').trim();
    if (!title || /\bsponsor\b/i.test(title)) continue;
    const url = stripTracking(href);
    const key = url ? normalizeUrl(url) : null;
    if (!url || !key || seen.has(key)) continue;
    seen.add(key);
    const blurbHtml = /<div[^>]*class="[^"]*newsletter-html[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(body)?.[1];
    const blurb = blurbHtml ? plain(blurbHtml).slice(0, BLURB_CHARS) || null : null;
    out.push({ url, title, blurb });
    if (out.length >= DIGEST_LINKS_PER_ISSUE) break;
  }
  return out;
}

export type DigestDeps = Pick<RunCtx, 'fetcher' | 'lookup' | 'now'> & {
  /** The source id for a linked article (same rules as a submitted link; new ones are `discovered`). */
  sourceFor: (url: string) => Promise<string>;
  log?: (line: string) => Promise<void>;
};

/**
 * Turns a digest feed's issue candidates into candidates for the articles they link to. The newest
 * DIGEST_ISSUES_PER_RUN issues are opened; an issue page that fails to load is logged and skipped
 * (its picks come with the next run only if it is still among the newest). Each pick keeps the
 * issue's date as its published date.
 */
export async function expandDigest(d: DigestDeps, tag: string, issues: ItemCandidate[]): Promise<ItemCandidate[]> {
  const newest = [...issues].sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0)).slice(0, DIGEST_ISSUES_PER_RUN);
  const out: ItemCandidate[] = [];
  for (const issue of newest) {
    let html: string;
    try {
      const res = await safeFetch(issue.url, {
        headers: { 'user-agent': FEED_UA, accept: 'text/html' },
        fetcher: d.fetcher,
        lookup: d.lookup,
        timeoutMs: ISSUE_TIMEOUT_MS,
        maxBytes: ISSUE_MAX_BYTES,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      html = await res.text();
    } catch (e) {
      await d.log?.(`digest ${tag}: issue ${issue.url} not loaded: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    const picks = parseDigestIssue(html, tag);
    for (const p of picks) {
      const normalizedUrl = normalizeUrl(p.url);
      if (!normalizedUrl) continue;
      out.push({
        sourceId: await d.sourceFor(p.url),
        kind: 'article',
        companySlugs: [],
        url: p.url,
        normalizedUrl,
        title: p.title,
        author: null,
        publishedAt: issue.publishedAt ?? null,
        fetchedAt: d.now,
        excerpt: p.blurb,
        text: null,
        textExpiresAt: null,
        paywalled: false,
        origin: 'discovered',
        ...fingerprint(p.blurb),
      });
    }
    await d.log?.(`digest ${tag}: ${picks.length} picks from ${issue.url}`);
  }
  return out;
}
