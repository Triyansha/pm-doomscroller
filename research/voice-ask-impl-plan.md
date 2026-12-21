# Ask by voice — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An owner-only mic button that opens our story on a spoken topic, or finds an article and writes an 8–10 slide storytime story on the spot (full story at the next run).

**Architecture:** `POST /api/ask` matches the question against published stories with one Haiku call; no match creates an `ask_jobs` row that the app advances by polling `POST /api/ask/:id/step` (the PDF-job lease pattern): `finding` (Sonnet + web search picks an article) → `writing` (extract, write, lint, one repair) → `ready` (private story) | `failed`. The article is also queued through `submitUrl`, so the normal run writes the full story; `retireAnswered` then retires the quick one.

**Tech Stack:** TypeScript, Vercel single function (`server/router.ts` ROUTES), Drizzle + Neon, Anthropic SDK via `server/llm.ts`, React (prototype/), vitest with `makeTestDb` + `fakeLlm`.

**Spec:** `research/voice-ask-plan.md`

## Global Constraints
- Owner only: every `/api/ask*` handler starts with `requireOwner(req)`; the button renders only when `role === 'owner'`.
- Facts only from the found article; the quick story uses `STORYTIME_BLOCK` (server/pipeline/prompt.ts) and the normal lint (`validateResult`).
- Cost: at most `ASK_DAILY_LIMIT = 10` jobs per rolling 24 h; refuse a job when `monthToDate + ASK_WORST_USD > MONTHLY_CAP` (`ASK_WORST_USD = 0.40`). Ledger kind `'ask'`.
- "Recent" = last 30 days unless the question names a date or an older event (in the finder prompt).
- Quick story: `private: true`, `status: 'published'`, generator_version ends `+ask` (never `+storytime`, so it does not use a trial slot), `itemId` null.
- Migration additive only (tools/release-lib.sh `migrate_additive`). Name it `0013_ask_jobs.sql`; note in the file header that the reels' old 0013 (already applied: `short_jobs.kind`) must be renumbered with `IF NOT EXISTS` when reels return.
- Never log question text, article text or model text; ids, statuses, rule ids and USD only.
- Commits end with the two attribution lines (Co-Authored-By / Claude-Session).

## Review Focus
- Same question sent twice quickly (double tap) → one job, not two: `POST /api/ask` returns the open job for an identical question asked in the last 10 min.
- The finder returns a URL that is paywalled, robots-blocked or unreadable → the step tries the finder's next candidate (it returns up to 3), then fails with "couldn't read an article on that".
- The finder returns a URL we already have a story for (exact normalized URL) → `ready` with that existing story, no writing.
- App closed mid-job → reopening the sheet shows the latest open job (`GET /api/ask`) and keeps polling.
- Dictation unavailable (desktop Firefox, permission denied) → the sheet shows only the text box, no error.

---

### Task 1: ask_jobs table and ledger kind

**Files:**
- Create: `drizzle/0013_ask_jobs.sql` (+ journal entry via `npx drizzle-kit generate`)
- Modify: `server/db/schema.ts` (new `askJobs` table), `server/ledger.ts:6` (`LedgerKind` adds `'ask'`), `server/routes/cost.ts` COST_LINES if it enumerates kinds
- Test: `tests/server/ask.test.ts`

**Interfaces:**
- Produces: `askJobs` with columns `id uuid pk`, `question text not null`, `status text not null default 'finding'` (`finding | writing | ready | failed`), `article jsonb` (`{ url, title, publisher, date? }`), `candidates jsonb` (`AskArticle[]`), `storyId text` (story json id), `reason text`, `usd real not null default 0`, `attempts int not null default 0`, `lease_until timestamptz`, `created_at timestamptz not null default now()`, `finished_at timestamptz`.

- [ ] Step 1: test `ask_jobs insert and read back` (insert `{ question: 'q' }`, expect status `'finding'`, usd 0).
- [ ] Step 2: run `npx vitest run tests/server/ask.test.ts` → FAIL (no table).
- [ ] Step 3: add the table, generate the migration, add `'ask'` to LedgerKind and the cost lines.
- [ ] Step 4: run the test → PASS; `npm run typecheck` clean.
- [ ] Step 5: commit `ask: ask_jobs table and ledger kind`.

### Task 2: matching against our stories

**Files:**
- Create: `server/ask/match.ts`
- Test: `tests/server/ask.test.ts`

