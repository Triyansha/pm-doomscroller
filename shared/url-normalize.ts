// Kept apart from shared/url.ts so the client bundle doesn't pull in tldts (its public suffix list).
/** Canonical form of a link, used to key items and dedupe submissions. Null when it is not an http(s) URL. */
export function normalizeUrl(u: string): string | null {
  try {
    const url = new URL(u.trim());
    if (!/^https?:$/.test(url.protocol)) return null;
    url.hash = '';
    [...url.searchParams.keys()].forEach((k) => {
      if (/^(utm_|ref$|ref_|fbclid|gclid|mc_|s$|r$)/i.test(k)) url.searchParams.delete(k);
    });
    url.hostname = url.hostname.replace(/^www\./, '').toLowerCase();
    let out = url.toString();
    if (out.endsWith('/')) out = out.slice(0, -1);
    return out.replace(/^http:/, 'https:');
  } catch {
    return null;
  }
}

const URL_RE = /https?:\/\/[^\s<>"'`()[\]{}]+/g;
/** http(s) URLs in free text (Markdown included), trailing sentence punctuation removed. */
export function urlsIn(text: string | null | undefined): string[] {
  return (text?.match(URL_RE) ?? []).map((u) => u.replace(/[.,;:!?*_]+$/, ''));
}
