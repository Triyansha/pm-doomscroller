# PM Doomscroller — technical design (high level)

**Date:** 2026-12-06 · **Status:** Draft for review · **Implements:** `specs/PRD-v2.md`
**Sources for every price and limit below:** `specs/provider-research.md` (checked 2026-12-06), `specs/github-libraries.md`, `research/embedding-permissions.md`, `research/logos-and-icons.md`. Section numbers in brackets point there: [PR §2a] = provider-research.md §2a, [GL §6] = github-libraries.md §6, [EP §4] = embedding-permissions.md §4, [LI §1.8] = logos-and-icons.md §1.8.

---

## 1. Architecture at a glance

| Layer | Choice | Why this, and what it costs |
|---|---|---|
| Front end | **Vite + React web app** (the current `prototype/` grows into it; no service worker, owner, 2026-12-07) | The prototype already proves the feed (CSS scroll-snap on both axes, ten slide kinds, local store). No rewrite. No installable/offline PWA (owner, 2026-12-07). $0. |
| Hosting | **Vercel Hobby** | Static front end and functions in one deploy. Hobby: $0, 1M function invocations, 4 Active CPU-hours, 100 GB transfer [PR §3a]. Enough for one user. |
| API | **Vercel Functions** (Node, Fluid compute) | Same repo and deploy. Limit: **300 s** max duration on Hobby [PR §3a], so the pipeline is split into short steps (§4). |
| Database | **Postgres on Neon Free** + **Drizzle ORM** | Neon Free has **no inactivity pause**: compute scales to zero after 5 minutes idle and wakes on the next query. Supabase Free pauses a project after 1 week of inactivity [PR §3c]. Neon Free gives 1 GB Postgres per project and 100 CU-hours/month; the next tier is pay-as-you-go at $0.106/CU-hour [PR §3c]. Drizzle gives a typed schema, migrations and a pgvector column type [GL §9]. $0. |
| Scheduler | **Vercel Cron** (4 UTC crons + LA-hour guard). Alternative: **Upstash QStash** | Hobby allows 100 crons per project, each at most once a day, with per-hour precision [PR §3a]. QStash supports `CRON_TZ=America/Los_Angeles`, 1,000 messages/day and 10 schedules free [PR §3b option C]. $0 either way. |
| LLM | **Claude Haiku 5.5** for triage, **Claude Sonnet 5.5 via the Message Batches API** for stories | Haiku 5.5: $0.10 / $0.50 per MTok (prompts ≤ 100K tokens). Sonnet 5.5: $2 / $10, batch $1 / $5 [PR §2a]. Batch is 50% off and stacks with prompt caching [PR §2a notes]. About $11–14/month at 300 stories/month (§10). |
| Extraction | **Defuddle**, Readability fallback, on jsdom | Cleaner output plus published date and author, which feed the slide footer [GL §6]. |
| Feeds | **rss-parser** | Twice-daily pull of company and publication feeds [GL §7]. |
| Validation | **Zod** | One schema for the `Story` contract, checked before anything publishes [GL §16]. |
| Library write-back | **GitHub contents API** | Submissions and discovered sources land in `library/*.md` as reviewable commits. $0. |
| Auth | **Owner-key cookie** (no sign-in flow; Auth.js dropped, owner, 2026-12-07) | One owner. `/api/unlock?key=` sets an HMAC cookie (§8). |
| Private files | **Vercel Blob (private access)**, or a `bytea` column in Neon | Uploaded research PDFs (§4.11). Owner-only, never public. |
| PDF text | **pdf.js** (`pdfjs-dist`), server side in a function; same library on-device in the prototype | Title, page count, text layer. No OCR in v1. |
| Knowledge graph (**V2**) | **Graphiti** Python worker + Neo4j AuraDB Free or FalkorDB | Not in v1. See §15. |

Vendor note: `library/companies/databricks.md` records that Databricks agreed to acquire Neon (2025-05-14) and Neon later became Lakebase. Neon's own pricing page still listed the free tier on 2026-12-06 [PR §3c]. Drizzle and standard Postgres keep the exit cost low (Supabase or any Postgres works with the same schema).

---

## 2. Pipeline diagram

```mermaid
flowchart TD
  subgraph Trigger
    C1["Vercel Cron 15:00 / 16:00 UTC"] --> G{"LA hour = 8 or 18?<br/>run_key unused?"}
    C2["Vercel Cron 01:00 / 02:00 UTC"] --> G
    Q["QStash CRON_TZ=America/Los_Angeles<br/>(alternative)"] -.-> G
    G -- no --> X["no-op: DST twin<br/>(still collects pending batches)"]
  end
  G -- yes --> R["runs: insert run_key YYYY-MM-DD-08|18"]
  R --> F["Fetch registry feeds<br/>rss-parser, ETag / If-Modified-Since<br/>+ queued submissions first"]
  F --> N["Normalize URL<br/>dedupe 1: normalized_url unique<br/>dedupe 2: content_hash<br/>dedupe 3: simhash near-dup"]
  N --> E["Extract text<br/>Defuddle -> Readability<br/>Substack: RSS content only<br/>Medium: RSS only<br/>Stratechery: public feed, link-out"]
  E --> T["Triage: Haiku 5.5<br/>case-study rubric (guide §2)<br/>score 0-18, subjects, competencies, length"]
  T --> B{"Budget guard<br/>forecast from cost_ledger"}
  B -- "over $100" --> D["Downgrade: fewer stories,<br/>then Haiku for 10-slide cases,<br/>else skip generation"]
  B -- ok --> S["Select ~5 items<br/>score, diversity, thin-skill boost"]
  D --> S
  S --> W["Submit Message Batch: Sonnet 5.5<br/>cached system prompt =<br/>story brief + guide + schema + banned list"]
  W --> CO["Collect batch results<br/>(next tick, app open, or QStash delay)"]
  CO --> V{"zod parse +<br/>editorial lint"}
  V -- pass --> P["stories: status=published"]
  V -- fail --> RT["Retry once, standard API,<br/>with lint report"]
  RT --> V2{"zod + lint"}
  V2 -- pass --> P
  V2 -- fail --> DX["Discard, log in runs"]
  P --> L["Library write-back<br/>GitHub contents API commit"]
  F -. "every API call" .-> CL[("cost_ledger")]
  T -.-> CL
  CO -.-> CL
  RT -.-> CL
```

