// Selection (TD §4.5): pick the items that become stories this run.
//
// Rules, in order:
//  1. Only `status = 'triaged'` items with a valid triage are eligible.
//  2. Score = rubric total (sum of six scores), +2 once when ANY of the item's competencies has no
//     published story in the last 30 days (Aced coverage loop). Not +2 per thin competency.
//  3. User submissions (an item referenced by `submissions.item_id`) always make the cut, whatever
//     they score (owner rule 2026-12-13: every link the owner adds is ingested), and go first. They count toward `decision.stories` but are never displaced by a
//     feed item, and they bypass the subject cap (while still using up slots for feed items). If they
//     alone exceed `decision.stories`, all are taken and the overflow is logged.
//  4. The rest by score, at most MAX_PER_SUBJECT per subject; an item uses one slot per subject it covers.
//  4b. Freshness (owner, 2026-12-15: 2025 news is "not needed"): in the twice-daily run a feed item
//     published more than MAX_ITEM_AGE_DAYS before the run is not eligible. Submissions are exempt (rule 3),
//     undated items stay eligible (nothing to judge them by), and the backfill's explicit window is its own rule.
//  5. Chosen items get status 'selected' and selected_run_id = this run. Unchosen items stay 'triaged'.
//     A re-call for the same run returns the items it claimed (by selected_run_id, any status), in the original order (selected_rank).
import { and, asc, eq, gt, isNotNull, lte } from 'drizzle-orm';
import { items, sources, stories, submissions } from '../db/schema.js';
import { RESEARCH_CATEGORY } from '../../shared/research.js';
import type { BudgetDecision } from '../budget.js';
import type { RunCtx } from '../run.js';
import { bumpCounts } from '../counts.js';
import { inWindow, type ItemWindow } from './window.js';
import { StoredTriageSchema, totalScore, type StoredTriage } from './triage.js';

export const MAX_PER_SUBJECT = 2;
export const THIN_BOOST = 2;
export const THIN_WINDOW_DAYS = 30;
/** Oldest publication date, in days before the run, a feed item may have to be selected (no window). */
export const MAX_ITEM_AGE_DAYS = 60;

/** True when a feed item is too old for a twice-daily run. Undated items are never too old. */
export function tooOld(publishedAt: Date | null, now: Date, maxAgeDays = MAX_ITEM_AGE_DAYS): boolean {
  return !!publishedAt && publishedAt.getTime() < now.getTime() - maxAgeDays * 86_400_000;
}

type Cand = { id: string; total: number; score: number; subjects: string[]; submission: boolean; research: boolean; at: number };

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

  const researchSources = new Set(
    (await db.select({ id: sources.id }).from(sources).where(eq(sources.category, RESEARCH_CATEGORY))).map((r) => r.id),
  );

  const toCand = (r: { id: string; sourceId: string; triage: unknown; publishedAt: Date | null; fetchedAt: Date }): Cand | null => {
    const t = tri(r.triage);
    if (!t) return null;
    const total = totalScore(t);
    const thin = t.competencies.some((c) => !covered.has(c));
    return {
      id: r.id, total, score: total + (thin ? THIN_BOOST : 0), subjects: [...new Set(t.subjects)],
      submission: subs.has(r.id), research: researchSources.has(r.sourceId), at: (r.publishedAt ?? r.fetchedAt).getTime(),
    };
  };

  const rows = await db.select({ id: items.id, sourceId: items.sourceId, triage: items.triage, publishedAt: items.publishedAt, fetchedAt: items.fetchedAt })
    .from(items).where(and(eq(items.status, 'triaged'), opts.window ? inWindow(opts.window) : eq(items.backfill, false)));
  const fresh = opts.window ? rows : rows.filter((r) => subs.has(r.id) || !tooOld(r.publishedAt, ctx.now));
  if (fresh.length < rows.length) await ctx.log(`select: ${rows.length - fresh.length} triaged item(s) older than ${MAX_ITEM_AGE_DAYS} days left out`);
  const cands = fresh.map(toCand).filter((c): c is Cand => !!c).sort(rank);

  const used = new Map<string, number>();
  const take = (c: Cand) => c.subjects.forEach((s) => used.set(s, (used.get(s) ?? 0) + 1));
  const picked: Cand[] = [];

  const must = cands.filter((c) => c.submission);
  // research papers (research-feed.ts, owner 2026-12-21: 5 a day) are extra: they never use up the run's story slots
  const papers = must.filter((c) => c.research).length;
  if (must.length - papers > decision.stories) {
    await ctx.log(`select: submissions exceed budget (${must.length} > ${decision.stories}); taking all submissions, no feed items`);
  }
  for (const c of must) { picked.push(c); take(c); }
  for (const c of cands) {
    if (picked.length - papers >= decision.stories) break;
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
  await ctx.log(`select: ${ids.length} of ${decision.stories} (${must.length} submissions, ${papers} of them research papers, outside the budget)`);
  return ids;
}
