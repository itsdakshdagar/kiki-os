import { check, COOKIE, cookie, HttpError, json, readJson } from '../../../server/http.js';
import { open, seal, sha256 } from '../../../server/crypto.js';

export async function onRequestPost({ request, env }) {
  const body = check(await readJson(request, 12_000), { type: 'object', fields: {
    grant: { type: 'string', max: 8192, min: 20 }, verifier: { type: 'string', pattern: /^[\w-]{43,128}$/ },
  } });
  const grant = await open(env.SESSION_SECRET, 'grant', body.grant);
  if (!grant || grant.challenge !== await sha256(body.verifier)) throw new HttpError(401, 'That sign-in has expired. Try again.');
  return json({ ok: true }, 200, { 'set-cookie': cookie(COOKIE, await seal(env.SESSION_SECRET, 'session', grant.user), 30 * 86400) });
}
