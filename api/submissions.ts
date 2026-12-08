// GET /api/submissions -> { submissions } the last 100, newest first, with status, reason and commit_sha.
import { requireOwner } from '../server/auth.js';
import { json, withDeps, type Deps } from '../server/http.js';
import { listSubmissions } from '../server/submit.js';

export function makeSubmissions(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    return json({ submissions: await listSubmissions(deps.getDb(), 100) });
  };
}

export const GET = makeSubmissions();
