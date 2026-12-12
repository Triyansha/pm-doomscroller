// Restores "finished" for stories that gained slides after a reader finished them (2026-12-12: the
// quiz upgrade, tools/requiz.ts, added a final round of callits before every closing slide, so every
// finished story lost its finish, the owner's Read marks and streak with it).
// For each reader and story: if every slide they have NOT done is one of the trailing callits just before
// the closing slide (the final round), add slide_done events for those, timed at the reader's last
// slide_done on that story, so the finish lands on the day it originally happened. Then re-fold the state.
//
//   npx tsx --env-file=.env.local tools/restore-finished.ts            dry run: counts only
//   npx tsx --env-file=.env.local tools/restore-finished.ts --yes      write the events and refresh state
//
// Prints counts and story ids only.
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { eq } from 'drizzle-orm';
import { getDb, type Db } from '../server/db/client.js';
import { stories, userEvents } from '../server/db/schema.js';
import { computeState, saveState } from '../server/state.js';

type Slides = { id: string; kind?: string }[];

/** The final round: the callits that run up to the closing slide. */
export function finalRound(slides: Slides): string[] {
  const out: string[] = [];
  for (let i = slides.length - 2; i >= 0 && slides[i]!.kind === 'callit'; i--) out.push(slides[i]!.id);
  return out;
}

/** Slide ids to mark done so the story counts as finished again, or [] when it should not. */
export function toRestore(slides: Slides, done: Set<string>): string[] {
  const missing = slides.filter((s) => !done.has(s.id)).map((s) => s.id);
  if (!missing.length) return [];
  const round = new Set(finalRound(slides));
  return missing.every((id) => round.has(id)) ? missing : [];
}

export async function restoreFinished(db: Db, write: boolean, log: (s: string) => void) {
  const all = await db.select({ json: stories.json }).from(stories);
  const facts = all.flatMap((r) => {
    const j = r.json as { id?: unknown; slides?: unknown };
    return typeof j?.id === 'string' && Array.isArray(j.slides) ? [{ id: j.id, slides: (j.slides as { id: string; kind: string }[]).map((x) => ({ id: x.id, kind: x.kind })) }] : [];
  });
  const slidesOf = new Map(facts.map((s) => [s.id, s.slides]));
  const rows = await db.select({ userId: userEvents.userId, storyId: userEvents.storyId, slideId: userEvents.slideId, ts: userEvents.ts }).from(userEvents).where(eq(userEvents.type, 'slide_done'));
  const by = new Map<string, { done: Set<string>; last: Date }>();
  for (const r of rows) {
    if (!r.storyId || !r.slideId) continue;
    const k = `${r.userId}\u0000${r.storyId}`;
    const v = by.get(k) ?? { done: new Set(), last: r.ts };
    v.done.add(r.slideId);
    if (r.ts > v.last) v.last = r.ts;
    by.set(k, v);
  }
  const users = new Set<string>();
  let storiesFixed = 0;
  let events = 0;
  for (const [k, v] of by) {
    const [userId, storyId] = k.split('\u0000') as [string, string];
    const slides = slidesOf.get(storyId);
    if (!slides) continue;
    const ids = toRestore(slides, v.done);
    if (!ids.length) continue;
    storiesFixed++;
    users.add(userId);
    events += ids.length;
    if (write)
      await db.insert(userEvents).values(
        ids.map((slideId) => ({ id: randomUUID(), userId, deviceId: 'restore-finished', type: 'slide_done', storyId, slideId, payload: { restored: true }, ts: v.last })),
      );
  }
  log(`restore-finished: ${storiesFixed} stories across ${users.size} reader(s), ${events} slide_done events ${write ? 'written' : 'to write (dry run)'}`);
  if (write)
    for (const u of users) {
      const st = await computeState(db, u, new Date());
      await saveState(db, u, st);
      log(`restore-finished: ${u === 'owner' ? 'owner' : 'a tester'} now has ${Object.keys(st.finished).length} finished, streak ${st.streak}`);
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  restoreFinished(getDb(), process.argv.includes('--yes'), (s) => console.log(s)).then(
    () => process.exit(0),
    (e) => {
      console.error(e);
      process.exit(1);
    },
  );
}
