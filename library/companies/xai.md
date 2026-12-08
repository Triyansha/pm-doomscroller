---
slug: xai
name: xAI (now SpaceX Super Intelligence)
status: private
parent: subsidiary of SpaceX (Space Exploration Technologies Corp., NASDAQ: SPCX) since 2026-02-02; reported as SpaceX's "Super Intelligence (SI)" segment and operated as SpaceX Super Intelligence LLC ("SpaceXSI"; press also says "SpaceXAI")
ticker:
domain: spacexsi.com
logo: none  # Simple Icons has no xAI (simple-icons:x is X/Twitter); svgl: https://svgl.app/library/xai_light.svg / https://svgl.app/library/xai_dark.svg
sectors: [ai-lab, models, api, consumer-ai, compute]
---
# xAI (now SpaceX Super Intelligence)

**Mission:** "Accelerate human scientific discovery." ([source](https://spacexsi.com/company)). The site tagline is "We build super intelligence to understand the universe." ([news page](https://spacexsi.com/news)).

**Current status (as of 2026-12-06):** SpaceX acquired xAI on **2026-02-02** ([source](https://spacexsi.com/news/xai-joins-spacex)), and SpaceX listed on Nasdaq as **SPCX** (424B4 prospectus dated 2026-06-12). x.ai/news/* now redirects to spacexsi.com/news/*, and docs.x.ai redirects to docs.grok.com. SpaceX then bought Anysphere (Cursor), closing 2026-08-14, and Cursor is now **Grok Build**; cursor.com/pricing redirects to https://grok.com/pricing. Because xAI is a segment of a public parent, its numbers now appear in SpaceX's quarterly reports. This makes it the only frontier lab here with audited, segment-level P&L.

## Why it matters to a PM
- **The revenue is mostly compute, not chat.** In Q3 2026, SI revenue was $7.56B. Of that, $7.02B was "SI solutions & infrastructure", driven by cloud-services agreements and Cursor. Only $538M came from subscriptions. SI capex was $16.4B for the quarter, and SI operating income was $431M ([SpaceX Q3 2026 release, 8-K Ex. 99.1](https://www.sec.gov/Archives/edgar/data/1181412/000162828026066482/spaceexplorationtechnologi.htm)). Interpretation: the business looks like a neocloud with a model lab attached. Example: leasing all of Colossus 1 to Anthropic ([source](https://spacexsi.com/news/anthropic-compute-partnership)).
- **Price as the wedge.** Grok 4.7 lists at $2/$6 per 1M input/output tokens, the same price as 4.6. Its launch post compares that directly with GPT-5.6 Sol at $4/$20 and Fable 5.1 at $10/$50 ([Grok 4.7](https://spacexsi.com/news/grok-4-7)).
- **Owning the coding app.** By acquiring Cursor, SpaceX now owns the developer surface (Grok Build) as well as the model. Rival suppliers react: OpenAI first moved to cut Cursor off, then re-signed with stronger protections ([OpenAI's decision](https://openai.com/index/our-decision-on-cursor-following-its-acquisition-by-spacex/)).
- **Consumer tiers bundle chat, coding agent and API.** The plans are Free, Plus $8, Premium $30, Super $100 and Ultra $200 per month. Grok Build is in every plan, and third-party models in Grok Build are billed separately ([pricing](https://grok.com/pricing)).
- **Distribution through other clouds despite owning compute.** Grok 4.6 shipped on GitHub Copilot, Amazon Bedrock, Microsoft Foundry and Google's Gemini Enterprise Agent Platform within two weeks of its launch ([news list](https://spacexsi.com/news)).

## Decisions worth studying (last ~24 months)
- **2026-01-06: $20B Series E,** xAI's last raise as a standalone company. ([source](https://spacexsi.com/news/series-e))
- **2026-02-02: xAI joins SpaceX.** It was an all-stock deal. Press reports put the combined value at about $1.25T, and Musk's stated rationale was orbital data centers. ([source](https://spacexsi.com/news/xai-joins-spacex))
- **2026-05-06: Compute partnership with Anthropic,** which took all of Colossus 1's capacity (more than 300 MW). xAI's flagship cluster is now rented to a rival lab. ([xAI post](https://spacexsi.com/news/anthropic-compute-partnership), [Anthropic post](https://www.anthropic.com/news/higher-limits-spacex))
- **2026-06-12: SpaceX IPO prospectus (424B4),** which makes AI results public as a reported segment. ([SEC](https://www.sec.gov/Archives/edgar/data/1181412/000162828026042639/0001628280-26-042639-index.htm))
- **2026-06-16: Merger agreement for Anysphere (Cursor), closed 2026-08-14.** ([agreement 8-K](https://www.sec.gov/Archives/edgar/data/1181412/000162828026043411/0001628280-26-043411-index.htm), [closing 8-K](https://www.sec.gov/Archives/edgar/data/1181412/000162828026056945/0001628280-26-056945-index.htm))
- **2026-07 to 2026-09: Grok 4.5, 4.6 and 4.7 in about 10 weeks,** with flat pricing and a new safeguard stack in 4.7. Select cyber partners get invite-only red-team access. ([4.5](https://spacexsi.com/news/grok-4-5), [4.6](https://spacexsi.com/news/grok-4-6), [4.7](https://spacexsi.com/news/grok-4-7))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| News (product / company / API) | https://spacexsi.com/news | none found (/rss.xml, /feed, /news/rss.xml 404) | free; iframe blocked (CSP frame-ancestors 'none'); x.ai/news/* 308-redirects here; brand kit + logo zips at https://spacexsi.com/brand (terms: https://spacexsi.com/legal/brand-guidelines) |
| Company / mission | https://spacexsi.com/company | n/a | free; iframe blocked (CSP frame-ancestors 'none') |
| Developer docs: models | https://docs.grok.com/developers/models | none found | free; iframe blocked (CSP frame-ancestors 'none'); docs.x.ai redirects here |
| API release notes | https://docs.grok.com/developers/release-notes | none found | free; iframe blocked (CSP frame-ancestors 'none'); product changelog also at https://grok.com/product/api/changelog (XFO DENY) |
| Pricing | https://grok.com/pricing | n/a | free; iframe blocked (XFO DENY); cursor.com/pricing redirects here |
| Safety policy | https://data.x.ai/2025-08-20-xai-risk-management-framework.pdf | n/a | free PDF, dated 2025-08-20 (no newer framework found); see also https://spacexsi.com/news/biosafety-at-the-frontier (2026-09-01) |
| Parent investor relations | https://ir.spacex.com/ | none found (email alerts only) | verified via WebFetch (curl gets 403; XFO SAMEORIGIN); quarterly results, events, stock info |
| Parent SEC filings (424B4, 10-Q, 8-K earnings) | https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001181412&type=&dateb=&owner=include&count=40 | https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001181412&type=&dateb=&owner=include&count=40&output=atom | free, public-domain; XFO SAMEORIGIN; sec.gov needs a declared UA for scripts. Q3 2026 earnings 8-K: https://www.sec.gov/Archives/edgar/data/1181412/000162828026066482/0001628280-26-066482-index.htm. No 10-K yet (first one due for FY2026) |
| Pre-merger funding posts | https://spacexsi.com/news/series-e | n/a | free; also /news/series-c (2024-12) |

## Independent coverage to watch
- Engadget, "SpaceX's first public earnings statement shows the financials of an AI company" (free): https://www.engadget.com/2230455/spacex-s-first-public-earnings-statement-shows-the-financials-of-an-ai-company-in-2026/
- The Next Web, "SpaceX and xAI: a merger of ambition, optics, and unanswered questions" (2026-02, free, skeptical): https://thenextweb.com/news/spacex-and-xai-a-merger-of-ambition-optics-and-unanswered-questions
- The Next Web, on the closing of the Cursor deal and the GPU fleet rationale (2026-08, free): https://thenextweb.com/news/spacex-cursor-acquisition-completed-gpu-fleet
- Contrary Research, xAI company report (free; may predate the merger, so check its date): https://research.contrary.com/report/xai
