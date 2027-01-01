import { COOKIE, cookie, isAllowed, readCookie } from '../../../server/http.js';
import { open, seal } from '../../../server/crypto.js';
import { readIdToken, tokenRequest } from '../../../server/google.js';

const DAY = 86400;
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const go = (path, cookies = []) => {
    const headers = new Headers({ location: path, 'cache-control': 'no-store' });
    for (const c of [cookie('__Host-flow', '', 0), ...cookies]) headers.append('set-cookie', c);
    return new Response(null, { status: 302, headers });
  };
  const state = url.searchParams.get('state'); const started = await open(env.SESSION_SECRET, 'flow', readCookie(request, '__Host-flow')); const here = Boolean(started) && started.state === state;
  const flow = here ? started : await open(env.SESSION_SECRET, 'home', state);
  if (!flow) return go('/app/?error=expired');
  // A sign-in that began in an installed app always ends there, whether it worked or not. What follows # never leaves the browser.
  const back = (kind, value) => {
    if (!flow.challenge || flow.home) return go(`/app/?error=${value}`);
    if (flow.port && (kind === 'grant' || flow.app)) return go(`http://127.0.0.1:${flow.port}/done?${kind}=${value}`);
    return go(`/signed-in/#${kind}=${value}${flow.port ? '&on=computer' : ''}`);
  };
  if (!url.searchParams.get('code')) return back('error', 'cancelled');

  let tokens;
  try {
    tokens = await tokenRequest(env, {
      grant_type: 'authorization_code', code: url.searchParams.get('code'),
      code_verifier: flow.verifier, redirect_uri: `${url.origin}/api/auth/callback`,
    });
  } catch { return back('error', 'google'); }
  const id = readIdToken(tokens.id_token);
  if (id.aud !== env.GOOGLE_CLIENT_ID || !id.email_verified || !await isAllowed(env, id.email)) return back('error', 'not-allowed');
  if (!(tokens.scope || '').includes('drive.file')) return back('error', 'drive');

  const user = {
    sub: id.sub, email: id.email, hd: String(id.hd || '').toLowerCase(), name: (id.given_name || id.name || id.email).slice(0, 60),
    rt: tokens.refresh_token, gmail: tokens.scope.includes('gmail.send'), exp: Date.now() + 30 * DAY * 1000,
  };
  const session = async () => cookie(COOKIE, await seal(env.SESSION_SECRET, 'session', user), 30 * DAY);
  if (flow.home) return go(`/app/#grant=${await seal(env.SESSION_SECRET, 'grant', { user, challenge: flow.challenge, exp: Date.now() + 600_000 })}`, here ? [await session()] : []);
  if (flow.challenge) {
    return back('grant', await seal(env.SESSION_SECRET, 'grant', { user, challenge: flow.challenge, exp: Date.now() + 120_000 }));
  }
  return go('/app/', [await session()]);
}
