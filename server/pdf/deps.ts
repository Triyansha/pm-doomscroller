// Dependencies of the /api/pdf routes: the shared handler Deps plus the Blob store and the log sink.
import { withDeps, type Deps } from '../http.js';
import { vercelBlobStore, type BlobStore, type Log } from './intake.js';

export interface PdfDeps extends Deps {
  blob: BlobStore;
  log: Log;
}

let blob: BlobStore | undefined;
export const withPdfDeps = (d: Partial<PdfDeps> = {}): PdfDeps => ({
  ...withDeps(d),
  blob: d.blob ?? (blob ??= vercelBlobStore()),
  log: d.log ?? ((line) => console.log(line)),
});

/** The :hash segment: the router (server/router.ts) passes path params as ?hash=; fall back to the path. */
export function hashParam(req: Request): string {
  const url = new URL(req.url);
  const q = url.searchParams.get('hash');
  if (q) return q;
  const m = url.pathname.match(/\/api\/pdf\/([^/]+)/);
  return m ? decodeURIComponent(m[1]!) : '';
}
