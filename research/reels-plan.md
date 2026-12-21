# Reels: every story gets a 60-second narrated reel (plan, 2026-12-20)

Owner, 2026-12-20: "from now on every new story gets this reel format too and I can switch the app to reading
mode or this reel mode — create a template system — matching world topics, brand coloured worlds and more
interactions in a story as needed." Prototype: `research/shorts-voice/` (10 demo reels). Standing rules: no camera
movement (locked-off shot per sentence, hard cuts), six Kokoro voices in rotation, never the browser voice.

## What the owner gets
- A **Read | Watch** switch in the top strip. Read = today's slides. Watch = the feed plays each story's reel
  full-screen; swipe up for the next story. A story without a voiced reel yet shows its slides (marked "reel coming").
- Every newly published story gets a reel automatically: script ~1 h after it publishes, voice at the next
  voice-worker run (twice a day, after each collect).
- Reel interactions: tap to pause/play, mute, captions on by default, tap a sentence chip in the progress bar
  to jump, an end poll (two answers to the closing question), "Read the story" opens it in Read mode at the
  short version, replay moves to the next voice.

## Data
- `story.json.reel` (shared/reel.ts): `{ v, title, sides, brand?, sticker, poll, lines: [{ text, show: Beat }],
  world, cast, voice, audio? }`. `audio` = `{ voice, duration, lines: [{start,end}], tag }`, added by the voice worker.
- Beats: hero(pose) · wide · left/right(open|block) · big · bars · list · date · meter · chart · twin · swarm · end.
  Each beat is one fixed camera set-up; the engine never moves the camera.
- The generator's JSON schema omits `reel` (like `short`).

## Pipeline (server/reel.ts, modelled on server/short.ts)
1. `reelTick` on every cron tick and feed open: published, non-private stories published after REEL_SINCE with
   no `reel` → one Message Batch (Sonnet, batch price), at most 2 tries per story, skipped when month-to-date +
   worst case would pass MONTHLY_CAP. Jobs in `short_jobs` with a new `kind` column ('short' | 'reel').
2. The writer sees the story's short version (or slides) and returns a ReelScript by tool call. Rules: 120–190
   words, 10–20 sentences, sentences ≤ 22 words, every number must appear in the story, no quotes, no names of
   people not in the story, last line is the `end` beat and a question, at least 5 non-`hero` beats.
3. `checkReel`: schema, word counts, **every number in the reel appears in the story** (shared/reel.ts
   `reelNumbers`), banned words list from lint, ends with `end`. Failing scripts are retried once.
4. Template (server/reel-template.ts, deterministic): world by topic (keywords in subjects, competencies,
   publisher and text: payments/fintech → neon, health/bio → snow, chips/infra/compute/space → moon,
   pricing/strategy/business model → paper, retail/consumer/commerce → toytown, logistics/supply/shipping/trade → harbor,
   sports/media/entertainment/creator → stadium, cost/spend/ops/finance → desert, else rotate), cast and voice by
   rotation over the count of reels written, brand colours: the company's `color` when the library has one,
   else the writer's hex for that side (validated), else the world default.

## Voice (GitHub Action `reel-voice.yml`, like audit-worker)
- Runs at 03:47 and 15:47 UTC (after each collect) and on dispatch. `GET /api/reel/pending` (Bearer AUDIT_SECRET)
  → for each: Kokoro (Python 3.12, kokoro-onnx, model cached with actions/cache) renders one mp3 with per-line
  timings → `POST /api/reel/audio?id=` (body: mp3, header: timings JSON) → private Vercel Blob `reel/<id>-<tag>.mp3`,
  `reel.audio` written. ~2–3 min per run, inside the free 2,000 minutes with the audit worker.
- `tools/reel-voice.py` does the same locally (backfill, and when the Action is not set up yet).
- `GET /api/reel/:id/audio`: streams the private blob to signed-in users (same auth as /api/story), long cache.

## App (prototype/src/reel/)
- `mode.ts`: 'read' | 'watch' in localStorage + event (like depth.ts). Switch in the Strip.
- `ReelView.tsx`: shown instead of StoryView in Watch mode when the story has `reel.audio`. Only the active reel
  creates a WebGL renderer (three.js, lazy-loaded so Read mode's bundle is unchanged); neighbours show a title card.
- `engine/`: kit (props, characters), worlds (8), casts (4), beats, static camera, colour by side, captions.
- First play needs a tap (browser audio rule); after that, swiping to the next reel autoplays.

## Cost
~$0.02–0.04 per story for the script (batch Sonnet); voice and playback free. ~$4–9/month at 4–10 stories a day.

## Checks before the owner sees it
- Unit tests: schema, checkReel (numbers, lengths, end beat), template choice, reelTick (batch, retry, budget),
  routes (pending, audio upload, audio stream + auth), mode switch, ReelView without WebGL.
- Full suite + typecheck green; `npm run preview` smoke passes.
- Backfill: reels for the newest ~20 stories (data operation), voiced locally, so Watch mode has content.
- Headless check of the preview: Watch mode plays, swipes, poll, "Read the story", Read mode unchanged.
