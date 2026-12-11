// GET /api/export -> every user event, oldest first, as a JSON download (M1 AC5).
import { requireUser } from '../auth.js';
import { json, withDeps, type Deps } from '../http.js';
import { loadEvents } from '../state.js';

export function makeExport(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireUser(req, deps.getDb, deps.now());
    if (auth instanceof Response) return auth;
    const events = await loadEvents(deps.getDb(), auth.userId);
    const now = deps.now();
    const filename = `pmds-events-${now.toISOString().slice(0, 10)}.json`;
    return json(
      { exportedAt: now.toISOString(), count: events.length, events },
      { headers: { 'content-disposition': `attachment; filename="${filename}"` } },
    );
  };
}

export const GET = makeExport();
