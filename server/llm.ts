import Anthropic from '@anthropic-ai/sdk';
import type { ModelId, Usage } from '../shared/pricing.js';

export type LlmRequest = {
  model: ModelId;
  system: { text: string; cache?: boolean }[];
  user: string;
  maxTokens: number;
  tool?: { name: string; inputSchema: object };
  webSearch?: { maxUses: number };
};

export type LlmResult = {
  toolInput?: unknown;
  text?: string;
  stopReason: string;
  usage: Usage;
  requestId: string;
  webUrls: string[];
};

export type BatchEntry = { customId: string; result?: LlmResult; error?: string };

export interface Llm {
  create(p: LlmRequest): Promise<LlmResult>;
  submitBatch(reqs: { customId: string; params: LlmRequest }[]): Promise<string>;
  batchStatus(id: string): Promise<'in_progress' | 'ended'>;
  batchResults(id: string): Promise<BatchEntry[]>;
}

const WEB_SEARCH_TYPE = 'web_search_20260318' as const;

function toParams(p: LlmRequest): Anthropic.MessageCreateParamsNonStreaming {
  const tools: Anthropic.ToolUnion[] = [];
  if (p.tool) tools.push({ name: p.tool.name, input_schema: p.tool.inputSchema as Anthropic.Tool.InputSchema });
  if (p.webSearch) tools.push({ type: WEB_SEARCH_TYPE, name: 'web_search', max_uses: p.webSearch.maxUses });
  return {
    model: p.model,
    max_tokens: p.maxTokens,
    system: p.system.map((s) => ({
      type: 'text' as const,
      text: s.text,
      ...(s.cache ? { cache_control: { type: 'ephemeral' as const } } : {}),
    })),
    messages: [{ role: 'user', content: p.user }],
    ...(tools.length ? { tools } : {}),
    ...(p.tool ? { tool_choice: { type: 'tool' as const, name: p.tool.name } } : {}),
  };
}

function toResult(m: Anthropic.Message): LlmResult {
  let toolInput: unknown;
  let text: string | undefined;
  const webUrls: string[] = [];
  for (const b of m.content) {
    if (b.type === 'tool_use') toolInput = b.input;
    else if (b.type === 'text') text = (text ?? '') + b.text;
    else if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
      for (const r of b.content) webUrls.push(r.url);
    }
  }
  const u = m.usage;
  const usage: Usage = { input_tokens: u.input_tokens, output_tokens: u.output_tokens };
  if (u.cache_read_input_tokens != null) usage.cache_read_input_tokens = u.cache_read_input_tokens;
  if (u.cache_creation_input_tokens != null) usage.cache_creation_input_tokens = u.cache_creation_input_tokens;
  return {
    ...(toolInput !== undefined ? { toolInput } : {}),
    ...(text !== undefined ? { text } : {}),
    stopReason: m.stop_reason ?? 'unknown',
    usage,
    requestId: (m as { _request_id?: string | null })._request_id ?? m.id,
    webUrls,
  };
}

export function anthropicLlm(apiKey: string): Llm {
  const client = new Anthropic({ apiKey });
  return {
    async create(p) {
      return toResult(await client.messages.create(toParams(p)));
    },
    async submitBatch(reqs) {
      const b = await client.messages.batches.create({
        requests: reqs.map((r) => ({ custom_id: r.customId, params: toParams(r.params) })),
      });
      return b.id;
    },
    async batchStatus(id) {
      const b = await client.messages.batches.retrieve(id);
      return b.processing_status === 'ended' ? 'ended' : 'in_progress';
    },
    async batchResults(id) {
      const out: BatchEntry[] = [];
      for await (const e of await client.messages.batches.results(id)) {
        const r = e.result;
        if (r.type === 'succeeded') out.push({ customId: e.custom_id, result: toResult(r.message) });
        else if (r.type === 'errored') {
          const err = r.error.error;
          out.push({ customId: e.custom_id, error: `${err.type}: ${err.message}` });
        } else out.push({ customId: e.custom_id, error: r.type });
      }
      return out;
    },
  };
}
