CREATE TABLE "cost_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"kind" text NOT NULL,
	"batch" boolean DEFAULT false NOT NULL,
	"tokens_in" integer DEFAULT 0 NOT NULL,
	"tokens_out" integer DEFAULT 0 NOT NULL,
	"cache_read" integer DEFAULT 0 NOT NULL,
	"cache_write" integer DEFAULT 0 NOT NULL,
	"usd" numeric(10, 4) NOT NULL,
	"price_version" text,
	"request_id" text
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"company_slugs" text[] DEFAULT '{}'::text[] NOT NULL,
	"url" text NOT NULL,
	"normalized_url" text NOT NULL,
	"title" text NOT NULL,
	"author" text,
	"published_at" timestamp with time zone,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"content_hash" text,
	"simhash" bigint,
	"simhash_b0" smallint,
	"simhash_b1" smallint,
	"simhash_b2" smallint,
	"simhash_b3" smallint,
	"excerpt" text,
	"text" text,
	"text_expires_at" timestamp with time zone,
	"paywalled" boolean DEFAULT false NOT NULL,
	"origin" text DEFAULT 'library' NOT NULL,
	"triage" jsonb,
	"status" text DEFAULT 'new' NOT NULL,
	"dup_of" uuid,
	CONSTRAINT "items_normalized_url_unique" UNIQUE("normalized_url")
);
--> statement-breakpoint
CREATE TABLE "pdf_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"file_hash" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"step_note" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"lease_until" timestamp with time zone,
	"story_id" uuid,
	"error" text,
	"usd" numeric(10, 4) DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_key" text NOT NULL,
	"trigger" text NOT NULL,
	"status" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"counts" jsonb,
	"budget" jsonb,
	"batch_id" text,
	"error" text,
	"log" text,
	CONSTRAINT "runs_run_key_unique" UNIQUE("run_key")
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"homepage_url" text,
	"feed_url" text,
	"domain" text,
	"company_slug" text,
	"category" text,
	"paywall" text DEFAULT 'none' NOT NULL,
	"embed_policy" text DEFAULT 'external' NOT NULL,
	"embed_checked_at" timestamp with time zone,
	"tos_url" text,
	"tos_automation" text DEFAULT 'unknown' NOT NULL,
	"image_reuse" text DEFAULT 'unknown' NOT NULL,
	"origin" text DEFAULT 'library' NOT NULL,
	"visibility" text DEFAULT 'public' NOT NULL,
	"blob_path" text,
	"library_path" text,
	"active" boolean DEFAULT true NOT NULL,
	"etag" text,
	"last_modified" text,
	"last_ok_at" timestamp with time zone,
	"fail_streak" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "sources_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "stories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid,
	"json" jsonb NOT NULL,
	"theme" text,
	"competencies" text[] DEFAULT '{}'::text[] NOT NULL,
	"subjects" text[] DEFAULT '{}'::text[] NOT NULL,
	"mentions" text[] DEFAULT '{}'::text[] NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"generator_version" text,
	"lint_report" jsonb,
	"attempts" integer DEFAULT 0 NOT NULL,
	"run_id" uuid,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"raw_url" text,
	"normalized_url" text,
	"file_hash" text,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"reason" text,
	"source_id" uuid,
	"item_id" uuid,
	"commit_sha" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"run_id" uuid
);
--> statement-breakpoint
CREATE TABLE "user_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text DEFAULT 'owner' NOT NULL,
	"device_id" text NOT NULL,
	"type" text NOT NULL,
	"story_id" text,
	"slide_id" text,
	"payload" jsonb,
	"ts" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_state" (
	"user_id" text PRIMARY KEY NOT NULL,
	"position_story" text,
	"position_slide" integer,
	"slide_pos" jsonb,
	"seen" jsonb,
	"done_slides" jsonb,
	"finished" jsonb,
	"bookmarks" jsonb,
	"calls" jsonb,
	"stances" jsonb,
	"xp" integer DEFAULT 0 NOT NULL,
	"streak" integer DEFAULT 0 NOT NULL,
	"active_days" jsonb,
	"affinity" jsonb,
	"achievements" jsonb,
	"last_event_ts" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "cost_ledger" ADD CONSTRAINT "cost_ledger_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pdf_jobs" ADD CONSTRAINT "pdf_jobs_story_id_stories_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."stories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stories" ADD CONSTRAINT "stories_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stories" ADD CONSTRAINT "stories_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "items_content_hash_idx" ON "items" USING btree ("content_hash");--> statement-breakpoint
CREATE INDEX "items_simhash_b0_idx" ON "items" USING btree ("simhash_b0");--> statement-breakpoint
CREATE INDEX "items_simhash_b1_idx" ON "items" USING btree ("simhash_b1");--> statement-breakpoint
CREATE INDEX "items_simhash_b2_idx" ON "items" USING btree ("simhash_b2");--> statement-breakpoint
CREATE INDEX "items_simhash_b3_idx" ON "items" USING btree ("simhash_b3");--> statement-breakpoint
CREATE INDEX "items_published_at_idx" ON "items" USING btree ("published_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pdf_jobs_active_hash_uq" ON "pdf_jobs" USING btree ("file_hash") WHERE "pdf_jobs"."status" NOT IN ('ready','failed');--> statement-breakpoint
CREATE INDEX "stories_subjects_gin" ON "stories" USING gin ("subjects");--> statement-breakpoint
CREATE INDEX "stories_competencies_gin" ON "stories" USING gin ("competencies");