// Content model for PM Doomscroller stories: the single source of truth.
// The prototype's types, the story lint, the generator's emit_story tool, the collector and the
// PDF writer all derive from these schemas. Schema failures mean "wrong shape" only; word limits
// and editorial rules are the lint's job (tools/lint-stories.ts).
//
// Every claim-bearing slide can carry a `basis` so the reader always knows
// whether a line is reported by the source, our interpretation, or a proposed test.
import { ReelSchema } from './reel.js';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { JSONSchema7 } from 'json-schema';

// Every object is strict: an unknown key (e.g. a generator typo like `hok` for `hook`) is a shape
// error, never silently dropped. JSON Schema output therefore has `additionalProperties: false`.
const obj = <T extends z.ZodRawShape>(shape: T) => z.object(shape).strict();

export const BasisSchema = z.enum(['reported', 'interpretation', 'test']);
export type Basis = z.infer<typeof BasisSchema>;

export const CompetencySchema = z.enum([
  'strategy',
  'product-sense',
  'pricing',
  'gtm',
  'metrics',
  'execution',
  'technical',
  'ai-product',
  'estimation',
  'leadership',
  'critique',
]);
export type Competency = z.infer<typeof CompetencySchema>;

// How the reader opens the original: in an iframe, in our own reader view, or as an external link.
export const EmbedPolicySchema = z.enum(['iframe', 'reader', 'external']);
export type EmbedPolicy = z.infer<typeof EmbedPolicySchema>;

const LinkSchema = obj({ label: z.string(), url: z.string() });

export const SourceRefSchema = obj({
  title: z.string(),
  url: z.string(),
  publisher: z.string(), // who wrote it (distinct from subject company)
  publisherSlug: z.string().optional(), // logo for publisher, if it is also a company
  author: z.string().optional(),
  date: z.string(), // ISO date of original publication
  embedPolicy: EmbedPolicySchema,
  paywall: z.enum(['free', 'partial', 'paid']).optional(),
});
export type SourceRef = z.infer<typeof SourceRefSchema>;

// Concept icons for memory cues (mapped to Phosphor duotone icons in components/Cue.tsx)
export const CueIconSchema = z.enum([
  'cart', 'megaphone', 'scales', 'shield', 'trend-up', 'trend-down', 'users', 'robot', 'money',
  'lock', 'lightning', 'target', 'compass', 'eye', 'handshake', 'clock', 'map', 'database',
  'gauge', 'warning', 'gift', 'storefront', 'car', 'film', 'search', 'brain', 'plug', 'stack',
  'crown', 'ticket', 'flask', 'chat', 'tag', 'fence', 'door', 'puzzle', 'rocket', 'anchor',
  'funnel', 'sliders', 'question', 'trophy', 'globe', 'buildings', 'code', 'heart', 'x-circle',
]);
export type CueIcon = z.infer<typeof CueIconSchema>;

const SlideBase = {
  id: z.string(),
  h: z.string(), // the one heading
  p: z.string().optional(), // the one paragraph
  basis: BasisSchema.optional(),
  cite: LinkSchema.optional(), // evidence pointer for this slide
};

const ValueLabel = obj({ value: z.string(), label: z.string() });

export const TextSlideSchema = obj({
  ...SlideBase,
  kind: z.literal('text'),
  big: z.string().optional(), // optional oversized figure, e.g. "25%"
  bigLabel: z.string().optional(),
  icon: CueIconSchema.optional(), // memory cue: the concept as a big icon
  hook: z.string().optional(), // memory cue: the one line to remember
  quote: obj({ text: z.string(), who: z.string() }).optional(), // pull quote, attributed
  compare: obj({ a: ValueLabel, b: ValueLabel }).optional(), // two numbers side by side
});
export type TextSlide = z.infer<typeof TextSlideSchema>;

export const MindMapSlideSchema = obj({
  ...SlideBase,
  kind: z.literal('mindmap'),
  center: z.string(), // the article's core idea as a short claim (not a topic word)
  branches: z.array(
    obj({
      label: z.string(),
      gist: z.string(), // what this part of the idea says; shown when tapped, before jumping
      type: z.enum(['decision', 'mechanism', 'tradeoff', 'evidence', 'customer', 'mission']),
      target: z.string(), // slide id to jump to
      links: z.array(z.number()).optional(), // indices of sibling branches this one relates to
    }),
  ),
});
export type MindMapSlide = z.infer<typeof MindMapSlideSchema>;

export const TimelineSlideSchema = obj({
  ...SlideBase,
  kind: z.literal('timeline'),
  events: z.array(
    obj({
      date: z.string(),
      label: z.string(),
      detail: z.string(),
      basis: BasisSchema,
      source: LinkSchema.optional(),
      changed: z.string().optional(), // what changed vs the previous milestone
    }),
  ),
});
export type TimelineSlide = z.infer<typeof TimelineSlideSchema>;

export const PathOptionSchema = obj({
  title: z.string(),
  thesis: z.string(),
  benefits: z.array(z.string()), // who benefits
  costs: z.array(z.string()),
  favoredWhen: z.array(z.string()),
});
export type PathOption = z.infer<typeof PathOptionSchema>;

export const PathsSlideSchema = obj({
  ...SlideBase,
  kind: z.literal('paths'),
  question: z.string(),
  a: PathOptionSchema,
  b: PathOptionSchema,
  chose: z.enum(['a', 'b']).optional(), // what the company actually did, if known
});
export type PathsSlide = z.infer<typeof PathsSlideSchema>;

const ToneSchema = z.enum(['accent', 'muted', 'warn']);

