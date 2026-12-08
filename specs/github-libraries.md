# GitHub libraries for the PM Doomscroller feed

Checked 2026-12-06.
- **Stars, licence and last push** come from `api.github.com/repos/<repo>` on that date. Stars are rounded.
- **npm versions** come from `registry.npmjs.org/<pkg>/latest`.
- **Links:** every GitHub link returned HTTP 200, or 301 to the canonical repo shown.
- **"n/a"** means the GitHub API rate-limited us before we could read the stats. The link itself was still verified.

Legend for the Maintenance column:
- 🟢 pushed within 3 months
- 🟡 3 to 18 months
- 🔴 more than 18 months, or effectively frozen

---

## ⭐ Top 10 picks for v1

| # | Library | Why it's in v1 |
|---|---|---|
| 1 | **Embla Carousel** | Horizontal slide swipe inside a story: snap, momentum, tiny bundle |
| 2 | **Motion** (ex-Framer Motion) | Vertical story transitions, the mind-map "jump to slide → return" animation, the bookmark pop |
| 3 | **React Flow (xyflow)** | Free-flow mind map and decision-path diagrams that you can tap |
| 4 | **visx** | Strategy timeline and small, custom-looking charts |
| 5 | **Rough.js** | Hand-drawn line/flow arrows that make causality diagrams feel human |
| 6 | **Defuddle** (with **Readability** as fallback) | Reader-mode extraction for embed mode B |
| 7 | **rss-parser** | Twice-daily ingestion of more than 30 company and publication feeds |
| 8 | **Drizzle ORM + Neon/Supabase Postgres + pgvector** | Registry, progress sync and embedding-based personalisation in one database |
| 9 | **Anthropic SDK + Zod** | Story generation as typed JSON (slides, mind map, timeline) that's validated before publish |
| 10 | **vite-plugin-pwa** | Install to the phone's home screen, offline story cache, resume position |

Also strongly recommended: **canvas-confetti** for streaks, and **Upstash QStash** or Vercel Cron for timezone-aware scheduling.

---

## 1. Swipe and gesture

| Library | Link | Stars / maintenance | Licence | npm | What it enables in this feed |
|---|---|---|---|---|---|
| **Embla Carousel** | https://github.com/davidjerleke/embla-carousel | ~8.5k · 🟢 2026-11 | MIT | `embla-carousel-react@8.6.0` | **The horizontal swipe inside a Netflix story**, with snap-to-slide, momentum, `loop:false` at the last slide and the `select` event to save "completed slide 7/20". It's headless, so the slide-footer date and quiet controls stay ours. |
| Swiper | https://github.com/nolimits4web/swiper | ~41.9k · 🟢 2026-12 | MIT | `swiper@14.5.0` | One library for **both axes**: an outer vertical `direction:'vertical'` Swiper of stories, with a nested horizontal Swiper of slides (TikTok/Reels pattern), plus built-in keyboard and a11y modules. Heavier and more opinionated than Embla. |
| @use-gesture | https://github.com/pmndrs/use-gesture | ~9.6k · 🟡 last push 2024-07 | MIT | `@use-gesture/react@10.3.1` | **Pinch-zoom and pan on an annotated screenshot**, and a long-press on a mind-map node to "pin for later". Stable but not actively developed. |
| **Motion** (Framer Motion) | https://github.com/motiondivision/motion | ~36.1k · 🟢 2026-12 | MIT | `motion@15.0.1` | `layoutId` shared-element transition: **tap a mind-map branch and it morphs into the slide heading**, then animates back on return. Also drag-to-dismiss for the reader sheet and the bookmark "pop". |
| react-spring | https://github.com/pmndrs/react-spring | ~29.4k · 🟢 2026-12 | MIT | `@react-spring/web@10.1.2` | Physics springs paired with use-gesture: a **rubber-band overscroll at the end of a story** that reveals "Next: Uber's surge pricing". Pick Motion *or* react-spring, not both. |

