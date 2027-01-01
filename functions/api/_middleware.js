import { HttpError, ipOf, json, rateLimit, requireSameOrigin } from '../../server/http.js';

// Runs before every /api route: request limits, origin check for writes, and safe error replies.
export async function onRequest(context) {
  const { request, env, next } = context;
  try {
    const auth = new URL(request.url).pathname.startsWith('/api/auth/');
    await rateLimit(env, 'ip', ipOf(request), 180, 60);
    if (auth) await rateLimit(env, 'auth', ipOf(request), 40, 300);
    if (!['GET', 'HEAD'].includes(request.method)) requireSameOrigin(request);
    const response = await next();
    const out = new Response(response.body, response);
    out.headers.set('x-content-type-options', 'nosniff');
    out.headers.set('referrer-policy', 'no-referrer');
    return out;
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status, error.headers);
    console.error('api error', error?.message);
    return json({ error: 'Something went wrong on the server.' }, 500);
  }
}
