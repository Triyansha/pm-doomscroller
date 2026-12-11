// POST /api/events { events: UserEvent[] } (at most 200) -> { state: UserState, rejected: Rejected[] }.
// Each event is validated on its own; invalid ones are skipped and listed in `rejected`. A body
// that is not { events: [...] } is a 400; more than 200 events is a 413.
// Inserts with ON CONFLICT (id) DO NOTHING, so a resent batch is harmless, then re-folds the whole
// log and upserts the user_state cache.
import { z } from 'zod';
import { requireUser } from '../auth.js';
import { error, json, withDeps, type Deps } from '../http.js';
import type { UserEvent } from '../../shared/events.js';
import { MAX_BATCH, UserEventSchema, computeState, insertEvents, saveState } from '../state.js';

/** An event the server did not store; id is null when the item had no string id. */
export type Rejected = { id: string | null; reason: string };

const BodySchema = z.object({ events: z.array(z.unknown()) });

export function makeEvents(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function POST(req: Request): Promise<Response> {
    const auth = await requireUser(req, deps.getDb, deps.now());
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
    // each event on its own: one bad event never costs the rest of the batch
    const events: UserEvent[] = [];
    const rejected: Rejected[] = [];
    for (const item of body.data.events) {
      const r = UserEventSchema.safeParse(item);
      if (r.success) events.push(r.data);
      else {
        const i = r.error.issues[0];
        const id = item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string' ? (item as { id: string }).id : null;
        rejected.push({ id, reason: `${i.path.join('.') || 'event'}: ${i.message}` });
      }
    }
    const db = deps.getDb();
    await insertEvents(db, auth.userId, events);
    const state = await computeState(db, auth.userId, deps.now());
    await saveState(db, auth.userId, state);
    return json({ state, rejected });
  };
}

export const POST = makeEvents();
