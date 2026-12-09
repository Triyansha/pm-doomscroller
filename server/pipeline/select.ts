// Selection (TD §4.5): pick the items that become stories this run.
//
// Rules, in order:
//  1. Only `status = 'triaged'` items with a valid triage are eligible.
//  2. Score = rubric total (sum of six scores), +2 once when ANY of the item's competencies has no
//     published story in the last 30 days (Aced coverage loop). Not +2 per thin competency.
//  3. User submissions (an item referenced by `submissions.item_id`) scoring >= 10 (raw total) always
//     make the cut and go first. They count toward `decision.stories` but are never displaced by a
//     feed item, and they bypass the subject cap (while still using up slots for feed items). If they
//     alone exceed `decision.stories`, all are taken and the overflow is logged.
//  4. The rest by score, at most MAX_PER_SUBJECT per subject; an item uses one slot per subject it covers.
//  5. Chosen items get status 'selected' and selected_run_id = this run. Unchosen items stay 'triaged'.
//     A re-call for the same run returns the items it claimed (by selected_run_id, any status), in the original order (selected_rank).
import { and, asc, eq, gt, isNotNull, lte } from 'drizzle-orm';
import { items, stories, submissions } from '../db/schema.js';
import type { BudgetDecision } from '../budget.js';
import type { RunCtx } from '../run.js';
import { bumpCounts } from '../counts.js';
import { inWindow, type ItemWindow } from './window.js';
import { StoredTriageSchema, totalScore, type StoredTriage } from './triage.js';

export const MAX_PER_SUBJECT = 2;
export const THIN_BOOST = 2;
export const THIN_WINDOW_DAYS = 30;
export const SUBMISSION_MIN = 10;

type Cand = { id: string; total: number; score: number; subjects: string[]; submission: boolean; at: number };

/** `opts.window`: only items published in it are eligible (the backfill, one chunk at a time). */
export async function selectItems(ctx: RunCtx, decision: BudgetDecision, opts: { window?: ItemWindow } = {}): Promise<string[]> {
  if (!decision.generate || decision.stories <= 0) return [];
  const { db } = ctx;

  // Replay: anything this run already claimed, whatever its status is now (Task 17 advances it), in the original order.
  const mine = await db.select({ id: items.id }).from(items)
    .where(eq(items.selectedRunId, ctx.runId)).orderBy(asc(items.selectedRank), asc(items.id));
  if (mine.length) return mine.map((r) => r.id);

  const rank = (a: { id: string; score: number; at: number }, b: { id: string; score: number; at: number }) =>
    b.score - a.score || b.at - a.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const tri = (raw: unknown): StoredTriage | null => { const r = StoredTriageSchema.safeParse(raw); return r.success ? r.data : null; };

  const since = new Date(ctx.now.getTime() - THIN_WINDOW_DAYS * 86_400_000);
  const covered = new Set(
    (await db.select({ c: stories.competencies }).from(stories)
      .where(and(eq(stories.status, 'published'), isNotNull(stories.publishedAt), gt(stories.publishedAt, since), lte(stories.publishedAt, ctx.now))))
      .flatMap((r) => r.c),
  );
  const subs = new Set(
    (await db.select({ id: submissions.itemId }).from(submissions).where(isNotNull(submissions.itemId))).map((r) => r.id!),
  );

  const toCand = (r: { id: string; triage: unknown; publishedAt: Date | null; fetchedAt: Date }): Cand | null => {
    const t = tri(r.triage);
    if (!t) return null;
    const total = totalScore(t);
    const thin = t.competencies.some((c) => !covered.has(c));
    return {
      id: r.id, total, score: total + (thin ? THIN_BOOST : 0), subjects: [...new Set(t.subjects)],
      submission: subs.has(r.id), at: (r.publishedAt ?? r.fetchedAt).getTime(),
    };
  };

  const rows = await db.select({ id: items.id, triage: items.triage, publishedAt: items.publishedAt, fetchedAt: items.fetchedAt })
    .from(items).where(and(eq(items.status, 'triaged'), opts.window ? inWindow(opts.window) : eq(items.backfill, false)));
  const cands = rows.map(toCand).filter((c): c is Cand => !!c).sort(rank);

  const used = new Map<string, number>();
  const take = (c: Cand) => c.subjects.forEach((s) => used.set(s, (used.get(s) ?? 0) + 1));
  const picked: Cand[] = [];

  const must = cands.filter((c) => c.submission && c.total >= SUBMISSION_MIN);
  if (must.length > decision.stories) {
    await ctx.log(`select: submissions exceed budget (${must.length} > ${decision.stories}); taking all submissions, no feed items`);
  }
  for (const c of must) { picked.push(c); take(c); }
  for (const c of cands) {
    if (picked.length >= decision.stories) break;
    if (picked.includes(c)) continue;
    if (c.subjects.some((s) => (used.get(s) ?? 0) >= MAX_PER_SUBJECT)) continue;
    picked.push(c); take(c);
  }

  // Claim one by one; the status guard stops a concurrent run from taking or overwriting an item.
  const ids: string[] = [];
  for (const c of picked) {
    const got = await db.update(items).set({ status: 'selected', selectedRunId: ctx.runId, selectedRank: ids.length })
      .where(and(eq(items.id, c.id), eq(items.status, 'triaged'))).returning({ id: items.id });
    if (got.length) ids.push(c.id);
  }
  await bumpCounts(ctx, { selected: ids.length });
  await ctx.log(`select: ${ids.length} of ${decision.stories} (${must.length} submissions)`);
  return ids;
}
