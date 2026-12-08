---
slug: stripe
name: Stripe
status: private
ticker:
domain: stripe.com
logo: simple-icons:stripe
sectors: [fintech, payments, developer-platform, stablecoins, agentic-commerce]
---
# Stripe
**Mission:** "Our mission is to increase economic growth." ([source](https://stripe.com/careers))
<!-- Stripe's older wording, "Stripe is on a mission to grow the GDP of the internet.", still appears at https://stripe.com/careers/compatibility. The About page calls Stripe "a technology company focused on improving the conditions for economic growth and prosperity." (https://stripe.com/about) -->

> Status check (2026-12-06): Stripe is still **private**. Its key official disclosures are the **annual letter** plus the tender offers announced alongside it. The 2025 letter was published on 2026-02-24 with a tender at a $159B valuation.

## Why it matters to a PM
- **The annual letter works like a private company's 10-K.** It gives total volume ($1.9T in 2025, about 1.6% of global GDP), product growth and strategy. Tender offers stand in for an IPO by providing employee liquidity. Good study material for how a private company manages expectations.
- **Buying the pieces of a new rail.** Stripe acquired Bridge (stablecoin orchestration) and Privy (wallets), incubated Tempo (a payments blockchain, with Paradigm) and acquired Metronome (usage-based billing). Together these form a stack for stablecoin payments and AI-native billing.
- **Agentic commerce as a standards play.** Stripe co-developed the Agentic Commerce Protocol with OpenAI, then the Machine Payments Protocol (MPP) with Tempo, plus Shared Payment Tokens. Interpretation: if Stripe owns the protocol, agent-driven transactions route through Stripe whatever AI surface the buyer uses.
- **Shipping volume as positioning.** Sessions 2026 claimed "288 launches". Stripe presents a huge product surface as one integration, which is a counterweight to its "too many products" sprawl risk.
- **Pricing.** The public, simple blended card rate on the pricing page stays the headline. Enterprise rates are negotiated. New lines (Billing/Metronome, Treasury, stablecoins) add take-rate beyond payments.

## Decisions worth studying (last ~24 months)
- **2025-02-04: Completed the Bridge acquisition.** Stripe's largest bet on stablecoins as a payment rail ([Stripe newsroom](https://stripe.com/newsroom/news/stripe-completes-bridge-acquisition)).
- **2025-09-29: Co-developed an open standard for agentic commerce** (Agentic Commerce Protocol) with OpenAI ([Stripe blog](https://stripe.com/blog/developing-an-open-standard-for-agentic-commerce)).
- **2026-01-14: Completed the Metronome acquisition.** This brings usage-based billing for AI companies into Stripe Billing ([Stripe newsroom](https://stripe.com/newsroom/news/stripe-completes-metronome-acquisition); rationale: [Metronome + Stripe](https://stripe.com/blog/metronome-stripe-building-the-future-of-billing)).
- **2026-02-24: Published the 2025 annual letter and a tender offer at $159B.** Stripe reported $1.9T in total volume and stablecoin volume doubling. The letter recaps Tempo (unveiled 2025-09, incubated with Paradigm) ([newsroom](https://stripe.com/newsroom/news/stripe-2025-update); [letter](https://stripe.com/annual-updates/2025)).
- **2026-04-29: Sessions 2026 brought "288 launches"** for the "economic infrastructure for AI", including MPP (co-authored with Tempo), the Agentic Commerce Suite, Link for agents and streaming payments ([newsroom](https://stripe.com/newsroom/news/sessions-2026); [full list](https://stripe.com/blog/everything-we-announced-at-sessions-2026)).
- **2026-10-21: Launched Stripe Treasury for agents** and a partnership with Anthropic that lets businesses run inside "Claude Duet" ([Treasury for agents](https://stripe.com/newsroom/news/treasury-for-agents); [Anthropic and Stripe](https://stripe.com/newsroom/news/anthropic-and-stripe)). Agents went from shopping to handling a business's money.

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (product + company) | https://stripe.com/blog | https://stripe.com/blog/feed.rss | Free. iframe blocked (XFO SAMEORIGIN; CSP frame-ancestors 'self' + Contentful) |
| Engineering / developer blog | https://stripe.dev/blog | Not found | Free. iframe blocked (CSP frame-ancestors 'none'). stripe.com/blog/engineering redirects to stripe.dev/blog/topic/engineering |
| Newsroom | https://stripe.com/newsroom | https://stripe.com/newsroom/feed.rss (stale: newest item 2023, so poll the page or the blog feed instead) | Free. iframe blocked (XFO SAMEORIGIN). Logos and brand assets via https://stripe.com/newsroom/information (stripe.com/newsroom/brand-assets redirects there); other images are company-owned |
| Annual letter (key official disclosure) | https://stripe.com/annual-updates/2025 | n/a | Free. iframe blocked (XFO SAMEORIGIN). Prior year: https://stripe.com/annual-updates/2024 |
| Annual update + tender press release | https://stripe.com/newsroom/news/stripe-2025-update | n/a | Free. Valuation, total volume and tender structure |
| Sessions 2026 keynote | https://stripe.com/sessions/2026/opening-remarks-and-product | n/a | Free video page. iframe blocked (XFO SAMEORIGIN) |
| API changelog / docs | https://docs.stripe.com/changelog | Not found (/changelog.rss returns 404) | Free. iframe blocked (XFO SAMEORIGIN; CSP frame-ancestors restricted to internal Stripe domains) |
| Pricing | https://stripe.com/pricing | n/a | Free. iframe blocked (XFO SAMEORIGIN) |
| Agentic commerce guide | https://stripe.com/guides/agentic-commerce-primer | n/a | Free |
| Tempo (incubated payments chain) | https://tempo.com/ | Not found | Separate company; tempo.xyz redirects here. CSP frame-ancestors 'self' |

## Independent coverage to watch
- FXC Intelligence, [Stripe annual letter 2025 analysis](https://www.fxcintel.com/research/analysis/stripe-annual-letter-2025). Free article. XFO SAMEORIGIN.
- TechCrunch, [Stripe's valuation soars 74% to $159 billion](https://techcrunch.com/2026/02/24/stripes-valuation-soars-74-to-159-billion/) (2026-02-24). Free. Note: outlets disagree on the prior-year valuation ($91.5B vs ~$107B).
- Forrester, [Stripe Sessions 2026: Stripe is rearchitecting payments for an agentic AI economy](https://www.forrester.com/blogs/stripe-sessions-2026-stripe-is-rearchitecting-payments-for-an-agentic-ai-economy/). Free blog.
- Fortune, [Stripe, Tempo, Paradigm and MPP](https://fortune.com/2026/03/18/stripe-tempo-paradigm-mpp-ai-payments-protocol/) (2026-03-18, Tempo mainnet launch). Free/metered.
