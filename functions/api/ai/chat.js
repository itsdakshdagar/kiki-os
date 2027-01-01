import { check, HttpError, json, rateLimit, readJson, requireUser } from '../../../server/http.js';
import { open } from '../../../server/crypto.js';
import { buildChat, CHAT_SHAPE, explain, PROVIDERS } from '../../../server/providers.js';

export async function onRequestPost({ request, env }) {
  const user = await requireUser(request, env);
  await rateLimit(env, 'ai', user.sub, 60, 60);
  await rateLimit(env, 'ai-day', user.sub, 3000, 86400);
  const body = check(await readJson(request, 12_000_000), CHAT_SHAPE);
  if (!PROVIDERS[body.provider].models.includes(body.model)) throw new HttpError(400, 'That model is not supported.');
  const sealed = await open(env.SESSION_SECRET, 'apikey', body.key, `${user.sub}|${body.provider}`);
  if (!sealed) throw new HttpError(401, 'Add your API key again in Settings.');

  const [url, headers, payload] = buildChat(body, sealed.key);
  const upstream = await fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(payload), signal: request.signal,
  });
  if (!upstream.ok) {
    const text = (await upstream.text()).slice(0, 2000);
    console.error('ai upstream', body.provider, upstream.status);
    return json({ error: explain(upstream.status, text), status: upstream.status }, upstream.status === 429 ? 429 : 502);
  }
  return new Response(upstream.body, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' } });
}
