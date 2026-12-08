---
slug: databricks
name: Databricks
status: private
ticker:
domain: databricks.com
logo: simple-icons:databricks
sectors: [data-platform, analytics, ai-infrastructure, enterprise-saas]
---
# Databricks
**Mission:** "Databricks is on a mission to simplify and democratize data and AI, helping data and AI teams solve the world's toughest problems." ([source](https://www.databricks.com/company/about-us))

> Status check (2026-12-06): Databricks is still **private**. Its latest official round was **$5B at a $190B valuation**, announced 2026-08-13 with a revenue run-rate above $7B. CEO Ali Ghodsi has reportedly said 2026 is a bad year to IPO, which points to 2027 at the earliest. That comes from press reports; there is no S-1.

## Why it matters to a PM
- **Disclosing like a public company while private.** Each funding press release reports run-rate, growth, product-line run-rates (Lakebase >$100M, the Databricks SQL warehouse >$1.5B), free cash flow and the count of $1M+ customers. It is a model for building credibility with investors without the obligations of a listing.
- **Adding product lines by acquisition.** Neon became Lakebase (Postgres for agents), Panther became Lakewatch (security lakehouse/SIEM) and Row Zero added spreadsheets to Genie. Each acquisition becomes a named product line that consumes the same governed data (Unity Catalog).
- **Consumption pricing (DBUs) as the engine.** Pricing is pay-per-use compute, so agent workloads (Agent Bricks, Genie) turn straight into revenue. The tension: making Genie cheaper per query can lower revenue unless usage grows faster.
- **Governance as the wedge.** Unity Catalog and Unity AI Gateway (model routing that now covers Claude Code, Codex and GitHub Copilot) position Databricks as the control plane for enterprise AI, not one more model vendor.

## Decisions worth studying (last ~24 months)
- **2025-05-14: Agreed to acquire Neon** (serverless Postgres). Neon later became Lakebase ([press release](https://www.databricks.com/company/newsroom/press-releases/databricks-agrees-acquire-neon-help-developers-deliver-ai-systems); [Lakebase](https://www.databricks.com/product/lakebase)).
- **2025-06-11: Launched Agent Bricks**, which auto-optimizes agents on a customer's own data ([press release](https://www.databricks.com/company/newsroom/press-releases/databricks-launches-agent-bricks-new-approach-building-ai-agents)).
- **2025-12-16: Series L of more than $4B at $134B** while reporting a run-rate above $4.8B growing more than 55% ([press release](https://www.databricks.com/company/newsroom/press-releases/databricks-surpasses-4-8b-revenue-run-rate-growing-55-year-over-year)).
- **2026-06-16: Agreed to acquire Panther** (AI SOC), announced at Data + AI Summit to expand the "security lakehouse" category ([press release](https://www.databricks.com/company/newsroom/press-releases/databricks-agrees-acquire-panther-further-establishing-security); [completion](https://www.databricks.com/blog/databricks-completes-acquisition-panther-accelerating-security-lakehouse-era)).
- **2026-08-13: Raised $5B at $190B**, led by Coatue, with a run-rate above $7B and growth above 80% Y/Y ([press release](https://www.databricks.com/company/newsroom/press-releases/databricks-grows-80-yoy-surpasses-7b-revenue-run-rate-scales)).
- **2026-09-24: Acquired Row Zero**, adding governed spreadsheets to Genie ([press release](https://www.databricks.com/company/newsroom/press-releases/databricks-acquires-row-zero-bringing-live-governed-spreadsheets)). Interpretation: Databricks is chasing business users, not just data teams.

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (product + engineering) | https://www.databricks.com/blog | https://www.databricks.com/feed | Free. iframe blocked (XFO DENY) |
| Engineering blog | https://www.databricks.com/blog/category/engineering | Not found separately (use /feed) | Free. iframe blocked (XFO DENY) |
| Research | https://www.databricks.com/research | Not found | Free. iframe blocked (XFO DENY) |
| Newsroom / press releases (funding, revenue) | https://www.databricks.com/company/newsroom | Not found (/feed/newsroom returns 404) | Free. iframe blocked (XFO DENY). The page is client-rendered, so scrape individual press releases. Brand assets: https://brand.databricks.com/ |
| Release notes | https://docs.databricks.com/aws/en/release-notes/ | https://docs.databricks.com/aws/en/feed.xml | Free. iframe blocked for third parties (CSP frame-ancestors 'self' docs.databricks.com). Very high volume (several items a day) |
| Pricing | https://www.databricks.com/product/pricing | n/a | Free. iframe blocked (XFO DENY) |
| Data + AI Summit 2026 (official preview) | https://www.databricks.com/company/newsroom/press-releases/databricks-announces-2026-data-ai-summit-keynote-lineup-and | n/a | Free |

## Independent coverage to watch
- TechCrunch, [Databricks hits $188B valuation, extending its run as AI's favorite second act](https://techcrunch.com/2026/07/17/databricks-hits-188b-valuation-extending-its-run-as-ais-favorite-second-act/) (2026-07-17). Free. XFO SAMEORIGIN.
- TechCrunch, [Databricks buys Row Zero and is scouting for more startups to acquire](https://techcrunch.com/2026/09/24/databricks-buys-row-zero-and-is-scouting-for-more-startups-to-acquire/) (2026-09-24). Free.
- The Next Web, [Databricks CEO calls 2026 a terrible year to go public](https://thenextweb.com/news/databricks-ceo-calls-2026-a-terrible-year-to-go-public-as-spacex-anthropic-and-openai-prepare-to-absorb-200-billion-in-ipo-capital). Free.
- Sacra, [Databricks company page](https://sacra.com/c/databricks/). Partly paywalled.
