// Gives a subject company to published stories that were written with none (2026-12-15 audit, owner:
// "make sure all articles have company logos"). They had none because triage and generation may only
// use known company slugs, and the company each story is about (Rivian, Railway, Slack, Lyft...) was not
// known yet. Those companies now have entries (library/companies/*.md or library/companies/entities.json,
// with logos), and the pipeline's slug list includes them (server/library/known-companies.ts).
//
// Only touches a story whose subjects are still empty, and sets both the stories.subjects column and
// json.subjects. Essays with no company subject are listed in NO_COMPANY and left alone (their
// publisher mark is what the story shows).
//
//   npx tsx --env-file=.env.local tools/retag-subjects.ts           dry run: what would change
//   npx tsx --env-file=.env.local tools/retag-subjects.ts --yes     write
//   npx tsx --env-file=.env.local tools/retag-subjects.ts --undo --yes   set these stories' subjects back to []
//     (add --publishers <ids from the write run> to also clear the publisher slugs it set)
//
// Also fills source.publisherSlug for stories from a publisher that is a known company (PUBLISHER_SLUG),
// so the publisher chip shows its mark.
import { pathToFileURL } from 'node:url';
import { eq, sql } from 'drizzle-orm';
import { getDb, type Db } from '../server/db/client.js';
import { stories } from '../server/db/schema.js';
import { GENERATED } from '../prototype/src/data/companies.generated.js';

/** story id -> the company (or companies) the story is about. Every slug must be a known company. */
export const RETAG: Record<string, string[]> = {
  'rivian-point-to-point-autonomy': ['rivian'],
  'railway-bare-metal': ['railway'],
  'flapping-airplanes-research-bet': ['flapping-airplanes'],
  'block-openai-security': ['block'],
  'block-hierarchy-to-intelligence': ['block'],
  'samsung-cpo-optical-engine': ['samsung'],
  'samsung-dram-price-hikes': ['samsung'],
  'booking-experimentation-quality': ['booking-com'],
  'booking-rag-onboarding-agent': ['booking-com'],
  'booking-voluntary-adoption-causality': ['booking-com'],
  'booking-outlier-winsorization': ['booking-com'],
  'booking-vector-db-benchmark': ['booking-com'],
  'booking-robust-bai': ['booking-com'],
  'github-pvr-triage-backlog': ['github'],
  'github-layered-ai-security': ['github'],
  'github-azure-migration-limits': ['github'],
  'github-copilot-review-tiers': ['github'],
  'intercom-fin-npi-launch-gate': ['intercom'],
  'intercom-fin-scale-levers': ['intercom'],
  'intercom-agent-system-access': ['intercom'],
  'intercom-fin-open-platform': ['intercom'],
  'intercom-incident-rollback-first': ['intercom'],
  'intercom-cx-score-coverage': ['intercom'],
  'intercom-fin-voice-2-live-demo': ['intercom'],
  'intercom-conversation-design': ['intercom'],
  'fin-pricing-process': ['intercom'],
  'slack-http3-probing': ['slack'],
  'slack-ssh-to-rest': ['slack'],
  'slack-agent-context-channels': ['slack'],
  'slack-shipyard-immutable-ec2': ['slack'],
  'slack-ai-multi-cloud': ['slack'],
  'slack-agentic-e2e-testing': ['slack'],
  'lyft-bayesian-trees': ['lyft'],
  'lyft-gated-pickup': ['lyft'],
  'lyft-aria-onboarding': ['lyft'],
  'lyft-support-ops-help-center': ['lyft'],
  'lyft-flink-operator-migration': ['lyft'],
  'lyft-metric-semantic-layer': ['lyft'],
  'dropbox-dash-eval-loop': ['dropbox'],
  'dropbox-riviera-platform': ['dropbox'],
  'dropbox-cookie-auditor': ['dropbox'],
  'dropbox-reclaim-agent-platform': ['dropbox'],
  'dropbox-agent-undo': ['dropbox'],
  'dropbox-design-to-code-security': ['dropbox'],
  'intel-panther-lake-powervia': ['intel'],
  'intel-node-schedule': ['intel'],
  'asml-hybrid-bonder': ['asml'],
  'atlassian-openai-context': ['atlassian'],
  'cloudflare-vuln-remediation': ['cloudflare'],
  'asana-codex-enzyme': ['asana'],
  'canva-craft-own-model': ['canva'],
  'reddit-login-wall': ['reddit'],
  'soundcloud-library-sync': ['soundcloud'],
  'coderabbit-software-factory': ['coderabbit'],
  'deepseek-deepinfer-ban': ['deepseek'],
  'runway-world-model-backbone': ['runway'],
  'palantirization-fde': ['palantir'],
  'incident-io-autonomous-ad-agency': ['incident-io'],
  'cyera-oasis-ai-security': ['cyera'],
  'boltz-molecular-tokens': ['boltz'],
  'sequoia-form-energy-upsize': ['form-energy'],
  'standard-intelligence-pixel-pretraining': ['standard-intelligence'],
  'chatprd-token-fraud': ['chatprd'],
  'boring-company-cost-down': ['boring-company'],
  'clay-meta-b2b-ads': ['clay'],
  'semianalysis-gdpx-benchmark': ['semianalysis'],
  'usv-agents-build-own': ['usv'],
  'usv-analyst-human-reversal': ['usv'],
  'tin-can-greylock-seed': ['greylock'],
  'jolt-crypto-agility': ['a16z'],
};

