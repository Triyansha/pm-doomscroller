// GET /api/audit/pending[?id=<storyId>]: stories waiting for the layout audit (TD §4.7 step 3).
// Bearer AUDIT_SECRET only (the audit worker and the page it opens in ?audit= mode); the owner
// cookie is not accepted. Returns { stories: Story[] } in a stable order (row id).
import { and, asc, eq, sql } from 'drizzle-orm';
import { requireAudit } from '../../server/auth.js';
import { stories } from '../../server/db/schema.js';
import { json, withDeps, type Deps } from '../../server/http.js';
import type { Story } from '../../shared/schema.js';

export interface AuditPendingResponse {
  stories: Story[];
}

export function makeAuditPending(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = requireAudit(req);
    if (auth !== true) return auth;
    const id = new URL(req.url).searchParams.get('id');
    const rows = await deps
      .getDb()
      .select({ json: stories.json })
      .from(stories)
      .where(and(eq(stories.status, 'pending_audit'), id ? eq(sql`${stories.json}->>'id'`, id) : undefined))
      .orderBy(asc(stories.id));
    const body: AuditPendingResponse = { stories: rows.map((r) => r.json) };
    return json(body);
  };
}

export const GET = makeAuditPending();
