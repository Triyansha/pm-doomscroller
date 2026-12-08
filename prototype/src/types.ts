// Content model for PM Doomscroller stories.
// Every claim-bearing slide can carry a `basis` so the reader always knows
// whether a line is reported by the source, our interpretation, or a proposed test.

export type Basis = 'reported' | 'interpretation' | 'test';

export type Competency =
  | 'strategy'
  | 'product-sense'
  | 'pricing'
  | 'gtm'
  | 'metrics'
  | 'execution'
  | 'technical'
  | 'ai-product'
  | 'estimation';

export interface SourceRef {
  title: string;
  url: string;
  publisher: string; // who wrote it (distinct from subject company)
  publisherSlug?: string; // logo for publisher, if it is also a company
  author?: string;
  date: string; // ISO date of original publication
  embeddable: boolean; // in-app reader allowed (no X-Frame-Options / frame-ancestors block)
  paywall?: 'free' | 'partial' | 'paid';
}

interface SlideBase {
  id: string;
  h: string; // the one heading
  p?: string; // the one paragraph
  basis?: Basis;
  cite?: { label: string; url: string }; // evidence pointer for this slide
}

// Concept icons for memory cues (mapped to Phosphor duotone icons in components/Cue.tsx)
export type CueIcon =
  | 'cart' | 'megaphone' | 'scales' | 'shield' | 'trend-up' | 'trend-down' | 'users' | 'robot' | 'money'
  | 'lock' | 'lightning' | 'target' | 'compass' | 'eye' | 'handshake' | 'clock' | 'map' | 'database'
  | 'gauge' | 'warning' | 'gift' | 'storefront' | 'car' | 'film' | 'search' | 'brain' | 'plug' | 'stack'
  | 'crown' | 'ticket' | 'flask' | 'chat' | 'tag' | 'fence' | 'door' | 'puzzle' | 'rocket' | 'anchor'
  | 'funnel' | 'sliders' | 'question' | 'trophy' | 'globe' | 'buildings' | 'code' | 'heart' | 'x-circle';

export interface TextSlide extends SlideBase {
  kind: 'text';
  big?: string; // optional oversized figure, e.g. "25%"
  bigLabel?: string;
  icon?: CueIcon; // memory cue: the concept as a big icon
  hook?: string; // memory cue: the one line to remember, <= 9 words
  quote?: { text: string; who: string }; // pull quote, <= 25 words, attributed
  compare?: { a: { value: string; label: string }; b: { value: string; label: string } }; // two numbers side by side
}

export interface MindMapSlide extends SlideBase {
  kind: 'mindmap';
  center: string; // the article's core idea as a short claim, <= 10 words (not a topic word)
  branches: {
    label: string;
    gist: string; // what this part of the idea says, <= 18 words; shown when tapped, before jumping
    type: 'decision' | 'mechanism' | 'tradeoff' | 'evidence' | 'customer' | 'mission';
    target: string; // slide id to jump to
    links?: number[]; // indices of sibling branches this one relates to (drawn as dashed cross-links)
  }[];
}

export interface TimelineSlide extends SlideBase {
  kind: 'timeline';
  events: {
    date: string;
    label: string;
    detail: string;
    basis: Basis;
    source?: { label: string; url: string };
    changed?: string; // what changed vs the previous milestone
  }[];
}

export interface PathOption {
  title: string;
  thesis: string;
  benefits: string[]; // who benefits
  costs: string[];
  favoredWhen: string[];
}
export interface PathsSlide extends SlideBase {
  kind: 'paths';
  question: string;
  a: PathOption;
  b: PathOption;
  chose?: 'a' | 'b'; // what the company actually did, if known
}

export interface FlowNode {
  id: string;
  label: string;
  x: number; // 0..100
  y: number; // 0..100
  tone?: 'accent' | 'muted' | 'warn';
}
export interface FlowSlide extends SlideBase {
  kind: 'flow';
  nodes: FlowNode[];
  edges: { from: string; to: string; label?: string; dashed?: boolean; tone?: 'accent' | 'muted' | 'warn' }[];
  caption?: string;
}

export interface ScreenshotSlide extends SlideBase {
  kind: 'screenshot';
  img: string;
  alt: string;
  credit: string;
  creditUrl: string;
  reconstruction: boolean; // true = illustrative rebuild, not a real capture
  beside?: boolean; // true = annotations render in a gutter beside the image (licence forbids overlays)
  annotations: { x: number; y: number; label: string; detail: string }[];
}

export interface EvidenceSlide extends SlideBase {
  kind: 'evidence';
  items: { basis: Basis; text: string; source?: { label: string; url: string } }[];
}

export interface CallItSlide extends SlideBase {
  kind: 'callit'; // prediction / quiz: gamified retrieval practice
  prompt: string;
  options: { text: string; correct: boolean; why: string }[];
}

export interface MetricSlide extends SlideBase {
  kind: 'metric';
  metric: string;
  why: string;
  challenge: string;
  counter: string; // guardrail / counter-metric
}

export interface OpinionSlide extends SlideBase {
  kind: 'opinion';
  stance: string; // the concrete PM opinion
  mindChange: string; // what would change my mind
  debate: string[]; // prompts to rehearse
}

export type Slide =
  | TextSlide
  | MindMapSlide
  | TimelineSlide
  | PathsSlide
  | FlowSlide
  | ScreenshotSlide
  | EvidenceSlide
  | CallItSlide
  | MetricSlide
  | OpinionSlide;

export interface Story {
  id: string;
  theme: string; // Hallmark theme slug
  subjects: string[]; // company slugs this story is about
  mentions?: string[]; // other companies mentioned
  competencies: Competency[];
  source: SourceRef;
  related?: string[]; // other story ids: knowledge loops
  slides: Slide[];
  simulated?: string; // any note about simulated content
  private?: boolean; // written from your own uploaded PDF; never shared
}

export interface Company {
  slug: string;
  name: string;
  mission: string;
  missionUrl: string;
  logo?: string; // path to svg
  color?: string;
  links: { label: string; url: string }[];
  events?: { date: string; title: string; url: string; kind: 'decision' | 'coverage'; publisher?: string }[];
}