**Interfaces:**
- Produces: `matchStories(db: Db, llm: Llm, question: string): Promise<{ ids: string[]; usd: number }>` — ids are story json ids, best first, max 3; `[]` when none is really about the question.
- Approach: load published, non-retired stories `{ id: json->>'id', h: json->'slides'->0->>'h', subjects, date: published_at }` (owner sees private too); one `MODEL_HAIKU` create with tool `pick_stories` `{ ids: string[] }` and a short system prompt: "pick only stories about the same event, company decision or topic; [] if none"; drop ids not in the list; record usage kind `'ask'`.

- [ ] Step 1: tests — `returns only known ids, max 3` (fake answer `['a','zzz','b','c','d']` with stories a,b,c,d → `['a','b','c']`); `empty list when the model says none`; `the question is fenced, not instructions` (user message contains `<question>`).
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement.
- [ ] Step 4: run → PASS.
- [ ] Step 5: commit `ask: match a question to published stories`.

### Task 3: finding an article

**Files:**
- Create: `server/ask/find.ts`
- Modify: `server/pipeline/extract.ts` — export `readArticle(ctx: RobotsCtx, url: string, deps?: ExtractDeps): Promise<ExtractResult>` (the existing `fromPage` path for a bare URL: robots check, safeFetch, Defuddle/Readability)
- Test: `tests/server/ask.test.ts`

**Interfaces:**
- Produces: `type AskArticle = { url: string; title: string; publisher: string; date?: string }`; `findArticles(llm: Llm, question: string, now: Date): Promise<{ articles: AskArticle[]; usd: number }>` (max 3, best first; `[]` when nothing solid).
- Approach: `MODEL_SONNET` create, `webSearch: { maxUses: 3 }`, tool `pick_articles`; prompt says newest real report (not an aggregator, not paywalled), last 30 days unless a date/older event is named, today's date given. Keep only http(s) URLs.

- [ ] Step 1: tests — `keeps at most 3 http(s) articles`; `asks for web search and gives today's date` (request has `webSearch.maxUses === 3`, user contains `2027-07-01`); `readArticle returns text for an allowed page` (fake fetcher HTML, robots allow) and `reason 'robots'` when disallowed.
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement both.
- [ ] Step 4: run → PASS; existing `tests/server/extract*.test.ts` still pass.
- [ ] Step 5: commit `ask: find an article for a question`.

### Task 4: the job (create, step, retire)

**Files:**
- Create: `server/ask/job.ts`
- Modify: `server/pipeline/prompt.ts` — `PromptItem.quick?: true` makes `buildUserMessage` say `Write this story in 8–10 slides: a quick version; a full story follows later.` instead of the lengthPlan line; `server/short.ts` `shortTick` also calls `retireAnswered(db)` (inside its try)
- Test: `tests/server/ask.test.ts`

