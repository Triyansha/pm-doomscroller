---
title: "Introducing Exa 3.0"
url: https://exa.ai/blog/exa-3
publisher: Exa (company blog)
author: Exa Labs (meta author)
published_date: 2026-10-19   # JSON-LD "datePublished":"2026-10-19"; changelog entry "October 19, 2026 — Lite search, recommended search types, and search warnings"
subject_companies: [Exa]
paywall: none
iframe_embeddable: >
  No. Headers: `x-frame-options: DENY` and `content-security-policy: frame-ancestors 'none'` (HTTP/2 200;
  same on exa.ai/blog).
image_reuse: >
  Not permitted without permission. Exa Terms of Service (PDF linked in the site footer:
  https://exa.imgix.net/site/documents/terms-of-service.pdf) say site materials including "text,
  graphics, images, logos" are protected by copyright and trademark. Users may not "download, modify,
  copy, distribute, transmit, display" etc. "unless... you have our written permission". Link out; recreate
  benchmark charts from the stated numbers and label them as reconstructions.
---

## Core decision

With Exa 3.0, Exa added a cheaper search tier, Lite, at $4 per 1,000 requests, kept Auto at $7, and retired its older speed tiers (instant, fast, deep-reasoning) into a simpler menu: `lite`, `auto`, `deep`. This is price segmentation on a single index: Lite is the same index with less compute. At the same time it bundled quality upgrades (larger embedding model, Dynamic Highlights, billions of new structured documents) at no extra charge. The tradeoff: a lower entry price and a simpler menu, at the risk of shifting customers down from $7 Auto and breaking legacy integrations.

## Reported facts

From the Exa 3.0 post (2026-10-19):
- "The largest improvement to search quality we've ever released"; "ranks first on every benchmark we tested". (intro)
- "Exa Lite, a new search type at $4 per 1,000 requests, built for cost-sensitive applications." (intro)
- Three retrieval improvements: a larger embedding model trained with more compute and data; Dynamic Highlights generally available ("95% fewer tokens than full page text"); "billions of documents" added. ("Retrieval improvements")
- Claims #1 on the Artificial Analysis Search Index. (same)
- "Lite runs on the same index as Exa Auto." Auto "uses more compute across the retrieval stack, including candidate generation, highlights, and ranking." ("Exa Lite")
- "Together, Lite and Auto set a new Pareto frontier for search." (same)
- Dynamic Highlights picks tokens "across all results, giving more to the best pages, cutting repeated information". ("Better highlights, fewer tokens")
- "Exa runs its own crawler and an independent index. It tracks over 2 trillion URLs, serves 100 billion pages". ("Expanding our index")
- Index additions: "1.27B ecommerce listings with prices and availability", "211M+ local businesses", real-time news, sports, weather and markets, flights, events, transit, and podcasts. (same)
- Reason given: "an explosion in usage from personal AI assistants". (same)
- Availability: "Exa Lite costs $4 per 1,000 requests, Exa Auto is $7 per 1,000 requests"; highlights and new data are included at no extra charge. ("Availability")

From the Exa changelog entry of the same day:
- Recommended types are now `lite`, `auto`, `deep`. Lite pricing: "$4 / 1k requests with up to 10 results, plus $1 / 1k results above 10."
- Lite "serves page content from Exa's cache and never fetches a page live". Unsupported parameters return "a 400 that names it".
- `fast`, `instant`, and `deep-reasoning` "are legacy and keep working at their current prices". Migration: instant → lite; fast → lite ("runs the same search as fast") or auto; deep-reasoning → deep or Exa Agent.
- New `warnings` and `notices` arrays explain ignored fields to developers and their agents.

Timeline (Exa primary sources):
- Early 2023: "Exa announced the first web search API for AI". (Series C post)
- 2025-07-29: Fast search type, "p50 latency below 425ms". (changelog)
- 2025-10-10: Exa 2.0 blog; 2025-11-24: Exa 2.1 blog (dates from blog JSON-LD; not read).
- 2025-11-20: Deep search type. (changelog)
- 2026-02-05: Exa Instant. The changelog says "sub-150ms latency"; the blog post (2026-02-12) says "sub-200ms". Note the inconsistency.
- 2026-02-12 Instant blog: Google-wrapping APIs have "a minimum 700ms P50". Competitors tested: "Tavily Ultra Fast, Brave and Parallel one-shot".
- 2026-03-03: pricing update. "Contents for the first 10 search results are now included for free"; search with contents $7/1k; Deep $12/1k; Deep (Reasoning) $15/1k. (changelog)
- 2026-03-04: Deep revamp, "20% lower price for regular deep". (changelog)
- 2026-05-20: $250M Series C at $2.2B valuation, led by a16z (see `a16z-investing-in-exa.md`). Exa says it is "the highest quality search API at every latency and price point."
- 2026-06-16: Exa Agent launched. (changelog/blog)
- 2026-10-13: "Exa just passed $100M in annualized revenue"; "grown almost exactly 10x per year for 3 years"; "2 billion requests a month from 200k+ teams". (blog)
- 2026-10-19: Exa 3.0 and Lite.
- 2026-10-29: Monitors v2 cuts the price "to $2 per 1k runs, down from $15" ("over 7x cheaper"). (blog/changelog)
- 2026-12-02: Exa Decisions, "No additional charge". (changelog)

## Mechanism

As Exa states it: owning the crawler and index (no Google wrapping) lets Exa control quality, latency and cost at each stage → it can offer the same index at different compute levels (Lite: cached content, focused parameters; Auto: more compute for candidate generation, highlights and ranking) → customers choose a point on a cost/quality curve ("Pareto frontier") → token-efficient highlights cut the customer's downstream LLM costs → new structured data (products, places, flights) targets the fast-growing personal-assistant segment → more usage feeds the index ("grows around what our customers search for").

## Alternatives & tradeoffs mentioned or implied

Reported:
- **Wrapping Google/SERP vs. an independent index.** Exa says wrappers "cannot compete on quality/latency/cost" (Series C post) and carry a "minimum 700ms P50" (Instant post).
- **Many specialised speed tiers vs. three recommended types.** Instant and fast fold into Lite and are kept as legacy at current prices, so nobody is forced to migrate.
- **Charge for extras vs. bundle.** Highlights, new data sources, Decisions and podcasts are "no additional charge". Contents for the first 10 results were bundled in March.
- **Explicit errors vs. silent ignoring.** Lite returns 400 for unsupported parameters, and warnings and notices flag ignored fields.

Interpretation (ours):
- Instant ($4) and Lite ($4) overlap. The source says Lite runs "the same search as fast". The PM question is whether Lite cannibalises Auto ($7) revenue or widens the funnel. Exa's $100M run rate post predates Lite by six days, so there is no post-Lite revenue evidence yet.
- Bundling plus price cuts (Monitors $15→$2, Websets "2x cheaper") read as a land-grab while agent search volume compounds. Metric to watch: revenue per request vs. requests per month.
- Test: offer Lite as the default in the MCP free tier and measure upgrade rate to Auto.

## Screenshots/images

- https://exa.ai/images/blog/exa-3/benchmarks-balanced.png is the benchmark comparison chart (also og:image).
- https://exa.ai/images/blog/artificial-analysis-search-index/index-vs-cost.png is the Artificial Analysis Search Index vs. cost chart.
- https://exa.ai/images/blog/exa-3/data-sources.png shows the new data sources.
- Related: https://exa.ai/images/blog/exa-instant-p90-latency.png (Instant latency comparison) and https://exa.ai/images/blog/monthly-search-queries.png (monthly query growth, $100M post).
Reuse: not permitted without written permission (Exa ToS). These are vendor benchmark figures, so label them as company-reported if described.

## Related primary sources

- Changelog (pricing history): https://exa.ai/docs/changelog/pricing-update (markdown: https://exa.ai/docs/changelog/pricing-update.md)
- Current pricing doc: https://exa.ai/docs/reference/pricing.md ; pricing page https://exa.ai/pricing
- $100M ARR post: https://exa.ai/blog/100m-run-rate
- Series C post: https://exa.ai/blog/announcing-series-c
- Exa Instant: https://exa.ai/blog/exa-instant
- Monitors v2: https://exa.ai/blog/monitors-v2
- Artificial Analysis Search API index (third party): https://artificialanalysis.ai/agents/search-api
- Investor view: https://a16z.com/announcement/investing-in-exa/
