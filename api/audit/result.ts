// POST /api/audit/result { id, issues }: the layout audit's verdict on one pending story
// (TD §4.7 step 3, §4.8). Bearer AUDIT_SECRET only.
//   - no issues → `published`, published_at = now: the story is in the next GET /api/feed;
//   - any issue → `audit_failed`, never shown.
// Either way the lint report is kept (warnings included) and the audit is appended to it as
// lint_report.audit = { at, issues }. Only a `pending_audit` row moves: an unknown id, or a story
// that is already published / failed, answers 404 and changes nothing.
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { requireAudit } from '../../server/auth.js';
import { stories } from '../../server/db/schema.js';
import { error, json, withDeps, type Deps } from '../../server/http.js';

/** One row of `node tools/audit.mjs --json`. */
export const AuditIssueSchema = z.object({
  storyId: z.string().max(200),
  slideIndex: z.number().int(),
  size: z.string().max(40),
  kind: z.string().min(1).max(40), // vertical | sideways | overlap (| no-stories)
  px: z.number(),
  detail: z.string().max(500).optional(),
});
export type AuditIssue = z.infer<typeof AuditIssueSchema>;

/** Kept per story: a story with more problems than this is failed on the first ones. */
export const MAX_AUDIT_ISSUES = 200;

const BodySchema = z.object({
  id: z.string().min(1).max(200),
  issues: z.array(AuditIssueSchema),
});

export function makeAuditResult(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function POST(req: Request): Promise<Response> {
    const auth = requireAudit(req);
    if (auth !== true) return auth;
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return error(400, 'body must be JSON');
    }
    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) return error(400, `invalid body: ${parsed.error.issues[0]?.message ?? 'bad shape'}`);
    const { id, issues } = parsed.data;
    const now = deps.now();
    const passed = issues.length === 0;
    const audit = { at: now.toISOString(), issues: issues.slice(0, MAX_AUDIT_ISSUES) };
    const moved = await deps
      .getDb()
      .update(stories)
      .set({
        status: passed ? 'published' : 'audit_failed',
        ...(passed ? { publishedAt: now } : {}),
        lintReport: sql`coalesce(${stories.lintReport}, '{}'::jsonb) || jsonb_build_object('audit', ${JSON.stringify(audit)}::jsonb)`,
      })
      .where(and(eq(stories.status, 'pending_audit'), eq(sql`${stories.json}->>'id'`, id)))
      .returning({ id: stories.id });
    if (!moved.length) return error(404, 'no pending_audit story with that id');
    return json({ id, status: passed ? 'published' : 'audit_failed' });
  };
}

export const POST = makeAuditResult();
