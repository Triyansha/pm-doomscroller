// Starts a story run now instead of waiting for the 8 a.m. / 6 p.m. slot (owner, 2026-12-15: research
// papers should not wait for the evening). Queued submissions (pasted links, research papers) are always
// selected. The run advances to `submitted`; the batch is collected by the next cron tick or feed open.
//   npx tsx --env-file=.env.tmp tools/run-now.ts [--key <run key>]   (default key: now-YYYY-MM-DD-HHMM, LA time)
import { withDeps } from '../server/http.js';
import { makeRunCtx, startRun, tryAdvanceRun } from '../server/run.js';

const ki = process.argv.indexOf('--key');
const la = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles', dateStyle: 'short', timeStyle: 'short' }).format(new Date());
process.env.FORCE_RUN_KEY = ki >= 0 ? process.argv[ki + 1]! : `now-${la.replace(' ', '-').replace(':', '')}`;
const d = withDeps({});
const db = d.getDb();
const llm = d.getLlm();
const s = await startRun(db, 'manual', new Date());
if (!s) {
  console.log(`run ${process.env.FORCE_RUN_KEY} already exists`);
  process.exit(0);
}
console.log(`started run ${process.env.FORCE_RUN_KEY}`);
for (let i = 0; i < 60; i++) {
  const r = await tryAdvanceRun(makeRunCtx({ db, llm, fetcher: d.fetcher, runId: s.runId, now: new Date(), waitUntil: (p: Promise<unknown>) => void p.catch(() => {}) }));
  console.log(`${new Date().toISOString().slice(11, 19)} ${r.status}`);
  if (!r.executed || ['submitted', 'done', 'failed'].includes(r.status)) break;
}
process.exit(0);
