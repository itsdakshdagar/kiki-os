import { googleFetch } from './api.js';
const BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const get = async (p) => (await googleFetch(BASE + p)).json();
const header = (m, n) => m.payload?.headers?.find((h) => h.name.toLowerCase() === n)?.value || '';
const b64 = (bytes) => { let s = ''; for (const x of bytes) s += String.fromCharCode(x); return btoa(s); };
const decode = (d) => new TextDecoder().decode(Uint8Array.from(atob(d.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
export const addressOf = (v) => (/<([^<>\s]+@[^<>\s]+)>/.exec(v)?.[1] || v).trim().toLowerCase();
export const isAddress = (v) => typeof v === 'string' && v.length < 255 && /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[a-z]{2,}$/i.test(v);

export async function searchMail(query, max = 8) {
  const { messages = [] } = await get(`/messages?maxResults=${Math.min(max, 15)}&q=${encodeURIComponent(query)}`);
  return Promise.all(messages.map(async ({ id }) => { const m = await get(`/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`); return { id, from: header(m, 'from'), subject: header(m, 'subject'), date: header(m, 'date'), unread: m.labelIds?.includes('UNREAD') || false, preview: m.snippet }; }));
}
function textOf(p) {
  if (!p) return ''; if (p.mimeType === 'text/plain' && p.body?.data) return decode(p.body.data);
  for (const part of p.parts || []) { const t = textOf(part); if (t) return t; }
  if (p.mimeType === 'text/html' && p.body?.data) return new DOMParser().parseFromString(decode(p.body.data), 'text/html').body.textContent.replace(/\s+/g, ' ');
  return '';
}
export async function readMail(id) {
  if (!/^[0-9a-f]{8,32}$/i.test(id)) throw new Error('That is not a valid message id.');
  const m = await get(`/messages/${id}?format=full`); return { id, threadId: m.threadId, from: header(m, 'from'), to: header(m, 'to'), subject: header(m, 'subject'), date: header(m, 'date'), messageId: header(m, 'message-id'), text: textOf(m.payload).slice(0, 12_000) };
}
export function buildMail({ to, subject, body, inReplyTo }) {
  if (!isAddress(to)) throw new Error('The recipient must be one full email address.');
  const enc = new TextEncoder(); const clean = (v) => v.replace(/[\r\n]+/g, ' '); const lines = [`To: ${to}`, `Subject: =?UTF-8?B?${b64(enc.encode(clean(subject).slice(0, 200)))}?=`];
  if (inReplyTo) lines.push(`In-Reply-To: ${clean(inReplyTo)}`, `References: ${clean(inReplyTo)}`);
  lines.push('MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64(enc.encode(body)).replace(/.{76}/g, '$&\r\n')); return lines.join('\r\n');
}
export async function sendMail(mail) {
  const raw = b64(new TextEncoder().encode(buildMail(mail))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return (await googleFetch(`${BASE}/messages/send`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ raw, ...(mail.threadId ? { threadId: mail.threadId } : {}) }) })).json();
}
/** People you have actually written to or heard from, one entry per address. */
export async function mailPeople(name) {
  const safe = name.replace(/["(){}]/g, ' ').trim().toLowerCase(); if (!safe) return [];
  const found = new Map(); for (const m of await searchMail(`from:(${safe})`, 15)) { const email = addressOf(m.from); if (isAddress(email) && m.from.toLowerCase().includes(safe.split(/\s+/)[0]) && !found.has(email)) found.set(email, { name: m.from.replace(/<.*/, '').replace(/"/g, '').trim() || email, email }); } return [...found.values()];
}
