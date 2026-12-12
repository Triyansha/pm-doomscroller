// POST /api/feedback { text, context? } -> { id }; GET /api/feedback?since=<iso> -> { items }.
// POST: the owner or a beta tester (stored with user_id); GET: owner only. Notes from the floating feedback button; reviewed with Claude at the end of the day
// and turned into docs/backlog.md entries.
import { and, desc, gt } from 'drizzle-orm';
import { z } from 'zod';
import { requireOwner, requireUser } from '../auth.js';
import { feedback } from '../db/schema.js';
import { error, json, withDeps, type Deps } from '../http.js';

export const MAX_FEEDBACK_CHARS = 4000;
const MAX_BODY_BYTES = 24 * 1024;
const ContextSchema = z
  .object({
    screen: z.string().max(40).optional(),
    storyId: z.string().max(80).optional(),
    slideId: z.string().max(80).optional(),
    slideIndex: z.number().int().min(0).max(999).optional(),
    theme: z.string().max(40).optional(),
    /** Company pages: the business-model section in view ("Money map"). */
    section: z.string().max(60).optional(),
  })
  .strip();
const BodySchema = z.object({ text: z.string().trim().min(1).max(MAX_FEEDBACK_CHARS), context: ContextSchema.optional() });

export function makeFeedback(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  async function POST(req: Request): Promise<Response> {
    const auth = await requireUser(req, deps.getDb, deps.now());
    if (auth instanceof Response) return auth;
    if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return error(413, 'request body too large');
    const raw = await req.text();
    if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return error(413, 'request body too large');
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return error(400, 'body must be JSON');
    }
    const body = BodySchema.safeParse(parsed);
    if (!body.success) return error(400, `body must be { text: 1-${MAX_FEEDBACK_CHARS} chars, context? }`);
    const [row] = await deps
      .getDb()
      .insert(feedback)
      .values({ text: body.data.text, context: body.data.context ?? null, createdAt: deps.now(), userId: auth.userId })
      .returning({ id: feedback.id });
    return json({ id: row!.id }, { status: 201 });
  }
  async function GET(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    const sinceRaw = new URL(req.url).searchParams.get('since');
    const since = sinceRaw ? new Date(sinceRaw) : null;
    if (since && Number.isNaN(since.getTime())) return error(400, 'since must be an ISO date');
    const rows = await deps
      .getDb()
      .select()
      .from(feedback)
      .where(and(since ? gt(feedback.createdAt, since) : undefined))
      .orderBy(desc(feedback.createdAt))
      .limit(500);
    return json({ items: rows });
  }
  return { POST, GET };
}

const h = makeFeedback();
export const POST = h.POST;
export const GET = h.GET;
