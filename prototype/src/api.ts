// Fetch helpers. Every /api route is served by the one Vercel function api/router.ts (owner
// cookie auth; in dev, Vite proxies /api to `vercel dev`). Every call sends the same-origin cookie.
//
// PDFs (Task 25, on the Task 23-24 endpoints): sendPdf uploads the file privately to Vercel Blob
// and then posts its metadata; GET /api/pdf lists the jobs (shared/pdf-job.ts);
// POST /api/pdf/:hash/retry; DELETE /api/pdf/:hash. PDF stories arrive in /api/feed as private
// stories (fetchPrivateStories).
import type { Story } from './types';
import type { WeeklyMetrics } from '../../shared/metrics';
import type { CostPayload } from '../../shared/cost';
import type { PdfJobStatus, PdfJobView } from '../../shared/pdf-job';
import { PDF_UPLOAD_CONFLICT, type PdfUploadConflict } from '../../shared/pdf-upload';

export type JobState = PdfJobStatus;
export type Job = PdfJobView;

/** A non-2xx answer from the server (so the server was reached). */
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function fail(r: Response): Promise<never> {
  const msg = await r.json().then((b: { error?: string }) => b.error ?? '', () => '');
  throw new ApiError(r.status, msg || `${r.status}`);
}
async function j<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, credentials: 'same-origin' });
  if (!r.ok) await fail(r);
  return r.json() as Promise<T>;
}
const postJson = <T>(url: string, body: unknown) =>
  j<T>(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** Who is signed in (GET /api/feed): the owner, or a beta tester by invite link. */
export type Viewer = { role: 'owner' | 'tester'; name?: string };

export type FeedResult =
  | { kind: 'ok'; stories: Story[]; nextRun: string; stale?: string; viewer: Viewer }
  | { kind: 'locked'; message?: string } // 401: no owner or tester cookie on this browser, or the invite was turned off
  | { kind: 'failed' }; // network error, timeout, 5xx, empty, or no api/ behind this server (vite dev)

/**
 * The first feed load's budget. AbortSignal.timeout covers the body too, and the feed body grows
 * with every published story, so a slow phone link needs far longer than the other calls' 5 s.
 */
export const FEED_TIMEOUT_MS = 20_000;

/** GET /api/feed. Never throws; what to show on failure is gateDecision's call (gate.ts). */
/** The feed filter each story belongs to (server/routes/feed.ts Lane), filled by every feed fetch. */
export type Lane = 'company' | 'blog';
const LANES = new Map<string, Lane>();
const rememberLanes = (lanes: unknown) => {
  if (lanes && typeof lanes === 'object') for (const [id, l] of Object.entries(lanes)) if (l === 'company' || l === 'blog') LANES.set(id, l);
};
/** A story's lane; one the server never tagged (the bundled offline stories) falls back to `guess`. */
export const laneOf = (id: string, guess: () => Lane): Lane => LANES.get(id) ?? guess();

export async function fetchFeed(timeoutMs = FEED_TIMEOUT_MS): Promise<FeedResult> {
  try {
    const r = await fetch('/api/feed', { credentials: 'same-origin', signal: AbortSignal.timeout(timeoutMs) });
    if (r.status === 401) return { kind: 'locked', message: await r.json().then((b: { error?: string }) => b.error, () => undefined) };
    if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) return { kind: 'failed' };
    const b = (await r.json()) as { stories?: Story[]; nextRun?: string; stale?: string; viewer?: Viewer; lanes?: unknown };
    if (!Array.isArray(b.stories) || !b.stories.length) return { kind: 'failed' };
    rememberLanes(b.lanes);
    return { kind: 'ok', stories: b.stories, nextRun: String(b.nextRun ?? ''), stale: b.stale, viewer: b.viewer?.role === 'tester' ? b.viewer : { role: 'owner' } };
  } catch {
    return { kind: 'failed' };
  }
}

import type { TimelineNode } from '../../shared/timeline';

