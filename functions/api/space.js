import { json, rateLimit, readJson, requireUser } from '../../server/http.js';
import { handle } from '../../server/space.js';

export async function onRequestPost({ request, env }) {
  const user = await requireUser(request, env); await rateLimit(env, 'space', user.sub, 240, 60);
  return json(await handle(env, user, await readJson(request, 1_200_000)));
}