## 2. Mind maps and graphs

| Library | Link | Stars / maintenance | Licence | npm | What it enables |
|---|---|---|---|---|---|
| **React Flow / xyflow** | https://github.com/xyflow/xyflow | ~39.3k · 🟢 2026-12 | MIT | `@xyflow/react@13.0.3` | **The free-flow mind map on slide 2.** Nodes are custom React components (company logo, sub-idea title). `onNodeClick` jumps to slide *n* and a breadcrumb returns. Also renders **side-by-side decision paths** ("Netflix: ad tier vs password-sharing crackdown") as two branches with benefit/cost edges. |
| markmap | https://github.com/markmap/markmap | ~13.3k · 🟢 2026-12 | MIT | `markmap-lib`, `markmap-view@0.18.13` | **Turn the LLM's Markdown outline straight into a collapsible mind map** with no layout code. It's the fastest path for a prototype, but less control over tap-to-jump than React Flow. |
| Cytoscape.js | https://github.com/cytoscape/cytoscape.js | ~11.3k · 🟢 2026-12 | MIT | `cytoscape@3.35.0` | A **"knowledge graph" view** of every company and concept you've read, e.g. Stripe → "usage-based pricing" ← Snowflake, to power "you've seen this pattern before" loops. |
| d3-force | https://github.com/d3/d3-force | ~2.0k · 🟢 2026-12 | ISC | `d3-force@3.0.1` | **Organic, floaty mind-map layout**: run the force simulation once, then hand the positions to React Flow. Makes maps feel free-form rather than tree-like. |
| elkjs | https://github.com/kieler/elkjs | ~2.9k · 🟢 2026-12 | **EPL-2.0** (GitHub shows NOASSERTION; npm says `EPL-2.0 OR GPL-3.0-or-later`) | `elkjs@0.12.2` | **Clean layered layout for causal flow diagrams** (taste → recommendation → watching → attribution problem) with orthogonal edges. EPL is fine for a personal app; note it if this ever ships commercially. |
| dagre | https://github.com/dagrejs/dagre | ~5.9k · 🟢 2026-11 | MIT | `@dagrejs/dagre@3.1.4` | A lighter, simpler auto-layout for **top-down decision trees** in React Flow ("Launch in EU? → yes/no → …"). |

## 3. Timelines and charts

| Library | Link | Stars / maintenance | Licence | npm | What it enables |
|---|---|---|---|---|---|
| **visx** | https://github.com/airbnb/visx | ~21.1k · 🟡 2026-06 | MIT | `@visx/shape@4.0.0` (+ `@visx/scale`, `@visx/axis`) | **The strategy timeline**: a horizontal scrollable axis of milestones (Netflix DVD 1997 → streaming 2007 → originals 2013 → ads 2022). Each milestone is a tappable `<circle>`. Low-level enough to match the card aesthetic. |
| Recharts | https://github.com/recharts/recharts | ~27.9k · 🟢 2026-12 | MIT | `recharts@3.11.3` | Quick **evidence charts** on a slide, e.g. "Duolingo DAU before/after the streak redesign", using reported numbers. Fastest to build, but looks generic. |
| D3 | https://github.com/d3/d3 | ~114k · 🟢 2026-11 | ISC | `d3@7.9.2` | Scales, time formatting and shapes underneath visx. Also good for one-off **bespoke visuals** like a Sankey of a pricing funnel. |
| Observable Plot | https://github.com/observablehq/plot | ~5.5k · 🟢 2026-12 | ISC | `@observablehq/plot@0.6.19` | **Generated small multiples from the LLM's JSON**: "revenue by segment, 4 years" in a few lines. Great for server-rendered SVG on cards. |

## 4. Line/flow diagrams and hand-drawn style