/** GET /api/company/:slug/timeline (TD §4.10). Never throws: null means offline or an error, so the page uses the bundled events. */
export async function fetchTimeline(slug: string, timeoutMs = 5000): Promise<TimelineNode[] | null> {
  try {
    const r = await fetch(`/api/company/${encodeURIComponent(slug)}/timeline`, { credentials: 'same-origin', signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) return null;
    const b: unknown = await r.json();
    return Array.isArray(b) ? b : null;
  } catch {
    return null;
  }
}

/**
 * The owner's private stories (written from their PDFs) in GET /api/feed, published after
 * `since` when given. Never throws: a failure is an empty list.
 */
export async function fetchPrivateStories(since?: Date): Promise<Story[]> {
  try {
    const b = await j<{ stories?: Story[] }>(since ? `/api/feed?since=${encodeURIComponent(since.toISOString())}` : '/api/feed');
    return (b.stories ?? []).filter((s) => s.private === true);
  } catch {
    return [];
  }
}

/** Every story published after `since` in GET /api/feed (daily and private). Never throws: a failure is an empty list. */
export async function fetchNewStories(since: Date): Promise<Story[]> {
  try {
    const b = await j<{ stories?: Story[]; lanes?: unknown }>(`/api/feed?since=${encodeURIComponent(since.toISOString())}`);
    rememberLanes(b.lanes);
    return b.stories ?? [];
  } catch {
    return [];
  }
}

/** GET /api/metrics (PRD §2.1, folded from the event log on the server). Never throws: null when offline. */
export async function fetchMetrics(): Promise<WeeklyMetrics | null> {
  try {
    return await j<WeeklyMetrics>('/api/metrics');
  } catch {
    return null;
  }
}

/** GET /api/reader: the owner-only sanitised reader view of a story's source (PRD R1 mode B). 403 = external only, 410 = text expired. */
export interface ReaderPayload {
  title: string;
  author?: string;
  publisher: string;
  date: string | null;
  canonical: string;
  html: string;
  paywall?: 'partial' | 'paid';
}
export const fetchReader = (sourceUrl: string) => j<ReaderPayload>(`/api/reader?url=${encodeURIComponent(sourceUrl)}`);

/** GET /api/cost: month-to-date spend, forecast, spend by line and recent runs, all from the ledger. Null when unreachable. */
export async function fetchCost(): Promise<CostPayload | null> {
  try {
    return await j<CostPayload>('/api/cost');
  } catch {
    return null;
  }
}

/** GET /api/runs/:id: one run's log, discarded stories (with their rules) and budget decision. */
export interface RunDetail {
  run: { id: string; runKey: string; status: string; counts: Record<string, number> };
  log: string;
  discarded: { itemId: string | null; storyId: string | null; status: string; rules: string[] }[];
  budget: { level: number; stories: number; forecast: number; generate: boolean; reason: string } | null;
}
export const fetchRunDetail = (id: string) => j<RunDetail>(`/api/runs/${encodeURIComponent(id)}`);

export const listJobs = () => j<{ jobs: Job[] }>('/api/pdf').then((r) => r.jobs.filter(Boolean));
export const retryJob = (hash: string) => j<{ job: Job }>(`/api/pdf/${hash}/retry`, { method: 'POST' });
/** DELETE /api/pdf/:hash: the file, its text and registry rows; stories made from it stay, marked "source deleted". */
export const deletePdf = (hash: string) => j<{ deleted: boolean; stories: number }>(`/api/pdf/${hash}`, { method: 'DELETE' });

/** Stores `file` privately at `pathname` in Vercel Blob with a client token from POST /api/pdf. */
export type BlobPut = (pathname: string, file: Blob, token: string) => Promise<unknown>;

const blobPut: BlobPut = async (pathname, file, token) => {
  const { put } = await import('@vercel/blob/client');
  return put(pathname, file, { access: 'private', token, contentType: 'application/pdf' });
};

// Set by vite.config.ts (true only in the PMDS_E2E=1 build) and vitest.config.ts (false). In every
// other build the test hook below is dead code and the minifier drops it.
declare const __PMDS_E2E__: boolean;
/** The e2e's upload seam (tests/e2e/pdf.spec.ts): the browser cannot reach Vercel Blob there. */
const e2ePut = (): BlobPut | undefined => (__PMDS_E2E__ ? (window as { __pmdsUpload?: BlobPut }).__pmdsUpload : undefined);

const isConflict = (b: unknown): b is PdfUploadConflict =>
  !!b && typeof b === 'object' && Object.values(PDF_UPLOAD_CONFLICT).includes((b as { code?: unknown }).code as never);

export type SendResult = { kind: 'job' } | { kind: 'duplicate' } | { kind: 'rejected'; reason: string };

/**
 * Sends a PDF (shared/pdf-upload.ts):
 *  1. asks POST /api/pdf for a client token for pdf/<sha256>.pdf (the first leg of
 *     @vercel/blob/client's upload(), done here so its status is visible: upload() turns every
 *     non-2xx into the same "Failed to retrieve the client token" error);
 *  2. a 409 { code: 'known' | 'blob_exists' } means the file is already stored: skip the upload;
 *     otherwise put() the file straight to Blob (private), past Vercel's 4.5 MB body limit;
 *  3. POSTs the metadata { hash, name, pdfDate } → { job } | { duplicate } | { rejected }.
 * Throws ApiError for any other server answer, or the upload's own error.
 */
export async function sendPdf(d: { hash: string; name: string; pdfDate?: string; blob: Blob }, put: BlobPut = e2ePut() ?? blobPut): Promise<SendResult> {
  const pathname = `pdf/${d.hash}.pdf`;
  const r = await fetch('/api/pdf', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'blob.generate-client-token', payload: { pathname, multipart: false, clientPayload: null } }),
  });
  if (r.status === 409) {
    const body: unknown = await r.clone().json().catch(() => null);
    if (!isConflict(body)) await fail(r);
  } else if (!r.ok) {
    await fail(r);
  } else {
    const { clientToken } = (await r.json()) as { clientToken: string };
    await put(pathname, d.blob, clientToken);
  }
  const out = await postJson<{ job: unknown } | { duplicate: unknown } | { rejected: string }>('/api/pdf', {
    hash: d.hash,
    name: d.name,
    ...(d.pdfDate ? { pdfDate: d.pdfDate } : {}),
  });
  if ('rejected' in out) return { kind: 'rejected', reason: out.rejected };
  return 'duplicate' in out ? { kind: 'duplicate' } : { kind: 'job' };
}

