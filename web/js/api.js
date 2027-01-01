export class ApiError extends Error { constructor(message, status) { super(message); this.status = status; } }
export async function api(path, body, { signal } = {}) {
  let res;
  try {
    res = await fetch(`/api/${path}`, body === undefined ? { signal } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch (e) { if (e.name === 'AbortError') throw e; throw new ApiError('You are offline, or the server cannot be reached.', 0); }
  if ((res.headers.get('content-type') || '').includes('event-stream')) return res;
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(data?.error || 'The server is not set up yet. Follow SETUP.md.', res.status);
  return data;
}
let google = null;
export async function googleToken() {
  if (google && google.until > Date.now() + 60_000) return google.token;
  const t = await api('auth/google-token', {});
  google = { token: t.token, until: Date.now() + t.expiresIn * 1000 };
  return google.token;
}
export async function googleFetch(url, init = {}) {
  const go = async () => fetch(url, { ...init, headers: { ...init.headers, authorization: `Bearer ${await googleToken()}` } });
  let res = await go();
  if (res.status === 401) { google = null; res = await go(); }
  if (!res.ok) throw new ApiError(res.status === 403 ? 'Google refused this. Check that the API is switched on and access was granted.' : `Google returned an error (${res.status}).`, res.status);
  return res;
}
