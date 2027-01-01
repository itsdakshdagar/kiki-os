import { check, HttpError, isListed, isPersonal, json, rateLimit, readJson, requireUser } from '../../../server/http.js';
import { isInvited } from '../../../server/space.js';
import { open } from '../../../server/crypto.js';
import { explain, PROVIDERS } from '../../../server/providers.js';

/** A clean sentence with the names in it. The engine copies its style, so it also writes cleaner sentences. */
const hint = (names) => `${names}. This is one clear request, written without filler words.`;
/** Over silence the engine sometimes repeats its own hint. That was never said. */
const said = (text, names) => { const t = String(text || '').trim(); return names && (t.startsWith(names.slice(0, 40)) && names.length > 12 || /written without filler words/i.test(t)) ? t.replace(hint(names), '').replace(/^.*written without filler words\.?/i, '').trim() : t; };

/** The free hearing is shared by the whole site. A personal account gets a fair part of it each day, then uses its own key. */
async function mayShare(env, user) {
  if (!isPersonal(user.email) || isListed(env, user.email) || await isInvited(env, user.email)) return true;
  try { await rateLimit(env, 'stt-shared', user.sub, 60, 86400); return true; } catch { return false; }
}
/** Speech to text. Whisper large v3 turbo first, on this site's own Cloudflare account, then the person's own Gemini key. The audio is not stored. */
export async function onRequestPost({ request, env }) {
  const user = await requireUser(request, env);
  await rateLimit(env, 'stt', user.sub, 20, 60); await rateLimit(env, 'stt-day', user.sub, 300, 86400);
  const body = check(await readJson(request, 4_000_000), { type: 'object', fields: {
    key: { type: 'string', max: 4096, min: 20, optional: true }, audio: { type: 'string', max: 3_900_000, min: 100, pattern: /^[A-Za-z0-9+/=]+$/ },
    lang: { type: 'string', max: 8, pattern: /^[a-z]{2}(-[A-Z]{2})?$/, optional: true }, names: { type: 'string', max: 240, optional: true },
  } });
  const shared = env.AI && await mayShare(env, user);
  if (shared) {
    try {
      const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: body.audio, vad_filter: true, condition_on_previous_text: false, beam_size: 5, no_speech_threshold: 0.5, hallucination_silence_threshold: 1, ...(body.lang ? { language: body.lang.slice(0, 2) } : {}), ...(body.names ? { initial_prompt: hint(body.names) } : {}) });
      return json({ text: said(r?.text, body.names).slice(0, 4000), by: 'whisper' });
    } catch (e) { console.error('whisper', e?.message); if (!body.key) throw new HttpError(503, 'Speech recognition is used up for today on this site. Add a Gemini key in Settings to keep talking.'); }
  }
  if (!body.key && env.AI) throw new HttpError(429, 'You have used today\'s free listening. Add a free Gemini key in Settings to keep talking.');
  if (!body.key) throw new HttpError(400, 'Voice on this device needs a Gemini key. It is free: add one in Settings.');
  const sealed = await open(env.SESSION_SECRET, 'apikey', body.key, `${user.sub}|google`); if (!sealed) throw new HttpError(401, 'Add your Gemini key again in Settings.');
  const res = await fetch(`${PROVIDERS.google.base}/v1beta/models/gemini-3.5-flash-lite:generateContent`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': sealed.key },
    body: JSON.stringify({ contents: [{ parts: [
      { text: 'Write down what the person in this recording says, in the language spoken. Leave out sounds such as um and uh, words repeated by accident, and half words from a false start. Change nothing else: never guess, add, answer or improve. If a word is unclear, write what was most likely said, not a word that only sounds alike. Return only the words. If nobody speaks, return nothing.' },
      { inlineData: { mimeType: 'audio/wav', data: body.audio } },
    ] }] }),
  });
  const text = await res.text(); if (!res.ok) return json({ error: explain(res.status, text) }, 502);
  const parts = JSON.parse(text).candidates?.[0]?.content?.parts || []; return json({ text: parts.map((p) => p.text || '').join('').trim().slice(0, 4000), by: 'gemini' });
}
