import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MODEL_HAIKU, MODEL_SONNET, supportsForcedToolChoice } from '../../shared/pricing.js';
import type { LlmRequest } from '../../server/llm.js';

const create = vi.fn();
const bCreate = vi.fn();
const bRetrieve = vi.fn();
const bResults = vi.fn();
const stream = vi.fn();

vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = { create, stream, batches: { create: bCreate, retrieve: bRetrieve, results: bResults } };
  },
}));

const { anthropicLlm } = await import('../../server/llm.js');
const { fakeLlm } = await import('../helpers/fake-llm.js');

const req: LlmRequest = {
  model: MODEL_HAIKU,
  system: [{ text: 'sys A', cache: true }, { text: 'sys B' }],
  user: 'hello',
  maxTokens: 100,
  tool: { name: 'emit', inputSchema: { type: 'object' } },
  webSearch: { maxUses: 3 },
};

const message = {
  id: 'msg_1',
  _request_id: 'req_1',
  stop_reason: 'tool_use',
  usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 2, cache_creation_input_tokens: 1, service_tier: 'standard' },
  content: [
    { type: 'text', text: 'hi ' },
    { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} },
    {
      type: 'web_search_tool_result',
      tool_use_id: 's1',
      content: [
        { type: 'web_search_result', url: 'https://a.com', title: 'a' },
        { type: 'web_search_result', url: 'https://b.com', title: 'b' },
      ],
    },
    { type: 'web_search_tool_result', tool_use_id: 's1', content: { type: 'web_search_tool_result_error', error_code: 'unavailable' } },
    { type: 'text', text: 'there' },
    { type: 'tool_use', id: 't1', name: 'emit', input: { a: 1 } },
  ],
};

beforeEach(() => vi.clearAllMocks());

