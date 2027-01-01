import { check, HttpError, json, rateLimit, readJson, requireUser } from '../../../server/http.js';
import { open } from '../../../server/crypto.js';
import { explain, PROVIDERS } from '../../../server/providers.js';
import { MOODS, VOICES } from '../../../server/voices.js';

/** Reads a short answer aloud in a mode's own voice, with the person's own Gemini key. Nothing is stored. */
export async function onRequestPost({ request, env }) {
  const user = await requireUser(request, env);
  await rateLimit(env, 'tts', user.sub, 30, 60); await rateLimit(env, 'tts-day', user.sub, 400, 86400);
  const body = check(await readJson(request, 16_000), { type: 'object', fields: { key: { type: 'string', max: 4096, min: 20 }, mode: { enum: Object.keys(VOICES) }, mood: { enum: Object.keys(MOODS), optional: true }, text: { type: 'string', min: 1, max: 700 } } });
  const sealed = await open(env.SESSION_SECRET, 'apikey', body.key, `${user.sub}|google`); if (!sealed) throw new HttpError(401, 'Add your Gemini key again in Settings.');
  const { voice, style: own } = VOICES[body.mode]; const style = body.mode === 'kiki' && body.mood ? `${own} ${MOODS[body.mood]}` : own;
  const res = await fetch(`${PROVIDERS.google.base}/v1beta/interactions`, { method: 'POST', signal: AbortSignal.timeout(20_000), headers: { 'content-type': 'application/json', 'x-goog-api-key': sealed.key }, body: JSON.stringify({
    model: 'gemini-3.8-flash-tts', input: [{ type: 'user_input', content: [{ type: 'text', text: body.text, annotations: [{ type: 'speech_metadata', style }] }] }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice }] },
  }) }).catch(() => null);
  if (!res) throw new HttpError(504, 'The voice took too long.'); const text = await res.text(); if (!res.ok) { console.error('tts upstream', res.status); return json({ error: explain(res.status, text) }, res.status === 429 ? 429 : 502); }
  let audio = null; try { for (const s of JSON.parse(text).steps || []) for (const c of s.content || []) if (typeof c.data === 'string' && /^[A-Za-z0-9+/=]+$/.test(c.data)) audio ||= c.data; } catch { /* not what was promised */ }
  if (!audio || audio.length > 8_000_000) throw new HttpError(502, 'The voice service sent nothing to play.'); return json({ audio });
}
