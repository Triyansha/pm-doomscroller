// GET /api/run: Vercel Cron, four UTC schedules (vercel.json), LA-hour guard in startRun (TD §3.1).
// Starts this slot's run (or resumes an unfinished earlier one), advances it one step at a time
// until it reaches `submitted` or the 240 s budget is spent, then collects any run whose batch
// has ended (TD §3.3). The DST twin starts nothing but still resumes and collects.
import { requireCron } from '../server/auth.js';
import { json, withDeps, type Deps } from '../server/http.js';
import {
  advanceRun, collectIfEnded, defaultSteps, makeRunCtx, resumableRun, startRun,
  type RunStatus, type StepRegistry,
} from '../server/run.js';

/** Stop starting new steps after this; leaves headroom under the 300 s function limit. */
export const RUN_BUDGET_MS = 240_000;
const STOP = new Set<RunStatus>(['submitted', 'collecting', 'done', 'failed']);

export function makeRun(d: Partial<Deps> = {}, steps: StepRegistry = defaultSteps) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = requireCron(req);
    if (auth !== true) return auth;
    const db = deps.getDb();
    const t0 = deps.now().getTime();
    const started = await startRun(db, 'cron', new Date(t0));
    const runId = started?.runId ?? (await resumableRun(db));
    let status: RunStatus | null = null;
    let n = 0;
    if (runId) {
      const llm = deps.getLlm();
      for (;;) {
        status = await advanceRun(makeRunCtx({ db, llm, fetcher: deps.fetcher, runId, now: deps.now() }), steps);
        n++;
        if (STOP.has(status) || deps.now().getTime() - t0 >= RUN_BUDGET_MS) break;
      }
    }
    const collected = await collectIfEnded({ db, getLlm: deps.getLlm, fetcher: deps.fetcher, now: deps.now(), steps });
    return json({ runId, started: !!started, status, steps: n, collected });
  };
}

export const GET = makeRun();
