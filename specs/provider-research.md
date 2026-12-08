# Provider research: voice, LLM costs, hosting

Checked 2026-12-06. Every price below was read from the cited page on that date. Figures that could not be confirmed on an official page are marked **(unverified)**. Prices are USD and exclude tax.

**Bottom line**
- **v1 LLM cost: about $11/month with the Batch API, about $22/month without it.** This assumes Claude Sonnet 5.5 for stories and Claude Haiku 5.5 for ingestion. Hosting is $0 on free tiers.
- **Vercel Hobby can run the 08:00 and 18:00 America/Los_Angeles schedule.** Use Vercel **Schedules** (beta), which accept an IANA `timezone` and run on Hobby. The fallback is 4 legacy UTC crons plus an LA-hour check in the handler.
- **Picks for the deferred voice and video work:**
  - Narration: Google **Chirp 3: HD**
  - Speech-to-text and voice questions: **Deepgram Nova-3**
  - Reels: **Remotion**
- **Vendors that have shut down:** PlayHT is gone. Hume's TTS and EVI APIs appear to have shut down on 2026-11-13. Do not build on either.

---

## 1. Voice, text and video providers (deferred past v1)

### 1a. Text-to-speech, speech-to-text and realtime

| Provider | Price | Free tier | Latency (published) | Quality and fit notes | Source |
|---|---|---|---|---|---|
| **ElevenLabs** TTS | Flash/Turbo **$0.04 / 1K chars** (~$0.04/min). Multilingual v2, v3 and v4 **$0.08 / 1K chars** | 10K chars/month on v3/v4/Multilingual v2, 20K on Turbo-class models, plus 4.5 h of Scribe batch transcription. Paid plans: Starter $6/month (75K chars), Creator $22/month (275K chars) | Flash/Turbo "~75ms". v4 Turbo ~100ms. v3 Conversational ~280ms | The reference for expressive narration. It is the most expensive per character in this table. | https://elevenlabs.io/pricing/api |
| **ElevenLabs** STT (Scribe) | Batch **$0.20/h**. Realtime (Scribe v2 Realtime / v3 Live) **$0.22/h** | 4.5 h of batch on Free | Scribe v2 Realtime ~150ms | Cheap, and fits if TTS is already on ElevenLabs. | https://elevenlabs.io/pricing/api |
| **OpenAI** TTS | `tts-1` **$15 / 1M chars**. `tts-1-hd` **$30 / 1M chars**. `gpt-4o-mini-tts`: $0.60 / 1M text tokens in, $12 / 1M audio tokens out | No free tier found | (unverified) | `gpt-4o-mini-tts` can be steered with instructions. Cheap. | https://developers.openai.com/api/docs/pricing |
| **OpenAI** STT | `whisper-1` **$0.006/min**. `gpt-4o-transcribe` $0.006/min. `gpt-4o-mini-transcribe` **$0.003/min**. `gpt-transcribe` $0.0045/min. `gpt-realtime-whisper` (streaming) $0.017/min | None | (unverified) | `gpt-4o-mini-transcribe` is the cheapest accurate batch option. | https://developers.openai.com/api/docs/pricing |
| **OpenAI** Realtime (speech-to-speech) | `gpt-realtime-2.1`: $32 / 1M audio tokens in, $64 / 1M out. `gpt-realtime-2.1-mini`: $10 in, $20 out. Per-minute cost not published (unverified) | None | (unverified) | Fits the future PM sparring feature. Too expensive for simple voice questions. | https://developers.openai.com/api/docs/pricing |
| **Whisper, self-hosted** | $0 licence (MIT). You pay for compute (GPU cost unverified) | n/a | Depends on hardware | Cannot run sensibly in a Vercel function (300s limit, no GPU). The hosted API is cheaper at this scale. | https://github.com/openai/whisper (LICENSE: MIT) |
| **Cartesia** (Sonic TTS, Ink STT) | 1 credit = 1 char. Page estimates ~750–800 credits per minute of audio. Plans: Pro **$5/month = 100K credits**, Startup $49/month = 1.25M credits, Scale $299/month = 8M credits. Ink STT: 3 credits per second, or "$0.40/h on Scale" | Free: 20K credits/month | Sonic-3.6: "first audio in under 90ms" | Very low latency. Monthly credit buckets are awkward for spiky use. | https://cartesia.ai/pricing , https://cartesia.ai/sonic |
| **Deepgram** TTS | Aura-2 **$0.030 / 1K chars**. Flux TTS $0.045 / 1K chars | **$200 credit**, no expiry, no card | Flux TTS "as low as 80ms". No figure published for Aura-2 | The $200 credit covers months of experimentation. | https://deepgram.com/pricing , https://deepgram.com/product/text-to-speech |
| **Deepgram** STT | Nova-3 streaming **$0.0048/min** (promo, normally $0.0077). Nova-3 pre-recorded $0.0043/min. Flux streaming $0.0065/min. Voice Agent API $0.075/min | Same $200 credit | (unverified) | Strong streaming STT. Flux is built for conversational turn-taking. | https://deepgram.com/pricing |
| **AssemblyAI** | Pre-recorded: STT-3.7 **$0.21/h**, Universal-2 $0.15/h. Streaming: STT-3.7-Realtime $0.30/h, billed on open session time. TTS-1 $15 / 1M chars | **$50 credit** | (unverified) | Streaming bills while the socket is open, so close idle sessions. | https://www.assemblyai.com/pricing |
| **Google Cloud TTS** | **Chirp 3: HD $30 / 1M chars**. Neural2 $16 / 1M. WaveNet and Standard $4 / 1M. Studio $160 / 1M. Gemini 3.8 Flash TTS (preview): $0.50 / 1M text tokens in, $9 / 1M audio tokens out through 2026-12-31, then $1 and $18 from 2027-01-01 | Chirp 3: HD **1M chars/month free**. WaveNet and Standard 4M/month. Neural2 1M/month | (unverified) | Chirp 3: HD is the LLM-based tier. The free allowance covers on-demand narration. | https://cloud.google.com/text-to-speech/pricing |
| **Azure AI Speech** | Neural TTS **$15 / 1M chars**, Neural HD $22 / 1M, real-time STT $1/h. These values come from Azure's pricing-calculator data feed; the public page shows "$-" placeholders, so units are inferred (unverified) | F0 tier: 0.5M neural chars/month and 5 h STT/month (from the public page) | (unverified) | A solid alternative. The billing setup is heavier than the others. | https://azure.microsoft.com/en-us/pricing/details/cognitive-services/speech-services/ |
| **PlayHT** | **Shut down. Do not use.** | n/a | n/a | Secondary reporting: Meta hired the PlayAI team in July 2025, the API stopped serving requests on 2025-07-26, and the service shut down on 2025-12-31. No official notice was found, so the dates are (unverified) | https://texttolab.com/blog/play-ht-shutdown-alternatives , https://fliki.ai/blog/playht-alternative |
| **Hume** (Octave TTS, EVI) | **TTS and EVI appear to be shut down. Do not use.** | n/a | n/a | Third-party reports say Hume posted a "TTS and EVI API sunset notice" on 2026-10-02, with access ending 2026-11-13. Hume's own changelog page no longer shows a TTS notice. Hume's old TTS docs URL (`dev.hume.ai/docs/text-to-speech-tts/overview`) now redirects to the Audio Decisions API. The exact date is (unverified) | https://fish.audio/hume-tts-alternative , https://www.stork.ai/blog/hume-ai-alternatives-2026 |

