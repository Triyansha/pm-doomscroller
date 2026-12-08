import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { getPayloadFromClientToken } from '@vercel/blob/client';
import { PDFDocument } from 'pdf-lib';
import { items, pdfJobs, runs, sources, stories, submissions } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import {
  blobPathFor, extractPdf, fileRouteFor, intakePdf, PDF_MAX_BYTES, SOURCE_DELETED_PUBLISHER,
} from '../../server/pdf/intake';
import { makePdf } from '../../server/routes/pdf/index';
import { makePdfDelete, makePdfHead } from '../../server/routes/pdf/hash';
import { makePdfFile } from '../../server/routes/pdf/file';
import { ownerCookieValue, OWNER_COOKIE } from '../../server/auth';
import { parseStory } from '../../shared/schema';
import { PDF_UPLOAD_CONFLICT } from '../../shared/pdf-upload';
import { makeTestDb } from '../helpers/db';
import { memoryBlobStore } from '../helpers/blob';

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../fixtures/pdf/${name}`, import.meta.url)));
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const SENTINEL = 'ZEBRA-QUOKKA-7731'; // tools/make-pdf-fixtures.mjs puts it in text.pdf

const OWNER_KEY = 'test-owner-key';
const ownerHeaders = () => ({ cookie: `${OWNER_COOKIE}=${ownerCookieValue(OWNER_KEY)}`, 'content-type': 'application/json' });
const BASE = 'https://app.example.com';

let db: Db;
let blob: ReturnType<typeof memoryBlobStore>;
let logs: string[];
const log = (line: string) => logs.push(line);
const ctx = () => ({ blob, log });

beforeEach(async () => {
  db = await makeTestDb();
  blob = memoryBlobStore();
  logs = [];
  vi.stubEnv('OWNER_KEY', OWNER_KEY);
});
afterEach(() => vi.unstubAllEnvs());

/** Puts `bytes` where the client upload would, then sends the metadata. */
async function send(bytes: Uint8Array, name = 'notes.pdf') {
  const hash = sha(bytes);
  await blob.put(blobPathFor(hash), bytes);
  return intakePdf(db, ctx(), { hash, name });
}

/** A hand-written PDF from object bodies (1-based, in order) with a correct xref. */
function minimalPdf(objs: string[]): Uint8Array {
  let out = '%PDF-1.4\n';
  const off: number[] = [];
  objs.forEach((b, i) => {
    off.push(out.length);
    out += `${i + 1} 0 obj\n${b}\nendobj\n`;
  });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

describe('extractPdf', () => {
  it('reads title, pages and text from the text fixture', async () => {
    const r = await extractPdf(fixture('text.pdf'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.title).toBe('Pricing Research Fixture');
    expect(r.pages).toBe(2);
    expect(r.text).toContain(SENTINEL);
    expect(r.pdfDate).toBe('2026-01-15');
  });

  it('over 200 pages is rejected before reading text', async () => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < 201; i++) doc.addPage([100, 100]);
    const r = await extractPdf(await doc.save());
    expect(r).toEqual({ ok: false, reason: 'over 200 pages' });
  });

  it('a page that cannot be read rejects the file as "not a readable PDF"', async () => {
    // the page tree's only kid is a bare number: pdf.js opens the file, then throws on getPage(1)
    const r = await extractPdf(minimalPdf(['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [42] /Count 1 >>']));
    expect(r).toEqual({ ok: false, reason: 'not a readable PDF' });
  });

  it('extraction past its deadline (checked between pages) is "not a readable PDF"', async () => {
    expect(await extractPdf(fixture('text.pdf'), { deadlineMs: -1 })).toEqual({ ok: false, reason: 'not a readable PDF' });
    // the clock passes the deadline after the first page
    let t = 0;
    const r = await extractPdf(fixture('text.pdf'), { deadlineMs: 60_000, now: () => (t += 40_000) });
    expect(r).toEqual({ ok: false, reason: 'not a readable PDF' });
  });

  it('a file that is not a PDF is rejected', async () => {
    const r = await extractPdf(new TextEncoder().encode('hello, not a pdf'));
    expect(r.ok).toBe(false);
  });
});

describe('intakePdf', () => {
  it('queues a text PDF: source, item, submission and a queued job', async () => {
    const bytes = fixture('text.pdf');
    const hash = sha(bytes);
    const r = await send(bytes);
    expect('job' in r).toBe(true);
    if (!('job' in r)) return;
    expect(r.job).toMatchObject({ fileHash: hash, status: 'queued' });

    const [src] = await db.select().from(sources);
    expect(src).toMatchObject({ kind: 'private_pdf', visibility: 'private', embedPolicy: 'external', blobPath: `pdf/${hash}.pdf`, origin: 'pdf' });
    const [item] = await db.select().from(items);
    expect(item).toMatchObject({ origin: 'pdf', kind: 'pdf', contentHash: hash, textExpiresAt: null, sourceId: src!.id, title: 'Pricing Research Fixture' });
    expect(item!.text).toContain(SENTINEL);
    expect(item!.status).not.toBe('new'); // kept out of the batch pipeline; the PDF job runner owns it
    const [sub] = await db.select().from(submissions);
    expect(sub).toMatchObject({ kind: 'pdf', fileHash: hash, status: 'queued', itemId: item!.id, sourceId: src!.id });
  });

  it('pdf intake rejects a scanned file with "no text layer"', async () => {
    const bytes = fixture('scanned.pdf');
    const r = await send(bytes);
    expect(r).toEqual({ rejected: 'no text layer' });
    expect(await db.select().from(items)).toHaveLength(0);
    expect(await db.select().from(pdfJobs)).toHaveLength(0);
    const [sub] = await db.select().from(submissions);
    expect(sub).toMatchObject({ kind: 'pdf', status: 'rejected', reason: 'no text layer', fileHash: sha(bytes) });
    expect(blob.files.has(blobPathFor(sha(bytes)))).toBe(false); // a rejected file is not kept
  });

  it('a malformed page is rejected: blob deleted, reason recorded', async () => {
    const bytes = minimalPdf(['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [42] /Count 1 >>']);
    expect(await send(bytes)).toEqual({ rejected: 'not a readable PDF' });
    expect(blob.files.size).toBe(0);
    const [sub] = await db.select().from(submissions);
    expect(sub).toMatchObject({ status: 'rejected', reason: 'not a readable PDF' });
  });

  it('pdf intake rejects an encrypted file', async () => {
    const r = await send(fixture('encrypted.pdf'));
    expect(r).toEqual({ rejected: 'password-protected' });
    expect(await db.select().from(pdfJobs)).toHaveLength(0);
  });

  it('pdf intake rejects 26 MB', async () => {
    const big = new Uint8Array(26 * 1024 * 1024);
    big.set(new TextEncoder().encode('%PDF-1.4\n'));
    const r = await send(big);
    expect(r).toEqual({ rejected: 'over 25 MB' });
    expect(blob.files.size).toBe(0);
    expect(await db.select().from(pdfJobs)).toHaveLength(0);
  });

  it('the server never trusts the client text: a mismatched hash is rejected', async () => {
    const bytes = fixture('text.pdf');
    const wrong = 'a'.repeat(64);
    await blob.put(blobPathFor(wrong), bytes);
    const r = await intakePdf(db, ctx(), { hash: wrong, name: 'x.pdf' });
    expect(r).toEqual({ rejected: 'file does not match its hash' });
  });

  it('an inline file whose hash does not match never deletes the stored file at the claimed path', async () => {
    const bytes = fixture('text.pdf');
    const first = await send(bytes);
    if (!('job' in first)) throw new Error('expected a job');
    const r = await intakePdf(db, ctx(), { hash: sha(bytes), name: 'x.pdf', bytes: fixture('scanned.pdf') });
    expect(r).toEqual({ rejected: 'file does not match its hash' });
    expect(blob.files.has(blobPathFor(sha(bytes)))).toBe(true);
  });

  it('stored bytes are never replaced: a put with different bytes is refused and the file route serves the original', async () => {
    const bytes = fixture('text.pdf');
    const hash = sha(bytes);
    await send(bytes);
    expect(await blob.put(blobPathFor(hash), fixture('scanned.pdf'))).toEqual({ existed: true });
    // and an inline send of other bytes under the same hash does not touch it either
    await intakePdf(db, ctx(), { hash, name: 'x.pdf', bytes: fixture('scanned.pdf') });
    const res = await makePdfFile({ getDb: () => db, blob })(
      new Request(`${BASE}/api/pdf/${hash}/file`, { headers: ownerHeaders() }),
    );
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
  });

  it('an inline file whose blob already exists is accepted after re-hashing the stored bytes', async () => {
    const bytes = fixture('text.pdf');
    await blob.put(blobPathFor(sha(bytes)), bytes); // a client upload that never sent its metadata
    const r = await intakePdf(db, ctx(), { name: 'x.pdf', bytes });
    expect('job' in r).toBe(true);
  });

  it('an inline file landing on a stale wrong blob is rejected by the re-hash (and the stale blob is cleared)', async () => {
    const bytes = fixture('text.pdf');
    await blob.put(blobPathFor(sha(bytes)), fixture('scanned.pdf'));
    const r = await intakePdf(db, ctx(), { name: 'x.pdf', bytes });
    expect(r).toEqual({ rejected: 'file does not match its hash' });
    expect(blob.files.size).toBe(0);
  });

  it('same hash twice is duplicate', async () => {
    const bytes = fixture('text.pdf');
    const first = await send(bytes);
    if (!('job' in first)) throw new Error('expected a job');
    await db.update(pdfJobs).set({ status: 'ready' }).where(eq(pdfJobs.id, first.job.id));
    const again = await send(bytes);
    expect(again).toMatchObject({ duplicate: { id: first.job.id, status: 'ready' } });
    expect(await db.select().from(pdfJobs)).toHaveLength(1);
    expect(await db.select().from(items)).toHaveLength(1);
    expect(await db.select().from(sources)).toHaveLength(1);
    const subs = await db.select().from(submissions);
    expect(subs.map((s) => s.status).sort()).toEqual(['duplicate', 'queued']);
  });

  it('pdf send while running returns the running job', async () => {
    const bytes = fixture('text.pdf');
    const first = await send(bytes);
    if (!('job' in first)) throw new Error('expected a job');
    await db.update(pdfJobs).set({ status: 'writing' }).where(eq(pdfJobs.id, first.job.id));
    const again = await send(bytes);
    expect(again).toMatchObject({ duplicate: { id: first.job.id, status: 'writing' } });
    expect(await db.select().from(pdfJobs)).toHaveLength(1);
  });

  it('a send after a failed job queues a fresh job on the same item', async () => {
    const bytes = fixture('text.pdf');
    const first = await send(bytes);
    if (!('job' in first)) throw new Error('expected a job');
    await db.update(pdfJobs).set({ status: 'failed' }).where(eq(pdfJobs.id, first.job.id));
    const again = await send(bytes);
    expect('job' in again && again.job.id !== first.job.id && again.job.status === 'queued').toBe(true);
    expect(await db.select().from(items)).toHaveLength(1);
  });

  it('log lines contain no PDF text', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m));
    try {
      await send(fixture('text.pdf'));
      await send(fixture('text.pdf'));
      await send(fixture('scanned.pdf'));
      // and through the route, with client-supplied text in the body
      const res = await makePdf({ getDb: () => db, blob, log })(
        new Request(`${BASE}/api/pdf`, {
          method: 'POST',
          headers: ownerHeaders(),
          body: JSON.stringify({ hash: sha(fixture('text.pdf')), name: 'n.pdf', text: `client says ${SENTINEL}`, pages: 2, title: 't' }),
        }),
      );
      expect(res.status).toBe(200);
      const consoleLines = spies.flatMap((s) => s.mock.calls.map((c) => c.map(String).join(' ')));
      const runLogs = (await db.select({ log: runs.log }).from(runs)).map((r) => r.log ?? '');
      const all = [...logs, ...consoleLines, ...runLogs].join('\n');
      expect(logs.length).toBeGreaterThan(0);
      expect(all).not.toContain(SENTINEL);
      expect(all).not.toContain('Usage based pricing');
      for (const line of logs) expect(Object.keys(JSON.parse(line)).sort()).toEqual(expect.arrayContaining(['hash']));
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });
});

describe('POST /api/pdf', () => {
  const post = (body: unknown, headers: Record<string, string> = ownerHeaders()) =>
    makePdf({ getDb: () => db, blob, log })(new Request(`${BASE}/api/pdf`, { method: 'POST', headers, body: JSON.stringify(body) }));

  it('needs the owner', async () => {
    expect((await post({ hash: 'a'.repeat(64), name: 'x.pdf' }, { 'content-type': 'application/json' })).status).toBe(401);
  });

  it('metadata send after a client upload returns { job }', async () => {
    const bytes = fixture('text.pdf');
    await blob.put(blobPathFor(sha(bytes)), bytes);
    const res = await post({ hash: sha(bytes), name: 'notes.pdf' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ job: { fileHash: sha(bytes), status: 'queued' } });
  });

  it('a small file can come inline as base64 and is stored privately', async () => {
    const bytes = fixture('text.pdf');
    const res = await post({ name: 'notes.pdf', file: Buffer.from(bytes).toString('base64'), text: 'ignored', pages: 99 });
    const body = await res.json();
    expect(body).toMatchObject({ job: { fileHash: sha(bytes) } });
    expect(blob.files.has(blobPathFor(sha(bytes)))).toBe(true);
    const [item] = await db.select().from(items);
    expect(item!.text).toContain(SENTINEL); // server text, not the client's 'ignored'
  });

  it('an unexpected intake error answers a fixed 500 and logs no PDF text', async () => {
    const bytes = fixture('text.pdf');
    await blob.put(blobPathFor(sha(bytes)), bytes);
    // the items insert (whose params carry the extracted text) fails
    await db.execute(sql`create function pmds_boom() returns trigger language plpgsql as $$ begin raise exception 'boom'; end $$`);
    await db.execute(sql`create trigger pmds_boom before insert on items for each row execute function pmds_boom()`);
    const errs: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { errs.push(a.map((x) => (x instanceof Error ? `${x.message} ${String(x.cause)}` : String(x))).join(' ')); });
    try {
      const res = await post({ hash: sha(bytes), name: 'notes.pdf' });
      expect(res.status).toBe(500);
      const text = await res.text();
      expect(text).not.toContain(SENTINEL);
      expect(JSON.parse(text)).toEqual({ error: 'could not take in the PDF; try again' });
    } finally {
      spy.mockRestore();
    }
    expect(errs.join('\n')).toContain(sha(bytes).slice(0, 12));
    expect(errs.join('\n')).toMatch(/P0001/);
    expect(errs.join('\n')).not.toContain(SENTINEL);
  });

  it('a file that was never uploaded is a 400', async () => {
    expect((await post({ hash: 'b'.repeat(64), name: 'x.pdf' })).status).toBe(400);
  });

  describe('client-upload token handshake (handleUpload)', () => {
    beforeEach(() => vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'vercel_blob_rw_teststore123_secretsecretsecret'));
    const tokenReq = (pathname: string) => ({
      type: 'blob.generate-client-token',
      payload: { pathname, multipart: false, clientPayload: null },
    });

    it('issues a token restricted to PDFs, 25 MB, at pdf/<sha256>.pdf', async () => {
      const pathname = `pdf/${'c'.repeat(64)}.pdf`;
      const res = await post(tokenReq(pathname));
      expect(res.status).toBe(200);
      const body = (await res.json()) as { type: string; clientToken: string };
      expect(body.type).toBe('blob.generate-client-token');
      const payload = getPayloadFromClientToken(body.clientToken);
      expect(payload).toMatchObject({ pathname, allowedContentTypes: ['application/pdf'], maximumSizeInBytes: PDF_MAX_BYTES });
    });

    it('409 "already stored" for a hash that is ingested or has a job in flight; the token never overwrites', async () => {
      const bytes = fixture('text.pdf');
      await send(bytes);
      const res = await post(tokenReq(`pdf/${sha(bytes)}.pdf`));
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'already stored', code: PDF_UPLOAD_CONFLICT.known });
      const fresh = await post(tokenReq(`pdf/${'e'.repeat(64)}.pdf`));
      const payload = getPayloadFromClientToken(((await fresh.json()) as { clientToken: string }).clientToken);
      expect(payload.allowOverwrite).toBe(false);
    });

    it('orphan blob (upload done, metadata never sent): 409 blob_exists, then the metadata POST ingests it', async () => {
      const bytes = fixture('text.pdf');
      const hash = sha(bytes);
      await blob.put(blobPathFor(hash), bytes); // the tab closed before the metadata POST
      const res = await post(tokenReq(`pdf/${hash}.pdf`));
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'already stored', code: PDF_UPLOAD_CONFLICT.blobExists });
      // the client skips the upload and sends the metadata
      const meta = await post({ hash, name: 'notes.pdf' });
      expect(await meta.json()).toMatchObject({ job: { fileHash: hash, status: 'queued' } });
      const [item] = await db.select().from(items);
      expect(item).toMatchObject({ contentHash: hash });
      expect(item!.text).toContain(SENTINEL); // re-extracted from the stored bytes
      // and now the hash is known
      expect(await (await post(tokenReq(`pdf/${hash}.pdf`))).json()).toEqual({ error: 'already stored', code: PDF_UPLOAD_CONFLICT.known });
    });

    it('orphan blob whose bytes do not match the hash: the metadata POST rejects and clears it', async () => {
      const hash = sha(fixture('text.pdf'));
      await blob.put(blobPathFor(hash), fixture('scanned.pdf'));
      expect((await post(tokenReq(`pdf/${hash}.pdf`))).status).toBe(409);
      const meta = await post({ hash, name: 'notes.pdf' });
      expect(await meta.json()).toEqual({ rejected: 'file does not match its hash' });
      expect(blob.files.size).toBe(0);
      expect(await db.select().from(pdfJobs)).toHaveLength(0);
      // cleared, so the next attempt gets a token and uploads afresh
      expect((await post(tokenReq(`pdf/${hash}.pdf`))).status).toBe(200);
    });

    it('refuses a non-owner', async () => {
      const res = await post(tokenReq(`pdf/${'c'.repeat(64)}.pdf`), { 'content-type': 'application/json' });
      expect(res.status).toBe(401);
    });

    it('refuses any other pathname', async () => {
      for (const p of ['pdf/../x.pdf', 'pdf/abc.pdf', `public/${'c'.repeat(64)}.pdf`, `pdf/${'C'.repeat(64)}.pdf`]) {
        expect((await post(tokenReq(p))).status).toBe(400);
      }
    });
  });
});

describe('/api/pdf/:hash and /api/pdf/:hash/file', () => {
  async function seeded() {
    const bytes = fixture('text.pdf');
    const r = await send(bytes);
    if (!('job' in r)) throw new Error('expected a job');
    return { bytes, hash: sha(bytes), job: r.job };
  }
  const req = (path: string, method: string, headers: Record<string, string> = ownerHeaders()) =>
    new Request(`${BASE}${path}`, { method, headers });

  it('HEAD is 200 when known, 404 when not', async () => {
    const { hash } = await seeded();
    const head = makePdfHead({ getDb: () => db });
    expect((await head(req(`/api/pdf/${hash}`, 'HEAD'))).status).toBe(200);
    expect((await head(req(`/api/pdf/${'d'.repeat(64)}`, 'HEAD'))).status).toBe(404);
    expect((await head(req(`/api/pdf/${hash}`, 'HEAD', {}))).status).toBe(401);
  });

  it('file route streams the PDF to the owner with private headers', async () => {
    const { bytes, hash } = await seeded();
    const res = await makePdfFile({ getDb: () => db, blob })(req(`/api/pdf/${hash}/file`, 'GET'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(res.headers.get('content-disposition')).toMatch(/^inline/);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
  });

  it('file route 403s for a non-owner', async () => {
    const { hash } = await seeded();
    const file = makePdfFile({ getDb: () => db, blob });
    expect((await file(req(`/api/pdf/${hash}/file`, 'GET', {}))).status).toBe(403);
    const wrong = { cookie: `${OWNER_COOKIE}=${'0'.repeat(64)}` };
    expect((await file(req(`/api/pdf/${hash}/file`, 'GET', wrong))).status).toBe(403);
  });

  it('DELETE cascades to blob, item, source and submission; stories keep quotes and show "source deleted"', async () => {
    const { hash, job } = await seeded();
    const [item] = await db.select().from(items);
    const story = JSON.parse(readFileSync(new URL('../fixtures/stories/valid.json', import.meta.url), 'utf8'));
    story.source = { title: 'Pricing Research Fixture', url: fileRouteFor(hash), publisher: 'Your PDF', date: '2026-01-15', embedPolicy: 'iframe', paywall: 'free' };
    const before = structuredClone(story.slides);
    const [st] = await db.insert(stories).values({ itemId: item!.id, json: story, status: 'published' }).returning();
    await db.update(pdfJobs).set({ status: 'ready', storyId: st!.id }).where(eq(pdfJobs.id, job.id));

    const res = await makePdfDelete({ getDb: () => db, blob, log })(req(`/api/pdf/${hash}`, 'DELETE'));
    expect(res.status).toBe(200);
    expect(blob.files.size).toBe(0);
    expect(blob.deleted).toContain(blobPathFor(hash));
    expect(await db.select().from(items)).toHaveLength(0);
    expect(await db.select().from(sources)).toHaveLength(0);
    expect(await db.select().from(submissions)).toHaveLength(0);

    const [after] = await db.select().from(stories);
    expect(after!.itemId).toBeNull();
    expect(after!.json.source.url).toBe('');
    expect(after!.json.source.publisher).toBe(SOURCE_DELETED_PUBLISHER);
    expect(after!.json.source.embedPolicy).toBe('external');
    expect(after!.json.slides).toEqual(before); // quotes kept
    expect(parseStory(after!.json).ok).toBe(true); // still schema-valid

    expect((await makePdfHead({ getDb: () => db })(req(`/api/pdf/${hash}`, 'HEAD'))).status).toBe(404);
    const file = await makePdfFile({ getDb: () => db, blob })(req(`/api/pdf/${hash}/file`, 'GET'));
    expect(file.status).toBe(404);
    expect((await makePdfDelete({ getDb: () => db, blob, log })(req(`/api/pdf/${hash}`, 'DELETE'))).status).toBe(404);
  });

  it('DELETE fails an active job so the runner never picks up a deleted file', async () => {
    const { hash, job } = await seeded();
    await makePdfDelete({ getDb: () => db, blob, log })(req(`/api/pdf/${hash}`, 'DELETE'));
    const [j] = await db.select().from(pdfJobs).where(eq(pdfJobs.id, job.id));
    expect(j!.status).toBe('failed');
  });

  it('DELETE needs the owner', async () => {
    const { hash } = await seeded();
    expect((await makePdfDelete({ getDb: () => db, blob, log })(req(`/api/pdf/${hash}`, 'DELETE', {}))).status).toBe(401);
    expect(await db.select().from(items)).toHaveLength(1);
  });
});