---

## 3. Scheduling: 08:00 and 18:00 America/Los_Angeles

### 3.1 Vercel Cron with an LA-hour guard (primary)

Vercel Cron runs in UTC. LA is UTC−7 in daylight time (PDT) and UTC−8 in standard time (PST), so each slot gets two crons and the handler decides which one is real [PR §3b option B].

`vercel.json` (the crons are as built; the file also holds the functions block and rewrites, see §3.4):
```json
{
  "crons": [
    { "path": "/api/run", "schedule": "0 15 * * *" },
    { "path": "/api/run", "schedule": "0 16 * * *" },
    { "path": "/api/run", "schedule": "0 1 * * *" },
    { "path": "/api/run", "schedule": "0 2 * * *" }
  ]
}
```

| LA slot | PDT (UTC−7, mid-March to early November) | PST (UTC−8, early November to mid-March) |
|---|---|---|
| 08:00 | **15:00 UTC** runs (LA hour 8). 16:00 UTC sees LA hour 9 → no-op | 15:00 UTC sees LA hour 7 → no-op. **16:00 UTC** runs (LA hour 8) |
| 18:00 | **01:00 UTC** next day runs (LA hour 18). 02:00 UTC sees 19 → no-op | 01:00 UTC sees 17 → no-op. **02:00 UTC** runs (LA hour 18) |

Guard (from [PR §3b]):
```ts
const parts = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', hourCycle: 'h23',
  hour: 'numeric', year: 'numeric', month: '2-digit', day: '2-digit',
}).formatToParts(new Date());
const get = (t: string) => parts.find(p => p.type === t)!.value;
const hour = Number(get('hour'));
if (hour !== 8 && hour !== 18) return collectOnly();          // DST twin: no new run
const runKey = `${get('year')}-${get('month')}-${get('day')}-${String(hour).padStart(2, '0')}`; // e.g. 2026-12-06-08
// INSERT INTO runs (run_key, ...) ON CONFLICT (run_key) DO NOTHING RETURNING id  -> if no row, exit
```

Why it's safe:
- **Hobby jitter.** A Hobby cron fires anywhere in its hour (±59 min) [PR §3a]. In PDT, 15:xx UTC is always 08:xx LA, so the guard still sees 8. In PST the same cron lands at 07:xx and no-ops; its twin at 16:xx UTC is 08:xx LA.
- **Transition days.** US clocks change at 02:00 local, before both slots, so on the changeover Sunday the slots simply follow the new offset. In 2027 that's 2027-03-14 (PDT starts) and 2027-11-07 (PST starts).
- **Idempotence.** `runs.run_key` is unique. A duplicate or retried invocation can't start a second run for the same slot.
- **No retries on Hobby crons** [PR §3a]. If both crons for a slot fail, the next slot fetches everything since the last *successful* run, so nothing is lost; it's only late.
- **Auth.** Vercel sends `Authorization: Bearer $CRON_SECRET` to cron paths. `/api/run` rejects anything else.

### 3.2 Alternatives

- **Upstash QStash:** one schedule, `CRON_TZ=America/Los_Angeles 0 8,18 * * *`, with retries and signed requests [PR §3b option C]. It still calls our Vercel endpoint, so the 300 s limit still applies. It's also the easiest way to fan out "generate story n" and delayed "collect batch" calls. Free tier: 1,000 messages/day, 10 schedules.
- **Vercel Schedules (beta):** timezone-aware, follows DST, runs on Hobby with 15-minute jitter, 5,000 runs per billing period [PR §3a]. provider-research prefers it (option A). It's beta and can deliver duplicates, which the `run_key` already handles. **Open decision** (§14).

### 3.3 Batch timing

The Batch API usually finishes in under an hour but can take up to 24 hours [PR §2a notes]. Each slot therefore *submits* at 08:00/18:00 and stories publish when the batch returns, typically within the hour. Results are collected by whichever comes first:
1. a QStash delayed call at +30, +60 and +90 minutes (not built; QStash is unused);
2. the app opening (`GET /api/feed` checks for an ended batch under a lock and collects it);
3. any later cron tick, including the DST twin's no-op.

If stories must be *ready* at 08:00 sharp, add 4 more crons for 06:00 and 16:00 LA submissions (13:00/14:00 and 23:00/00:00 UTC), as [PR §3b option A] does with Schedules. Unfinished items roll into the next slot.

### 3.4 As built: one function, and the audit worker (amended 2026-12-08)

