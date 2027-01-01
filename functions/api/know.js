import { check, HttpError, json, rateLimit, readJson, requireUser } from '../../server/http.js';
import { SOURCES } from '../../server/know.js';

/** One question to one free public source. The page picks a source by name and never supplies an address. */
export async function onRequestPost({ request, env }) {
  const user = await requireUser(request, env); await rateLimit(env, 'know', user.sub, 30, 60); await rateLimit(env, 'know-day', user.sub, 1000, 86400);
  const { source, what } = check(await readJson(request, 2000), { type: 'object', fields: { source: { enum: Object.keys(SOURCES) }, what: { type: 'string', min: 1, max: 160, pattern: /^[^\p{Cc}<>]+$/u } } });
  let r; try { r = await SOURCES[source](what); } catch (e) { console.error('know', source, e?.message); throw new HttpError(502, 'That source did not answer. Try again shortly.'); }
  return json(r ? { text: r.text.slice(0, 6000), from: r.from } : { text: '', from: '' });
}
