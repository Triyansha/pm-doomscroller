import type { BatchEntry, Llm, LlmRequest, LlmResult } from '../../server/llm.js';

/**
 * Test fake for Llm.
 * Keying: create() looks up script[req.user]; batch requests look up script[customId].
 * A script value that is an Error makes create() reject (batch: entry with error = message).
 * A missing key rejects with "fakeLlm: no script for ...".
 * Records: `calls` (every create request), `batches` (batch id -> submitted requests).
 */
export type FakeLlm = Llm & {
  calls: LlmRequest[];
  batches: Record<string, { customId: string; params: LlmRequest }[]>;
};

export function fakeLlm(script: Record<string, LlmResult | Error>): FakeLlm {
  const calls: LlmRequest[] = [];
  const batches: FakeLlm['batches'] = {};
  let n = 0;
  return {
    calls,
    batches,
    async create(p) {
      calls.push(p);
      const s = script[p.user];
      if (!s) throw new Error(`fakeLlm: no script for user "${p.user.slice(0, 60)}"`);
      if (s instanceof Error) throw s;
      return s;
    },
    async submitBatch(reqs) {
      const id = `fake_batch_${++n}`;
      batches[id] = reqs;
      return id;
    },
    async batchStatus() {
      return 'ended';
    },
    async batchResults(id) {
      const reqs = batches[id];
      if (!reqs) throw new Error(`fakeLlm: unknown batch ${id}`);
      return reqs.map((r): BatchEntry => {
        const s = script[r.customId];
        if (!s) return { customId: r.customId, error: `fakeLlm: no script for ${r.customId}` };
        return s instanceof Error ? { customId: r.customId, error: s.message } : { customId: r.customId, result: s };
      });
    },
  };
}
