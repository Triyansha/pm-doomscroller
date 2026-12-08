---
slug: google-deepmind
name: Google DeepMind
status: private
parent: unit of Alphabet Inc. (NASDAQ: GOOGL / GOOG); DeepMind itself has no separate listing or financials
ticker:
domain: deepmind.google
logo: simple-icons:deepmind   # also simple-icons:googlegemini for the Gemini product
sectors: [ai-lab, models, api, science, consumer-ai]
---
# Google DeepMind

**Mission:** "Our mission is to build AI responsibly to benefit humanity" ([source](https://deepmind.google/about/))

**Current status (as of 2026-12-06):** Google DeepMind (GDM) is Alphabet's AI lab. It builds the Gemini models that power the Gemini app, Search AI Mode, Workspace, the Gemini API and Google Antigravity. In **2026-08** Demis Hassabis became Chair of GDM and Chief Scientist of Alphabet. **Koray Kavukcuoglu** now runs GDM as SVP, reporting to Sundar Pichai. Jeff Dean and Sanjay Ghemawat left to start an independent public benefit corporation ([Google announcement](https://blog.google/company-news/inside-google/message-ceo/next-chapter-ai-momentum/)). The current model family is **Gemini 4**: Argon, Carbon, Neon and Hydrogen.

## Why it matters to a PM
- **Distribution is the moat.** The Gemini app passed 1B monthly users in Q3 2026, and first-party API usage is about 32B tokens per minute, per Alphabet's Q3 2026 CEO remarks ([source](https://blog.google/company-news/inside-google/message-ceo/alphabet-earnings-q3-2026/)). Models launch straight into Search, Android, Workspace and the Google AI Pro/Ultra subscriptions ([plans](https://one.google.com/about/google-ai-plans/)).
- **Staged, cyber-first releases.** Gemini 4 Argon (2026-09-30) and Carbon (2026-10-28) went first to "trusted cyber defenders" through the **Fairwind Program**. Paid API customers and **Google AI Ultra** subscribers came next. Interpretation: the access ladder is used as a safety and capacity control ([Argon](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-argon/), [Carbon](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-carbon/)).
- **Introductory pricing as a launch tactic.** Argon and Carbon launched at $2/$10 per 1M input/output tokens. The price rose to $4/$20 after the intro period, which ended 2026-11-30 for Carbon ([Carbon GA](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-carbon-now-available/)). Cached input is 95% cheaper than standard input.
- **A tiered family with free reach.** **Hydrogen** is the fast, cheap tier with four configurable thinking levels. It powers free "Tasks in Gemini" in six countries and runs in Search. **Neon** pairs frontier-level intelligence with fast task completion for Pro and Ultra subscribers ([November 2026 recap](https://blog.google/innovation-and-ai/technology/ai/google-ai-updates-november-2026/)).
- **Safety framework as a public product spec.** The Frontier Safety Framework v3.1 (2026-04-17) adds "Tracked Capability Levels" below the Critical Capability Levels. GDM publishes per-model FSF reports, for example for Gemini 4 Argon ([FSF hub](https://deepmind.google/frontier-safety/)).

## Decisions worth studying (last ~24 months)
- **2025-11-18: Gemini 3 launch.** Google shipped the model into Search and the Gemini app on day one. ([source](https://blog.google/products-and-platforms/products/gemini/gemini-3/))
- **2026-04-17: Frontier Safety Framework v3.1,** which adds Tracked Capability Levels and stricter security for misuse risks. ([hub](https://deepmind.google/frontier-safety/), [PDF](https://storage.googleapis.com/deepmind-media/DeepMind.com/Blog/strengthening-our-frontier-safety-framework/frontier-safety-framework_3-1.pdf))
- **2026-08: Leadership restructure.** Hassabis moved to Chair, Kavukcuoglu became SVP over models, research, the Gemini app and developer teams, and Dean and Ghemawat left. Google will be a founding investor in their new company. Interpretation: model delivery now reports straight into Pichai. Press (Fortune) tied the change to stalled models, and Google disputed that framing. ([source](https://blog.google/company-news/inside-google/message-ceo/next-chapter-ai-momentum/))
- **2026-09-30: Gemini 4 Argon,** a restricted first release with a 1M-token output limit and intro pricing. ([source](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-argon/), [safety & security report](https://blog.google/innovation-and-ai/technology/safety-security/gemini-4-model-safety-security/))
- **2026-10-28 to 2026-11-10: Gemini 4 Carbon,** announced as the strongest model and widened to Ultra subscribers and paid API customers 13 days later. ([announce](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-carbon/), [GA](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-carbon-now-available/))
- **2026-11-12 to 2026-11-19: Hydrogen and Neon fill out the tiers, and the Genie 4 world model ships in the Gemini API.** This brings a research artifact to developers. ([Hydrogen](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-hydrogen/), [Neon](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/), [Genie 4 API](https://blog.google/innovation-and-ai/technology/developers-tools/genie-4-in-gemini-api/))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| DeepMind blog (research + model news) | https://deepmind.google/blog/ | https://deepmind.google/blog/rss.xml (gzip-encoded; current) | free; iframe blocked (XFO DENY; CSP frame-ancestors 'self' *.appspot.com *.corp.google.com); many model posts now 302 to blog.google |
| Google Keyword: DeepMind section | https://blog.google/innovation-and-ai/models-and-research/google-deepmind/ | https://blog.google/innovation-and-ai/models-and-research/google-deepmind/rss/ | free; no XFO/CSP frame-ancestors seen, so iframe likely OK; also a broader AI feed at https://blog.google/innovation-and-ai/technology/ai/rss/ |
| Research publications | https://deepmind.google/research/publications/ | none found | free; iframe blocked (XFO DENY) |
| Models / model cards | https://deepmind.google/models/model-cards/ | none found | free; iframe blocked (XFO DENY) |
| Gemini API changelog | https://aistudio.google.com/docs/changelog?auto_signin=false | none found | free; ai.google.dev/gemini-api/docs/changelog redirects here; iframe blocked (XFO DENY) |
| Gemini API pricing | https://aistudio.google.com/docs/pricing?auto_signin=false | n/a | free; iframe blocked (XFO DENY); Vertex pricing at https://cloud.google.com/model-garden/pricing |
| Consumer plans (Google AI Pro/Ultra) | https://one.google.com/about/google-ai-plans/ | n/a | free; no XFO/CSP frame-ancestors seen; also https://gemini.google/subscriptions/ (XFO SAMEORIGIN) |
| Frontier Safety Framework + model FSF reports | https://deepmind.google/frontier-safety/ | n/a | free; iframe blocked; v3.1 PDF on storage.googleapis.com (no frame headers) |
| Responsibility & safety | https://deepmind.google/responsibility-and-safety/ | n/a | free; iframe blocked |
| Parent investor relations (Alphabet) | https://abc.xyz/investor/ | none found | verified via WebFetch (curl gets 403); XFO SAMEORIGIN. Q3 2026 CEO remarks: https://blog.google/company-news/inside-google/message-ceo/alphabet-earnings-q3-2026/ |
| Parent SEC filings (10-K FY2025 filed 2026-02-05; 10-Q Q3 2026 filed 2026-10-29) | https://www.sec.gov/Archives/edgar/data/1652044/000165204426000018/0001652044-26-000018-index.htm | https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001652044&type=10-K&dateb=&owner=include&count=40&output=atom | free, public-domain; DeepMind costs sit in Alphabet's "Alphabet-level activities", with no separate P&L; sec.gov needs a declared UA for scripts. Q3 10-Q: https://www.sec.gov/Archives/edgar/data/1652044/000165204426000084/0001652044-26-000084-index.htm |
| Brand / image reuse | https://partnermarketinghub.withgoogle.com/brands/google/overview/ | n/a | Google brand permissions (about.google/brand-resource-center redirects here); no DeepMind-specific press kit found (deepmind.google/press, /brand are 404) |

## Independent coverage to watch
- SemiAnalysis, "Gemini is Cooked but GCP is Cooking" (2026-08; bearish on Gemini's rank, bullish on external TPU sales, including to Anthropic; paywalled): https://newsletter.semianalysis.com/p/gemini-is-cooked-but-gcp-is-cooking
- Fortune, "How stalled models, missed deadlines and staff burnout lead to the unraveling of Google's DeepMind" (2026-08-10): https://fortune.com/2026/08/10/how-stalled-models-missed-deadlines-and-staff-burnout-lead-to-the-unraveling-of-googles-deepmind/
- SemiAnalysis, "TPUv7: Google takes a swing at the king" (TPU economics behind Gemini pricing; partly paywalled): https://newsletter.semianalysis.com/p/tpuv7-google-takes-a-swing-at-the
- 9to5Google on the Hassabis/Kavukcuoglu change (2026-08-05, free): https://9to5google.com/2026/08/05/demis-hassabis-deepmind/
