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
  const app = url.searchParams.get('app') === '2'; // apps that can also be told why a sign-in failed
  if (challenge && !/^[\w-]{43}$/.test(challenge)) throw new HttpError(400, 'Bad sign-in request.');
  if (port && (!Number.isInteger(port) || port < 1024 || port > 65535)) throw new HttpError(400, 'Bad sign-in request.');

  // An iPhone may finish a Home Screen sign-in in Safari, which keeps its own cookies. The sealed state then still yields a code, but never a session.
  const home = Boolean(challenge) && url.searchParams.get('home') === '1';
  const verifier = randomToken(48); const exp = Date.now() + 600_000;
  const state = home ? await seal(env.SESSION_SECRET, 'home', { verifier, gmail, challenge, home, exp }) : randomToken();
  const flow = await seal(env.SESSION_SECRET, 'flow', { state, verifier, gmail, challenge, port, app, home, exp });
  const to = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  to.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: `${url.origin}/api/auth/callback`, response_type: 'code',
    scope: gmail ? `${BASE_SCOPES} ${GMAIL_SCOPES}` : BASE_SCOPES,
    state, code_challenge: await sha256(verifier), code_challenge_method: 'S256',
    access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true',
  }).toString();
  return new Response(null, { status: 302, headers: { location: to.href, 'set-cookie': cookie('__Host-flow', flow, 600), 'cache-control': 'no-store' } });
}
