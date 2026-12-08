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
// When a story can't be judged, the worker tells two kinds of failure apart:
//   - infrastructure (never counted against the story, nothing posted, the worker exits 1):
//     /api/audit/pending unreachable (directly, or through the preview proxy: preflight), audit.mjs
//     printed no JSON (Chrome did not start, timeout), the page could not load the story (kind
//     'no-stories'), a failed POST, or EVERY audited story hit a page error in the same run
//     (2+ stories: the build is broken, not the stories);
//   - story-specific (a page error while rendering this story, others fine or it is the only one):
//     POST { id, error } → audit_attempts + 1; the 3rd makes it audit_failed (api/audit/result.ts).
//     These are handled outcomes: the worker still exits 0, so a capped story never keeps the
//     workflow red.
//
// Token: AUDIT_SECRET comes from the Actions secret. It is passed to the page in its URL (the page
// drops it from the address bar and sends it as a Bearer header); Actions masks it in logs, and
// the worker also masks its URL-encoded form (::add-mask::).
//
// Usage: APP_URL=https://… AUDIT_SECRET=… node tools/audit-worker.mjs [--local http://localhost:4173/] [--max 25]
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const SIZES = '390x844,360x640';
export const MAX_PER_RUN = 25;
/** Same cap as api/audit/result.ts MAX_AUDIT_ISSUES. */
export const MAX_ISSUES = 200;
const KINDS = new Set(['vertical', 'sideways', 'overlap']);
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
 * The verdict from one audit.mjs run:
 *   { issues }       measured: post them (first MAX_ISSUES);
 *   { renderError }  a page error while rendering the story (exit 1, no layout issues);
 *   { error }        infrastructure: could not judge, post nothing.
 */
export function verdictOf({ code, stdout, stderr }) {
  const line = String(stdout).trim().split('\n').filter(Boolean).pop() ?? '';
  let issues;
  try {
    issues = JSON.parse(line);
  } catch {
    return { error: `audit.mjs exited ${code} without JSON output` };
  }
  if (!Array.isArray(issues)) return { error: 'audit.mjs output is not an array' };
  if (issues.some((i) => i.kind === 'no-stories')) return { error: 'the page did not render the story (not pending, or /api unreachable)' };
  if (code !== 0 && !issues.length) {
    const tail = String(stderr ?? '').trim().slice(-300);
    return { renderError: `page error while rendering (audit.mjs exited ${code})${tail ? `: ${tail}` : ''}` };
  }
  if (code === 0 && issues.length) return { error: 'audit.mjs exited 0 but reported issues' };
  const unknown = issues.find((i) => !KINDS.has(i.kind));
  if (unknown) return { error: `audit.mjs reported an unknown issue kind: ${unknown.kind}` };
  return { issues: issues.slice(0, MAX_ISSUES) };
}

/** The worker's exit code: 1 only when something could not be judged for infrastructure reasons. */
export const exitCodeOf = (out) => (out.errors.length ? 1 : 0);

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
 * One worker pass. Returns story ids by outcome: published, failed (audit_failed), retrying (a
 * renderer error was counted), errors (infrastructure: not judged, not counted).
 * Injectable for tests: fetcher (calls to APP_URL and the local preview), audit (url, id) → run.
 */
export async function runWorker({ appUrl, secret, localUrl, max = MAX_PER_RUN, fetcher = fetch, audit = runAuditMjs, log = console.log }) {
  const auth = { authorization: `Bearer ${secret}` };
  const res = await fetcher(new URL('/api/audit/pending', appUrl).toString(), { headers: auth });
  if (!res.ok) throw new Error(`GET /api/audit/pending answered ${res.status}`);
  const { stories = [] } = await res.json();
  const out = { published: [], failed: [], retrying: [], errors: [] };
  log(`audit-worker: ${stories.length} pending${stories.length > max ? `, auditing the first ${max}` : ''}`);
  if (!stories.length) return out;
  // Preflight: the page reaches the API only through the preview's /api proxy; if that is broken,
  // every story would fail for a reason that is not the story's.
  const pre = await fetcher(new URL('/api/audit/pending?id=__preflight__', localUrl).toString(), { headers: auth }).catch((e) => ({ ok: false, status: String(e) }));
  if (!pre.ok) throw new Error(`preview proxy to /api/audit/pending failed (${pre.status})`);

  const runs = [];
  for (const story of stories.slice(0, max)) {
    const run = await audit(auditPageUrl(localUrl, story.id, secret), story.id);
    runs.push({ id: story.id, run, v: verdictOf(run) });
  }
  // Every audited story hit a page error together: the build or the browser, not the stories.
  const allBroken = runs.length >= 2 && runs.every((r) => r.v.renderError);
  if (allBroken) log(`audit-worker: all ${runs.length} stories hit a page error: treating it as infrastructure, nothing counted`);

  for (const { id, run, v } of runs) {
    if (v.error || allBroken) {
      log(`audit-worker: ${id}: not judged: ${v.error ?? v.renderError}${run.stderr ? `\n${String(run.stderr).slice(0, 2000)}` : ''}`);
      out.errors.push(id);
      continue;
    }
    const body = v.renderError ? { id, error: v.renderError } : { id, issues: v.issues.map((i) => ({ ...i, storyId: id })) };
    const r = await fetcher(new URL('/api/audit/result', appUrl).toString(), {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      log(`audit-worker: ${id}: POST /api/audit/result answered ${r.status}`);
      out.errors.push(id);
      continue;
    }
    const { status, auditAttempts } = await r.json();
    if (status === 'published') out.published.push(id);
    else if (status === 'audit_failed') out.failed.push(id);
    else out.retrying.push(id);
    if (v.renderError) log(`audit-worker: ${id}: renderer error (attempt ${auditAttempts}), now ${status}: ${v.renderError}`);
    else log(`audit-worker: ${id}: ${status}${v.issues.length ? ` (${v.issues.length} issues)` : ''}`);
    for (const i of (v.issues ?? []).slice(0, 20)) log(`  ${JSON.stringify(i)}`);
  }
  log(`audit-worker: published ${out.published.length}, audit_failed ${out.failed.length}, retrying ${out.retrying.length}, not judged ${out.errors.length}`);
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
  // Actions masks the secret as written; also mask the forms it takes inside the page URL.
  if (process.env.GITHUB_ACTIONS === 'true')
    for (const form of new Set([encodeURIComponent(secret), new URLSearchParams({ t: secret }).toString().slice(2)])) console.log(`::add-mask::${form}`);
  try {
    const out = await runWorker({ appUrl, secret, localUrl: arg('local', 'http://localhost:4173/'), max: Number(arg('max', MAX_PER_RUN)) });
    process.exit(exitCodeOf(out));
  } catch (e) {
    console.error('audit-worker:', e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
