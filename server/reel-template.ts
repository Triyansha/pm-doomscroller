// Which template a reel plays in (owner, 2026-12-20: "matching world topics, brand coloured worlds").
// Deterministic, so the same story always gets the same answer for the same count:
//   - world: matched to the story's topic by keywords in its subjects, competencies, publisher and text;
//     no match → rotate through the worlds by count;
//   - cast and voice: rotate by the number of reels written so far (owner: all six voices in turn);
//   - brand colours: the library company's `color` when it has one, else the writer's hex for that side.
import { CASTS, VOICES, WORLDS, type Cast, type ReelScript, type Voice, type World } from '../shared/reel.js';
import type { Story } from '../shared/schema.js';

/** Topic keywords per world, checked in this order; the first world with a hit wins. */
export const WORLD_TOPICS: [World, RegExp][] = [
  ['stadium', /\b(sports?|nba|nfl|nhl|mlb|league|team indexes?|athlet|media|entertainment|creator|music|film|streaming|gaming|games?)\b/i],
  ['snow', /\b(health|healthcare|hospital|clinic|clinician|patient|medical|medicine|doctor|biotech|bio|pharma|drug|ehr)\b/i],
  ['neon', /\b(payments?|fintech|bank(ing)?|stablecoins?|crypto|card|checkout|wallets?|billing|trading|exchange)\b/i],
  ['moon', /\b(gpus?|cpus?|chips?|semiconductor|compute|inference|datacenter|data center|infra(structure)?|cloud|model weights|training run|space|satellite|rocket)\b/i],
  ['harbor', /\b(logistics|shipping|supply chain|freight|trade|tariffs?|warehouse|delivery|ports?)\b/i],
  ['paper', /\b(pricing|price|seats?|credits?|business model|strategy|subscription|plans?|monetis|monetiz|revenue model)\b/i],
  ['desert', /\b(spend|spending|costs?|budget|expenses?|finance team|cfo|token bill|savings)\b/i],
  ['toytown', /\b(retail|consumer|shopping|shoppers?|stores?|commerce|marketplace|e-?commerce)\b/i],
];

export interface TemplateChoice {
  world: World;
  cast: Cast;
  voice: Voice;
}

/** Text the topic match reads: subjects, competencies, publisher, source title and the first slides. */
function topicText(story: Story): string {
  const slides = (story.short?.length ? story.short : story.slides).slice(0, 4);
  return [
    story.subjects.join(' '),
    story.competencies.join(' '),
    story.source.publisher ?? '',
    story.source.title ?? '',
    ...slides.map((s) => `${(s as { h?: string }).h ?? ''} ${(s as { p?: string }).p ?? ''}`),
  ].join(' ');
}

export function worldFor(story: Story, count: number): World {
  const text = topicText(story);
  for (const [w, re] of WORLD_TOPICS) if (re.test(text)) return w;
  return WORLDS[count % WORLDS.length]!;
}

export function chooseTemplate(story: Story, count: number): TemplateChoice {
  const n = Math.max(0, Math.floor(count));
  return { world: worldFor(story, n), cast: CASTS[n % CASTS.length]!, voice: VOICES[n % VOICES.length]! };
}

/** A company as far as brand colours go (library companies may carry `color` one day). */
export type BrandSource = { slug: string; name: string; color?: string };
const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Brand colours for the two sides: a library company whose name matches the side's label and has a
 * colour wins; otherwise the writer's hex (already validated by the schema) stays; otherwise none.
 */
export function resolveBrand(script: Pick<ReelScript, 'sides' | 'brand'>, companies: BrandSource[] = []): ReelScript['brand'] {
  const pick = (label: string, fallback?: string) => {
    const k = label.trim().toLowerCase();
    const c = companies.find((x) => x.color && HEX.test(x.color) && (x.name.toLowerCase() === k || x.slug === k));
    return c?.color ?? fallback;
  };
  const left = pick(script.sides.left, script.brand?.left);
  const right = pick(script.sides.right, script.brand?.right);
  if (!left && !right) return undefined;
  return { ...(left ? { left } : {}), ...(right ? { right } : {}) };
}