export const FlowNodeSchema = obj({
  id: z.string(),
  label: z.string(),
  x: z.number(), // 0..100
  y: z.number(), // 0..100
  tone: ToneSchema.optional(),
});
export type FlowNode = z.infer<typeof FlowNodeSchema>;

export const FlowSlideSchema = obj({
  ...SlideBase,
  kind: z.literal('flow'),
  nodes: z.array(FlowNodeSchema),
  edges: z.array(
    obj({
      from: z.string(),
      to: z.string(),
      label: z.string().optional(),
      dashed: z.boolean().optional(),
      tone: ToneSchema.optional(),
    }),
  ),
  caption: z.string().optional(),
});
export type FlowSlide = z.infer<typeof FlowSlideSchema>;

export const ScreenshotSlideSchema = obj({
  ...SlideBase,
  kind: z.literal('screenshot'),
  img: z.string(),
  alt: z.string(),
  credit: z.string(),
  creditUrl: z.string(),
  reconstruction: z.boolean(), // true = illustrative rebuild, not a real capture
  beside: z.boolean().optional(), // true = annotations render in a gutter beside the image
  annotations: z.array(obj({ x: z.number(), y: z.number(), label: z.string(), detail: z.string() })),
});
export type ScreenshotSlide = z.infer<typeof ScreenshotSlideSchema>;

export const EvidenceSlideSchema = obj({
  ...SlideBase,
  kind: z.literal('evidence'),
  items: z.array(obj({ basis: BasisSchema, text: z.string(), source: LinkSchema.optional() })),
});
export type EvidenceSlide = z.infer<typeof EvidenceSlideSchema>;

export const CallItSlideSchema = obj({
  ...SlideBase,
  kind: z.literal('callit'), // prediction / quiz: gamified retrieval practice
  prompt: z.string(),
  options: z.array(obj({ text: z.string(), correct: z.boolean(), why: z.string() })),
});
export type CallItSlide = z.infer<typeof CallItSlideSchema>;

export const MetricSlideSchema = obj({
  ...SlideBase,
  kind: z.literal('metric'),
  metric: z.string(),
  why: z.string(),
  challenge: z.string(),
  counter: z.string(), // guardrail / counter-metric
});
export type MetricSlide = z.infer<typeof MetricSlideSchema>;

export const OpinionSlideSchema = obj({
  ...SlideBase,
  kind: z.literal('opinion'),
  stance: z.string(), // the concrete PM opinion
  mindChange: z.string(), // what would change my mind
  debate: z.array(z.string()), // prompts to rehearse
});
export type OpinionSlide = z.infer<typeof OpinionSlideSchema>;

export const SlideSchema = z.discriminatedUnion('kind', [
  TextSlideSchema,
  MindMapSlideSchema,
  TimelineSlideSchema,
  PathsSlideSchema,
  FlowSlideSchema,
  ScreenshotSlideSchema,
  EvidenceSlideSchema,
  CallItSlideSchema,
  MetricSlideSchema,
  OpinionSlideSchema,
]);
export type Slide = z.infer<typeof SlideSchema>;

export const StorySchema = obj({
  id: z.string(),
  theme: z.string(), // Hallmark theme slug
  subjects: z.array(z.string()), // company slugs this story is about
  mentions: z.array(z.string()).optional(), // other companies mentioned
  competencies: z.array(CompetencySchema),
  source: SourceRefSchema,
  related: z.array(z.string()).optional(), // other story ids: knowledge loops
  slides: z.array(SlideSchema),
  // The short version (owner, 2026-12-16): a standalone retelling in at most 10 slides, written
  // after the story (tools/write-short.ts). Its slide ids start with "s-". The deep dive is `slides`.
  short: z.array(SlideSchema).optional(),
  // The reel (owner, 2026-12-20): a ~60 s narrated 3D short of the story (shared/reel.ts), written by
  // server/reel.ts after the story; audio added later by the reel voice worker. Watch mode plays it.
  reel: ReelSchema.optional(),
  simulated: z.string().optional(), // any note about simulated content
  status: z.enum(['published', 'private']).optional(),
  private: z.boolean().optional(), // written from your own uploaded PDF; never shared
});
export type Story = z.infer<typeof StorySchema>;

export const CompanySchema = obj({
  slug: z.string(),
  name: z.string(),
  mission: z.string(),
  missionUrl: z.string(),
  logo: z.string().optional(), // path to svg (or png)
  aliases: z.array(z.string()).optional(), // other slugs stories use for it (e.g. a source named sequoia-capital)
  color: z.string().optional(),
  links: z.array(LinkSchema),
  events: z
    .array(
      obj({
        date: z.string(),
        title: z.string(),
        url: z.string(),
        kind: z.enum(['decision', 'coverage']),
        publisher: z.string().optional(),
      }),
    )
    .optional(),
});
export type Company = z.infer<typeof CompanySchema>;

/**
 * Version of the Story schema, part of every story's generator_version (TD §4.6). Bump it on any
 * change to StorySchema that changes what the generator must emit.
 */
export const SCHEMA_VERSION = '1';

/** JSON Schema for a Story, inlined (no $refs), e.g. for the generator's emit_story tool. */
export function storyJsonSchema(): JSONSchema7 {
  // The generator writes the deep dive only; `short` and `reel` are written separately.
  return zodToJsonSchema(StorySchema.omit({ short: true, reel: true }), { $refStrategy: 'none', target: 'jsonSchema7' }) as JSONSchema7;
}

export function parseStory(x: unknown): { ok: true; story: Story } | { ok: false; issues: string[] } {
  const r = StorySchema.safeParse(x);
  if (r.success) return { ok: true, story: r.data };
  return { ok: false, issues: r.error.issues.map((i) => `${i.path.length ? i.path.join('.') : '(root)'}: ${i.message}`) };
}
