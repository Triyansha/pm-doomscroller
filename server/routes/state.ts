// GET /api/state -> UserState, folded from the whole event log as of now (streak and affinity
// decay depend on the current day, so the user_state cache is not served as is).
import { requireUser } from '../auth.js';
import { json, withDeps, type Deps } from '../http.js';
import { computeState } from '../state.js';

export function makeState(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireUser(req, deps.getDb, deps.now());
    if (auth instanceof Response) return auth;
    return json(await computeState(deps.getDb(), auth.userId, deps.now()));
  };
}

export const GET = makeState();
