// Kicks the layout-audit worker (.github/workflows/audit-worker.yml, TD §4.7 step 3) right after a
// collect tick queues stories as `pending_audit`, so they don't wait for the 20-minute schedule.
//
// GitHub REST: POST /repos/{owner}/{repo}/actions/workflows/audit-worker.yml/dispatches { ref }.
// Auth: GITHUB_TOKEN, a fine-grained PAT on this repo with "Actions: write" (a Vercel env var).
// Optional: GITHUB_REPO (default Triyansha/pm-doomscroller), AUDIT_DISPATCH_REF (default main;
// the workflow file must exist on that ref).
// inputs.sha = VERCEL_GIT_COMMIT_SHA (set by Vercel on git deploys) when present, so the worker
// checks out and audits the exact build that is deployed, not whatever the ref points at now.
//
// Best effort: a missing token is logged and skipped, an HTTP error or network failure is logged.
// It never throws, so it can never fail a run; the schedule picks up anything a dispatch missed.

export const AUDIT_WORKFLOW_FILE = 'audit-worker.yml';
export const DEFAULT_GITHUB_REPO = 'Triyansha/pm-doomscroller';
export const DISPATCH_TIMEOUT_MS = 10_000;

export type DispatchOutcome = 'dispatched' | 'skipped' | 'failed';

export async function dispatchAuditWorkflow(o: {
  fetcher: typeof fetch;
  log?: (line: string) => unknown;
  env?: Record<string, string | undefined>;
}): Promise<DispatchOutcome> {
  const env = o.env ?? process.env;
  const say = async (line: string) => {
    try {
      await o.log?.(line);
    } catch (e) {
      console.error('audit dispatch: log failed', e);
    }
    console.log(line);
  };
  const token = env.GITHUB_TOKEN;
  if (!token) {
    await say('audit: dispatch skipped, GITHUB_TOKEN is not set (the 20-minute schedule will audit)');
    return 'skipped';
  }
  const repo = env.GITHUB_REPO || DEFAULT_GITHUB_REPO;
  const ref = env.AUDIT_DISPATCH_REF || 'main';
  const url = `https://api.github.com/repos/${repo}/actions/workflows/${AUDIT_WORKFLOW_FILE}/dispatches`;
  try {
    const res = await o.fetcher(url, {
      method: 'POST',
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-github-api-version': '2022-11-28',
        'user-agent': 'pm-doomscroller',
      },
      body: JSON.stringify({ ref, ...(env.VERCEL_GIT_COMMIT_SHA ? { inputs: { sha: env.VERCEL_GIT_COMMIT_SHA } } : {}) }),
      signal: AbortSignal.timeout(DISPATCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 200);
      await say(`audit: dispatch failed, GitHub answered ${res.status} ${detail}`.trim());
      return 'failed';
    }
    await say(`audit: dispatched audit-worker on ${repo}@${ref}`);
    return 'dispatched';
  } catch (e) {
    await say(`audit: dispatch failed: ${e instanceof Error ? e.message : String(e)}`);
    return 'failed';
  }
}
