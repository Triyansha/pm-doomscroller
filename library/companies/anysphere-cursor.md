---
slug: anysphere-cursor
name: Anysphere (Cursor, now Grok Build)
status: private
parent: subsidiary of SpaceX (Space Exploration Technologies Corp., NASDAQ: SPCX), acquired 2026-08-14, now part of SpaceX Super Intelligence (the SpaceX AI division, formerly xAI)
ticker:
domain: cursor.com
logo: simple-icons:cursor
sectors: [developer-tools, ai-coding, agents]
---
# Anysphere (Cursor, now Grok Build)

**Mission:** "Cursor is an applied research lab working on the future of programming." ([source](https://anysphere.inc/))

**Current status (as of 2026-12-06):** SpaceX completed its all-stock acquisition of Anysphere on **2026-08-14**. A SpaceX subsidiary, X67 Inc., merged into Anysphere, which is now a wholly owned SpaceX subsidiary ([SpaceX 8-K, 2026-08-14](https://www.sec.gov/Archives/edgar/data/1181412/000162828026056945/spcx-20260814.htm)). Press reports put the deal at about $60B. The cursor.com homepage now says "Cursor is now Grok Build." Press says the rename was announced around 2026-11-30, with the Cursor app becoming the Grok Build desktop app. cursor.com/pricing redirects to grok.com/pricing, and cursor.com/docs redirects to docs.grok.com/build.

## Why it matters to a PM
- **Wrapper to model company to acquired asset, in about two years.** Cursor began as a VS Code fork that routed to other companies' models. It then trained its own (Composer, 2025-10) to control cost and latency. It was then bought by a model and compute owner (SpaceX Super Intelligence). This is a textbook case of a company integrating vertically to escape supplier margin. ([Cursor 2.0 + Composer](https://cursor.com/blog/2-0), [joining SpaceX](https://cursor.com/blog/joining-spacex))
- **Pricing is the product's hardest problem.** In mid-2025, Cursor moved from request counts to usage-based compute and had to publicly "clarify" the change after backlash. Press reports (The New Stack, 2026-10) say third-party models now cost extra under the SpaceX Super Intelligence (Grok) and X subscription bundles, and Teams starts at $30 per user. Watch how a multi-model tool prices rival models once its owner sells a competing one. ([Clarifying our pricing](https://cursor.com/blog/june-2025-pricing), [current pricing redirect](https://grok.com/pricing))
- **Neutrality vs. first-party models.** The homepage still offers "every cutting-edge model from OpenAI, Anthropic, Gemini, SpaceXAI, and Cursor". Press reports at least one supplier (OpenAI) signalling an exit. Interpretation: a key metric to challenge is model mix, meaning what share of tokens goes to first-party Grok versus rival models after the rebrand. ([homepage](https://cursor.com/))
- **Moving up the workflow through acquisitions.** Cursor bought Supermaven (autocomplete, 2024-11), Graphite (code review, 2025-12) and Firetiger (2026-08-13). Each one extends the product from writing code into reviewing and operating it. ([Graphite](https://cursor.com/blog/graphite), [Firetiger](https://cursor.com/blog/firetiger))
- **Security as a trust tax.** An extension-marketplace malware notice (2026-10-29) and a security-incident update (2026-11-13) show the cost of running an editor with an open extension ecosystem plus autonomous agents. ([incident update](https://cursor.com/blog/security-incident-update))

## Decisions worth studying (last ~24 months)
- **2025-06-06: Series C, $900M at $9.9B.** Cursor reported more than $500M in ARR and use at over half the Fortune 500. ([source](https://cursor.com/blog/series-c))
- **2025-07-04: "Clarifying our pricing".** Cursor walked back confusion over its move to usage-based Pro pricing. ([source](https://cursor.com/blog/june-2025-pricing))
- **2025-10-29: Cursor 2.0 and Composer, its first in-house frontier coding model.** ([source](https://cursor.com/blog/2-0))
- **2025-11-13: Series D, $2.3B at $29.3B post-money,** with NVIDIA and Google as new investors. Cursor said it had passed $1B in annualized revenue. ([source](https://cursor.com/blog/series-d))
- **2026-04-21: Training partnership with SpaceX on the Colossus cluster.** Cursor said its training was "bottlenecked by compute." Press reports describe the deal as giving SpaceX an option to acquire, with a reported $10B alternative payment. ([source](https://cursor.com/blog/spacex-model-training))
- **2026-06-16: Merger agreement signed; 2026-08-14: acquisition closed.** Cursor's own post: "We will have access to the largest fleet of GPUs in the world… we can provide customers with more capable models at lower cost." ([SpaceX 8-K, merger agreement](https://www.sec.gov/Archives/edgar/data/1181412/000162828026043411/spaceexplorationtechnologi.htm), [Cursor post](https://cursor.com/blog/joining-spacex), [closing 8-K](https://www.sec.gov/Archives/edgar/data/1181412/000162828026056945/spcx-20260814.htm))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (product, research, company) | https://cursor.com/blog | https://cursor.com/atom.xml exists but is **stale** (last updated 2024); none current | free; iframe blocked (CSP frame-ancestors 'self' cursor.com *.cursor.com); company-owned images, brand assets at https://cursor.com/brand |
| Research posts | https://cursor.com/blog/topic/research | none found | free; iframe blocked (same CSP) |
| Changelog | https://cursor.com/changelog | https://cursor.com/changelog/rss.xml | free; iframe blocked (same CSP); feed is current (Dec 2026) |
| Docs | https://docs.grok.com/build | none found | cursor.com/docs now redirects here; iframe blocked (CSP frame-ancestors 'none') |
| Pricing | https://grok.com/pricing | n/a | cursor.com/pricing redirects here (SpaceX Super Intelligence); iframe blocked (XFO DENY) |
| Parent filings (SEC) | https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001181412&type=8-K | https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001181412&type=8-K&output=atom | free; sec.gov returns 403 to browser-like scripts, so send a declared contact User-Agent (verified 200 that way); public-domain filings |
| Merger / closing 8-Ks | https://www.sec.gov/Archives/edgar/data/1181412/000162828026056945/spcx-20260814.htm | see above | free; primary record of the acquisition |
| Parent newsroom (SpaceX Super Intelligence) | https://spacexsi.com/news/xai-joins-spacex | none found | no Cursor-specific post found on spacexsi.com/news as of 2026-12-06 |
| Funding announcements (pre-acquisition) | https://cursor.com/blog/series-d | see blog | free; iframe blocked. Series C: https://cursor.com/blog/series-c |
| Security / trust | https://cursor.com/security | none found | free; iframe blocked |

## Independent coverage to watch
- Sacra, "Why SpaceX bought Cursor": https://sacra.com/research/why-spacex-bought-cursor/ (partly paywalled)
- Contrary Research, "The case for Cursor's acquisition": https://research.contrary.com/report/the-case-for-cursors-acquisition
- Tomasz Tunguz on the $10B call-option structure: https://tomtunguz.com/spacex-cursor-10b-call-option
- The Next Web on the Grok Build rename: https://thenextweb.com/news/grok-build-cursor-rename-spacexsi-agents-window ; The New Stack on post-acquisition pricing: https://thenewstack.io/x-subscription-cursor-pricing/ (403 to curl; verified via search)
