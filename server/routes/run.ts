// GET /api/run: Vercel Cron, once in every UTC hour (vercel.json, 24 once-a-day entries for Hobby); the
// LA-hour guard in startRun (TD §3.1) starts a run only at LA 8 and 18, every other tick only resumes
// and collects (owner, 2026-12-30: retry batches that ended after the last slot tick waited half a day).
// Starts this slot's run (or resumes an unfinished earlier one), advances it one step at a time
// until it reaches `submitted` or the 240 s budget is spent, then collects any run whose batch
// has ended (TD §3.3). The DST twin starts nothing but still resumes and collects. Last, it steps
// any PDF story job left without a step (server/pdf/job.ts resumeJobs), so a job whose app was
// closed is never stranded.
import { requireCron } from '../auth.js';
import { error, json, withDeps, type Deps } from '../http.js';
import { eq } from 'drizzle-orm';
import { runs } from '../db/schema.js';
import type { Llm } from '../llm.js';
import { resumeJobs } from '../pdf/job.js';
import { shortTick } from '../short.js';
import {
  collectIfEnded, defaultSteps, makeRunCtx, resumableRun, startRun, tryAdvanceRun,
  type RunStatus, type StepRegistry,
} from '../run.js';

/** Stop starting new steps after this; leaves headroom under the 300 s function limit. */
export const RUN_BUDGET_MS = 240_000;
/** Skip the collect pass when less than ~100 s of the 300 s limit is left; the next tick or the feed does it. */
export const COLLECT_CUTOFF_MS = 200_000;
const STOP = new Set<RunStatus>(['submitted', 'collecting', 'done', 'failed']);

export function makeRun(d: Partial<Deps> = {}, steps: StepRegistry = defaultSteps) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = requireCron(req);
    if (auth !== true) return auth;
    // Resolve the model first: a run must never start that no step could advance.
    let llm: Llm;
    try {
      llm = deps.getLlm();
    } catch (e) {
      return error(500, e instanceof Error ? e.message : String(e));
    }
    const db = deps.getDb();
    const t0 = deps.now().getTime();
    const started = await startRun(db, 'cron', new Date(t0));
    const runId = started?.runId ?? (await resumableRun(db));
    let status: RunStatus | null = null;
    let n = 0;
    let busy = false;
    if (runId) {
      for (;;) {
        const ctx = makeRunCtx({ db, llm, fetcher: deps.fetcher, runId, now: deps.now(), waitUntil: deps.waitUntil });
        const r = await tryAdvanceRun(ctx, steps);
        status = r.status;
        n++;
        if (!r.executed) {
          // Another invocation holds the claim (or the run just finished): don't spin on it.
          if (!STOP.has(status)) {
            const [k] = await db.select({ key: runs.runKey }).from(runs).where(eq(runs.id, runId));
            console.log(`run ${k?.key ?? runId} busy elsewhere`);
            busy = true;
          }
          break;
        }
        if (STOP.has(status) || deps.now().getTime() - t0 >= RUN_BUDGET_MS) break;
      }
    }
    const now = deps.now();
    if (now.getTime() - t0 > COLLECT_CUTOFF_MS) {
      if (runId) await makeRunCtx({ db, llm, fetcher: deps.fetcher, runId, now }).log('collect deferred');
      else console.log('run: collect deferred');
      return json({ runId, started: !!started, status, steps: n, busy, collected: null, collectDeferred: true });
    }
    const collected = await collectIfEnded({ db, getLlm: () => llm, fetcher: deps.fetcher, now, steps, waitUntil: deps.waitUntil });
    await resumeJobs({ db, getLlm: () => llm, now: deps.now });
    await shortTick({ db, getLlm: () => llm, now: deps.now() });
    return json({ runId, started: !!started, status, steps: n, busy, collected });
  };
}

export const GET = makeRun();
