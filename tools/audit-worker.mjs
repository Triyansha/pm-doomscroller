#!/usr/bin/env node
// Layout-audit worker (TD §4.7 step 3, Task 19). Run by .github/workflows/audit-worker.yml.
//
//   1. GET  $APP_URL/api/audit/pending          (Bearer $AUDIT_SECRET) → { stories }
//   2. for each story: node tools/audit.mjs --url "$LOCAL_URL?audit=<id>&token=<secret>"
//        --sizes 390x844,360x640 --story <id> --json
//      against the locally built app (vite preview, /api proxied to $APP_URL), the same audit CI
//      runs on the hand-written stories: vertical overflow, sideways overflow, overlapping nodes,
//      plus the 200% text pass;
//   3. POST $APP_URL/api/audit/result { id, issues } → published (no issues) or audit_failed.
//
// A run that could not judge a story (the audit crashed, printed no JSON, or the page could not
// load the story: kind 'no-stories') posts nothing: the story stays pending_audit for the next run,
// and the worker exits 1 so the failure shows in Actions.
//
// Token: AUDIT_SECRET comes from the Actions secret. It is passed to the page in its URL (the page
// drops it from the address bar and sends it as a Bearer header); Actions masks it in logs.
//
// Usage: APP_URL=https://… AUDIT_SECRET=… node tools/audit-worker.mjs [--local http://localhost:4173/] [--max 25]
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const SIZES = '390x844,360x640';
export const MAX_PER_RUN = 25;
const AUDIT_TIMEOUT_MS = 5 * 60_000;
const here = path.dirname(fileURLToPath(import.meta.url));

/** The page URL audit.mjs opens for one story. */
export function auditPageUrl(localUrl, id, token) {
  const u = new URL(localUrl);
  u.searchParams.set('audit', id);
  u.searchParams.set('token', token);
  return u.toString();
}

/**
 * The verdict from one audit.mjs run: { issues } to post, or { error } when the run could not judge
 * the story (nothing is posted).
 */
export function verdictOf({ code, stdout }) {
  const line = String(stdout).trim().split('\n').filter(Boolean).pop() ?? '';
  let issues;
  try {
    issues = JSON.parse(line);
  } catch {
    return { error: `audit.mjs exited ${code} without JSON output` };
  }
  if (!Array.isArray(issues)) return { error: 'audit.mjs output is not an array' };
  if (issues.some((i) => i.kind === 'no-stories')) return { error: 'the page did not render the story (not pending, or /api unreachable)' };
  if (code !== 0 && !issues.length) return { error: `audit.mjs exited ${code} with no issues (page error?)` };
  if (code === 0 && issues.length) return { error: 'audit.mjs exited 0 but reported issues' };
  return { issues };
}

/** Runs tools/audit.mjs for one story; resolves { code, stdout, stderr }. */
export function runAuditMjs(url, id) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(here, 'audit.mjs'), '--url', url, '--sizes', SIZES, '--story', id, '--json'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: AUDIT_TIMEOUT_MS,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', (e) => resolve({ code: -1, stdout, stderr: stderr + String(e) }));
    child.on('close', (code) => resolve({ code: code ?? -1, stdout, stderr }));
  });
}

/**
 * One worker pass. Returns { published, failed, errors } (story ids).
 * Injectable for tests: fetcher (calls to APP_URL), audit (url, id) → { code, stdout }.
 */
export async function runWorker({ appUrl, secret, localUrl, max = MAX_PER_RUN, fetcher = fetch, audit = runAuditMjs, log = console.log }) {
  const api = (p) => new URL(p, appUrl).toString();
  const auth = { authorization: `Bearer ${secret}` };
  const res = await fetcher(api('/api/audit/pending'), { headers: auth });
  if (!res.ok) throw new Error(`GET /api/audit/pending answered ${res.status}`);
  const { stories = [] } = await res.json();
  const out = { published: [], failed: [], errors: [] };
  log(`audit-worker: ${stories.length} pending${stories.length > max ? `, auditing the first ${max}` : ''}`);
  for (const story of stories.slice(0, max)) {
    const id = story.id;
    const run = await audit(auditPageUrl(localUrl, id, secret), id);
    const v = verdictOf(run);
    if (v.error) {
      log(`audit-worker: ${id}: not judged: ${v.error}${run.stderr ? `\n${String(run.stderr).slice(0, 2000)}` : ''}`);
      out.errors.push(id);
      continue;
    }
    const r = await fetcher(api('/api/audit/result'), {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ id, issues: v.issues }),
    });
    if (!r.ok) {
      log(`audit-worker: ${id}: POST /api/audit/result answered ${r.status}`);
      out.errors.push(id);
      continue;
    }
    const { status } = await r.json();
    if (status === 'published') out.published.push(id);
    else out.failed.push(id);
    log(`audit-worker: ${id}: ${status}${v.issues.length ? ` (${v.issues.length} issues)` : ''}`);
    for (const i of v.issues.slice(0, 20)) log(`  ${JSON.stringify(i)}`);
  }
  log(`audit-worker: published ${out.published.length}, audit_failed ${out.failed.length}, not judged ${out.errors.length}`);
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const arg = (n, d) => {
    const i = argv.indexOf('--' + n);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
  };
  const appUrl = process.env.APP_URL;
  const secret = process.env.AUDIT_SECRET;
  if (!appUrl || !secret) {
    console.error('audit-worker: APP_URL and AUDIT_SECRET must be set');
    process.exit(2);
  }
  try {
    const out = await runWorker({ appUrl, secret, localUrl: arg('local', 'http://localhost:4173/'), max: Number(arg('max', MAX_PER_RUN)) });
    process.exit(out.errors.length ? 1 : 0);
  } catch (e) {
    console.error('audit-worker:', e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
