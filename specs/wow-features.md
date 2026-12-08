# Wow features — proposals for approval

**Date:** 2026-12-06 · Approve or decline each by name (e.g. "Approve Steelman Swipe, Callbacks; decline Company Wrapped").

How to read the cost lines:
- Prices come from `specs/provider-research.md` §2a: Sonnet 5.5 $2/$10 per MTok in/out (Batch $1/$5); Haiku 5.5 $0.10/$0.50.
- Token counts are our estimates, sized like the research's assumptions (300 stories/month).
- The v1 base is about $12/month (`specs/tech-design.md` §10), so the budget has roughly $85 of headroom.

Effort: **S** = a day or two on top of v1, **M** = about a week, **L** = more than a week or needs a new vendor.

### Already in the prototype (baseline, not proposals)
- **Call it:** predict before the reveal.
- **Pick-a-path:** vote on a `paths` slide.
- **Stance:** "I'd back this / I'd argue against" on the opinion slide.
- **XP, levels, streak flame, six badges, skill map.**
- **Core-idea mind map:** the center is the article's core claim and each branch carries a gist; tap to jump to a slide and back.
- **Memory cues** (added after the 2026-12-06 review, now v1): concept icon + one-line hook on every text slide, plus a pull quote, side-by-side numbers or a big number, and a faint echo of the story's mind map behind text slides.
- **Full company page:** every article on a company along a chronological timeline spine (PRD-v2 C2).
- **"You're caught up" end card.**

The proposals below build on these.

**Overlap with memory cues (now in v1).** Some proposals below now partly overlap:
- **Callbacks (9)** should re-ask using the story's hook and mind-map center as the retrieval cue, so the cue you saw is the cue you recall. Cheaper, and no separate generated question is needed for most stories.
- **Cold Open (10)** can be just slide 1 + the core-idea mind map + one call-it + opinion: the map with gists already carries the argument.
- **Daily Stop Cue (12)**'s "one line to rehearse" should be the hook from today's best case.
- **Company Wrapped (8)** overlaps with the full company page's timeline; Wrapped now only adds *your* stances and call-it accuracy on top of it.
- **Evidence Meter (7)** no longer has badges to count visually; it would count the hidden `basis` metadata and list reported claims by source. Lower value now that attribution lives in the wording.
- **Knowledge Loop Trails (3)** is the v1, story-level version of the Concept Constellation (15): trails through `related`, no graph.

---

## 1. Steelman Swipe
- **What it does:** On the opinion slide, swipe left (or tap "Strongest case against") to flip the card. The back shows the best argument *against* our stance, in the same format: a stance of 35 words or fewer, the evidence it leans on, and what would make it right.
- **Why it helps:** Outcome 2 in the brief is "defend a credible alternative". The guide asks you to "voice the strongest counterargument" after you commit (§3.1). Seeing the steelman *after* you take a stance is retrieval plus argument practice, not passive reading.
- **Effort:** S (render) + S (one extra generated field, linted like the rest).
- **Cost impact:** about 300 extra output tokens per story → 90K tokens/month × $5/M (batch) ≈ **$0.45/month**.
- **Prototype:** not built. The opinion slide only has the stance buttons.
- **Decision:** [ ] Approve  [ ] Decline

## 2. Decision Replay
- **What it does:** Your pick-a-path vote and your stance are saved with the date. When a later source reports how the decision played out, the feed shows a short Replay card: what you picked, what the company did, what happened next, and whether your "what would change my mind" signal appeared.
- **Why it helps:** It closes the loop on a prediction, and that feedback is how calibration improves. It also makes old cases resurface for a reason.
- **Effort:** M. Triage has to match new items to open decisions, and Replay is a new 3–4 slide story type.
- **Cost impact:**
  - Matching adds about 200 input tokens to each Haiku triage call: 0.6M × $0.10 ≈ $0.06/month.
  - About 20 Replay cards/month on standard Sonnet (2K in, 500 out) ≈ $0.18/month.
  - Total ≈ **$0.25/month**.