describe('anthropicLlm', () => {
  it('maps tool_use input, usage, stop_reason and web search URLs', async () => {
    create.mockResolvedValue(message);
    const r = await anthropicLlm('k').create(req);
    expect(r.toolInput).toEqual({ a: 1 });
    expect(r.text).toBe('hi there');
    expect(r.stopReason).toBe('tool_use');
    expect(r.usage).toEqual({ input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 2, cache_creation_input_tokens: 1 });
    expect(r.requestId).toBe('req_1');
    expect(r.webUrls).toEqual(['https://a.com', 'https://b.com']);
  });

  it('builds the request: cache_control, forced tool_choice, web search tool', async () => {
    create.mockResolvedValue(message);
    await anthropicLlm('k').create(req);
    const p = create.mock.calls[0][0];
    expect(p.model).toBe(MODEL_HAIKU);
    expect(p.max_tokens).toBe(100);
    expect(p.system).toEqual([
      { type: 'text', text: 'sys A', cache_control: { type: 'ephemeral' } },
      { type: 'text', text: 'sys B' },
    ]);
    expect(p.messages).toEqual([{ role: 'user', content: 'hello' }]);
    expect(p.tools).toContainEqual({ name: 'emit', input_schema: { type: 'object' } });
    expect(p.tools).toContainEqual({ type: 'web_search_20260318', name: 'web_search', max_uses: 3 });
    // web search present: tool_choice must be auto so the model can search first
    expect(p.tool_choice).toEqual({ type: 'auto' });
  });

  it('forces the tool when there is no web search', async () => {
    create.mockResolvedValue(message);
    await anthropicLlm('k').create({ ...req, webSearch: undefined });
    expect(create.mock.calls[0][0].tool_choice).toEqual({ type: 'tool', name: 'emit' });
  });

  it('Haiku keeps forced choice, no instruction block, no output_config', async () => {
    create.mockResolvedValue(message);
    await anthropicLlm('k').create({ ...req, webSearch: undefined });
    const p = create.mock.calls[0][0];
    expect(p.tool_choice).toEqual({ type: 'tool', name: 'emit' });
    expect(p.system).toHaveLength(2);
    expect(p.output_config).toBeUndefined();
  });

  it('knows which models accept forced tool_choice', () => {
    expect(supportsForcedToolChoice(MODEL_SONNET)).toBe(false);
    expect(supportsForcedToolChoice(MODEL_HAIKU)).toBe(true);
  });

  it('Sonnet: auto + disable_parallel_tool_use + an uncached instruction block after the cached prefix', async () => {
    create.mockResolvedValue(message);
    await anthropicLlm('k').create({ ...req, model: MODEL_SONNET, webSearch: undefined });
    const p = create.mock.calls[0][0];
    expect(p.tool_choice).toEqual({ type: 'auto', disable_parallel_tool_use: true });
    expect(p.system).toEqual([
      { type: 'text', text: 'sys A', cache_control: { type: 'ephemeral' } },
      { type: 'text', text: 'sys B' },
      { type: 'text', text: 'Answer only by calling the emit tool exactly once. Do not reply with plain text.' },
    ]);
    expect(p.tools).toEqual([{ name: 'emit', input_schema: { type: 'object' } }]);
    expect(p.thinking).toBeUndefined();
  });

  it('Sonnet with web search: auto + instruction, never forced, and no disable_parallel_tool_use (a 400 with web search)', async () => {
    create.mockResolvedValue(message);
    await anthropicLlm('k').create({ ...req, model: MODEL_SONNET });
    const p = create.mock.calls[0][0];
    expect(p.tool_choice).toEqual({ type: 'auto' });
    expect(p.system.at(-1).text).toContain('emit tool exactly once');
  });

  it('passes effort as output_config.effort', async () => {
    create.mockResolvedValue(message);
    await anthropicLlm('k').create({ ...req, model: MODEL_SONNET, effort: 'medium' });
    expect(create.mock.calls[0][0].output_config).toEqual({ effort: 'medium' });
  });

  it('a Sonnet batch request has no forced choice', async () => {
    bCreate.mockResolvedValue({ id: 'b1' });
    await anthropicLlm('k').submitBatch([{ customId: 'c1', params: { ...req, model: MODEL_SONNET, webSearch: undefined, effort: 'medium' } }]);
    const p = bCreate.mock.calls[0][0].requests[0].params;
    expect(p.tool_choice).toEqual({ type: 'auto', disable_parallel_tool_use: true });
    expect(p.system.at(-1)).toEqual({ type: 'text', text: 'Answer only by calling the emit tool exactly once. Do not reply with plain text.' });
    expect(p.output_config).toEqual({ effort: 'medium' });
  });

  it('a batch submit is never auto-retried by the SDK (maxRetries 0: a retry could create a second paid batch)', async () => {
    bCreate.mockResolvedValue({ id: 'b1' });
    await anthropicLlm('k').submitBatch([{ customId: 'c1', params: { ...req, model: MODEL_SONNET, webSearch: undefined } }]);
    expect(bCreate.mock.lastCall![1]).toEqual({ maxRetries: 0 });
  });

  it('finds the tool_use block among (empty) thinking blocks', async () => {
    create.mockResolvedValue({
      ...message,
      content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'tool_use', id: 't1', name: 'emit', input: { a: 2 } }],
    });
    const r = await anthropicLlm('k').create({ ...req, model: MODEL_SONNET, webSearch: undefined });
    expect(r.toolInput).toEqual({ a: 2 });
    expect(r.text).toBeUndefined();
  });

  it('maps a refusal to no tool input with the category as stopDetail', async () => {
    create.mockResolvedValue({
      ...message, stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber', explanation: 'long text' },
    });
    const r = await anthropicLlm('k').create(req);
    expect(r.stopReason).toBe('refusal');
    expect(r.toolInput).toBeUndefined();
    expect(r.stopDetail).toBe('refusal: cyber');
    create.mockResolvedValue({ ...message, stop_reason: 'refusal', stop_details: null });
    expect((await anthropicLlm('k').create(req)).stopDetail).toBe('refusal: unspecified');
  });

  it('ignores partial tool input after max_tokens and tool_use blocks of another name', async () => {
    const llm = anthropicLlm('k');
    create.mockResolvedValueOnce({ ...message, stop_reason: 'max_tokens' });
    expect((await llm.create(req)).toolInput).toBeUndefined();
    create.mockResolvedValueOnce({ ...message, content: [{ type: 'tool_use', id: 'x', name: 'other', input: { z: 1 } }] });
    expect((await llm.create(req)).toolInput).toBeUndefined();
  });

  it('continues pause_turn, accumulating usage and web urls', async () => {
    const paused = {
      ...message, _request_id: 'req_a', stop_reason: 'pause_turn',
      usage: { input_tokens: 10, output_tokens: 5, server_tool_use: { web_search_requests: 1 } },
      content: [{ type: 'web_search_tool_result', tool_use_id: 's', content: [{ type: 'web_search_result', url: 'https://p.com' }] }],
    };
    const done = { ...message, _request_id: 'req_b', usage: { input_tokens: 20, output_tokens: 7, server_tool_use: { web_search_requests: 2 } } };
    create.mockResolvedValueOnce(paused).mockResolvedValueOnce(done);
    const r = await anthropicLlm('k').create(req);
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1][0].messages[1]).toEqual({ role: 'assistant', content: paused.content });
    expect(r.toolInput).toEqual({ a: 1 });
    expect(r.usage).toEqual({ input_tokens: 30, output_tokens: 12, web_search_requests: 3 });
    expect(r.webUrls).toEqual(['https://p.com', 'https://a.com', 'https://b.com']);
    expect(r.requestId).toBe('req_b');
  });

  it('stops after 5 continuations', async () => {
    create.mockResolvedValue({ ...message, stop_reason: 'pause_turn', content: [] });
    const r = await anthropicLlm('k').create(req);
    expect(create).toHaveBeenCalledTimes(6);
    expect(r.toolInput).toBeUndefined();
  });

  it('streams when maxTokens >= 16000, else non-streaming', async () => {
    stream.mockReturnValue({ finalMessage: async () => message });
    create.mockResolvedValue(message);
    await anthropicLlm('k').create({ ...req, maxTokens: 16000 });
    expect(stream).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled();
    await anthropicLlm('k').create({ ...req, maxTokens: 15999 });
    expect(stream).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('timeoutMs and maxRetries become per-call SDK options; unset, the SDK defaults are kept', async () => {
    stream.mockReturnValue({ finalMessage: async () => message });
    create.mockResolvedValue(message);
    await anthropicLlm('k').create({ ...req, timeoutMs: 120_000, maxRetries: 0 });
    expect(create.mock.calls[0][1]).toEqual({ timeout: 120_000, maxRetries: 0 });
    expect(create.mock.calls[0][0]).not.toHaveProperty('timeoutMs');
    expect(create.mock.calls[0][0]).not.toHaveProperty('maxRetries');
    await anthropicLlm('k').create({ ...req, maxTokens: 16000, timeoutMs: 5000 });
    expect(stream.mock.calls[0][1]).toEqual({ timeout: 5000 });
    await anthropicLlm('k').create(req);
    expect(create.mock.calls[1][1]).toBeUndefined();
  });

  it('uses an empty requestId when the SDK gives none', async () => {
    create.mockResolvedValue({ ...message, _request_id: undefined });
    expect((await anthropicLlm('k').create(req)).requestId).toBe('');
  });

  it('omits tools and tool_choice when none requested', async () => {
    create.mockResolvedValue({ ...message, content: [{ type: 'text', text: 'x' }], stop_reason: 'end_turn' });
    const r = await anthropicLlm('k').create({ ...req, tool: undefined, webSearch: undefined });
    const p = create.mock.calls[0][0];
    expect(p.tools).toBeUndefined();
    expect(p.tool_choice).toBeUndefined();
    expect(r.toolInput).toBeUndefined();
  });

  it('submits batches and maps status', async () => {
    bCreate.mockResolvedValue({ id: 'b1' });
    const id = await anthropicLlm('k').submitBatch([{ customId: 'c1', params: req }]);
    expect(id).toBe('b1');
    expect(bCreate.mock.calls[0][0].requests[0].custom_id).toBe('c1');
    expect(bCreate.mock.calls[0][0].requests[0].params.max_tokens).toBe(100);
    const llm = anthropicLlm('k');
    bRetrieve.mockResolvedValueOnce({ processing_status: 'ended' });
    bRetrieve.mockResolvedValueOnce({ processing_status: 'canceling' });
    bRetrieve.mockResolvedValueOnce({ processing_status: 'in_progress' });
    expect(await llm.batchStatus('b1')).toBe('ended');
    expect(await llm.batchStatus('b1')).toBe('in_progress');
    expect(await llm.batchStatus('b1')).toBe('in_progress');
  });

  it('maps batch results incl. errored, canceled and expired', async () => {
    const entries = [
      { custom_id: 'ok', result: { type: 'succeeded', message } },
      { custom_id: 'bad', result: { type: 'errored', error: { type: 'error', error: { type: 'overloaded_error', message: 'busy' } } } },
      { custom_id: 'can', result: { type: 'canceled' } },
      { custom_id: 'exp', result: { type: 'expired' } },
    ];
    bResults.mockResolvedValue((async function* () { yield* entries; })());
    const out = await anthropicLlm('k').batchResults('b1');
    expect(out[0].customId).toBe('ok');
    expect(out[0].result?.toolInput).toEqual({ a: 1 });
    expect(out[1]).toEqual({ customId: 'bad', error: 'overloaded_error: busy' });
    expect(out[2]).toEqual({ customId: 'can', error: 'canceled' });
    expect(out[3]).toEqual({ customId: 'exp', error: 'expired' });
  });
});

describe('fakeLlm', () => {
  const ok = { toolInput: { z: 1 }, stopReason: 'tool_use', usage: { input_tokens: 1, output_tokens: 1 }, requestId: 'r', webUrls: [] };

  it('keys create by user string, records requests, throws Errors', async () => {
    const llm = fakeLlm({ hello: ok, boom: new Error('x') });
    expect(await llm.create(req)).toBe(ok);
    await expect(llm.create({ ...req, user: 'boom' })).rejects.toThrow('x');
    await expect(llm.create({ ...req, user: 'nope' })).rejects.toThrow(/no script/);
    expect(llm.calls.map((c) => c.user)).toEqual(['hello', 'boom', 'nope']);
  });

  it('runs batches by customId', async () => {
    const llm = fakeLlm({ a: ok, b: new Error('fail b') });
    const id = await llm.submitBatch([{ customId: 'a', params: req }, { customId: 'b', params: req }]);
    expect(await llm.batchStatus(id)).toBe('ended');
    expect(await llm.batchResults(id)).toEqual([{ customId: 'a', result: ok }, { customId: 'b', error: 'fail b' }]);
    expect(llm.batches[id].map((r) => r.customId)).toEqual(['a', 'b']);
  });
});
