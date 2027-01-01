import { check, HttpError, json, rateLimit, readJson, requireUser } from '../../../server/http.js';
import { open } from '../../../server/crypto.js';
import { explain, PROVIDERS } from '../../../server/providers.js';

/** Speech to text. Whisper large v3 turbo first, on this site's own Cloudflare account, then the person's own Gemini key. The audio is not stored. */
export async function onRequestPost({ request, env }) {
  const user = await requireUser(request, env);
  await rateLimit(env, 'stt', user.sub, 20, 60); await rateLimit(env, 'stt-day', user.sub, 300, 86400);
  const body = check(await readJson(request, 4_000_000), { type: 'object', fields: {
    key: { type: 'string', max: 4096, min: 20, optional: true }, audio: { type: 'string', max: 3_900_000, min: 100, pattern: /^[A-Za-z0-9+/=]+$/ },
    lang: { type: 'string', max: 8, pattern: /^[a-z]{2}(-[A-Z]{2})?$/, optional: true }, names: { type: 'string', max: 240, optional: true },
  } });
  if (env.AI) {
    try {
      const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: body.audio, vad_filter: true, condition_on_previous_text: false, ...(body.lang ? { language: body.lang.slice(0, 2) } : {}), ...(body.names ? { initial_prompt: `Names that may be said: ${body.names}.` } : {}) });
      return json({ text: String(r?.text || '').trim().slice(0, 4000), by: 'whisper' });
    } catch (e) { console.error('whisper', e?.message); if (!body.key) throw new HttpError(503, 'Speech recognition is used up for today on this site. Add a Gemini key in Settings to keep talking.'); }
  }
  if (!body.key) throw new HttpError(400, 'Voice on this device needs a Gemini key. It is free: add one in Settings.');
  const sealed = await open(env.SESSION_SECRET, 'apikey', body.key, `${user.sub}|google`); if (!sealed) throw new HttpError(401, 'Add your Gemini key again in Settings.');
  const res = await fetch(`${PROVIDERS.google.base}/v1beta/models/gemini-3.5-flash-lite:generateContent`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': sealed.key },
    body: JSON.stringify({ contents: [{ parts: [
      { text: 'Write down exactly what is said in this recording, in the language spoken. Return only the words. If nobody speaks, return nothing.' },
      { inlineData: { mimeType: 'audio/wav', data: body.audio } },
    ] }] }),
  });
  const text = await res.text(); if (!res.ok) return json({ error: explain(res.status, text) }, 502);
  const parts = JSON.parse(text).candidates?.[0]?.content?.parts || []; return json({ text: parts.map((p) => p.text || '').join('').trim().slice(0, 4000), by: 'gemini' });
}
