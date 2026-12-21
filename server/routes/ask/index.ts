// /api/ask: owner-only "ask by voice" (server/ask/job.ts).
//   GET  → { job: AskJobView | null }  the newest open (finding/writing) job, so a reload picks it up.
//   POST { q } → { match: string[] } (published stories already answer it) | { job } (new or reused);
//                400 for an empty or missing q, 429 { error } when refused (daily or monthly limit).
// Never logs the question.
import { z } from 'zod';
import { requireOwner } from '../../auth.js';
import { error, json, withDeps, type Deps } from '../../http.js';
import { latestOpenAsk, startAsk } from '../../ask/job.js';
import { pdfLlm } from '../../pdf/job.js';
import { safeErr } from '../../pdf/safe-err.js';

const BodySchema = z.object({ q: z.string() });
const MAX_BODY_BYTES = 8 * 1024;

export function makeAsk(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return {
    async GET(req: Request): Promise<Response> {
      const auth = await requireOwner(req);
      if (auth instanceof Response) return auth;
      return json({ job: await latestOpenAsk(deps.getDb(), deps.now()) });
    },
    async POST(req: Request): Promise<Response> {
      const auth = await requireOwner(req);
      if (auth instanceof Response) return auth;
      const text = await req.text();
      if (text.length > MAX_BODY_BYTES) return error(413, 'request body too large');
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        return error(400, 'body must be JSON');
      }
      const body = BodySchema.safeParse(raw);
      if (!body.success || !body.data.q.trim()) return error(400, 'say or type a question');
      try {
        const r = await startAsk(
          { db: deps.getDb(), llm: pdfLlm(deps.getLlm), now: deps.now(), fetcher: deps.fetcher },
          body.data.q,
        );
        if (r.kind === 'match') return json({ match: r.ids });
        if (r.kind === 'refused') return error(429, r.reason);
        return json({ job: r.job });
      } catch (e) {
        console.error(`POST /api/ask failed: ${safeErr(e)}`);
        return error(500, 'could not start; try again');
      }
    },
  };
}

export const { GET, POST } = makeAsk();
