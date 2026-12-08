// Response helpers and the dependency pattern shared by every api/ handler.
//
// Handler pattern (later tasks copy this): each api/<route>.ts exports a factory
// `makeX(deps: Partial<Deps> = {})` that returns the Web-standard handler, plus
// `export const GET = makeX()` (or POST) for Vercel. Tests call `makeX({ getDb: () => testDb })`
// with a `new Request(...)`; production uses the defaults below. Secrets come from process.env
// (tests use vi.stubEnv).
import { waitUntil } from '@vercel/functions';
import { getDb, type Db } from './db/client.js';
import { anthropicLlm, type Llm } from './llm.js';

export interface Deps {
  getDb: () => Db;
  sleep: (ms: number) => Promise<void>;
  now: () => Date;
  /** Called only by handlers that need the model; throws when ANTHROPIC_API_KEY is missing. */
  getLlm: () => Llm;
  fetcher: typeof fetch;
  /** Keeps background work alive after the response is sent (Vercel); tests capture the promise. */
  waitUntil: (p: Promise<unknown>) => void;
}

let llm: Llm | undefined;
function getLlm(): Llm {
  if (llm) return llm;
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
  return (llm = anthropicLlm(key));
}

export const defaultDeps: Deps = {
  getDb,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => new Date(),
  getLlm,
  fetcher: (...a) => fetch(...a),
  waitUntil,
};

export const withDeps = (d: Partial<Deps> = {}): Deps => ({ ...defaultDeps, ...d });

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  if (!headers.has('content-type')) headers.set('content-type', 'application/json; charset=utf-8');
  if (!headers.has('cache-control')) headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function error(status: number, message: string): Response {
  return json({ error: message }, { status });
}
