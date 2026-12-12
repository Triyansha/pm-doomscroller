---
slug: fal
name: fal
status: private
ticker:
domain: fal.ai
logo: none  # not in Simple Icons 13.21.0
sectors: [ai-infrastructure, inference, generative-media, api, developer-platform]
---
# fal

**Mission:** "Our mission is to amplify and expand human creativity." ([source](https://fal.ai/about))

The same page adds: "Ultimately, our mission is to reduce the barriers to creative expression by making generative AI accessible to all."

## Why it matters to a PM
- **The infrastructure behind other companies' AI image and video features.** fal sells one API across "1,500+ generative media models" (image, video, audio, 3D) and says it is "Trusted by over 2,500,000 developers". Sacra names Adobe, Canva, Shopify, Perplexity and Quora as customers (secondary). Interpretation: when a consumer app ships an AI-video feature, the PM is often choosing between building inference or buying it from a company like this. ([homepage](https://fal.ai/), [Sacra](https://sacra.com/c/fal-ai/))
- **Pricing per output, not per token.** Model APIs are billed per image, per megapixel or per second of video (for example "$0.04 per images" for Seedream V4.5 and "$0.085 per seconds" for FLUX 3 Max image-to-video). Serverless GPUs are billed per second, with an H100 listed at "$4.50/h". You aren't charged for server errors or queue time. A PM can compare this with token metering in text LLM APIs. ([pricing](https://fal.ai/pricing))
- **Capacity became the constraint on growth.** CEO Burkay Gur told Bloomberg: "We hit a point in summer where we were not able to serve our customers and had to rate-limit them." The Series E/F post says the money pays for "the inference capacity to run these models at scale and the team to build what comes next." (quote via SiliconANGLE, secondary) ([SiliconANGLE](https://siliconangle.com/2026/11/03/generative-media-inference-startup-fal-raises-1-3b-at-a-16b-valuation/), [fal](https://fal.ai/blog/series-e-f))
- **Moving from host to model maker.** fal Research post-trains partner models for speed and quality, for example H3 Max, "a post-trained version of MiniMax H3 developed by fal Research" (2026-08), and the Series E/F post says customers run models "including our own". Interpretation: a neutral inference host that ships its own models now competes with some of its suppliers. ([H3 Max](https://blog.fal.ai/introducing-h3-max-by-fal/), [Series E/F](https://fal.ai/blog/series-e-f))
- **Revenue grew faster than almost any infrastructure company, by outside estimates.** Press and investor reports put revenue above $95M around the July 2025 round (a First Round partner, via TechCrunch) and annualized revenue past $800M in 2026 (Bloomberg source; Sacra estimates $800M in September 2026). fal itself hasn't published revenue. ([TechCrunch](https://techcrunch.com/2025/10/21/sources-multimodal-ai-startup-fal-ai-already-raised-at-4b-valuation/), [Sacra](https://sacra.com/c/fal-ai/))

## Decisions worth studying (last ~24 months)
- **2025-07: $125M Series C at $1.5B, led by Meritech** (as reported by TechCrunch, citing Reuters; secondary). ([source](https://techcrunch.com/2025/10/21/sources-multimodal-ai-startup-fal-ai-already-raised-at-4b-valuation/))
- **2025-12-09: $140M Series D with Sequoia, Kleiner Perkins and NVIDIA joining,** plus a fal Generative Media Fund for startups in the space. Bloomberg reported a $4.5B valuation (secondary); fal's post gives the round size and a team of 70. ([source](https://blog.fal.ai/our-series-d-scaling-fal))
- **2026-04: $350M Series E at $8B, led by Sequoia.** Closed in April but disclosed only in November (amount and valuation per Bloomberg via SiliconANGLE, secondary). ([source](https://siliconangle.com/2026/11/03/generative-media-inference-startup-fal-raises-1-3b-at-a-16b-valuation/))
- **2026-05-19: Strategic partnership with AWS** for elastic capacity and a global footprint for enterprise customers. The post doesn't say whether it includes a compute commitment or investment. ([source](https://blog.fal.ai/fal-and-aws-building-for-the-next-phase-of-generative-media/))
- **2026-08-27: Released H3 Max, a model post-trained by fal Research on MiniMax H3,** at 50% off for the first week. ([source](https://blog.fal.ai/introducing-h3-max-by-fal/))
- **2026-11-03: Announced Series E and $1.3B Series F at $16B, led by Bessemer,** with NVIDIA investing again. fal says the two rounds total $1.65B. Valuation and amounts per Bloomberg via SiliconANGLE (secondary); fal's post names the leads. ([source](https://fal.ai/blog/series-e-f), [SiliconANGLE](https://siliconangle.com/2026/11/03/generative-media-inference-startup-fal-raises-1-3b-at-a-16b-valuation/))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Company blog (company, funding, trust and safety) | https://fal.ai/blog | none found (tried /blog/rss.xml, /blog/feed, /blog/rss, /blog/feed.xml, /rss.xml, /feed, /rss; no `<link rel=alternate>`) | free; iframe blocked (XFO SAMEORIGIN; CSP frame-ancestors 'self'); company-owned images |
| Technical and model blog | https://blog.fal.ai/ | https://blog.fal.ai/rss/ | free, full text; no XFO/CSP frame header seen. Newest item 2026-10-20: it lags fal.ai/blog and doesn't carry the Nov 2026 funding posts |
| Docs changelog | https://fal.ai/docs/changelog | https://fal.ai/docs/changelog/rss.xml | free; platform and model updates |
| Funding announcements | https://fal.ai/blog/series-e-f | none found | free; Series D: https://blog.fal.ai/our-series-d-scaling-fal |
| Pricing | https://fal.ai/pricing | n/a | free; per-output and per-GPU-second prices |
| Model gallery | https://fal.ai/models | n/a | free |
| About / mission | https://fal.ai/about | n/a | free |
| Partnerships | https://blog.fal.ai/fal-and-aws-building-for-the-next-phase-of-generative-media/ | via blog.fal.ai/rss/ | free |

## Independent coverage to watch
- SiliconANGLE on the Series E/F (2026-11-03): https://siliconangle.com/2026/11/03/generative-media-inference-startup-fal-raises-1-3b-at-a-16b-valuation/
- SiliconANGLE on the Series D (2025-12-09): https://siliconangle.com/2025/12/09/multimodal-ai-provider-fal-nabs-140m-amid-rapid-growth/
- TechCrunch on the ~$4B round (2025-10-21): https://techcrunch.com/2025/10/21/sources-multimodal-ai-startup-fal-ai-already-raised-at-4b-valuation/
- Bloomberg on the Series D (2025-12-09, paywalled): https://www.bloomberg.com/news/articles/2025-12-09/sequoia-led-funding-vaults-ai-startup-fal-to-4-5-billion-valuation (unverified; blocked automated fetch)
- Sacra company page with revenue estimates (partly paywalled): https://sacra.com/c/fal-ai/