| Library | Link | Stars / maintenance | Licence | npm | What it enables |
|---|---|---|---|---|---|
| **Rough.js** | https://github.com/rough-stuff/rough | ~21.6k · 🟡 last push 2024-07 (stable) | MIT | `roughjs@4.6.6` | **Sketchy arrows and boxes for causality diagrams**, so the flow "price ↑ → churn ↑ → LTV ↓" looks like a whiteboard, which signals *interpretation, not data*. |
| perfect-freehand | https://github.com/steveruizok/perfect-freehand | ~5.9k · 🟡 2026-04 | MIT | `perfect-freehand@1.2.3` | **Animated "marker" underlines and circles** on annotated screenshots, plus letting the reader scribble their own answer to the bottom-of-story PM opinion. |
| Mermaid | https://github.com/mermaid-js/mermaid | ~91.4k · 🟢 2026-12 | MIT | `mermaid@12.4.1` | **The LLM emits a `flowchart LR` text block and we render it.** A cheap, robust path for sequence and flow diagrams. Good for prototyping, but the styling is less "designed". |
| Excalidraw | https://github.com/excalidraw/excalidraw | ~137k · 🟢 2026-12 | MIT | `@excalidraw/excalidraw@0.18.1` | A **"sketch your own strategy" sandbox** after a story, or hand-authored diagrams exported to SVG for flagship stories. Too heavy (more than 1 MB) to embed per card. |

## 5. Annotated screenshots

| Library | Link | Stars / maintenance | Licence | npm | What it enables |
|---|---|---|---|---|---|
| **Annotorious** | https://github.com/annotorious/annotorious | ~0.9k · 🟢 2026-11 | BSD-3-Clause | `@annotorious/react@3.10.0` | **Numbered hotspots on a real product screenshot** (e.g. Spotify's "AI DJ" entry point). Tap ② to see "Reported: placed above Home shortcuts". Uses the W3C Web Annotation JSON format, so annotations can be stored per story. |
| react-image-annotate | https://github.com/UniversalDataTool/react-image-annotate | ~0.4k · 🔴 2024-05 | MIT (npm licence field empty) | `react-image-annotate@1.8.0` | An **authoring** UI for drawing boxes on a screenshot in an admin view. Unmaintained, so only for internal tooling. |
| Driver.js | https://github.com/nilbuild/driver.js (moved from kamranahmedse/driver.js) | n/a · 🟢 | MIT | `driver.js@1.14.0` | **First-run coach marks** ("swipe → for the next idea", "tap the logo for more Uber") and a **guided "spot the decision" walkthrough** that highlights regions of a screenshot one at a time. |

## 6. Reader mode / extraction

| Library | Link | Stars / maintenance | Licence | npm | What it enables |
|---|---|---|---|---|---|
| **Defuddle** | https://github.com/kepano/defuddle | ~10.3k · 🟢 2026-11 | MIT | `defuddle@0.19.13` | **The in-app reader (embed mode B)**: cleaner output than Readability, and it standardises footnotes, code and math and extracts metadata such as published date and author. That date feeds the slide footer. |
| Mozilla Readability | https://github.com/mozilla/readability | ~11.6k · 🟢 2026-08 | Apache-2.0 | `@mozilla/readability@0.6.0` | The **battle-tested fallback** when Defuddle returns too little. Same algorithm as Firefox Reader View. |
| Postlight Parser | https://github.com/postlight/parser | ~5.8k · 🔴 2024-07 | Apache-2.0 (npm: MIT) | `@postlight/parser@2.2.3` | Site-specific extractors for lead image and date. **Effectively unmaintained; skip.** |
| jsdom | https://github.com/jsdom/jsdom | ~21.8k · 🟢 2026-11 | MIT | `jsdom@31.0.1` | **The DOM that Readability/Defuddle run on** inside a Vercel Node function. (`linkedom` is a lighter alternative if cold starts hurt.) |
| article-extractor | https://github.com/extractus/article-extractor | (stats n/a) | MIT | `@extractus/article-extractor@9.0.1` | A one-call `extract(url)` with OG image and published time. Handy for **paste-a-URL** previews. |

## 7. Ingestion

