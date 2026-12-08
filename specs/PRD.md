# PM Doomscroller — PRD (v1, simple)

**Owner:** Triyansha · **Status:** Draft for review · **Date:** 2026-12-06

## Problem
I reach for my phone and scroll feeds that leave me with nothing. I want the same pull — fast, visual, endless — but every swipe should make me a sharper product manager.

## Who it's for
One reader: me. A PM who learns visually, has an ADHD brain, and loves following a thread from one idea to the next. Personal app, not a multi-tenant product.

## Outcome
After a case I can:
1. **Explain** the company's decision.
2. **Defend** a credible alternative.
3. **Discuss** the evidence: what the source says, what's my read, what's untested.
4. **Say what would change my mind.**

Success signal (personal): I open this instead of social feeds on most days, finish at least one full case per day, and can hold a 10-minute conversation about a case I read last week.

## What it is
A mobile-first web app with a feed of PM case stories built from real company publications and strong independent PM writing.

- **Vertical swipe** between stories, **horizontal swipe** within a story. Keyboard and tap controls too.
- **Each story** opens with one heading and one short paragraph that states the central idea. Every following slide has one sub-idea: one heading, one paragraph. The last slide gives me a concrete PM opinion to take away.
- **Length follows the material:** 10, 20–30 or 40–60 slides. Outside examples (another company, a classic case) are welcome when named and linked.
- **Visuals that teach:** a tappable mind map at slide 2 that explains the core idea (center = the core claim, each branch a one-line gist), strategy timelines, side-by-side decision paths, annotated real screenshots, line and flow diagrams.
- **Memory cues:** free space is filled so the idea sticks: a concept icon and a one-line hook on every text slide, plus a pull quote, two numbers side by side or one big number where the material supports it, and a faint echo of the story's mind map behind text slides.
- **Quiet controls:** bookmark, full-source reader, one compact publisher credit, the original publication date on every slide.
- **Company navigation:** recognizable logos in the menu, filters, headings and cards. Tapping a company opens a full page: a mind-map-like diagram of every article on that company in the library (stories, dated decisions, independent coverage) along a chronological timeline spine. An article with slides opens its slides; others open the source.
- **Memory:** seen posts, completed slides, bookmarks and reading position sync across devices. The feed learns what holds my attention.
- **Fresh twice a day:** new material is ingested and new stories are generated at 8 a.m. and 6 p.m. Pacific, in the cloud.
- **Grow the library:** paste any article or publication URL; it's picked up next run, deduped, logged and written back into the Markdown directories. Or upload a private research PDF from the "+" tab: stored privately, text extracted, deduped by file hash, logged, added to the registry as a private source, and never shown to anyone else or redistributed.
- **Swipe always works:** no slide content can capture the sideways swipe (a bug in the prototype review; now an automated audit check).
- **Cost tracker** in the menu bar against a $100/month target.
- **Gamification:** streaks, XP and levels, "call it" predictions, pick-a-path votes, badges, a skill map.

## Editorial guardrail (non-negotiable)
Write to me, conversationally. Never: "the article describes", "the author explores", "PM tension", "AI-assisted concept", "a question for product strategy", or stacked eyebrow/heading/subheading. One good heading per slide. No Reported / Our read / Test it badges: the wording itself says whose claim it is ("Netflix says…", "My read:", "Try this:"). The pipeline still tags and lints each claim's basis behind the scenes.

## Sources
- `library/companies/` — 30+ companies (incl. Uber, Netflix, Anthropic, OpenAI, Exa and the major AI labs) with mission, why it matters and direct links to engineering, product, IR and financial filings.
- `library/publications/` — PM writing: Lenny's, a16z, Stratechery and more, with specific starting posts.
- Scope: the last 12 months of material, then daily additions.

## Teaching spine
`guide/pm-case-study-guide.md`, built from the full Aced PM course review (complete; `guide/aced-coverage.md`) plus classic PM books. If the course expects a PM to answer a pricing question, the cards train pricing answers.

## Out of scope for v1
Voice interaction, narration, reels and AI sparring partner (researched in `specs/provider-research.md`, deferred). **Knowledge graph** (Graphiti) linking companies, sources, stories and concepts: moved to v2, est. ≈ $5–11/month (`specs/tech-design.md` §15). Multi-user accounts. Native apps.

## Milestones
1. Research and specs (this folder) — done for review.
2. Prototype on my phone: 4–5 companies, 5–10 real articles.
3. My approval, judged on whether it holds attention and teaches enough to discuss a real decision in depth.
4. Full build and deploy.
