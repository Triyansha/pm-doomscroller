# Company engineering & product blogs

Company engineering and product blogs, filtered to the posts a PM should actually read. These are the ones about experimentation, personalization, pricing, AI product launches and how teams operate. Infrastructure posts are left out. Most of these blogs publish weekly, so subscribe to the feed and skim. Index: [README](README.md).

**How links were checked (2026-12-06):** a plain link returned HTTP 200 to a scripted request. *(from publisher feed)* means the URL came from the publisher's own RSS/Atom feed (the site blocks scripted page loads). *(confirmed by web search)* means a search engine returned the exact URL. **(unverified)** means none of those checks passed. Dates are publication dates from the feed or the page's metadata. `n.d.` means the page shows no date.

## Sources in this file

- [Netflix TechBlog](#netflix-techblog)
- [Uber Engineering](#uber-engineering)
- [The Airbnb Tech Blog](#the-airbnb-tech-blog)
- [Spotify Engineering](#spotify-engineering)
- [Figma Blog](#figma-blog)
- [Linear: Method & Now](#linear-method--now)
- [Stripe Blog, Stripe Press & Atlas guides](#stripe-blog-stripe-press--atlas-guides)
- [Intercom Blog (Inside Intercom)](#intercom-blog-inside-intercom)
- [Duolingo Blog](#duolingo-blog)
- [Slack Engineering](#slack-engineering)
- [Shopify Engineering](#shopify-engineering)
- [Pinterest Engineering](#pinterest-engineering)
- [Engineering at Meta](#engineering-at-meta)
- [Dropbox Tech](#dropbox-tech)
- [Notion Blog](#notion-blog)
- [Booking.com: booking.ai](#bookingcom-bookingai)
- [Lyft Engineering](#lyft-engineering)
- [Statsig Blog](#statsig-blog)
- [Basecamp: Shape Up](#basecamp-shape-up)
- [Amplitude: North Star Playbook](#amplitude-north-star-playbook)
- [The GitHub Blog](#the-github-blog)

## Netflix TechBlog

| Field | Value |
|---|---|
| Homepage | https://netflixtechblog.com |
| RSS/Atom feed | https://netflixtechblog.com/feed |
| Paywall | Free |
| Embedding | Medium-hosted. Scripted requests get a Cloudflare challenge with `X-Frame-Options: SAMEORIGIN`; treat as blocked and link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Experimentation culture, personalization (artwork bandits), AI discovery |

**Start here:**

- [Engineering AI Discover](https://netflixtechblog.com/engineering-ai-discover-e244944cdc38) · 2026-11-17 *(from publisher feed)*
- [Multi-Ratio Video Resizing for Mobile Feed and Marketing](https://netflixtechblog.com/multi-ratio-video-resizing-for-mobile-feed-and-marketing-2e6b42810f49) · 2026-10-26 *(from publisher feed)*
- [Decision Making at Netflix (A/B testing series, evergreen)](https://netflixtechblog.com/decision-making-at-netflix-33065fa06481) · 2021-09-07 *(confirmed by web search; site blocks scripted checks)*
- [Artwork Personalization at Netflix (evergreen)](https://netflixtechblog.com/artwork-personalization-c589f074ad76) · 2017-12 *(confirmed by web search; site blocks scripted checks)*

## Uber Engineering

Uber's site rejects scripted checks, so links were confirmed by web search. No post from the last 12 months could be confirmed.

| Field | Value |
|---|---|
| Homepage | https://www.uber.com/blog/engineering/ |
| RSS/Atom feed | None verified. `/blog/engineering/rss/` returns 406 to scripted requests. |
| Paywall | Free |
| Embedding | Blocked: `X-Frame-Options: SAMEORIGIN` (checked 2026-12-06). Uber also rejects scripted requests with 406. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Experimentation platform (XP), marketplace pricing, staged rollouts |

**Start here:**

- [Uber Experimentation Platform (XP): staged rollouts, sequential testing, CUPED](https://www.uber.com/blog/experimentation-platform) · n.d. (2017–18 series) *(confirmed by web search; site blocks scripted checks)*
- [Uber XP overview (evergreen)](https://www.uber.com/blog/xp/) · n.d. *(confirmed by web search; site blocks scripted checks)*

## The Airbnb Tech Blog

| Field | Value |
|---|---|
| Homepage | https://medium.com/airbnb-engineering |
| RSS/Atom feed | https://medium.com/feed/airbnb-engineering |
| Paywall | Free |
| Embedding | Medium-hosted. Scripted requests get a Cloudflare challenge with `X-Frame-Options: SAMEORIGIN`; treat as blocked and link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Marketplace experimentation, search and personalization, AI privacy |

**Start here:**

- [Personalization without user identity](https://medium.com/airbnb-engineering/personalization-without-user-identity-8e7891a1d486) · 2026-09-29 *(from publisher feed)*
- [CASTLE: training natural language search before the first real query](https://medium.com/airbnb-engineering/castle-training-natural-language-search-before-the-first-real-query-3818ef8b4828) · 2026-10-13 *(from publisher feed)*
- [De-identifying text at scale: How Airbnb protects personal data in AI training](https://medium.com/airbnb-engineering/de-identifying-text-at-scale-how-airbnb-protects-personal-data-in-ai-training-32f3ff8ff7d0) · 2026-11-17 *(from publisher feed)*
- [Experiments at Airbnb (evergreen)](https://medium.com/airbnb-engineering/experiments-at-airbnb-e2db3abf39e7) · 2014-05-27 *(confirmed by web search; site blocks scripted checks)*

## Spotify Engineering

| Field | Value |
|---|---|
| Homepage | https://engineering.atspotify.com |
| RSS/Atom feed | https://engineering.atspotify.com/feed/ |
| Paywall | Free |
| Embedding | No `X-Frame-Options` or `frame-ancestors` header seen (checked 2026-12-06), so an iframe will probably load. Check the site's terms before embedding. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | AI PM practice, offline vs online evals, experimentation, squad culture |

**Start here:**

- [AI Product Management at Spotify: A View From Three Angles](https://engineering.atspotify.com/2026/11/ai-product-management-at-spotify-a-view-from-three-angles/) · 2026-11-09
- [When Can You Ship on Offline Evals Alone?](https://engineering.atspotify.com/2026/11/when-can-you-ship-on-offline-evals-alone/) · 2026-11-19
- [Spotify's New Experimentation Platform (Part 1)](https://engineering.atspotify.com/2020/10/spotifys-new-experimentation-platform-part-1/) · 2020-10
- [Spotify engineering culture (part 1) (evergreen)](https://engineering.atspotify.com/2014/03/spotify-engineering-culture-part-1/) · 2014-03

## Figma Blog

| Field | Value |
|---|---|
| Homepage | https://www.figma.com/blog/ |
| RSS/Atom feed | https://www.figma.com/blog/feed/atom.xml |
| Paywall | Free |
| Embedding | Blocked: `X-Frame-Options: SAMEORIGIN` (checked 2026-12-06). |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Collaborative product design, design systems, AI agents in design workflows |

**Start here:**

- [Workflow Lab: Turning context into a plan with Specs and the Figma agent](https://www.figma.com/blog/workflow-lab-specs-and-the-figma-agent/) · 2026-11-20
- [How to prevent drift in your design system](https://www.figma.com/blog/how-to-prevent-drift-in-your-design-system/) · 2026-12-03
- [How Figma's multiplayer technology works (evergreen)](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/) · 2019-10-16

## Linear: Method & Now

| Field | Value |
|---|---|
| Homepage | https://linear.app/method |
| RSS/Atom feed | https://linear.app/rss/blog.xml (redirects to https://linear.app/rss/now.xml) |
| Paywall | Free |
| Embedding | Restricted to Linear's own domains (`frame-ancestors 'self' …`). |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Opinionated product-development practice: direction, scoping, issues over user stories |

**Start here:**

- [Linear Method: Principles & Practices (evergreen)](https://linear.app/method/introduction) · n.d.
- [Write issues not user stories](https://linear.app/method/write-issues-not-user-stories) · n.d.
- [Five principles for working with Loops](https://linear.app/now/five-principles-working-with-loops) · 2026-10-13
- [AI coding has made CI a bottleneck, so we reworked ours to keep up](https://linear.app/now/ci-bottleneck-reworked) · 2026-09-21

## Stripe Blog, Stripe Press & Atlas guides

| Field | Value |
|---|---|
| Homepage | https://stripe.com/blog · https://stripe.press |
| RSS/Atom feed | https://stripe.com/blog/feed.rss |
| Paywall | Free (Stripe Press books are sold; some essays are free online) |
| Embedding | Blog: `X-Frame-Options: SAMEORIGIN`, so blocked. Stripe Press: no header seen. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Agentic payments, platform GTM, SaaS business model fundamentals |

**Start here:**

- [Give your agents controlled access to analyze your data and move funds](https://stripe.com/blog/give-your-agents-controlled-access-to-analyze-your-data-and-move-funds) · 2026-11-19
- [Stripe on Stripe: What we learned moving $1B in vendor payments to Global Payouts](https://stripe.com/blog/stripe-on-stripe-what-we-learned-moving-1b-in-vendor-payments-to-global-payouts) · 2026-10-30
- [Atlas guide: The business of SaaS (evergreen)](https://stripe.com/guides/atlas/business-of-saas) · n.d.
- [Stripe Press: Working in Public (Nadia Eghbal)](https://stripe.press/book/working-in-public) · n.d. (book, 2020)

## Intercom Blog (Inside Intercom)

| Field | Value |
|---|---|
| Homepage | https://www.intercom.com/blog/ |
| RSS/Atom feed | https://www.intercom.com/blog/feed/ |
| Paywall | Free |
| Embedding | Restricted: `frame-ancestors 'self' *.intercom…`. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | AI agent product launches (Fin), evals for agents, prioritization (RICE) |

**Start here:**

- [Introducing Fin 4: Customer Agent, Operator, and major upgrades to the Intercom helpdesk](https://www.intercom.com/blog/fin-4-customer-agent-operator-and-major-upgrades-to-the-intercom-helpdesk) · 2026-10-07
- [Announcing Evals and Releases: Evaluate Fin before, during, and after you go live](https://www.intercom.com/blog/announcing-evals-and-releases) · 2026-08-13
- [RICE: Simple prioritization for product managers (evergreen)](https://www.intercom.com/blog/rice-simple-prioritization-for-product-managers/) · 2018-01-05

## Duolingo Blog

The 2026 feed is mostly consumer language content, so the PM-relevant posts here are older.

| Field | Value |
|---|---|
| Homepage | https://blog.duolingo.com |
| RSS/Atom feed | https://blog.duolingo.com/rss/ |
| Paywall | Free |
| Embedding | No `X-Frame-Options` or `frame-ancestors` header seen (checked 2026-12-06), so an iframe will probably load. Check the site's terms before embedding. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Habit loops (streaks), gamification, AI content generation |

**Start here:**

- [The habit-building research behind your Duolingo streak (evergreen)](https://blog.duolingo.com/how-duolingo-streak-builds-habit/) · 2022-01-31
- [How Duolingo uses AI to create lessons faster](https://blog.duolingo.com/large-language-model-duolingo-lessons/) · 2023-06-22

## Slack Engineering

| Field | Value |
|---|---|
| Homepage | https://slack.engineering |
| RSS/Atom feed | https://slack.engineering/feed/ |
| Paywall | Free |
| Embedding | `X-Frame-Options: ALLOW-FROM https://slack.com/`. Treat as blocked. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Agentic apps, context management, agent testing |

**Start here:**

- [Managing context in long-run agentic applications](https://slack.engineering/managing-context-in-long-run-agentic-applications/) · 2026-04-13
- [Agentic Testing: Where Agents Fit in the E2E Testing Stack](https://slack.engineering/agentic-testing-where-agents-fit-in-the-e2e-testing-stack/) · 2026-06-11 *(from publisher feed)*

## Shopify Engineering

| Field | Value |
|---|---|
| Homepage | https://shopify.engineering |
| RSS/Atom feed | https://shopify.engineering/blog.atom |
| Paywall | Free |
| Embedding | No `X-Frame-Options` or `frame-ancestors` header seen (checked 2026-12-06), so an iframe will probably load. Check the site's terms before embedding. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Agentic commerce (WebMCP), product data for AI, BFCM scale |

**Start here:**

- [Product option standardization: Making product choices clear to AI](https://shopify.engineering/option-standardization) · 2026-12-04
- [Shipping WebMCP tools in storefronts and Checkout](https://shopify.engineering/webmcp) · 2026-12-01
- [Inside Shopify's BFCM war room](https://shopify.engineering/bfcm-war-room) · 2026-12-04 *(from publisher feed)*

## Pinterest Engineering

| Field | Value |
|---|---|
| Homepage | https://medium.com/pinterest-engineering |
| RSS/Atom feed | https://medium.com/feed/pinterest-engineering |
| Paywall | Free |
| Embedding | Medium-hosted. Scripted requests get a Cloudflare challenge with `X-Frame-Options: SAMEORIGIN`; treat as blocked and link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | AI tool budgeting, analytics agents, recsys |

**Start here:**

- [Shared Pools, Individual Limits: How Pinterest Budgets AI Tools](https://medium.com/pinterest-engineering/shared-pools-individual-limits-how-pinterest-budgets-ai-tools-d2d35f4390ae) · 2026-12-01 *(from publisher feed)*
- [How Pinterest Improved Analytics Agent Compliance with Loop Engineering](https://medium.com/pinterest-engineering/how-pinterest-improved-analytics-agent-compliance-with-loop-engineering-d3c52d0abaa2) · 2026-11-12 *(from publisher feed)*

## Engineering at Meta

| Field | Value |
|---|---|
| Homepage | https://engineering.fb.com |
| RSS/Atom feed | https://engineering.fb.com/feed/ |
| Paywall | Free |
| Embedding | No `X-Frame-Options` or `frame-ancestors` header seen (checked 2026-12-06), so an iframe will probably load. Check the site's terms before embedding. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Ads ranking, AI agents for ML iteration |

**Start here:**

- [How Meta Uses AI Agents to Scale ML Innovations Across Ads Ranking Models](https://engineering.fb.com/2026/11/18/ml-applications/ai-agents-to-scale-ml-innovations-across-ads-ranking-models/) · 2026-11-18
- [Intelligent Delivery: Making Every Unit of Compute Serve Better Ads](https://engineering.fb.com/2026/11/11/ml-applications/intelligent-delivery-serve-better-ads/) · 2026-11-11 *(from publisher feed)*

## Dropbox Tech

| Field | Value |
|---|---|
| Homepage | https://dropbox.tech |
| RSS/Atom feed | https://dropbox.tech/feed |
| Paywall | Free |
| Embedding | Blocked: `X-Frame-Options: SAMEORIGIN` (checked 2026-12-06). |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Company-wide AI rollout, AI-native redesign of existing products |

**Start here:**

- [Dropbox CTO Ali Dasdan on moving from AI adoption to transformation](https://dropbox.tech/culture/learnings-from-deploying-ai-at-company-scale) · 2026-09-23
- [Evolving our calendar assistant Reclaim to be AI-native without starting over](https://dropbox.tech/machine-learning/evolving-calendar-assistant-reclaim-to-be-ai-native) · 2026-09-29 *(from publisher feed)*

## Notion Blog

| Field | Value |
|---|---|
| Homepage | https://www.notion.com/blog |
| RSS/Atom feed | None found (`/blog/rss.xml` returns 404) |
| Paywall | Free |
| Embedding | Restricted: `frame-ancestors 'self' …`. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Product strategy shifts (context system for agents), model routing |

**Start here:**

- [Notion as the context system for humans and agents (The next era of Notion)](https://www.notion.com/blog/the-next-era-of-notion) · 2026-11-05
- [Inside Notion's upgraded model router, Auto](https://www.notion.com/blog/inside-notions-upgraded-model-router-auto) · 2026-10-20

## Booking.com: booking.ai

| Field | Value |
|---|---|
| Homepage | https://booking.ai |
| RSS/Atom feed | https://booking.ai/feed |
| Paywall | Free |
| Embedding | Medium-hosted. Scripted requests get a Cloudflare challenge with `X-Frame-Options: SAMEORIGIN`; treat as blocked and link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Experimentation at scale, hypothesis quality, travel AI agents |

**Start here:**

- [A problem well-defined is half solved: Measuring Hypothesis Quality at Booking.com](https://booking.ai/a-problem-well-defined-is-half-solved-measuring-hypothesis-quality-at-booking-com-a85e845178a3) · 2026-09-29 *(from publisher feed)*
- [Introducing AgentHub: Booking.com Platform for Modular Travel AI Agents](https://booking.ai/introducing-agenthub-booking-com-platform-for-modular-travel-ai-agents-68bc521a0f50) · 2026-10-02 *(from publisher feed)*

## Lyft Engineering

| Field | Value |
|---|---|
| Homepage | https://eng.lyft.com |
| RSS/Atom feed | https://eng.lyft.com/feed |
| Paywall | Free |
| Embedding | Medium-hosted. Scripted requests get a Cloudflare challenge with `X-Frame-Options: SAMEORIGIN`; treat as blocked and link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Marketplace modeling, internal AI assistants |

**Start here:**

- [Refreshing the Travel-Time Map Behind Lyft's Marketplace](https://eng.lyft.com/refreshing-the-travel-time-map-behind-lyfts-marketplace-rebuilding-neighborhood-reachability-5be3efbc82ea) · 2026-09-10 *(from publisher feed)*
- [From Day 1 to Production: Building Lyft's Analytics & Rides Intelligence Assistant](https://eng.lyft.com/from-day-1-to-production-building-lyfts-analytics-rides-intelligence-assistant-as-onboarding-5c5643c192d9) · 2026-07-09 *(from publisher feed)*

## Statsig Blog

| Field | Value |
|---|---|
| Homepage | https://www.statsig.com/blog |
| RSS/Atom feed | None found |
| Paywall | Free |
| Embedding | Restricted: `X-Frame-Options: sameorigin`. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Experimentation statistics, AI-assisted experimentation |

**Start here:**

- [Our take on AI for experimentation](https://www.statsig.com/blog/our-take-on-ai-for-experimentation) · 2026-09-23
- [Sequential testing explained: Benefits, tradeoffs, and when to use it](https://www.statsig.com/blog/sequential-testing-explained) · 2026-10-28

## Basecamp: Shape Up

| Field | Value |
|---|---|
| Homepage | https://basecamp.com/shapeup |
| RSS/Atom feed | None (book) |
| Paywall | Free online book |
| Embedding | Blocked: `X-Frame-Options: SAMEORIGIN` (checked 2026-12-06). |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | Shaping, appetite vs. estimates, six-week cycles |

**Start here:**

- [Shape Up: Stop Running in Circles and Ship Work that Matters (evergreen)](https://basecamp.com/shapeup) · 2019 (n.d. on page)
- [Principles of Shaping](https://basecamp.com/shapeup/1.1-chapter-02) · n.d.

## Amplitude: North Star Playbook

| Field | Value |
|---|---|
| Homepage | https://amplitude.com/books/north-star |
| RSS/Atom feed | None found |
| Paywall | Free (email gate possible) |
| Embedding | Restricted: `frame-ancestors 'self' *.amplitude…`. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | North Star metric and input metrics |

**Start here:**

- [The North Star Playbook (evergreen)](https://amplitude.com/books/north-star) · 2024-06-24

## The GitHub Blog

| Field | Value |
|---|---|
| Homepage | https://github.blog |
| RSS/Atom feed | https://github.blog/feed/ |
| Paywall | Free |
| Embedding | Blocked: `X-Frame-Options: deny`, `frame-ancestors 'none'`. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link; ask before reusing diagrams. |
| Strongest PM topics | AI coding agents in product (Copilot), developer-experience launches |

**Start here:**

- [More agents, fewer blind spots: Inside GitHub Copilot code review](https://github.blog/ai-and-ml/github-copilot/more-agents-fewer-blind-spots-inside-github-copilot-code-review/) · 2026-11-30

## Lovable Blog

| Field | Value |
|---|---|
| Homepage | https://lovable.dev/blog |
| RSS/Atom feed | https://lovable.dev/blog/rss.xml |
| Paywall | Free |
| Embedding | Unknown; link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link. |
| Strongest PM topics | The fastest revenue ramp on record, with a tiny team (company: [lovable](../companies/lovable.md); added 2026-12-12, owner-approved fast-growing startups) |

## Sierra Blog

| Field | Value |
|---|---|
| Homepage | https://sierra.ai/blog |
| RSS/Atom feed | https://sierra.ai/rss.xml |
| Paywall | Free |
| Embedding | Unknown; link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link. |
| Strongest PM topics | Outcome-based pricing as the business model (company: [sierra](../companies/sierra.md); added 2026-12-12, owner-approved fast-growing startups) |

## Suno Blog

| Field | Value |
|---|---|
| Homepage | https://suno.com/blog |
| RSS/Atom feed | https://suno.com/blog/rss.xml |
| Paywall | Free |
| Embedding | Unknown; link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link. |
| Strongest PM topics | A consumer AI subscription business at scale (company: [suno](../companies/suno.md); added 2026-12-12, owner-approved fast-growing startups) |

## Granola Blog

| Field | Value |
|---|---|
| Homepage | https://www.granola.ai/blog |
| RSS/Atom feed | https://www.granola.ai/rss |
| Paywall | Free |
| Embedding | Unknown; link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link. |
| Strongest PM topics | Escaping a commodity feature (company: [granola](../companies/granola.md); added 2026-12-12, owner-approved fast-growing startups) |

## Ramp Builders (engineering)

| Field | Value |
|---|---|
| Homepage | https://builders.ramp.com/ |
| RSS/Atom feed | https://builders.ramp.com/feed.xml |
| Paywall | Free |
| Embedding | Unknown; link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link. |
| Strongest PM topics | Fast growth while cash-flow positive (company: [ramp](../companies/ramp.md); added 2026-12-12, owner-approved fast-growing startups) |

## Supabase Blog

| Field | Value |
|---|---|
| Homepage | https://supabase.com/blog |
| RSS/Atom feed | https://supabase.com/rss.xml |
| Paywall | Free |
| Embedding | Unknown; link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link. |
| Strongest PM topics | The backend that AI app builders default to (company: [supabase](../companies/supabase.md); added 2026-12-12, owner-approved fast-growing startups) |

## fal Blog

| Field | Value |
|---|---|
| Homepage | https://blog.fal.ai/ |
| RSS/Atom feed | https://blog.fal.ai/rss/ |
| Paywall | Free |
| Embedding | Unknown; link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link. |
| Strongest PM topics | The infrastructure behind other companies' AI image and video features (company: [fal](../companies/fal.md); added 2026-12-12, owner-approved fast-growing startups) |

## Replit Blog

| Field | Value |
|---|---|
| Homepage | https://replit.com/blog |
| RSS/Atom feed | https://blog.replit.com/feed.xml |
| Paywall | Free |
| Embedding | Unknown; link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link. |
| Strongest PM topics | A late pivot that worked (company: [replit](../companies/replit.md); added 2026-12-12, owner-approved fast-growing startups) |

## Clay Blog

| Field | Value |
|---|---|
| Homepage | https://www.clay.com/blog |
| RSS/Atom feed | https://www.clay.com/blog/rss.xml |
| Paywall | Free |
| Embedding | Unknown; link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link. |
| Strongest PM topics | A product that created a job title (company: [clay](../companies/clay.md); added 2026-12-12, owner-approved fast-growing startups) |

## OpenRouter Blog

| Field | Value |
|---|---|
| Homepage | https://openrouter.ai/blog |
| RSS/Atom feed | https://openrouter.ai/blog/feed.xml |
| Paywall | Free |
| Embedding | Unknown; link out. |
| Image reuse | Publisher copyright. Use the `og:image` as a credited thumbnail with a link. |
| Strongest PM topics | A marketplace in the middle of the model market (company: [openrouter](../companies/openrouter.md); added 2026-12-12, owner-approved fast-growing startups) |
