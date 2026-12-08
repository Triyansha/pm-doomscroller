// Which publishing platform an item lives on (research/embedding-permissions.md §2). Pure: used by
// the fetch step (which feed text to keep), extraction and the embed policy.
import type { sources } from '../db/schema.js';
import { registrableDomain } from '../../shared/url.js';

export type Platform = 'substack' | 'medium' | 'stratechery' | 'company';
type Source = typeof sources.$inferSelect;
export type SourceHosts = Pick<Source, 'feedUrl' | 'domain' | 'homepageUrl'>;

/** Medium-hosted publications on their own domain that the URL shape alone may not reveal (library, 2026-12). */
export const KNOWN_MEDIUM_HOSTS = new Set(['netflixtechblog.com', 'booking.ai', 'eng.lyft.com']);

const hostOf = (u: string | null | undefined): string | null => {
  if (!u) return null;
  try {
    return new URL(u.includes('://') ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
};
const pathOf = (u: string | null | undefined): string | null => {
  if (!u) return null;
  try {
    return new URL(u).pathname;
  } catch {
    return null;
  }
};

/**
 * The platform whose terms govern an item (TD §4.3, EP §2). Checked in this order, on the item
 * URL's host and the source's feed, homepage and domain hosts:
 *  1. `stratechery`: registrable domain stratechery.com.
 *  2. `substack`: registrable domain substack.com (e.g. andrewchen.substack.com).
 *  3. `medium`: registrable domain medium.com, or a host in KNOWN_MEDIUM_HOSTS (netflixtechblog.com,
 *     booking.ai, eng.lyft.com).
 *  4. `substack` on a custom domain (lennysnewsletter.com): the post path is `/p/<slug>` (Substack's
 *     only post URL shape) and the source's feed is Substack's `/feed` (no trailing slash; WordPress
 *     uses `/feed/`) or the source has no feed (a pasted link).
 *  5. `medium` on a custom domain: feed at `/feed` and the post path ends in Medium's 12-hex post id
 *     (`/some-title-1a2b3c4d5e6f`).
 *  6. otherwise `company` (company blogs, newsrooms, independent sites).
 * The feed's `<generator>` element isn't stored, so it isn't used. When a guess is wrong it errs
 * towards substack/medium, which only means fewer requests (RSS-only), never more.
 */
export function platformOf(source: SourceHosts, url: string): Platform {
  const hosts = [hostOf(url), hostOf(source.feedUrl), hostOf(source.homepageUrl), hostOf(source.domain)].filter(
    (h): h is string => !!h,
  );
  const regs = new Set(hosts.map((h) => registrableDomain(`https://${h}`)));
  if (regs.has('stratechery.com')) return 'stratechery';
  if (regs.has('substack.com')) return 'substack';
  if (regs.has('medium.com') || hosts.some((h) => KNOWN_MEDIUM_HOSTS.has(h))) return 'medium';
  const feedPath = pathOf(source.feedUrl);
  const path = pathOf(url) ?? '';
  if (/^\/p\/[^/]+\/?$/.test(path) && (feedPath === null || feedPath === '/feed')) return 'substack';
  if (feedPath === '/feed' && /-[0-9a-f]{12}\/?$/.test(path)) return 'medium';
  return 'company';
}