### 1b. Video and reels

| Provider | Price | Free tier | Fit | Source |
|---|---|---|---|---|
| **Remotion** (programmatic React video) | Free Licence covers "individuals and companies of up to 3 people". Larger companies need a Company Licence: Automators **$0.01 per render with a $100/month minimum**, or Creators $25/month per seat | **Free for this project** (one individual) | **Best fit for reels.** Slides are already React, so you render the story's slides, captions and narration audio to MP4. Render infrastructure (Remotion Lambda or a local machine) costs extra (unverified). | https://www.remotion.dev/license |
| **HeyGen** (avatar video) | API is prepaid pay-as-you-go. Third-party figures put it around **$1–7 per minute** depending on the avatar engine (unverified; HeyGen's official rate table was not readable) | "HeyGen does **not** offer free API credits starting Feb 2026" | A talking-head presenter. Too expensive for 10 stories a day. | https://help.heygen.com/en/articles/10060327-heygen-api-pricing-explained |
| **Synthesia** | Starter $19/month (~12 min/month), Pro $89/month (~60 min/month). API access is shown only on Team and Enterprise ("Up to 360 minutes of Studio video / year"). Team price not captured (unverified) | Basic $0: 10 min/month of Studio video | Avatar video with an enterprise focus. Poor fit. | https://www.synthesia.io/pricing |
| **Runway** (generative video) | Credits cost **$0.01 each**. Gen-4 Turbo uses 5 credits per second ($0.05/s). Gen-4.5 uses 12 credits per second ($0.12/s). Veo 3.1 uses 20–40 credits per second | Not listed | Good for B-roll or cover clips, not for explainers. A 10-second Gen-4 Turbo clip costs about $0.50. | https://docs.dev.runwayml.com/guides/pricing/ |

### 1c. Recommendation (when voice and video come off the deferred list)

| Need | Pick | Why | Expected cost |
|---|---|---|---|
| **Narration** (read a story aloud) | **Google Cloud TTS, Chirp 3: HD** | Natural LLM-based voices at $30 / 1M chars, with **1M chars/month free**. On-demand narration fits in the free tier. Upgrade path: ElevenLabs Flash ($0.04 / 1K chars) if the voice quality is not good enough. | $0 on demand. About $15/month to pre-narrate every story (see section 4). |
| **STT / voice questions** | **Deepgram Nova-3 streaming** (Flux if turn-taking matters) | $0.0048/min and a **$200 free credit**. Streaming suits a hold-to-ask button. Alternative: OpenAI `gpt-4o-mini-transcribe` at $0.003/min for upload-then-transcribe. | About $1/month at ~200 min/month. Covered by the free credit for years. |
| **Reels** | **Remotion** | Free for an individual. It reuses the React slide components and pairs with the narration MP3 and word-level captions from STT. | $0 licence. Render compute (unverified). |

---

## 2. LLM generation costs (Anthropic)

### 2a. Current models (verified)

| Model | API ID | Input / MTok | Output / MTok | Batch in / out | Cache write 5m / 1h | Cache hit |
|---|---|---|---|---|---|---|
| Claude Opus 5.5 | `claude-opus-5-5` | $4 | $20 | $2 / $10 | $5 / $8 | $0.20 (0.05x) |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | $2 | $10 | $1 / $5 | $2.50 / $4 | $0.10 (0.05x) |
| Claude Haiku 5.5 (prompts ≤100K tokens) | `claude-haiku-5-5` | $0.10 | $0.50 | $0.05 / $0.25 | $0.125 / $0.20 | $0.01 |
| Claude Haiku 5.5 (prompts >100K tokens) | `claude-haiku-5-5` | $0.50 | $2.50 | $0.25 / $1.25 | $0.625 / $1 | $0.05 |
| Claude Fable 5.2 (top tier, for reference) | `claude-fable-5-2` | $8 | $40 | $4 / $20 | $10 / $16 | $0.20 |

Sources: https://platform.claude.com/docs/en/about-claude/pricing and https://platform.claude.com/docs/en/models/overview (checked 2026-12-06).

**Notes on pricing and limits**
- **Batch discount:** the Batch API is 50% off both input and output. Most batches finish in under 1 hour, but a batch can take up to 24 hours before it expires. Results stay available for 29 days. Source: https://platform.claude.com/docs/en/build-with-claude/batch-processing
- **Caching and batch stack:** prompt-caching discounts combine with the batch discount.
- **No free tier:** the API has no free tier. The minimum credit purchase is $5.
- **Tokenizer:** Claude 4.7 and later models use a tokenizer that produces about 30% more tokens for the same text. The token counts below are already in Claude tokens.
- **Thinking:** Sonnet 5.5 and Haiku 5.5 use adaptive thinking, and thinking tokens are billed as output. Sensitivity row 4 in the next table covers this.

### 2b. Assumptions

| Item | Assumption |
|---|---|
| Stories | 10/day × 30 days = **300 stories/month**, about 20 slides each |
| Story input | 6,000 tokens of source article + 3,000 tokens of system prompt, rubric and schema = **9,000 tokens** |
| Story output | **5,000 tokens** (slides, mind-map JSON, timeline JSON, PM opinion). The brief's range is 4–6K |
| Ingestion | **100 items/day** × 30 = **3,000 items/month** (top of the 60–100 range) |
| Ingestion input | 2,000 tokens of excerpt + 500 tokens of instructions = **2,500 tokens** |
| Ingestion output | **300 tokens** (classification, summary, company tags, dedupe hints) |

### 2c. Monthly cost math

**Story generation**
- Input: 300 × 9,000 = **2.7M tokens**
- Output: 300 × 5,000 = **1.5M tokens**

| Story model | Standard | Batch API |
|---|---|---|
| **Sonnet 5.5** (recommended) | 2.7 × $2 = $5.40, plus 1.5 × $10 = $15.00, total **$20.40** | 2.7 × $1 = $2.70, plus 1.5 × $5 = $7.50, total **$10.20** |
| Opus 5.5 | 2.7 × $4 = $10.80, plus 1.5 × $20 = $30.00, total **$40.80** | $5.40 + $15.00 = **$20.40** |
| Haiku 5.5 (quality risk) | 2.7 × $0.10 = $0.27, plus 1.5 × $0.50 = $0.75, total **$1.02** | **$0.51** |

**Ingestion with Haiku 5.5**
- Input: 3,000 × 2,500 = **7.5M tokens**
- Output: 3,000 × 300 = **0.9M tokens**

| Ingestion | Standard | Batch API |
|---|---|---|
| Haiku 5.5, excerpt only | 7.5 × $0.10 = $0.75, plus 0.9 × $0.50 = $0.45, total **$1.20** | **$0.60** |
| Haiku 5.5, full article (6.5K tokens in) | 19.5 × $0.10 = $1.95, plus $0.45, total **$2.40** | **$1.20** |

**Totals (Sonnet 5.5 stories + Haiku 5.5 excerpt ingestion)**

| Scenario | Standard | Batch |
|---|---|---|
| Base | $20.40 + $1.20 = **$21.60/month** | $10.20 + $0.60 = **$10.80/month** |
| Add prompt caching of the 3K-token system prompt | About $20.30 (saves ~$1.30) | About $9.70 |
| Output is 30% higher than assumed | ≈ **$26.50** | ≈ $13.30 |
| Thinking adds 3K output tokens per story (sensitivity row 4) | +0.9M × $10 = **+$9.00** | +$4.50 |

**How the caching figure was worked out**
- Each run has ~5 stories inside one 5-minute window, so the system prompt is written to cache once and read 4 times.
- Over a month that is 60 writes × 3K × $2.50/M = $0.45, plus 240 reads × 3K × $0.10/M = $0.07.
- Without caching the same tokens cost 0.9M × $2 = $1.80.

**Batch fits the schedule:** submit the batch about 2 hours before publication and collect the results at 08:00 and 18:00. If a batch has not finished in time, publish the stories that are ready and roll the rest into the next slot.

---

## 3. Hosting and scheduling

### 3a. Vercel Hobby vs Pro

| | Hobby | Pro | Source |
|---|---|---|---|
| Price | $0 | **$20/month per developer seat**, includes $20 of usage credit | https://vercel.com/pricing |
| Legacy Cron Jobs | **100 per project**, minimum interval **once per day**, precision **per-hour (±59 min)**. "0 1 * * *" fires anywhere from 1:00 to 1:59 | 100 per project, once per minute, per-minute precision | https://vercel.com/docs/cron-jobs/usage-and-pricing |
| **Schedules** (beta, replacing Cron Jobs) | **IANA timezone per schedule, follows DST.** Jitter is always 15 minutes. Most frequent cron is every 15 minutes. Limits: 100 static schedules per deployment, 1,000 per team, **5,000 runs per billing period** | 1–15 minute jitter (default 1). Runs every minute | https://vercel.com/docs/schedules , https://vercel.com/docs/schedules/limits , https://vercel.com/docs/schedules/concepts |
| Function max duration (Fluid compute) | **300s** (default and maximum) | 300s default, **800s** maximum, 1,800s in beta | https://vercel.com/docs/functions/limitations |
| Included usage | 1M function invocations, 4 Active CPU-hours, 100 GB data transfer | Usage-based against the credit | https://vercel.com/docs/plans/hobby |
| Retries on scheduled runs | None for path or function targets. Queue-topic targets retry | Same | https://vercel.com/docs/schedules/concepts |

**Verdict: Hobby is enough for v1.** Twice-daily runs are allowed on either mechanism.
- **Legacy crons:** each cron runs once a day, so you need several crons. Runs can land anywhere in the scheduled hour.
- **Schedules:** declare one timezone-aware schedule. Hobby jitter means a run lands between 08:00 and 08:15.
- **What still pushes you to Pro:**
  - the 300s function cap if story generation runs synchronously
  - the need for minute precision
  - the Hobby plan's fair-use terms for anything commercial (the limits pages checked here did not state a non-commercial restriction; check the Vercel terms (unverified))

### 3b. DST approach for 08:00 and 18:00 America/Los_Angeles

**Option A (preferred): Vercel Schedules with a timezone.** It needs no DST logic and uses about 4 schedules × 30 days = 120 runs/month, against Hobby's 5,000.

```json
{
  "schedules": {
    "submit-am":  { "schedule": "0 6 * * *",  "timezone": "America/Los_Angeles", "path": "/api/ingest" },
    "publish-am": { "schedule": "0 8 * * *",  "timezone": "America/Los_Angeles", "path": "/api/publish" },
    "submit-pm":  { "schedule": "0 16 * * *", "timezone": "America/Los_Angeles", "path": "/api/ingest" },
    "publish-pm": { "schedule": "0 18 * * *", "timezone": "America/Los_Angeles", "path": "/api/publish" }
  }
}
```

The 06:00 and 16:00 slots submit the Claude batch. The 08:00 and 18:00 slots collect the results and publish. Schedules are in beta, and delivery can occasionally be duplicated. Make handlers idempotent using the execution ID or a slot key.

**Option B (fallback): legacy Vercel Cron in UTC, with a guard in the handler.** It uses **4 crons** against Hobby's 100, each once a day, which is allowed.

| LA slot | PDT (UTC−7) | PST (UTC−8) | Crons |
|---|---|---|---|
| 08:00 | 15:00 UTC | 16:00 UTC | `0 15 * * *`, `0 16 * * *` |
| 18:00 | 01:00 UTC (next day) | 02:00 UTC (next day) | `0 1 * * *`, `0 2 * * *` |

```ts
const parts = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', hour: 'numeric', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit',
}).formatToParts(new Date());
const get = (t: string) => parts.find(p => p.type === t)!.value;
const hour = Number(get('hour'));
if (hour !== 8 && hour !== 18) return new Response('no-op (DST twin)', { status: 200 });
const slotKey = `${get('year')}-${get('month')}-${get('day')}-${hour}`; // unique in DB, so a slot runs at most once
```

**Why the guard is safe:**
- Hobby fires a cron anywhere within its hour (±59 min). A 15:00 UTC cron therefore runs between 08:00 and 08:59 PDT, and the LA hour is still 8.
- In PST the same cron runs at 07:xx and does nothing. Its twin at 16:00 UTC handles the 08:00 slot.
- Each slot can start up to 59 minutes late.
- `Temporal.Now.zonedDateTimeISO('America/Los_Angeles').hour` gives the same result where Temporal is available.

**Option C (alternatives):**

| Scheduler | Timezone support | Free tier | Caveats | Source |
|---|---|---|---|---|
| Upstash QStash | **Yes**: `CRON_TZ=America/Los_Angeles 0 8,18 * * *` | 1,000 messages/day, **10 active schedules**. Pay-as-you-go $1 per 100K messages | Calls your Vercel endpoint, so the 300s Hobby limit still applies | https://upstash.com/pricing/qstash , https://upstash.com/docs/qstash/features/schedules |
| GitHub Actions `schedule` | **Yes**: optional `timezone:` key with an IANA name | Free minutes depend on repo and plan (not checked) | Minimum every 5 minutes. "Can be delayed during periods of high loads". Top of the hour is busiest, so schedule at :05. Disabled after 60 days of inactivity in **public** repos | https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows |
| Inngest | **Yes**: `TZ=America/Los_Angeles 0 8,18 * * *` | Hobby: 50,000 executions/month, 5 concurrent steps, $0 | Step functions avoid the 300s limit by splitting work into steps | https://www.inngest.com/docs/guides/scheduled-functions , https://www.inngest.com/pricing |

### 3c. Database free tiers

| | Supabase Free | Neon Free |
|---|---|---|
| Storage | 500 MB database, 1 GB file storage | 1 GB Postgres per project (20 GB across projects), 5 GB object storage |
| Compute | Shared CPU, 500 MB RAM | 100 CU-hours per project per month. Compute pauses when they run out |
| Egress | 5 GB, plus 5 GB cached | 5 GB per project |
| Auth / extras | 50,000 MAU, 500K Edge Function invocations, 2 active projects | 100 projects, 10 branches per project |
| Idle behaviour | **Paused after 1 week of inactivity** | Compute scales to zero after 5 minutes idle, cannot be disabled. It wakes on the next query |
| Next tier | Pro from $25/month | Launch: pay-as-you-go, $0.106/CU-hour, $0.35/GB-month (page estimates ~$15/month) |
| Source | https://supabase.com/pricing | https://neon.com/pricing |

**Fit:**
- Both work for v1.
- **Supabase** includes Auth for cross-device memory. Twice-daily cron writes should count as activity and prevent the 7-day pause; Supabase's exact definition of "activity" was not checked (unverified).
- **Neon** has no pausing risk and more storage. You would need separate auth.
- For a single user, Supabase Free is the simplest choice.

---

## 4. Monthly cost against the $100 target

| Line item | **Lean v1** | v1 worst case (no batch, Opus 5.5) | **With narration (future)** | Premium narration (future) |
|---|---|---|---|---|
| Vercel | Hobby $0 | Hobby $0 | Pro $20 (longer functions, minute precision) | Pro $20 |
| Database | Supabase Free $0 | $0 | $0 | $0 |
| Scheduler | Vercel Schedules $0 | $0 | $0 | $0 |
| Story LLM | Sonnet 5.5 batch **$10.20** | Opus 5.5 standard $40.80 (+$18 thinking buffer) | Sonnet 5.5 batch $10.20 | Sonnet 5.5 batch $10.20 |
| Ingestion LLM | Haiku 5.5 batch **$0.60** | Haiku 5.5 standard, full text $2.40 | $0.60 | $0.60 |
| Narration (1.5M chars/month: 300 stories × 20 slides × ~250 chars) | n/a | n/a | Chirp 3: HD: (1.5M − 1M free) × $30/M = **$15.00** | ElevenLabs Flash: 1,500 × $0.04 = **$60.00** |
| Voice questions STT (~200 min/month) | n/a | n/a | Deepgram Nova-3: 200 × $0.0048 = $0.96 (covered by the $200 credit) | $0.96 |
| Reels | n/a | n/a | Remotion licence $0. Render compute (unverified) | $0 + compute |
| **Total** | **≈ $10.80** | **≈ $61** | **≈ $47** | **≈ $92** |
| Headroom vs $100 | $89 | $39 | $53 | $8 (too tight) |

**Cost-control notes for the cost tracker**
- **Read real costs from the API.** Log `usage` (input, output, cache_read, cache_creation tokens) from every Claude response and multiply by the table in section 2a.
- **Narrate on demand, not up front.** Generate audio only for stories you open, about 3/day ≈ 450K chars/month. That stays inside Chirp 3: HD's 1M free chars ($0), or costs $18 on ElevenLabs Flash.
- **Stay on standard Anthropic models.** Fast mode (Opus 5.5 $8/$40) and US-only inference (`inference_geo: "us"`, 1.1x) both raise prices. Neither is needed.

## Figures that could not be verified
- **Azure:** exact pay-as-you-go TTS and STT rates. The public page shows "$-". The values used came from Azure's calculator data feed, with units inferred.
- **HeyGen:** official per-minute API rates (page unreadable). The $1–7/min range is third-party.
- **Synthesia:** Team plan price.
- **PlayHT and Hume:** exact shutdown dates come from secondary sources.
- **Missing latency figures:** OpenAI TTS, Google, Azure, AssemblyAI, Deepgram Aura-2.
- **OpenAI Realtime:** per-minute cost.
- **Remotion:** render compute cost.
- **Self-hosted Whisper:** GPU cost.
- **Supabase:** definition of "inactivity".
- **Vercel Hobby:** commercial-use terms.
- **GitHub Actions:** free minutes.
