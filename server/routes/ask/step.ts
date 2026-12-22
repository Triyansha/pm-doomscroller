// POST /api/ask/:id/step (owner only): moves the ask job one state (server/ask/job.ts) and answers
// { job }. 404 for an unknown id. A ready job whose story was retired later is returned as it is;
// the app handles the missing story. Never logs the question.
import { requireOwner } from '../../auth.js';
import { error, json, withDeps, type Deps } from '../../http.js';
import { AskJobNotFound, stepAsk } from '../../ask/job.js';
import { pdfLlm } from '../../pdf/job.js';
import { safeErr } from '../../pdf/safe-err.js';

export function askIdParam(req: Request): string {
  const url = new URL(req.url);
  const q = url.searchParams.get('id');
  if (q) return q;
  const m = url.pathname.match(/\/api\/ask\/([^/]+)\/step/);
  return m ? decodeURIComponent(m[1]!) : '';
}

export function makeAskStep(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return {
    async POST(req: Request): Promise<Response> {
      const auth = await requireOwner(req);
      if (auth instanceof Response) return auth;
      const id = askIdParam(req);
      try {
        const job = await stepAsk(
          { db: deps.getDb(), llm: pdfLlm(deps.getLlm), now: deps.now(), fetcher: deps.fetcher },
          id,
        );
        return json({ job });
      } catch (e) {
        if (e instanceof AskJobNotFound) return error(404, 'no such job');
        console.error(`POST ask step ${id}: ${safeErr(e)}`);
        return error(500, 'step failed; try again');
      }
    },
  };
}

export const { POST } = makeAskStep();
