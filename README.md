# PM Doomscroller

A personal, mobile-first feed that replaces doomscrolling with real product decisions you can explain, argue and test.

## What this is

PM Doomscroller is a personal, owner-only mobile web app that teaches product management through a swipeable story feed. Twice a day it picks new items from a curated library of sources, triages them, and has Claude write stories (8 to 60 slides, chosen by the material). It is a plain web app opened in the phone browser: no installable or offline PWA, no sign-in flow, no daily cap. Time in app is measured and shown in Stats. You can also paste an article or publication URL, or send a private PDF, and get a story back.

## Run it locally

```
npm i
npm --prefix prototype i
npx vercel dev            # serves /api (the one function api/router.ts) on :3000; needs a linked Vercel project
npm --prefix prototype run dev   # Vite dev server; proxies /api to :3000 (override with VITE_API_PROXY)
```

Tests and checks (the same ones CI runs, `.github/workflows/ci.yml`):

| Command | What it checks |
|---|---|
| `npm test` | Vitest unit and integration tests (PGlite stands in for Postgres) |
| `npm run test:e2e` | PDF pipeline end-to-end test |
| `npm run typecheck` | Types for the app and for the server |
| `npm run lint:stories` | Editorial gate on the hand-written stories |
| `node tools/sync-banned.mjs --check` | Banned-phrase list in sync between specs and `shared/` |
| `npm run build:library-urls` | Regenerates `server/generated/library-urls.json`; CI fails if it is stale |
| `node tools/check-esm-imports.mjs` | Relative imports in `api/`, `server/`, `shared/` carry `.js` extensions |
| `node tools/check-function-count.mjs` | `api/` holds only `router.ts` |
| `node tools/contrast.mjs --all` | Contrast of the chrome and every Hallmark theme |
| `npm run audit -- --url <app url>` | Layout audit at phone sizes (vertical, sideways overflow, overlapping nodes) |
| `npm run swipe` | Real-browser swipe regression test |
| `node tools/a11y.mjs --url <app url>` | Accessibility checks |

## Deploy

- Hosted on Vercel (project `pm-doomscroller`, Hobby plan). Every push to a branch gets a preview deployment; the production branch is `main`.
- There is **one** serverless function, `api/router.ts`. It dispatches through the route table in `server/router.ts` to handlers in `server/routes/`. This is because Hobby allows at most 12 functions; CI enforces it.
- `vercel.json` rewrites `/api/(.*)` to `/api/router?__path=$1` and everything else to `/index.html`. Build output is `prototype/dist`.
- New endpoints go in `ROUTES` in `server/router.ts` plus a file in `server/routes/`. Never add a second file under `api/`.

## Database migrations

Postgres on Neon, schema in `server/db/schema.ts`, migrations in `drizzle/` (0000 to 0009). Generate with `npm run db:generate`. Apply with:

```
npx tsx --env-file=<your env file> server/db/migrate.ts     # same as: npm run db:migrate, with DATABASE_URL in the environment
```

Keep the env file out of git (`.env*` is ignored). Migrations are additive, so apply them before deploying code that needs them. `npm run seed:sources` loads `sources` and `items` from `library/` (idempotent).

## Crons and workers

- **Story runs** (`vercel.json`): `/api/run` is called by 4 UTC crons (`0 15`, `0 16`, `0 1`, `0 2`). The handler checks the Los Angeles hour and only the cron that lands on 08:00 or 18:00 America/Los_Angeles does the work (the other is a no-op), so daylight saving needs no change. Stories start at those times and publish when the batch returns, usually within the hour. Cron calls are authenticated with `CRON_SECRET`.
- **Audit worker** (`.github/workflows/audit-worker.yml`): every generated story is held as `pending_audit` until a headless layout audit passes. The run dispatches the workflow through the GitHub API; a fallback schedule `17 3,15 * * *` (UTC) catches missed dispatches. The workflow reads the GitHub secrets `AUDIT_SECRET` and `APP_URL` (the production URL), and only runs from the default branch.

## Unlock

The app is private. There is no sign-in. Open `https://<app>/api/unlock?key=<OWNER_KEY>` once in each browser: it sets a one-year cookie and redirects to `/`. Without the cookie every request gets "This is a private app". Bookmark the link only in your own password manager or private notes; never paste the key into chat, an issue, a commit or a doc.

The key travels in the query string, so **`/api/unlock?key=…` appears in Vercel's request logs** (anyone with access to the Vercel project can read it there). Keep the project's members to yourself, and rotate `OWNER_KEY` if the logs are ever shared; rotating it signs every browser out.

