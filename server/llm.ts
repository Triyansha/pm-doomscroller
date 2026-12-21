import Anthropic from '@anthropic-ai/sdk';
import { supportsForcedToolChoice, type ModelId, type Usage } from '../shared/pricing.js';

export type LlmRequest = {
  model: ModelId;
  system: { text: string; cache?: boolean }[];
  user: string;
  maxTokens: number;
  tool?: { name: string; inputSchema: object };
  webSearch?: { maxUses: number };
  /** output_config.effort. Only for models that take it (supportsEffort). */
  effort?: 'low' | 'medium' | 'high';
  /** Per-call time limit (SDK `timeout`, ms). Unset: the SDK default. */
  timeoutMs?: number;
  /** SDK automatic retries for this call. Unset: the SDK default. */
  maxRetries?: number;
};

export type LlmResult = {
  toolInput?: unknown;
  text?: string;
  stopReason: string;
  /** Short, log-safe detail on the stop, e.g. "refusal: cyber". Never model text. */
  stopDetail?: string;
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

const STREAM_THRESHOLD = 16000;
const MAX_CONTINUATIONS = 5;

type Params = Anthropic.MessageCreateParamsNonStreaming;

/** Last system block when the tool cannot be forced. Not cached, so the cached prefix is unchanged. */
export const toolInstruction = (name: string) => `Answer only by calling the ${name} tool exactly once. Do not reply with plain text.`;

function toParams(p: LlmRequest): Params {
  const tools: Anthropic.ToolUnion[] = [];
  if (p.tool) tools.push({ name: p.tool.name, input_schema: p.tool.inputSchema as Anthropic.Tool.InputSchema });
  if (p.webSearch) tools.push({ type: WEB_SEARCH_TYPE, name: 'web_search', max_uses: p.webSearch.maxUses });
  const system: Anthropic.TextBlockParam[] = p.system.map((s) => ({
    type: 'text' as const,
    text: s.text,
    ...(s.cache ? { cache_control: { type: 'ephemeral' as const } } : {}),
  }));
  let toolChoice: Anthropic.ToolChoice | undefined;
  if (p.tool) {
    if (!supportsForcedToolChoice(p.model)) {
      // Forced choice is a 400 on this model: auto, at most one call, and an instruction naming the tool.
      // With web search (dynamic filtering runs as programmatic tool calling) disable_parallel_tool_use
      // is a 400 too, so the instruction alone keeps it to one emit call.
      toolChoice = p.webSearch ? { type: 'auto' } : { type: 'auto', disable_parallel_tool_use: true };
      system.push({ type: 'text', text: toolInstruction(p.tool.name) });
    } else if (p.webSearch) {
      // A forced tool would stop the model searching first, so with web search the choice is auto.
      toolChoice = { type: 'auto' };
    } else toolChoice = { type: 'tool', name: p.tool.name };
  }
  return {
    model: p.model,
    max_tokens: p.maxTokens,
    system,
    messages: [{ role: 'user', content: p.user }],
    ...(tools.length ? { tools } : {}),
    ...(toolChoice ? { tool_choice: toolChoice } : {}),
    ...(p.effort ? { output_config: { effort: p.effort } } : {}),
  };
}

function addUsage(a: Usage, b: Usage): Usage {
  const out: Usage = { input_tokens: a.input_tokens + b.input_tokens, output_tokens: a.output_tokens + b.output_tokens };
  for (const k of ['cache_read_input_tokens', 'cache_creation_input_tokens', 'web_search_requests'] as const) {
    if (a[k] != null || b[k] != null) out[k] = (a[k] ?? 0) + (b[k] ?? 0);
  }
  return out;
}

function mapUsage(m: Anthropic.Message): Usage {
  const u = m.usage;
  const usage: Usage = { input_tokens: u.input_tokens, output_tokens: u.output_tokens };
  if (u.cache_read_input_tokens != null) usage.cache_read_input_tokens = u.cache_read_input_tokens;
  if (u.cache_creation_input_tokens != null) usage.cache_creation_input_tokens = u.cache_creation_input_tokens;
  const ws = u.server_tool_use?.web_search_requests;
  if (ws) usage.web_search_requests = ws;
  return usage;
}

function reqIdOf(m: Anthropic.Message): string {
  return (m as { _request_id?: string | null })._request_id ?? '';
}

/** toolName undefined (unknown batch request): accept any tool_use block. */
function toResult(m: Anthropic.Message, toolName?: string): LlmResult {
  let toolInput: unknown;
  let text: string | undefined;
  const webUrls: string[] = [];
  for (const b of m.content) {
    // Only complete tool calls count: after max_tokens the input may be partial.
    if (b.type === 'tool_use' && m.stop_reason === 'tool_use' && (toolName === undefined || b.name === toolName)) toolInput = b.input;
    else if (b.type === 'text') text = (text ?? '') + b.text;
    else if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
      for (const r of b.content) webUrls.push(r.url);
    }
  }
  return {
    ...(toolInput !== undefined ? { toolInput } : {}),
    ...(text !== undefined ? { text } : {}),
    stopReason: m.stop_reason ?? 'unknown',
    ...(m.stop_reason === 'refusal' ? { stopDetail: `refusal: ${m.stop_details?.category ?? 'unspecified'}` } : {}),
    usage: mapUsage(m),
    requestId: reqIdOf(m),
    webUrls,
  };
}

