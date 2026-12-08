// Fetch helpers. Every /api route is a Vercel function in api/ (owner cookie auth; in dev, Vite
// proxies /api to `vercel dev`). PDF jobs: GET /api/pdf, POST /api/pdf/:hash/retry (Task 24; the
// job view is shared/pdf-job.ts, which Task 25 wires in). /api/stories and /api/ledger are gone:
// PDF stories arrive in /api/feed, so those two calls fall back to empty lists. Every call sends
// the same-origin cookie.
import type { Story } from './types';

export type JobState = 'queued' | 'reading' | 'writing' | 'checking' | 'ready' | 'failed';
export interface Job {
  hash: string;
  title: string;
  pages: number;
  words: number;
  state: JobState;
  note: string;
  createdAt: string;
  storyId?: string;
  slides?: number;
  costUsd?: number;
}
export interface LedgerRow { cat: string; usd: number; run?: string; note: string; real?: boolean }

async function j<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, credentials: 'same-origin' });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json() as Promise<T>;
}
export type FeedResult =
  | { kind: 'ok'; stories: Story[]; nextRun: string; stale?: string }
  | { kind: 'locked' } // 401: no owner cookie on this browser
  | { kind: 'failed' }; // network error, timeout, 5xx, empty, or no api/ behind this server (vite dev)

/** GET /api/feed. Never throws; what to show on failure is gateDecision's call (gate.ts). */
export async function fetchFeed(timeoutMs = 5000): Promise<FeedResult> {
  try {
    const r = await fetch('/api/feed', { credentials: 'same-origin', signal: AbortSignal.timeout(timeoutMs) });
    if (r.status === 401) return { kind: 'locked' };
    if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) return { kind: 'failed' };
    const b = (await r.json()) as { stories?: Story[]; nextRun?: string; stale?: string };
    if (!Array.isArray(b.stories) || !b.stories.length) return { kind: 'failed' };
    return { kind: 'ok', stories: b.stories, nextRun: String(b.nextRun ?? ''), stale: b.stale };
  } catch {
    return { kind: 'failed' };
  }
}

export const listJobs = () => j<{ jobs: Job[] }>('/api/pdf').then((r) => r.jobs.filter(Boolean));
export const fetchUserStories = () => j<{ stories: Story[] }>('/api/stories').then((r) => r.stories).catch(() => [] as Story[]);
export const fetchLedger = () => j<{ rows: LedgerRow[] }>('/api/ledger').then((r) => r.rows.map((x) => ({ ...x, real: true }))).catch(() => [] as LedgerRow[]);
export const retryJob = (hash: string) => j<{ job: Job }>(`/api/pdf/${hash}/retry`, { method: 'POST' });

function b64(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1] || '');
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });
}
export async function sendPdf(d: { hash: string; name: string; title: string; pages: number; words: number; text: string; pdfDate?: string; blob: Blob }) {
  const fileBase64 = await b64(d.blob);
  return j<{ job: Job; duplicate?: boolean }>('/api/pdf', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ hash: d.hash, name: d.name, title: d.title, pages: d.pages, words: d.words, text: d.text, pdfDate: d.pdfDate, fileBase64 }),
  });
}

export interface SubmitResult { status: 'queued' | 'duplicate' | 'invalid' | 'rejected' | 'ingested'; reason: string; id: string }
export interface SubmissionRow { id: string; url: string | null; kind: string; status: SubmitResult['status']; reason: string | null; commitSha: string | null; createdAt: string }

/** A non-2xx answer from the server (so the server was reached). */
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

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
