// GET /api/pdf/:hash/file: streams the private PDF to the owner only (403 otherwise). Same-origin
// framing is allowed because the in-app reader shows it in an iframe; nothing is cached.
import { requireOwner } from '../../../server/auth.js';
import { error } from '../../../server/http.js';
import { hashParam, withPdfDeps, type PdfDeps } from '../../../server/pdf/deps.js';
import { blobPathFor, HASH_RE, pdfItemFor } from '../../../server/pdf/intake.js';

export function makePdfFile(d: Partial<PdfDeps> = {}) {
  const deps = withPdfDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return error(auth.status === 401 ? 403 : auth.status, 'owner only');
    const hash = hashParam(req);
    if (!HASH_RE.test(hash)) return error(400, 'hash must be a lowercase hex SHA-256');
    // serve only files in the registry: rejected or deleted files are never served
    if (!(await pdfItemFor(deps.getDb(), hash))) return error(404, 'no such PDF');
    const got = await deps.blob.get(blobPathFor(hash));
    if (!got) return error(404, 'no such PDF');
    return new Response(got.stream, {
      status: 200,
      headers: {
        'content-type': 'application/pdf',
        'content-length': String(got.size),
        'content-disposition': `inline; filename="${hash.slice(0, 12)}.pdf"`,
        'x-frame-options': 'SAMEORIGIN',
        'x-content-type-options': 'nosniff',
        'cache-control': 'private, no-store',
      },
    });
  };
}

export const GET = makePdfFile();
