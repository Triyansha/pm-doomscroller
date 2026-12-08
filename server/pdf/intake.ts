// Private PDF intake (TD §4.11, PRD U2, Task 23).
//
// Flow: the client hashes the file (SHA-256), uploads it straight to Vercel Blob with
// `@vercel/blob/client` upload() at pdf/<sha256>.pdf (private access; the token comes from the
// handleUpload handshake in api/pdf/index.ts), then POSTs the metadata. intakePdf then:
//   1. dedupes by hash: an active job → { duplicate: job }; an ingested file whose last job is
//      ready → { duplicate: job }; a failed one gets a fresh queued job on the same item;
//   2. checks the stored blob's size (≤ 25 MB) before downloading it;
//   3. downloads it, checks its SHA-256 matches the claimed hash, and re-extracts the text with
//      pdf.js on the server (the client's text is never trusted);
//   4. rejects: "over 25 MB", "password-protected", "over 200 pages", "no text layer" (< 200
//      characters over the first 5 pages), "not a readable PDF", "file does not match its hash".
//      A rejected file's blob is deleted and a `submissions` row records the reason;
//   5. writes sources (private_pdf, private, external), items (origin pdf, content_hash = sha256,
//      no text TTL), submissions (pdf, queued) and a queued pdf_jobs row. Task 24 runs the job.
//
// Logs carry only the hash, title, page count and outcome: never PDF text.
// The item's status is 'pdf_job' (not 'new') so the twice-daily batch pipeline (extract, triage,
// select) never picks it up; the PDF job runner owns it.
import { createHash } from 'node:crypto';
import { and, desc, eq, notInArray, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { items, pdfJobs, sources, stories, submissions } from '../db/schema.js';
import type { Story } from '../../shared/schema.js';
import type { PdfUploadConflictCode } from '../../shared/pdf-upload.js';

export const PDF_MAX_BYTES = 25 * 1024 * 1024;
export const PDF_MAX_PAGES = 200;
export const PDF_MIN_TEXT_CHARS = 200;
export const PDF_TEXT_CHECK_PAGES = 5;
/** Stored text cap (the story writer reads at most this much). */
export const PDF_MAX_TEXT_CHARS = 400_000;

export const REJECT = {
  tooBig: 'over 25 MB',
  encrypted: 'password-protected',
  tooManyPages: 'over 200 pages',
  noText: 'no text layer',
  unreadable: 'not a readable PDF',
  hashMismatch: 'file does not match its hash',
} as const;

/** Stories built from a deleted PDF keep their quotes; their source shows this publisher and an empty url. */
export const SOURCE_DELETED_PUBLISHER = 'Your PDF (source deleted)';

export const HASH_RE = /^[0-9a-f]{64}$/;
export const BLOB_PATH_RE = /^pdf\/[0-9a-f]{64}\.pdf$/;
export const blobPathFor = (hash: string) => `pdf/${hash}.pdf`;
export const fileRouteFor = (hash: string) => `/api/pdf/${hash}/file`;
const normalizedUrlFor = (hash: string) => `pdf:${hash}`;
export const sha256Hex = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** The four Blob calls this feature needs; production uses vercelBlobStore(), tests an in-memory fake. */
export interface BlobStore {
  /**
   * Stores a new blob. Never overwrites: when the pathname already exists the stored bytes are
   * kept and `{ existed: true }` is returned (callers re-verify the stored bytes' hash).
   */
  put(pathname: string, body: Uint8Array): Promise<{ existed: boolean }>;
  get(pathname: string): Promise<{ stream: ReadableStream<Uint8Array>; size: number; contentType: string } | null>;
  head(pathname: string): Promise<{ size: number; contentType: string } | null>;
  del(pathname: string): Promise<void>;
}

/** Vercel Blob, private access. The token is BLOB_READ_WRITE_TOKEN (read by @vercel/blob). */
export function vercelBlobStore(): BlobStore {
  const lib = () => import('@vercel/blob');
  return {
    async put(pathname, body) {
      const { put, head } = await lib();
      try {
        await put(pathname, Buffer.from(body), {
          access: 'private', contentType: 'application/pdf', addRandomSuffix: false, allowOverwrite: false,
        });
        return { existed: false };
      } catch (e) {
        // Blob refuses an existing pathname (allowOverwrite: false) with a bad_request error whose
        // wording is not part of the API, so confirm by looking: if the blob is there, it existed.
        const there = await head(pathname).then(() => true, () => false);
        if (there) return { existed: true };
        throw e;
      }
    },
    async get(pathname) {
      const { get } = await lib();
      const r = await get(pathname, { access: 'private', useCache: false });
      if (!r || r.statusCode !== 200) return null;
      return { stream: r.stream, size: r.blob.size, contentType: r.blob.contentType };
    },
    async head(pathname) {
      const { head, BlobNotFoundError } = await lib();
      try {
        const h = await head(pathname);
        return { size: h.size, contentType: h.contentType };
      } catch (e) {
        if (e instanceof BlobNotFoundError) return null;
        throw e;
      }
    },
    async del(pathname) {
      const { del } = await lib();
      await del(pathname);
    },
  };
}

export type Log = (line: string) => void;
/** One JSON line: only hash, title, pages and the outcome. Never text. */
function logLine(log: Log, f: { action: string; hash: string; title?: string; pages?: number; reason?: string }) {
  log(JSON.stringify({ evt: 'pdf', ...f }));
}

// ---------------------------------------------------------------------------------------------
// Extraction (pdf.js legacy build, in the function)

export type Extracted =
  | { ok: true; title: string | null; pages: number; text: string; pdfDate?: string }
  | { ok: false; reason: string };

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
let pdfjsP: Promise<PdfJs> | undefined;
function loadPdfJs(): Promise<PdfJs> {
  return (pdfjsP ??= (async () => {
    // Register the worker in-process (Node has no Web Workers; pdf.js then runs it on the main
    // thread). A literal import also makes Vercel's file tracing bundle the worker module.
    const g = globalThis as { pdfjsWorker?: unknown };
    // @ts-expect-error the worker module ships without type declarations
    g.pdfjsWorker ??= await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
    return import('pdfjs-dist/legacy/build/pdf.mjs');
  })());
}

const JUNK_TITLE = /^(document|untitled|microsoft word|presentation|slide|print|title)\b/i;

/** Wall-clock budget for one extraction, checked between pages; past it the file is unreadable. */
export const PDF_EXTRACT_DEADLINE_MS = 60_000;

/**
 * Parses `bytes` as an untrusted PDF: size cap, page cap, password check, text-layer check, a
 * 60 s deadline checked between pages, and any error while reading a page → "not a readable PDF".
 */
export async function extractPdf(
  bytes: Uint8Array,
  opts: { deadlineMs?: number; now?: () => number } = {},
): Promise<Extracted> {
  const now = opts.now ?? Date.now;
  const deadline = now() + (opts.deadlineMs ?? PDF_EXTRACT_DEADLINE_MS);
  const unreadable = { ok: false, reason: REJECT.unreadable } as const;
  if (bytes.byteLength > PDF_MAX_BYTES) return { ok: false, reason: REJECT.tooBig };
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  if (!head.includes('%PDF-')) return unreadable;

  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes), // pdf.js takes ownership of the buffer
    verbosity: 0, // errors only; pdf.js never logs page text, but keep the log quiet anyway
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    stopAtErrors: false,
  });
  try {
    let doc;
    try {
      doc = await task.promise;
    } catch (e) {
      const name = (e as { name?: string })?.name;
      return name === 'PasswordException' ? { ok: false, reason: REJECT.encrypted } : unreadable;
    }
    const pages = doc.numPages;
    if (pages < 1 || now() > deadline) return unreadable;
    if (pages > PDF_MAX_PAGES) return { ok: false, reason: REJECT.tooManyPages };

    const pageTexts: string[] = [];
    for (let i = 1; i <= pages; i++) {
      if (now() > deadline) return unreadable;
      try {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        pageTexts.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' '));
        page.cleanup();
      } catch {
        return unreadable; // a malformed page: reject (the caller deletes the blob and logs the reason)
      }
      if (i === Math.min(pages, PDF_TEXT_CHECK_PAGES)) {
        const early = pageTexts.join(' ').replace(/\s+/g, ' ').trim();
        if (early.length < PDF_MIN_TEXT_CHARS) return { ok: false, reason: REJECT.noText };
      }
    }
    if (now() > deadline) return unreadable;
    const meta = await doc.getMetadata().catch(() => null);
    const info = (meta?.info ?? {}) as { Title?: unknown; CreationDate?: unknown };
    const rawTitle = typeof info.Title === 'string' ? info.Title.trim() : '';
    const title = rawTitle.length > 3 && !JUNK_TITLE.test(rawTitle) ? rawTitle.slice(0, 300) : null;
    const cd = typeof info.CreationDate === 'string' ? info.CreationDate.match(/D:(\d{4})(\d{2})(\d{2})/) : null;
    return {
      ok: true,
      title,
      pages,
      text: pageTexts.join('\n').slice(0, PDF_MAX_TEXT_CHARS),
      pdfDate: cd ? `${cd[1]}-${cd[2]}-${cd[3]}` : undefined,
    };
  } finally {
    await task.destroy().catch(() => {});
  }
}

