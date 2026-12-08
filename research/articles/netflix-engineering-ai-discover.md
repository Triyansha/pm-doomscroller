---
title: "Engineering AI Discover"
subtitle: "The challenges and decisions behind AI Discover's intelligence layer"
url: https://netflixtechblog.com/engineering-ai-discover-e244944cdc38
publisher: Netflix TechBlog (Medium)
author: "Varun Khaitan, Peng Ren, Gary Tang, Itay Teller, Atif Faheem, Nipun Kumar, Donnie DeBoer, Eduardo Lundgren, Matteo Rinaldi, Raghav Bakshi"
published_date: 2026-11-17   # RSS pubDate "Tue, 17 Nov 2026 17:01:02 GMT" (https://netflixtechblog.com/feed)
companion_primary:
  title: "Introducing AI Discover: A New Place to Find Your Next Great Watch"
  url: https://about.netflix.com/en/news/introducing-ai-discover
  published_date: 2026-11-03   # on-page "Product 03 November 2026, United States"
subject_companies: [Netflix]
paywall: none (Medium-hosted publication; not member-only)
iframe_embeddable: >
  Not verifiable and treated as NO. netflixtechblog.com returned HTTP/2 403 (bot protection) to curl,
  with header `x-frame-options: SAMEORIGIN`. Full text was read from the official RSS feed
  (content:encoded). Companion newsroom page about.netflix.com: GET with browser UA returned 200 with
  `x-frame-options: SAMEORIGIN` (plain `curl -sI` returned 403), so it is not embeddable cross-origin either.