## Backfill

`tools/backfill.ts` is a one-off script that fills the feed with up to 300 stories from the last 12 months. It runs on your machine against the production database, in monthly sub-runs that are each capped at $5.

```
npx tsx --env-file=<your env file> tools/backfill.ts --from 2025-12-07 --to 2026-12-07 --cap 300 --dry-run   # reads only; prints counts, cost, sub-run split
npx tsx --env-file=<your env file> tools/backfill.ts --from 2025-12-07 --to 2026-12-07 --cap 300 --yes       # the real run
```

A real run needs `--yes`. It is resumable: rerun the same command and finished sub-runs are skipped. The last dry run found 1,985 items, $10.60 expected and $28.73 worst case. The real run waits for owner approval.

## Go-live order

Do these in order, once, when `build/v1` is merged to `main`:

1. **Apply migrations** to the production database (`npm run db:migrate` with the production `DATABASE_URL`; see "Database migrations"). They are additive, so they go before the code that needs them.
2. **Set the environment** in Vercel (production): every variable in the table below, with `LIBRARY_BRANCH=main`, `APP_ORIGIN` = the production URL and an `OWNER_KEY` of at least 32 random bytes; and the GitHub secrets `AUDIT_SECRET` and `APP_URL` (the production URL).
3. **Deploy** production from `main` (crons are in `vercel.json`, so they go live with this deploy).
4. **Run the backfill before the first cron slot** (08:00 or 18:00 Los Angeles). Besides writing stories it flags every stored item in its range as a backfill item, which the daily runs skip; a daily run that starts before the flagging would triage and spend on those old items.
5. **Dispatch the audit worker until nothing is pending.** Backfill stories wait as `pending_audit`; run `gh workflow run audit-worker.yml` (or "Run workflow" in the Actions tab) and repeat until `GET /api/audit/pending` (bearer `AUDIT_SECRET`) returns no stories. The scheduled fallback (03:17 and 15:17 UTC) would get there too, but slowly.

## Cost guard

Every Anthropic call is priced and written to `cost_ledger`. Before a run spends, it forecasts month-to-date plus this run plus the remaining runs against a **$100/month** cap and a **$5/run** cap (`server/budget.ts`). If the forecast is over, it writes fewer stories, then cheaper ones, then skips writing (ingest and triage only). PDF stories check the monthly cap before each call (worst case) and are refused with "Monthly budget reached ($100); try next month." once it is reached. The cost sheet in the app shows spend, forecast and the last run's decision.

## Environment variables (names only; never commit values)

Set in Vercel (production, preview, development) unless noted:

| Name | Used for |
|---|---|
| `DATABASE_URL` and the other Neon vars the Vercel integration adds (`POSTGRES_*`, `PG*`, `NEON_*`) | Neon Postgres (only `DATABASE_URL` is read by the code) |
| `ANTHROPIC_API_KEY` | triage, stories, PDF stories (set a $100/month limit in the Anthropic console too) |
| `OWNER_KEY` | the unlock key: at least 32 random bytes (e.g. `openssl rand -hex 32`); it also signs the owner cookie |
| `CRON_SECRET` | authenticates `/api/run` |
| `AUDIT_SECRET` | authenticates the audit worker's callbacks (same value as the GitHub secret) |
| `BLOB_READ_WRITE_TOKEN` | private Vercel Blob store for PDFs |
| `GITHUB_TOKEN` | fine-grained token for library write-back (contents) and audit dispatch (actions) |
| `LIBRARY_BRANCH` | branch that library write-back commits to: set it to `main`. Each write-back commit redeploys production; that is accepted |
| `APP_ORIGIN` | the app's own origin, for the reader and self-triggers: the production URL (`https://pm-doomscroller.vercel.app`), no trailing slash |
| `SIMHASH_MAX_DISTANCE` | optional: near-duplicate threshold (default 3) |
| `GITHUB_REPO`, `AUDIT_DISPATCH_REF` | optional overrides for write-back and audit dispatch |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | optional: lets the audit reach a protected preview |
| `LLM_FAKE`, `CHROME_PATH` | local testing only |

GitHub Actions secrets: `AUDIT_SECRET`, `APP_URL`. Vercel also sets `VERCEL_ENV`, `VERCEL_URL` and `VERCEL_GIT_COMMIT_SHA` itself.

## What's live