- **Prototype:** partial. The pick-a-path vote and stance are recorded. There is no follow-up.
- **Decision:** [ ] Approve  [ ] Decline

## 3. Knowledge Loop Trails
- **What it does:** The opinion slide ends with up to two "Keep pulling the thread" cards that come from `Story.related`. Each card has a logo and a heading. Every jump you make is kept as a trail. The Progress sheet draws your trail as a small graph of companies and mechanisms you've connected, for example OpenAI ads → Anthropic no-ads → agent commerce.
- **Why it helps:** The owner loves knowledge loops. Linking cases by mechanism trains transfer, which is the "transferability" criterion in the guide's rubric (§2).
- **Effort:** S for the cards. M for the trail graph.
- **Cost impact:** $0. `related` is already filled during generation.
- **Prototype:** the `related` field exists in `types.ts` and is used by one story, but nothing renders it yet.
- **Decision:** [ ] Approve  [ ] Decline

## 4. Interview Mode
- **What it does:** Any story can turn into an Aced-style interview question, such as "You're the PM at Exa. How would you price the agent API?" You type (later, speak) an answer. Claude grades it against the reasoning moves in guide §3 for that competency, shows the one move you missed, and links to the slide that covers it.
- **Why it helps:** It turns reading into the exact output the course trains. It also gives a real signal for the debate-ready self-check, beyond ticking boxes.
- **Effort:** M.
- **Cost impact:** on demand, standard Sonnet. About 7K tokens in (story + rubric) and 800 out ≈ $0.022 per answer. At 3 a day that is ≈ **$2/month**.
- **Prototype:** not built.
- **Decision:** [ ] Approve  [ ] Decline

## 5. Weekly Board Meeting
- **What it does:** Every Sunday at the 08:00 run, a 5–7 slide recap built from *your* week:
  - the cases you finished and the stances you took;
  - your call-it hit rate by competency;
  - one pattern that runs across the cases ("three companies used bundles to fight churn this week");
  - one question to argue next week.
- **Why it helps:** Spaced review and synthesis across cases, which a single case can't give you. It also gives Sunday a ritual that isn't a streak.
- **Effort:** M.
- **Cost impact:** 4 recaps/month in the batch run, about 20K in and 3K out each ≈ **$0.14/month**.
- **Prototype:** not built.
- **Decision:** [ ] Approve  [ ] Decline

## 6. Metric Autopsy
- **What it does:** The metric slide turns into a short drill. "Suppose this metric dropped 10% next quarter. Where do you look first?" You tap through the guide's root-cause order: data integrity → internal vs external → platform, geography, cohort, funnel step. The likely culprit for this case is revealed at the end, along with the counter-metric.
- **Why it helps:** Metrics and execution is the biggest Aced module (46 lessons in guide §8). This trains the exact diagnostic sequence interviewers expect.
- **Effort:** M. It needs a new interaction on the `metric` kind and an optional generated field.
- **Cost impact:** about 400 output tokens on roughly a third of stories → 40K × $5/M ≈ **$0.20/month**.
- **Prototype:** the `metric` slide exists but is static.
- **Decision:** [ ] Approve  [ ] Decline

## 7. Evidence Meter
- **What it does:** A thin bar on slide 1 and on the opinion slide shows how much of the story is what the sources say, my read and proposed tests, counted from the hidden `basis` metadata (no badges are shown on slides any more). Tap it to list the sourced claims with their sources.
- **Why it helps:** You can see at a glance how much of a case is fact and how much is argument. That is outcome 3: discuss the evidence. It also exposes thin stories honestly.
- **Effort:** S.
- **Cost impact:** $0.
- **Prototype:** `basis` exists as hidden metadata; the per-slide badges were removed after the 2026-12-06 review. There is no meter.
- **Decision:** [ ] Approve  [ ] Decline

