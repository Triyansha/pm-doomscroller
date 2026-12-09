// GET /api/metrics -> WeeklyMetrics (shared/metrics.ts), folded from the whole event log as of now.
// The client holds only its outbox and the folded state, not the log, so the server computes these.
import { requireOwner } from '../auth.js';
import { json, withDeps, type Deps } from '../http.js';
import { TZ, loadEvents, loadStories } from '../state.js';
import { weeklyMetrics } from '../../shared/metrics.js';

export function makeMetrics(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    const db = deps.getDb();
    const [events, list] = await Promise.all([loadEvents(db, auth.userId), loadStories(db)]);
    return json(weeklyMetrics(events, deps.now(), TZ, list));
  };
}

export const GET = makeMetrics();
