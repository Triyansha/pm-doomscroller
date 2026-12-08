---
slug: hugging-face
name: Hugging Face
status: private
ticker:
parent: Pending acquisition by NVIDIA. Agreed 2026-09-03 for $12.93B; not closed as of 2026-12-06; expected close H1 2027, subject to regulatory approval.
domain: huggingface.co
logo: simple-icons:huggingface
sectors: [ml-platform, open-source, developer-tools, inference, robotics]
---
# Hugging Face
**Mission:** "We are on a mission to democratize *good* machine learning, one commit at a time." ([source](https://huggingface.co/huggingface))

As of 2026-12-06: NVIDIA agreed on 2026-09-03 to acquire Hugging Face for $12,930,300,000. NVIDIA pledged that the platform stays open and that NVIDIA compute will not be required to use it ([NVIDIA blog](https://blogs.nvidia.com/blog/nvidia-to-acquire-hugging-face/)). Press reports a close expected in H1 2027 and US DOJ scrutiny. EU filing strategy was still unresolved at last report. Hugging Face itself has not published a blog post on the deal; it does not appear in the blog feed.

## Why it matters to a PM
- **Neutral hub business model:** Hugging Face is free for open hosting and earns from PRO, Team and Enterprise seats, compute (Inference Endpoints, Jobs, Spaces hardware) and storage. Neutrality is the product, which is why the NVIDIA deal hinges on openness pledges.
- **Aggregate rather than serve:** Inference Providers routes calls to third-party providers. In November 2026 Hugging Face handed LLM routing to OpenRouter, kept "no markup" pricing, and removed bring-your-own-key for LLMs. It is a sharp case of build vs. partner and of a breaking change chosen to simplify billing.
- **Infrastructure for agents and training:** Storage Buckets, HF Jobs and a CLI designed for agents. The Hub is repositioning from a model library to a workspace for agents and post-training.
- **Security as a platform risk:** Hugging Face disclosed an intrusion in July 2026 that an autonomous AI agent carried out end to end through malicious datasets. User-uploaded code paths are a cost of being an open hub.
- **Hardware as a funnel:** The Pollen Robotics acquisition led to Reachy Mini, which extends the open-source community playbook into physical products.

## Decisions worth studying (last ~24 months)
- **2025-01-28: Inference Providers launched.** Serverless inference from partners (Together, fal, Replicate and others) is exposed through the Hub and billed through Hugging Face. ([source](https://huggingface.co/blog/inference-providers))
- **2025-04-14: Pollen Robotics acquired.** Hugging Face moved into selling open-source robots. Reachy Mini followed on 2025-07-09. ([acquisition](https://huggingface.co/blog/hugging-face-pollen-robotics-acquisition), [Reachy Mini](https://huggingface.co/blog/reachy-mini))
- **2026-03-10: Storage Buckets on the Hub.** Hugging Face became a generic ML storage layer, beyond git-backed repositories. ([source](https://huggingface.co/blog/storage-buckets))
- **2026-07-16: Security incident disclosure.** An agent-driven intrusion went through dataset code-execution paths. Hugging Face says public models and datasets were not tampered with. It ran its forensics on a self-hosted open-weight model because hosted models' guardrails blocked the analysis. ([disclosure](https://huggingface.co/blog/security-incident-july-2026), [technical timeline 2026-07-27](https://huggingface.co/blog/agent-intrusion-technical-timeline))
- **2026-09-03: NVIDIA agrees to acquire Hugging Face for $12.93B.** NVIDIA committed to keep the platform multi-cloud and multi-accelerator. ([NVIDIA source](https://blogs.nvidia.com/blog/nvidia-to-acquire-hugging-face/))
- **2026-11-16: LLM routing handed to OpenRouter.** Inference Providers LLM traffic now goes through OpenRouter: no markup, no bring-your-own-key for LLMs, and `:fastest` / `:cheapest` routing policies. ([source](https://huggingface.co/blog/openrouter))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (engineering, product, partner and community posts) | https://huggingface.co/blog | https://huggingface.co/blog/feed.xml | free; iframe blocked (XFO DENY); images are often author- or partner-owned, so reuse needs permission; brand assets at https://huggingface.co/brand |
| Changelog | https://huggingface.co/changelog | none found | free; iframe blocked (XFO DENY) |
| Research: Daily Papers | https://huggingface.co/papers | none found | free; iframe blocked (XFO DENY) |
| Docs (Hub) | https://huggingface.co/docs/hub/index | none found | free; iframe blocked (XFO DENY) |
| Docs (Inference Providers) and pricing | https://huggingface.co/docs/inference-providers/pricing | none found | free; iframe blocked (XFO DENY) |
| Pricing | https://huggingface.co/pricing | none found | free; iframe blocked (XFO DENY) |
| Enterprise offering | https://huggingface.co/enterprise | none found | free; iframe blocked (XFO DENY) |
| Org page / mission | https://huggingface.co/huggingface | none found | free; iframe blocked (XFO DENY) |
| Ecosystem metrics (official) | https://huggingface.co/blog/huggingface/state-of-os-hf-fall-2026 | via blog feed | free; iframe blocked |
| Acquisition announcement (by acquirer) | https://blogs.nvidia.com/blog/nvidia-to-acquire-hugging-face/ | none checked | free; no XFO/CSP frame-ancestors seen, so iframe likely OK; NVIDIA-owned images |
| Security incident disclosure | https://huggingface.co/blog/security-incident-july-2026 | via blog feed | free; iframe blocked |
| Brand assets | https://huggingface.co/brand | none | free; iframe blocked |

No official revenue disclosure exists. The only official deal financials are on NVIDIA's blog. NVIDIA's own investor filings (10-Q/10-K, NASDAQ: NVDA) will carry deal disclosures once the deal closes.

## Independent coverage to watch
- Fortune on the NVIDIA deal and Hugging Face's history (2026-09-03): https://fortune.com/2026/09/03/hugging-face-goes-from-a-scrappy-startup-named-after-an-emoji-to-13-billion-nvidia-acquisition/ (may be metered)
- The Decoder on US antitrust scrutiny of the deal: https://the-decoder.com/us-antitrust-regulators-are-scrutinizing-nvidias-hugging-face-deal-and-sales-practices/ (free)
- MLex on the openness pledge as a US/EU antitrust fault line: https://www.mlex.com/mlex/dealrisk/articles/2521456/nvidia-s-hugging-face-openness-pledge-identifies-us-eu-antitrust-fault-line (paywalled)
- Sacra company profile (revenue estimates, partly paywalled): https://sacra.com/c/hugging-face/
