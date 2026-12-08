// POST /api/pdf/jobs/:id/step: advances the PDF story job one state (server/pdf/job.ts) and
// answers { job }. Callers: the owner (cookie), or the job's own re-trigger with the
// CRON_SECRET bearer. While the job is still active it re-triggers itself in the background
// (waitUntil): at once after a state change, or every BATCH_POLL_MS while the writer's batch
// runs (for SELF_POLL_WINDOW_MS after the submit; then the app's poll and the cron take over).
import { requireCron, requireOwner } from '../../../../server/auth.js';
import { error, json } from '../../../../server/http.js';
import { withPdfDeps, type PdfDeps } from '../../../../server/pdf/deps.js';
import { getJob, isJobId, stepOrigin, jobViews, kickStep, nextKickDelay, pdfLlm, PdfJobNotFound, tryStepJob } from '../../../../server/pdf/job.js';
import { pdfJobs } from '../../../../server/db/schema.js';
import { eq } from 'drizzle-orm';
import type { Llm } from '../../../../server/llm.js';
import { safeErr } from '../../../../server/pdf/safe-err.js';

export function jobIdParam(req: Request): string {
  const url = new URL(req.url);
  const q = url.searchParams.get('id');
  if (q) return q;
  const m = url.pathname.match(/\/api\/pdf\/jobs\/([^/]+)\/step/);
  return m ? decodeURIComponent(m[1]!) : '';
}

export function makePdfStep(d: Partial<PdfDeps> = {}) {
  const deps = withPdfDeps(d);
  return async function POST(req: Request): Promise<Response> {
    if (requireCron(req) !== true) {
      const auth = await requireOwner(req);
      if (auth instanceof Response) return auth;
    }
    const id = jobIdParam(req);
    if (!isJobId(id)) return error(404, 'no such job');
    let llm: Llm;
    try {
      llm = pdfLlm(deps.getLlm);
    } catch (e) {
      return error(500, e instanceof Error ? e.message : String(e));
    }
    const db = deps.getDb();
    let executed: boolean;
    try {
      ({ executed } = await tryStepJob({ db, llm, now: deps.now(), log: deps.log }, id));
    } catch (e) {
      if (e instanceof PdfJobNotFound) return error(404, 'no such job');
      console.error(`POST step ${id}: ${safeErr(e)}`);
      return error(500, 'step failed; it will be retried');
    }
    const job = await getJob(db, id);
    if (!job) return error(404, 'no such job');
    // Only the call that did the work re-triggers; a call that found the lease held leaves it to the holder.
    const delay = executed ? nextKickDelay(job, deps.now()) : null;
    if (delay !== null) kickStep(deps, stepOrigin(req), id, delay);
    const [view] = await jobViews(db, eq(pdfJobs.id, id));
    return json({ job: view });
  };
}

export const POST = makePdfStep();
