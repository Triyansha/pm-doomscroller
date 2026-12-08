ALTER TABLE "cost_ledger" ADD COLUMN "pdf_job_id" uuid;--> statement-breakpoint
ALTER TABLE "pdf_jobs" ADD COLUMN "batch_id" text;--> statement-breakpoint
ALTER TABLE "pdf_jobs" ADD COLUMN "meta" jsonb;--> statement-breakpoint
ALTER TABLE "cost_ledger" ADD CONSTRAINT "cost_ledger_pdf_job_id_pdf_jobs_id_fk" FOREIGN KEY ("pdf_job_id") REFERENCES "public"."pdf_jobs"("id") ON DELETE no action ON UPDATE no action;