/** "q3-pricing_notes.pdf" → "Q3 Pricing Notes". */
export function titleFromName(name: string): string {
  const t = name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (t || 'Untitled PDF').replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 300);
}

async function readCapped(stream: ReadableStream<Uint8Array>, max: number): Promise<Uint8Array | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(n);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Intake

export type PdfJob = typeof pdfJobs.$inferSelect;
export type IntakeResult = { job: PdfJob } | { duplicate: PdfJob } | { rejected: string };
export interface IntakeCtx {
  blob: BlobStore;
  log: Log;
}
export interface IntakeInput {
  /** SHA-256 the client computed; the blob must be at pdf/<hash>.pdf. Optional when `bytes` is given. */
  hash?: string;
  /** File name, the title fallback. */
  name: string;
  /** Client-side date guess (YYYY-MM-DD), used only when the PDF metadata has none. */
  pdfDate?: string;
  /** Small files may come inline (base64-decoded by the route); they are stored in Blob here. */
  bytes?: Uint8Array;
}

/** Thrown for a request the route should answer with 400 (not a rejection of the file). */
export class PdfInputError extends Error {
  override name = 'PdfInputError';
}

/** Thrown when an upload would land on a file that is already stored (the route answers 409). */
export class PdfConflictError extends Error {
  override name = 'PdfConflictError';
  constructor(readonly code: PdfUploadConflictCode) {
    super('already stored');
  }
}

