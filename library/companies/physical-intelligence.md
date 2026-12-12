---
slug: physical-intelligence
name: Physical Intelligence
status: private
ticker:
domain: pi.website
logo: none  # not in Simple Icons 13.21.0
sectors: [robotics, ai-lab, models, open-source, api]
---
# Physical Intelligence

**Mission:** "Physical Intelligence is bringing general-purpose AI into the physical world." ([source](https://www.pi.website/))

The homepage goes on: "developing learning algorithms to create a model that will control any robot to do any task." The live site returned HTTP 429 to every automated request on 2026-12-12. The quotes and dates in this file come from the Internet Archive copy of the homepage and blog index taken 2026-10-20 ([snapshot](https://web.archive.org/web/20261020030233/https://www.pi.website/)). The old domain physicalintelligence.company also returned 429.

## Why it matters to a PM
- **A research lab with no product revenue, valued like a growth company.** Valuations went from $2.4B (Series A, 2024-11) to $5.6B (Series B, 2025-11, CapitalG-led) to more than $11B (talks reported 2026-03), with talks at about $20B reported in 2026-10. Sacra says that as of 2026-10 the company was reported not to have generated revenue. Interpretation: this is a bet on research progress, so the product milestones below are the only operating evidence. ([Sacra](https://sacra.com/c/physical-intelligence/) (secondary), [Bloomberg Law](https://news.bloomberglaw.com/artificial-intelligence/ai-robotics-lab-in-talks-to-nab-1-billion-at-11-billion-value) (secondary))
- **One model for any robot, instead of one robot.** π0 (2024-10), π0.5 (2025-04), π*0.6 (2025-11) and π0.7 (2026-04) are generalist policies meant to control many robot bodies. Interpretation: Physical Intelligence is playing the "foundation model" role for robotics and leaving the hardware to others, the reverse of humanoid makers like Figure. ([blog index](https://www.pi.website/blog))
- **Open weights as distribution.** It released π0's weights and code (2025-02) in the [openpi](https://github.com/Physical-Intelligence/openpi) repository, which had about 14.9k GitHub stars on 2026-12-12. Researchers and robot companies can build on the model before any commercial product exists. ([Open Sourcing π0](https://www.pi.website/blog/openpi))
- **From research lab to platform, in steps.** "The Physical Intelligence Layer" (2026-02-24) showed partners using the models on real tasks. The Pi API beta (2026-10-13) let outside teams upload data, fine-tune and run cloud-hosted inference on their own robots. Sacra notes the beta has no standard per-robot price yet. ([partners](https://www.pi.website/blog/partner), [API beta](https://www.pi.website/blog/api-beta), [Sacra](https://sacra.com/c/physical-intelligence/) (secondary))
- **Learning from deployment data.** π*0.6 used RL on real-world experience ("Recap") to raise throughput and cut failures on tasks like making espresso and folding laundry. Interpretation: like software products, the model gets better from usage data, which is why partner deployments matter strategically. ([π*0.6](https://www.pi.website/blog/pistar06))

## Decisions worth studying (last ~24 months)
- **2025-02-04: Open-sourced π0 weights and code**, along with the π0-FAST autoregressive model. ([source](https://www.pi.website/blog/openpi))
- **2025-04-22: π0.5, a model aimed at open-world generalization**, controlling a mobile manipulator to clean an unseen kitchen or bedroom. ([source](https://www.pi.website/blog/pi05))
- **2025-11-17: π*0.6, "a VLA that learns from experience"**, trained with RL on real-world tasks. ([source](https://www.pi.website/blog/pistar06))
- **2025-11: $600M Series B at about $5.6B, led by CapitalG** with Lux Capital; Bond, Redpoint and Sequoia also took part. The valuation comes from Bloomberg; the company posted no round announcement on its blog. ([source](https://www.therobotreport.com/physical-intelligence-raises-600m-advance-robot-foundation-models/) (secondary))
- **2026-02-24: "The Physical Intelligence Layer"**, a post showing partner companies solving real-world problems with its models. ([source](https://www.pi.website/blog/partner))
- **2026-03-27: Reported talks to raise about $1B at more than $11B**, with Founders Fund set to take part, per people familiar with the matter. Whether and how the round closed is not confirmed by the company. ([source](https://news.bloomberglaw.com/artificial-intelligence/ai-robotics-lab-in-talks-to-nab-1-billion-at-11-billion-value) (secondary))
- **2026-04-16: π0.7, "a steerable model with emergent capabilities".** ([source](https://www.pi.website/blog/pi07))
- **2026-10-13: Pi API beta ("New Frontier Models for Every Robot").** Outside teams can fine-tune and deploy hosted inference on their own robots. Sacra separately reports talks in 2026-10 to raise at least $1B at about $20B, not finalized as of 2026-10-27. ([source](https://www.pi.website/blog/api-beta), [Sacra](https://sacra.com/c/physical-intelligence/) (secondary))

## Primary sources
| Type | Link | Feed (RSS/Atom) | Notes (paywall / iframe embedding / image reuse) |
|---|---|---|---|
| Blog (models, company news) | https://www.pi.website/blog | none found (live site returned HTTP 429 to every request on 2026-12-12, including /rss.xml, /feed, /feed.xml, /blog/rss.xml, on both pi.website and physicalintelligence.company; the 2026-10-20 archived homepage has no `<link rel=alternate>` feed) | free; iframe policy unknown (429); company-owned images and videos, reuse needs permission |
| Research pages | https://www.pi.website/research/memory | none found | free; also [RL Token](https://www.pi.website/research/rlt), [human-to-robot transfer](https://www.pi.website/research/human_to_robot), [FAST](https://www.pi.website/research/fast) |
| Open-source code + weights | https://github.com/Physical-Intelligence/openpi | none (GitHub releases.atom is valid but has no entries) | free; Apache-2.0 licence |
| Pi API (product) | https://www.pi.website/blog/api-beta | none found | waitlist / beta; no public pricing |
| Partner deployments | https://www.pi.website/blog/partner | none found | free |
| Homepage (mission, investors) | https://www.pi.website/ | none found | free; lists investors (Bond, Jeff Bezos, Khosla, Lux, OpenAI, Redpoint, Sequoia, CapitalG, Thrive) |
| Funding announcements | none official found | n/a | rounds are known from press reports, not company posts |
| X / Twitter | https://x.com/physical_int | n/a | company account named on the homepage |

## Independent coverage to watch
- Sacra company page, with funding history and Pi API notes (partly paywalled): https://sacra.com/c/physical-intelligence/
- Bloomberg Law, "AI Robotics Lab in Talks to Nab $1 Billion at $11 Billion Value" (2026-03-27; partly paywalled): https://news.bloomberglaw.com/artificial-intelligence/ai-robotics-lab-in-talks-to-nab-1-billion-at-11-billion-value
- The Robot Report on the $600M Series B (2025-11-25): https://www.therobotreport.com/physical-intelligence-raises-600m-advance-robot-foundation-models/
- Bloomberg, "Robotics Startup Physical Intelligence Valued at $5.6 Billion in New Funding" (2025-11-20; paywalled): https://www.bloomberg.com/news/articles/2025-11-20/robotics-startup-physical-intelligence-valued-at-5-6-billion-in-new-funding
