// Feed personalisation (TD §6): the score, the diversity pass, the reason line and per-skill stats.
// Pure functions of a UserState and story metadata, so the client ranks once per session and tests
// run without a browser.
import type { UserState } from './events.js';
import type { Competency, Story } from './schema.js';
import { COMPETENCY_LABEL } from './rules.js';

type RankStory = Pick<Story, 'id' | 'subjects' | 'competencies'> & { source: Pick<Story['source'], 'date'> };

const DAY_MS = 86_400_000;
/** A thin-skill story is placed at least once in every window of this many stories. */
export const THIN_EVERY = 5;
/** A competency needs this many answered calls before its accuracy can make it the thin skill. */
const MIN_CALLS = 3;

export type SkillStat = { finished: number; answered: number; correct: number; accuracy: number | null };

/** Finished-case count and call-it accuracy per competency (PRD G6). Calls on stories not in `stories` are not counted. */
export function skillStats(stories: Pick<Story, 'id' | 'competencies'>[], s: Pick<UserState, 'finished' | 'calls'>): Record<string, SkillStat> {
  const byId = new Map(stories.map((x) => [x.id, x]));
  const out: Record<string, SkillStat> = {};
  const stat = (c: string) => (out[c] ??= { finished: 0, answered: 0, correct: 0, accuracy: null });
  for (const id of Object.keys(s.finished)) for (const c of byId.get(id)?.competencies ?? []) stat(c).finished++;
  for (const [key, call] of Object.entries(s.calls)) {
    for (const c of byId.get(key.split('#')[0]!)?.competencies ?? []) {
      const t = stat(c);
      t.answered++;
      if (call.correct) t.correct++;
    }
  }
  for (const t of Object.values(out)) t.accuracy = t.answered ? t.correct / t.answered : null;
  return out;
}

/**
 * The thinnest skill: a competency with at least MIN_CALLS answered calls and the lowest accuracy
 * (when under 60%), else the competency with the lowest affinity. `pool` is the competencies to
 * choose among (the stories on offer); null when there is no signal at all yet.
 */
export function thinSkill(s: UserState, stories: Pick<Story, 'id' | 'competencies'>[], pool?: readonly string[]): string | null {
  const among = pool ?? [...new Set(stories.flatMap((x) => x.competencies))];
  if (!among.length) return null;
  const stats = skillStats(stories, s);
  const weak = among
    .filter((c) => (stats[c]?.answered ?? 0) >= MIN_CALLS && (stats[c]!.accuracy ?? 1) < 0.6)
    .sort((a, b) => stats[a]!.accuracy! - stats[b]!.accuracy!)[0];
  if (weak) return weak;
  if (!Object.keys(s.affinity.skill).length) return null;
  return [...among].sort((a, b) => (s.affinity.skill[a] || 0) - (s.affinity.skill[b] || 0) || (a < b ? -1 : 1))[0] ?? null;
}

function ageDays(st: RankStory, now: Date): number {
  const t = Date.parse(st.source.date);
  return Number.isNaN(t) ? Infinity : Math.max(0, (now.getTime() - t) / DAY_MS);
}

/** TD §6 score without the diversity pass. */
export function score(st: RankStory, s: UserState, now: Date, thin: string | null): number {
  let v = 0;
  if (s.doneSlides[st.id]?.length && !s.finished[st.id]) v += 50;
  if (!s.seenStories[st.id]) v += 20;
  if (s.finished[st.id]) v -= 40;
  for (const c of st.subjects) v += Math.min(10, s.affinity.company[c] || 0);
  for (const c of st.competencies) v += Math.min(6, (s.affinity.skill[c] || 0) * 0.5);
  if (thin && (st.competencies as string[]).includes(thin)) v += 4;
  v += 8 * Math.exp(-ageDays(st, now) / 14);
  return v;
}

const sameRun = (a: RankStory | undefined, b: RankStory | undefined) => !!a && !!b && a.subjects.some((c) => b.subjects.includes(c));