/** Job statuses that no longer block a new job (the partial unique index on pdf_jobs agrees). */
const FINISHED = ['ready', 'failed'];
const activeJob = (db: Db, hash: string) =>
  db.select().from(pdfJobs)
    .where(and(eq(pdfJobs.fileHash, hash), notInArray(pdfJobs.status, FINISHED)))
    .limit(1)
    .then((r) => r[0]);
const latestJob = (db: Db, hash: string) =>
  db.select().from(pdfJobs).where(eq(pdfJobs.fileHash, hash)).orderBy(desc(pdfJobs.createdAt)).limit(1).then((r) => r[0]);
const pdfItem = (db: Db, hash: string) =>
  db.select().from(items).where(eq(items.normalizedUrl, normalizedUrlFor(hash))).limit(1).then((r) => r[0]);

async function logSubmission(db: Db, hash: string, status: 'duplicate' | 'rejected', reason: string, ids: { sourceId?: string; itemId?: string } = {}) {
  await db.insert(submissions).values({ kind: 'pdf', fileHash: hash, status, reason, ...ids });
}

/** Inserts a queued job, or returns the active one if a concurrent send won the partial unique index. */
async function queueJob(db: Db, hash: string): Promise<IntakeResult> {
  const [job] = await db.insert(pdfJobs).values({ fileHash: hash, status: 'queued', stepNote: 'Sent' }).onConflictDoNothing().returning();
  if (job) return { job };
  const running = await activeJob(db, hash);
  if (running) return { duplicate: running };
  throw new Error('pdf job insert conflicted but no active job was found');
}

