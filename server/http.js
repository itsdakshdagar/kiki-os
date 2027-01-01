import { open } from './crypto.js';
import { isInvited } from './space.js';

export class HttpError extends Error {
  constructor(status, message, headers = {}) { super(message); this.status = status; this.headers = headers; }
}
export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

export const COOKIE = '__Host-session';
export const cookie = (name, value, maxAge) =>
  `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
export function readCookie(request, name) {
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

const list = (v) => (v || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
/** On the site owner's own list, not merely invited by a company. */
export const isListed = (env, email) => { const e = (email || '').toLowerCase(); return Boolean(e) && (list(env.ALLOWED_EMAILS).includes(e) || list(env.ALLOWED_DOMAINS).includes(e.split('@')[1])); };
// Addresses that belong to a person, not to a company.
const PUBLIC_MAIL = /^(gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|icloud|me|mac|proton|protonmail|pm|aol|zoho|zohomail|rediffmail|yandex|gmx|mail|tutanota|tuta|fastmail|hey|duck|web|t-online|freenet|qq|163|126|sina|sohu|naver|daum|hanmail|comcast|verizon|att|sbcglobal|bellsouth|cox|charter|btinternet|sky|orange|wanadoo|free|laposte|sfr|libero|virgilio|seznam|wp|onet|interia|o2|abv|ukr|rambler|bk|inbox|list|uol|bol|terra|sify|indiatimes|in|mailinator|yopmail|guerrillamail|simplelogin|posteo|mailbox|hushmail|runbox)\.((com|co|net|org|ne|or)\.[a-z]{2}|[a-z]{2,})$/;
export const isPersonal = (email) => PUBLIC_MAIL.test((email || '').toLowerCase().split('@')[1] || '');
/** Personal accounts may always use it for themselves, unless the owner sets PERSONAL_SIGNUP to false. They can never start a company. A work address needs to be on a list, or added by its company. */
export async function isAllowed(env, email) {
  const e = (email || '').toLowerCase(); if (!e) return false;
  return env.OPEN_SIGNUP === 'true' || (isPersonal(e) && env.PERSONAL_SIGNUP !== 'false') || isListed(env, e) || isInvited(env, e);
}
export async function getUser(request, env) {
  const s = await open(env.SESSION_SECRET, 'session', readCookie(request, COOKIE));
  return s && await isAllowed(env, s.email) ? s : null; // re-checked on every request, so removing someone takes effect at once
}
export async function requireUser(request, env) {
  const user = await getUser(request, env);
  if (!user) throw new HttpError(401, 'Sign in first.');
  return user;
}

/** Cookie-authenticated writes must come from our own pages. */
export function requireSameOrigin(request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) throw new HttpError(403, 'Request came from another site.');
}
export async function readJson(request, maxBytes) {
  if (!(request.headers.get('content-type') || '').startsWith('application/json')) throw new HttpError(415, 'Send JSON.');
  if (Number(request.headers.get('content-length') || 0) > maxBytes) throw new HttpError(413, 'Request is too large.');
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'Request is empty.');
  const chunks = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) { await reader.cancel(); throw new HttpError(413, 'Request is too large.'); }
    chunks.push(value);
  }
  const all = new Uint8Array(size); let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.length; }
  try { return JSON.parse(new TextDecoder().decode(all)); } catch { throw new HttpError(400, 'Request is not valid JSON.'); }
}

/** Small strict validator: unknown fields, wrong types and oversized values are rejected. */
export function check(value, shape, path = 'body') {
  const bad = (why) => { throw new HttpError(400, `${path} ${why}`); };
  if (shape.optional && value === undefined) return value;
  if (shape.enum) { if (!shape.enum.includes(value)) bad('has an unsupported value'); return value; }
  switch (shape.type) {
    case 'string':
      if (typeof value !== 'string') bad('must be text');
      if (value.length > (shape.max ?? 1000) || value.length < (shape.min ?? 0)) bad('has the wrong length');
      if (shape.pattern && !shape.pattern.test(value)) bad('has the wrong format');
      return value;
    case 'number':
      if (!Number.isInteger(value) || value < shape.min || value > shape.max) bad('is out of range');
      return value;
    case 'boolean': if (typeof value !== 'boolean') bad('must be true or false'); return value;
    case 'json': if (JSON.stringify(value ?? null).length > shape.max) bad('is too large'); return value;
    case 'array':
      if (!Array.isArray(value) || value.length > shape.max) bad('must be a list of allowed length');
      value.forEach((v, i) => check(v, shape.items, `${path}[${i}]`)); return value;
    case 'object': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) bad('must be an object');
      for (const k of Object.keys(value)) if (!Object.hasOwn(shape.fields, k)) bad(`has an unknown field "${k.slice(0, 40)}"`);
      for (const [k, s] of Object.entries(shape.fields)) check(value[k], s, `${path}.${k}`);
      return value;
    }
    default: return bad('cannot be checked');
  }
}

// Rate limits. With a D1 database bound as DB the count is shared across Cloudflare; without it, each server instance counts alone.
const memory = new Map();
export async function rateLimit(env, name, who, max, windowSec) {
  const slot = Math.floor(Date.now() / 1000 / windowSec);
  const key = `${name}:${who}:${slot}`;
  let count;
  if (env.DB) {
    try {
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS rate (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL) WITHOUT ROWID').run();
      const row = await env.DB.prepare('INSERT INTO rate (k, n, exp) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n')
        .bind(key, (slot + 2) * windowSec).first();
      count = row.n;
      if (Math.random() < 0.01) await env.DB.prepare('DELETE FROM rate WHERE exp < ?1').bind(Math.floor(Date.now() / 1000)).run();
    } catch (e) { // Without a count there is no limit, so nothing gets through.
      console.error('rate limit', e?.message); throw new HttpError(503, /daily row/i.test(e?.message) ? 'This site has reached its free limit for today. It opens again at midnight UTC.' : 'The site is busy. Try again in a moment.');
    }
  } else {
    if (memory.size > 5000) for (const k of memory.keys()) if (!k.endsWith(`:${slot}`)) memory.delete(k);
    count = (memory.get(key) || 0) + 1;
    memory.set(key, count);
  }
  if (count > max) throw new HttpError(429, 'Too many requests. Wait a moment and try again.', { 'retry-after': String(windowSec) });
}
export const ipOf = (request) => request.headers.get('cf-connecting-ip') || 'local';
