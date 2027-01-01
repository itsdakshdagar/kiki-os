import { COOKIE, cookie, getUser, json } from '../../../server/http.js';

export async function onRequestPost({ request, env }) {
  const user = env.SESSION_SECRET ? await getUser(request, env) : null;
  if (user?.rt) await fetch('https://oauth2.googleapis.com/revoke', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: user.rt }),
  }).catch(() => {});
  return json({ ok: true }, 200, { 'set-cookie': cookie(COOKIE, '', 0) });
}
