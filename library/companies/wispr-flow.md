---
slug: wispr-flow
name: Wispr Flow
status: private
ticker:
domain: wisprflow.ai
logo: none  # not in Simple Icons 13.21.0
sectors: [voice-ai, consumer-ai, productivity, interfaces]
---
# Wispr Flow

**Mission:** "Our mission is to make interacting with your devices as effortless as talking to a close friend." ([source](https://wisprflow.ai/about))

The company is Wispr; Flow is its dictation product. Its "Master Plan" (2026-03-03) sets the long-term goal: to "build the first voice interface that a billion people use every day as their primary interaction with their devices." ([Master Plan](https://wisprflow.ai/post/the-master-plan))

## Why it matters to a PM
- **A pivot to product-market fit.** Wispr started building a silent-speech wearable, stopped hardware work on 2024-07-18 and pivoted to Flow, a software dictation app. CEO Tanay Kothari told the story on Product Hunt: "Get your facts from your customers and keep your opinions to yourself." Interpretation: it shows a team keeping the vision (voice as the main interface) while changing the product it sold to reach it. ([Product Hunt post](https://www.producthunt.com/p/wisprflow/how-wispr-flow-found-pmf-through-a-pivot))
- **Retention and usage depth as the headline metrics.** At the Series A (2025-06) Wispr said users write 72% of their characters with Flow across nearly 70 apps, dictate 100M+ words a week, and that eight in ten users who activate are still using it six months later. In 2026-03 it said it had hundreds of thousands of daily active users growing 40% month over month (company figures, unaudited). ([Series A](https://wisprflow.ai/post/wispr-raises-series-a), [Master Plan](https://wisprflow.ai/post/the-master-plan))
- **Competing with a free feature from the platform owner.** Apple, Google and Microsoft all ship built-in dictation. Wispr's answer is accuracy and personalization: "The more the system understands a user perfectly out of the box, the less likely they are to switch back." Interpretation: the "what about Apple?" question is the core risk for any app that improves an OS feature. ([What about Apple](https://wisprflow.ai/post/what-about-apple))
- **One metric that defines quality: "zero edit rate".** The Series B post frames the product goal as the share of speech that comes back right the first time, and says its own model, Canto, cuts error rates in the hardest conditions from more than 30% of words to 5–10%. ([Series B](https://wisprflow.ai/post/series-b))
- **Freemium with team plans layered on top.** Free has a weekly word limit; Pro is $15/month ($12 billed annually); Growth adds SSO and org controls at $18–26 per seat (annual); Enterprise adds SCIM, audit logs and training locked off. The 2026-03 plan cites a blended ARPU of about $40 per user per year. ([pricing](https://wisprflow.ai/pricing), [Master Plan](https://wisprflow.ai/post/the-master-plan))

## Decisions worth studying (last ~24 months)
- **2025-06-02: Flow launched on iPhone.** ([source](https://wisprflow.ai/post/flow-on-iphone))
- **2025-06-24: $30M Series A led by Menlo Ventures**, bringing total funding to $56M. ([source](https://wisprflow.ai/post/wispr-raises-series-a))
- **2025-08-06: HIPAA-ready on Growth and Enterprise plans**, an early move into regulated buyers. ([source](https://wisprflow.ai/post/hipaa-is-here))
- **2025-11-20: $25M led by Notable Capital** (total $81M). ([source](https://wisprflow.ai/new-funding))
- **2025-12-15: Acquired Yapify** "to accelerate our voice OS". ([source](https://wisprflow.ai/post/wispr-flow-acquires-yapify))
- **2026-02-23: Flow launched on Android**, after "hundreds of thousands of people" joined the waitlist. ([source](https://wisprflow.ai/post/flow-on-android))
- **2026-03-27: Redid its security audit after its compliance vendor (Delve) "cut corners on verification".** Wispr moved to Drata and the auditor A-LIGN to re-verify SOC 2 and HIPAA. A useful case on owning trust when a vendor fails. ([source](https://wisprflow.ai/post/new-independent-audit))
- **2026-08-05: Wispr Notetaker, its first product beyond dictation**, on Mac and Windows (iPhone followed 2026-11-18). ([source](https://wisprflow.ai/post/wispr-flow-notetaker))
- **2026-08-17: $280M Series B at a $2B valuation, led by Menlo Ventures and Notable Capital**, to fund speech accuracy research and the Wispr Advanced Interfaces Lab, with a preview of its first proprietary speech model. TechCrunch put total funding at $361M. ([source](https://wisprflow.ai/post/series-b), [TechCrunch](https://techcrunch.com/2026/08/17/wispr-raises-280m-at-2b-valuation-as-it-looks-beyond-dictation/) (secondary))
- **2026-11-24: Canto-2, "our most accurate model yet".** ([source](https://wisprflow.ai/post/introducing-canto-2))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (product, company, research) | https://wisprflow.ai/blog | none found (no feed `<link rel=alternate>`; /rss.xml, /rss, /feed, /feed.xml, /atom.xml, /blog/rss.xml, /blog/feed, /blog/feed.xml, /post/rss.xml all 404; site is built on Framer) | free; iframe blocked (XFO SAMEORIGIN; CSP frame-ancestors 'self'); company-owned images. Posts live under /post/ |
| Strategy essay | https://wisprflow.ai/post/the-master-plan | none found | free; the clearest statement of strategy, metrics and ARPU |
| Research | https://wisprflow.ai/research/voice-arena | none found | free. Also [speech recognition challenges](https://wisprflow.ai/post/speech-recognition-challenges), [Canto-2](https://wisprflow.ai/post/introducing-canto-2) |
| Funding announcements | https://wisprflow.ai/post/series-b | none found | free. Series A: https://wisprflow.ai/post/wispr-raises-series-a · 2025-11 round: https://wisprflow.ai/new-funding |
| Pricing | https://wisprflow.ai/pricing | n/a | free |
| Lab (research group) | https://wisprflow.ai/post/wispr-labs | none found | free |
| Security / trust | https://wisprflow.ai/post/new-independent-audit | none found | free |
| About (mission) | https://wisprflow.ai/about | n/a | free |

## Independent coverage to watch
- TechCrunch, "Wispr raises $280M at $2B valuation as it looks beyond dictation" (2026-08-17): https://techcrunch.com/2026/08/17/wispr-raises-280m-at-2b-valuation-as-it-looks-beyond-dictation/
- Product Hunt, "How Wispr Flow found PMF through a pivot" (2025-09, by CEO Tanay Kothari, so not independent): https://www.producthunt.com/p/wisprflow/how-wispr-flow-found-pmf-through-a-pivot
- Baseten customer story on Flow's inference stack (2025-09; vendor-written): https://www.baseten.co/resources/customers/wispr-flow/
