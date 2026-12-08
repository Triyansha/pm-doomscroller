---
slug: openai
name: OpenAI
status: private
ticker:
domain: openai.com
logo: simple-icons:openai
sectors: [ai-lab, models, api, consumer-ai, ads]
---
# OpenAI

**Mission:** "Our mission is to ensure that artificial general intelligence benefits all of humanity." ([source](https://openai.com/about/))

**Current status (as of 2026-12-06):** OpenAI is private. The operating company is **OpenAI Group PBC**, controlled by the nonprofit **OpenAI Foundation**. The Foundation holds about 26%, Microsoft about 27%, and employees and investors the rest. This structure was announced 2025-10-28 ([our structure](https://openai.com/our-structure/)). OpenAI confidentially submitted a draft S-1 on **2026-06-08** but has not set a date and has no public SEC registrant yet ([source](https://openai.com/index/openai-submits-confidential-s-1/)). Rival Anthropic listed on Nasdaq on 2026-11-19.

## Why it matters to a PM
- **The model lineup maps onto pricing tiers.** The GPT-6 family is named by role: **Astra** for the hardest professional work, **Sol** for everyday work, and **Luna** as the efficient tier. ChatGPT Free and Go get GPT-6 Luna, and paid tiers get GPT-6 Sol ([GPT-6 for everyone, 2026-10-07](https://openai.com/index/gpt-6-for-everyone/)). API prices at GPT-6.2 are Astra $8/$40 and Sol $2/$10 per 1M input/output tokens ([GPT-6.2](https://openai.com/index/introducing-gpt-6-2-astra-sol/)). This is a clear case of good/better/best packaging driven by model capability.
- **Ads are designed as a trust product.** Ads appear only on Free and Go. Plus, Pro, Business, Enterprise and Edu have no ads. OpenAI states that "Ads do not influence the answers ChatGPT gives you". Ads are kept away from health, mental health and politics, and users under 18 (or predicted to be) are excluded ([testing ads](https://openai.com/index/testing-ads-in-chatgpt/), [ad stack](https://openai.com/index/building-chatgpt-ad-stack/)). The ad business runs in 44 countries as of 2026-11-12 ([source](https://openai.com/ads/blog/chatgpt-ads-increases-its-market-presence/)).
- **Consumer scale funnels into enterprise.** OpenAI calls ChatGPT's reach "a powerful distribution channel into the workplace" and reports $2B in revenue per month ([funding post, 2026-03-31](https://openai.com/index/accelerating-the-next-phase-ai/)). ChatGPT has more than 1.2B weekly users ([source](https://openai.com/index/gpt-6-for-everyone/)). Recent launches turn ChatGPT into a platform: Businesses in ChatGPT, ChatGPT Wallet and vertical editions for Sales, Financial Services and Healthcare.
- **API access is a strategic lever.** OpenAI threatened to cut off Cursor after SpaceX bought it, then agreed new terms with stronger usage protections. It shows that a model supplier's terms of service can become a competitive weapon ([source](https://openai.com/index/our-decision-on-cursor-following-its-acquisition-by-spacex/)).
- **Compute is treated as the core advantage.** The company calls "durable access to compute" "the strategic advantage that compounds". Examples include its custom inference chip built with Broadcom (2026-06-24) ([source](https://openai.com/index/openai-broadcom-jalapeno-inference-chip/)) and Stargate ([source](https://openai.com/index/announcing-the-stargate-project/)).

## Decisions worth studying (last ~24 months)
- **2025-10-28: Recapitalization into OpenAI Foundation plus OpenAI Group PBC.** The nonprofit keeps control, and the for-profit can raise conventional equity. ([our structure](https://openai.com/our-structure/), [built to benefit everyone](https://openai.com/index/built-to-benefit-everyone/))
- **2026-02-09: Ads test in ChatGPT Free and Go (US first).** OpenAI published five principles for its ads and updated the post through 2026-08-11 as ads expanded to the UK, Mexico, Brazil, Japan and Korea. ([source](https://openai.com/index/testing-ads-in-chatgpt/))
- **2026-03-31: $122B round at an $852B post-money valuation.** The round was anchored by Amazon, NVIDIA and SoftBank, and about $3B came from individual investors through bank channels. ([source](https://openai.com/index/accelerating-the-next-phase-ai/))
- **2026-06-08: Confidential draft S-1.** OpenAI's statement: "it may be a while because there are things we want to do that are likely easier as a private company." Interpretation: OpenAI is keeping the IPO as an option rather than a commitment. ([source](https://openai.com/index/openai-submits-confidential-s-1/))
- **2026-08-28: Notice to end Cursor's model access after the SpaceX acquisition, reversed by a new agreement on 2026-12-02.** Under the new agreement, OpenAI models remain in Grok Build (formerly Cursor). ([source](https://openai.com/index/our-decision-on-cursor-following-its-acquisition-by-spacex/))
- **2026-09 to 2026-11: The GPT-6 family rollout.** GPT-6 Astra launched 2026-09-03, GPT-6 Sol and Luna on 2026-09-22, and GPT-6.2 Astra and Sol on 2026-11-17. GPT-6.2 cut Astra input and output prices by 20% and cached-input prices by 60%. ([GPT-6 Astra](https://openai.com/index/gpt-6-astra/), [Sol & Luna](https://openai.com/index/introducing-gpt-6-sol-and-luna/), [GPT-6.2](https://openai.com/index/introducing-gpt-6-2-astra-sol/))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| News / product announcements | https://openai.com/news/ | https://openai.com/news/rss.xml | free; iframe blocked (CSP frame-ancestors 'none'); company-owned images, brand guidelines at https://openai.com/brand/ |
| Engineering blog | https://openai.com/news/engineering/ | https://openai.com/news/engineering/rss.xml | free; iframe blocked (CSP frame-ancestors 'none') |
| Research index | https://openai.com/research/index/ | none found (research posts appear in news/rss.xml) | free; iframe blocked (CSP frame-ancestors 'none') |
| API changelog | https://developers.openai.com/api/docs/changelog | https://developers.openai.com/rss.xml (whole developer site, not changelog-only) | free; no XFO/CSP frame-ancestors seen, so iframe likely OK |
| ChatGPT release notes | https://help.openai.com/en/articles/6825453-chatgpt-release-notes | none found | free; no XFO/CSP frame-ancestors seen, so iframe likely OK |
| API pricing | https://openai.com/business/pricing/#api | n/a | free; iframe blocked (CSP frame-ancestors 'none'); openai.com/api/pricing redirects here |
| ChatGPT plan pricing | https://chatgpt.com/pricing/ | n/a | free; iframe blocked (CSP frame-ancestors 'self' plus extensions); the Go plan "may include ads" |
| System cards / deployment safety | https://deploymentsafety.openai.com/ | https://deploymentsafety.openai.com/rss.xml | free; iframe blocked (CSP frame-ancestors 'none'); see also [GPT-6 Astra safety overview](https://openai.com/index/safety-overview-gpt-6-astra/) |
| Preparedness Framework (v2 PDF) | https://cdn.openai.com/pdf/18a02b5d-6b67-4cec-ab64-68cdfbddebcd/preparedness-framework-v2.pdf | n/a | free PDF; the overview page is https://openai.com/safety-alignment/ |
| Corporate structure | https://openai.com/our-structure/ | n/a | free; iframe blocked |
| Funding / financial disclosures | https://openai.com/index/accelerating-the-next-phase-ai/ | via news/rss.xml | private company: no 10-K. The S-1 is confidential (https://openai.com/index/openai-submits-confidential-s-1/), so there are no public financial statements yet |

## Independent coverage to watch
- Stratechery, "Ads in ChatGPT, Why OpenAI Needs Ads, The Long Road to Instagram" (2026-01, paywalled): https://stratechery.com/2026/ads-in-chatgpt-why-openai-needs-ads-the-long-road-to-instagram/
- Stratechery, "OpenAI Ads, Amazon Ads in ChatGPT, Walmart to Accept Apple Pay" (2026, paywalled): https://stratechery.com/2026/openai-ads-amazon-ads-in-chatgpt-walmart-to-accept-apple-pay/
- Mobile Dev Memo (Eric Seufert), "Understanding the privileged position of chatbot advertising" (free): https://mdm.co/understanding-the-privileged-position-of-chatbot-advertising/
- InvestmentNews, on the confidential IPO filing and its timing (free): https://www.investmentnews.com/equities/openai-files-ipo-registration-but-dont-expect-market-debut-to-be-imminent/266930
