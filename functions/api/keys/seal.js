import { check, HttpError, json, rateLimit, readJson, requireUser } from '../../../server/http.js';
import { seal } from '../../../server/crypto.js';
import { PROVIDERS } from '../../../server/providers.js';

async function works(provider, key) {
  const base = PROVIDERS[provider].base;
  if (provider === 'anthropic') return fetch(`${base}/v1/models?limit=1`, { headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21' } });
  if (provider === 'google') return fetch(`${base}/v1beta/models?pageSize=1`, { headers: { 'x-goog-api-key': key } });
  // NVIDIA's model list is public, so only a tiny real request proves the key works.
  return fetch(`${base}/v1/chat/completions`, {
    method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: PROVIDERS.nvidia.models[0], max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }),
  });
}

/** Checks a person's API key once, then returns it encrypted. Only this server can open it, and only for that person. Nothing is stored here. */
export async function onRequestPost({ request, env }) {
  const user = await requireUser(request, env);
  await rateLimit(env, 'seal', user.sub, 10, 600);
  const { provider, key } = check(await readJson(request, 2000), { type: 'object', fields: {
    provider: { enum: Object.keys(PROVIDERS) }, key: { type: 'string', min: 20, max: 400, pattern: /^[\w.\-]+$/ },
  } });
  const res = await works(provider, key);
  await res.body?.cancel();
  if ([400, 401, 403].includes(res.status)) throw new HttpError(400, 'That key was rejected by the provider. Copy it again and check for missing characters.');
  if (!res.ok && res.status !== 429) throw new HttpError(502, 'Could not check that key right now. Try again shortly.');
  return json({ sealed: await seal(env.SESSION_SECRET, 'apikey', { key }, `${user.sub}|${provider}`), hint: key.slice(-4) });
}
