# PM Doomscroller — project brief (source of truth for all agents)

A personal, mobile-first web app that replaces doomscrolling with a feed that teaches product management.
Owner: one PM learner (visually driven, ADHD brain, loves knowledge loops). Wants reel-like immediacy with the substance of a good post.

**Learning outcome per case:** after reading, the reader can (1) explain the company's decision, (2) defend a credible alternative, (3) discuss the evidence, (4) say what would change their mind.

## Folder layout
- `library/companies/` — one Markdown file per company + `README.md` index (>= 30 companies)
- `library/publications/` — PM publications directory, one file per category + `README.md` index
- `guide/` — PM principles & case-study guide, Aced course coverage record
- `specs/` — PRD, PRD v2, technical design, wow features, provider research, GitHub libraries
- `research/` — raw research notes (article fact sheets, logo corpus, permissions)
- `prototype/` — working React feed for review on phone

## Source library rules
- Companies: mission, why it matters to a PM, and DIRECT links to engineering blog, product announcements/newsroom, investor relations, earnings / financial statements (10-K, shareholder letters) where public. Private companies: official material available (blog, research, docs, funding announcements, policies). Must include Uber, Netflix, major AI labs, AI frontrunners such as Exa, Anthropic, OpenAI.
- Publications: comprehensive linked directory of public PM writing (Lenny's Newsletter, a16z, Stratechery and other strong sources). Link the homepage AND representative specific posts so the reader has a concrete place to start.
- Every link must be real and checked where possible. Never invent URLs. Mark unverified links `(unverified)`.
- Each source should carry metadata useful for ingestion: RSS/Atom feed URL if found, paywall status, likely embedding policy (iframe allowed or blocked), image reuse notes.

## Card/editorial rules (apply to every explainer)
- Slide 1: one clear heading + one short paragraph with the central idea. Each later slide: one sub-idea, one heading, one paragraph. Bottom of each story: a concrete PM opinion (a tradeoff to investigate, a metric to challenge, a reason to stop a rollout).
- Slide 2: a mind map that **explains the article's core idea**: the center is the core claim (≤ 10 words, not a topic word), each of 5–7 branches carries a one-line gist (problem, mechanism, evidence, counter-argument, decision, implication). Reading only the map should give the argument. Full spec: `specs/story-writing-brief.md` (v2).
- Memory cues fill free space so the idea sticks: every text slide after the first gets a concept icon and a one-line hook (≤ 9 words); where the material supports it, one of a pull quote, two numbers side by side, or one big number; text slides show a faint echo of the story's mind map behind them.
- Length follows the material, flexible 8–60 slides (owner, 2026-12-07): about 10, 20–30, 40–50 for long articles, up to 60 for dense arcs. Slides succinct; whole story roomy enough for mechanism, alternatives, evidence, consequences. Never pad.
- Outside examples are welcome when they make the idea click (another company, a classic case, a book's framework): named and linked in the sentence, never confused with facts about the subject.
- Voice: talk directly to "you", conversational. BANNED: "the article describes", "the author explores", "PM tension", "AI-assisted concept", "a question for product strategy", stacked mini-heading/heading/subheading.
- Connect a feature -> customer problem -> company mission -> broader strategy -> operating choices. Cover reasoning, pros/cons, how the decision evolved, implications, evidence. ALWAYS distinguish what the source reports, our interpretation and a proposed test, **in the wording itself** ("Netflix says…", "My read:", "Try this:"). No Reported / Our read / Test it badges are shown; `basis` stays as hidden metadata the pipeline lints.
- Footer on every slide: original publication date in small type. Quiet controls: bookmark icon, small full-source control, one compact publisher attribution. Subject company and publisher are visually distinct.
- Visuals that teach: free-flow mind map near the start (tap branch -> jump to slide -> return), strategy timeline (tap milestone), side-by-side decision paths (who benefits, cost, conditions favoring each), annotated product screenshot (real, credited, only when reuse is permitted; label reconstructions), line/flow diagrams for causality (e.g., taste -> recommendation & watching -> attribution problem).
- Gamification so the reader keeps coming back.
- Incorporate what the Aced PM course teaches (strategy, product sense, pricing, GTM, metrics/execution, etc.) into the cards: if the course expects a PM to answer pricing questions, cards must train that. The full course review is complete (`guide/aced-coverage.md`) and drives the frame guidelines in `guide/pm-case-study-guide.md`.

## Feed/app requirements (for specs)
Vertical scroll between stories, horizontal swipe within a story, keyboard + tap accessible, resume position. Company logos everywhere (menu, filters, headings, cards) with accessible names; tapping a company opens a full company page: a mind-map-like diagram of every article on that company in the library (stories, the library's dated decisions, independent coverage) ordered along a chronological timeline spine; an article with slides opens its slides, others open the source. In-app reader when embedding is permitted, else external link. Cross-device memory (seen posts, completed slides, bookmarks, position), learning personalization. Last 12 months of material; ingestion + new stories daily at 08:00 and 18:00 America/Los_Angeles (DST-aware), running in the cloud (Vercel acceptable). Budget target $100/month, cost tracker in the menu bar. Paste-a-URL submission: picked up next run, retained in registry, deduped, logged, and written durably back into the Markdown directories. PDF upload ("+" tab) for private/proprietary research: stored privately, text extracted, deduped by file hash, logged, added to the registry as a private source, never redistributed, shown to anyone else or sent to embedding iframes. Swipe must never be captured by a slide's own sideways overflow (regression-checked by `tools/audit.mjs`). Voice/video/narration researched but deferred for v1; PM sparring deferred. Knowledge graph (Graphiti) connecting companies, sources, stories and concepts: V2 (`specs/tech-design.md` §15).
