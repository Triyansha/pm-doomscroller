// Audit mode (TD §4.7 step 3, Task 19): /?audit=<storyId>&token=<AUDIT_SECRET> renders that one
// pending_audit story and nothing else, so tools/audit.mjs can measure it before it is published.
//
// Token flow: AUDIT_SECRET is never in the bundle. It lives in the GitHub Actions secret; the audit
// worker (tools/audit-worker.mjs) puts it in the URL of the page its headless browser opens, and
// this page sends it as `Authorization: Bearer <token>` to /api/audit/pending (same origin: the
// worker's vite preview proxies /api to APP_URL). The token is dropped from the address bar before
// the story renders, so it never reaches a Referer header or the history.
//
// The page is read-only: StoreProvider readOnly records no events, never syncs, and the private-story
// poll is off, so an audit never writes owner events, XP or positions.
import type { Story } from './types';

export interface AuditRequest {
  id: string;
  token: string;
}

/** `{ id, token }` from `?audit=<id>&token=<t>`, or null when either is missing. */
export function auditRequest(search: string): AuditRequest | null {
  const q = new URLSearchParams(search);
  const id = q.get('audit');
  const token = q.get('token');
  return id && token ? { id, token } : null;
}

/** The same URL without its `token` parameter. */
export function withoutAuditToken(href: string): string {
  const u = new URL(href);
  u.searchParams.delete('token');
  return u.toString();
}

/** The pending story `id` from /api/audit/pending, or null (401, network error, not pending). Never throws. */
export async function fetchAuditStory(req: AuditRequest, fetcher: typeof fetch = fetch, timeoutMs = 15000): Promise<Story | null> {
  try {
    const r = await fetcher(`/api/audit/pending?id=${encodeURIComponent(req.id)}`, {
      headers: { authorization: `Bearer ${req.token}` },
      credentials: 'omit',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return null;
    const b = (await r.json()) as { stories?: Story[] };
    return b.stories?.find((s) => s.id === req.id) ?? null;
  } catch {
    return null;
  }
}
