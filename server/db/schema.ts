import { sql } from 'drizzle-orm';
import {
  bigint, boolean, index, integer, jsonb, numeric, pgTable, real, text,
  timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';
import type { Story } from '../../shared/schema.js';

// Enum-like columns are plain text (not pg enums) so new values never need a migration.
// Allowed values are documented per column.
const ts = (name: string) => timestamp(name, { withTimezone: true });

export const sources = pgTable('sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  kind: text('kind').notNull(), // company | publication | publisher
  homepageUrl: text('homepage_url'),
  feedUrl: text('feed_url'),
  domain: text('domain'),
  companySlug: text('company_slug'),
  category: text('category'),
  paywall: text('paywall').notNull().default('none'), // none | partial | full
  embedPolicy: text('embed_policy').notNull().default('external'), // iframe | reader | external
  embedCheckedAt: ts('embed_checked_at'),
  tosUrl: text('tos_url'),
  tosAutomation: text('tos_automation').notNull().default('unknown'), // allowed | restricted | unknown
  imageReuse: text('image_reuse').notNull().default('unknown'), // press-kit | credit-only | no | unknown
  origin: text('origin').notNull().default('library'), // library | user | discovered | pdf
  visibility: text('visibility').notNull().default('public'), // public | private
  blobPath: text('blob_path'),
  libraryPath: text('library_path'),
  active: boolean('active').notNull().default(true),
  etag: text('etag'),
  lastModified: text('last_modified'),
  lastOkAt: ts('last_ok_at'),
  failStreak: integer('fail_streak').notNull().default(0),
}, (t) => [
  // one registry row per feed: a pasted publication that is already polled is a duplicate (Task 21)
  uniqueIndex('sources_feed_url_uq').on(t.feedUrl).where(sql`${t.feedUrl} is not null`),
]);

export const items = pgTable(
  'items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sourceId: uuid('source_id').notNull().references(() => sources.id),
    kind: text('kind').notNull(), // article | decision | coverage | pdf
    companySlugs: text('company_slugs').array().notNull().default(sql`'{}'::text[]`),
    url: text('url').notNull(),
    normalizedUrl: text('normalized_url').notNull().unique(),
    title: text('title').notNull(),
    author: text('author'),
    publishedAt: ts('published_at'),
    fetchedAt: ts('fetched_at').notNull().defaultNow(),
    contentHash: text('content_hash'),
    simhash: bigint('simhash', { mode: 'bigint' }),
    simhashB0: integer('simhash_b0'),
    simhashB1: integer('simhash_b1'),
    simhashB2: integer('simhash_b2'),
    simhashB3: integer('simhash_b3'),
    excerpt: text('excerpt'),
    text: text('text'), // nullable, 30-day TTL
    textExpiresAt: ts('text_expires_at'),
    /** How Task 14 extraction got the text: rss | page | none. Null until extraction has run (the pending marker). */
    extractMode: text('extract_mode'),
    paywalled: boolean('paywalled').notNull().default(false),
    origin: text('origin').notNull().default('library'),
    triage: jsonb('triage'),
    status: text('status').notNull().default('new'), // new | duplicate | near_duplicate | triaged | selected | skipped | storied
    dupOf: uuid('dup_of'),
    /** Set by the backfill (tools/backfill.ts) on every item in its date range: the twice-daily runs neither triage nor select these. */
    backfill: boolean('backfill').notNull().default(false),
    /** Run that picked this item (Task 16 selection). Null until selected; makes selection idempotent per run. */
    selectedRunId: uuid('selected_run_id'),
    /** Position within that run's selection (0 = first), so a replay returns the original order. */
    selectedRank: integer('selected_rank'),
  },
  (t) => [
    index('items_content_hash_idx').on(t.contentHash),
    index('items_simhash_b0_idx').on(t.simhashB0),
    index('items_simhash_b1_idx').on(t.simhashB1),
    index('items_simhash_b2_idx').on(t.simhashB2),
    index('items_simhash_b3_idx').on(t.simhashB3),
    index('items_published_at_idx').on(t.publishedAt),
  ],
);