## 8. Company Wrapped
- **What it does:** A swipeable summary for any company you've read three or more cases about. It shows:
  - the decisions you studied, on one timeline;
  - your stances against what the company actually did;
  - your call-it accuracy on that company;
  - the one metric you'd challenge them on.

  It opens from the company sheet. There is also a year-end edition.
- **Why it helps:** It turns scattered cases into a company point of view you could defend in an interview ("What's Netflix's biggest threat?").
- **Effort:** M.
- **Cost impact:** $0 if built from templates. Add an optional one-paragraph synthesis per Wrapped on standard Sonnet: about $0.01 each.
- **Prototype:** not built. The full company page (timeline of every article) covers the first bullet; Wrapped would add your stances and accuracy.
- **Decision:** [ ] Approve  [ ] Decline

## 9. Callbacks
- **What it does:** Spaced repetition inside the feed. One, three, seven and twenty-one days after you finish a case, a single card is inserted. It re-asks one of that story's call-it questions, or a new question generated with the story. The card shows your earlier answer only after you answer again.
- **Why it helps:** Spaced retrieval is one of the most reliable ways to make learning stick. It directly supports the "can still talk about it a week later" success signal.
- **Effort:** S if it reuses existing call-its. M if it gets its own generated questions.
- **Cost impact:**
  - $0 when reusing call-its.
  - About 200 extra output tokens per story for dedicated callback questions ≈ **$0.30/month**.
- **Prototype:** not built.
- **Decision:** [ ] Approve  [ ] Decline

## 10. Cold Open
- **What it does:** A toggle in the top bar for low-energy moments. Each story shrinks to three slides: the hook, one call-it, and the opinion. Finishing a Cold Open offers "Go deep" to open the full case at slide 2.
- **Why it helps:** It lowers the activation cost on bad-focus days (ADHD-friendly), so the habit survives without the streak turning into pressure. It's still retrieval practice, not just headlines.
- **Effort:** S. It reuses existing slides.
- **Cost impact:** $0.
- **Prototype:** not built.
- **Decision:** [ ] Approve  [ ] Decline

## 11. Earnings Day Live
- **What it does:** The day before a tracked public company reports (Netflix, Uber, Anthropic and the others marked public in `library/companies/README.md`), a single call-it card appears, for example "Will Netflix raise full-year guidance?" The next run after the release publishes a short story: what they said, how it compares to your call, and which decision from earlier cases it tests.
- **Why it helps:** Live stakes and a prediction with a real answer. It also teaches you to read a shareholder letter quickly.
- **Effort:** L. It needs an earnings calendar (source not yet researched) and a faster path than Batch, so it would use the standard API.
- **Cost impact:** about 7 extra stories/month on standard Sonnet × $0.068 ≈ **$0.50/month**.
- **Prototype:** not built.
- **Decision:** [ ] Approve  [ ] Decline

## 12. Daily Stop Cue
- **What it does:** After 30 minutes or three finished cases, whichever comes first, the next swipe shows a calm stop card. It has one line to rehearse from your best case today, a "Done for today" button and a single "one more". Detail is in `specs/PRD-v2.md` §2.2.
- **Why it helps:** The app is meant to replace doomscrolling, not become it. Ending on a recall line also gives you one last retrieval rep.
- **Effort:** S.
- **Cost impact:** $0.
- **Prototype:** not built. It has only a "You're caught up" card at the end of the feed.
- **Note:** this is already a v1 requirement in PRD-v2. Listed here so you can veto or reshape it.
- **Decision:** [ ] Approve  [ ] Decline

## 13. Narrated Reels (deferred)
- **What it does:** Any story becomes a 60–90 second vertical video: the slides animate in sequence, with a narration track and word-level captions. You can watch it hands-free or share it.
- **Why it helps:** A second modality for low-attention moments and walks. It keeps the reel feel the owner wants.
- **Effort:** L.
- **Cost impact** (from provider-research §1c and §4):
  - Remotion licence: $0 for an individual.
  - Render compute: unverified.
  - Narration with Google Chirp 3: HD: $0 on demand, within 1M free chars/month. About $15/month if every story is pre-narrated.
