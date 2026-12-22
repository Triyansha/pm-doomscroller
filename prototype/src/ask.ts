// Ask by voice (research/voice-ask-plan.md), owner only. The calls behind the ask sheet
// (server/routes/ask): POST /api/ask matches a question against published stories or starts an
// ask job; POST /api/ask/:id/step moves the job on; GET /api/ask is the newest job still running.
// The question goes only to our own /api/ask; dictation is the browser's own speech recognition.
import { j, postJson } from './api';

export type AskArticle = { url: string; title: string; publisher: string; date?: string };
export type AskJob = {
  id: string;
  status: 'finding' | 'writing' | 'ready' | 'failed';
  article?: AskArticle;
  storyId?: string;
  reason?: string;
};
/** Published stories that already answer it (best first), or the job writing a new one. */
export type AskStart = { match: string[] } | { job: AskJob };

export const startAsk = (q: string) => postJson<AskStart>('/api/ask', { q });
export const stepAsk = (id: string) => j<{ job: AskJob }>(`/api/ask/${encodeURIComponent(id)}/step`, { method: 'POST' }).then((r) => r.job);
export const openAsk = () => j<{ job: AskJob | null }>('/api/ask').then((r) => r.job);

/** The browser's own speech recognition (Chrome, Safari); elsewhere the sheet is a text box. */
export function dictationSupported(): boolean {
  return typeof window !== 'undefined' && ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window);
}
