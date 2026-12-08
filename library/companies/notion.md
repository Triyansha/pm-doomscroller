---
slug: notion
name: Notion
status: private
ticker:
domain: notion.com
logo: simple-icons:notion
sectors: [productivity, collaboration, saas, ai-agents]
---
# Notion
**Mission:** "we are a tool company, and we exist to help our customers do their life's work." ([source](https://www.notion.com/careers))
<!-- Notion does not publish a formal one-line mission. This wording comes from its careers page under the value "Customer in every room". The About page is an essay that ends "We want to break away from today's tools—and bring back some of the ideas of those early pioneers." (https://www.notion.com/about) -->

> Status check (2026-12-06): Notion is still **private**. There is no S-1 on EDGAR and the company has made no IPO announcement. On 2026-06-08 Notion named its first board of directors. Press reports put the January 2026 employee tender at about $11B. That figure comes from press reports, not from Notion.

## Why it matters to a PM
- **Bundle first, meter later.** AI moved into the Business plan in 2025 (AI Meeting Notes, Enterprise Search). Custom Agents then launched free in beta and moved to usage-based "Notion credits" ($10 per 1,000 credits a month). Seat prices stayed the same ([blog](https://www.notion.com/blog/what-we-learned-during-the-custom-agents-beta)). A clean case of keeping seat pricing for the core product and metering the agents.
- **Workspace as the system of record for agents.** Notion opened up to other agents (Claude Code, Cursor, Codex) through the Developer Platform and External Agents. It did not try to own every agent itself. The bet is that context lives in Notion, so whoever runs the agent, Notion keeps the data.
- **Model choice and cost as product features.** Admins control which models agents can use (2026-09-09). Since 2026-10-19 there is an "Auto" mode advertised as "frontier results, 90% cheaper", plus bring-your-own-key (BYOK). Interpretation: Notion is passing model costs through and leaving model selection to the customer, which protects its gross margin.
- **Releases as versioned "Notion 3.x" events.** Notion bundles small features into named, numbered launches. This creates a marketing rhythm without a separate conference.

## Decisions worth studying (last ~24 months)
- **2025-05-13: Notion 2.51** added AI Meeting Notes, Enterprise Search and Research mode, and moved AI into a new Business plan ([release](https://www.notion.com/releases/2025-05-13)).
- **2025-09-18: Notion 3.0 "Agents"** gave the AI assistant the ability to take multi-step actions across the workspace ([release](https://www.notion.com/releases/2025-09-18)).
- **2026-02-24: Custom Agents** that run on schedules or triggers launched (3.3). They were free until 2026-05-04 and then billed in credits as an add-on to Business/Enterprise ([blog](https://www.notion.com/blog/introducing-custom-agents); [release](https://www.notion.com/releases/2026-02-24)).
- **2026-05-13: Notion Developer Platform (3.5).** Developers "and your coding agents" can sync any data into Notion and connect outside agents ([release](https://www.notion.com/releases/2026-05-13)).
- **2026-06-08: First board of directors** (Jonathan Chadwick, Pat Grady, Gretchen Howard, Christopher Payne, Patrick Hsu) ([Ivan Zhao, Notion blog](https://www.notion.com/blog/meet-notions-board-of-directors)). Interpretation: a standard step toward being ready for an IPO.
- **2026-10-19: "Agents, rebuilt to do more for less."** Notion rebuilt the agent harness and launched a cheaper Auto model, BYOK, an improved Notion MCP and a new credit system ([release](https://www.notion.com/releases/2026-10-19)). The follow-up on 2026-12-01 was Notion Notetaker ([release](https://www.notion.com/releases/2026-12-01)).

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (company + product) | https://www.notion.com/blog | Not found (/blog/rss.xml and /blog/feed return 404) | Free. iframe blocked for third parties (CSP frame-ancestors 'self' https://app.notion.com …). Company-owned images; no public press/brand kit found (/press and /media-kit return 404) |
| Engineering / tech blog | https://www.notion.com/blog/topic/tech | Not found | Free. iframe blocked (CSP frame-ancestors restricted to Notion domains) |
| Releases / changelog | https://www.notion.com/releases | https://www.notion.com/releases/rss.xml | Free. iframe blocked (CSP frame-ancestors). The best structured feed of Notion's product decisions |
| Developer changelog | https://developers.notion.com/page/changelog | Not found | Free. iframe blocked (XFO DENY) |
| Pricing | https://www.notion.com/pricing | n/a | Free. iframe blocked (CSP frame-ancestors) |
| Credits / Custom Agent pricing (help center) | https://www.notion.com/help/category/notion-credits | n/a | Free. /help/custom-agent-pricing now redirects here |
| Governance / company disclosures | https://www.notion.com/blog/meet-notions-board-of-directors | n/a | Free. Notion publishes no funding press releases or revenue figures. Valuation and ARR numbers come from press reports and Sacra estimates |
| About (company essay) | https://www.notion.com/about | n/a | Free. iframe blocked (CSP frame-ancestors) |

## Independent coverage to watch
- Sacra, [Notion company page](https://sacra.com/c/notion/). ARR and valuation estimates; partly paywalled. XFO SAMEORIGIN. (`sacra.com/research/notion` redirects here.)
- SaaStr, [Notion and growing into your $10B valuation](https://www.saastr.com/notion-and-growing-into-your-10b-valuation-a-masterclass-in-patience/). Free.
- TechCrunch, [Notion just turned its workspace into a hub for AI agents](https://techcrunch.com/2026/05/13/notion-just-turned-its-workspace-into-a-hub-for-ai-agents/) (2026-05-13). Free. XFO SAMEORIGIN.