| Library | Link | Stars / maintenance | Licence | Package | What it enables |
|---|---|---|---|---|---|
| **rss-parser** | https://github.com/rbren/rss-parser | ~1.5k · 🟢 2026-08 | MIT | `rss-parser@3.13.0` | **The 08:00/18:00 run**: pull `stratechery.com/feed/`, `lennysnewsletter.com/feed`, `netflixtechblog.com/feed`, etc., and normalise them into `{title, link, isoDate, content}`. |
| feedsmith | https://github.com/macieklamberski/feedsmith | (stats n/a) | MIT | `feedsmith@3.1.0` | A stricter, typed parser that handles RSS, Atom, JSON Feed and **OPML**. Import the publications directory as one OPML file. |
| feedparser (Python) | https://github.com/kurtmckee/feedparser | ~2.5k · 🟢 2026-11 | BSD-2 (GitHub: NOASSERTION) | `feedparser` (PyPI) | Only if ingestion moves to a Python worker. |
| Firecrawl | https://github.com/firecrawl/firecrawl (moved from mendableai/firecrawl) | n/a · 🟢 | **AGPL-3.0** (server); SDK MIT | `@mendable/firecrawl-js@4.58.0` | **Company newsrooms with no RSS** (e.g. some AI labs): crawl `/news` into clean Markdown through the hosted API. Use the hosted API; the AGPL server is fine to self-host for personal use. |
| Crawlee | https://github.com/apify/crawlee | ~26.7k · 🟢 2026-12 | Apache-2.0 | `crawlee@4.0.0` | A self-run crawler with queues and retries: **discover the last 12 months of a company's engineering blog** in a one-off backfill. Too heavy for a Vercel function, so run it locally or on a worker. |
| Trafilatura (Python) | https://github.com/adbar/trafilatura | ~7.3k · 🟢 2026-12 | Apache-2.0 | `trafilatura` (PyPI) | The best-in-class text and **date** extraction in Python, for a backfill script if JS extractors miss publication dates. |

## 8. Scheduling

| Tool | Link | Stars / maintenance | Licence | Package | What it enables |
|---|---|---|---|---|---|
| **Vercel Cron Jobs** | https://vercel.com/docs/cron-jobs | — | — | `vercel.json` `crons` | **Trigger `/api/ingest` twice a day.** Schedules are in UTC, so register both DST candidates and have the handler no-op unless LA local time is 08 or 18. See `specs/provider-research.md` for plan limits and Vercel's new timezone-aware Schedules. |
| **Upstash QStash** | https://github.com/upstash/qstash-js | ~0.3k · 🟢 2026-11 | MIT | `@upstash/qstash@2.13.0` | **A DST-proof schedule** with a `CRON_TZ=America/Los_Angeles 0 8,18 * * *` prefix, plus retries. It also fans out "generate story *n*" as separate messages, so one slow LLM call can't hit the function timeout. |
| Upstash Workflow | https://github.com/upstash/workflow-js | (stats n/a) | MIT | `@upstash/workflow` | A durable multi-step pipeline on Vercel: ingest → dedupe → summarise → generate → publish, with each step retried independently. |
| Inngest | https://github.com/inngest/inngest | ~6.1k · 🟢 2026-12 | Server: SSPL with delayed Apache-2.0; SDK Apache-2.0 | `inngest@4.27.0` | `cron: "TZ=America/Los_Angeles 0 8,18 * * *"` plus step functions and a run-history UI. Useful when debugging "why did tonight's run skip Netflix?" |
| Trigger.dev | https://github.com/triggerdotdev/trigger.dev | ~16.9k · 🟢 2026-12 | Apache-2.0 | `@trigger.dev/sdk@4.9.3` | **Long-running jobs with no serverless timeout**, e.g. a 40-slide deep-dive generation or a Crawlee backfill, with timezone-aware schedules. |

## 9. Storage and sync

