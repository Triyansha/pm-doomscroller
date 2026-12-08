// HEAD /api/pdf/:hash → 200 if the file is known (ingested or a job in flight), else 404. The
//   client calls it after hashing to skip uploading a duplicate.
// DELETE /api/pdf/:hash → cascades to the blob, the item and its text, the source and the
//   submissions; stories built from the file keep their quotes and show "source deleted".
import { requireOwner } from '../../server/auth.js';
import { error, json } from '../../server/http.js';
import { hashParam, withPdfDeps, type PdfDeps } from '../../server/pdf/deps.js';
import { deletePdf, HASH_RE, pdfKnown } from '../../server/pdf/intake.js';

export function makePdfHead(d: Partial<PdfDeps> = {}) {
  const deps = withPdfDeps(d);
  return async function HEAD(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return new Response(null, { status: auth.status });
    const hash = hashParam(req);
    if (!HASH_RE.test(hash)) return new Response(null, { status: 400 });
    const known = await pdfKnown(deps.getDb(), hash);
    return new Response(null, { status: known ? 200 : 404, headers: { 'cache-control': 'no-store' } });
  };
}

export function makePdfDelete(d: Partial<PdfDeps> = {}) {
  const deps = withPdfDeps(d);
  return async function DELETE(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    const hash = hashParam(req);
    if (!HASH_RE.test(hash)) return error(400, 'hash must be a lowercase hex SHA-256');
    const r = await deletePdf(deps.getDb(), deps, hash);
    return r.deleted ? json(r) : error(404, 'no such PDF');
  };
}

export const HEAD = makePdfHead();
export const DELETE = makePdfDelete();
