// Publish hand-off (TD §4.8): a story that passed schema + lint is written to `stories` as
// `pending_audit` with its Hallmark theme, lint report and generator_version. The Task 19 layout
// audit moves it to `published` (or `audit_failed`); /api/feed only ever shows `published`.
//
// Theme: a deterministic FNV-1a hash of the first subject over the slugs of
// prototype/src/data/hallmark-themes.json (file order), so a company keeps its look across stories.
// Adding or reordering themes in that file reshuffles the mapping for future stories only (the
// theme is stored on each row and in its JSON).
//
// Story ids: `stories.json->>'id'` must be unique. A generated id that another row already uses
// gets `-<first 6 hex of the item id>` (then `-2`, `-3`, ... in the unlikely event that collides
// too), so the same item always gets the same id.
import { and, eq, ne, or, isNull, sql } from 'drizzle-orm';
import THEMES from '../../prototype/src/data/hallmark-themes.json' with { type: 'json' };
import type { Db } from '../db/client.js';
import { items, stories } from '../db/schema.js';
import type { LintReport } from '../../shared/lint.js';
import type { Story } from '../../shared/schema.js';
import { balanceCallits } from '../../shared/callit.js';

export const THEME_SLUGS: readonly string[] = Object.keys(THEMES);

/** FNV-1a (32-bit) of the lower-cased subject, modulo the theme count. */
export function themeFor(subject: string): string {
  let h = 0x811c9dc5;
  for (const ch of subject.trim().toLowerCase()) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return THEME_SLUGS[h % THEME_SLUGS.length]!;
}

type ItemRow = typeof items.$inferSelect;
export type PersistMeta = { runId: string; generatorVersion: string };
export type StoryRowStatus = 'draft' | 'lint_failed' | 'pending_audit';

/** `id`, or a deterministic suffixed form of it when another item's story already uses it. */
export async function uniqueStoryId(db: Db, id: string, itemId: string): Promise<string> {
  const taken = async (cand: string) => {
    const [r] = await db
      .select({ id: stories.id })
      .from(stories)
      .where(and(sql`${stories.json}->>'id' = ${cand}`, or(isNull(stories.itemId), ne(stories.itemId, itemId))))
      .limit(1);
    return !!r;
  };
  if (!(await taken(id))) return id;
  const base = `${id}-${itemId.replace(/-/g, '').slice(0, 6)}`;
  let cand = base;
  for (let i = 2; await taken(cand); i++) cand = `${base}-${i}`;
  return cand;
}

/**
 * Upserts the story row for (item, run) on the unique index stories_item_run_uq. Several writes per
 * item are normal: a `draft` after a first failure, then the final `pending_audit` or `lint_failed`.
 * Returns the row id.
 */
export async function writeStoryRow(
  db: Db,
  itemId: string,
  json: unknown,
  o: { status: StoryRowStatus; report: unknown; attempts: number; theme?: string | null } & PersistMeta,
): Promise<string> {
  const s = json as Partial<Story>;
  const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const values = {
    json: json as Story,
    theme: o.theme ?? null,
    competencies: arr(s.competencies),
    subjects: arr(s.subjects),
    mentions: arr(s.mentions),
    status: o.status,
    generatorVersion: o.generatorVersion,
    lintReport: o.report,
    attempts: o.attempts,
  };
  const [row] = await db
    .insert(stories)
    .values({ ...values, itemId, runId: o.runId })
    .onConflictDoUpdate({ target: [stories.itemId, stories.runId], set: values })
    .returning({ id: stories.id });
  return row!.id;
}

/**
 * Writes a passing story as `pending_audit` with its theme, lint report and generator_version,
 * and marks the item `storied`. The story's JSON gets the assigned theme and a unique id.
 */
export async function persistCandidate(
  db: Db, item: ItemRow, story: Story, report: LintReport, attempts: number, meta: PersistMeta,
): Promise<string> {
  const theme = themeFor(story.subjects[0] ?? story.id);
  const id = await uniqueStoryId(db, story.id, item.id);
  // the quiz answers' order is fixed by id (shared/callit.ts), so the id must be final first
  const json: Story = balanceCallits({ ...story, id, theme });
  const rowId = await writeStoryRow(db, item.id, json, { status: 'pending_audit', report, attempts, theme, ...meta });
  await db.update(items).set({ status: 'storied' }).where(eq(items.id, item.id));
  return rowId;
}
