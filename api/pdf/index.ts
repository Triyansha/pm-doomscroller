// POST /api/pdf: private PDF intake (TD §4.11, Task 23). Two kinds of body:
//
//  1. The @vercel/blob client-upload handshake. The app calls
//     upload(`pdf/${sha256}.pdf`, file, { access: 'private', handleUploadUrl: '/api/pdf' }), which
//     POSTs { type: 'blob.generate-client-token', payload: { pathname, ... } } here. Owner only;
//     the token allows only application/pdf, at most 25 MB, at exactly pdf/<sha256>.pdf, and never
//     overwrites. The file then goes straight from the browser to Blob, past Vercel's 4.5 MB request-body limit.
//     No onUploadCompleted callback is registered (it needs a public callback URL and carries no
//     file name); the metadata POST below is what starts intake. 'blob.upload-completed' is refused.
//
//     CLIENT CONTRACT (shared/pdf-upload.ts): the token request answers 409
//     { error: 'already stored', code } instead of a token when
//       - code 'known':       an item for the hash is stored or a job is in flight;
//       - code 'blob_exists': a blob is already at pdf/<hash>.pdf with nothing registered (an
//                             earlier upload whose metadata POST never ran, e.g. the tab closed).
//     On either 409 the client skips the upload and sends the metadata POST, which returns
//     { duplicate } or ingests the stored blob after re-hashing it (a mismatch is rejected and the
//     blob cleared, so the next attempt uploads afresh).
//  2. Metadata: { hash, name, title?, pages?, text?, pdfDate?, file? } → { job } | { duplicate }
//     | { rejected }. `text`, `pages` and `title` from the client are ignored: the server
//     re-extracts from the stored file. `file` (base64) is accepted for small files only (Vercel
//     caps bodies at 4.5 MB) and is stored privately by the server.
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { z } from 'zod';
import { requireOwner } from '../../server/auth.js';
import { error, json } from '../../server/http.js';
import { withPdfDeps, type PdfDeps } from '../../server/pdf/deps.js';
import { PDF_UPLOAD_CONFLICT, type PdfUploadConflict } from '../../shared/pdf-upload.js';
import { BLOB_PATH_RE, HASH_RE, intakePdf, PDF_MAX_BYTES, PdfConflictError, PdfInputError, pdfKnown } from '../../server/pdf/intake.js';

/** Big enough for a base64 file just over the cap, so it gets the clear "over 25 MB" rejection. */
export const MAX_BODY_BYTES = Math.ceil((PDF_MAX_BYTES * 4) / 3) + 8 * 1024 * 1024;

const MetaSchema = z.object({
  hash: z.string().regex(HASH_RE).optional(),
  name: z.string().min(1).max(500),
  title: z.string().max(1000).optional(),
  pages: z.number().optional(),
  text: z.string().optional(),
  pdfDate: z.string().max(40).optional(),
  file: z.string().optional(),
}).refine((b) => b.hash || b.file, { message: 'hash or file is required' });

export function makePdf(d: Partial<PdfDeps> = {}) {
  const deps = withPdfDeps(d);
  return async function POST(req: Request): Promise<Response> {
    if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return error(413, 'request body too large');
    const text = await req.text();
    if (text.length > MAX_BODY_BYTES) return error(413, 'request body too large');
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return error(400, 'body must be JSON');
    }
    const type = raw && typeof raw === 'object' ? (raw as { type?: unknown }).type : undefined;

    if (type === 'blob.generate-client-token') {
      const auth = await requireOwner(req);
      if (auth instanceof Response) return auth;
      try {
        const result = await handleUpload({
          request: req,
          body: raw as HandleUploadBody,
          onBeforeGenerateToken: async (pathname) => {
            const again = await requireOwner(req); // the owner cookie rides on this request
            if (again instanceof Response) throw new PdfInputError('owner only');
            if (!BLOB_PATH_RE.test(pathname)) throw new PdfInputError('pathname must be pdf/<sha256>.pdf');
            // a stored (ingested) file or one with a job in flight is never re-uploaded or replaced
            const hash = pathname.slice(4, 68);
            if (await pdfKnown(deps.getDb(), hash)) throw new PdfConflictError(PDF_UPLOAD_CONFLICT.known);
            if (await deps.blob.head(pathname)) throw new PdfConflictError(PDF_UPLOAD_CONFLICT.blobExists);
            return {
              allowedContentTypes: ['application/pdf'],
              maximumSizeInBytes: PDF_MAX_BYTES,
              addRandomSuffix: false,
              allowOverwrite: false, // stored bytes can never be replaced, even by the owner's client
            };
          },
        });
        return json(result);
      } catch (e) {
        if (e instanceof PdfConflictError) {
          const body: PdfUploadConflict = { error: 'already stored', code: e.code };
          return json(body, { status: 409 });
        }
        return error(400, e instanceof PdfInputError ? e.message : 'could not issue an upload token');
      }
    }
    if (typeof type === 'string') return error(400, `unsupported upload event: ${type.slice(0, 60)}`);

    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    const body = MetaSchema.safeParse(raw);
    if (!body.success) return error(400, 'body must be { hash, name } or { name, file }');
    let bytes: Uint8Array | undefined;
    if (body.data.file !== undefined) {
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(body.data.file)) return error(400, 'file must be base64');
      bytes = new Uint8Array(Buffer.from(body.data.file, 'base64'));
    }
    try {
      return json(await intakePdf(deps.getDb(), deps, { hash: body.data.hash, name: body.data.name, pdfDate: body.data.pdfDate, bytes }));
    } catch (e) {
      if (e instanceof PdfInputError) return error(400, e.message);
      throw e;
    }
  };
}

export const POST = makePdf();
