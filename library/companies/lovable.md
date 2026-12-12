---
slug: lovable
name: Lovable
status: private
ticker:
domain: lovable.dev
logo: none  # not in Simple Icons 13.21.0
sectors: [ai-coding, app-builder, no-code, agents, developer-tools]
---
# Lovable

**Mission:** "to create a world where the people closest to a problem have the power to solve it." ([source](https://lovable.dev/blog/series-c))

The earlier framing, from the 2025 Series A post: "Less than 1% of the global population can code. Our mission is to empower the remaining 99% to build, iterate, and launch production-grade software by just talking to AI." ([Series A](https://lovable.dev/blog/200m-series-a-fundraise))

## Why it matters to a PM
- **The fastest revenue ramp on record, with a tiny team.** Lovable says it passed $100M ARR on 2025-07-23, "in just 8 months since our first $1M". It told TechCrunch it crossed $400M ARR in February 2026 with 146 full-time employees, then $500M annualized in June 2026. All of these figures are self-reported and unaudited. ([$100M post](https://lovable.dev/blog/agent), [TechCrunch, 2026-03-11](https://techcrunch.com/2026/03/11/lovable-says-it-added-100m-in-revenue-last-month-alone-with-just-146-employees/) (secondary), [TechCrunch, 2026-06-09](https://techcrunch.com/2026/06/09/lovable-says-it-has-hit-500m-in-annualized-revenue-with-1-million-new-projects-a-week/) (secondary))
- **The user is not an engineer.** Lovable sells to "builders": the PM, marketer or ops person with an idea stuck in an engineering backlog. It reports 70 million projects, 1.2 million more each week, and over 1 billion monthly visits to apps built on it (2026-11). Interpretation: the job it does is replacing the request to engineering, not replacing the engineer. ([Series B](https://lovable.dev/blog/series-b), [two years of Lovable](https://lovable.dev/blog/two-years-of-lovable))
- **The product keeps moving down the funnel of a small business.** After building, Lovable added hosting and AI (Lovable Cloud, 2025-09), payments (2026-04), search discoverability (2026-05), and ad campaigns on Google and Meta run from the same chat (2026-10). Interpretation: the bet is that the app builder becomes the place a small business runs, not just where it starts. ([Lovable Cloud](https://lovable.dev/blog/lovable-cloud), [growth tools](https://lovable.dev/blog/introducing-growth-tools))
- **Security is the cost of letting non-engineers ship.** A regression exposed public projects' chat history and source code from 2026-02-03 to 2026-04-20; earlier researcher reports were closed without escalation. Lovable's response made old public projects private and changed bug-bounty triage. It has since shipped a security view, pentesting with Aikido, and AIUC-1 certification. ([incident response](https://lovable.dev/blog/our-response-to-the-april-2026-incident), [AIUC-1](https://lovable.dev/blog/aiuc-1))
- **Credit pricing that covers building and running.** In June 2026 Lovable merged its build credits and its separate Cloud and AI balance into one credit balance, with spend shown by member, project and model. Plan prices did not change. Compare this with per-seat pricing in classic dev tools. ([billing change](https://lovable.dev/blog/simplifying-billing))

## Decisions worth studying (last ~24 months)
- **2025-07-17: $200M Series A at $1.8B, led by Accel,** eight months after launch. ([source](https://lovable.dev/blog/200m-series-a-fundraise))
- **2025-07-23: Passed $100M ARR and made Lovable Agent the default.** The agent explores the codebase and fixes issues without step-by-step prompting. ([source](https://lovable.dev/blog/agent))
- **2025-09-29: Launched Lovable Cloud and AI,** so apps get a backend and AI calls without a separate provider account. ([source](https://lovable.dev/blog/lovable-cloud))
- **2025-12-18: $330M Series B at $6.6B, led by CapitalG and Menlo Ventures' Anthology fund,** with NVIDIA, Salesforce, Databricks, Atlassian and HubSpot venture arms joining. ([source](https://lovable.dev/blog/series-b))
- **2026-04-22: Public response to the April 2026 data-exposure incident.** Historic public projects were made private and HackerOne triage was restructured. ([source](https://lovable.dev/blog/our-response-to-the-april-2026-incident))
- **2026-06-13: One credit balance for building and running apps.** ([source](https://lovable.dev/blog/simplifying-billing))
- **2026-08-12: $400M Series C at $13.3B, led by Menlo Ventures and the Scaleup Europe Fund (EQT).** Lovable gave no ARR figure in the post; it reported 60M+ projects and 900M+ monthly visits to its apps, and plans to grow to about 450 staff. ([source](https://lovable.dev/blog/series-c))
- **2026-09: Partner Program (09-09) and free chat (09-24).** Chatting with Lovable before building became free, a top-of-funnel change. ([Partner Program](https://lovable.dev/blog/introducing-lovable-partner-program), [chat for free](https://lovable.dev/blog/chat-for-free))
- **2026-10-14: Growth tools.** Lovable now plans and launches ads on Google, YouTube, Facebook and Instagram, with user approval before any spend. ([source](https://lovable.dev/blog/introducing-growth-tools))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (announcements, engineering, customer stories in one stream) | https://lovable.dev/blog | https://lovable.dev/blog/rss.xml | free; iframe blocked (XFO DENY; CSP frame-ancestors 'none'); company-owned images, reuse needs permission. Feed mixes in SEO guides and customer stories |
| Engineering deep dives | https://lovable.dev/blog/how-we-built-lovable-and-why-we-keep-rebuilding-it | via blog/rss.xml | free; iframe blocked. Also [Lovable Realtime](https://lovable.dev/blog/lovable-realtime-service) and [routing tokens](https://lovable.dev/blog/routing-billions-of-tokens-per-minute) |
| Changelog / docs | https://docs.lovable.dev/changelog | https://docs.lovable.dev/changelog/rss.xml | free; iframe blocked (XFO DENY; Mintlify CSP) |
| Pricing | https://lovable.dev/pricing | n/a | free; iframe blocked (DENY) |
| Funding announcements | https://lovable.dev/blog/series-c | via blog/rss.xml | free; Series B: https://lovable.dev/blog/series-b; Series A: https://lovable.dev/blog/200m-series-a-fundraise |
| Official usage disclosure | https://lovable.dev/blog/two-years-of-lovable | via blog/rss.xml | free (projects, weekly builds, monthly visits; no company ARR) |
| Incident postmortem | https://lovable.dev/blog/our-response-to-the-april-2026-incident | via blog/rss.xml | free. Earlier: [outage 2025-11-28](https://lovable.dev/blog/outage-nov-28) |
| Security / trust | https://lovable.dev/blog/find-it-fix-it-ship-it | via blog/rss.xml | free; iframe blocked |

## Independent coverage to watch
- TechCrunch, "Lovable says it added $100M in revenue last month alone with just 146 employees" (2026-03-11): https://techcrunch.com/2026/03/11/lovable-says-it-added-100m-in-revenue-last-month-alone-with-just-146-employees/ (free)
- TechCrunch, "Lovable says it has hit $500M in annualized revenue" (2026-06-09): https://techcrunch.com/2026/06/09/lovable-says-it-has-hit-500m-in-annualized-revenue-with-1-million-new-projects-a-week/ (free)
- Lenny's Podcast, "Building Lovable: $10M ARR in 60 days with 15 people" (Anton Osika, 2025-03-09): https://www.lennysnewsletter.com/p/building-lovable-anton-osika (episode free; some newsletter posts paywalled)
- Sacra company page, with revenue estimates (partly paywalled): https://sacra.com/c/lovable/
