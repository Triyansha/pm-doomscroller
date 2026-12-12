---
slug: openrouter
name: OpenRouter
status: private
parent: subsidiary of Stripe (private); agreement announced 2026-08-19, completed November 2026 per Stripe's own blog; terms not disclosed
ticker:
domain: openrouter.ai
logo: none  # not in Simple Icons 13.21.0
sectors: [ai-infrastructure, api, developer-tools, marketplace]
---
# OpenRouter

**Mission:** "Our mission is to increase AI neurodiversity" ([source](https://openrouter.ai/about))

The same page adds: "The future of AI is neurodiversity, and OpenRouter is the best place to leverage it." It describes the product as "a transparent marketplace for AI that shows what makes each model unique."

**Current status (as of 2026-12-12):** Stripe announced an agreement to acquire OpenRouter on 2026-08-19 ([Stripe](https://stripe.com/newsroom/news/stripe-agrees-to-acquire-openrouter), [OpenRouter](https://openrouter.ai/blog/announcements/openrouter-is-joining-stripe/)). Neither company disclosed the price. Bloomberg reported "more than $7 billion" (via [PYMNTS](https://www.pymnts.com/?p=4086676), secondary); other outlets reported $7.5B or more (secondary). A Stripe blog post dated 2026-12-08 says OpenRouter "was acquired by Stripe" in November ([Stripe blog](https://stripe.com/blog/analyzing-quadrillions-of-tokens-processed-on-openrouter-2026)). Stripe has published no closing press release that we found; press reports say it confirmed completion on X around 2026-11-10 (secondary, unverified). OpenRouter says it will keep the "same mission, same name, same product, same roadmap."

## Why it matters to a PM
- **A marketplace in the middle of the model market.** OpenRouter gives one API across 400+ models from more than 80 providers and routes each request to a provider. It says it serves "over 10 million developers and companies" and processes "10+ trillion tokens per day" (2026-08). Interpretation: when the supply side (model labs) keeps changing, the aggregator that normalizes price, uptime and API shape becomes the default buying point. ([joining Stripe](https://openrouter.ai/blog/announcements/openrouter-is-joining-stripe/), [Stripe announcement](https://stripe.com/newsroom/news/stripe-agrees-to-acquire-openrouter))
- **Public usage rankings as distribution.** The [rankings page](https://openrouter.ai/rankings) shows which models and apps use the most tokens each week. Labs launch "stealth" models on OpenRouter to get real usage data before naming them (Quasar Alpha, Optimus Alpha, Cypher Alpha in 2025). The data also became research: the 100-trillion-token "State of AI" study with a16z (2025-12). Interpretation: a marketplace's transaction data can be the product's best marketing. ([Quasar/Optimus reveal](https://openrouter.ai/blog/announcements/quasar-alpha-and-optimus-alpha-reveal/), [State of AI report](https://openrouter.ai/blog/insights/the-2025-state-of-ai-report/))
- **A simple take rate, then a subscription for power users.** OpenRouter passes through provider prices and charges a fee when you buy credits: 5.5% by card (minimum $0.80) or 5.0% in crypto. Its 2025 post said the 5% fee on bring-your-own-key usage would be replaced by a fixed monthly subscription. A PM can study how a marketplace prices when the underlying goods are someone else's tokens. ([platform fee](https://openrouter.ai/blog/announcements/simplifying-our-platform-fee/))
- **Neutrality is the asset, and an owner puts it in question.** OpenRouter's pitch rests on not favouring any model. After the Stripe deal it promised that routing "doesn't bend to any model, any provider, or any parent company." Analysts tie the purchase to Stripe's usage-billing push (it bought Metronome in 2026-01). Interpretation: watch whether routing stays neutral once the parent sells payments to the same labs. ([joining Stripe](https://openrouter.ai/blog/announcements/openrouter-is-joining-stripe/), [Forrester](https://www.forrester.com/blogs/stripe-is-acquiring-openrouter-to-control-the-ai-consumption-layer/) (secondary))
- **Agents now drive the traffic.** OpenRouter's November 2026 data says agentic API keys sent "79% of tokens," that it processed 250 trillion tokens in the last full week of November, and that the average price per million paid tokens "fell 84%, from $0.88 to $0.14." ([Stripe blog, 2026-12-08](https://stripe.com/blog/analyzing-quadrillions-of-tokens-processed-on-openrouter-2026))

## Decisions worth studying (last ~24 months)
- **2025-04-14: Revealed the "stealth" models Quasar Alpha and Optimus Alpha,** turning OpenRouter into a pre-launch test bed for labs. ([source](https://openrouter.ai/blog/announcements/quasar-alpha-and-optimus-alpha-reveal/))
- **2025-06-09: Simplified the platform fee** to 5.5% by card (minimum $0.80) and 5.0% in crypto, with BYOK moving to a subscription. ([source](https://openrouter.ai/blog/announcements/simplifying-our-platform-fee/))
- **2025-07-10: Tightened the free tier** to keep free models sustainable. ([source](https://openrouter.ai/blog/announcements/updates-to-our-free-tier-sustaining-accessible-ai-for-everyone/))
- **2025-12-04: Published the "State of AI" 100-trillion-token study with a16z,** using its own routing data. ([source](https://openrouter.ai/blog/insights/the-2025-state-of-ai-report/))
- **2026-05-28: $113M Series B led by CapitalG,** with NVentures, ServiceNow, MongoDB, Snowflake and Databricks Ventures. OpenRouter said weekly volume grew "from 5 trillion to 25 trillion tokens" in six months and cited 8M+ developers. The company gave no valuation; the New York Times reported about $1.3B (via TechCrunch, secondary). ([source](https://openrouter.ai/blog/announcements/series-b/), [TechCrunch](https://techcrunch.com/2026/05/26/openrouter-more-than-doubles-valuation-to-1-3b-in-a-year))
- **2026-08-19: Agreed to be acquired by Stripe,** less than three months after the Series B. Terms were not disclosed. ([source](https://openrouter.ai/blog/announcements/openrouter-is-joining-stripe/), [Stripe](https://stripe.com/newsroom/news/stripe-agrees-to-acquire-openrouter))
- **2026-12-08: First usage report under Stripe,** published on Stripe's blog: 3.13 quadrillion tokens across 209 billion requests analysed. ([source](https://stripe.com/blog/analyzing-quadrillions-of-tokens-processed-on-openrouter-2026))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (announcements, insights, tutorials, case studies) | https://openrouter.ai/blog | https://openrouter.ai/blog/feed.xml (RSS 2.0, re-verified 2026-12-12; newest item 2026-12-10) | free; the feed mixes many SEO-style tutorials with announcements, so filter to `/blog/announcements/` URLs |
| Announcements | https://openrouter.ai/blog/announcements/ | via blog/feed.xml | free |
| Model and app rankings | https://openrouter.ai/rankings | n/a | free; weekly token usage by model and app |
| Usage research | https://openrouter.ai/blog/insights/the-2025-state-of-ai-report/ | via blog/feed.xml | free; 2026 report on Stripe's blog: https://stripe.com/blog/analyzing-quadrillions-of-tokens-processed-on-openrouter-2026 |
| Funding announcement | https://openrouter.ai/blog/announcements/series-b/ | via blog/feed.xml | free; no valuation given |
| Acquisition announcement (OpenRouter) | https://openrouter.ai/blog/announcements/openrouter-is-joining-stripe/ | via blog/feed.xml | free |
| Acquisition announcement (Stripe) | https://stripe.com/newsroom/news/stripe-agrees-to-acquire-openrouter | none checked | free |
| Pricing / fees | https://openrouter.ai/blog/announcements/simplifying-our-platform-fee/ | via blog/feed.xml | free; model prices at https://openrouter.ai/models |
| About | https://openrouter.ai/about | n/a | free; states 1000T+ monthly tokens, 15M+ users, 700+ models |

## Independent coverage to watch
- TechCrunch, "OpenRouter more than doubles valuation to $1.3B in a year" (2026-05-26): https://techcrunch.com/2026/05/26/openrouter-more-than-doubles-valuation-to-1-3b-in-a-year
- TechCrunch, "Stripe didn't really buy OpenRouter because of the singularity" (2026-08-19): https://techcrunch.com/2026/08/19/stripe-didnt-really-buy-openrouter-because-of-the-singularity/
- Forrester, "Stripe Is Acquiring OpenRouter To Control The AI Consumption Layer" (2026-08): https://www.forrester.com/blogs/stripe-is-acquiring-openrouter-to-control-the-ai-consumption-layer/
- a16z, "State of AI" (with OpenRouter data, 2025-12-04; co-author, so not neutral): https://a16z.com/state-of-ai/