export const runs = pgTable('runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  runKey: text('run_key').notNull().unique(),
  trigger: text('trigger').notNull(), // cron | qstash | app | manual
  status: text('status').notNull(),
  startedAt: ts('started_at').notNull().defaultNow(),
  finishedAt: ts('finished_at'),
  counts: jsonb('counts'),
  budget: jsonb('budget'),
  batchId: text('batch_id'),
  error: text('error'),
  log: text('log'),
  /** Step lease: set while one invocation executes a step (server/run.ts), cleared on the status write. */
  leaseUntil: ts('lease_until'),
});

export const stories = pgTable(
  'stories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    itemId: uuid('item_id').references(() => items.id),
    json: jsonb('json').$type<Story>().notNull(),
    theme: text('theme'),
    competencies: text('competencies').array().notNull().default(sql`'{}'::text[]`),
    subjects: text('subjects').array().notNull().default(sql`'{}'::text[]`),
    mentions: text('mentions').array().notNull().default(sql`'{}'::text[]`),
    status: text('status').notNull().default('draft'), // draft | lint_failed | pending_audit | audit_failed | published | retired
    generatorVersion: text('generator_version'),
    lintReport: jsonb('lint_report'),
    attempts: integer('attempts').notNull().default(0),
    /** Layout-audit runs that could not judge this story (renderer errors); 3 → audit_failed (Task 19). */
    auditAttempts: integer('audit_attempts').notNull().default(0),
    runId: uuid('run_id').references(() => runs.id),
    publishedAt: ts('published_at'),
    // embedding (pgvector) deferred to v1.1
  },
  (t) => [
    index('stories_subjects_gin').using('gin', t.subjects),
    index('stories_competencies_gin').using('gin', t.competencies),
    // One generated story per (item, run): the collect step's per-item progress marker (Task 18).
    uniqueIndex('stories_item_run_uq').on(t.itemId, t.runId),
  ],
);

export const userEvents = pgTable('user_events', {
  id: uuid('id').primaryKey(), // client UUID: resends are harmless
  userId: text('user_id').notNull().default('owner'),
  deviceId: text('device_id').notNull(),
  // seen | slide_done | bookmark | call | path_pick | stance | selfcheck | dwell | opened_external (text, extensible)
  type: text('type').notNull(),
  storyId: text('story_id'),
  slideId: text('slide_id'),
  payload: jsonb('payload'),
  ts: ts('ts').notNull(),
  receivedAt: ts('received_at').notNull().defaultNow(),
});

export const userState = pgTable('user_state', {
  userId: text('user_id').primaryKey(),
  positionStory: text('position_story'),
  positionSlide: integer('position_slide'),
  slidePos: jsonb('slide_pos'),
  seen: jsonb('seen'),
  doneSlides: jsonb('done_slides'),
  finished: jsonb('finished'),
  bookmarks: jsonb('bookmarks'),
  calls: jsonb('calls'),
  stances: jsonb('stances'),
  xp: integer('xp').notNull().default(0),
  streak: integer('streak').notNull().default(0),
  activeDays: jsonb('active_days'),
  affinity: jsonb('affinity'),
  achievements: jsonb('achievements'),
  lastEventTs: ts('last_event_ts'),
});

export const costLedger = pgTable('cost_ledger', {
  id: uuid('id').primaryKey().defaultRandom(),
  runId: uuid('run_id').references(() => runs.id),
  at: ts('at').notNull().defaultNow(),
  provider: text('provider').notNull(),
  model: text('model').notNull(),
  kind: text('kind').notNull(), // triage | story | retry | backfill | hosting | ask
  batch: boolean('batch').notNull().default(false),
  tokensIn: integer('tokens_in').notNull().default(0),
  tokensOut: integer('tokens_out').notNull().default(0),
  cacheRead: integer('cache_read').notNull().default(0),
  cacheWrite: integer('cache_write').notNull().default(0),
  usd: numeric('usd', { precision: 10, scale: 4 }).notNull(),
  priceVersion: text('price_version'),
  requestId: text('request_id'),
  /** The PDF story job this call was for (Task 24); pdf_jobs.usd is the sum of its rows. */
  pdfJobId: uuid('pdf_job_id').references(() => pdfJobs.id),
});

