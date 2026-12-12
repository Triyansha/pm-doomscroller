---
slug: granola
name: Granola
status: private
ticker:
domain: granola.ai
logo: none  # not in Simple Icons 13.21.0
sectors: [productivity, ai-apps, meetings, enterprise-ai]
---
# Granola

**Mission:** "We want to make it easy to put your company's context to work for you." ([source](https://www.granola.ai/blog/series-c))

The Series A post (2024-10-23) framed the product belief as "if you think your judgment is valuable, you should not outsource that judgment to AI." ([Series A](https://www.granola.ai/blog/series-a))

## Why it matters to a PM
- **Escaping a commodity feature.** Interpretation: AI meeting summaries are now built into the big video-call platforms (Granola itself writes about Microsoft Copilot notes), so a standalone notetaker needs another reason to exist. Granola's Series C (2026-03-25) repositioned it from notetaker to "company context": Spaces for team notes, personal and enterprise APIs, and an MCP server so Claude, ChatGPT and Cursor can query meeting notes. The agent brief (2026-11-11) writes a daily summary for other agents to read. Interpretation: when the core feature is free elsewhere, become the data source other tools depend on. ([Series C](https://www.granola.ai/blog/series-c), [agent brief](https://www.granola.ai/blog/introducing-your-agent-brief))
- **A deliberate no-bot design.** Granola captures device audio instead of sending a bot into the call, and says it does not record or retain audio. The trade-off is that other participants can't see it, so it added an automatic chat message, a video watermark and consent prompts. This is a UX choice with privacy and consent costs a PM has to design around. ([why no bot](https://www.granola.ai/blog/why-granola-doesnt-use-a-bot))
- **Bottom-up adoption turned into team sales.** Granola started as a single-user Mac app. Its pricing now runs from Basic ($0, 30 days of history) to Business ($14/user/month) and Enterprise (from $35/user/month, with SSO, SCIM, an audit API, HIPAA workspaces and retention controls). Every active member of a workspace counts as a paid seat. ([pricing](https://www.granola.ai/pricing))
- **Retention as the early proof point.** At the Series A it reported weekly users up 6x since launch, half of users still active 10 weeks after trying it, and retained users averaging 6 meetings a week (company-stated). ([Series A](https://www.granola.ai/blog/series-a))
- **Watch the content strategy.** The blog feed is dominated by SEO and comparison posts (templates, "how to dictate in Word", pricing comparisons). Interpretation: content-led acquisition is part of the go-to-market, and the product news is a minority of what it publishes. ([blog](https://www.granola.ai/blog))

## Decisions worth studying (last ~24 months)
- **2024-10-23: $20M Series A led by Spark Capital.** ([source](https://www.granola.ai/blog/series-a))
- **2025-05-14: $43M Series B at a $250M valuation, led by NFDG,** alongside a launch of collaborative team features. ([source](https://techcrunch.com/2025/05/14/ai-note-taking-app-granola-raises-43m-at-250m-valuation-launches-collaborative-features) (secondary))
- **2025-09-30: Recipes in a rebuilt Granola Chat,** saved expert prompts that run over your meeting notes. ([source](https://www.granola.ai/blog/say-hello-to-recipes))
- **2026-03-25: $125M Series C at $1.5B, led by Index Ventures,** with Spaces, personal and enterprise APIs, an updated MCP and admin dashboards. The company told TechCrunch it changed how it stores data for AI workflows, which broke some existing agent workflows. ([source](https://www.granola.ai/blog/series-c), [TechCrunch](https://techcrunch.com/2026/03/25/granola-raises-125m-hits-1-5b-valuation-as-it-expands-from-meeting-notetaker-to-enterprise-ai-app/) (secondary))
- **2026-06-01: Published its case for not using a meeting bot.** ([source](https://www.granola.ai/blog/why-granola-doesnt-use-a-bot))
- **2026-11-11: Introduced the agent brief,** a daily summary written from your meetings for Claude, ChatGPT and other agents. ([source](https://www.granola.ai/blog/introducing-your-agent-brief))

Revenue: Granola has not published revenue or user counts since the Series A. The $1.5B valuation was disclosed by the company to TechCrunch (2026-03-25).

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (product, company, plus many SEO guides) | https://www.granola.ai/blog | https://www.granola.ai/rss (verified 2026-12-12; newest item 2026-12-11; mostly SEO posts, so filter) | free; iframe blocked (XFO SAMEORIGIN); company-owned images, reuse needs permission |
| Product updates / changelog | https://www.granola.ai/updates | via /rss (some /updates items appear in it); /updates/rss 404 | free; iframe blocked (SAMEORIGIN) |
| Docs / API | https://docs.granola.ai | none found | free; iframe blocked (XFO DENY; Mintlify) |
| Funding announcement (Series C) | https://www.granola.ai/blog/series-c | via /rss | free. Series A: https://www.granola.ai/blog/series-a |
| Pricing | https://www.granola.ai/pricing | n/a | free |
| Product philosophy: no meeting bot | https://www.granola.ai/blog/why-granola-doesnt-use-a-bot | via /rss | free |
| MCP connector | https://www.granola.ai/blog/granola-mcp-claude-chatgpt-cursor | via /rss | free |
| About | https://www.granola.ai/about | n/a | free; London-based |

## Independent coverage to watch
- TechCrunch on the Series C (2026-03-25): https://techcrunch.com/2026/03/25/granola-raises-125m-hits-1-5b-valuation-as-it-expands-from-meeting-notetaker-to-enterprise-ai-app/ (free)
- TechCrunch on the Series B (2025-05-14): https://techcrunch.com/2025/05/14/ai-note-taking-app-granola-raises-43m-at-250m-valuation-launches-collaborative-features (free)
- The Next Web on the Series C and the enterprise-context pivot (2026-03-25): https://thenextweb.com/news/granola-series-c-meeting-ai-enterprise-context (free)
