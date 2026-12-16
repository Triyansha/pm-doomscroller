---
slug: nvidia
name: NVIDIA
status: public
ticker: NASDAQ: NVDA
domain: nvidia.com
logo: simple-icons:nvidia
sectors: [semiconductors, ai-infrastructure, data-center, developer-platform]
---
# NVIDIA
**Mission:** "NVIDIA is now a data center scale AI infrastructure company reshaping all industries." ([source](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000021/nvda-20260125.htm))
<!-- NVIDIA publishes no formal mission statement. This is the self-description in the FY2026 10-K, Item 1 "Our Company". Press releases end with: "NVIDIA (NASDAQ: NVDA) is the world leader in AI and accelerated computing." -->

> Status check (2026-12-06), from SEC filings:
> - **2026-11-12:** Jensen Huang resigned. CFO Colette Kress became interim CEO and Harvey C. Jones became NVIDIA's first-ever Board Chair.
> - **2026-11-23:** The Board reinstated Huang as CEO.
> - **2026-12-04:** NVIDIA filed an **NT 10-Q** (late filing) for Q3 FY27. It cited an ongoing independent board investigation (Huang's relationships, a former EVP, possible export-control violations) and identified **material weaknesses in internal control over financial reporting**.

## Why it matters to a PM
- **Selling the full stack, not the chip.** The 10-K defines the product as chips plus CUDA, CUDA-X libraries, models, SDKs and rack-scale systems (Vera Rubin NVL72, DSX AI-factory reference designs). The lesson: switching costs live in software and system integration, not silicon.
- **A yearly architecture cadence as a roadmap commitment.** NVIDIA moved from Blackwell to Blackwell Ultra to Vera Rubin, whose ramp it calls "the fastest product ramp in the company's history". Customers plan their data centers around a cadence NVIDIA announces publicly.
- **Owning the ecosystem.** NVIDIA agreed to acquire Hugging Face for ~$12.93B. It committed that NVIDIA compute would not be required to build on or deploy through Hugging Face. Interpretation: it gets distribution and developer mindshare while trying to defuse lock-in concerns.
- **Changing what it reports changes the story.** From FY27 the company reports revenue as Hyperscale; AI Clouds, Industrial & Enterprise; and Edge Computing. There is no separate Gaming line ([CFO commentary](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000088/q3fy27cfocommentary.htm)).
- **Geopolitics as a product constraint.** Guidance assumes zero data-center compute revenue from China. The board created a National Security & Export Control Committee and a Chief Compliance Officer role.

## Decisions worth studying (last ~24 months)
- **2025-09-22: Strategic partnership with OpenAI** to deploy at least 10 GW of NVIDIA systems ([NVIDIA newsroom](https://nvidianews.nvidia.com/news/openai-and-nvidia-announce-strategic-partnership-to-deploy-10gw-of-nvidia-systems)).
- **2026-09-03: Agreed to acquire Hugging Face** for ~$12.93B, with a stated commitment to keep the platform open to all hardware ([NVIDIA blog](https://blogs.nvidia.com/blog/nvidia-to-acquire-hugging-face/)).
- **2026-11-12: CEO transition.** Huang resigned, Kress became interim CEO and the board got its first Chair ([8-K Ex. 99.1](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000082/nvidiaannouncesceotransiti.htm)).
- **2026-11-17: Q3 FY27 results.** Revenue was $115.8B (+103% Y/Y) and Data Center $107.6B. Vera Rubin NVL72 began shipping. Q4 guidance is $130B ±3% with no China data-center compute assumed ([8-K press release](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000088/q3fy27pr.htm)).
- **2026-11-23: Huang reinstated** after input from "senior levels of the United States government". The investigation continues ([8-K Ex. 99.1](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000090/nov23pressrelease.htm); [newsroom](https://nvidianews.nvidia.com/news/nvidia-board-reinstates-jensen-huang-as-president-ceo-and-board-director)).
- **2026-12-04: NT 10-Q.** The 10-Q was delayed and material weaknesses were disclosed ([SEC filing](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000095/q3fy27nt10-q.htm)). A governance case to watch: what a key-person crisis costs a platform company.

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Corporate blog | https://blogs.nvidia.com/ | https://blogs.nvidia.com/feed/ | Free. No XFO/CSP frame-ancestors seen, so iframe is likely OK. Brand and logo use rules: https://www.nvidia.com/en-us/about-nvidia/legal-info/logo-brand-usage/ |
| Developer / engineering blog | https://developer.nvidia.com/blog | https://developer.nvidia.com/blog/feed | Free. iframe blocked for third parties (CSP frame-ancestors 'self' *.nvidia.com …) |
| Research / papers | https://research.nvidia.com/publications | Not found | Free. iframe blocked (XFO SAMEORIGIN) |
| Newsroom (press releases) | https://nvidianews.nvidia.com/ | https://nvidianews.nvidia.com/releases.xml | Free. No XFO/CSP seen, so iframe is likely OK. Company-owned images; media assets on the newsroom |
| Investor relations | https://investor.nvidia.com (verified via search; returns 403 to curl) | https://investor.nvidia.com/rss/pressrelease.aspx (returns 200 to curl) | Free. iframe blocked (XFO SAMEORIGIN) |
| Quarterly results, Q3 FY27 (8-K Ex. 99.1) | https://www.sec.gov/Archives/edgar/data/1045810/000104581026000088/q3fy27pr.htm | n/a | Free. sec.gov needs a declared UA; XFO SAMEORIGIN |
| CFO commentary, Q3 FY27 | https://www.sec.gov/Archives/edgar/data/1045810/000104581026000088/q3fy27cfocommentary.htm | n/a | Free. Segment and market-platform detail, China shipments |
| 10-Q, Q2 FY27 (latest filed) | https://www.sec.gov/Archives/edgar/data/1045810/000104581026000075/nvda-20260726.htm | n/a | Free. The Q3 FY27 10-Q was delayed (see NT 10-Q) |
| 10-K, FY2026 (filed 2026-02-25) | https://www.sec.gov/Archives/edgar/data/1045810/000104581026000021/nvda-20260125.htm | n/a | Free |
| All SEC filings (EDGAR, CIK 1045810) | https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=1045810&type=10-K | https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=1045810&type=&dateb=&owner=include&count=40&output=atom | Free. Needs a declared UA |
| Release notes (CUDA) | https://docs.nvidia.com/cuda/cuda-toolkit-release-notes/index.html | Not found | Free. No XFO seen |
| Product: Vera Rubin NVL72 | https://www.nvidia.com/en-us/data-center/vera-rubin-nvl72/ | n/a | Free. There is no public price list; systems are sold through OEMs and clouds. iframe blocked (CSP frame-ancestors *.nvidia.com) |

## Independent coverage to watch
- SemiAnalysis, [Vera Rubin: Extreme Co-Design, An Evolution](https://newsletter.semianalysis.com/p/vera-rubin-extreme-co-design-an-evolution) and [Vera Rubin NVL72 agentic inference](https://newsletter.semianalysis.com/p/vera-rubin-nvl72-agentic-inference). Mostly paywalled. CSP frame-ancestors restricted to Substack.
- Fortune, [What's at stake in Nvidia rehiring Jensen Huang](https://fortune.com/2026/11/24/whats-at-stake-nvidia-rehiring-jensen-huang/) (2026-11-24). Free/metered.
- ServeTheHome, [Jensen is back at NVIDIA](https://www.servethehome.com/jensen-is-back-at-nvidia/). Free. XFO SAMEORIGIN.
- Research papers, [HealDA v2: Scaling AI data assimilation until it outperforms its own training target](https://arxiv.org/html/2612.15734) (2026-12-09). Added from a submission.