/**
 * Publisher name (source.publisher, exactly) -> the company that publishes it, for stories whose
 * source.publisherSlug is empty: the publisher chip then shows that company's mark.
 */
export const PUBLISHER_SLUG: Record<string, string> = {
  'Intercom Blog (Inside Intercom)': 'intercom',
  'Slack Engineering': 'slack',
  'Lyft Engineering': 'lyft',
  'Booking.com: booking.ai': 'booking-com',
  'The GitHub Blog': 'github',
  'SemiAnalysis': 'semianalysis',
  'Dropbox Tech': 'dropbox',
  'a16z Substack (a16z.news)': 'a16z',
  'Sequoia Capital': 'sequoia',
  'Union Square Ventures': 'usv',
  'Greylock': 'greylock',
  'OpenAI: Cookbook, guides & news': 'openai',
  'Cognition (Devin, Windsurf)': 'cognition',
};

/** Stories with no company subject: essays, research notes and industry pieces. Reported, not retagged. */
export const NO_COMPANY = [
  'greylock-rl-moats', 'cagan-build-to-learn-earn', 'delegation-vs-team-building', 'nbdev-ai-tooling-fit', 'ai-bottlenecks-salients',
  'saastr-ai-sales-team', 'agent-reliability-science', 'mollick-ai-harness', 'karpathy-software-3-agents', 'decentralized-social-stewards',
  'mollick-choosing-to-stay-human', 'product-engineering-no-code', 'sequoia-services-autopilot', 'your360-voice-state-machines',
  'embo-world-models', 'openclaw-executive-jarvis', 'usv-antifragile-internet', 'semianalysis-china-datacenters', 'bvp-ai-pricing-playbook',
  'normal-tech-resilience-vs-nonproliferation', 'ora-agent-front-door', 'upsell-30-day-window', 'public-evals-grader-gap',
  'b2b-gtm-2026-barbell', 'richpanel-model-tiering', 'oratomic-index-quantum', 'jev-decision-model', 'superme-expert-network',
  'multiply-labs-batch-of-one', 'karman-data-center-cooling-pivot', 'normal-tech-whats-left', 'pm-hiring-report-2026', 'hamel-eval-smell',
  'gritt-infrastructure-robots', 'menlo-healthcare-ai-2026', 'pragmatic-engineer-review-collapse', 'agents-open-ended-research',
  'ai-prototyping-field-guide', 'wispr-text-box', 'pm-homework-ai-era', 'resolution-autoformalization-agents', 'ai-churn-research-agent',
  'data-center-backlash-levy', 'a16z-infinite-hands', 'agentic-feedback-loop', 'inference-graduation-path', 'atproto-spaces-private-data',
  'b2b-creator-sponsorship', 'cohen-exit-strategy',
];