export async function intakePdf(db: Db, ctx: IntakeCtx, input: IntakeInput): Promise<IntakeResult> {
  let hash = input.hash;
  if (input.bytes) {
    const actual = sha256Hex(input.bytes);
    // nothing was stored for an inline file, so never delete the blob at the claimed path
    if (hash && hash !== actual) return reject(db, ctx, hash, REJECT.hashMismatch, false);
    hash = actual;
    if (input.bytes.byteLength > PDF_MAX_BYTES) return reject(db, ctx, hash, REJECT.tooBig, false);
  }
  if (!hash || !HASH_RE.test(hash)) throw new PdfInputError('hash must be a lowercase hex SHA-256');
  const path = blobPathFor(hash);

  // 1. dedupe before touching the file
  const running = await activeJob(db, hash);
  const existing = await pdfItem(db, hash);
  if (running) {
    await logSubmission(db, hash, 'duplicate', 'Already being turned into a story', { sourceId: existing?.sourceId, itemId: existing?.id });
    logLine(ctx.log, { action: 'duplicate', hash, title: existing?.title });
    return { duplicate: running };
  }
  if (existing) {
    const last = await latestJob(db, hash);
    if (last && last.status !== 'failed') {
      await logSubmission(db, hash, 'duplicate', 'Already in your registry', { sourceId: existing.sourceId, itemId: existing.id });
      logLine(ctx.log, { action: 'duplicate', hash, title: existing.title });
      return { duplicate: last };
    }
    // the last attempt failed (or there was none): queue a fresh job on the stored file
    const r = await queueJob(db, hash);
    logLine(ctx.log, { action: 'job' in r ? 'requeued' : 'duplicate', hash, title: existing.title });
    return r;
  }

  // 2. the stored file: size from metadata before downloading. An inline file never replaces a
  // stored one (put does not overwrite); whatever is stored is re-hashed below.
  if (input.bytes) await ctx.blob.put(path, input.bytes);
  const meta = await ctx.blob.head(path);
  if (!meta) throw new PdfInputError('upload the file first: no blob at pdf/<hash>.pdf');
  if (meta.size > PDF_MAX_BYTES) return reject(db, ctx, hash, REJECT.tooBig);

  // 3. download, verify the hash, extract on the server
  const got = await ctx.blob.get(path);
  if (!got) throw new PdfInputError('upload the file first: no blob at pdf/<hash>.pdf');
  const bytes = await readCapped(got.stream, PDF_MAX_BYTES);
  if (!bytes) return reject(db, ctx, hash, REJECT.tooBig);
  if (sha256Hex(bytes) !== hash) return reject(db, ctx, hash, REJECT.hashMismatch);
  const ex = await extractPdf(bytes);
  if (!ex.ok) return reject(db, ctx, hash, ex.reason);

  // 4. registry rows and the job
  const title = ex.title ?? titleFromName(input.name);
  const dateStr = ex.pdfDate ?? (input.pdfDate && /^\d{4}-\d{2}-\d{2}$/.test(input.pdfDate) ? input.pdfDate : undefined);
  const publishedAt = dateStr && !Number.isNaN(Date.parse(`${dateStr}T00:00:00Z`)) ? new Date(`${dateStr}T00:00:00Z`) : null;
  const result = await db.transaction(async (tx) => {
    await tx.insert(sources).values({
      slug: `pdf-${hash}`, name: title, kind: 'private_pdf', visibility: 'private', embedPolicy: 'external',
      origin: 'pdf', blobPath: path, tosAutomation: 'allowed', imageReuse: 'no',
    }).onConflictDoNothing();
    const [src] = await tx.select().from(sources).where(eq(sources.slug, `pdf-${hash}`));
    await tx.insert(items).values({
      sourceId: src!.id, kind: 'pdf', url: fileRouteFor(hash), normalizedUrl: normalizedUrlFor(hash), title,
      publishedAt, contentHash: hash, text: ex.text, textExpiresAt: null, extractMode: 'pdf', origin: 'pdf', status: 'pdf_job',
    }).onConflictDoNothing();
    const [item] = await tx.select().from(items).where(eq(items.normalizedUrl, normalizedUrlFor(hash)));
    const r = await queueJob(tx as unknown as Db, hash);
    await tx.insert(submissions).values({
      kind: 'pdf', fileHash: hash, status: 'job' in r ? 'queued' : 'duplicate',
      reason: 'job' in r ? null : 'Already being turned into a story', sourceId: src!.id, itemId: item!.id,
    });
    return r;
  });
  logLine(ctx.log, { action: 'job' in result ? 'queued' : 'duplicate', hash, title, pages: ex.pages });
  return result;
}

