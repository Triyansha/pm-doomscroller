---
slug: exa
name: Exa
status: private
ticker:
domain: exa.ai
logo: none  # not in Simple Icons or svgl; official assets at https://exa.ai/brand
sectors: [ai-search, api, developer-tools, agents]
---
# Exa

**Mission:** "Exa is an applied AI lab building a perfect search engine unlike the world has ever seen." ([source](https://exa.ai/about))

Also on the same page: "If we can achieve perfect search so that every AI has the highest quality information, then every human will too." Longer essay: [why we're building perfect search](https://exa.ai/why).

## Why it matters to a PM
- **The customer is an agent, not a person.** Exa sells search as an API to AI products (it names Cursor, Cognition, HubSpot, OpenRouter and Monday.com as customers). It's a clear example of designing for a machine buyer: latency tiers, token-efficient "highlights" and structured outputs matter more than a results page. ([Series C post](https://exa.ai/blog/announcing-series-c), [Exa 3.0](https://exa.ai/blog/exa-3))
- **Usage-based pricing, broken down by search depth.** Search costs $4 per 1k requests (`lite`/`instant`) or $7 per 1k (`auto`/`fast`). Deep search costs $12–15 per 1k. Agent runs are priced by effort level, from $0.012 to $1.00 per request. Websets are billed per compute unit. A PM can study how each tier maps to a different job-to-be-done. Exa 3.0 added a cheaper "Lite" tier on the same index instead of cutting prices across the board. ([pricing](https://exa.ai/pricing))
- **Zero data retention and data residency are product features.** Exa made ZDR part of its search products (2025-08) and moved Growth-plan perks (ZDR, a DPA, 50 QPS) into paid packaging. It also added EU data residency (2026-11). This is a playbook for selling to enterprises whose agents touch sensitive queries. ([ZDR](https://exa.ai/blog/zdr-search-engine), [EU](https://exa.ai/blog/eu-data-residency))
- **Distribution through bigger platforms.** Exa grounds results for Google Cloud and Gemini Enterprise, and powers Firefox's AI answers. Being the search layer inside someone else's product is a different go-to-market from building your own app. ([Google](https://exa.ai/blog/exa-google-cloud), [Firefox](https://exa.ai/blog/exa-firefox))
- **Evals as marketing.** Exa publishes its own benchmarks (people search, company search, WebCode, ATLAS) to set the yardstick buyers use. Interpretation: when no neutral benchmark exists for a category, the vendor that writes the benchmark shapes the purchase criteria. ([ATLAS](https://exa.ai/blog/atlas-benchmark), [evals at Exa](https://exa.ai/blog/evals-at-exa))

## Decisions worth studying (last ~24 months)
- **2025-08: Zero data retention across all search products.** This made a privacy guarantee into a default rather than an enterprise add-on. ([source](https://exa.ai/blog/zdr-search-engine))
- **2025-09: $85M Series B at a reported ~$700M valuation, led by Benchmark.** The valuation is from press reports; Exa's post gives the round size. ([source](https://exa.ai/blog/announcing-series-b))
- **2026-04: Google partnership.** "Grounding with Exa Web Search" launched in private preview on Google Cloud, and Exa Agent was listed in Gemini Enterprise's Agent Marketplace, which removes separate procurement. ([source](https://exa.ai/blog/exa-google-cloud))
- **2026-05: $250M Series C at $2.2B, led by a16z.** Stated uses of the money: model training, infrastructure for "hundreds of thousands of searches per second", and a go-to-market build-out (sales, solutions, marketing). Exa reported 5,000+ companies and 400k+ developers at the time. ([source](https://exa.ai/blog/announcing-series-c))
- **2026-08: Powering AI search in Firefox.** This covers Smart Window on desktop and Quick Answers on iOS, worldwide, with no retention of Firefox query data. It is Exa's first large consumer-distribution deal. ([source](https://exa.ai/blog/exa-firefox))
- **2026-10: Crosses $100M annualized revenue; ships Exa 3.0.** Exa says revenue has grown "almost exactly 10x per year for 3 years", with 2B requests per month and 200k+ teams. Exa 3.0 added a larger embedding model, Dynamic Highlights (about 95% fewer tokens than full text) and the cheaper Lite tier. ([run-rate](https://exa.ai/blog/100m-run-rate), [Exa 3.0](https://exa.ai/blog/exa-3))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Engineering + product blog (one stream) | https://exa.ai/blog | none found (tried /rss.xml, /feed, /atom, /blog/rss.xml, /feed.xml) | free; iframe blocked (XFO DENY; CSP frame-ancestors 'none'), applies to the whole exa.ai site; company-owned images, reuse needs permission |
| Research / technical deep dives | https://exa.ai/blog/building-web-scale-vector-db | none found | free; iframe blocked (DENY / 'none'). Also [Exacluster](https://exa.ai/blog/meet-the-exacluster) and [evals](https://exa.ai/blog/evals-at-exa) |
| Press coverage index | https://exa.ai/blog?category=press | none found | free; iframe blocked. `/press` redirects here |
| Changelog / API docs | https://exa.ai/docs/changelog | https://exa.ai/docs/changelog/rss.xml | free; iframe blocked (DENY / 'none'). Docs quickstart: https://exa.ai/docs/search/quickstart |
| Pricing | https://exa.ai/pricing | n/a | free; iframe blocked |
| Funding announcements | https://exa.ai/blog/announcing-series-c | none found | free; iframe blocked. Series B: https://exa.ai/blog/announcing-series-b |
| Official revenue/usage disclosure | https://exa.ai/blog/100m-run-rate | none found | free; iframe blocked |
| Policy: data retention / residency | https://exa.ai/blog/zdr-search-engine | none found | free; iframe blocked. EU residency: https://exa.ai/blog/eu-data-residency |
| Brand / press kit | https://exa.ai/brand | n/a | brand guidelines page; use official assets per its terms |

## Independent coverage to watch
- Latent Space, "Beating Google at Search with Neural PageRank and $5M of H200s" (podcast with Will Bryk, Jan 2025): https://latent.space/p/exa/ (free; XFO SAMEORIGIN)
- a16z, "Investing in Exa" (lead investor's thesis, so not neutral): https://a16z.com/announcement/investing-in-exa/
- Sacra company page, with revenue estimates (partly paywalled): https://sacra.com/c/exa/
- SiliconANGLE on the Series C (2026-05-20): https://siliconangle.com/2026/05/20/exa-labs-raises-250m-2-2b-valuation-ai-search-tools/
