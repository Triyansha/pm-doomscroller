// GET /api/runs/:id (owner cookie): one run for the cost sheet's "Recent runs" detail (TD §12).
//   { run, log, discarded, budget }
//   - run: the runs row without its log; counts.usd is the SUM of cost_ledger.usd for the run, computed
//     on read (never stored, so it can't drift from the ledger).
//   - log: runs.log, `HH:MM:SS step …` lines in LA time.
//   - discarded: this run's stories with status lint_failed or audit_failed; `rules` are the lint
//     errors' rules plus the layout audit's issue kinds.
//   - budget: runs.budget, the budget decision Task 17 wrote (null before selecting).
import { and, eq, inArray, sql } from 'drizzle-orm';
import { requireOwner } from '../../server/auth.js';
import { zeroCounts } from '../../server/counts.js';
import { costLedger, runs, stories } from '../../server/db/schema.js';
import { error, json, withDeps, type Deps } from '../../server/http.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function runId(req: Request): string {
  const url = new URL(req.url);
  return url.searchParams.get('id') ?? decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() ?? '');
}

type Report = { errors?: { rule?: unknown }[]; audit?: { issues?: { kind?: unknown }[] } } | null;
export function rulesOf(report: unknown): string[] {
  const r = report as Report;
  const all = [...(r?.errors ?? []).map((e) => e.rule), ...(r?.audit?.issues ?? []).map((i) => i.kind)];
  return [...new Set(all.filter((x): x is string => typeof x === 'string'))];
}

export function makeRunDetail(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    const id = runId(req);
    if (!UUID.test(id)) return error(404, 'run not found');
    const db = deps.getDb();
    const [row] = await db.select().from(runs).where(eq(runs.id, id));
    if (!row) return error(404, 'run not found');
    const [spent] = await db.select({ usd: sql<string>`coalesce(sum(${costLedger.usd}), 0)` }).from(costLedger).where(eq(costLedger.runId, id));
    const found = await db
      .select({ itemId: stories.itemId, storyId: sql<string>`${stories.json}->>'id'`, status: stories.status, report: stories.lintReport })
      .from(stories)
      .where(and(eq(stories.runId, id), inArray(stories.status, ['lint_failed', 'audit_failed'])))
      .orderBy(stories.id);
    const { log, ...run } = row;
    const counts = { ...zeroCounts(), ...((row.counts as Record<string, unknown> | null) ?? {}), usd: Number(spent?.usd ?? 0) };
    return json({
      run: { ...run, counts },
      log: log ?? '',
      discarded: found.map((f) => ({ itemId: f.itemId, storyId: f.storyId, status: f.status, rules: rulesOf(f.report) })),
      budget: row.budget ?? null,
    });
  };
}

export const GET = makeRunDetail();
