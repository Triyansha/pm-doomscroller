---
slug: anthropic
name: Anthropic
status: public
ticker: NASDAQ: ANT
domain: anthropic.com
logo: simple-icons:anthropic
sectors: [ai-lab, models, api, developer-tools]
---
# Anthropic

**Mission:** "Our mission is the responsible development and maintenance of advanced AI for the long-term benefit of humanity." ([source](https://www.anthropic.com/company))

**Current status (as of 2026-12-06):** Anthropic, PBC listed on the **Nasdaq Global Select Market as "ANT" on 2026-11-19** at $83 per share. The IPO raised about $93.5B gross (about $91.6B to Anthropic), and a concurrent private placement raised another about $26.0B ([IPO close](https://www.anthropic.com/news/ipo-close)). Anthropic is a public benefit corporation with a Long-Term Benefit Trust. It has no 10-K or quarterly earnings yet. The final prospectus (424B4, 2026-11-19) is the richest financial source.

## Why it matters to a PM
- **Same model, two products, split by safeguards.** Claude **Fable** and Claude **Mythos** are "the same underlying model". Fable ships to everyone with cyber and biology classifiers. Mythos removes those safeguards and is available only to vetted organizations through the Cyber and Life Sciences Verification Programs. Blocked Fable queries fall back to an older model (Opus 4.8 or Opus 5). Interpretation: routing to a fallback model lets one model serve two risk tiers, at the cost of false positives on benign requests. ([Fable 5.2 / Mythos 5.2](https://www.anthropic.com/claude-fable-and-mythos-5-2), [Fable 5 / Mythos 5](https://www.anthropic.com/news/claude-fable-5-mythos-5))
- **Frontier models are metered separately from subscriptions.** Fable 5 was included in subscription plans only for a launch window, after which it required usage credits "until capacity allows". Claude Code rate limits are adjusted publicly as compute comes online. ([Fable 5](https://www.anthropic.com/news/claude-fable-5-mythos-5), [higher limits](https://www.anthropic.com/news/higher-limits-spacex))
- **Safety policy has a direct cost to customers.** Business traffic on Mythos-class models requires 30-day data retention for safety monitoring. Zero data retention is offered only to eligible Enterprise customers. The Responsible Scaling Policy v3 adds public Risk Reports every 3 to 6 months. ([RSP v3](https://www.anthropic.com/news/responsible-scaling-policy-v3))
- **Distribution runs through every major cloud.** Claude is sold on AWS, Google Cloud and Microsoft Foundry as well as Anthropic's own platform. Compute is multi-sourced from Amazon, Google/Broadcom TPUs, Microsoft/NVIDIA and even SpaceX's Colossus 1. ([source](https://www.anthropic.com/news/higher-limits-spacex))
- **Coding is the revenue wedge.** At the Series G, Anthropic disclosed a $14B revenue run-rate, with Claude Code alone above $2.5B. By early May 2026 the total run-rate was above $47B. ([Series G](https://www.anthropic.com/news/anthropic-raises-30-billion-series-g-funding-380-billion-post-money-valuation), [Series H](https://www.anthropic.com/news/series-h))

## Decisions worth studying (last ~24 months)
- **2026-02-12: $30B Series G at a $380B post-money valuation,** led by GIC and Coatue, with revenue run-rate disclosed alongside it. ([source](https://www.anthropic.com/news/anthropic-raises-30-billion-series-g-funding-380-billion-post-money-valuation))
- **2026-02-24: Responsible Scaling Policy v3.0.** It separates Anthropic's own commitments from industry recommendations, adds a Frontier Safety Roadmap and Risk Reports, and admits that capability thresholds "proved ambiguous". ([source](https://www.anthropic.com/news/responsible-scaling-policy-v3))
- **2026-05-06: All of SpaceX's Colossus 1 capacity (more than 300 MW) leased, and Claude Code 5-hour limits doubled the same day.** This is a direct example of new compute turning into user-facing limits. ([source](https://www.anthropic.com/news/higher-limits-spacex))
- **2026-06-09 to 2026-07-01: Fable 5 / Mythos 5 launch, suspension and restoration.** The models launched 2026-06-09. A US export-control directive on 2026-06-12 forced Anthropic to disable both models for all users, because it could not verify nationality in real time. Anthropic shipped a new classifier, and access returned on 2026-07-01. ([launch](https://www.anthropic.com/news/claude-fable-5-mythos-5), [suspension](https://www.anthropic.com/news/fable-mythos-access), [redeploy](https://www.anthropic.com/news/redeploying-fable-5))
- **2026-05-28: $65B Series H at a $965B post-money valuation.** ([source](https://www.anthropic.com/news/series-h))
- **2026-10-26 to 2026-11-20: S-1, roadshow, pricing at $83, then close.** The underwriters exercised their full option of 147M extra shares. Interpretation: Anthropic chose public markets to fund compute at a scale no private round could match. ([S-1](https://www.anthropic.com/news/s1-sec), [pricing](https://www.anthropic.com/news/anthropic-prices-initial-public-offering), [close](https://www.anthropic.com/news/ipo-close), [424B4](https://www.sec.gov/Archives/edgar/data/2130357/000162828026074944/0001628280-26-074944-index.htm))
- **2026-11-09: Fable 5.2 priced at $8/$40 per 1M input/output tokens, down from Fable 5's $10/$50.** Mythos 5.2 stays gated. ([source](https://www.anthropic.com/claude-fable-and-mythos-5-2))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| News / announcements | https://www.anthropic.com/news | none found (/rss.xml, /feed, /news/rss.xml all 404) | free; iframe blocked (XFO SAMEORIGIN; CSP frame-ancestors 'self'); company-owned images, press kit (zip) at https://www.anthropic.com/press-kit |
| Engineering blog | https://www.anthropic.com/engineering | none found | free; iframe blocked (XFO SAMEORIGIN; CSP frame-ancestors 'self') |
| Research | https://www.anthropic.com/research | none found | free; iframe blocked (same headers) |
| Product articles (claude.com) | https://claude.com/resources/articles | https://claude.com/resources/articles/rss.xml | free; iframe blocked (XFO SAMEORIGIN); claude.com/blog redirects here |
| API release notes | https://platform.claude.com/docs/en/release-notes/overview | https://platform.claude.com/docs/en/release-notes/feed.xml | free; iframe blocked (XFO SAMEORIGIN; CSP frame-ancestors 'self') |
| Pricing (plans) | https://claude.com/pricing | n/a | free; iframe blocked (XFO SAMEORIGIN) |
| Pricing (API) | https://platform.claude.com/docs/en/about-claude/pricing | n/a | free; iframe blocked (XFO SAMEORIGIN) |
| System cards | https://www.anthropic.com/system-cards | none found | free; iframe blocked |
| Responsible Scaling Policy | https://www.anthropic.com/responsible-scaling-policy | n/a | free; iframe blocked; v3 explainer at https://www.anthropic.com/news/responsible-scaling-policy-v3 |
| Transparency hub | https://www.anthropic.com/transparency | n/a | free; iframe blocked |
| Usage / economic data | https://www.anthropic.com/economic-index | n/a | free; iframe blocked |
| SEC filings (S-1, 424B4, 8-K) | https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0002130357&type=&dateb=&owner=include&count=40 | https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0002130357&type=&dateb=&owner=include&count=40&output=atom | free, public-domain filings; sec.gov needs a declared User-Agent for scripts; iframe blocked (XFO SAMEORIGIN). No dedicated IR site found (investors./ir.anthropic.com do not resolve); no 10-K yet |

## Independent coverage to watch
- Aswath Damodaran, "The Anthropic prospectus arrives" (2026-10-28; valuation teardown of the S-1, free): https://aswathdamodaran.blogspot.com/2026/10/the-anthropic-prospectus-arrives-ipo.html
- SemiAnalysis, "Anthropic 3Q26: profit over $1B..." (partly paywalled): https://newsletter.semianalysis.com/p/anthropic-3q26-profit-over-1b-the
- TechCrunch, on the government dropping restrictions on Mythos and Fable (2026-06-30, free): https://techcrunch.com/2026/06/30/trump-drops-restrictions-on-anthropics-mythos-and-fable-models/
