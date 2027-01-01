import { HttpError, json, rateLimit, requireUser } from '../../../server/http.js';
import { tokenRequest } from '../../../server/google.js';

/** Gives the signed-in person a one-hour Google token for their own Drive and Gmail. The long-lived token never leaves the server cookie. */
export async function onRequestPost({ request, env }) {
  const user = await requireUser(request, env);
  if (!user.rt) throw new HttpError(403, 'Sign in with Google to use this.');
  await rateLimit(env, 'gtoken', user.sub, 20, 600);
  const t = await tokenRequest(env, { grant_type: 'refresh_token', refresh_token: user.rt });
  return json({ token: t.access_token, expiresIn: t.expires_in, gmail: Boolean(user.gmail) });
}