/**
 * Ranks stories by the TD §6 score, then applies two passes in one greedy walk: no more than
 * 2 consecutive stories about the same company, and a story that trains the thin
 * skill (not already finished) at least once in every THIN_EVERY. When a rule cannot be met (nothing
 * left that fits) the best remaining story is placed anyway.
 */
export function rank<T extends RankStory>(stories: T[], s: UserState, now: Date): T[] {
  const thin = thinSkill(s, stories);
  // PRD P1 AC3: the thin skill is the lowest affinity (or lowest call-it accuracy), and at least one
  // story in every 5 trains it.
  const isThin = (st: RankStory) => !!thin && (st.competencies as string[]).includes(thin) && !s.finished[st.id];
  const left = stories.map((st, i) => ({ st, v: score(st, s, now, thin) - i * 0.01 })).sort((a, b) => b.v - a.v).map((x) => x.st);
  const out: T[] = [];
  const breaksRun = (st: T) => {
    const a = out[out.length - 1];
    const b = out[out.length - 2];
    return sameRun(st, a) && sameRun(st, b) && a!.subjects.some((c) => st.subjects.includes(c) && b!.subjects.includes(c));
  };
  while (left.length) {
    const needThin = out.length >= THIN_EVERY - 1 && !out.slice(-(THIN_EVERY - 1)).some(isThin);
    const pick =
      (needThin ? left.findIndex((x) => isThin(x) && !breaksRun(x)) : -1) >= 0
        ? left.findIndex((x) => isThin(x) && !breaksRun(x))
        : left.findIndex((x) => !breaksRun(x));
    out.push(left.splice(pick >= 0 ? pick : 0, 1)[0]!);
  }
  return out;
}

/**
 * Feed order (owner, 2026-12-09): reverse chronological by the article's date, newest first.
 * Undated stories go last; ties keep their input order. Replaces the TD §6 score in the feed.
 */
export function newestFirst<T extends RankStory>(stories: T[]): T[] {
  const t = (st: RankStory) => {
    const v = Date.parse(st.source.date);
    return Number.isNaN(v) ? -Infinity : v;
  };
  return stories.map((st, i) => ({ st, i })).sort((a, b) => t(b.st) - t(a.st) || a.i - b.i).map((x) => x.st);
}

/**
 * Where stories that arrive after the feed was ranked go: ranked among themselves and placed right
 * after the story on screen, never above it. The existing order is never reshuffled. With no
 * current story they go to the end; with a current story that is not in the list (a private PDF
 * story shown above it) they go to the start.
 */
export function insertAfterCurrent<T extends RankStory>(order: T[], currentId: string | null, fresh: T[], _s?: UserState, _now?: Date): T[] {
  if (!fresh.length) return order;
  const have = new Set(order.map((x) => x.id));
  const add = newestFirst(fresh.filter((x) => !have.has(x.id)));
  // A current story that is not in `order` (a private PDF story, shown above it) anchors at the start.
  const at = currentId ? order.findIndex((x) => x.id === currentId) : -1;
  const i = at >= 0 ? at + 1 : currentId ? 0 : order.length;
  return [...order.slice(0, i), ...add, ...order.slice(i)];
}

/** One line for the Profile sheet saying why the feed leans the way it does. */
export function rankReason(s: UserState, stories: Pick<Story, 'id' | 'competencies'>[] = []): string {
  const thin = thinSkill(s, stories, stories.length ? undefined : (Object.keys(COMPETENCY_LABEL) as Competency[]));
  if (!thin) return 'Nothing to go on yet, so the newest stories come first. Read a few and the feed will start to lean.';
  const label = (COMPETENCY_LABEL as Record<string, string>)[thin]?.toLowerCase() ?? thin;
  const stats = skillStats(stories, s)[thin];
  if (stats && stats.answered >= MIN_CALLS && (stats.accuracy ?? 1) < 0.6)
    return `Your ${label} calls are landing less often than the rest, so expect more of it`;
  return `You've done little ${label} lately, so expect more of it`;
}