| Library | Link | Stars / maintenance | Licence | npm | What it enables |
|---|---|---|---|---|---|
| **Supabase** | https://github.com/supabase/supabase | ~116k · 🟢 2026-12 | Apache-2.0 | `@supabase/supabase-js@2.120.0` | Postgres + auth + storage + pgvector in one place. **Cross-device memory** (seen, completed slides, bookmarks, position) via row-level security per user. The free tier pauses when idle; see provider-research. |
| **Neon** | https://github.com/neondatabase/neon | ~23.5k · 🟢 2026-08 | Apache-2.0 | `@neondatabase/serverless@1.2.2` | Serverless Postgres over HTTP from Vercel functions. **Branch the database to test a new card schema** without touching the live feed. |
| **Drizzle ORM** | https://github.com/drizzle-team/drizzle-orm | ~36.6k · 🟢 2026-12 | Apache-2.0 | `drizzle-orm@0.45.4` | A typed schema for `sources`, `articles`, `stories`, `slides`, `progress` and `bookmarks`, plus migrations and a `vector` column type for pgvector. |
| Upstash Redis | https://github.com/upstash/redis-js | ~1.0k · 🟢 2026-11 | MIT | `@upstash/redis@1.41.1` | **Ingestion locks and the run log**, so 15:00 and 16:00 UTC can't both run; a seen-URL set for fast dedupe; and **daily-spend counters** for the cost tracker. |
| Turso / libSQL | https://github.com/tursodatabase/libsql | ~17.5k · 🟢 2026-12 | MIT | `@libsql/client@0.18.0` | Embedded SQLite replicas: **an instant offline feed** where the phone reads stories locally and syncs progress later. |
| Replicache / Zero (Rocicorp) | https://github.com/rocicorp/mono · https://zero.rocicorp.dev | ~3.5k · 🟢 2026-12 | Apache-2.0 | `@rocicorp/zero@1.12.0` | **Local-first sync**: bookmark on the phone and it appears on the laptop instantly. Overkill for one user in v1; revisit if sync feels laggy. |

## 10. Auth

| Library | Link | Stars / maintenance | Licence | npm | What it enables |
|---|---|---|---|---|---|
| Auth.js (NextAuth) | https://github.com/nextauthjs/next-auth · https://authjs.dev | ~28.4k · 🟡 2026-07 | ISC | `next-auth@4.24.15` (v5 published as beta) | **A GitHub/Google sign-in for one owner**, so progress follows you across devices. Free and self-hosted. |
| Clerk | https://github.com/clerk/javascript | ~1.8k · 🟢 2026-12 | MIT (SDK; hosted service) | `@clerk/nextjs@7.12.2` | **Passkey or magic-link sign-in with prebuilt UI** in an afternoon. The hosted free tier is more than enough for one user. |
| **Supabase Auth** | https://github.com/supabase/auth | (stats n/a) | MIT | (inside `@supabase/supabase-js`) | **The default if you use Supabase**: a magic link to your email, and RLS policies tie `progress.user_id = auth.uid()`. No extra vendor. |

## 11. Personalisation

| Tool | Link | Stars / maintenance | Licence | What it enables |
|---|---|---|---|---|
| **pgvector** | https://github.com/pgvector/pgvector | ~24.0k · 🟢 2026-12 | PostgreSQL licence (GitHub: NOASSERTION) | **"More like the stories you finished."** Embed each story summary, keep a taste vector per user (a decaying average of completed or bookmarked stories), and rank new stories by `embedding <=> taste`. Also clusters near-duplicate stories. Available on Supabase and Neon. |
| Simple bandit (hand-rolled) | — (≈30 lines of TypeScript; no dependency recommended) | — | — | **Thompson sampling over card formats and topics**: a Beta(α, β) per arm, e.g. {mind-map-first vs timeline-first} or {pricing, GTM, metrics}. Reward = story completed. This learns that *you* finish pricing stories with timelines more often, without needing a library. |

## 12. Gamification

