# PM publications directory

A linked directory of public product-management writing. Each source has its homepage, an RSS/Atom feed for ingestion, its paywall status, an embedding policy (from response headers), notes on image reuse, the PM topics it's strongest on, and **direct links to specific posts** with dates. You always have a concrete place to start.

Built and link-checked on **2026-12-06**. Recent posts cover the last 12 months (Dec 2025 – Dec 2026), and each source also gets an evergreen classic where one exists.

## Category files

| File | What's in it | Sources | Post links |
|---|---|---|---|
| [newsletters-and-essays.md](newsletters-and-essays.md) | Lenny's Newsletter + Podcast, Stratechery, Not Boring, The Generalist, Elena Verna, Growth Unhinged, Andrew Chen, Casey Winters, Brian Balfour, Reforge, Shreyas Doshi, Aakash Gupta, Julie Zhuo, John Cutler, SVPG, Product Talk, Gibson Biddle, Paul Graham, Benedict Evans, Sarah Tavel, Wes Kao, Pragmatic Engineer, Growth Memo, Product Compass, A Smart Bear, Exponential View, Platformer | 28 | 111 |
| [venture-and-strategy.md](venture-and-strategy.md) | a16z (site, with consumer/AI/enterprise writing), a16z Substack, a16z Podcast, Sequoia, First Round Review, Bessemer Atlas, NFX, Greylock, Index, Kleiner Perkins, YC Library, Bill Gurley, USV, AVC, Menlo, Elad Gil, Tomasz Tunguz | 17 | 64 |
| [ai-product-and-engineering.md](ai-product-and-engineering.md) | Latent Space, Simon Willison, Interconnects, SemiAnalysis, One Useful Thing, Hamel Husain, Chip Huyen, Eugene Yan, Anthropic Engineering, Claude Cookbooks, OpenAI Cookbook/News, Every, Import AI, Lilian Weng, Karpathy, Dwarkesh, AI as Normal Technology, Jason Liu, Applied LLMs | 19 | 62 |
| [company-engineering-and-product-blogs.md](company-engineering-and-product-blogs.md) | Netflix, Uber, Airbnb, Spotify, Figma, Linear, Stripe/Stripe Press, Intercom, Duolingo, Slack, Shopify, Pinterest, Meta, Dropbox, Notion, Booking.com, Lyft, Statsig, Shape Up, Amplitude, GitHub | 21 | 53 |
| [books-and-frameworks.md](books-and-frameworks.md) | 16 core PM books + 7 extras, each with a "use it on a slide when…" note and a free companion link where one exists | 23 books | 36 links |
| **Total** | | **85 publication sources + 23 books** | **290 post links** (+36 book links) |

How the 290 post links were checked: **205** returned HTTP 200 to a scripted request. **79** came from the publisher's own RSS/Atom feed; 11 of those are Medium-hosted, where Cloudflare blocks scripted page loads. **6** were confirmed by web search because the site blocks scripted checks (Uber ×2, Netflix ×2 classics, Airbnb classic, Sarah Tavel's Medium post). None are marked `(unverified)`.

## Start here: 10 posts

1. [2026.49: Agent Questions (Stratechery)](https://stratechery.com/2026/agent-questions/) · 2026-12-04. Free Friday roundup on what "agentic commerce" means and AWS's agent stack. Pair it with [Agentic Commerce and Cart Construction](https://stratechery.com/2026/agentic-commerce-and-cart-construction/) (2026-11-30).
2. [Aggregation Theory (Stratechery)](https://stratechery.com/2015/aggregation-theory/) · 2015-07-21. The evergreen lens for platform strategy.
3. [First principles: What it takes to be a great product manager in the AI era (Lenny's Podcast)](https://www.lennysnewsletter.com/p/first-principles-what-it-takes-to) · 2026-11-22
4. [AI and the Future of the Product Role (SVPG)](https://www.svpg.com/ai-and-the-future-of-the-product-role/) · 2026-11-06
5. [The Top 100 Gen AI Consumer Apps, 7th Edition (a16z)](https://a16z.com/100-gen-ai-apps-7/) · 2026-10-05
6. [AI Evals: Everything You Need to Know (Hamel Husain)](https://hamel.dev/blog/posts/evals-faq/) · 2026-09-18
7. [A transparent pricing model for AI (Growth Unhinged)](https://www.growthunhinged.com/p/pass-through-pricing-for-ai) · 2026-11-22
8. [2026: The State of Enterprise AI (Menlo Ventures)](https://menlovc.com/perspective/2026-the-state-of-enterprise-ai/) · 2026-11-03
9. [AI Product Management at Spotify: A View From Three Angles (Spotify Engineering)](https://engineering.atspotify.com/2026/11/ai-product-management-at-spotify-a-view-from-three-angles/) · 2026-11-09
10. [Will agents have network effects? (Andrew Chen)](https://andrewchen.substack.com/p/will-agents-have-network-effects) · 2026-10-06

## Notes for ingestion

- **Feeds.** Substack feeds are `<domain>/feed`. These sources have **no feed** and need scraping or a manual watch: a16z.com (use the a16z.news Substack feed instead), First Round Review, Bessemer Atlas, NFX, Reforge Blog, Every, Anthropic Engineering, YC Library, Notion Blog, Statsig, Amplitude, Uber Engineering (it returns 406 to scripted requests).
- **Embedding.** Almost nothing can be iframed. Substack sends `frame-ancestors 'self' https://*.substack.com`. a16z sends `DENY`. Medium and many corporate blogs send `SAMEORIGIN`. Sources with no blocking header (iframe probably works): Stratechery, SVPG, Product Talk, Paul Graham, Bill Gurley, Sequoia, First Round, Bessemer, Kleiner, Menlo, Growth Unhinged, Platformer, Simon Willison, Hamel, Chip Huyen, Lilian Weng, Import AI, Spotify Eng, Shopify Eng, Meta Eng, Duolingo. Karpathy's blog explicitly sends `ALLOWALL`. Default to the external-link reader unless a source is on that list, and re-check headers at ingest time.
- **Paywalls.** Substack's archive API (`<domain>/api/v1/archive`) returns `audience` per post (`everyone` / `only_paid` / `founding`). Use it to flag paid posts automatically.
- **Images.** Treat every image as the publisher's copyright. Show the `og:image` as a credited thumbnail linking to the source. Don't put charts or diagrams into slides without permission.
- **Gaps.** No 2025 or 2026 Bessemer "State of the Cloud" exists, so the 2024 edition is linked, along with "State of AI 2025". Gibson Biddle (last post Mar 2025), Chip Huyen (Jan 2025), NFX, First Round (newest found 2024), Bill Gurley and Brian Balfour have nothing from the last 12 months. They're kept for their evergreen frameworks.
