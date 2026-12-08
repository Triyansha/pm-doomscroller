// POST /api/audit/result: the layout audit's verdict on one pending story (TD §4.7 step 3, §4.8).
// Bearer AUDIT_SECRET only. Body is one of:
//   { id, issues } — the story was measured:
//     - no issues → `published`, published_at = now: the story is in the next GET /api/feed;
//     - any issue → `audit_failed`, never shown.
//   { id, error } — the renderer could not judge this story (a page error while rendering it):
//     audit_attempts + 1 and the story stays `pending_audit`; at MAX_AUDIT_ATTEMPTS it becomes
//     `audit_failed` with one `renderer-error` issue. The worker sends this only for story-specific
//     failures, never for infrastructure ones (tools/audit-worker.mjs).
// Either way the lint report is kept (warnings included) and the audit is appended to it as
// lint_report.audit = { at, issues }. Only a `pending_audit` row moves: an unknown id, or a story
// that is already published / failed, answers 404 and changes nothing.
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { requireAudit } from '../../server/auth.js';
import { bumpRunCounts } from '../../server/counts.js';
import { stories } from '../../server/db/schema.js';
import { error, json, withDeps, type Deps } from '../../server/http.js';

/** One row of `node tools/audit.mjs --json`. */
export const AuditIssueSchema = z.object({
  storyId: z.string().max(200),
  slideIndex: z.number().int(),
  size: z.string().max(40),
  kind: z.enum(['vertical', 'sideways', 'overlap', 'renderer-error']),
  px: z.number(),
  detail: z.string().max(500).optional(),
});
export type AuditIssue = z.infer<typeof AuditIssueSchema>;

/** Most issues one result may carry (the worker sends the first ones); more is a 400. */
export const MAX_AUDIT_ISSUES = 200;

/** Renderer errors after which a story stops being retried and becomes audit_failed. */
export const MAX_AUDIT_ATTEMPTS = 3;

const Id = z.string().min(1).max(200);
const BodySchema = z.union([
  z
    .object({ id: Id, issues: z.array(AuditIssueSchema).max(MAX_AUDIT_ISSUES) })
    .strict()
    .refine((b) => b.issues.every((i) => i.storyId === b.id), { message: 'every issue must belong to the story id' }),
  z.object({ id: Id, error: z.string().min(1).max(2000) }).strict(),
]);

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
    const body = parsed.data;
    const { id } = body;
    const now = deps.now();
    const where = and(eq(stories.status, 'pending_audit'), eq(sql`${stories.json}->>'id'`, id));
    if ('error' in body) {
      // One atomic update: count the attempt, and fail the story when this one reaches the cap.
      const capped = sql`${stories.auditAttempts} + 1 >= ${MAX_AUDIT_ATTEMPTS}`;
      const audit = { at: now.toISOString(), issues: [{ storyId: id, slideIndex: -1, size: '*', kind: 'renderer-error', px: 0, detail: body.error.slice(0, 500) }] };
      const [row] = await deps
        .getDb()
        .update(stories)
        .set({
          auditAttempts: sql`${stories.auditAttempts} + 1`,
          status: sql`case when ${capped} then 'audit_failed' else ${stories.status} end`,
          lintReport: sql`case when ${capped} then coalesce(${stories.lintReport}, '{}'::jsonb) || jsonb_build_object('audit', ${JSON.stringify(audit)}::jsonb) else ${stories.lintReport} end`,
        })
        .where(where)
        .returning({ status: stories.status, auditAttempts: stories.auditAttempts });
      if (!row) return error(404, 'no pending_audit story with that id');
      return json({ id, status: row.status, auditAttempts: row.auditAttempts });
    }
    const { issues } = body;
    const passed = issues.length === 0;
    const audit = { at: now.toISOString(), issues };
    // One transaction: the story's status change and its run's published count move together.
    const moved = await deps.getDb().transaction(async (tx) => {
      const rows = await tx
        .update(stories)
        .set({
          status: passed ? 'published' : 'audit_failed',
          ...(passed ? { publishedAt: now } : {}),
          lintReport: sql`coalesce(${stories.lintReport}, '{}'::jsonb) || jsonb_build_object('audit', ${JSON.stringify(audit)}::jsonb)`,
        })
        .where(where)
        .returning({ id: stories.id, runId: stories.runId });
      // The run that made this story counts it as published (counts.published, TD §12).
      if (passed && rows[0]?.runId) await bumpRunCounts(tx, rows[0].runId, { published: 1 });
      return rows;
    });
    if (!moved.length) return error(404, 'no pending_audit story with that id');
    return json({ id, status: passed ? 'published' : 'audit_failed' });
  };
}

export const POST = makeAuditResult();