- **Prototype:** not built. Deferred past v1.
- **Decision:** [ ] Approve for v2  [ ] Decline

## 14. Voice Sparring (deferred)
- **What it does:** Hold to talk and argue a case with Claude playing the skeptical exec. It pushes on your weakest of the four outcomes and ends with a scored debrief.
- **Why it helps:** It's the closest thing to the real interview or exec review. Speaking an argument aloud is the final test of "debate-ready".
- **Effort:** L.
- **Cost impact** (from provider-research §1a and §1c):
  - Speech-to-text with Deepgram Nova-3: $0.0048/min (promo), with a $200 free credit.
  - Text-to-speech with Chirp 3: HD: free tier.
  - Claude turns: about $0.02–0.05 per exchange (estimate).
  - Alternative: OpenAI `gpt-realtime-2.1-mini` at $10/$20 per 1M audio tokens. Its per-minute cost is unverified.
  - Do **not** use Hume (TTS/EVI appear shut down as of 2026-11-13) or PlayHT (shut down).
- **Prototype:** not built. Deferred past v1.
- **Decision:** [ ] Approve for v2  [ ] Decline

## 15. Concept Constellation (Graphiti knowledge graph) — V2
- **What it does:** A knowledge graph built with Graphiti connects companies, sources (articles, filings, your private PDFs), stories, people and **concepts** ("price fence", "counter-positioning", "who presses the button"). Tap a concept in a hook or mind-map gist and a constellation opens: every story, source and company linked to it, dated. Each story also shows up to three cross-company connections ("Both are price fences: ChatGPT ads, Exa's two prices").
- **Why it helps:** It turns separate cases into patterns you can carry into an interview or a real decision, which is the guide's "transferability" criterion and the knowledge loops the owner loves. It also makes Knowledge Loop Trails (3) and Callbacks (9) smarter.
- **Effort:** L. A Python worker, a graph database and a second vendor key (OpenAI, for embeddings). Detail: `specs/tech-design.md` §15, PRD-v2 §7.
- **Cost impact:** ≈ **$5–11/month** (Haiku 5.5 extraction, ~6–10 calls per item at ~2,000 items/month; embeddings < $0.10; Neo4j AuraDB Free and GitHub Actions $0). One-time 12-month backfill ≈ $10–35. Running extraction on Sonnet would be ≈ $220/month: avoid. Measure on 20 articles before committing.
- **Prototype:** not built. Moved to V2 on 2026-12-06.
- **Decision:** [ ] Approve for v2  [ ] Decline

---

## Summary

| Name | Effort | Added cost/month | In prototype? |
|---|---|---|---|
| Steelman Swipe | S | ~$0.45 | No |
| Decision Replay | M | ~$0.25 | Partial (vote recorded) |
| Knowledge Loop Trails | S–M | $0 | Partial (`related` field only) |
| Interview Mode | M | ~$2 | No |
| Weekly Board Meeting | M | ~$0.14 | No |
| Metric Autopsy | M | ~$0.20 | Partial (static metric slide) |
| Evidence Meter | S | $0 | Partial (hidden `basis` only) |
| Company Wrapped | M | $0–0.10 | Partial (company timeline page) |
| Callbacks | S–M | $0–0.30 | No |
| Cold Open | S | $0 | No |
| Earnings Day Live | L | ~$0.50 | No |
| Daily Stop Cue | S | $0 | No (caught-up card only) |
| Narrated Reels | L (deferred) | $0–15 + render compute | No |
| Voice Sparring | L (deferred) | ~$1 + Claude turns | No |
| Concept Constellation (Graphiti) | L (V2) | ~$5–11 (+ $10–35 once) | No |

If you approve every v1 candidate (1–12), the total adds about $4/month, which keeps the forecast around $16–23/month against the $100 target.
