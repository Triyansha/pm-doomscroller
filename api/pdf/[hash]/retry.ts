// POST /api/pdf/:hash/retry: restarts the file's failed story job (back to queued, same row; its
// cost so far stays on it) and kicks its first step. 409 when the latest job did not fail.
import { eq } from 'drizzle-orm';
import { requireOwner } from '../../../server/auth.js';
import { pdfJobs } from '../../../server/db/schema.js';
import { error, json } from '../../../server/http.js';
import { hashParam, withPdfDeps, type PdfDeps } from '../../../server/pdf/deps.js';
import { HASH_RE, pdfItemFor } from '../../../server/pdf/intake.js';
import { jobViews, kickStep, restartFailed, stepOrigin } from '../../../server/pdf/job.js';

export function makePdfRetry(d: Partial<PdfDeps> = {}) {
  const deps = withPdfDeps(d);
  return async function POST(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    const hash = hashParam(req);
    if (!HASH_RE.test(hash)) return error(400, 'hash must be a lowercase hex SHA-256');
    const db = deps.getDb();
    if (!(await pdfItemFor(db, hash))) return error(404, 'no such PDF');
    const job = await restartFailed(db, hash, deps.now());
    if (!job) return error(409, 'no failed job to retry');
    kickStep(deps, stepOrigin(req), job.id);
    const [view] = await jobViews(db, eq(pdfJobs.id, job.id));
    return json({ job: view });
  };
}

export const POST = makePdfRetry();
