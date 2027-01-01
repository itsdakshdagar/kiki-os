import { cookie, HttpError } from '../../../server/http.js';
import { randomToken, seal, sha256 } from '../../../server/crypto.js';
import { BASE_SCOPES, GMAIL_SCOPES, googleReady } from '../../../server/google.js';

export async function onRequestGet({ request, env }) {
  if (!googleReady(env)) throw new HttpError(503, 'Google sign-in is not set up yet. Follow SETUP.md, part 2.');
  const url = new URL(request.url);
  const gmail = url.searchParams.get('gmail') === '1';
  // Installed apps sign in through the real browser, then prove they started it with a one-time code.
  const challenge = url.searchParams.get('challenge') || '';
  const port = Number(url.searchParams.get('port') || 0);
  if (challenge && !/^[\w-]{43}$/.test(challenge)) throw new HttpError(400, 'Bad sign-in request.');
  if (port && (!Number.isInteger(port) || port < 1024 || port > 65535)) throw new HttpError(400, 'Bad sign-in request.');

  const state = randomToken(); const verifier = randomToken(48);
  const flow = await seal(env.SESSION_SECRET, 'flow', { state, verifier, gmail, challenge, port, exp: Date.now() + 600_000 });
  const to = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  to.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: `${url.origin}/api/auth/callback`, response_type: 'code',
    scope: gmail ? `${BASE_SCOPES} ${GMAIL_SCOPES}` : BASE_SCOPES,
    state, code_challenge: await sha256(verifier), code_challenge_method: 'S256',
    access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true',
  }).toString();
  return new Response(null, { status: 302, headers: { location: to.href, 'set-cookie': cookie('__Host-flow', flow, 600), 'cache-control': 'no-store' } });
}
