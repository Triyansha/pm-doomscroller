export const MODEL_SONNET = 'claude-sonnet-5-5' as const;
export const MODEL_HAIKU = 'claude-haiku-5-5' as const;
export type ModelId = typeof MODEL_SONNET | typeof MODEL_HAIKU;

/**
 * Models that accept a forced tool_choice ({type:'tool'} / {type:'any'}). Sonnet 5.5 (like Opus 5.5
 * and Fable 5.1) returns 400 for it on Messages, count_tokens and Batches, so it gets tool_choice
 * auto plus an instruction naming the tool (server/llm.ts).
 */
const FORCED_TOOL_CHOICE: ReadonlySet<string> = new Set<ModelId>([MODEL_HAIKU]);
export const supportsForcedToolChoice = (model: ModelId): boolean => FORCED_TOOL_CHOICE.has(model);

/** Models that take output_config.effort. Haiku is left out: not confirmed for it, and it never thinks here. */
const EFFORT: ReadonlySet<string> = new Set<ModelId>([MODEL_SONNET]);
export const supportsEffort = (model: ModelId): boolean => EFFORT.has(model);

export const PRICE_VERSION = '2026-12-06';

export type Usage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
  /** Server-side web search calls (billed per request, on top of tokens). */
  web_search_requests?: number;
};

/** Web search is billed at $10 per 1,000 searches. Not found in SDK docs; Anthropic's published price. Not batch-discounted. */
export const WEB_SEARCH_USD_PER_REQUEST = 0.01;

/** USD per million tokens, standard (non-batch). Batch is half. */
const PRICES: Record<ModelId, { in: number; out: number }> = {
  [MODEL_SONNET]: { in: 2, out: 10 },
  [MODEL_HAIKU]: { in: 0.1, out: 0.5 },
};

const BATCH_FACTOR = 0.5;
const CACHE_WRITE_MULT = 1.25;
const CACHE_READ_MULT = 0.05;

/** Price one API call in USD. With batch, the batch input price is the base for cache multipliers. */
export function priceUsage(model: ModelId, u: Usage, o: { batch: boolean }): number {
  const p = PRICES[model];
  if (!p) throw new Error(`Unknown model for pricing: ${model}`);
  const f = o.batch ? BATCH_FACTOR : 1;
  const inPrice = p.in * f;
  const outPrice = p.out * f;
  const total =
    u.input_tokens * inPrice +
    (u.cache_creation_input_tokens ?? 0) * inPrice * CACHE_WRITE_MULT +
    (u.cache_read_input_tokens ?? 0) * inPrice * CACHE_READ_MULT +
    u.output_tokens * outPrice;
  return total / 1_000_000 + (u.web_search_requests ?? 0) * WEB_SEARCH_USD_PER_REQUEST;
}
