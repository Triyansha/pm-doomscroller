# Company business-model page: implementation plan

**Goal:** the company page opens with a business-model section that reads in ten seconds, exactly as approved in round 3 of the mockups (`research/business-model-mockups/round-3.html`, owner: "absolutely love the company mockups in round 3", 2026-12-12). The existing stories timeline stays below it.

**Approved design (round 3):**
1. Header: logo tile, name, "Public. Updated after Q3 2026 results." For a private company, a hatched "Private, no audited numbers" pill.
2. **Explainer:** 50–60 words on what the company does, for whom, and why a PM should care.
3. **How it makes money:** one 17px sentence.
4. **Where the money comes from:** ranked rows, each a card with a logo tile, the name, the share and a bar drawn to scale against 100%, plus one line on what the business is. Tapping a row opens how it charges, last quarter's change, its stage and "See N stories". The top four rows show; the rest fold into "N smaller lines, ~X% together". A private company swaps the rows' shares for list prices and shows "The numbers we have" (each value tagged Filing / Company / Investor / Estimate) with a "What the tags mean" fold. A SaaS pricing table folds under the rows when there is one.
5. **Quarter strip:** folded to the biggest change; opens to all changes with glyphs (up, down, launched, price, bet, shut down, funding).
6. **Money map:** an optional small diagram of what feeds what, then group folds ("Devices, feeds Prime, shopping, ads"), each listing its businesses with what they are and how they earn. The shut-down group comes last, with names struck through.
7. **Early bets:** rows with "Why we call it a bet" inside.
8. **About these numbers:** a fold with the as-of note and the sources list.
9. **Stories:** the existing timeline. Line chips filter it, and "See N stories" on a row jumps to it filtered.
10. **🐣 duckling** on the page (shipped in d2b1aab). A note is saved with `company:<slug>` and the section in view.

**Rules from the owner:**
- Figures come from public sources only: filings, earnings releases, company blogs, reputable press, and other listed companies' blogs.
- Private companies use published estimates, each tagged with who said it and when. Anything unknown says "not published", never a guess.
- The data refreshes every quarter, and after each earnings report the "what changed" items are updated.
- Early bets are our judgement, with a one-line reason shown.
- Logos: Simple Icons marks where one exists, otherwise a monogram tile. Never a drawn approximation.

## Decisions taken (round 3's open questions, decided with the defaults the mockup proposed)
- **Explainers:** written by the generator, from the same sources as the rest. The owner reviews them on the preview.
- **First screen:** show rows over 5% of revenue, at most four. The rest fold.
- **Money-map diagram:** only when the data includes one (a company where one line clearly feeds another). Otherwise just the group folds.
- **Quarter strip:** folded by default.
- **Duckling:** saves the section in view, not which rows were open.
- **Logos:** Simple Icons 13.21.0 paths, inlined at build time, so the app makes no third-party requests.

## Architecture
- **Data, `shared/business.ts`:** a zod `BusinessModelSchema` that mirrors the mockup's data (rows, rest, qc, map, bets, numbers, sources, pricing table rows, an optional diagram as nodes and edges). One validated JSON file per company in `library/business/<slug>.json`, checked into git, so every refresh goes through preview and ship like code.
- **Generator, `tools/business-model.ts`:**
  - **Request:** for each company, one Sonnet 5.5 request with web search. Its inputs are the company's `library/companies/<slug>.md` file, the list of that company's published stories (id, title, date), and a prompt that encodes the rules above, round 3's word budgets, and a worked example (Amazon round-3 data).
  - **Output:** the tool returns BusinessModel JSON. Each row and each bet carries `storyIds`, the stories the model assigns to that line.
  - **Validation:** zod, every number must have a source URL, and stage and early-bet calls must come with a reason. A company that fails validation is left out.
  - **Modes and cost:** `--dry-run` estimates the cost, `--slugs a,b` limits the run, `--max-usd` caps it, and the ledger records it as kind 'backfill'.
- **Build step:** `tools/build-companies.mjs` also bundles `library/business/*.json`, plus the logos they reference, into `prototype/src/data/business.generated.ts`.
- **UI:**
  - New `prototype/src/components/BusinessModel.tsx`, rendered at the top of `CompanyPage` when the company has data. Without data, the page is unchanged.
  - Styles follow round 3's tokens (`--card`, `--tile`, `--ink-2`, `--track`, a 4px spacing scale, radius 14/8) under a `.bm-*` namespace in `styles.css`.
  - Row "See N stories" sets the timeline filter.
  - The duckling's context gains the section in view.
- **Refresh (v1):**
  - A reminder only: `docs/backlog.md` records "refresh business models after each earnings season (Feb, May, Aug, Nov)", and the owner says "refresh business models".
  - An automatic quarterly job is v2, once v1 has proved itself.

## Tasks
1. Schema and fixtures. `shared/business.ts` plus a hand-written `library/business/amazon.json` transcribed from round 3's data. Tests: the schema accepts Amazon and rejects a row with no source, or a share over 100.
2. Logos. A Simple Icons subset step in `build-companies.mjs` that reads `logo: "si:<slug>"` from the JSON files and inlines the paths. Monogram fallback. Tests: a known slug resolves; an unknown one falls back.
3. The `BusinessModel` component and its styles, matching round 3: rows (rest, open, sunsetting, shut down), the folds, the quarter strip, the money map with the optional diagram, bets, numbers with tags, sources. Tests (jsdom): the explainer renders first; only the top rows are open; the fold shows "~X% together"; "See N stories" filters the timeline; private companies show tags and no shares.
4. CompanyPage integration, plus the duckling's section context. Tests: a company without data looks exactly as before; feedback context includes the section.
5. Layout and accessibility checks. Extend `tools/audit.mjs` and `tools/a11y.mjs` with a company page that has data (rows open and closed, the money map open), at 390x844 and 360x640. Zero issues.
6. The generator tool, with dry run, caps, validation and the story assignment, plus tests using a fake LLM.
7. Pilot data. Generate five companies spanning the kinds: Amazon (giant), Figma (SaaS), Netflix (consumer subscription), OpenAI (private, estimates) and Exa (private, small). Cost about $2–3, under the owner's $5 line. Review them by hand against their sources, then put them on the preview.
8. After the owner approves on the preview: generate the remaining 30 companies (cost estimated by dry run and quoted for the owner's OK, likely $10–15), then ship.

## Review focus
- A private company with almost no public numbers must render cleanly: "not published" everywhere and no empty bars.
- Shares that don't add to 100 (rounding) must not break the bars or the "together" sum.
- A long company name or business-line name must wrap in a 360px-wide phone, never overflow.
- A row with no stories shows "No stories yet". It must never be a dead link.
- Offline: the bundled JSON renders without the API.
