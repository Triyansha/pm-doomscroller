// POST /api/submit { url } -> { status, reason, id }. Owner only. See server/submit.ts for the rules.
import { z } from 'zod';
import { requireOwner } from '../server/auth.js';
import { error, json, withDeps, type Deps, type LookupFn } from '../server/http.js';
import { submitUrl } from '../server/submit.js';

const BodySchema = z.object({ url: z.string().min(1).max(4096) });

export function makeSubmit(d: Partial<Deps> & { lookup?: LookupFn } = {}) {
  const deps = withDeps(d);
  return async function POST(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return error(400, 'body must be JSON');
    }
    const body = BodySchema.safeParse(raw);
    if (!body.success) return error(400, 'body must be { url: string }');
    return json(await submitUrl(deps.getDb(), { fetcher: deps.fetcher, lookup: d.lookup, now: deps.now() }, body.data.url));
  };
}

export const POST = makeSubmit();