export function anthropicLlm(apiKey: string): Llm {
  const client = new Anthropic({ apiKey });
  // customId -> requested tool name, so batch results pick the right tool_use block.
  const batchTools = new Map<string, string | undefined>();

  // Streaming avoids the SDK's non-streaming timeout guard for large max_tokens.
  const call = (params: Params, opts?: Anthropic.RequestOptions): Promise<Anthropic.Message> =>
    params.max_tokens >= STREAM_THRESHOLD ? client.messages.stream(params, opts).finalMessage() : client.messages.create(params, opts);
  const optsOf = (p: LlmRequest): Anthropic.RequestOptions | undefined =>
    p.timeoutMs === undefined && p.maxRetries === undefined
      ? undefined
      : { ...(p.timeoutMs !== undefined ? { timeout: p.timeoutMs } : {}), ...(p.maxRetries !== undefined ? { maxRetries: p.maxRetries } : {}) };

  return {
    async create(p) {
      const params = toParams(p);
      const opts = optsOf(p);
      let msg = await call(params, opts);
      let usage = mapUsage(msg);
      const webUrls = toResult(msg, p.tool?.name).webUrls;
      // pause_turn: send the assistant content back as-is to let the model continue.
      for (let i = 0; i < MAX_CONTINUATIONS && msg.stop_reason === 'pause_turn'; i++) {
        params.messages = [...params.messages, { role: 'assistant', content: msg.content as Anthropic.ContentBlockParam[] }];
        msg = await call(params, opts);
        usage = addUsage(usage, mapUsage(msg));
        webUrls.push(...toResult(msg, p.tool?.name).webUrls);
      }
      return { ...toResult(msg, p.tool?.name), usage, webUrls };
    },
    async submitBatch(reqs) {
      // maxRetries 0: an SDK auto-retry after a timeout or 5xx could create a second paid batch
      // (the first may exist anyway); callers fail the submit instead and never resubmit blindly.
      const b = await client.messages.batches.create(
        { requests: reqs.map((r) => ({ custom_id: r.customId, params: toParams(r.params) })) },
        { maxRetries: 0 },
      );
      for (const r of reqs) batchTools.set(`${b.id}:${r.customId}`, r.params.tool?.name);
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
        if (r.type === 'succeeded') out.push({ customId: e.custom_id, result: toResult(r.message, batchTools.get(`${id}:${e.custom_id}`)) });
        else if (r.type === 'errored') {
          const err = r.error.error;
          out.push({ customId: e.custom_id, error: `${err.type}: ${err.message}` });
        } else out.push({ customId: e.custom_id, error: r.type });
      }
      return out;
    },
  };
}