image_reuse: >
  TechBlog diagrams: no licence stated, so treat as all rights reserved (link out, or credit plus permission).
  Newsroom: the AI Discover page offers "Download all assets". Netflix Media Center Terms
  (https://help.netflix.com/en/legal/media-terms-and-conditions) grant "a limited, non-exclusive,
  revocable, non-sublicensable and non-transferable license to access and display the Netflix Assets",
  use "solely to facilitate your professional duties and not for personal use", and "with no
  modifications". So annotating or cropping a press GIF would be a modification. Show it unaltered with
  credit, or reconstruct and label as such.
---

## Core decision

Netflix chose to build AI Discover, a steerable, theme-based discovery tab on TV, around a governed "intelligence layer" rather than handing each request to an LLM. LLMs draft plans and write text. Code checks every plan, keeps every pick grounded in real, available titles, and enforces safety rules. Generative requests run asynchronously. The tradeoff, as Netflix puts it: "It would have been faster to let an LLM do everything". The harness costs more engineering, in return for reliability, safety, latency control and the freedom to swap models.

## Reported facts

Product (newsroom, 2026-11-03):
- AI Discover is "a new tab on our TV app" for "a small group of members". (para 1)
- Themes examples: "Something Light," "Scare Me," "Family Movie Night," "Quick Watches". Each is previewed with a clip. ("Start with a theme")
- Flow: pick theme → matching recommendations → narrower themes or "Something Different" → per-title "Tune Your Recommendations" button next to Play and My List. (how-it-works list)
- "AI helps create the themes you see, and we'll explain your results along the way."
- Rejections are remembered "in AI Discover, so it won't keep turning up."
- Framed as a "test kitchen": some experiences "may even make their way into the main Netflix experience."
- Rollout: US, members using Netflix in English on supported TVs, "gradually" over the coming weeks. Entry point: "Discover" with a red gem icon and a "New" label.

Engineering (TechBlog, 2026-11-17):
- Goal: move from "silent ranking toward steerable discovery". (intro)
- The core is an "agent harness" that decides per request how to combine LLMs with recommendation systems. (intro)
- On the simplest design (an LLM picks titles, writes labels, decides next steps), they say it relies "on probabilistic output where we need governed results". ("Why an intelligence layer?")
- "At our scale, even rare failures happen many times a day." (same)
- Seven challenges are listed: fitting LLMs into a non-LLM product, grounding, slow/unpredictable LLMs, fast-changing models, building for TV, safety/reliability at scale, learning from what members say. (same)
- "LLM calls are the slowest and most expensive part of the system." Outputs are treated "as untrusted input". (challenge 3)
- On TV: "Typing on a TV is hard". TV apps "update slowly", so changes must ship without an app release. Multi-step generation "can take several seconds". (challenge 5)
- Architecture: TV app → Page Server → (async) intelligence layer with a controller (plans, validates, fetches only needed member data from Memory Hub) and an executor (runs the plan). ("System Architecture")
- A plan is "a graph of approved steps". Validation checks every step is approved, every input has a producer, "nothing loops", and the plan "ends in exactly one page". (same)
- Decision 1: design around LLMs instead of dropping them in "as rankers". (Key Decisions)
- Decision 2: wrap existing systems (search, large-scale ranking, catalog metadata) as composable "capabilities". Too-fine capabilities give the planner "more ways to go wrong"; too-coarse ones limit composition.
- Decision 3: "plan-and-execute", not a reason-act loop. "An LLM can propose the path, but code decides whether it runs." A slow planner or a failed check falls back to a tested plan.
- Decision 4: model-agnostic. Per-task model settings "we can override live". Candidates are scored by automated checks and LLM judges before a swap.
- Decision 5: async page generation. The press returns immediately, the TV shows a "thinking state", and the server notifies the TV when the result is ready.
- Decision 6: safety in code, not prompts. The planner uses typed placeholders that the controller fills after validation, which "also protects against prompt injection".
- Decision 7: memory. MemberLLM pre-generates taste summaries off the request path. Member tuning choices "apply right away and carry across visits" (Memory Hub).
- In this version there is "no free-text input or open-ended chat", to keep "the LLM's job narrow by design". ("The member holds the remote")
- Open questions they name: "How much do members want to shape their recommendations?" and how cost and latency hold "as we ramp traffic". ("What's next")

Timeline (Netflix primary sources):
- 2026-07-31: TechBlog "GenRec: Towards LLM-Native Recommendation at Netflix" (LLM-backed ranker). Date from the daily.dev index of the post, not verified on Medium: https://netflixtechblog.com/genrec-towards-llm-native-recommendation-at-netflix-f20be6f643e3
- 2026-10-14: TechBlog "Integrating Netflix's Foundation Model into Personalization Applications" (RSS pubDate).
- 2026-11-03: AI Discover announced (newsroom).
- 2026-11-17: this engineering post.
- Earlier org context: Lenny's Podcast with Netflix CPTO Elizabeth Stone, 2026-07-19 (transcript paywalled).

## Mechanism

Member presses a theme with the remote → Page Server acknowledges at once and the TV shows a thinking state → controller gathers context (time of day, member taste summary, stated feedback) → picks a tested plan or an LLM-drafted one (a router decides) → validates the plan graph → executor runs typed steps in parallel with deadlines and fallbacks (retrieval and ranking pick real titles; narrow LLM calls write row titles, explanations and next themes) → output is checked and sanitised → the TV is notified and fetches the page → a structured record of the request feeds offline evaluation and replay. Member tuning ("don't recommend") is written to Memory Hub and shapes later requests.

## Alternatives & tradeoffs mentioned or implied

Reported:
- **LLM does everything vs. governed harness.** Faster to build, but probabilistic and ungoverned. Netflix chose the harness.
- **LLM as a drop-in ranker on today's latency budgets vs. redesigning the product around LLMs.** They chose the redesign. (GenRec is the ranker path, run in parallel.)
- **Reason-act agent loop vs. plan-then-execute.** The loop is flexible but unbounded. They chose plan-then-execute with fallback.
- **Synchronous vs. async serving.** Async avoids tying up threads and keeps the serving path healthy.
- **Rules in prompts vs. rules in code.** Prompts make rules "probabilistic".
- **Free-text chat vs. remote-only themes.** Free text was deferred, to keep the LLM's task narrow.
- **Capability granularity.** Fine-grained vs. coarse capabilities trade planner error rate against composability.

Interpretation (ours):
- Product bet: will members steer or lean back? Netflix names this as open. A key metric to challenge is whether time-to-play falls for AI Discover users, or whether the thinking-state wait costs plays.
- Why TV-first, when typing is hardest there? Possibly because TV is where most viewing and lean-back choosing happen. The source does not say why.
- Test: an A/B holdout on the "Tune Your Recommendations" signal. Do explicit rejections improve the main home page if fed back, or only inside AI Discover (which is where the newsroom says they are remembered)?

## Screenshots/images

From the TechBlog (Medium CDN):
- https://cdn-images-1.medium.com/max/1000/1*MSAqZ2TgZxKfGifhug2wuA.gif is an animated GIF near the top of the post, most likely the AI Discover TV UI in use (not inspected).
- https://cdn-images-1.medium.com/max/1024/1*A1hYFSHsZ3lenwBF0nBELg.jpeg is the "System Architecture Diagram".
- https://cdn-images-1.medium.com/max/1024/1*d9BOSs7HRW58yFg3ZH99Tg.jpeg is the image under Decision 3 (plan-first). Probably a plan/router diagram; no caption.
- https://cdn-images-1.medium.com/max/1024/1*E0CdsG6_dmd8jQcAKOqdxA.jpeg is the "Async Sequence Diagram".
Reuse: no licence stated, so treat as all rights reserved. Reconstruct the architecture as an original flow diagram labelled "reconstruction".

From the newsroom (press assets, Netflix Media Center Terms apply):
- https://images.ctfassets.net/4cd45et68cgf/4sev3PTKFV9Pf9S9qLijE4/f55e962bb248247c5ec5a3467a13dbf6/AIDiscover-Hero-1440x810.gif is the hero GIF.
- https://images.ctfassets.net/4cd45et68cgf/5I9Fh7AnLJZFPMhnqAf8pb/95bdcd59b808531eecec8cecffa7411c/AIDiscover-ProductDemo-1440x810.gif is a product demo GIF of the real UI.
Reuse: display unaltered with credit under the Media Center licence ("professional duties", no modifications). Annotation overlays would count as modification, so put annotations beside the image, not on it, or get permission.

## Related primary sources

- Newsroom launch post: https://about.netflix.com/en/news/introducing-ai-discover
- Help Center: http://netflix.com/ai-discover
- GenRec (TechBlog): https://netflixtechblog.com/genrec-towards-llm-native-recommendation-at-netflix-f20be6f643e3 ; arXiv paper "GenRec: An LLM-Backed Recommendation Ranker at Netflix": https://arxiv.org/pdf/2608.10257 (not read in full)
- Integrating Netflix's Foundation Model into Personalization Applications (2026-10-14): https://netflixtechblog.com/integrating-netflixs-foundation-model-into-personalization-applications-cf176b5860eb
- TechBlog RSS: https://netflixtechblog.com/feed
- Netflix Media Center Terms: https://help.netflix.com/en/legal/media-terms-and-conditions
- Lenny's Podcast, Elizabeth Stone (Netflix CPTO), 2026-07-19 (paywalled transcript): https://www.lennysnewsletter.com/p/netflix-cpto-on-ai-and-the-future
