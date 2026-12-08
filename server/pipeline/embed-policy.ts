// Embed policy per source (PRD R1 AC1, AC5, AC6; research/embedding-permissions.md §1.1, §4):
// can the in-app reader iframe the publisher (iframe, mode A), show our extracted text (reader,
// mode B), or only link out (external, mode C)? Cached on sources.embed_checked_at for 30 days.
import { eq } from 'drizzle-orm';
import { sources } from '../db/schema.js';
import type { RunCtx } from '../run.js';
import { safeFetch, UnsafeUrlError } from '../http.js';
import { FEED_UA } from '../ua.js';
import { platformOf } from './platform.js';
import { robotsAllows } from './robots.js';
import type { PageFetch } from './extract.js';

export type EmbedPolicy = 'iframe' | 'reader' | 'external';
type Source = typeof sources.$inferSelect;

export const EMBED_RECHECK_MS = 30 * 24 * 3_600_000;

/** The app's own origin, for CSP frame-ancestors (APP_ORIGIN, e.g. https://pm-doomscroller.vercel.app). */
const appOrigin = (): string => (process.env.APP_ORIGIN ?? '').replace(/\/+$/, '');

/**
 * EP §1.1: false when the response headers forbid framing by `ourOrigin`. CSP `frame-ancestors`
 * decides when present (it wins over X-Frame-Options in modern browsers); otherwise any
 * X-Frame-Options DENY / SAMEORIGIN / ALLOW-FROM (obsolete, treated as blocking) blocks.
 */
export function frameable(headers: Headers, ourOrigin = appOrigin()): boolean {
  const csp = headers.get('content-security-policy') ?? '';
  const fa = /(?:^|[;,])\s*frame-ancestors\s+([^;,]+)/i.exec(csp)?.[1];
  if (fa) {
    const srcs = fa.trim().split(/\s+/);
    if (srcs.includes("'none'")) return false;
    return srcs.some(
      (s) =>
        s === '*' ||
        (!!ourOrigin && s.replace(/\/+$/, '') === ourOrigin) ||
        (s === 'https:' && ourOrigin.startsWith('https://')) ||
        (s.startsWith('https://*.') && !!ourOrigin && ourOrigin.endsWith(s.slice('https://*'.length))),
    );
  }
  const xfo = headers.get('x-frame-options')?.toUpperCase() ?? '';
  return !(xfo.includes('DENY') || xfo.includes('SAMEORIGIN') || xfo.includes('ALLOW-FROM'));
}

/**
 * EP §4 as code. Platform defaults first (PRD R1 AC5), then the header check on `url`:
 *  - Stratechery, Medium and Medium-hosted → external (no request).
 *  - Substack → reader (reader view from RSS content:encoded only; the reader falls back to
 *    external for an item without text), external if fully paywalled. No request.
 *  - paywall `full` or tos_automation `restricted` → external (no request).
 *  - robots.txt disallows our UA for `url` → external, with no article request;
 *  - one GET of `url` with the honest UA through safeFetch (or `page`, the GET extraction already
 *    made): not 2xx (bot wall) → external; frameable and paywall `none` → iframe (paywalled sites
 *    never get iframes: the login is lost); otherwise reader (robots allows, the page returned 200).
 * Returns null when the check couldn't complete (network error, timeout) so the caller keeps the
 * stored value and retries next run.
 */
async function decide(ctx: RunCtx, url: string, source: Source, page?: PageFetch): Promise<EmbedPolicy | null> {
  const platform = platformOf(source, url);
  if (platform === 'stratechery' || platform === 'medium') return 'external';
  if (platform === 'substack') return source.paywall === 'full' ? 'external' : 'reader';
  if (source.paywall === 'full' || source.tosAutomation === 'restricted') return 'external';
  if (!(await robotsAllows(ctx, url))) return 'external';
  if (page === 'failed') return null; // extraction's GET didn't complete: don't request again this run
  let res: { status: number; headers: Headers };
  if (page) {
    res = page;
  } else {
    try {
      res = await safeFetch(url, {
        fetcher: ctx.fetcher,
        lookup: ctx.lookup,
        headers: { 'user-agent': FEED_UA, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' },
      });
    } catch (e) {
      if (e instanceof UnsafeUrlError) return 'external';
      await ctx.log(`embed check ${source.slug}: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }
  if (res.status < 200 || res.status >= 300) return 'external';
  if (frameable(res.headers) && source.paywall === 'none') return 'iframe';
  return 'reader';
}

/**
 * The source's embed policy, using `url` (one of its articles) for the header check; `page` is that
 * article's GET when extraction already made it (so it isn't requested twice). Returns the
 * stored value while embed_checked_at is under 30 days old; otherwise re-decides, stores
 * embed_policy and embed_checked_at, and returns it. A check that fails on the network keeps the
 * stored value (and the old timestamp, so the next run tries again).
 */
export async function checkEmbedPolicy(ctx: RunCtx, url: string, source: Source, page?: PageFetch): Promise<EmbedPolicy> {
  const stored = source.embedPolicy as EmbedPolicy;
  if (source.embedCheckedAt && ctx.now.getTime() - source.embedCheckedAt.getTime() < EMBED_RECHECK_MS) return stored;
  const policy = await decide(ctx, url, source, page);
  if (!policy) return stored;
  await ctx.db.update(sources).set({ embedPolicy: policy, embedCheckedAt: ctx.now }).where(eq(sources.id, source.id));
  return policy;
}
