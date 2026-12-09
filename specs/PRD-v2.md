# PM Doomscroller — PRD v2 (granular)

**Owner:** Triyansha · **Status:** Draft for review · **Date:** 2026-12-06
**Builds on:** `specs/PRD.md` (v1). **Companion docs:** `specs/tech-design.md`, `specs/wow-features.md`, `specs/story-writing-brief.md`, `guide/pm-case-study-guide.md`.

"Prototype" below means the React app in `prototype/src/` as of today. Each story says what the prototype already does, so the gap to v1 is clear.

---

## 1. Goals and non-goals

### Goals
1. **Replace the doomscroll.** When I reach for my phone, I open this instead of a social feed, and it feels just as easy to start.
2. **Make every case debate-ready.** After the last slide I can explain the decision, defend a credible alternative, discuss the evidence, and say what would change my mind (BRIEF.md learning outcome).
3. **Train the Aced competencies.** Over a month, the feed covers strategy, product sense, pricing, GTM, metrics and execution, technical, AI product sense and estimation, and it leans toward my weakest one.
4. **Stay honest.** The wording of every claim says whose it is: the source's ("Netflix says…"), my read ("My read:") or a proposed test ("Try this:"). No badges; `basis` is hidden metadata the pipeline lints. No invented numbers, quotes, dates or URLs.
5. **Run on its own.** New stories arrive twice a day without me doing anything, for under $100/month, with the spend visible in the menu bar.
6. **Grow with me.** I can paste a URL or upload a private research PDF, and the library (Markdown in this repo, plus a private store for PDFs) keeps it.
7. **Make it stick.** Each story leaves a picture in memory: a core-idea mind map, and memory cues on every text slide.

### Non-goals (v1)
- Multi-user accounts, social features, sharing feeds with others. (Sharing would also change the reader-mode legal position; see `research/embedding-permissions.md` §3.)
- Native iOS or Android apps. The web app in the phone browser is the app (no installable PWA, owner, 2026-12-07).
- Voice, narration, reels and AI sparring (see §5, Deferred).
- The Graphiti knowledge graph (see §5 and §7: V2).
- Full-text republishing of sources. Stories are original commentary with short attributed quotes.
- Maximising time in app. Time in app is capped by design (§2.2).

---

## 2. Success metrics

All metrics are personal: one reader, measured from the `user_events` table (see tech-design §5). They show on the Progress sheet as a weekly view, not as a live counter.

### 2.1 Learning and habit

| Metric | Definition | Target (first 8 weeks) |
|---|---|---|
| **Daily return rate** | Days with at least one `slide_done` event ÷ days in the period | ≥ 5 of 7 days |
| **Cases finished per day** | Stories with every slide done, per active day | ≥ 1 (median) |
| **Slides per session** | `slide_done` events per session (session = activity with gaps < 10 min) | 15–40. Below 15 means the hook is weak; above 40 every session is worth a look in the time statistics |
| **Debate-ready self-check pass rate** | Of finished stories, the share where I tick all four boxes on the end-of-story self-check: explain / defend alternative / evidence / what changes my mind | ≥ 70% |
| **Bookmarks revisited** | Bookmarked stories reopened at least 2 days after saving ÷ bookmarks made | ≥ 40% |
| **Call-it accuracy** (diagnostic, not a target) | Correct `callit` answers ÷ answered | Tracked per competency. A falling rate in one competency triggers the thin-skill boost |
| **Week-later recall** (manual) | Once a week, pick a story from last week and talk about it for 10 minutes (v1 PRD success signal) | Pass most weeks |

### 2.2 Time in app: measured, not capped (owner, 2026-12-07)

The daily cap, stop card, "One more" link, late-night XP block and compulsive-reopen tracking are dropped (owner, 2026-12-07). Instead, time in app is **measured** and shown in statistics:
- active minutes today;
- a 7-day bar chart;
- average session length;
- total.

Streaks still count a day as done at **1 finished case**; no XP multipliers for long sessions. Bookmarks stay story-level. The feed ends with the "You're caught up" card.

---

## 3. User stories with acceptance criteria

*Status: every "Prototype:" note below records the prototype's state; the v1 build (branch `build/v1`) closes each of them and they are marked "v1: done".*

Format: **As me, I want … so that …**, then acceptance criteria (AC). "Prototype" notes what exists.

### 3.1 Feed gestures and navigation

**F1. Vertical swipe between stories.** I want to flick up and down between stories so the feed feels like reels.
- AC1: Vertical scroll snaps to exactly one story per screen (`scroll-snap-type: y mandatory`, `scroll-snap-stop: always`). A fast flick never skips a story.
- AC2: The story that is ≥ 60% visible is the active story. Only the active story records slide reads.
- AC3: Overscroll does not trigger browser pull-to-refresh inside the feed (`overscroll-behavior: contain`).
- AC4: The end of the feed shows the caught-up card, never a blank screen (stop card dropped, owner, 2026-12-07).
- Prototype: done (CSS scroll-snap, IntersectionObserver at 0.6). **v1: done.**

**F2. Horizontal swipe within a story.** I want to swipe sideways through slides.
- AC1: Horizontal snap, one slide per swipe, no skipping.
- AC2: A segmented progress bar at the top shows current, done and unread slides.
- AC3: A slide counts as **read** after 1.2 s in view while its story is active. This emits `slide_done` once per slide.
- AC4: Diagrams that pan (timeline, flow, screenshot zoom) capture their own horizontal drag. They never fight the slide swipe: panning is limited to inside the diagram's bounds, and the slide swipe works from the slide edges.
- AC5 (**swipe regression**): no element inside a slide may become horizontally scrollable and capture the swipe. Slide containers use `overflow-x: clip` (never `auto`/`scroll`); content that is too wide wraps, shrinks or scrolls vertically.
- AC6: `tools/audit.mjs` visits every slide of every story at 390×844 and 360×640 and fails if any slide has `scrollWidth > clientWidth + 1` or a computed `overflow-x` of `auto`/`scroll` on the slide or its children (other than the `.track` itself and opt-in pan diagrams under AC4). It runs in CI on every story change and on every generated story before publish.
- AC7: A Playwright swipe test flicks left/right through every slide of each fixture story and asserts the slide index advances by exactly one per swipe.
- Prototype: AC1–3 done. AC5 done (`overflow-x: clip` on `.slide-inner`, after the 2026-12-06 review found stories where swipe was stuck). AC6 done as the `sideways` check in `tools/audit.mjs`, not yet in CI. AC4 and AC7 to do. **v1: done.**

