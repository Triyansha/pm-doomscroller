---
slug: vercel
name: Vercel
status: private
ticker:
domain: vercel.com
logo: simple-icons:vercel
sectors: [developer-platform, cloud, ai-infrastructure, open-source]
---
# Vercel

**Mission:** "Vercel frees the world to ship what’s next" ([source](https://vercel.com/about))

The same page adds: "Vercel is agentic infrastructure for every app and agent. We’re the platform where humans and agents build software together."

## Why it matters to a PM
- **Open source as the top of the funnel.** Next.js and the AI SDK (more than 3M weekly downloads, per the Series F post) are free. Vercel's hosted platform, AI Gateway and Sandbox are where it makes money. It's a clean example of building an ecosystem and charging for convenience at the point of deployment. ([Series F](https://vercel.com/blog/series-f))
- **Pricing that keeps getting more granular.** In 2025-09, Pro moved from fixed allowances across 20+ products to a monthly credit ($20 flexible) with free Viewer seats. Vercel estimated about 7% of teams would pay more. In 2026-06, Vercel Agent moved to token-metered pricing. In 2026-11-25, Standard builds became usage-based ($0.014 per build minute). The tension here is predictability versus fairness. ([Pro plan](https://vercel.com/blog/new-pro-pricing-plan), [Agent pricing](https://vercel.com/changelog/vercel-agent-has-updated-pricing), [builds](https://vercel.com/changelog/standard-builds-for-existing-pro-teams-have-moved-to-usage-based-billing))
- **Repositioning from "frontend cloud" to "AI Cloud".** Fluid compute (2025-02), AI Gateway GA (2025-08), and v0 moving to v0.app (2025-08) all point the same way. The 2026 launches (Workflow SDK, Sandbox, eve, Vercel Board) target agents as first-class users. ([Fluid](https://vercel.com/blog/introducing-fluid-compute), [AI Gateway GA](https://vercel.com/blog/ai-gateway-is-now-generally-available), [v0.app](https://vercel.com/blog/v0-app))
- **Publishing data as a product.** The monthly AI Gateway Production Index reports which models teams actually route to. For example, in 2026-11 "decision models take 26% of requests; Anthropic now wins new teams 2:1." Interpretation: aggregate usage data doubles as marketing and as a way to influence how people see the model market. ([index](https://vercel.com/blog/ai-gateway-production-index-november-2026))
- **Buying open-source teams.** Vercel acquired NuxtLabs (2025-07) and Better Auth (2026-07); press also reports Stakpak (2026-07). It brings popular open-source maintainers in-house to widen the framework and agent-identity surface. ([NuxtLabs](https://vercel.com/blog/nuxtlabs-joins-vercel), [Better Auth](https://vercel.com/blog/vercel-acquires-better-auth))

## Decisions worth studying (last ~24 months)
- **2025-02-04: Fluid compute.** Brings server-like concurrency to serverless functions, which cuts idle cost for AI workloads. ([source](https://vercel.com/blog/introducing-fluid-compute))
- **2025-07-08: Acquired NuxtLabs** (the team behind Nuxt), a bet on being framework-neutral beyond Next.js. ([source](https://vercel.com/blog/nuxtlabs-joins-vercel))
- **2025-08-11: Renamed v0.dev to v0.app,** repositioning it from a developer tool to an app builder for anyone. ([source](https://vercel.com/blog/v0-app))
- **2025-09-09: Credit-based Pro plan with free Viewer seats.** ([source](https://vercel.com/blog/new-pro-pricing-plan))
- **2025-09-30: $300M Series F at $9.3B, co-led by Accel and GIC ("Towards the AI Cloud").** This is the last priced round. As of 2026-12, Vercel is still private. The CEO has signalled IPO readiness (TechCrunch, 2026-04) but no filing exists. ([source](https://vercel.com/blog/series-f))
- **2026-07-07: Acquired Better Auth** to bring agent identity to Vercel Connect and eve. ([source](https://vercel.com/blog/vercel-acquires-better-auth))
- **2026-11-25: Standard builds for existing Pro teams moved to usage-based billing.** ([source](https://vercel.com/changelog/standard-builds-for-existing-pro-teams-have-moved-to-usage-based-billing))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (engineering + company + product) | https://vercel.com/blog | https://vercel.com/atom (combined blog + changelog) | free; iframe blocked (XFO DENY; CSP frame-ancestors 'self' vercel.com + Contentful); company-owned images, brand assets at https://vercel.com/geist/brands |
| Changelog | https://vercel.com/changelog | https://vercel.com/atom (`/changelog/rss.xml` redirects here) | free; iframe blocked; very high volume (several posts a day) |
| Docs | https://vercel.com/docs | none found | free; iframe blocked |
| Pricing | https://vercel.com/pricing | n/a | free; iframe blocked |
| Funding announcement | https://vercel.com/blog/series-f | via /atom | free; iframe blocked |
| Usage data disclosure | https://vercel.com/blog/ai-gateway-production-index-november-2026 | via /atom | free; monthly series |
| Press | https://vercel.com/press | none found | free; iframe blocked |
| Customers / case studies | https://vercel.com/customers | via /atom | free |
| Investor relations | none (private; no S-1 as of 2026-12-06) | n/a | n/a |

## Independent coverage to watch
- Contrary Research company report: https://research.contrary.com/report/vercel
- Sacra (revenue estimates; partly paywalled): https://sacra.com/c/vercel/
- TechCrunch, "Vercel CEO Guillermo Rauch signals IPO readiness as AI agents fuel revenue surge" (2026-04-13): https://techcrunch.com/2026/04/13/vercel-ceo-guillermo-rauch-signals-ipo-readiness-as-ai-agents-fuel-revenue-surge/
- The New Stack on the Better Auth deal: https://thenewstack.io/vercel-acquires-better-auth/ (403 to curl; verified via search)
