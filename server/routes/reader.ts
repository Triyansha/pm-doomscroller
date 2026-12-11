// GET /api/reader?item=<items.id> | ?url=<story source.url>: owner-only reader view of an item
// (PRD R1 mode B; research/embedding-permissions.md §3-§4).
//
// Lookup: stories reference sources by URL, not item id, so `?url=` is accepted too. It is
// normalised with normalizeUrl (shared/url.ts: tracking params, fragment, www, trailing slash)
// and matched against items.normalized_url (unique). `item` wins when both are given.
//
// Policy, checked before the text: the item is served only when its source's embed_policy is
// `reader`. Otherwise 403 (the client falls back to opening the original in a new tab):
//  - Stratechery is link-out always (its ToS forbids automated collection), whatever the registry says.
//  - A Substack item that is paywalled (or from a fully paywalled source) held only the free
//    preview in its feed (EP §2.1), so it is external, not reader.
// 410 once items.text is null or text_expires_at has passed (the 30-day TTL).
// The text is sanitised on jsdom with DOMPurify; images are kept only when the source's
// image_reuse is press-kit or credit-only (TD §4.3). Cache-Control: private, no-store.
import { eq } from 'drizzle-orm';
import { requireUser } from '../auth.js';
import { items, sources } from '../db/schema.js';
import { error, json, withDeps, type Deps } from '../http.js';
import { platformOf } from '../pipeline/platform.js';
import { normalizeUrl } from '../../shared/url.js';

type Item = typeof items.$inferSelect;
type Source = typeof sources.$inferSelect;

/** Why an item may not be read in-app (client opens it externally), or null when it may. */
export function readerBlock(source: Source, item: Item): string | null {
  const platform = platformOf(source, item.url);
  if (item.origin === 'pdf' || item.kind === 'pdf' || source.origin === 'pdf' || source.visibility === 'private' || source.kind === 'private_pdf') return 'private pdf';
  if (platform === 'stratechery') return 'link-out only';
  if (source.embedPolicy !== 'reader') return 'source policy is not reader';
  if (platform === 'substack' && (item.paywalled || source.paywall === 'full')) return 'paywalled preview only';
  return null;
}

const IMAGE_OK = new Set(['press-kit', 'credit-only']);
const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const looksLikeHtml = (s: string) => /<\/?[a-z][a-z0-9]*(\s[^>]*)?>/i.test(s);

/** Plain extracted text becomes paragraphs; anything holding tags is treated as HTML. */
function toHtml(text: string): string {
  if (looksLikeHtml(text)) return text;
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
}

let purify: Promise<import('dompurify').DOMPurify> | undefined;
async function getPurify() {
  return (purify ??= (async () => {
    const [{ JSDOM }, { default: createDOMPurify }] = await Promise.all([import('jsdom'), import('dompurify')]);
    const p = createDOMPurify(new JSDOM('').window as unknown as Window & typeof globalThis);
    p.addHook('afterSanitizeAttributes', (node) => {
      if (node.tagName === 'IMG') node.setAttribute('referrerpolicy', 'no-referrer');
      if (node.tagName === 'A') {
        node.setAttribute('rel', 'noopener noreferrer');
        node.setAttribute('target', '_blank');
      }
    });
    return p;
  })());
}

/** Strips scripts, event handlers, iframes, forms and style; links open safely in a new tab. */
export async function sanitizeReaderHtml(text: string, allowImages: boolean): Promise<string> {
  const p = await getPurify();
  return p.sanitize(toHtml(text), {
    ALLOWED_TAGS: ['p', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'em', 'strong', 'b', 'i', 'a', 'hr', 'sup', 'sub', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'figure', 'figcaption', ...(allowImages ? ['img'] : [])],
    ALLOWED_ATTR: ['href', 'title', 'alt', 'referrerpolicy', ...(allowImages ? ['src'] : [])],
    ALLOW_DATA_ATTR: false,
    FORBID_ATTR: ['srcset', 'style'],
    ALLOWED_URI_REGEXP: /^https?:/i,
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function makeReader(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireUser(req, deps.getDb, deps.now());
    if (auth instanceof Response) return auth;
    const q = new URL(req.url).searchParams;
    const id = q.get('item');
    const url = q.get('url');
    if (!id && !url) return error(400, 'missing item or url');
    let where;
    if (id) {
      if (!UUID.test(id)) return error(404, 'item not found');
      where = eq(items.id, id);
    } else {
      const normalized = normalizeUrl(url!);
      if (!normalized) return error(404, 'item not found');
      where = eq(items.normalizedUrl, normalized);
    }
    const [row] = await deps.getDb().select({ item: items, source: sources }).from(items).innerJoin(sources, eq(items.sourceId, sources.id)).where(where).limit(1);
    if (!row) return error(404, 'item not found');
    const { item, source } = row;
    // the owner's private PDFs are never read by a beta tester
    if (auth.role === 'tester' && (source.visibility === 'private' || item.origin === 'pdf')) return error(404, 'item not found');

    if (readerBlock(source, item)) return error(403, 'external only');
    if (item.text === null || !item.textExpiresAt || item.textExpiresAt <= deps.now()) return error(410, 'text expired');

    const paywall = source.paywall === 'full' ? 'paid' : source.paywall === 'partial' || item.paywalled ? 'partial' : undefined;
    return json(
      {
        title: item.title,
        ...(item.author ? { author: item.author } : {}),
        publisher: source.name,
        date: item.publishedAt?.toISOString() ?? null,
        canonical: item.url,
        html: await sanitizeReaderHtml(item.text, IMAGE_OK.has(source.imageReuse)),
        ...(paywall ? { paywall } : {}),
      },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  };
}

export const GET = makeReader();