**F3. Keyboard.** I want to read on a laptop without a mouse.
- AC1: ↓ or `j` = next story; ↑ or `k` = previous story; → or `l` = next slide; ← or `h` = previous slide.
- AC2: Keys do nothing while focus is in an input, textarea or select, or while a sheet is open.
- AC3: `Esc` closes any sheet and returns focus to the control that opened it.
- AC4: `b` toggles bookmark and `o` opens the full source. `m` jumps to the mind map. All three are listed in a `?` shortcut sheet.
- AC5: Every action reachable by key is also reachable by a visible button.
- Prototype: AC1–3 done. AC4 (`b`, `o`, `m`, `?`) not yet. **v1: done.**

**F4. Tap controls.** I want to move one-handed without precise swipes.
- AC1: Visible previous and next buttons at the bottom of every story, disabled at the ends.
- AC2: On `text`, `metric` and `evidence` slides, tapping the left or right 20% edge goes back or forward. On interactive kinds (`mindmap`, `timeline`, `paths`, `flow`, `screenshot`, `callit`, `opinion`), edge taps are off so they can't swallow an answer tap.
- AC3: A **Map** pill jumps to the mind map. After a jump from the map, it reads **Back to map**.
- AC4: Swipes always have a single-pointer alternative (buttons), per WCAG 2.2 SC 2.5.7 Dragging Movements.
- Prototype: AC1, AC3, AC4 done. AC2 (edge taps) not yet. **v1: done.**

**F5. Resume.** I want to land exactly where I stopped, on any device.
- AC1: On open, the feed scrolls to the last active story and slide, with no animation.
- AC2: Each story remembers its own last slide (`slidePos`). Returning to a half-read story restores that slide.
- AC3: Progress sheet → "Pick up where you left off" lists unfinished stories with "Slide n of N".
- AC4: Cross-device: position written on device A shows up on device B within 10 s of B opening while online (see §3.10).
- Prototype: AC1–3 done, on this device only. **v1: done.**

**F6. Feed order doesn't reshuffle under my thumb.**
- AC1: Ranking runs once per session and when a run publishes new stories. New stories are inserted *after* the current position, never above it.
- Prototype: done (rank once per session). **v1: done.**

### 3.2 Story structure and slide kinds

