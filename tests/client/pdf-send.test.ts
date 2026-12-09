// Task 25: the app's PDF send on the cloud API (prototype/src/api.ts). The token request is the
// first leg of the Blob client upload; a 409 (shared/pdf-upload.ts) means "skip the upload and
// send the metadata". The intake no longer takes the file inline (no fileBase64).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, deletePdf, fetchCost, fetchPrivateStories, sendPdf, type BlobPut } from '../../prototype/src/api';
import { PDF_UPLOAD_CONFLICT } from '../../shared/pdf-upload';

const HASH = 'ab'.repeat(32);
const file = new Blob(['%PDF-1.4 hello'], { type: 'application/pdf' });
const doc = { hash: HASH, name: 'acme-q3.pdf', pdfDate: '2026-10-01', blob: file };

type Call = { url: string; method: string; body: unknown };
let calls: Call[];
let answers: ((c: Call) => Response)[];
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

beforeEach(() => {
  calls = [];
  answers = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const c: Call = { url: String(url), method: init.method ?? 'GET', body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body };
    calls.push(c);
    const a = answers.shift();
    if (!a) throw new Error(`unexpected fetch ${c.method} ${c.url}`);
    return a(c);
  });
});
afterEach(() => vi.unstubAllGlobals());

const token = () => json({ type: 'blob.generate-client-token', clientToken: 'vercel_blob_client_store_tok' });
const conflict = (code: string) => json({ error: 'already stored', code }, 409);

describe('sendPdf', () => {
  it('asks /api/pdf for an upload token at pdf/<sha256>.pdf, uploads privately, then posts { hash, name, pdfDate }', async () => {
    const put = vi.fn<BlobPut>(async () => {});
    answers.push(token, () => json({ job: { id: 'j1', fileHash: HASH, status: 'queued' } }));
    const r = await sendPdf(doc, put);
    expect(r).toEqual({ kind: 'job' });
    expect(calls[0]).toMatchObject({ url: '/api/pdf', method: 'POST', body: { type: 'blob.generate-client-token', payload: { pathname: `pdf/${HASH}.pdf` } } });
    expect(put).toHaveBeenCalledWith(`pdf/${HASH}.pdf`, file, 'vercel_blob_client_store_tok');
    expect(calls[1]).toEqual({ url: '/api/pdf', method: 'POST', body: { hash: HASH, name: 'acme-q3.pdf', pdfDate: '2026-10-01' } });
  });

  it.each([PDF_UPLOAD_CONFLICT.known, PDF_UPLOAD_CONFLICT.blobExists])('a 409 %s from the token request skips the upload and goes straight to the metadata POST', async (code) => {
    const put = vi.fn<BlobPut>(async () => {});
    answers.push(() => conflict(code), () => json({ duplicate: { id: 'j0', fileHash: HASH, status: 'ready' } }));
    const r = await sendPdf(doc, put);
    expect(put).not.toHaveBeenCalled();
    expect(calls).toHaveLength(2);
    expect(calls[1]!.body).toEqual({ hash: HASH, name: 'acme-q3.pdf', pdfDate: '2026-10-01' });
    expect(r).toEqual({ kind: 'duplicate' });
  });

  it('blob_exists then a fresh job: the stored blob is ingested', async () => {
    const put = vi.fn<BlobPut>(async () => {});
    answers.push(() => conflict(PDF_UPLOAD_CONFLICT.blobExists), () => json({ job: { id: 'j2' } }));
    expect(await sendPdf(doc, put)).toEqual({ kind: 'job' });
    expect(put).not.toHaveBeenCalled();
  });

  it('a rejection carries its reason', async () => {
    answers.push(token, () => json({ rejected: 'This PDF has no text we can read.' }));
    expect(await sendPdf(doc, async () => {})).toEqual({ kind: 'rejected', reason: 'This PDF has no text we can read.' });
  });

  it('never sends the file inline (the intake takes no fileBase64 or file)', async () => {
    answers.push(token, () => json({ job: {} }));
    await sendPdf(doc, async () => {});
    const meta = calls[1]!.body as Record<string, unknown>;
    expect(Object.keys(meta).sort()).toEqual(['hash', 'name', 'pdfDate']);
  });

  it('any other token failure (401, 400, 500) throws ApiError and uploads nothing', async () => {
    const put = vi.fn<BlobPut>(async () => {});
    answers.push(() => json({ error: 'This is a private app' }, 401));
    const e = await sendPdf(doc, put).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect((e as ApiError).status).toBe(401);
    expect(put).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1);
  });

  it('a 409 without a known code is an error, not a skip', async () => {
    answers.push(() => json({ error: 'conflict' }, 409));
    await expect(sendPdf(doc, async () => {})).rejects.toBeInstanceOf(ApiError);
  });

  it('a failed upload stops before the metadata POST', async () => {
    answers.push(token);
    await expect(sendPdf(doc, async () => { throw new Error('network'); })).rejects.toThrow('network');
    expect(calls).toHaveLength(1);
  });

  it('a failed metadata POST throws ApiError with the server message', async () => {
    answers.push(token, () => json({ error: 'could not take in the PDF; try again' }, 500));
    await expect(sendPdf(doc, async () => {})).rejects.toMatchObject({ status: 500, message: 'could not take in the PDF; try again' });
  });
});

describe('deletePdf', () => {
  it('DELETE /api/pdf/:hash', async () => {
    answers.push(() => json({ deleted: true, stories: 1 }));
    expect(await deletePdf(HASH)).toEqual({ deleted: true, stories: 1 });
    expect(calls[0]).toMatchObject({ url: `/api/pdf/${HASH}`, method: 'DELETE' });
  });
  it('throws on failure', async () => {
    answers.push(() => json({ error: 'no such PDF' }, 404));
    await expect(deletePdf(HASH)).rejects.toBeInstanceOf(ApiError);
  });
});

describe('fetchPrivateStories (PDF stories arrive through /api/feed)', () => {
  it('keeps only private stories, asks for recent ones with ?since=', async () => {
    answers.push(() => json({ stories: [{ id: 'pdf-1', private: true }, { id: 'pub-1' }, { id: 'pdf-2', private: true }], nextRun: '' }));
    const since = new Date('2026-12-08T10:00:00Z');
    expect((await fetchPrivateStories(since)).map((s) => s.id)).toEqual(['pdf-1', 'pdf-2']);
    expect(calls[0]!.url).toBe(`/api/feed?since=${encodeURIComponent(since.toISOString())}`);
  });
  it('an empty feed is an empty list, and a failure is an empty list', async () => {
    answers.push(() => json({ stories: [], nextRun: '' }), () => json({ error: 'x' }, 500));
    expect(await fetchPrivateStories()).toEqual([]);
    expect(await fetchPrivateStories()).toEqual([]);
    expect(calls[0]!.url).toBe('/api/feed');
  });
});

describe('fetchCost (Task 31)', () => {
  it('reads /api/cost, and is null when the server is unreachable', async () => {
    const body = { mtd: 1, forecast: 2, cap: 100, byLine: {}, runs: [] };
    answers.push(() => json(body));
    expect(await fetchCost()).toEqual(body);
    expect(calls[0]).toMatchObject({ url: '/api/cost', method: 'GET' });
    expect(await fetchCost()).toBeNull(); // no answer queued: fetch throws
  });
});
