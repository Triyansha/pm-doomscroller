-- Reels (reverted 2026-12-21) had an applied 0013 adding short_jobs.kind; when reels return, renumber theirs and use ADD COLUMN IF NOT EXISTS.
CREATE TABLE "ask_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"question" text NOT NULL,
	"status" text DEFAULT 'finding' NOT NULL,
	"article" jsonb,
	"candidates" jsonb,
	"story_id" text,
	"reason" text,
	"usd" real DEFAULT 0 NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"lease_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