- **One serverless function.** Vercel Hobby allows at most 12 functions per deployment, so every `/api` path is served by `api/router.ts`, which dispatches through the route table in `server/router.ts` (handlers live in `server/routes/`). `vercel.json` rewrites `/api/(.*)` to `/api/router?__path=$1`, gives the function `maxDuration: 300`, and CI (`tools/check-function-count.mjs`) fails if `api/` holds more than one file.
- **Layout audit worker (replaces "a GitHub Actions job before publish" in §4.7.3).** Lint-passing stories are stored as `pending_audit`. The run dispatches the GitHub Actions workflow `audit-worker.yml` (using `GITHUB_TOKEN`), which renders each story and posts the result back with `AUDIT_SECRET`; only then is the story published. A fallback schedule `17 3,15 * * *` (UTC) picks up anything whose dispatch failed or was skipped (this replaces the brief's `*/20`). After 3 attempts a story becomes `renderer-error`. The workflow runs from the default branch, so `APP_URL` must be the production URL.

---

## 4. Pipeline steps

Each step is its own function call, finishing well inside 300 s. Steps chain through the `runs` row (status field) and are safe to re-run.

### 4.1 Fetch
- Read `sources` where `active = true` and `feed_url` is set. Queued user submissions go first.
- `rss-parser` with conditional GET (`ETag`, `If-Modified-Since`), 10 s timeout, 8 in parallel.
- Honest user agent: `PMDoomscroller/1.0 (+<contact URL>)` [EP §2.4]. Never an AI-crawler UA, never a browser disguise.
- Sources with no feed (listed in `library/publications/README.md`, e.g., a16z.com, First Round Review, Anthropic Engineering) are watched by fetching their index page once per run only where robots.txt allows, and only for links. Uber Engineering returns 406 to scripted requests and stays link-only [EP §1.2].

### 4.2 Normalize and dedupe
1. **URL normalization** with the prototype's rules (`store.tsx` `normalizeUrl`): https, lowercase host, strip `www.`, fragment, tracking params, trailing slash. Server side uses `normalize-url` + `tldts` for registrable-domain → source mapping [GL §14].
2. **Exact URL:** `items.normalized_url` is `UNIQUE`. Insert with `ON CONFLICT DO NOTHING`.
3. **Exact content:** `content_hash` = SHA-256 of the extracted text after whitespace and case folding. Same hash → `status = duplicate`, `dup_of` set.
4. **Near duplicate:** 64-bit **simhash** over 3-word shingles. Compared against items from the last 30 days. Hamming distance ≤ 3 → `near_duplicate` (starting threshold; tune on real data). Stored as four 16-bit band columns so candidates come from an index lookup, not a scan. Syndicated copies of one announcement become one item [GL §14].

### 4.3 Extract (respecting terms)
Per `research/embedding-permissions.md` §2 and §4:

| Source type | What we fetch | Reader mode |
|---|---|---|
| Substack publications | RSS `content:encoded` only. Never post HTML, never `/feed/private` | B from the RSS payload if the full text is there, else C |
| Stratechery | Public feed only, for discovery and summarising. Never the personal Passport feed | **C (link-out) always** |
| Medium and Medium-hosted (Netflix Tech Blog) | RSS only (page fetch returns 403) | C |
| Company blogs and newsrooms | One fetch per article if robots.txt allows; Defuddle, then Readability on jsdom | B, or A if no framing block |
| Bot wall (403/406) | Nothing beyond the feed summary. No retries with other agents | C |

- `embed_policy` is computed with the header check in [EP §1.1] and stored on the source with `embed_checked_at`, refreshed every 30 days.
- Reader-mode text (mode B) is kept for at most 30 days, then nulled. Triage and generation use it within that window.
- Images: never copied into stories unless `image_reuse` is `press-kit` or `credit-only` [EP §2.4].

### 4.4 Triage (Haiku 5.5)
- Input: title, publisher, date, the first ~2,000 tokens of text, plus the rubric from `guide/pm-case-study-guide.md` §2 [PR §2b uses 2,500 tokens in / 300 out].
- Output JSON (zod-validated): the six rubric scores (real decision, evidence, credible alternative, mechanism depth, transferability, recency; 0–3 each, max 18), a one-sentence decision with date and owner, `subjects`, `mentions`, `competencies`, suggested length, and a reason.
- Rules from the guide: total ≥ 14 → 20–30 or 40–60 slides (40–60 for a multi-year arc, several linked decisions or a dense idea that needs outside examples); 10–13 → 10 slides; < 10 → skip; **a 0 on "real decision" or "credible alternative" is an automatic skip**.
- Calls run on the standard API inside the run (the result is needed now). At 100 items/day that's about $1.20/month [PR §2c]. Prompts stay under 100K tokens to keep the low Haiku rate [PR §2a].

### 4.5 Select
- Rank by rubric total, then apply: at most 2 stories per subject per run; +2 for a competency with no published story in 30 days (Aced coverage loop, PRD AC-1); user submissions that scored ≥ 10 always make the cut.
- Target 5 per run (10/day) [PR §2b].

### 4.6 Generate (Sonnet 5.5, Batch API)
- **System prompt (cached):** `specs/story-writing-brief.md`, guide §§3, 4, 6, 7, the JSON Schema generated from the zod `Story` schema, the banned-phrase list, the company slug list from the registry. About 3K tokens in the research's estimate [PR §2b]; caching saves about $1/month [PR §2c].
- **User message:** extracted source text (≤ ~6K tokens), the triage JSON, the matching guide §8 rows for its competencies, and up to 10 candidate `related` stories (id + first heading + subjects).
- **Output:** a single tool call `emit_story` (forced for Haiku; for Sonnet 5.5, Opus 5.5 and Fable 5.1, which reject a forced `tool_choice`, the request uses `tool_choice {type:'auto', disable_parallel_tool_use:true}` plus an appended system block "Answer only by calling the emit_story tool exactly once"; the result is accepted only when `stop_reason` is `tool_use` and the tool name matches, and a `refusal` stop counts as a failure; Sonnet story requests set `output_config.effort` to `medium`). The call's `input_schema` is the Story JSON Schema (it is in the tool definition, not in the cached system text). `max_tokens` capped by length: about 10 slides 6K (as built, raised from 4K), 20–30 slides 10K, 40–60 slides 20K, which bounds worst-case cost. Memory cues (icon, hook, quote/compare/big) add roughly 30 output tokens per text slide.
- **Batch:** one request per selected item, `custom_id = item_id`.
- `generator_version` = `{model}@{prompt_sha}/guide@{guide_version}/schema@{schema_version}`, so any story can be traced to the prompt and guide that wrote it, and regenerated when the guide changes.

### 4.7 Validate and lint
1. `StorySchema.parse(json)` — the zod schema mirrors `prototype/src/types.ts`. In the build, `types.ts` becomes `z.infer<typeof StorySchema>` so there is one source of truth.
2. `lintStory(story, sourceText, registry)` — every rule in PRD-v2 §3.3:
   - banned phrases (word-boundary, case-insensitive, quote-normalised) and structural bans (eyebrow lines, middle-dot meta strings, emoji);
   - word limits: slide-1 heading ≤ 9 words and paragraph ≤ 40; later headings ≤ 10 and paragraphs ≤ 55; mind-map center ≤ 10, labels ≤ 4, gists ≤ 18; hooks ≤ 9; flow labels ≤ 5, edge labels ≤ 3; `callit.why` ≤ 45; `opinion.stance` ≤ 35; quotes ≤ 25;
   - structure: core-idea mind map at slide 2 with 5–7 branches, each with a `gist`, **every `target` exists**; every text slide after slide 1 has `icon` + `hook`, at most one of `quote`/`compare`/`big`; length 8–60, chosen by the material (owner, 2026-12-07); unique slide ids; last slide is `opinion` with 3–4 debate prompts; `callit` has exactly 3 options and exactly 1 correct; timeline 4–7 events; evidence 3–5 items; flow node spacing ≥ 22 units;
   - **basis present** on every claim-bearing slide, timeline event and evidence item (hidden metadata; nothing renders it), and **attribution in the wording** matches it: reported text names the source, interpretation starts "My read:" / "Here's the catch:" / "I think", test starts "Try this:" / "To find out" (PRD-v2 L1);
   - outside examples carry a `cite` to a real page and name their source in the sentence;
   - grounding: every `cite`/`source` URL appears in the source item's links or the library Markdown; every number on a `reported` slide appears in the source text;
   - `related` ids exist (unknown ids are dropped, not rejected).
3. **Layout audit:** render the story headless at 390×844 and 360×640 (`tools/audit.mjs` logic) and reject any slide with vertical overflow, overlapping diagram nodes, or **sideways overflow** (`scrollWidth > clientWidth + 1`, or computed `overflow-x: auto|scroll` inside a slide). Slide containers use `overflow-x: clip`, so sideways-scrollable content can never capture the story swipe (regression from the 2026-12-06 review; PRD-v2 F2 AC5–7). Runs in CI for hand-written stories; for generated stories it runs in a GitHub Actions job before publish.
4. Pass → `status = published`, `lint_report` saved (with warnings).
5. Fail → **retry once** through a per-run **retry Message Batch** (amended 2026-12-08, Task 18: a 20K-token stream on the standard API outlasts the 280/300 s function limit and loses paid stories). The lint report is appended, `max_tokens` grows ×1.5 after a `max_tokens` stop, and the batch is capped per run (the first drafts in selection order are retried; the rest are dropped). It lands minutes later, not instantly, and costs about $0.034 per retry for a 20-slide story (batch half price of $0.068: 9K in × $1/M + 5K out × $5/M). Fail again → `status = lint_failed`, kept for inspection, never shown.

### 4.8 Publish
- Assign a Hallmark theme slug (`prototype/src/data/hallmark-themes.json`), deterministic by subject so a company keeps its look.
- Insert into the feed. Clients see it on next `GET /api/feed`. New stories go after the reader's current position (PRD F6).

### 4.9 Library write-back
- Accepted submissions and newly discovered sources (a publisher seen in 3+ items, or a feed found on a submitted URL) are appended to:
  - `library/publications/<category>.md`, under "User submissions" (category from triage; unknown → `newsletters-and-essays.md`), or
  - `library/companies/<slug>.md`, under "Independent coverage to watch".
- Mechanism: GitHub contents API. `GET` the file for its `sha`, append the row (same columns as the file's table: link, feed, paywall, embed policy, image reuse, date added), `PUT` with the `sha` and the message `library: add <url> (run <run_key>)`. A 409 conflict → re-read and retry once.
- One commit per file per run. The commit SHA is stored on the submission row and shown in the log.
- After a write to `library/companies/`, the build runs `node tools/build-companies.mjs` so the company menu stays in sync.
- Why: the Markdown is the durable, human-reviewable source of truth. The database can be rebuilt from the repo.

### 4.10 Company timeline data
- **Build time:** `tools/build-companies.mjs` parses each `library/companies/<slug>.md`: mission, primary-source table, the dated bullets under **"Decisions worth studying"** (date `YYYY-MM[-DD]` or a bold year, title, URL → `kind: 'decision'`) and every link under **"Independent coverage"** (publisher, title, URL, date if present → `kind: 'coverage'`). Output: `events[]` per company in `src/data/companies.generated.ts`.
- **Runtime:** the company page (PRD-v2 C2) merges those events with stories where the company is a subject, mention or publisher (`kind: 'story'`, opens slides), dedupes by normalized URL (a story built from a coverage link replaces that link's node), and sorts by date on the timeline spine; undated events go last.
- **Full build:** the same events are seeded into `sources`/`items` (`items.kind = decision | coverage | article`, `company_slugs text[]`), and newly ingested items mentioning the company join automatically. `GET /api/company/:slug/timeline` returns `{ date, title, publisher, kind, url, storyId? }[]` ordered by date. After any write-back to `library/companies/`, the build re-runs the script.

### 4.11 Private PDF ingestion
- **Upload:** `POST /api/pdf` (session required) from the "+" tab; `application/pdf`, ≤ 25 MB. The client computes SHA-256 first and calls `HEAD /api/pdf/:hash` to skip duplicate uploads.
- **Store:** Vercel Blob with **private access** (path `pdf/<sha256>.pdf`), or a `bytea` column if Blob isn't enabled. Never a public URL; the file is streamed back only through an authenticated `GET /api/pdf/:hash`.
- **Extract:** pdf.js in the function: metadata title (fallback filename), page count, text per page. No text layer → `status = rejected`, reason "no text layer". Text goes to `items.text` with `origin = 'pdf'`, `content_hash = sha256(file bytes)` (dedupe key), no 30-day TTL.
- **Register:** a `sources` row with `kind = 'private_pdf'`, `visibility = 'private'`, `embed_policy = 'external'` (never iframe); a `submissions` row with `kind = 'pdf'` and status `queued | duplicate | rejected | ingested`; a `runs` log line on pick-up.
- **Pick-up:** as built, PDFs are outside the batch pipeline (`items.status = 'pdf_job'`) and are written by the `pdf_job` worker (see the send flow below), not by the next run.
- **Never redistributed:** PDF text is excluded from library write-back (at most an opt-in title-only line), from any iframe or reader page, from the repo, from logs (only hash, title, pages) and from anything a second user could see. Generated stories may quote ≤ 25 words with "Your PDF: {title}" as the source. Delete cascades to the blob, item and text.
- **Prototype:** pdf.js on-device (`prototype/src/pdf.ts`), SHA-256 dedupe, file in IndexedDB, queued in the log; nothing uploaded.


**Send → story flow (as built: Message Batch, a few minutes; amended 2026-12-08, Task 24).** Tapping **Send** uploads the file and its extracted text and creates a `pdf_job` (`queued → reading → writing → checking → ready | failed`). A worker picks it up at once: it prompts the story writer with `specs/story-writing-brief.md`, guide §3/4/6/7, `types.ts` and the PDF text (facts about the subject may come only from the PDF; outside examples need a verified URL), validates the JSON with the same lint as `tools/lint-stories.ts` (banned phrases incl. course names, word limits, mind-map gists and targets, hook/icon, attribution in wording, opinion last), feeds failures back for one fix attempt, then publishes the story as private (`source.url` = the owner-only file route, `publisher` = "Your PDF"). The app polls the job (2.5 s while active) and shows the five-step tracker; finished stories go to the top of the feed. Cost per run is appended to `cost_ledger`.
- Prototype (retired in Task 24; `vite dev` now proxies `/api` to `vercel dev`): `prototype/server/pdf-pipeline.ts` (Vite dev-server middleware: `POST /api/pdf`, `GET /api/pdf[/:hash[/file]]`, `POST /api/pdf/:hash/retry`, `GET /api/stories`, `GET /api/ledger`), files in `prototype/.private/` (git-ignored), generation via headless Claude Code (`claude -p --model sonnet`, tools limited to Read/WebSearch/WebFetch).
- Full build: same contract as Vercel Functions; the worker is a queued function (or the Graphiti/Python worker host in v2) calling the Anthropic API directly (Sonnet 5.5). Amended 2026-12-08 (Task 24): the writer runs as a one-request Message Batch, because a 40–60 slide story streamed on the standard API outlasts the 300 s function limit; typical latency is a few minutes. Consequence: **no web search for PDF stories** (batches cannot continue a paused search turn), so grounding is the PDF text plus the library URLs. Expected cost ≈ $0.15–0.60 per PDF story depending on length.
### 4.12 12-month backfill (one-off)
- Runs from a local script (`tools/backfill.ts`, run with `npx tsx --env-file=<env file>`; `--dry-run` reads only, `--yes` is required for a real run, and a rerun resumes) against the production database, because it's longer than 300 s. As built it is split into monthly sub-runs (`backfill-YYYY-MM`, after one `backfill-ingest-<from>` run), and a month whose estimate passes the $5 per-run cap is bisected by days, so every sub-run stays ≤ $5. Backfilled items carry `items.backfill = true` (migration 0009) so the twice-daily runs never select them, and backfill spend is tagged `backfill` in `cost_ledger` and left out of the forecast median.
- Inputs: every registry feed at its full depth, the dated post links in `library/publications/*.md`, and the decision timelines in `library/companies/*.md`, limited to 2025-12-06 → 2026-12-06.
- Same dedupe, triage, budget guard and lint. Triage and generation both use the Batch API. Generation is capped at 300 stories (PRD B1). Cost: §10 (real dry-run: 1,985 items, $10.60 expected, $28.73 worst case).

---

## 5. Data model (Postgres, Drizzle)

| Table | Key columns | Notes |
|---|---|---|
| **sources** | `id`, `slug`, `name`, `kind` (company / publication / publisher), `homepage_url`, `feed_url`, `domain`, `company_slug`, `category`, `paywall` (none / partial / full), `embed_policy` (iframe / reader / external), `embed_checked_at`, `tos_url`, `tos_automation` (allowed / restricted / unknown), `image_reuse` (press-kit / credit-only / no / unknown), `origin` (library / user / discovered / pdf), `visibility` (public / private), `blob_path` (private PDFs), `library_path`, `active`, `etag`, `last_modified`, `last_ok_at` | The registry. Seeded from `library/`. Fields match [EP §4]. |
| **items** | `id`, `source_id`, `kind` (article / decision / coverage / pdf), `company_slugs` (text[]), `url`, **`normalized_url` UNIQUE**, `title`, `author`, **`published_at`**, **`fetched_at`**, **`content_hash`**, **`simhash`** (bigint) + 4 band columns, `excerpt`, `text` (nullable, 30-day TTL), `paywalled`, `origin`, `triage` (jsonb), `status` (new / duplicate / near_duplicate / triaged / selected / skipped / storied), `dup_of` | Index on `content_hash`, each simhash band, `published_at`. |
| **stories** | `id`, `item_id`, **`json`** (jsonb, the `Story`), **`theme`**, **`competencies`** (text[]), **`subjects`** (text[]), `mentions` (text[]), **`status`** (draft / lint_failed / published / retired), **`generator_version`**, **`lint_report`** (jsonb), `attempts`, `run_id`, `published_at`, `embedding` (vector, later) | GIN index on `subjects`, `competencies`. |
| **user_events** | `id` (client UUID, PK), `user_id`, `device_id`, **`type`** (seen / slide_done / bookmark / call / path_pick / stance / selfcheck / **dwell** / opened_external / stop_cue), `story_id`, `slide_id`, `payload` (jsonb), `ts` (client time), `received_at` | Append-only. The client UUID makes resends harmless. |
| **user_state** | `user_id` (PK), **`position`** (story, slide), `slide_pos`, `seen`, `done_slides`, `finished`, `bookmarks`, `calls`, `stances`, **`xp`**, **`streak`**, `active_days`, `affinity`, `achievements`, `last_event_ts` | Materialised from events. Same shape as the prototype's `AppState`. |
| **cost_ledger** | `id`, `run_id`, `at`, **`provider`**, **`model`**, `kind` (triage / story / retry / backfill / hosting), `batch` (bool), **`tokens_in`**, **`tokens_out`**, `cache_read`, `cache_write`, **`usd`** numeric(10,4), `price_version`, `request_id` | One row per API call and per invoice line. |
| **runs** | `id`, **`run_key`** UNIQUE (`YYYY-MM-DD-08`, `YYYY-MM-DD-18`, `backfill-…`), `trigger` (cron / qstash / app / manual), `status`, `started_at`, `finished_at`, `counts` (jsonb), `budget` (jsonb: forecast, decision), `batch_id`, `error`, `log` (text) | The run log the app shows. |
| submissions | `id`, `raw_url` (null for PDFs), `normalized_url`, `file_hash` (PDFs), `kind` (article / publication / pdf; a URL is a *publication* only when it is a site root with a feed link or is the feed URL itself, because the literal "has a feed" reading would classify every article as a publication; PRD U1 AC2), `status` (queued / duplicate / invalid / ingested / rejected), `reason`, `source_id`, `item_id`, `commit_sha`, `created_at`, `run_id` | Added beyond the requested list so the Add-a-source log keeps per-URL status and the commit link. |

---

## 6. Personalization

Ranking runs on the client once per session (prototype behaviour) from `user_state` plus story metadata:

```
score(story) =
    50 · started_and_unfinished
  + 20 · unseen
  − 40 · finished
  + Σ_subjects  min(10, affinity_company[c])
  + Σ_competencies min(6, 0.5 · affinity_skill[k])
  + 4 · (story trains the thinnest skill)        // lowest affinity or lowest call-it accuracy
  + 8 · exp(−age_days / 14)                       // recency, so backfill doesn't bury today
  then: no more than 2 consecutive stories with the same subject
```

- Affinity comes from events (PRD P1): slide read +0.2, finished +2, bookmark +1, call answered +0.5, decayed with a 30-day half-life when `user_state` is materialised.
- The first four terms and the thin-skill term already exist in `prototype/src/App.tsx` `rank()`. As built (`shared/rank.ts`), a thin-skill story (lowest affinity or lowest call-it accuracy) is also **forced** at least once in every `THIN_EVERY = 5` stories when one exists, per PRD P1 AC3, not just boosted.
- **Later (v1.1):** embed each story summary into pgvector, keep a taste vector (decaying average of finished and bookmarked stories) and add `+k · cos(story, taste)` [GL §11]. A small hand-written Thompson-sampling bandit over slide-order variants is an option after that.

---

## 7. Sync

- **Client:** every store action appends an event to an IndexedDB outbox, then applies it locally (the UI never waits on the network).
- **Flush:** `POST /api/events` with up to 200 events, on a 5 s debounce, on `visibilitychange` to hidden, and on app open. Workbox Background Sync where the browser supports it; otherwise flush on next open.
- **Server:** inserts events (`ON CONFLICT (id) DO NOTHING`), then re-materialises `user_state`: sets (seen, done slides, finished, active days) merge by union; bookmarks, stances and position are last-writer-wins by event `ts`; XP is recomputed from events, so it can't double-count.
- **Metrics:** `GET /api/metrics` folds the event log on the server on each call (fine at one-user volume; date-bound later).
- **Read:** `GET /api/state` on open and on focus; `GET /api/feed?since=` returns new published stories.
- **Prototype migration:** on first unlock, the `pmds:v1` localStorage blob is converted to synthetic events and uploaded once.

---

## 8. Auth

- **No sign-in flow (owner, 2026-12-07).** The owner is the only user. Auth.js, Clerk, passkeys and magic links are dropped.
- Access is guarded by an **owner key**: the owner opens `https://<app>/?key=<OWNER_KEY>` once per browser. `/api/unlock` sets a 1-year httpOnly, Secure, SameSite=Lax cookie (`pmds_owner`, an HMAC of the key) and redirects to `/`.
- A request without the cookie gets a plain "This is a private app" page. Every `/api/*` route requires the cookie, except `/api/unlock` and `/api/run` and the audit callbacks (require `CRON_SECRET` / `AUDIT_SECRET`; QStash is not used).

---

## 9. Cost control

- **Ledger first.** Every Anthropic response's `usage` (input, output, cache read, cache write) is written to `cost_ledger` and priced from a versioned table copied from [PR §2a] (Sonnet 5.5 $2/$10, batch $1/$5; Haiku 5.5 $0.10/$0.50, batch $0.05/$0.25; cache hits 0.05×). Hosting lines are added monthly ($0 on Hobby and Neon Free).
- **Forecast before spending.** Before selecting stories, the run computes:
  `forecast = month_to_date + (this run's estimate) + (remaining runs this month × median cost of the last 10 runs)`.
  The estimate comes from token counts of the prompts plus `max_tokens` as the worst case.
- **Guard ladder** when `forecast > $100`:
  1. cut stories this run from 5 to 3;
  2. still over → write 10-slide cases with Haiku 5.5 (≈ $1.02/month at full volume [PR §2c], with a quality risk the lint has to catch);
  3. still over → **skip generation**; ingest and triage only, so nothing is lost.
  The decision is stored in `runs.budget` and shown on the cost sheet (PRD K1 AC4).
- **Hard cap per run:** $5. A run that would exceed it stops submitting.
- **Settings:** stay on standard models: no fast mode, no US-only inference (1.1×) [PR §4 notes].
- **Dashboard numbers** (menu-bar spend, forecast, by-line totals, per-run cost) are all `SELECT`s over `cost_ledger`. Nothing is hard-coded, unlike the prototype's simulated `data/cost.ts`.

---

## 10. Monthly cost against the $100 target

Assumptions from [PR §2b]: 300 stories/month at about 20 slides; 9K tokens in and 5K out per story; 3,000 triage items/month at 2.5K in and 300 out.

| Line | Lean v1 (this design) | Source / math |
|---|---|---|
| Vercel Hobby | $0 | [PR §3a] |
| Neon Free | $0 | [PR §3c] |
| Vercel Cron (or QStash free tier) | $0 | [PR §3a], [PR §3b] |
| Story writing: Sonnet 5.5, Batch | **$10.20** | 2.7M in × $1 + 1.5M out × $5 [PR §2c] |
| Triage: Haiku 5.5, standard, excerpt | **$1.20** | 7.5M × $0.10 + 0.9M × $0.50 [PR §2c] |
| Lint retries: ~10% of stories, Sonnet via retry batch | **$1.02** | 30 × (9K × $1/M + 5K × $5/M) = 30 × $0.034 (derived from [PR §2a]; was $2.04 on the standard API before the 2026-12-08 amendment) |
| Prompt caching of the system prompt | about −$1.10 | Batch total ≈ $9.70 instead of $10.80 [PR §2c] |
| **Base total** | **≈ $12.30** | The as-built generator prompt is ~26.6K tokens (not ~3K), about +$7/month if uncached; the retry-batch saving (−$1.02) is not netted in |
| Sensitivity: thinking adds 3K output tokens/story | +$4.50 (batch) | [PR §2c] |
| Sensitivity: output 30% higher | ≈ +$2.50 | [PR §2c], batch row |
| **Base + both sensitivities** | **≈ $19** | |
| Worst case (no batch, Opus 5.5, full-text triage, thinking buffer) | ≈ $61 | [PR §4] |
| Private PDF storage (Vercel Blob, a few hundred MB) | ≈ $0 | Within the Hobby Blob allowance (to verify on enable) |
| **One-off backfill** (≤ 300 stories + 1,985 items triaged, both batch) | **$10.60 expected, $28.73 worst case** | Real `tools/backfill.ts --dry-run` figure, replacing the earlier ≈ $17.40 estimate (which assumed ~36,000 items) |
| Headroom vs $100 (base, month with backfill) | ≈ $70 | |

**V2 adds the knowledge graph** (§15): Graphiti extraction + embeddings ≈ **$5–11/month**, one-time 12-month backfill ≈ $10–35. v1 + Graphiti ≈ $17–30/month at base, still well under $100.

| Line | v1 | v2 (adds) |
|---|---|---|
| Hosting, DB, cron | $0 | $0 (AuraDB Free or FalkorDB self-host; worker on GitHub Actions) |
| Stories + triage + retries (net of caching) | ≈ $12.30 | — |
| Graphiti extraction (Haiku 5.5) | — | ≈ $5–11 |
| Embeddings (OpenAI `text-embedding-3-small`) | — | < $0.10 |
| **Monthly** | **≈ $12.30** (≈ $19 with sensitivities) | **≈ $17–30** |
| One-off backfill | $10.60 expected ($28.73 worst) | + ≈ $10–35 |

Future voice work (deferred) moves the total to about $47/month with Chirp 3: HD narration and Vercel Pro, or about $92 with ElevenLabs narration [PR §4]. The second is too tight.

---

## 11. Logo pipeline

Build time, per company in `library/companies/` [LI §1.8]:
1. **Simple Icons** (`simple-icons@16.40.0`, CC0, pin the major version: brands can request removal in major releases).
2. **Lobe Icons** (`@lobehub/icons-static-svg@1.107.0`, MIT): OpenAI, Exa and other AI labs missing from Simple Icons.
3. **svgl** (`api.svgl.app`): e.g. Microsoft's four-colour mark. Cache responses; the API is rate-limited.
4. **Letter mark:** first letter on a neutral rounded square, `<title>` = company name.

- Output: `prototype/public/logos/<file>.svg`. `tools/build-companies.mjs` maps company slugs to files (aliases: `mistral-ai → mistralai`, `hugging-face → huggingface`, `anysphere-cursor → cursor`, `alphabet → google`, `google-deepmind → deepmind`) and writes `src/data/companies.generated.ts`.
- **Runtime long tail** (a company from a pasted URL that isn't in the manifest): hotlink Brandfetch or logo.dev by domain, **never stored** (Brandfetch terms forbid storing without the Enterprise option), with the letter mark on error [LI §1.4, §1.5]. Clearbit's logo API is dead (shut 2025-12-08) [LI §1.6].
- Today 33 of 35 companies have a file; Amazon and Scale AI use the letter mark (`library/companies/README.md`).

---

## 12. Observability

- **runs** is the log. Each step appends a line (`12:03:41 fetch 118 feeds, 61 new, 9 dup, 3 near-dup`) and updates `counts`: feeds fetched, failed feeds, new items, duplicates, near-duplicates, triaged, selected, generated, lint-failed, retried, discarded, published, commits, usd.
- **In the app:** the cost sheet's "Recent runs" list opens a run detail with the log, the lint reports of discarded stories, and the budget decision.
- **Staleness banner:** if no run has published by 2 hours after a slot, the app shows a quiet one-line banner ("The 8 a.m. run hasn't finished. Last good run: yesterday 6 p.m."). No email or push in v1.
- **Feed health:** a source that fails 5 runs in a row is flagged in the run log; it isn't auto-disabled.

---

## 13. Security and compliance

- **Secrets** live in Vercel environment variables only: `ANTHROPIC_API_KEY`, `DATABASE_URL`, `GITHUB_TOKEN` (fine-grained, contents read/write on this one repo), `CRON_SECRET`, `OWNER_KEY`, `AUDIT_SECRET`, `LIBRARY_BRANCH`, `APP_ORIGIN`, `BLOB_READ_WRITE_TOKEN` (QStash and `AUTH_SECRET` are not used). V2 adds `OPENAI_API_KEY` (embeddings only) and `NEO4J_URI`/`NEO4J_PASSWORD`, held as GitHub Actions secrets for the Graphiti worker. Nothing in the client bundle.
- **Private PDFs:** owner-only storage and routes, no public URLs, never framed by another origin or written to the repo (§4.11). PDF uploads are untrusted input: parsed in a function with a size cap and a page cap, never executed.
- **No scraping where terms forbid it:** Substack RSS only; Stratechery public feed, link-out; Medium RSS only; respect robots.txt per article path; one fetch per article; honest UA [EP §2, §4].
- **Server-side fetch of pasted URLs (SSRF):** http(s) only; resolve DNS and refuse private, loopback and link-local addresses; 10 s timeout; 5 MB cap; at most 5 redirects, each re-checked.
- **Untrusted source text:** sources are data, not instructions. The generator has no tools with side effects, its only output is the schema-validated `emit_story` call, and URLs in the output must pass the grounding check (§4.7).
- **Reader mode is owner-only.** Extracted text is never served to anyone but the owner (valid `pmds_owner` cookie) and expires after 30 days. If the app ever gets a second user, mode B is turned off for everyone except owner-authorised sources [EP §3].
- **Iframes:** `sandbox="allow-scripts allow-same-origin allow-popups"` (as in the prototype), and a 4 s load fallback.
- **App CSP and headers (v1, as built):** `vercel.json` sends on every path `X-Frame-Options: SAMEORIGIN` (not DENY, because the in-app reader frames same-origin routes), `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin` and `Content-Security-Policy: frame-ancestors 'self'`. The private PDF file route sets the same `X-Frame-Options`/`nosniff` values itself, plus `Content-Disposition: inline`, only to the owner (valid `pmds_owner` cookie). **Deferred past v1:** the full CSP (`script-src 'self'`, `frame-src` limited to iframe-mode sources); it needs the iframe-mode source list kept in step with the library, and a wrong list blanks embedded sources.

---

## 14. Open decisions

1. **Scheduler:** legacy Vercel Cron + guard (this doc), or Vercel Schedules (beta), which provider-research prefers?
2. **Ready by 08:00, or started at 08:00?** If ready-by, add the 06:00/16:00 LA submit crons (§3.3).
3. **Repo:** the project folder isn't a git repository yet. Write-back needs a GitHub repo and a fine-grained token. Private repo?
4. ~~Auth.js vs Clerk~~ Void: no sign-in flow; owner-key cookie (§8) (owner, 2026-12-07).
5. ~~Magic-link email sender~~ Void for the same reason (owner, 2026-12-07).
6. **Near-duplicate threshold:** start at Hamming ≤ 3 and tune.
7. **PDF store:** Vercel Blob private vs Postgres `bytea`.
8. **V2 graph DB:** Neo4j AuraDB Free vs FalkorDB (§15).

---

## 15. V2: Knowledge graph with Graphiti

Moved out of v1 on 2026-12-06. Product requirements: PRD-v2 §7 (KG1–KG4). Nothing below ships until the 20-article measurement passes.

### 15.1 Components

| Part | Choice | Notes |
|---|---|---|
| Library | **Graphiti** (getzep/graphiti) | Python, requires **Python ≥ 3.10**. Builds a temporal graph from "episodes"; each fact has valid-from / invalid-at times. |
| Worker | Python job on **scheduled GitHub Actions** ($0 for this volume), after each 08:00/18:00 run; alternative: a small always-on server | Reads new rows from Postgres, adds episodes, writes a small cache back. Not on Vercel Functions (Python + 300 s limit). |
| Graph DB | **Neo4j AuraDB Free** ($0) or **FalkorDB** (self-hosted or its cloud) | AuraDB Free: node limit stated as 50k on one Neo4j page and 200k on another (conflicting; plan for 50k); **pauses after 3 days idle** (the twice-daily worker keeps it awake; a paused instance must be resumed in the console). FalkorDB avoids the pause but needs hosting. |
| Extraction LLM | **Claude Haiku 5.5** ($0.10 / $0.50 per 1M) via Graphiti's Anthropic client | ~6–10 LLM calls per episode (per a third-party Graphiti docs mirror; measure). **Not Sonnet**: ≈ $220/month at the same volume. |
| Embeddings | **OpenAI `text-embedding-3-small`** ($0.02 / 1M tokens) | Claude has no embeddings model, so this needs an OpenAI key. Used for entity/edge dedupe and hybrid search. |
| Reranker | Graphiti's default cross-encoder is OpenAI-backed; use BM25 + embedding hybrid search without a cross-encoder first | Avoids a second paid model. |

### 15.2 Data flow

1. A run publishes stories and ingests items (§4). Each new row gets `graph_status = pending`.
2. The worker picks pending rows and adds each as an **episode** (`add_episode`), with `reference_time = published_at` so the timeline is correct:
   - **Story** → episode text = first slide + mind-map center and gists + hooks + opinion (≈ 1–2K tokens), name = story id.
   - **Article / decision / coverage item** → title + publisher + date + the first ~2K tokens of extracted text (respecting the 30-day text TTL; after that, only the excerpt).
   - **Private PDF** → its own `group_id = 'private'` so private facts never mix into anything shared (PRD-v2 KG4).
3. Graphiti extracts entities and edges with typed models (Pydantic): **Company**, **Concept**, **Source**, **Story**, **Person**. Edges like `Story —DISCUSSES→ Concept`, `Company —DECIDED→ (fact, dated)`, `Source —MENTIONS→ Company`, `Person —SAID→ quote`, `Concept —RELATED_TO→ Concept`. Company nodes are seeded from `library/companies/` with their slugs so extraction resolves to them, not new spellings.
4. The worker writes back to Postgres a small read model: `story_concepts(story_id, concept_id, concept_name)`, `concept_neighbors(concept_id, json)`, refreshed per run. Marks rows `graph_status = done` and logs every LLM/embedding call to `cost_ledger` (`kind = graph`).

### 15.3 How the app queries it

- The app never talks to the graph DB directly. `GET /api/concept/:id` and `GET /api/story/:id/connections` read the Postgres read model (fast, cheap, works when AuraDB is paused).
- The worker precomputes: for each story, the top 3 cross-company stories sharing a Concept (KG1); for each concept, its stories, sources and companies by date (KG2); for each company, its top 5 concepts (KG3 AC3).
- Ad-hoc search ("what else connects to price fences?") runs through Graphiti's hybrid search in the worker on demand via a GitHub Actions `workflow_dispatch`, or later a small server if latency matters.

### 15.4 Cost

| Item | Estimate | Basis |
|---|---|---|
| Extraction, Haiku 5.5 | ≈ $5–11/month | ~2,000 items/month × 6–10 calls/episode × typical Graphiti prompt sizes, at $0.10 / $0.50 per 1M |
| Embeddings, `text-embedding-3-small` | < $0.10/month | $0.02 / 1M tokens |
| Graph DB | $0 | AuraDB Free (or FalkorDB self-hosted) |
| Worker | $0 | Scheduled GitHub Actions (or a small server) |
| **Monthly total** | **≈ $5–11** | |
| One-time 12-month backfill | ≈ $10–35 | Same per-item cost over the backfill items |
| Same extraction on Sonnet 5.5 | ≈ $220/month | **Avoid** |

### 15.5 Before committing
Run Graphiti on **20 real articles**: count LLM calls and tokens per episode, compute $ per item, spot-check 50 extracted facts, and count duplicate Concept nodes. Proceed only if cost per item fits the estimate above and ≥ 80% of facts are correct (PRD-v2 §7 gate).

### 15.6 Risks
- **Call count uncertainty:** the 6–10 calls/episode figure is from a third-party mirror, not Zep. Measure; the budget guard (§9) caps graph spend per run.
- **AuraDB limits:** conflicting 50k / 200k node limits and the 3-day idle pause. The read model in Postgres keeps the app working while paused; plan migration to FalkorDB or AuraDB Professional if nodes approach 50k.
- **Haiku extraction quality:** smaller models may mis-type entities or create duplicate concepts. Mitigate with typed entity models, seeded Company nodes, and a dedupe pass; escalate only failing episodes, never the whole stream, to a larger model.
- **Second vendor key:** OpenAI for embeddings adds a key and a bill (cents). Keep it embeddings-only.
- **Privacy:** PDF facts in a separate `group_id`; never included in connections shown for non-private stories.
- **Python in a Node stack:** isolated in one worker with pinned versions; the app depends only on the Postgres read model.
