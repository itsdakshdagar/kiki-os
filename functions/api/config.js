import { getUser, isPersonal, json } from '../../server/http.js';
import { googleReady } from '../../server/google.js';

export async function onRequestGet({ request, env }) {
  const ready = Boolean(env.SESSION_SECRET);
  const user = ready ? await getUser(request, env) : null;
  return json({
    google: googleReady(env), teams: Boolean(env.DB), hearing: Boolean(env.AI),
    user: user && { id: user.sub, name: user.name, email: user.email, gmail: Boolean(user.gmail), personal: isPersonal(user.email) },
  });
}
