// Reels (owner, 2026-12-20): every new story also gets a ~60-second vertical "reel": a narrated script
// where each sentence names a beat (what the screen shows), played by the app's 3D template engine
// (prototype/src/reel). The script is written by server/reel.ts; the voice is rendered by the reel
// voice worker (Kokoro, .github/workflows/reel-voice.yml) and stored privately (GET /api/reel/:id/audio).
//
// Templates: a world (set dressing and light) is matched to the story's topic, a cast (hero and
// sidekick) and a voice rotate, and the two sides of the story get brand colours. The camera never
// moves: one locked-off shot per sentence, joined by hard cuts (owner, 2026-12-20).
import { z } from 'zod';

export const REEL_VERSION = 1;

/** Worlds: set dressing + light. Matched to topic by server/reel-template.ts. */
export const WORLDS = ['toytown', 'neon', 'desert', 'moon', 'snow', 'paper', 'harbor', 'stadium'] as const;
export type World = (typeof WORLDS)[number];
/** Casts: a 3D hero and a flat cut-out sidekick. Rotate story by story. */
export const CASTS = ['robot', 'blob', 'penguin', 'cat'] as const;
export type Cast = (typeof CASTS)[number];
/** Kokoro voices. Rotate story by story; never the browser voice (owner, 2026-12-20). */
export const VOICES = ['af_heart', 'am_michael', 'bf_emma', 'am_fenrir', 'af_nicole', 'bm_george'] as const;
export type Voice = (typeof VOICES)[number];
/** Speech speed per voice, so every reel lands near 60 s (Nicole and George read slowly). */
export const VOICE_SPEED: Record<Voice, number> = { af_heart: 1.06, am_michael: 1.1, bf_emma: 1.06, am_fenrir: 1.06, af_nicole: 1.42, bm_george: 1.18 };

export const POSES = ['idle', 'happy', 'sad', 'think', 'shock'] as const;
const Pose = z.enum(POSES);
// Limits sit a few characters above what REEL_RULES asks for: the signs shrink text to fit, and a label
// three characters over is not worth a failed reel (2026-12-21 backfill: 4 of 6 retries failed on that).
const Short = (n: number) => z.string().min(1).max(n);
const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

/** What one sentence shows. Every beat maps to one fixed camera set-up in the engine. */
export const BeatSchema = z.discriminatedUnion('beat', [
  z.object({ beat: z.literal('hero'), pose: Pose.optional() }).strict(), // close on the two characters
  z.object({ beat: z.literal('wide') }).strict(), // the whole world
  z.object({ beat: z.literal('left'), open: z.boolean().optional(), block: z.boolean().optional() }).strict(), // the left side's landmark
  z.object({ beat: z.literal('right'), open: z.boolean().optional(), block: z.boolean().optional() }).strict(),
  z.object({ beat: z.literal('big'), value: Short(18), label: z.string().max(48).optional() }).strict(), // one big number or word
  z.object({ beat: z.literal('bars'), items: z.array(z.tuple([Short(18), Short(12), z.number().min(0.02).max(1)])).min(1).max(3) }).strict(), // [label, value text, height 0..1]
  z.object({ beat: z.literal('list'), items: z.array(Short(34)).min(2).max(4) }).strict(), // items appear one by one
  z.object({ beat: z.literal('date'), top: Short(20), body: Short(28) }).strict(), // a calendar
  z.object({ beat: z.literal('meter'), to: z.number().min(0).max(1e13), prefix: z.string().max(2).optional(), label: z.string().max(40).optional() }).strict(), // a counter counting up
  z.object({ beat: z.literal('chart'), shape: z.enum(['up', 'down', 'flat', 'spike']), label: z.string().max(40).optional() }).strict(),
  z.object({ beat: z.literal('twin'), a: Short(32), b: Short(32) }).strict(), // two things side by side
  z.object({ beat: z.literal('swarm') }).strict(), // many little copies of the hero
  z.object({ beat: z.literal('end') }).strict(), // the closing question, golden light
]);
export type Beat = z.infer<typeof BeatSchema>;
export type BeatName = Beat['beat'];

export const ReelLineSchema = z.object({ text: z.string().min(2).max(160), show: BeatSchema }).strict();
export type ReelLine = z.infer<typeof ReelLineSchema>;

/** What the writer (LLM) returns. Template fields are chosen by the server, not the model. */
export const ReelScriptSchema = z
  .object({
    title: Short(60),
    sides: z.object({ left: Short(18), right: Short(18) }).strict(), // names on the two landmarks
    brand: z.object({ left: Hex.optional(), right: Hex.optional() }).strict().optional(), // the sides' brand colours, when they are brands
    sticker: Short(48), // the closing question as a sticker
    poll: z.object({ a: Short(28), b: Short(28) }).strict(), // two answers to the closing question, tappable at the end
    lines: z.array(ReelLineSchema).min(10).max(20),
  })
  .strict();
export type ReelScript = z.infer<typeof ReelScriptSchema>;

export const ReelAudioSchema = z
  .object({
    voice: z.enum(VOICES),
    duration: z.number().positive(),
    /** start/end in seconds of each line, same order as `lines` */
    lines: z.array(z.object({ start: z.number().min(0), end: z.number().min(0) }).strict()),
    /** cache-busting tag of the stored file */
    tag: z.string().max(40),
  })
  .strict();
export type ReelAudio = z.infer<typeof ReelAudioSchema>;

/** Stored as story.json.reel. */
export const ReelSchema = ReelScriptSchema.extend({
  v: z.literal(REEL_VERSION),
  world: z.enum(WORLDS),
  cast: z.enum(CASTS),
  voice: z.enum(VOICES),
  audio: ReelAudioSchema.optional(), // missing until the voice worker has rendered it
}).strict();
export type Reel = z.infer<typeof ReelSchema>;

/** Every number a sentence or prop states (digits only), for the "no new facts" check. */
export function reelNumbers(r: Pick<ReelScript, 'lines' | 'title' | 'sticker'>): string[] {
  const bits: string[] = [r.title, r.sticker];
  for (const l of r.lines) {
    bits.push(l.text);
    const s = l.show as Record<string, unknown>;
    for (const k of ['value', 'label', 'top', 'body', 'a', 'b']) if (typeof s[k] === 'string') bits.push(s[k] as string);
    if (Array.isArray(s.items)) for (const it of s.items as unknown[]) bits.push(Array.isArray(it) ? `${it[0]} ${it[1]}` : String(it));
  }
  const out = new Set<string>();
  for (const b of bits) for (const m of b.replace(/(\d),(?=\d{3})/g, '$1').matchAll(/\d+(?:\.\d+)?/g)) out.add(m[0]);
  return [...out];
}