Status as of 2026-12-08: all 35 v1 code tasks are built and reviewed on branch `build/v1`. Production (https://pm-doomscroller.vercel.app) was deployed from that branch without crons and seeded with 8 stories, 120 sources and 561 items. The full pipeline (feeds, triage, Batch story writing, lint, retry batch, layout audit, publish), link and PDF submission, library write-back, sync, stats with time in app, the company pages, reader modes and the cost sheet are built. Not yet done, awaiting owner approval: merging to `main`, enabling the crons, and the backfill run.

## Stage 1: Research and specification

| Deliverable | Where |
|---|---|
| Companies directory (35 companies + index) | `library/companies/` — start at `README.md` |
| PM publications and posts (85 sources, 290 specific posts, 23 books) | `library/publications/` — start at `README.md` ("Start here: 10 posts") |
| PM principles & case-study guide (full Aced review complete; drives the slide frames) | `guide/pm-case-study-guide.md` |
| Aced lesson-by-lesson coverage record | `guide/aced-coverage.md` (human) and `guide/aced-coverage.json` (resumable), log in `guide/aced-review.log` |
| PRD (simple) | `specs/PRD.md` |
| PRD v2 (granular, acceptance criteria) | `specs/PRD-v2.md` |
| Technical design (sourcing, ingestion, PDF intake, company timelines, scheduling, memory, permissions, personalization, cost, mobile; V2 Graphiti in §15) | `specs/tech-design.md` |
| Wow features — approve or decline by name | `specs/wow-features.md` |
| Story-writing brief v2 (also the generator prompt) | `specs/story-writing-brief.md` |
| Text / voice / video providers + LLM & hosting costs | `specs/provider-research.md` |
| GitHub libraries, each with a concrete example in this feed | `specs/github-libraries.md` |
| Logo corpus & icon system | `research/logos-and-icons.md`, logos in `prototype/public/logos/` |
| Reader / embedding permissions | `research/embedding-permissions.md` |
| Fact sheets for the prototype's 8 articles | `research/articles/` |

## Decisions from the prototype review (2026-12-06)

Reflected in every spec, the prototype and the full build:
1. **Core-idea mind map** at slide 2: the center is the article's core claim; each branch carries a one-line gist, so the map alone explains the idea.
2. **Memory cues** fill free space: concept icon and one-line hook on every text slide, plus a pull quote, side-by-side numbers or a big number where the material supports it, and a faint echo of the story's mind map behind text slides.
3. **No Reported / Our read / Test it badges.** The wording carries the attribution ("Netflix says…", "My read:", "Try this:"); `basis` stays as hidden metadata the pipeline lints.
4. **Full company page:** tap any company for a mind-map-like diagram of every article on it in the library (stories, dated decisions, independent coverage) along a chronological timeline spine. Articles with slides open their slides; others open the source.
5. **Swipe fix + regression check:** slides whose content overflowed sideways captured the swipe; slides now use `overflow-x: clip`, and `tools/audit.mjs` fails on any sideways overflow.
6. **Private PDF upload** in the "+" tab for proprietary research: on-device in the prototype; private storage, text extraction, hash dedupe and logging in the full build; never redistributed.
7. **Stories may run 10, 20–30 or 40–60 slides**, with named, linked outside examples; the completed Aced review drives the frames.
8. **Knowledge graph (Graphiti) moved to V2**: ≈ $5–11/month extra (Haiku 5.5 extraction + OpenAI embeddings, Neo4j AuraDB Free, GitHub Actions worker), one-time backfill ≈ $10–35; measure on 20 articles first (`specs/tech-design.md` §15, `specs/PRD-v2.md` §7).

## Tools
- `node tools/aced-review.mjs login|crawl` — signed-in Aced review (resumable)
- `npm run build:companies` (`npx tsx tools/build-companies.mjs`) — regenerate the app's company menu from `library/companies`; shares the parser in `server/library/parse.ts`; also runs `npm run build:library-urls`, which regenerates `server/generated/library-urls.json` (every library URL, for grounding; CI fails when it is stale)
- `npm run seed:sources` (`npx tsx tools/seed-sources.ts`) — upsert `sources` and `items` from `library/` (needs `DATABASE_URL`; idempotent)
- `npx tsx tools/lint-stories.ts` — editorial gate (banned phrases, word limits, map targets, hidden basis metadata)
- `node tools/audit.mjs 390 844` — visits every slide at phone size and reports vertical overflow, **sideways overflow (the swipe regression check)** and overlapping diagram nodes
