// Types for tools/audit-worker.mjs (imported by tests/server/audit-worker.test.ts).
export interface AuditRun {
  code: number;
  stdout: string;
  stderr?: string;
}
export interface AuditIssueRow { storyId: string; slideIndex: number; size: string; kind: string; px: number; detail?: string }
export type Verdict =
  | { issues: AuditIssueRow[]; error?: undefined; renderError?: undefined }
  | { renderError: string; issues?: undefined; error?: undefined }
  | { error: string; issues?: undefined; renderError?: undefined };
export interface WorkerOutcome { published: string[]; failed: string[]; retrying: string[]; errors: string[] }
export const SIZES: string;
export const MAX_PER_RUN: number;
export const MAX_ISSUES: number;
export function exitCodeOf(out: WorkerOutcome): 0 | 1;
export function auditPageUrl(localUrl: string, id: string, token: string): string;
export function verdictOf(run: AuditRun): Verdict;
export function runAuditMjs(url: string, id: string): Promise<AuditRun>;
export function runWorker(o: {
  appUrl: string;
  secret: string;
  localUrl: string;
  max?: number;
  fetcher?: typeof fetch;
  audit?: (url: string, id: string) => Promise<AuditRun>;
  log?: (line: string) => void;
}): Promise<WorkerOutcome>;