| Library | Link | Stars / maintenance | Licence | npm | What it enables |
|---|---|---|---|---|---|
| **canvas-confetti** | https://github.com/catdad/canvas-confetti | ~12.9k · 🟡 2025-10 (stable) | ISC | `canvas-confetti@1.9.4` | A **confetti burst on finishing a story** or hitting a 7-day streak. Respects `disableForReducedMotion`. |
| lottie-web | https://github.com/airbnb/lottie-web | ~32.8k · 🟡 2025-09 | MIT | `lottie-web` | **Animated badges** ("Pricing Pro", "Strategy Streak 30"). Prefer dotLottie below. |
| dotLottie web | https://github.com/LottieFiles/dotlottie-web | ~1.0k · 🟢 2026-12 | MIT | `@lottiefiles/dotlottie-react@0.22.3` | A smaller, faster runtime for Lottie (`.lottie` files). **A streak flame that grows with your streak** using state machines. |

## 13. PWA

| Library | Link | Stars / maintenance | Licence | npm | What it enables |
|---|---|---|---|---|---|
| **vite-plugin-pwa** | https://github.com/vite-pwa/vite-plugin-pwa | ~4.3k · 🟢 2026-12 | MIT | `vite-plugin-pwa@2.0.0` | **"Add to Home Screen", full-screen, no browser chrome**, with an offline cache of today's 10 stories so the feed works on the subway. Zero-config Workbox. |
| Workbox | https://github.com/GoogleChrome/workbox | ~13.1k · 🟢 2026-12 | MIT | `workbox-window@7.4.1` | Runtime caching rules: **stale-while-revalidate for `/api/feed`, cache-first for `/logos/*.svg`**, and Background Sync to queue offline bookmarks. |

## 14. Deduplication

| Library | Link | Stars / maintenance | Licence | Package | What it enables |
|---|---|---|---|---|---|
| **normalize-url** | https://github.com/sindresorhus/normalize-url | ~0.9k · 🟢 2026-10 | MIT | `normalize-url@10.0.0` | **Paste-a-URL dedupe**: strip `utm_*`, `www.`, trailing slashes and hashes, so `https://www.lennysnewsletter.com/p/x?utm_source=…` matches the RSS item. |
| tldts | https://github.com/remusao/tldts | (stats n/a) | MIT | `tldts@7.6.6` | Registrable-domain parsing (`netflixtechblog.com` → publisher; `blog.google` handled correctly). **Maps a pasted URL to the company registry.** |
| url-normalize (Python) | https://github.com/niksite/url-normalize | (stats n/a) | MIT | `url-normalize` (PyPI; npm also has `url-normalize@2.4.0`) | The same job, for a Python worker. |
| simhash-js | npm `simhash-js@1.0.0` (registry-verified; npmjs.com blocks scripted checks) | old, unmaintained | MIT | `simhash-js` | **Near-duplicate detection**: the same announcement syndicated by three outlets yields one story. Easy to reimplement in about 40 lines if you'd rather not depend on it. |
| datasketch (Python) | https://github.com/ekzhu/datasketch | ~3.0k · 🟢 2026-12 | MIT | `datasketch` (PyPI) | **MinHash LSH** across hundreds of items per run. Alternatively, pgvector cosine > 0.95 on embeddings does the same job in Postgres. |

## 15. Cost tracking

| Tool | Link | Stars / maintenance | Licence | Package | What it enables |
|---|---|---|---|---|---|
| **Langfuse** | https://github.com/langfuse/langfuse | ~38.3k · 🟢 2026-12 | MIT core + `ee/` directories under a separate licence (copyright now ClickHouse, Inc.) | `langfuse@3.39.2` | **Per-run traces with token cost**: "08:00 run: 10 stories, $0.34". Feeds the **cost tracker in the menu bar** from its API. Cloud free tier or self-host. |
| Helicone | https://github.com/Helicone/helicone | ~6.3k · 🟢 2026-11 | Apache-2.0 | proxy base URL | A **zero-code cost log**: point the Anthropic SDK `baseURL` at Helicone and get a daily spend dashboard. |
| OpenMeter | https://github.com/openmeterio/openmeter | ~2.5k · 🟢 2026-12 | Apache-2.0 | `@openmeter/sdk@1.0.0-beta.241` | **Usage metering across vendors** (LLM tokens + TTS characters + Firecrawl pages) against the $100 budget. Overkill for v1; a `costs` table plus Upstash counters is enough. |