**S1. Story shape.** I want every story to follow one predictable shape so I can skim or go deep.
- AC1: Slide 1 is `text`: one heading (≤ 9 words) and one paragraph (≤ 40 words) with the central idea, plus a `hook` and an `icon`. An optional `big` figure is allowed only if the source reports the number.
- AC2: Slide 2 is the core-idea `mindmap` (S4).
- AC3: Every later slide carries one sub-idea: one heading (≤ 10 words), and at most one paragraph (≤ 55 words).
- AC4: The last slide is always `opinion`.
- AC5: Length is flexible from 8 to 60 slides, chosen from the triage score (guide §2 thresholds) and the material (owner, 2026-12-07): about 10 for one decision with thin evidence, 20–30 standard, 40–50 for long articles that need detailed explaining, up to 60 for a dense multi-year arc, several linked decisions, or a dense idea that needs examples. No forbidden gaps between bands. Never padded; never cut a mechanism, alternative, piece of evidence or consequence to stay short.
- AC6: The chain **feature → customer problem → mission → strategy → operating choices** is explicit across slides (guide §4 skeletons).
- AC7: For each competency tagged on the story, at least one slide makes me *do* the Aced move (story-writing brief, "Train the Aced moves"), preferably a `callit` or `paths` slide.
- AC8: **Outside examples** (a parallel company, a classic case, a book's framework) are allowed when they make the idea click. The sentence names the source ("Netflix faced the same fork in 2011…"), the slide has a `cite` link to a real page, and the example is never phrased as a fact about the subject company.

**S2. Slide kinds.** These are the ten kinds in `prototype/src/types.ts`. Each has an AC set that the generator lint checks (§3.3).

| Kind | What I see | Required fields and limits | Interaction |
|---|---|---|---|
| `text` | Heading + paragraph with memory cues (S5) | `h`, `p`; `icon`, `hook` (≤ 9 words) on every text slide after slide 1; at most one of `quote` (≤ 25 words + `who`), `compare` (two values + labels), `big`/`bigLabel` | None |
| `mindmap` | The core claim in the center with 5–7 branches that explain it; dashed cross-links | `center` = core claim ≤ 10 words; `branches[]` with `label` ≤ 4 words, `gist` ≤ 18 words, `type` ∈ decision/mechanism/tradeoff/evidence/customer/mission, `target` = an existing slide id; 1–2 `links` between related branches | Tap branch → shows its gist, then jump to target slide; **Back to map** returns (S4) |
| `timeline` | 4–7 milestones on an axis | each event: `date`, `label`, `detail`, `basis`; `source` for reported events; `changed` = what changed since the previous milestone | Tap a milestone to see its detail |
| `paths` | Two credible options side by side | `question`; `a`/`b` each with `title`, `thesis`, `benefits`, `costs`, `favoredWhen` (2–3 bullets each, ≤ 9 words); `chose` only if the company actually chose | **Pick-a-path**: I vote before the reveal |
| `flow` | Causal line diagram | 4–8 nodes, label ≤ 5 words, x/y 10–90, ≥ 22 units apart; edges with `tone` (accent = main path, warn = confounder) and `dashed` for weak links; edge label ≤ 3 words | Static in v1 |
| `screenshot` | Real, credited product screenshot with numbered hotspots | `img`, `alt`, `credit`, `creditUrl`, `reconstruction`, `annotations[]`; `beside: true` when the licence forbids overlays | Tap a hotspot for its detail; pinch-zoom later |
| `evidence` | 3–5 items, each starting with its attribution in words ("Uber told investors…", "My read:", "Try this:") | `items[]` with `basis` (hidden), `text`, `source` for reported | Tap source to open it |
| `callit` | A prediction question before the reveal | `prompt`; exactly 3 options, exactly 1 `correct`; `why` ≤ 45 words; placed before the slide that reveals the answer | Tap an answer; it locks and shows why |
| `metric` | The metric a team would watch, the challenge, the counter-metric | `metric`, `why`, `challenge`, `counter` | None |
| `opinion` | A concrete PM stance, what would change my mind, debate prompts | `stance` ≤ 35 words; `mindChange`; 3–4 `debate` prompts covering explain / defend alternative / evidence / mind-change | "I'd back this" / "I'd argue against", then a collapsible rehearsal list |

- AC: The app renders every kind with no layout overflow at 360×640 CSS px (smallest supported phone viewport) at 100% and 200% text size.
- AC: Unknown kinds (from a newer generator) render as heading + paragraph, never crash.
- Prototype: all ten kinds render (`components/Slides.tsx`). **v1: done.**

**S3. End-of-story self-check (new).** After the opinion slide, I want a 4-box self-check so the debate-ready metric is real.
- AC1: Four checkboxes: "I can explain the decision", "I can defend the alternative", "I can name the evidence and what's unproven", "I know what would change my mind".
- AC2: Ticking any box is optional. Submitting emits `selfcheck` with the four booleans.
- AC3: If a box is unticked, offer a one-tap jump to the slide that covers it (mind map branch type → slide).

**S4. Core-idea mind map.** I want the mind map to explain the article's idea, not index its slides, so that reading the map alone gives me the argument.
- AC1: Slide 2 is a `mindmap`. Its `center` is the core idea as a short claim (≤ 10 words), e.g. "Whoever builds your cart owns your intent", never a topic word ("Agentic commerce"). The lint rejects a center of ≤ 2 words with no verb.
- AC2: 5–7 branches that together explain the idea: the problem it answers, the mechanism, the key evidence, the strongest counter-argument, the decision it forces, what it implies next. Each has `label` (≤ 4 words), `gist` (≤ 18 words), `type` and `target`.
- AC3: The gist is visible on the map (under the label, or on first tap before jumping), so a reader who never leaves slide 2 gets the argument. A second tap (or a "Go deeper" button) jumps to `target`; **Back to map** returns.
- AC4: 1–2 dashed `links` connect branches that genuinely relate. A second, later mind map is allowed for a big sub-argument.
- AC5: Accessible equivalent: branches are a list of buttons whose names are "label: gist".
- Prototype: types and brief updated (`gist` field); stories being rewritten. **v1: done.**

**S5. Memory cues.** I want the free space on each slide filled with visual cues so the idea sticks after I close the app.
- AC1: Every `text` slide after slide 1 shows a **concept icon** (`icon` from the fixed `CueIcon` set, the most literal picture: a fence for a price fence) and a **hook** (≤ 9 words, the one line to remember, not a repeat of the heading).
- AC2: Where the material supports it, a slide adds exactly one of: a **pull quote** (≤ 25 words with who said it), **side-by-side numbers** (`compare`: two values with labels, e.g. Lite $4 vs Auto $7 per 1,000 requests) or a **big number** (`big` + `bigLabel`). Never more than one per slide; varied across the story so slides don't look alike.
- AC3: Text slides show a faint **echo of the story's mind map** behind the text, with the branch this slide belongs to lit. It is decorative (`aria-hidden`, `pointer-events: none` except an optional tap to return to the map), stays under 3:1 contrast against the background so it never competes with text, and is hidden with `prefers-reduced-motion` animations off.
- AC4: Cues never push the paragraph into overflow at 360×640 at 100% text size; at 200% text the cues stack below the text and the slide scrolls vertically (A2 AC6), never sideways (F2 AC5).
- AC5: Numbers in `compare` and `big` follow the same grounding rule as reported text (E2 AC3).
- Prototype: icons, hooks, quotes, compare, big numbers and the map echo render (`components/Slides.tsx`). **v1: done.**

### 3.3 Editorial guardrails and automated lint

**E1. Banned phrases.** No story, slide, option, label or tooltip may contain these. Matching is case-insensitive, on word boundaries, after Unicode normalisation (curly quotes → straight).

From BRIEF.md and the v1 PRD:
- "the article describes"
- "the author explores"
- "PM tension"
- "AI-assisted concept"
- "a question for product strategy"

Added by `specs/story-writing-brief.md`:
- "the post"
- "in this article"
- "delve"
- "landscape"
- "game-changer"
- "in today's fast-paced"
- "it's important to note"

Added by `guide/pm-case-study-guide.md` §6:
- "In today's fast-paced world" (covered by the shorter phrase above)
- "it remains to be seen"
- "only time will tell"

Structural bans (checked by rule, not by string):
- Stacked mini-heading / heading / subheading on one slide. The schema allows exactly one `h` per slide, and no slide text may start with a short ALL-CAPS or Title-Case "eyebrow" line followed by a line break.
- Middle-dot-joined meta strings (`·` between two or more short tokens) in generated text.
- Emoji anywhere in generated text.
- Referring to the source as "the article" (any form) instead of by name.

**E2. Lint in the generation pipeline.**
- AC1: Every generated story passes `lintStory(story, sourceText)` **before** it can be published. Failing stories are never shown to me.
- AC2: The lint rejects on any banned phrase or structural ban (E1), with the slide id and the offending text in `stories.lint_report`.
- AC3: The lint also rejects on: word-limit breaches (S1, S2), a mind-map `target` that doesn't exist, duplicate slide ids, a last slide that isn't `opinion`, a `callit` without exactly one correct option, a claim-bearing slide without `basis` (claim-bearing = every `text`, `metric` and `paths` slide after slide 1, every timeline event and evidence item), a quote longer than 25 words, a `cite` or `source` URL that appears neither in the source item nor in the library Markdown, and a number on a `reported` slide that doesn't appear in the source text (numeric grounding).
- AC4: On rejection, the generator retries **once** with the lint report attached. A second failure discards the story and logs it in the run.
- AC3b: The lint also checks the v2 brief rules: slide 2 is a `mindmap` whose `center` is ≤ 10 words and every branch has a `gist` ≤ 18 words (S4); every `text` slide after slide 1 has `icon` and `hook` ≤ 9 words, the hook doesn't repeat the heading, and no slide stacks more than one of `quote` / `compare` / `big` (S5); attribution-in-wording (L1 AC2); length 10, 20–30 or 40–60 (S1 AC5).
- AC5: The banned list lives in one file (`specs/banned-phrases.json`, created at build time from this section) and is shared by the lint, the generator prompt and a unit test.
- AC6: The lint runs in CI on the hand-written prototype stories too.
- Prototype: `tools/lint-stories.ts` runs the banned phrases, word limits, map targets and basis checks on the hand-written stories. Not yet in a pipeline. **v1: done.**

**E3. Voice.** Stories talk to "you", in short sentences with concrete nouns and numbers, and refer to sources by name ("Netflix's engineers say…"). Checked by a reviewer pass (me) on the first 20 generated stories, then by spot checks.

### 3.4 Attribution in the wording (replaces the Reported / Our read / Test it badges)

**L1.** I want to tell at a glance what's fact, what's opinion and what's a proposed experiment, from the sentence itself. (The prototype's three badges were removed after the 2026-12-06 review: they weren't understood.)
- AC1: No basis badge, tag or colour code is rendered anywhere. `basis` (`reported | interpretation | test`) stays on every claim-bearing slide, timeline event and evidence item as hidden metadata.
- AC2: The text carries the attribution. `reported` → the sentence names the source ("Netflix's engineers say…", "Uber told investors…", "Thompson argues…"). `interpretation` → starts with "My read:", "Here's the catch:" or "I think…". `test` → starts with "Try this:" or "To find out, …". Every evidence item starts this way.
- AC3: The lint (E2) rejects a `reported` slide or item whose text names no source (no publisher, company or person from the source item, and no "says/said/told/reports/argues" verb), and an `interpretation` or `test` item without one of its lead-ins. Slide-level `text` slides warn rather than reject, so prose stays natural.
- AC4: Reported slides keep the `cite` link to the exact source passage or page when one exists.
- AC5: The `opinion` slide is implicitly my read and needs no lead-in.
- AC6: Flow diagrams that are hypotheses use dashed edges, and their caption says so in words ("My read of the causal chain").
- Prototype: badges being removed and story text rewritten to the v2 brief. **v1: done.**

### 3.5 Slide footer

**FT1.** Every slide has a quiet footer.
- AC1: Left: the **publisher** (logo if the publisher is in the registry, plus its name), and the **original publication date** in small type (e.g., "Dec 4, 2026").
- AC2: Right: a **bookmark** toggle (outline → filled, `aria-pressed`) and a **full-source** button ("Read the full original").
- AC3: The publisher sits in the footer. The **subject company** sits in the story header as a chip. They never share a style: subject = chip with logo and name at the top; publisher = plain text at the bottom.
- AC4: When a publisher is also the subject (a company's own blog), both still show, in their own places.
- AC5: Footer controls are 44×44 px hit targets, even if the icon is 19 px.
- AC6: No other chrome. No share, like or comment counts.
- Prototype: done. Bookmarks save the story. **Decided (owner, 2026-12-07): bookmarks stay story-level;** no slide-level bookmark is exposed. v1: done.

### 3.6 In-app reader policy

**R1.** I want to read the original without losing my place, when the publisher allows it.
- AC1: Every source has an `embed_policy` ∈ `iframe | reader | external`, decided by the rule in `research/embedding-permissions.md` §4:
  - **external (mode C)** if the item is paywalled or the source's terms forbid automated collection;
  - **iframe (mode A)** if the page sends no blocking `X-Frame-Options` or CSP `frame-ancestors`, and it's public;
  - **reader (mode B)** if robots.txt allows our user agent and a normal fetch returns 200;
  - otherwise **external**.
- AC2: **Mode A** shows the page in a sheet with its own chrome, plus a persistent "Open original" button. If the iframe hasn't fired `load` within 4 s, show the open-original fallback.
- AC3: **Mode B** shows a Defuddle/Readability extraction with the publisher logo, author, original date, canonical link and a prominent "Read on {publisher}" button. It's visible only to me, and it's cached for no more than 30 days.
- AC4: **Mode C** opens a new tab and logs `opened_external`.
- AC5: Fixed per-platform defaults: **Substack** → reader only from RSS `content:encoded`, else external. **Stratechery** → external always; never ingest the personal Passport feed. **Medium and Medium-hosted blogs** (e.g., Netflix Tech Blog) → external, RSS-only ingestion.
- AC6: The policy is re-checked every 30 days and stored with `embed_checked_at`.
- AC7: Paywalled items show a "Partly paywalled" or "Paywalled" tag in the reader bar.
- Prototype: a boolean `embeddable` (iframe or external). Mode B isn't built. **Migration:** replace `SourceRef.embeddable: boolean` with `embedPolicy: 'iframe' | 'reader' | 'external'`. **v1: done.**

### 3.7 Company navigation and logos

**C1. Logos everywhere, with names.**
- AC1: Company marks appear in the companies menu, filter chips, story headers (subject chips) and publisher footers.
- AC2: Every mark has an accessible name. A logo next to visible text is `aria-hidden` and the button carries the name ("Open Netflix: every article on Netflix, by date"). A logo on its own carries `role="img"` with `aria-label`.
- AC3: Marks render in the theme's ink colour (mask or `currentColor`), so they work in light and dark. Brand colour is used only for small accent dots.
- AC4: A missing mark falls back to a single-letter monogram, never a broken image.
- AC5: Logos are used nominatively only: no lockups with the app name, no logo as the app icon, smaller than the content (`research/logos-and-icons.md` §1.7).
- Prototype: done. Two companies use the monogram: Amazon and Scale AI (see `library/companies/README.md`). **v1: done.**

**C2. Company page (full page, not a sheet).** Tapping any company (logo in the menu, a filter chip, a story's subject chip, a publisher credit) opens a full-screen company page.
- AC1: Header: logo, name, mission (quoted, linked to source), and a small row of primary sources (engineering blog, newsroom, IR, filings) from `library/companies/<slug>.md`.
- AC2: Body: a mind-map-like diagram of **every article on that company in the library**: (a) stories whose subject, mention or publisher is the company; (b) the dated decisions in the company file's "Decisions worth studying"; (c) the links in its "Independent coverage" section, plus (full build) ingested `items` mentioning it. Nodes hang off a **vertical timeline spine ordered chronologically** (oldest at top, newest at bottom, auto-scrolled to the newest on open), each labelled with date, short title and publisher. Items with no parseable date sit in an "Undated" group at the end.
- AC3: Node styles distinguish the three kinds by shape and a text label ("Story, 24 slides", "Decision", "Coverage"), never by colour alone. Stories I've finished show a check; stories I've started show "Slide n of N".
- AC4: Tapping a node with slides opens that story at slide 1, or my saved slide. Tapping any other node opens its source under the reader policy (R1). Back returns to the company page at the same scroll position.
- AC5: Accessible equivalent: the diagram is also an ordered list (by date) of buttons with the same labels; keyboard ↑/↓ moves between nodes, Enter opens.
- AC6: Works at 360×640 with no horizontal page scroll; the spine wraps labels rather than overflowing (F2 AC5).
- AC7: Data: built by `tools/build-companies.mjs` from `library/companies/*.md` (decisions + coverage → `events`), merged at runtime with stories; in the full build, from `sources`/`items`/`stories` (tech-design §4.10).
- Prototype: `build-companies.mjs` already emits `events`; the full-page diagram is being built from this review. **v1: done.**

**C3. Filter.** From the companies menu I can filter the feed to one company (as subject, mention or publisher), and clear it from a chip in the top bar.
- Prototype: done. **v1: done.**

**C4. Subject vs publisher.** Data and UI keep them separate. `Story.subjects` and `Story.mentions` are companies the story is *about*. `SourceRef.publisher` / `publisherSlug` is who *wrote* it. An interested publisher (e.g., a16z writing about its portfolio) is flagged in its registry mission line, and the story must say so on a slide.

### 3.8 Memory and sync

**M1.** I want seen stories, completed slides, bookmarks, call-it answers, stances and position to follow me across phone and laptop.
- AC1: Every interaction is an event (`seen`, `slide_done`, `bookmark` add/remove, `call`, `path_pick`, `stance`, `selfcheck`, `dwell`, `opened_external`; `stop_cue` dropped, owner, 2026-12-07). Each has a client-generated id, so sending it twice is harmless.
- AC2: Events queue on the device and flush when the connection returns. (No offline feed: no PWA, owner, 2026-12-07.)
- AC3: Server state (`user_state`) is materialised from events. Sets (seen, done slides, finished) merge by union. Bookmarks, stances and position use last-writer-wins by event time.
- AC4: A second device picks up the latest state on open and when the app regains focus.
- AC5: Settings → "Export my data" downloads all events as JSON.
- Prototype: `localStorage` (`pmds:v1`) on one device. The event shape matches the store actions. **v1: done.**

### 3.9 Personalization

**P1.** I want the feed to learn what holds my attention and push my weak spots, without trapping me in one topic.
- AC1: Ranking order: unfinished stories I started > unseen > seen-but-unfinished > finished. Finished stories don't come back except as Callbacks (wow-features).
- AC2: Company and competency affinity grow from events: slide read +0.2, case finished +2, bookmark +1, `call` answered +0.5. Affinity decays with a 30-day half-life.
- AC3: **Thin-skill boost**: the competency with the lowest affinity (or the lowest call-it accuracy) gets a ranking bonus, so at least one story in every 5 trains it.
- AC4: **Recency**: newer source dates rank higher, with a gentle decay over 14 days, so the backfill doesn't drown today's news.
- AC5: **Diversity**: no more than 2 consecutive stories with the same subject company.
- AC6: The Progress sheet explains in one line why the feed leans the way it does ("You've done little pricing lately, so expect more of it").
- AC7: Later (not v1): embedding similarity with pgvector ("more like what you finished").
- Prototype: AC1–AC3 in simple form (`rank()` in `App.tsx`). AC4–AC6 not yet. **v1: done.**

### 3.10 Gamification

**G1. XP and levels.**
- AC1: XP: slide read +2, case finished +40, correct call +15, committed call (wrong) +5, stance taken +10. Prototype values; tune later.
- AC2: Levels: Lurker 0, Note-taker 120, Analyst 350, Debater 700, Strategist 1200, Decision-maker 2000 (from `store.tsx`).
- AC3: A ring around the streak flame in the top bar shows progress to the next level.
- AC4: ~~No XP after the stop cue's "one more" story, and no XP between 23:00 and 05:00~~ Dropped (owner, 2026-12-07); see §2.2.

**G2. Streaks.**
- AC1: A day counts when I finish one case (v1 prototype counts any XP; change to one finished case).
- AC2: A streak survives until the end of the next day (today isn't broken until it's over).
- AC3: One free "rest day" per 7 days keeps the streak, so a missed day doesn't push me into compulsive use.
- AC4: Confetti for streak milestones (7, 30, 100) respects reduced motion.

**G3. Call-it predictions.** Answer before the reveal; one try, locked after; XP as above; per-competency accuracy feeds personalization. Prototype: done.

**G4. Pick-a-path.** On a `paths` slide I vote A or B before seeing which the company chose. If the company hasn't chosen, every vote is "correct" and earns commit XP. Prototype: done via `call()`.

**G5. Badges.** Prototype badges: First full case, Three deep dives, Went the distance (30+ slides), Five saves, Three correct calls, Argued the other side. v1 adds: one per competency at 5 finished cases, "Week-later recall" (manual). No badges for time spent.

**G6. Skill map.** Bars per competency, growing with finished stories. Prototype: done (from affinity). v1: show finished-case counts and call-it accuracy per competency, not raw affinity.

**G7. Knowledge loops via `related`.**
- AC1: `Story.related` lists other story ids that share a mechanism, company or decision.
- AC2: The opinion slide shows up to 2 "Keep pulling the thread" cards for related stories (logo + heading). Tapping opens that story at slide 1.
- AC3: The generator fills `related` from stories already published (same subject, shared competency, or shared mechanism words in the mind map). It never links to ids that don't exist.
- Prototype: the field exists (one story uses it). Not rendered yet. **v1: done.**

### 3.11 Link submission

**U1.** I want to paste any article or publication URL and have it picked up, kept, deduped, logged and written back into the library.
- AC1: **Normalise**: https only; lowercase host; strip `www.`, the fragment, `utm_*`, `ref`, `ref_*`, `fbclid`, `gclid`, `mc_*`, and single-letter `s`/`r` params; drop the trailing slash (prototype `normalizeUrl`).
- AC2: **Classify**: a URL that is a site root with a discoverable RSS/Atom feed link, or is the feed URL itself, is a *publication* (goes into `sources`; as built, deviation accepted 2026-12-08, because the literal "has a feed" reading would turn every article into a publication); anything else is an *article* (goes into `items` and, if its domain is new, adds its publisher to `sources`).
- AC3: **Dedupe**: reject as duplicate if the normalised URL already exists in `items` or `sources`, or if it's already queued. The response says which ("Already in your registry").
- AC4: **Registry**: queued URLs are kept permanently. A publication is polled on every future run.
- AC5: **Log**: the Add-a-source sheet shows every submission with status `queued | duplicate | invalid | ingested | rejected` and a reason. Rejected includes "paywalled, link only" or "robots.txt disallows".
- AC6: **Pick-up**: the next 08:00 or 18:00 run ingests queued items first, ahead of the triage cutoff (a submitted article is always triaged, and becomes a story if it scores ≥ 10).
- AC7: **Durable write-back**: each accepted submission is appended to the right Markdown file (`library/publications/<category>.md` under a "User submissions" heading, or `library/companies/<slug>.md` under "Independent coverage to watch") through a commit to the repo via the GitHub contents API. The commit message names the URL and the run key. The Markdown stays the source of truth, so the app can be rebuilt from the repo.
- AC8: A submission made without a connection is queued on the device and sent when online.
- Prototype: AC1, AC3, AC5 (queued/duplicate/invalid) on this device. No server pick-up or write-back. **v1: done.**

**U2. Private PDF upload.** From the "+" tab I want to upload a PDF of private or proprietary research (a paid report, an internal deck exported to PDF) so it feeds my stories without ever leaving my account.
- AC1: The "+" tab has an **Upload PDF** control next to paste-a-URL (file picker, `accept="application/pdf"`, max 25 MB). Multiple files allowed.
- AC2: On upload the app shows title (PDF metadata or filename), page count, size and a text preview (first ~600 characters), and the item enters the log as `queued`. A PDF with no extractable text (scanned image) is logged `rejected: no text layer` (OCR is out of scope for v1).
- AC3: **Dedupe by file hash**: SHA-256 of the bytes. A second upload of the same file is logged `duplicate` and not stored again.
- AC4: **Private storage**: the file is stored only in private storage (Vercel Blob with private access, or a `bytea` column in the database), readable only by the owner (valid owner-key cookie) via an authenticated route. No public URL is ever created.
- AC5: **Never redistributed**: PDF text is never shown to anyone else, never served to an embedding iframe, never committed to the repo or written into `library/*.md` as content, and never included in a story beyond short attributed quotes (≤ 25 words). Stories built from it show the source as "Your PDF: {title}" and open the private file.
- AC6: **Registry**: the PDF is added to the registry as a private source (`sources.kind = private_pdf`, `visibility = private`) with an `items` row holding the extracted text. Its text is kept until I delete it (no 30-day TTL, since it's mine). The library Markdown gets at most a one-line, title-only entry under "Private sources" if I opt in.
- AC7: **Send, then a story (immediate)**: after choosing a file I see a preview card (title, pages, words, date, text preview) with **Remove** and **Send**. Nothing is uploaded until I tap **Send**. Send starts generation right away (not at the next 08:00/18:00 run): a progress tracker shows *Sent → Reading → Writing → Checking → Ready* with a plain-language note at each step, and survives closing the sheet. On Ready, **Open the story** jumps to it; the story also appears at the top of the feed with a toast. If checks fail after one automatic fix attempt, the job shows *failed* with the reason and **Try again**.
- AC7b: The story follows the same writing brief, guide and lint as every other story (core-idea mind map, memory cues, attribution in the wording, no course names), cites only the PDF for facts about its subject, and its full-source control opens the private PDF in the in-app reader. Its generation cost is written to the cost ledger as a real row.
- AC7c (prototype status): built. The dev server on the Mac stores the PDF in `prototype/.private/`, runs Claude Code headless (`claude -p`, Sonnet) with the brief, validates, retries once, and serves the story to the app. The full build runs the same steps in the cloud (§4.11 of tech-design).
- AC8: **Log**: every upload has a status (`queued | duplicate | rejected | ingested`), a reason, the hash and the time. Deleting a PDF removes the file, its text and its item; stories built from it keep only their quotes and show "source deleted".
- Prototype: done on-device (pdf.js parses title, pages and preview; SHA-256 dedupe; stored in IndexedDB and queued). Simulated: no upload or ingestion. **v1: done.**

### 3.12 Cost tracker

**K1.** I want to see spend against $100/month in the menu bar.
- AC1: The top bar shows month-to-date spend, e.g. "$12 /100", as a button. Its accessible name is "Spend this month: $12.40 of $100".
- AC2: The cost sheet shows the total, a meter with a forecast marker, the forecast for the month, spend by line (story writing, triage, hosting, database), and the last 6 runs with their cost.
- AC3: Every number comes from the `cost_ledger` table: one row per API call (tokens × the published price, batch discount and cache tokens included) and one per hosting invoice line.
- AC4: When the forecast exceeds $100, the sheet says what the next run will do differently (fewer stories, cheaper model, or ingestion only) (tech-design §9).
- AC5: At 80% of budget the icon switches to its duotone weight. No alarms.
- Prototype: done with simulated numbers sized from `specs/provider-research.md`. **v1: done.**

### 3.13 Ingestion cadence

**I1.** I want new material ingested and new stories generated every day at **08:00 and 18:00 America/Los_Angeles**, all year, across DST changes.
- AC1: Each slot runs at most once per day, keyed `YYYY-MM-DD-08` or `YYYY-MM-DD-18` (LA date).
- AC2: A slot starts within the hour (Vercel Hobby cron precision is per-hour; `specs/provider-research.md` §3a).
- AC3: A missed slot is caught up by the next one: each run fetches everything since the last *successful* run, not just since the last slot.
- AC4: Each run targets about 5 new stories (the 10/day assumption in provider-research §2b).
- AC5: The Add-a-source sheet and caught-up card show the next run time ("today 6 p.m. Pacific").
- Prototype: `nextRun()` displays it; no runs. **v1: done.**

### 3.14 12-month backfill

**B1.** On first deploy I want the last 12 months of material (2025-12-06 to 2026-12-06), so the feed isn't empty and the timelines have context.
- AC1: A one-off backfill job ingests from: registry feeds (as deep as each feed goes), the dated post links already curated in `library/publications/*.md` (290 post links) and the decision timelines in `library/companies/*.md`.
- AC2: Backfill items go through the same dedupe, triage and lint as daily items.
- AC3: Backfill story generation is capped (default 300 stories, about one month at the daily rate) and uses the Batch API. Expected cost is in tech-design §10.
- AC4: Backfilled stories are spread through the feed by recency, so they don't bury the daily batch.
- AC5: The backfill obeys the same terms rules as daily runs. Sources with shallow feeds (e.g., Stratechery's public feed had 10 items on 2026-12-06) are not crawled to go deeper.

### 3.15 Mobile, PWA and accessibility

**A1. PWA. VOID (owner, 2026-12-07).** No installable/offline PWA: it is a plain web app opened in the phone browser. The existing manifest (`prototype/public/manifest.webmanifest`) stays so it looks right if bookmarked, but no service worker and no offline cache are built. Safe-area insets are still respected.
- ~~AC1–AC3 (installable, service-worker cache, updates on next open)~~ Void.

**A2. Accessibility: WCAG 2.2 AA.**
- AC1: Contrast ≥ 4.5:1 for text and ≥ 3:1 for icons and focus rings, in every story theme. Checked automatically per theme in CI.
- AC2: **Targets ≥ 44×44 CSS px** for all controls (beyond the 24 px AA minimum in SC 2.5.8).
- AC3: Full keyboard operation (F3), visible focus that is never hidden behind the bar or footer (SC 2.4.11), and a skip link to the feed.
- AC4: **Reduced motion**: with `prefers-reduced-motion: reduce`, smooth scroll becomes instant, confetti is off, and diagram animations are off.
- AC5: Screen readers: each story is a region labelled with its first heading; each slide is labelled "n of N: heading"; off-screen slides are `aria-hidden`; the slide counter is a polite live region.
- AC6: Text resizes to 200% without loss of content (slides scroll vertically inside if needed).
- AC7: Diagrams have a text equivalent: the mind map lists branches as buttons; the flow has a caption that states the causal chain; screenshots have `alt` plus annotations as a list.
- AC8: ~~Sign-in cognitive test~~ Void: there is no sign-in flow (owner, 2026-12-07).
- Prototype: skip link, labelled regions, reduced-motion CSS, accessible names on icon buttons. 44 px targets and theme contrast need an audit. **v1: done.**

### 3.16 Aced-course coverage loop

**AC-1.** I want the cards to teach what the Aced PM course teaches, and keep up as more of the course is reviewed.
- AC1: `guide/aced-coverage.json` lists every lesson with access and review status (381 rows; 342 unique lessons). The full review is complete as of 2026-12-06: 177 reviewed-public, 22 reviewed-signed-in, 138 skipped-no-transcript (video-only, no transcript), 5 needs-signin.
- AC2: The signed-in review (`node tools/aced-review.mjs crawl`) is resumable. Each reviewed lesson updates its row and adds an "Aced review adds" note to the matching competency in `guide/pm-case-study-guide.md` §3 and a row in §8. It's written in our own words, never copied.
- AC3: The guide carries a version line. The story generator reads guide §§3, 4, 6, 7 and the §8 rows for the story's competencies as part of its system prompt, and records `guide_version` in `stories.generator_version`.
- AC4: Coverage check: monthly, the run log reports finished stories per competency. Any competency with zero stories in 30 days gets the thin-skill boost in triage, not only in ranking.
- AC4b: The completed review drives the frame guidelines: guide §4 slide frames and the story-writing brief's "Train the Aced moves" list are the required moves per competency.
- AC5: If the course expects a PM to answer a type of question (e.g., pricing: value metric, willingness to pay, tier fences, cannibalisation), at least one slide type trains it (guide §3 "Card training").
- **Gap to decide:** `types.ts` `Competency` lacks `leadership` and `critique`, which the guide covers (§3.9, §3.10). Add them, or keep them as slide-level moves only.

---

## 4. Release slices

| Slice | Contents | Done when |
|---|---|---|
| **v1.0** | F1–F6 (incl. swipe regression F2 AC5–7), S1–S5, E1–E2, L1 (attribution in wording), FT1, R1 (A + C; B for company blogs), C1–C4 (incl. full company page), M1, P1 (AC1–AC6), G1–G7, U1–U2 (URL + private PDF), K1, I1, B1, A1 (void, owner, 2026-12-07), A2, AC-1 | 2 weeks of runs with no lint-rejected story reaching me, spend under $25/month, and I've used it on ≥ 10 of 14 days |
| v1.1 | Approved wow features (see `specs/wow-features.md`), pgvector personalization | — |
| v2 | Knowledge graph with Graphiti (§7), then the other deferred items (§5) | Graphiti measured on 20 articles and within the cost estimate |

---

## 5. Deferred

Researched in `specs/provider-research.md`; not in v1.

| Feature | Recommended provider when it comes back | Expected cost (from provider-research.md) | Notes |
|---|---|---|---|
| **Narration** (read a story aloud) | Google Cloud TTS **Chirp 3: HD** ($30 / 1M chars, 1M chars/month free); upgrade path ElevenLabs Flash ($0.04 / 1K chars) | $0 on demand (about 450K chars/month inside the free tier); about $15/month to pre-narrate every story | Narrate on demand, not up front (§4 cost-control notes) |
| **Voice questions** (hold to ask) | **Deepgram Nova-3** streaming ($0.0048/min promo, normally $0.0077; $200 free credit) | About $1/month at ~200 min/month, covered by the credit | Alternative: OpenAI `gpt-4o-mini-transcribe` $0.003/min |
| **Reels** (stories as short videos) | **Remotion** (free licence for an individual) | $0 licence; render compute (unverified) | Reuses the React slide components |
| **Knowledge graph** (Graphiti) | Graphiti + Neo4j AuraDB Free (or FalkorDB) + Haiku 5.5 extraction + OpenAI `text-embedding-3-small` | ≈ $5–11/month; one-time 12-month backfill ≈ $10–35 | See §7 and tech-design §15. Moved to v2 on 2026-12-06 |
| **PM sparring** (argue a case out loud with an AI) | OpenAI Realtime `gpt-realtime-2.1-mini` ($10 / $20 per 1M audio tokens) or STT + Claude + TTS pipeline | Per-minute cost unverified | **Do not build on Hume (EVI/TTS appear shut down, 2026-11-13) or PlayHT (shut down)** |

The full-future budget (narration + STT on Pro hosting) is about $47/month; premium narration on ElevenLabs is about $92/month, too close to $100 (provider-research §4).

---

## 6. Open decisions

1. ~~Daily cap default: 30 minutes and 3 cases.~~ Decided: no cap or stop cue; time in app is measured and shown in statistics (owner, 2026-12-07).
2. Bookmark granularity: story only, or add slide-level (long-press)?
3. Add `leadership` and `critique` to the `Competency` type? Decided: yes (plan, 2026-12-07).
4. Lint strictness on "landscape" and "the post": these also catch innocent uses ("the post-launch period" won't match on word boundary, but "the post office" would). Keep them as hard rejects, or downgrade to warnings?
5. ~~Length bands: 10 / 20–30 / 40–60.~~ Decided: flexible 8–60 slides, chosen by the material, no gaps between bands (owner, 2026-12-06 and 2026-12-07).
6. Backfill cap: 300 stories, or fewer?
7. PDF storage: Vercel Blob (private) or a `bytea` column in Postgres? (Neon Free's 1 GB limits the second to roughly 100 reports.)
8. Graphiti graph DB for v2: Neo4j AuraDB Free (pauses after 3 days idle) or self-hosted FalkorDB?

---

## 7. V2: Knowledge graph (Graphiti)

Moved out of v1 on 2026-12-06. Architecture and costs: `specs/tech-design.md` §15.

**What it is.** A temporal knowledge graph built with Graphiti (getzep/graphiti) that connects **companies, sources (articles, posts, filings, my PDFs), stories, people and concepts** (e.g. "price fence", "counter-positioning", "cost per successful session"). Each story, ingested article and private PDF is added as an episode; Graphiti extracts entities and facts with their dates.

**KG1. Connect ideas across companies.** I want to see that the same idea shows up at different companies so that I learn the pattern, not just the case.
- AC1: Each story's opinion slide (or a "Connections" pill) shows up to 3 other stories or sources that share a Concept node with it, across different subject companies, each with the shared concept named ("Both are price fences: ChatGPT ads, Exa's two prices").
- AC2: Connections come only from graph edges grounded in a source; no edge is shown without the episode(s) it came from.

**KG2. "What else connects to this concept?"** I want to tap a concept and see everything linked to it.
- AC1: Concepts named in a story's mind map gist or hook are tappable. Tapping opens a concept page: a one-line definition, then the stories, sources and companies linked to it, newest first, with the date each fact became true.
- AC2: Answers in under 2 s (p95) from cached query results; the graph is queried server-side, never from the browser.

**KG3. Concept nodes link stories.** I want concepts to be first-class so the feed can build loops through them.
- AC1: Concept nodes are deduplicated (one "price fence", not five spellings); merges are logged and reversible.
- AC2: `Story.related` (G7) and Knowledge Loop Trails (wow-features §3) can be filled from shared Concept nodes as well as shared companies.
- AC3: The company page (C2) can show a "Concepts" strip of the company's top 5 concepts.

**KG4. Private stays private.** Facts extracted from my PDFs are tagged private (separate Graphiti `group_id`) and never surface in anything that leaves my account.

**Gate before building.** Run Graphiti on 20 real articles first; measure LLM calls per episode, tokens, cost, extraction quality (spot-check 50 facts) and duplicate-concept rate. Proceed only if cost per item is within the tech-design §15 estimate and ≥ 80% of spot-checked facts are correct.

