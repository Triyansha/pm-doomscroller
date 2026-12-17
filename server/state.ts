// The server side of sync: store user events, fold them into UserState, cache it in user_state.
// The event log is the truth; user_state is a cache any later fold can rebuild.
import { asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { materialize, type StoryFacts, type UserEvent, type UserState } from '../shared/events.js';
import type { Db } from './db/client.js';
import { stories, userEvents, userState } from './db/schema.js';

export const TZ = 'America/Los_Angeles';
export const MAX_BATCH = 200;

const EVENT_TYPES = [
  'seen',
  'slide_done',
  'bookmark',
  'call',
  'path_pick',
  'stance',
  'selfcheck',
  'dwell',
  'opened_external',
  'position',
  'submit_local',
] as const satisfies readonly UserEvent['type'][];

export const UserEventSchema = z
  .object({
    id: z.string().uuid(),
    deviceId: z.string().min(1).max(100),
    ts: z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'ts must be an ISO date'),
    type: z.enum(EVENT_TYPES),
    storyId: z.string().min(1).max(200).optional(),
    slideId: z.string().min(1).max(200).optional(),
    payload: z.record(z.unknown()).optional(),
  })
  .strip(); // unknown fields are dropped, not an error

export async function insertEvents(db: Db, userId: string, events: UserEvent[]): Promise<void> {
  if (!events.length) return;
  await db
    .insert(userEvents)
    .values(
      events.map((e) => ({
        id: e.id,
        userId,
        deviceId: e.deviceId,
        type: e.type,
        storyId: e.storyId ?? null,
        slideId: e.slideId ?? null,
        payload: e.payload ?? null,
        ts: new Date(e.ts),
      })),
    )
    .onConflictDoNothing({ target: userEvents.id });
}

/** Every event of a user, oldest first, in the shape the client sent (absent fields omitted). */
export async function loadEvents(db: Db, userId: string): Promise<UserEvent[]> {
  const rows = await db
    .select()
    .from(userEvents)
    .where(eq(userEvents.userId, userId))
    .orderBy(asc(userEvents.ts), asc(userEvents.id));
  return rows.map((r) => {
    const e: UserEvent = { id: r.id, deviceId: r.deviceId, ts: r.ts.toISOString(), type: r.type as UserEvent['type'] };
    if (r.storyId != null) e.storyId = r.storyId;
    if (r.slideId != null) e.slideId = r.slideId;
    if (r.payload != null) e.payload = r.payload as Record<string, unknown>;
    return e;
  });
}

/**
 * Every story row (any status: progress on a later-retired story still counts), as only the facts
 * materialize() and weeklyMetrics() read. Runs on every POST /api/events, GET /api/state and
 * GET /api/metrics, so it never selects the full story JSON.
 */
export async function loadStories(db: Db): Promise<StoryFacts[]> {
  const rows = await db
    .select({
      id: sql<string>`${stories.json}->>'id'`,
      subjects: sql<StoryFacts['subjects'] | null>`${stories.json}->'subjects'`,
      competencies: sql<StoryFacts['competencies'] | null>`${stories.json}->'competencies'`,
      slideIds: sql<string[] | null>`jsonb_path_query_array(${stories.json}, '$.slides[*].id')`,
      slideKinds: sql<string[] | null>`jsonb_path_query_array(${stories.json}, '$.slides[*].kind')`,
      shortIds: sql<string[] | null>`jsonb_path_query_array(${stories.json}, '$.short[*].id')`,
      shortKinds: sql<string[] | null>`jsonb_path_query_array(${stories.json}, '$.short[*].kind')`,
    })
    .from(stories);
  return rows.map((r) => ({
    id: r.id,
    subjects: r.subjects ?? [],
    competencies: r.competencies ?? [],
    slides: (r.slideIds ?? []).map((id, i) => ({ id, kind: r.slideKinds?.[i] })),
    ...(r.shortIds?.length ? { short: r.shortIds.map((id, i) => ({ id, kind: r.shortKinds?.[i] })) } : {}),
  }));
}

export async function computeState(db: Db, userId: string, now: Date): Promise<UserState> {
  const [events, list] = await Promise.all([loadEvents(db, userId), loadStories(db)]);
  return materialize(events, { tz: TZ, now, stories: list });
}

export async function saveState(db: Db, userId: string, st: UserState): Promise<void> {
  const values = {
    positionStory: st.position?.story ?? null,
    positionSlide: st.position?.slide ?? null,
    slidePos: st.slidePos,
    seen: st.seenStories,
    doneSlides: st.doneSlides,
    finished: st.finished,
    bookmarks: st.bookmarks,
    calls: st.calls,
    stances: st.stances,
    xp: st.xp,
    streak: st.streak,
    activeDays: st.activeDays,
    affinity: st.affinity,
    achievements: st.achievements,
    lastEventTs: st.lastEventTs ? new Date(st.lastEventTs) : null,
  };
  await db
    .insert(userState)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: userState.userId, set: values });
}