export interface SubmitResult { status: 'queued' | 'duplicate' | 'invalid' | 'rejected' | 'ingested'; reason: string; id: string }
/** `stories`: the published stories this link led to (newest first), for the log's stories button. */
export interface SubmissionRow { id: string; url: string | null; kind: string; status: SubmitResult['status']; reason: string | null; commitSha: string | null; createdAt: string; stories?: { id: string; title: string }[] }

/**
 * What to do when POST /api/submit throws. Only a network failure (fetch rejects with a TypeError,
 * or the request times out) means "offline": queue the link on the device. A server answer
 * (401 locked, 4xx, 5xx) was reached, so show its message and do not queue.
 */
export function submitFailure(e: unknown): { offline: true } | { offline: false; message: string } {
  if (e instanceof ApiError) {
    return {
      offline: false,
      message: e.status === 401 ? 'This browser is locked. Open your unlock link again, then retry.' : e.message || `The server answered ${e.status}. Try again in a moment.`,
    };
  }
  if (e instanceof TypeError || (e instanceof DOMException && (e.name === 'AbortError' || e.name === 'TimeoutError'))) return { offline: true };
  return { offline: false, message: 'Something went wrong. Try again.' };
}

/** POST /api/submit. Throws ApiError for a server answer, a TypeError when the network is down (see submitFailure). */
export async function postSubmit(url: string): Promise<SubmitResult> {
  const r = await fetch('/api/submit', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  if (!r.ok) {
    const msg = await r.json().then((b: { error?: string }) => b.error ?? '', () => '');
    throw new ApiError(r.status, msg);
  }
  return (await r.json()) as SubmitResult;
}
/** GET /api/submissions: the last 100, newest first. */
export const listSubmissions = () => j<{ submissions: SubmissionRow[] }>('/api/submissions').then((r) => r.submissions);

// Beta testers (owner only; server/routes/testers.ts).
export interface TesterRow {
  id: string;
  name: string;
  createdAt: string;
  revokedAt: string | null;
  lastSeenAt: string | null;
  weekMs: number;
  totalMs: number;
  finished: number;
  activeDays: number;
}
export interface TesterDay { date: string; ms: number; finished: number }
export const listTesters = () => j<{ testers: TesterRow[] }>('/api/testers').then((b) => b.testers);
export const addTester = (name: string) => postJson<{ id: string; link: string }>('/api/testers', { name });
export const newTesterLink = (id: string) => postJson<{ link: string }>(`/api/testers/${encodeURIComponent(id)}`, { action: 'link' }).then((b) => b.link);
export const turnOffTester = (id: string) => j<{ ok: true }>(`/api/testers/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const testerDays = (id: string) => j<{ days: TesterDay[] }>(`/api/testers/${encodeURIComponent(id)}`).then((b) => b.days);
