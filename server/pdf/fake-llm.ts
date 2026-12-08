// LLM_FAKE=1 stand-in for the PDF story job (Task 24; Task 25's e2e relies on it). No network,
// no cost: triage answers a fixed 25-slide plan, every batch ends at once and returns
// fake-story.json, a story that passes the editorial lint against any PDF text (no numbers on
// reported slides, no outside URLs). Never used in production (pdfLlm refuses it there).
import FAKE_STORY from './fake-story.json' with { type: 'json' };
import type { BatchEntry, Llm, LlmResult } from '../llm.js';
import { TRIAGE_TOOL } from '../pipeline/triage.js';

const usage = { input_tokens: 0, output_tokens: 0 };
const ok = (toolInput: unknown): LlmResult => ({ toolInput, stopReason: 'tool_use', usage, requestId: 'fake', webUrls: [] });

/** Batch ids carry their custom ids, so any invocation (a fresh process) can answer for them. */
const PREFIX = 'fake_pdf_batch:';

export function fakePdfLlm(): Llm {
  return {
    async create(p) {
      if (p.tool?.name !== TRIAGE_TOOL) throw new Error('fakePdfLlm: only triage runs on the standard API');
      return ok({
        scores: { decision: 2, evidence: 2, alternative: 2, mechanism: 2, transferability: 2, recency: 2 },
        decision: '', subjects: [], mentions: [], competencies: ['strategy'], length: 25, reason: 'LLM_FAKE',
      });
    },
    async submitBatch(reqs) {
      return PREFIX + reqs.map((r) => r.customId).join(',');
    },
    async batchStatus() {
      return 'ended';
    },
    async batchResults(id) {
      if (!id.startsWith(PREFIX)) throw new Error(`fakePdfLlm: unknown batch ${id}`);
      return id.slice(PREFIX.length).split(',').map((customId): BatchEntry => ({ customId, result: ok(structuredClone(FAKE_STORY)) }));
    },
  };
}
