import { describe, expect, it } from 'vitest';
import { MODEL_HAIKU, MODEL_SONNET, WEB_SEARCH_USD_PER_REQUEST, priceUsage } from '../../shared/pricing';

describe('priceUsage', () => {
  it('prices a 9K in / 5K out Sonnet story at $0.068 standard and $0.034 batch', () => {
    const u = { input_tokens: 9000, output_tokens: 5000 };
    expect(priceUsage(MODEL_SONNET, u, { batch: false })).toBeCloseTo(0.068, 6);
    expect(priceUsage(MODEL_SONNET, u, { batch: true })).toBeCloseTo(0.034, 6);
  });
  it('prices Haiku triage 2.5K/300 at $0.0004 standard', () => {
    expect(priceUsage(MODEL_HAIKU, { input_tokens: 2500, output_tokens: 300 }, { batch: false })).toBeCloseTo(0.0004, 6);
  });
  it('cache reads cost 0.05x input', () => {
    const base = priceUsage(MODEL_SONNET, { input_tokens: 1_000_000, output_tokens: 0 }, { batch: false });
    const read = priceUsage(MODEL_SONNET, { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1_000_000 }, { batch: false });
    expect(read).toBeCloseTo(base * 0.05, 9);
  });
  it('cache writes cost 1.25x input, off the batch input price when batched', () => {
    const w = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 1_000_000 };
    expect(priceUsage(MODEL_SONNET, w, { batch: false })).toBeCloseTo(2.5, 9);
    expect(priceUsage(MODEL_SONNET, w, { batch: true })).toBeCloseTo(1.25, 9);
  });
  it('adds $0.01 per web search request, not batch-discounted', () => {
    const u = { input_tokens: 0, output_tokens: 0, web_search_requests: 3 };
    expect(WEB_SEARCH_USD_PER_REQUEST).toBe(0.01);
    expect(priceUsage(MODEL_SONNET, u, { batch: false })).toBeCloseTo(0.03, 9);
    expect(priceUsage(MODEL_SONNET, u, { batch: true })).toBeCloseTo(0.03, 9);
  });
});
