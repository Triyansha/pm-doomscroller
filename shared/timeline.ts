// One node of GET /api/company/:slug/timeline (TD §4.10), shared by the handler and the company page.
export interface TimelineNode {
  date: string | null; // YYYY-MM-DD, null when undated
  title: string;
  publisher: string;
  kind: 'story' | 'decision' | 'coverage' | 'article';
  url: string;
  storyId?: string;
  /** Reader policy of the item's source (non-story nodes), so the client can open it per R1. */
  embedPolicy?: 'iframe' | 'reader' | 'external';
}
