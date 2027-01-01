// The only AI services and models this server will talk to.
export const PROVIDERS = {
  anthropic: {
    base: 'https://api.anthropic.com',
    models: ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6', 'claude-fable-5-2'],
  },
  google: {
    base: 'https://generativelanguage.googleapis.com',
    models: ['gemini-3.5-flash-lite', 'gemini-3.8-flash'],
  },
  nvidia: {
    base: 'https://integrate.api.nvidia.com',
    models: ['nvidia/nemotron-3.5-lightning-30b-a3b', 'nvidia/nemotron-3.5-super-vl-120b-a12b', 'nvidia/nemotron-3-ultra-550b-a55b'],
  },
};
const EFFORT = ['low', 'medium', 'high'];
const id = { type: 'string', max: 200, min: 1 };
export const CHAT_SHAPE = { type: 'object', fields: {
  provider: { enum: Object.keys(PROVIDERS) },
  model: id,
  key: { type: 'string', max: 4096, min: 20 },
  effort: { enum: EFFORT },
  maxTokens: { type: 'number', min: 256, max: 16000 },
  system: { type: 'string', max: 40_000 },
  messages: { type: 'array', max: 200, items: { type: 'json', max: 3_000_000 } },
  tools: { type: 'array', max: 40, items: { type: 'object', fields: {
    name: { type: 'string', pattern: /^[a-z_]{2,40}$/ }, description: { type: 'string', max: 1200 }, input_schema: { type: 'json', max: 6000 },
  } } },
} };

export function buildChat(body, key) {
  const { provider, model, effort, maxTokens, system, messages, tools } = body;
  const p = PROVIDERS[provider];
  if (provider === 'anthropic') {
    const haiku = model === 'claude-haiku-5-5';
    return [`${p.base}/v1/messages`, {
      'x-api-key': key, 'anthropic-version': '2026-10-21',
      // If a safety check declines, Claude can retry the same request on a suitable model.
      ...(haiku ? {} : { 'anthropic-beta': 'server-side-fallback-2026-07-01' }),
    }, {
      model, max_tokens: maxTokens, stream: true, output_config: { effort },
      ...(haiku ? {} : { fallbacks: 'default' }),
      cache_control: { type: 'ephemeral' },
      system, messages,
      ...(tools.length ? { tools: tools.map((t) => ({ ...t, eager_input_streaming: true })) } : {}),
    }];
  }
  const path = provider === 'google' ? '/v1beta/openai/chat/completions' : '/v1/chat/completions';
  return [`${p.base}${path}`, { authorization: `Bearer ${key}` }, {
    model, max_tokens: maxTokens, stream: true, stream_options: { include_usage: true },
    ...(provider === 'google' ? { reasoning_effort: effort } : {}),
    messages: [{ role: 'system', content: system }, ...messages],
    ...(tools.length ? { tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } })) } : {}),
  }];
}

/** Turns a provider error into something a person can act on, without passing on raw upstream text. */
export function explain(status, text) {
  if (/credit balance is too low/i.test(text)) return 'This API key has no credit left. Add credit or switch to another provider in Settings.';
  if (status === 401 || status === 403) return 'The AI provider rejected this API key. Check it in Settings.';
  if (status === 429) return 'The AI provider\'s limit is reached. Wait a little, or switch provider in Settings.';
  if (status === 404) return 'This model is not available to your API key.';
  if (status === 413) return 'That was too much for one request. Start a new conversation.';
  if (status >= 500) return 'The AI provider is having trouble. Try again shortly.';
  return 'The AI provider could not process that request.';
}