export async function retag(db: Db, o: { write: boolean; undo: boolean; undoPublishers?: string[] }, log: (s: string) => void): Promise<number> {
  const known = new Set(GENERATED.map((c) => c.slug));
  const bad = [...new Set([...Object.values(RETAG).flat(), ...Object.values(PUBLISHER_SLUG)])].filter((s) => !known.has(s));
  if (bad.length) throw new Error(`unknown company slugs (run npm run build:companies first?): ${bad.join(', ')}`);
  let n = 0;
  for (const [id, subjects] of Object.entries(RETAG)) {
    const rows = await db.select({ rowId: stories.id, subjects: stories.subjects, status: stories.status }).from(stories).where(eq(sql`${stories.json}->>'id'`, id));
    if (!rows.length) { log(`skip ${id}: no such story`); continue; }
    for (const r of rows) {
      const want = o.undo ? [] : subjects;
      const ok = o.undo ? r.subjects.join() === subjects.join() : r.subjects.length === 0;
      if (!ok) { log(`skip ${id}: subjects are [${r.subjects.join(', ')}]`); continue; }
      log(`${o.write ? 'set' : 'would set'} ${id} (${r.status}) subjects -> [${want.join(', ')}]`);
      n++;
      if (o.write)
        await db.update(stories).set({
          subjects: want,
          json: sql`jsonb_set(${stories.json}, '{subjects}', ${JSON.stringify(want)}::jsonb)`,
        }).where(eq(stories.id, r.rowId));
    }
  }
  // Publisher marks: only where the story has no publisherSlug yet. The write run prints the story ids
  // it changed; --undo takes them back with --publishers <ids> (a publisherSlug the pipeline set is never touched).
  const undoIds = o.undoPublishers ?? [];
  const pubs = await db.select({ rowId: stories.id, json: stories.json }).from(stories);
  const changed: string[] = [];
  for (const r of pubs) {
    const j = r.json as { id?: string; source?: { publisher?: string; publisherSlug?: string } };
    const want = j.source?.publisher ? PUBLISHER_SLUG[j.source.publisher] : undefined;
    if (!want || !j.id) continue;
    if (o.undo ? !undoIds.includes(j.id) || j.source!.publisherSlug !== want : !!j.source!.publisherSlug) continue;
    changed.push(j.id);
    log(`${o.write ? 'set' : 'would set'} ${j.id} publisherSlug -> ${o.undo ? '(none)' : want}`);
    if (o.write)
      await db.update(stories).set({
        json: o.undo ? sql`${stories.json} #- '{source,publisherSlug}'` : sql`jsonb_set(${stories.json}, '{source,publisherSlug}', ${JSON.stringify(want)}::jsonb)`,
      }).where(eq(stories.id, r.rowId));
  }
  log(`${n} stories' subjects and ${changed.length} stories' publisher ${o.write ? 'updated' : 'to update (dry run; add --yes)'}`);
  if (o.write && !o.undo && changed.length) log(`Undo: tools/retag-subjects.ts --undo --publishers ${changed.join(',')} --yes`);
  return n;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--publishers');
  const undoPublishers = i >= 0 ? (process.argv[i + 1] ?? '').split(',').filter(Boolean) : undefined;
  retag(getDb(), { write: process.argv.includes('--yes'), undo: process.argv.includes('--undo'), undoPublishers }, console.log).then(
    () => process.exit(0),
    (e) => {
      console.error(e);
      process.exit(1);
    },
  );
}