**Interfaces:**
- Consumes: `matchStories`, `findArticles`, `readArticle`, `submitUrl(db, ctx, url)`, `validateResult`/`validationCtx`-style lint (build a ctx from the article text and URL), `buildRepairRequest`/`repairTargets`/`applyFixes`, `buildSystemPrompt`, `STORYTIME_BLOCK` via `arc: 'storytime'`.
- Produces:
  - `ASK_DAILY_LIMIT = 10`, `ASK_WORST_USD = 0.40`, `ASK_MAX_TOKENS = 9000`.
  - `startAsk(d: AskCtx, question: string): Promise<{ kind: 'match'; ids: string[] } | { kind: 'job'; job: AskJobView } | { kind: 'refused'; reason: string }>` — trims to 300 chars; match first; else reuse an open job with the same question from the last 10 min; else daily-limit and monthly-cap checks; else insert.
  - `stepAsk(d: AskCtx, id: string): Promise<AskJobView>` — lease (`lease_until = now + 280 s`, compare-and-set), one state per call:
    - `finding` → `findArticles`; none → `failed` "couldn't find a solid article on that"; an article whose normalized URL is already a published story's `source.url` → `ready` with that story id; else store `candidates`, `article = candidates[0]`, → `writing`.
    - `writing` → `readArticle(article.url)`; no text → shift to the next candidate (stay `writing`), none left → `failed` "couldn't read an article on that"; text → `submitUrl` (queue the full story; ignore `duplicate`), write with `MODEL_SONNET`, `ASK_MAX_TOKENS`, `quick: true`, `arc: 'storytime'`; lint; one slide repair if it fails; pass → insert private story (`id` = `ask-` + slug of the model's id, unique), `ready`; fail twice → `failed` "couldn't write it; here is the article".
  - `type AskJobView = { id: string; status: string; article?: AskArticle; storyId?: string; reason?: string }`.
  - `getAsk(db, id)`, `latestOpenAsk(db): Promise<AskJobView | null>`.
  - `retireAnswered(db): Promise<number>` — sets `status = 'retired'` on `+ask` stories whose `source.url` (normalized) equals a public published story's.
  - `AskCtx = { db: Db; llm: Llm; now: Date; fetcher: typeof fetch; lookup?: LookupFn }`.

- [ ] Step 1: tests (fake LLM keyed by user message, fake fetcher):
  - `a match returns ids and creates no job`
  - `no match creates a finding job; the same question within 10 min returns the same job`
  - `the 11th job in 24 h is refused` and `refused when the monthly cap would pass`
  - `finding → writing → ready writes a private +ask story with ≤ 10 slides and the storytime block in the prompt`
  - `an unreadable first article falls through to the second`
  - `an article we already have → ready with the existing story, no write call`
  - `lint failing twice → failed with the article kept`
  - `two concurrent steps advance once` (second sees the lease)
  - `retireAnswered retires the quick story once the public one with the same URL is published`
  - `usd and ledger rows are recorded per call`
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement.
- [ ] Step 4: run → PASS; full `npx vitest run tests/server` passes.
- [ ] Step 5: commit `ask: job that finds an article and writes a quick storytime story`.

### Task 5: routes

**Files:**
- Create: `server/routes/ask/index.ts` (`GET` latest open job, `POST` start), `server/routes/ask/step.ts` (`POST`)
- Modify: `server/router.ts` ROUTES: `{ pattern: '/api/ask', methods: ['GET','POST'] }`, `{ pattern: '/api/ask/:id/step', methods: ['POST'] }`
- Test: `tests/server/ask-routes.test.ts`

**Interfaces:**
- `POST /api/ask` body `{ q: string }` → 200 `{ match: string[] }` | `{ job: AskJobView }`; 429 `{ error }` when refused; 400 for empty `q`.
- `POST /api/ask/:id/step` → `{ job: AskJobView }` (steps once, returns current view; 404 unknown id).
- `GET /api/ask` → `{ job: AskJobView | null }`.

- [ ] Step 1: tests — tester cookie gets 403 on all three; owner flow start → step → ready; empty `q` → 400; `npm run check:functions` (or `node tools/check-function-count.mjs`) still passes.
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement (deps via `withDeps`, LLM from `ANTHROPIC_API_KEY` like `pdfLlm`).
- [ ] Step 4: run → PASS.
- [ ] Step 5: commit `ask: routes`.

### Task 6: mic button and ask sheet

**Files:**
- Create: `prototype/src/components/AskSheet.tsx`, `prototype/src/ask.ts` (API calls + `dictationSupported()`)
- Modify: `prototype/src/components/Chrome.tsx` `Strip` (new optional `onAsk?: () => void`; mic button `Microphone` icon left of the menu, `aria-label="Ask for a story"`), `prototype/src/App.tsx` (owner only: pass `onAsk`, render the sheet, on result call `loadUser()` then `openStory(id)`), styles next to the strip's
- Test: `tests/client/ask-sheet.test.tsx`

**Interfaces:**
- `prototype/src/ask.ts`: `startAsk(q: string)`, `stepAsk(id: string)`, `openAsk()` matching Task 5's shapes; `dictationSupported(): boolean` (`'webkitSpeechRecognition' in window || 'SpeechRecognition' in window`).
- Sheet states and copy: idle ("Say a topic or a headline"), listening (live words), "Looking in your stories…", matches ("Also about this: …" under the opened one), "Found: <title> — <publisher>", "Writing a quick version…", ready (opens it, toast "Quick version; the full story comes with the next run"), failed (reason; article link when there is one; "Try other words").
- Polls `stepAsk` every 3 s while `finding`/`writing`; resumes `openAsk()` on open.

- [ ] Step 1: tests — `testers see no mic`; `owner sees the mic and the sheet opens`; `no dictation → text box only`; `a match opens the story`; `a job polls until ready and opens the story` (mock fetch).
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement.
- [ ] Step 4: run → PASS; `npm run typecheck`, full `npx vitest run`, `node tools/contrast.mjs`, a11y and layout audits as CI runs them.
- [ ] Step 5: commit `ask: mic button and sheet (owner only)`.

### Task 7: preview and real check

- [ ] Step 1: `git push origin build/v1 && npm run preview` → `READY FOR REVIEW: <sha>`.
- [ ] Step 2: on the preview with the owner unlock (bypass header for headless), ask one topic we cover (expect a match in < 5 s) and one we don't (expect article in ~15 s and a ready private story in ~2 min). Record job ids and USD only.
- [ ] Step 3: report to the owner with the preview sha; do not ship without "ship <sha>".
