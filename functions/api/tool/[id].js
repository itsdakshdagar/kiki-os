import { HttpError, rateLimit, requireUser } from '../../../server/http.js';
import { database, toolFor } from '../../../server/space.js';
import { TOOL_CSP, toolPage } from '../../../server/tool-page.js';

export async function onRequestGet({ request, env, params }) {
  const user = await requireUser(request, env); await rateLimit(env, 'tool', user.sub, 60, 60); if (!/^[\w-]{16}$/.test(params.id)) throw new HttpError(404, 'That tool is not available to you.');
  const { tool } = await toolFor(await database(env), user, params.id); if (!tool.html) throw new HttpError(404, 'That tool opens from its own link.');
  if (new URL(request.url).searchParams.get('rev') !== tool.rev) throw new HttpError(409, 'This tool was changed. Close it and open it again.');
  return new Response(toolPage(tool.html), { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': TOOL_CSP, 'cross-origin-embedder-policy': 'require-corp', 'cross-origin-resource-policy': 'same-origin', 'cache-control': 'no-store', 'x-dns-prefetch-control': 'off' } });
}
