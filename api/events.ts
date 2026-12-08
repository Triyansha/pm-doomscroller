// POST /api/events { events: UserEvent[] } (at most 200) -> { state: UserState }.
// Inserts with ON CONFLICT (id) DO NOTHING, so a resent batch is harmless, then re-folds the whole
// log and upserts the user_state cache.
import { z } from 'zod';
import { requireOwner } from '../server/auth.js';
import { error, json, withDeps, type Deps } from '../server/http.js';
import { MAX_BATCH, UserEventSchema, computeState, insertEvents, saveState } from '../server/state.js';

const BodySchema = z.object({ events: z.array(z.unknown()) });

export function makeEvents(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function POST(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return error(400, 'body must be JSON');
    }
    const body = BodySchema.safeParse(raw);
    if (!body.success) return error(400, 'body must be { events: UserEvent[] }');
    if (body.data.events.length > MAX_BATCH) return error(413, `at most ${MAX_BATCH} events per request`);
    const events = z.array(UserEventSchema).safeParse(body.data.events);
    if (!events.success) {
      const i = events.error.issues[0];
      return error(400, `invalid event at ${i.path.join('.')}: ${i.message}`);
    }
    const db = deps.getDb();
    await insertEvents(db, auth.userId, events.data);
    const state = await computeState(db, auth.userId, deps.now());
    await saveState(db, auth.userId, state);
    return json({ state });
  };
}

export const POST = makeEvents();
