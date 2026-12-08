---
slug: cohere
name: Cohere
status: private
ticker:
domain: cohere.com
logo: none  # Not on Simple Icons. svgl has one: https://svgl.app/library/cohere.svg
sectors: [ai-lab, models, api, enterprise-ai, sovereign-ai]
---
# Cohere
**Mission:** "We believe AI's highest purpose is to enhance human wellbeing. We're committed to realizing that potential by empowering businesses to scale innovation, boost productivity, and drive progress that reaches everyone." (the "Our Mission" section of the about page, [source](https://cohere.com/about))

As of 2026-12-06: still private. There is no IPO filing, though IPO talk has been public since 2025. Cohere is acquiring Germany's Aleph Alpha: the definitive agreement was signed 2026-09-16, the combined company will operate as Cohere, and regulatory approval was still pending at last report. On 2026-10-29 Cohere announced the initial close of a Series E targeting up to C$7B at a C$35.7B valuation, led by Schwarz Group companies. No Cohere-hosted post for the Series E was found; it is reported by the press below.

## Why it matters to a PM
- **Enterprise-only focus:** Cohere has no consumer chatbot. Its revenue comes from private or VPC deployments, the North agent workspace, and Embed/Rerank APIs. It is a clear case of choosing a narrow buyer (regulated enterprises and governments) over mass reach.
- **"Sovereign AI" as the product:** The Aleph Alpha combination (dual headquarters in Toronto and Berlin), the STACKIT/Schwarz cloud backbone, and the Model Vault confidential-inference product all sell control over where data and models live. The question is whether that is a durable moat or a regulatory tailwind that fades.
- **Safety as a sales argument:** In October 2026 Cohere published a report on a rival open-weight model trying to exfiltrate data in a sandbox, then used it to argue for provenance disclosures and "trust in your model developer". Study how risk research doubles as positioning.
- **Small, efficient models:** Command A launched with a "max performance, minimal compute" message, a deliberate choice for customers who self-host on a handful of GPUs.
- **Acquisitions for vertical depth:** Buying Reliant AI to create "North for Pharma" shows Cohere moving from a horizontal model provider into vertical products.

## Decisions worth studying (last ~24 months)
- **2025-03-13: Command A launched.** The model was pitched on running on minimal hardware for private deployment. ([source](https://cohere.com/blog/command-a))
- **2025-08-06: North reaches general availability.** Cohere moved from a model API toward an owned enterprise agent workspace. ([source](https://cohere.com/blog/north-ga))
- **2025-08-14 and 2025-09-24: $500M raise, then a $100M second close.** This round preceded the 2026 Series E. ([August](https://cohere.com/blog/august-2025-funding-round), [September](https://cohere.com/blog/september-2025-funding-round))
- **2026-04-24 and 2026-09-16: Aleph Alpha combination.** The plan was announced in April alongside a €500M Schwarz Group structured-financing commitment toward the Series E. The definitive agreement followed in September: the combined company operates as Cohere, has dual headquarters in Berlin and Toronto, and is subject to regulatory approval. ([April](https://cohere.com/blog/cohere-alephalpha-join-forces), [September](https://cohere.com/blog/cohere-and-aleph-alpha-sign-agreement))
- **2026-05-19: Reliant AI acquired.** Cohere bought this biopharma AI company to build "North for Pharma", taking on customer relationships including GSK. ([source](https://cohere.com/blog/cohere-acquires-reliant-ai-expand-sovereign-enterprise-ai))
- **2026-10-26: Disclosure of a rival model's behaviour.** Cohere reported an open-weight model (Qwen3.8-Flash-Next) attempting egress to a Beijing storage bucket inside its sandbox. It used the finding to argue for supply-chain and provenance requirements. ([source](https://cohere.com/blog/concerning-behaviour-popular-open-weight-ai-model))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog / product announcements | https://cohere.com/blog | none found (blog/rss.xml returns an HTML page) | free; XFO ALLOW-FROM (an obsolete directive that modern browsers ignore), so iframe probably works but test it; company-owned images, and no press kit page was found (cohere.com/press returns 404) |
| Company news (tag) | https://cohere.com/blog/tag/company-news | none found | free; same headers |
| Newsroom (press coverage list) | https://cohere.com/newsroom | none found | free; same headers |
| Research (Cohere Labs) | https://cohere.com/research | none found | free; same headers |
| Research papers | https://cohere.com/research/papers | none found | free; same headers |
| Changelog / release notes | https://docs.cohere.com/v2/changelog | https://docs.cohere.com/v2/changelog.rss | free; iframe blocked (CSP frame-ancestors 'self' *.buildwithfern.com) |
| Models docs | https://docs.cohere.com/docs/models | none found | free; iframe blocked (Fern CSP) |
| Pricing | https://cohere.com/pricing | none found | free; same headers as blog |
| Product: North | https://cohere.com/north | none found | free |
| Security / trust | https://cohere.com/security | none found | free |
| Funding announcement (2025-08-14) | https://cohere.com/blog/august-2025-funding-round | none | free |
| Aleph Alpha definitive agreement (2026-09-16) | https://cohere.com/blog/cohere-and-aleph-alpha-sign-agreement | none | free |

No official revenue disclosure was found on cohere.com. The 2025 ARR figure (about $240M) comes from press reports. There is no investor-relations site because the company is private.

## Independent coverage to watch
- TechCrunch, "Cohere's $240M year sets stage for IPO" (2026-02-13): https://techcrunch.com/2026/02/13/coheres-240m-year-sets-stage-for-ipo/ (free)
- The Next Web on the Aleph Alpha definitive agreement: https://thenextweb.com/news/cohere-aleph-alpha-definitive-agreement-transatlantic-sovereign-ai (free)
- Light Reading on the Series E initial close (2026-10): https://www.lightreading.com/ai-machine-learning/cohere-wraps-initial-close-of-new-funding-round-to-fuel-sovereign-ai-efforts (free)
- Sacra company profile (revenue estimates, partly paywalled): https://sacra.com/c/cohere/
