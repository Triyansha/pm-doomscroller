// Types for tools/audit-worker.mjs (imported by tests/server/audit-worker.test.ts).
export interface AuditRun {
  code: number;
  stdout: string;
  stderr?: string;
}
export type Verdict = { issues: { storyId: string; slideIndex: number; size: string; kind: string; px: number; detail?: string }[]; error?: undefined } | { error: string; issues?: undefined };
export const SIZES: string;
export const MAX_PER_RUN: number;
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
}): Promise<{ published: string[]; failed: string[]; errors: string[] }>;
