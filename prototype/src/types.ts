// Content model for PM Doomscroller stories. The zod schemas in shared/schema.ts are the single
// source of truth; this file only re-exports their inferred types for the prototype.
export type {
  Basis,
  Competency,
  EmbedPolicy,
  SourceRef,
  CueIcon,
  TextSlide,
  MindMapSlide,
  TimelineSlide,
  PathOption,
  PathsSlide,
  FlowNode,
  FlowSlide,
  ScreenshotSlide,
  EvidenceSlide,
  CallItSlide,
  MetricSlide,
  OpinionSlide,
  Slide,
  Story,
  Company,
} from '../../shared/schema';
