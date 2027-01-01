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
  const flow = await open(env.SESSION_SECRET, 'flow', readCookie(request, '__Host-flow'));
  if (!flow || flow.state !== url.searchParams.get('state')) return go('/app/?error=expired');
  if (!url.searchParams.get('code')) return go('/app/?error=cancelled');

  let tokens;
  try {
    tokens = await tokenRequest(env, {
      grant_type: 'authorization_code', code: url.searchParams.get('code'),
      code_verifier: flow.verifier, redirect_uri: `${url.origin}/api/auth/callback`,
    });
  } catch { return go('/app/?error=google'); }
  const id = readIdToken(tokens.id_token);
  if (id.aud !== env.GOOGLE_CLIENT_ID || !id.email_verified || !await isAllowed(env, id.email)) return go('/app/?error=not-allowed');
  if (!(tokens.scope || '').includes('drive.file')) return go('/app/?error=drive');

  const user = {
    sub: id.sub, email: id.email, hd: String(id.hd || '').toLowerCase(), name: (id.given_name || id.name || id.email).slice(0, 60),
    rt: tokens.refresh_token, gmail: tokens.scope.includes('gmail.send'), exp: Date.now() + 30 * DAY * 1000,
  };
  if (flow.challenge) {
    const grant = await seal(env.SESSION_SECRET, 'grant', { user, challenge: flow.challenge, exp: Date.now() + 120_000 });
    return go(flow.port ? `http://127.0.0.1:${flow.port}/done?grant=${grant}` : `kikios://auth?grant=${grant}`);
  }
  return go('/app/', [cookie(COOKIE, await seal(env.SESSION_SECRET, 'session', user), 30 * DAY)]);
}
