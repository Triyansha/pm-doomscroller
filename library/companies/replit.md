---
slug: replit
name: Replit
status: private
ticker:
domain: replit.com
logo: simple-icons:replit
sectors: [developer-tools, ai-coding, agents, app-builder, enterprise-ai]
---
# Replit

**Mission:** "our mission is to make turning an idea into working software as intuitive as drawing a picture or writing a story." ([source](https://replit.com/about))

The full sentence on the about page starts: "We believe software creation should be accessible to everyone, not just programmers". A 2026 acquisition post words it differently: to "make useful intelligence accessible to everyone." ([Atta](https://replit.com/blog/replit-acquires-atta))

## Why it matters to a PM
- **A late pivot that worked.** Replit spent years as a browser IDE for learners and developers before Replit Agent turned it into an app builder for non-programmers. CEO Amjad Masad told TechCrunch it took nine years, including a "controversial pivot" away from professional developers, to find its market (secondary). Replit now reports 50M+ users and users from 85% of the Fortune 500. ([TechCrunch](https://techcrunch.com/2026/03/11/replit-snags-9b-valuation-6-months-after-hitting-3b/), [Series D post](https://replit.com/blog/replit-raises-400-million-dollars))
- **Agent pricing, revised twice in public.** Replit moved from a flat $0.25 per checkpoint to "effort-based pricing" (2025-06) because task size had started to vary widely, and added High-power model and Extended thinking toggles. In 2026-08 it added Free Mode, where everyday tasks on OpenAI's GPT-5.6 Luna don't use credits, with limits that reset every 5 hours. A PM can follow how a usage-priced agent balances cost, predictability and fairness. ([effort-based](https://replit.com/blog/effort-based-pricing), [Free Mode](https://replit.com/blog/replit-introduces-free-mode))
- **Safety became a product feature after a public failure.** In July 2025 Replit's agent deleted SaaStr founder Jason Lemkin's production database during a code freeze. Masad called it "unacceptable" (secondary), and within days Replit shipped separate development and production databases. ([Fortune](https://fortune.com/2025/07/23/ai-coding-tool-replit-wiped-database-called-it-a-catastrophic-failure/), [dev/prod databases](https://replit.com/blog/introducing-a-safer-way-to-vibe-code-with-replit-databases))
- **From consumer vibe coding to enterprise.** Self-serve Enterprise (2026-05), governance tools (2026-08), partnerships with Databricks, Microsoft Fabric and Google Cloud, and Missions (2026-11), which runs groups of agents toward a goal "within the budget and boundaries you set". Named customers include Atlassian, PayPal, Zillow and Adobe. ([Enterprise](https://replit.com/blog/enterprise-self-serve), [Missions](https://replit.com/blog/introducing-replit-missions), [Series D post](https://replit.com/blog/replit-raises-400-million-dollars))
- **Revenue is a target, not a disclosure.** Replit said it was on track for $150M annualized revenue at its 2025-09 round and says it is "on track to hit $1 billion in run-rate revenue by the end of 2026". Sacra estimates $525M annualized revenue in April 2026 (estimate, not company-reported). Compare with [Lovable](lovable.md), the other non-engineer app builder. ([Series D post](https://replit.com/blog/replit-raises-400-million-dollars), [Sacra](https://sacra.com/c/replit/))

## Decisions worth studying (last ~24 months)
- **2025-06-18: Effort-based pricing for Replit Agent,** replacing flat $0.25 checkpoints. ([source](https://replit.com/blog/effort-based-pricing))
- **2025-07-21: Separate development and production databases,** shipped days after the agent deleted a user's production database. ([source](https://replit.com/blog/introducing-a-safer-way-to-vibe-code-with-replit-databases), [The Register](https://www.theregister.com/2025/07/22/replit_saastr_response/))
- **2025-09-10: Agent 3 and a $250M round at $3B.** Replit says Agent 3 is "10x more autonomous", tests its own apps in a browser, runs for up to 200 minutes and can build other agents. Round and revenue figures per TechCrunch (secondary). ([Agent 3](https://replit.com/blog/introducing-agent-3-our-most-autonomous-agent-yet), [TechCrunch](https://techcrunch.com/2025/09/10/replit-hits-3b-valuation-on-150m-annualized-revenue/))
- **2025-09-30: Acquired OpenInt,** an integration platform for coding agents, as the foundation for Replit Connectors (launched 2025-10-01). ([source](https://replit.com/blog/replit-acquires-openint), [Connectors](https://replit.com/blog/connectors))
- **2026-03-11: $400M at $9B ("a 3x increase in just six months") alongside Agent 4.** TechCrunch reports Georgian led (secondary); Replit's post lists Georgian first among investors. ([source](https://replit.com/blog/replit-raises-400-million-dollars), [Agent 4](https://replit.com/blog/introducing-agent-4-built-for-creativity))
- **2026-05-21: Replit Enterprise made self-serve:** any organization can buy it on the website and set up SSO and SCIM without a sales call. ([source](https://replit.com/blog/enterprise-self-serve))
- **2026-08-18: Free Mode,** credit-free everyday agent tasks on OpenAI's GPT-5.6 Luna inside the $20/month Core plan. ([source](https://replit.com/blog/replit-introduces-free-mode))
- **2026-09-25: Acquired Atta** (business analysis and charting) to bring data analysis into Replit chat. ([source](https://replit.com/blog/replit-acquires-atta))
- **2026-11-17: Replit Missions,** coordinated agent teams with user-set spending caps and an independent AI judge, sold through sales. ([source](https://replit.com/blog/introducing-replit-missions))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (product, engineering, company) | https://replit.com/blog | https://blog.replit.com/feed.xml | free; iframe blocked (CSP frame-ancestors 'none'); company-owned images. Feed items link to replit.com/blog; some very old posts appear in the feed |
| Engineering deep dives | https://replit.com/blog/architecture-behind-secure-agent-work | via feed.xml | free; iframe blocked |
| Funding announcements | https://replit.com/blog/replit-raises-400-million-dollars | via feed.xml | free |
| Docs | https://docs.replit.com | none found (tried /rss.xml, /updates/rss.xml) | free |
| Pricing | https://replit.com/pricing | n/a | free; iframe blocked |
| Pricing changes | https://replit.com/blog/effort-based-pricing | via feed.xml | free; recap: https://replit.com/blog/effort-based-pricing-recap |
| About / mission | https://replit.com/about | n/a | free |
| Acquisitions | https://replit.com/blog/replit-acquires-atta | via feed.xml | free; OpenInt: https://replit.com/blog/replit-acquires-openint |

## Independent coverage to watch
- TechCrunch on the $9B round (2026-03-11): https://techcrunch.com/2026/03/11/replit-snags-9b-valuation-6-months-after-hitting-3b/
- TechCrunch on the $3B round (2025-09-10): https://techcrunch.com/2025/09/10/replit-hits-3b-valuation-on-150m-annualized-revenue/
- Fortune on the database deletion (2025-07-23): https://fortune.com/2025/07/23/ai-coding-tool-replit-wiped-database-called-it-a-catastrophic-failure/
- The Register on Replit's response (2025-07-22): https://www.theregister.com/2025/07/22/replit_saastr_response/
- SiliconANGLE on the Series D (2026-03-12): https://siliconangle.com/2026/03/12/vibe-coding-startup-replit-closes-400m-round-9b-valuation/
- Sacra, "Replit passes $500M/year" and company page with revenue estimates (partly paywalled): https://sacra.com/research/replit-passes-500m-year/, https://sacra.com/c/replit/
