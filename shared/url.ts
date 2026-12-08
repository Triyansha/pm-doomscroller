import { getDomain } from 'tldts';

export { normalizeUrl, urlsIn } from './url-normalize.js';

/**
 * Registrable domain ("eTLD+1", public suffix list via tldts) of a URL, used to map a link to its
 * source: `https://blog.example.co.uk/x` → `example.co.uk`. Falls back to the bare host when the
 * host has no public suffix (localhost, an IP); "" when the input isn't a URL.
 */
export function registrableDomain(u: string): string {
  let host: string;
  try {
    host = new URL(u.trim()).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
  return getDomain(host) ?? host;
}
