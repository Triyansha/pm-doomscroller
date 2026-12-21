# Storytime framework (owner brief, 2026-12-21)

Source: @_mariyaps. Storytimes work when they sound like juicy gossip, not a summary or an announcement.
Great gossip runs on tension and release: an emotional journey, not the plot.

## The 7-beat arc
1. **Baseline**: a normal, relatable moment; the starting emotion.
2. **Spike**: the problem, surprise or tension.
3. **Release**: lighten it briefly; make the feeling universal ("you know how that feels").
4. **Peak**: just as they relax, hit harder: the twist, the stakes, "it got worse".
5. **Release**: small relief, humour, a relatable aside.
6. **Spike**: one more hit: a new complication, a reveal, an unanswered question.
7. **Close**: how it changed things / what was learned, for better or worse.

## App stories
- Beats become the slide sequence (short version: about one beat per slide; 5 frames if compressed).
- One short line or idea per frame.
- Release beats carry the poll, question or relatable aside.
- Save the peak/reveal for near the end; close with what changed and one clear CTA.

## Podcast reels
- One specific moment from the episode, not the whole topic. Never "In this episode we discussed...".
- Natural spoken voice, like telling a friend something juicy. Alternate tension and release.
- End with the insight, then a soft CTA to hear the full story.
- Every draft: 3 hook options, script labelled by beat, on-screen text per beat, caption + CTA.

Rule: no lecture, recap or ad voice. If it doesn't create curiosity and an emotional up-down, rewrite it.

## How the pipeline uses it (trial)
- The next 10 new feed stories (not research papers) get `STORYTIME_BLOCK` in the generator's user
  message (server/pipeline/prompt.ts) and `+storytime` on their generator_version; their short
  versions get `STORYTIME_SHORT`. Facts still come only from the source: the drama comes from order
  and framing, never invented scenes. Lint rules unchanged (slide 1 text, slide 2 mindmap, last = opinion).
- Sample: `sample-nvidia-china-halt-gossip.json` (full story + short, written with the arc, not published;
  `oldSlides` is the live version for comparison).
