// POST /api/submit { url } -> { status, reason, id }. Owner only. See server/submit.ts for the rules.
import { z } from 'zod';
import { requireOwner } from '../server/auth.js';
import { error, json, withDeps, type Deps, type LookupFn } from '../server/http.js';
import { MAX_URL_LENGTH, submitUrl } from '../server/submit.js';

/** Request bodies above this are refused (413) before JSON.parse. */
export const MAX_BODY_BYTES = 16 * 1024;
const BodySchema = z.object({ url: z.string().min(1).max(MAX_URL_LENGTH) });

export function makeSubmit(d: Partial<Deps> & { lookup?: LookupFn } = {}) {
  const deps = withDeps(d);
  return async function POST(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    // a URL is at most 2 KB; refuse a bigger body before parsing it
    if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return error(413, 'request body too large');
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return error(413, 'request body too large');
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return error(400, 'body must be JSON');
    }
    const body = BodySchema.safeParse(raw);
    if (!body.success) return error(400, 'body must be { url: string }');
    return json(await submitUrl(deps.getDb(), { fetcher: deps.fetcher, lookup: d.lookup, now: deps.now() }, body.data.url));
  };
}

export const POST = makeSubmit();