async function reject(db: Db, ctx: IntakeCtx, hash: string, reason: string, stored = true): Promise<IntakeResult> {
  // never keep a file we refused; only touch the blob at a well-formed path
  if (stored && HASH_RE.test(hash)) await ctx.blob.del(blobPathFor(hash)).catch(() => {});
  await logSubmission(db, hash, 'rejected', reason);
  logLine(ctx.log, { action: 'rejected', hash, reason });
  return { rejected: reason };
}

// ---------------------------------------------------------------------------------------------
// HEAD and DELETE

/** Known = ingested (an item exists) or a job is in flight. */
export async function pdfKnown(db: Db, hash: string): Promise<boolean> {
  return !!(await pdfItem(db, hash)) || !!(await activeJob(db, hash));
}

/** The registry item for a hash, if the file is stored (the file route serves only these). */
export const pdfItemFor = pdfItem;

/**
 * Rewrites a story whose source was the deleted PDF: source.url '' (the strict schema needs a
 * string; '' is the "no source" marker the reader and lint already skip), publisher
 * SOURCE_DELETED_PUBLISHER, embedPolicy 'external'. Any other link to the file route is blanked
 * too. Slides, quotes and everything else are untouched.
 */
export function markSourceDeleted(story: Story, hash: string): Story {
  const route = fileRouteFor(hash);
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) o[k] = k === 'url' && x === route ? '' : walk(x);
      return o;
    }
    return v;
  };
  const out = walk(story) as Story;
  out.source = { ...out.source, url: '', publisher: SOURCE_DELETED_PUBLISHER, embedPolicy: 'external' };
  return out;
}

/**
 * Deletes a private PDF: the blob first (so a failure leaves the rows and DELETE can be retried,
 * never an orphaned private file), then in one transaction the submissions, the item (and its
 * text), the source; stories keep their quotes but show "source deleted"; an active job is
 * failed so the runner never picks up a deleted file. Returns false when the hash is unknown.
 */
export async function deletePdf(db: Db, ctx: IntakeCtx, hash: string): Promise<{ deleted: boolean; stories: number }> {
  const item = await pdfItem(db, hash);
  const [src] = await db.select().from(sources).where(eq(sources.slug, `pdf-${hash}`));
  const subs = await db.select({ id: submissions.id }).from(submissions).where(and(eq(submissions.kind, 'pdf'), eq(submissions.fileHash, hash)));
  const running = await activeJob(db, hash);
  if (!item && !src && !subs.length && !running) return { deleted: false, stories: 0 };

  await ctx.blob.del(blobPathFor(hash));
  const n = await db.transaction(async (tx) => {
    const route = fileRouteFor(hash);
    const touched = await tx.select().from(stories).where(
      item
        ? or(eq(stories.itemId, item.id), sql`${stories.json}->'source'->>'url' = ${route}`)
        : sql`${stories.json}->'source'->>'url' = ${route}`,
    );
    for (const st of touched) {
      await tx.update(stories).set({ json: markSourceDeleted(st.json, hash), itemId: null }).where(eq(stories.id, st.id));
    }
    await tx.delete(submissions).where(
      or(
        and(eq(submissions.kind, 'pdf'), eq(submissions.fileHash, hash)),
        item ? eq(submissions.itemId, item.id) : sql`false`,
        src ? eq(submissions.sourceId, src.id) : sql`false`,
      ),
    );
    await tx.update(pdfJobs).set({ status: 'failed', error: 'source deleted', leaseUntil: null, updatedAt: new Date() })
      .where(and(eq(pdfJobs.fileHash, hash), notInArray(pdfJobs.status, FINISHED)));
    if (item) await tx.delete(items).where(eq(items.id, item.id));
    if (src) await tx.delete(sources).where(eq(sources.id, src.id));
    return touched.length;
  });
  logLine(ctx.log, { action: 'deleted', hash });
  return { deleted: true, stories: n };
}
