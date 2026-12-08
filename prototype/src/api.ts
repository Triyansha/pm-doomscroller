// Talks to the prototype's PDF -> story pipeline (prototype/server/pdf-pipeline.ts) on the Mac's dev server.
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
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json() as Promise<T>;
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
