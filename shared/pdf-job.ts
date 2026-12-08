// The PDF story job as the app sees it (Task 24 server, Task 25 client).
// GET /api/pdf → { jobs: PdfJobView[] } (latest job per file, newest first); the app polls it every
// 2.5 s while a job is active and shows the five-step tracker queued → reading → writing →
// checking → ready (or failed, with `error`). POST /api/pdf/jobs/:id/step → { job };
// POST /api/pdf/:hash/retry → { job }.

export const PDF_JOB_STATES = ['queued', 'reading', 'writing', 'checking', 'ready', 'failed'] as const;
export type PdfJobStatus = (typeof PDF_JOB_STATES)[number];
export const PDF_JOB_ACTIVE: readonly PdfJobStatus[] = ['queued', 'reading', 'writing', 'checking'];

export interface PdfJobView {
  id: string;
  hash: string;
  title: string;
  state: PdfJobStatus;
  /** One line for the tracker, e.g. "Writing your story (this can take a few minutes)". */
  note: string;
  createdAt: string;
  updatedAt: string;
  /** The published story's id (Story.id, e.g. "pdf-ab12cd34ef") once ready. */
  storyId?: string;
  slides?: number;
  /** Sum of this job's cost_ledger rows. */
  costUsd: number;
  /** Why it failed. */
  error?: string;
}
