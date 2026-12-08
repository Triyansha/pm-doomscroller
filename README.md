# PM Doomscroller

A personal, mobile-first feed that replaces doomscrolling with real product decisions you can explain, argue and test.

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

## Stage 2: Prototype

```
cd prototype && npm install && npx vite --host 0.0.0.0 --port 5180
```
Open `http://<your-mac's-LAN-IP>:5180` on your phone (same Wi-Fi). Add to Home Screen for full-screen.

**8 stories, 5 subject companies, 9 real articles** (OpenAI, Anthropic, Netflix, Uber, Exa; publishers incl. Stratechery, a16z and the companies themselves). Each story wears a different Hallmark theme.

| Story | Slides | Trains |
|---|---|---|
| Who gets paid when an AI agent shops? (Stratechery, *Agent Questions*) | 44 | strategy, pricing, AI product, GTM, metrics |
| Netflix AI Discover: seven decisions | 57 | product sense, AI product, metrics, technical |
| ChatGPT ads and the price fence | 49 | pricing, strategy, metrics, AI product |
| Claude stays ad-free | 37 | strategy, pricing, AI product |
| Exa 3.0: one index, two prices | 40 | pricing, AI product, GTM, technical |
| Uber as the robotaxi platform | 44 | strategy, GTM, metrics |
| Netflix, Warner Bros. and walking away | 35 | strategy, execution, metrics |
| Reading a16z's case for Exa | 23 | strategy |

### What's real vs simulated
- **Real:** every article, date, number and quote (from the fact sheets); company logos; the swipe/keyboard/tap feed; core-idea mind maps, memory cues, timelines, decision paths, flow diagrams, the company timeline pages (built from `library/companies`), the licensed Netflix press image; bookmarks, completed slides, reading position, XP/streak/badges, call-it predictions, stances, personalization ordering — all persisted on the device.
- **Simulated (labelled in-app):** cross-device sync (device-only in the prototype); link submission queue (validated, normalized and deduped, but no cloud run picks it up yet); PDF upload (parsed on this device for title, pages and a text preview, deduped by SHA-256 and queued; nothing is uploaded); the cost tracker numbers (sized from real prices, not a real ledger); the OpenAI ad-placement screenshot is an SVG *reconstruction* and says so.
- **Reader:** sources that block framing (most of them) open externally; the Uber remarks PDF opens in-app.

### Gestures
Swipe up/down between stories, left/right within a story. Keyboard: ↑↓ or j/k for stories, ←→ or h/l for slides. Tap a mind-map branch to see its gist, then jump in; the map button in the footer brings you back. Tap any company logo for its timeline page.

## Tools
- `node tools/aced-review.mjs login|crawl` — signed-in Aced review (resumable)
- `npm run build:companies` (`npx tsx tools/build-companies.mjs`) — regenerate the app's company menu from `library/companies`; shares the parser in `server/library/parse.ts`; also runs `npm run build:library-urls`, which regenerates `server/generated/library-urls.json` (every library URL, for grounding; CI fails when it is stale)
- `npm run seed:sources` (`npx tsx tools/seed-sources.ts`) — upsert `sources` and `items` from `library/` (needs `DATABASE_URL`; idempotent)
- `npx tsx tools/lint-stories.ts` — editorial gate (banned phrases, word limits, map targets, hidden basis metadata)
- `node tools/audit.mjs 390 844` — visits every slide at phone size and reports vertical overflow, **sideways overflow (the swipe regression check)** and overlapping diagram nodes

## Stage 4
Waiting for your approval after you've judged it on your phone. Nothing is deployed.