export const submissions = pgTable('submissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  rawUrl: text('raw_url'),
  normalizedUrl: text('normalized_url'),
  fileHash: text('file_hash'),
  kind: text('kind').notNull(), // article | publication | pdf
  status: text('status').notNull(), // queued | duplicate | invalid | ingested | rejected
  reason: text('reason'),
  sourceId: uuid('source_id').references(() => sources.id),
  itemId: uuid('item_id').references(() => items.id),
  commitSha: text('commit_sha'),
  createdAt: ts('created_at').notNull().defaultNow(),
  runId: uuid('run_id').references(() => runs.id),
}, (t) => [
  // a link can be live once: two concurrent pastes of the same URL leave one queued row (Task 21)
  uniqueIndex('submissions_live_url_uq').on(t.normalizedUrl).where(sql`${t.status} in ('queued', 'ingested')`),
]);

export const pdfJobs = pgTable(
  'pdf_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    fileHash: text('file_hash').notNull(),
    status: text('status').notNull().default('queued'), // queued | reading | writing | checking | ready | failed
    stepNote: text('step_note'),
    attempts: integer('attempts').notNull().default(0),
    leaseUntil: ts('lease_until'),
    storyId: uuid('story_id').references(() => stories.id),
    error: text('error'),
    usd: numeric('usd', { precision: 10, scale: 4 }).notNull().default('0'),
    /** The current writing pass's Message Batch (Task 24, server/pdf/job.ts). */
    batchId: text('batch_id'),
    /** Step state (server/pdf/job.ts JobMeta): plan, submit markers, batch result, lint report. */
    meta: jsonb('meta'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    // unique while active: a finished/failed job does not block a re-upload
    uniqueIndex('pdf_jobs_active_hash_uq').on(t.fileHash).where(sql`${t.status} NOT IN ('ready','failed')`),
  ],
);

/** In-app feedback notes from the floating feedback button (owner request 2026-12-09). */
export const feedback = pgTable('feedback', {
  id: uuid('id').primaryKey().defaultRandom(),
  text: text('text').notNull(),
  /** Where the owner was: { screen, storyId, slideId, slideIndex, theme } — all optional. */
  context: jsonb('context'),
  /** new | triaged | shipped | declined (docs/backlog.md tracks the decision). */
  status: text('status').notNull().default('new'),
  createdAt: ts('created_at').notNull().defaultNow(),
  /** Who sent it: 'owner' or 'tester:<uuid>'; null on notes from before beta testers. */
  userId: text('user_id'),
});

/** Beta testers (docs/superpowers/specs/2026-12-10-beta-invites-design.md): read-and-play users who
 *  sign in once by a personal invite link. Only sha256(token) is stored; the token is never kept. */
export const testers = pgTable('testers', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  createdAt: ts('created_at').notNull().defaultNow(),
  revokedAt: ts('revoked_at'),
  lastSeenAt: ts('last_seen_at'),
});

/** Short-version batches (owner, 2026-12-17: every new story gets a short version; server/short.ts).
 *  One row per Message Batch; storyIds are stories.id values. */
export const shortJobs = pgTable('short_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: text('batch_id').notNull(),
  storyIds: text('story_ids').array().notNull(),
  status: text('status').notNull().default('submitted'), // submitted | done | failed
  /** Step lease while one invocation applies the results. */
  leaseUntil: ts('lease_until'),
  written: integer('written').notNull().default(0),
  failed: integer('failed').notNull().default(0),
  createdAt: ts('created_at').notNull().defaultNow(),
  finishedAt: ts('finished_at'),
});

/** Owner-only "ask by voice" jobs (server/ask.ts): find an article for a question, then write a story from it. */
export type AskArticle = { url: string; title: string; publisher: string; date?: string };
export const askJobs = pgTable('ask_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  question: text('question').notNull(),
  status: text('status').notNull().default('finding'), // finding | writing | ready | failed
  article: jsonb('article').$type<AskArticle>(),
  candidates: jsonb('candidates').$type<AskArticle[]>(),
  /** Story json id once written. */
  storyId: text('story_id'),
  reason: text('reason'),
  usd: real('usd').notNull().default(0),
  attempts: integer('attempts').notNull().default(0),
  /** Claims of the current status (reset when it moves on); the 4th claim of one status fails the job. */
  claims: integer('claims').notNull().default(0),
  leaseUntil: ts('lease_until'),
  createdAt: ts('created_at').notNull().defaultNow(),
  finishedAt: ts('finished_at'),
});