## 16. LLM generation

| Library | Link | Stars / maintenance | Licence | npm | What it enables |
|---|---|---|---|---|---|
| **Anthropic TypeScript SDK** | https://github.com/anthropics/anthropic-sdk-typescript | ~2.2k · 🟢 2026-12 | Apache-2.0 | `@anthropic-ai/sdk@1.17.0` | **Generate a 20-slide story** with tool-use / structured output. The **Message Batches API** gives 50% off for the twice-daily runs, and prompt caching covers the long, shared editorial system prompt (banned phrases, Reported / Interpretation / Test rules). |
| Vercel AI SDK | https://github.com/vercel/ai | ~28.4k · 🟢 2026-12 | Apache-2.0 | `ai@7.1.1` + `@ai-sdk/anthropic@4.0.115` | `generateObject({ schema })` returns a typed `Story` and lets you **swap models per task**: Haiku for ingestion triage, Sonnet for stories. `streamObject` could later stream a story slide by slide. |
| **Zod** | https://github.com/colinhacks/zod | ~44.6k · 🟢 2026-12 | MIT | `zod@4.6.7` | **The story contract.** Validated before anything publishes, for example: `Slide{heading, body ≤ 60 words, label: 'Reported'|'Interpretation'|'Test', sourceDate}`, `MindMap{nodes, edges→slideIndex}`, `Timeline{milestones[]}`. It also rejects banned phrases with `.refine()`. |

## 17. Supporting extras

| Library | Link | Stars / maintenance | Licence | What it enables |
|---|---|---|---|---|
| react-simple-icons | https://github.com/icons-pack/react-simple-icons | (stats n/a) | MIT | `<SiNetflix title="Netflix" />` components (see `research/logos-and-icons.md`) |
| Satori | https://github.com/vercel/satori | ~14.3k · 🟢 2026-12 | MPL-2.0 | Renders **share cards / OG images** of a slide (JSX → SVG) for when you share a story |
| sharp | https://github.com/lovell/sharp | ~32.9k · 🟢 2026-12 | Apache-2.0 | Resize and compress **credited screenshots** at ingestion, saving bandwidth on phones |
| Remotion | https://github.com/remotion-dev/remotion | ~78.1k · 🟢 2026-12 | Remotion licence (free for individuals and small teams) | Future v2 **programmatic reels** from the same slide JSON (see provider-research) |

---

### Architecture sketch with these pieces

1. **Scheduling and run log.** Vercel Cron (or QStash, `CRON_TZ`) calls `/api/ingest`. Upstash Redis holds the lock and the run log.
2. **Ingest and dedupe.**
   1. rss-parser / feedsmith pulls the feeds.
   2. normalize-url + tldts dedupes.
   3. Defuddle (with Readability fallback) on jsdom extracts the article.
3. **Triage.** Haiku labels relevance and topic (Batch API).
4. **Generate.** Sonnet produces the Zod-validated `Story` JSON.
5. **Store.** Drizzle → Postgres (Neon or Supabase) + pgvector.
6. **Cost.** Langfuse records cost per run, which the menu-bar cost tracker reads.
7. **Client.**
   1. React + vite-plugin-pwa shell.
   2. Swiper (vertical) or a CSS scroll-snap container for stories, with Embla inside for horizontal slides.
   3. Motion for transitions.
   4. React Flow (mind map) + visx (timeline) + Rough.js (flow arrows) + Annotorious (screenshots).
   5. Phosphor icons, Simple Icons logos, canvas-confetti on completion.
