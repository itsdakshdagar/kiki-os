// Work mode: one job, one conversation. When a new chat is really about something you already have a chat for, that chat is opened instead.
const COMMON = new Set('a an the and or but if then than so to of in on at by for from with without about into over after before again still just also now today tomorrow yesterday this that these those it its is are was were be been being am do does did done doing have has had i me my mine we us our you your he she they them their his her who what when where why how which can could will would should shall may might must please need want like make made get got give go going let lets help tell show find send write read open check see look new one two some any all more most other same last next first time day week month thing things work working task project chat add change update edit fix shorten improve please kiki hey hi hello ok okay yes no not dont what\'s i\'m it\'s'.split(' '));
/** Words that point back at something already begun. */
const BACK = /\b(continue|carry on|pick up|resume|where (?:we|i) (?:left|stopped)|as before|like before|earlier|last time|previous(?:ly)?|yesterday|we (?:were|did|made|had|wrote|talked|discussed|started)|you (?:made|wrote|did|gave|sent|drafted)|update on|follow[- ]?up|the same)\b/i;
const stem = (w) => (w.length > 4 ? w.replace(/(?:ing|ies|ed|es|s)$/, '') : w);
export const terms = (t) => [...new Set((String(t).toLowerCase().match(/[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}']*/gu) || []).filter((w) => w.length > 2 && !COMMON.has(w)).map(stem))];
export const isPlay = (id) => /^play-/.test(id);

/** Ranks earlier chats against a new request. Rare words count for more, and words in the title or said by the person count for more. */
export function rank(text, chats, now = Date.now()) {
  const q = terms(text); const list = chats.filter((c) => !isPlay(c.id) && c.messages.some((m) => m.role === 'user')); if (!q.length || !list.length) return [];
  const docs = list.map((c) => ({ c, title: new Set(terms(c.title)), mine: new Set(terms(c.messages.filter((m) => m.role === 'user').map((m) => m.text).join(' '))), all: new Set(terms(c.messages.map((m) => m.text.slice(0, 4000)).join(' '))) }));
  const weight = new Map(q.map((w) => { const n = docs.filter((d) => d.all.has(w)).length; return [w, Math.log(1 + (docs.length + 1) / (n + 0.5)) * (n ? 1 : 0.4)]; })); /* a new word says little about which chat it is */ const whole = [...weight.values()].reduce((a, b) => a + b, 0);
  return docs.map(({ c, title, mine, all }) => { const hits = q.filter((w) => all.has(w)); const got = hits.reduce((s, w) => s + weight.get(w) * (title.has(w) ? 1 : mine.has(w) ? 0.95 : 0.6), 0); const days = Math.max(0, (now - Date.parse(c.updated || 0)) / 864e5) || 0; return { chat: c, hits: hits.length, mine: hits.filter((w) => mine.has(w) || title.has(w)).length, score: (got / whole) * (1 - Math.min(0.2, days / 300)) }; }).filter((r) => r.hits).sort((a, b) => b.score - a.score || b.chat.updated.localeCompare(a.chat.updated));
}
/** Answers { chat } when it is clearly the same job, { maybe } when only a closer look can tell, or null for something new. */
export function follow(text, chats, now) {
  const r = rank(text, chats, now); if (!r.length) return null; const [a, b] = r; const back = BACK.test(text); const clear = !b || a.score > b.score * 1.25;
  if (clear && ((a.mine >= 2 && a.score >= 0.45) || (back && a.mine >= 1 && a.score >= 0.3))) return { chat: a.chat };
  const near = r.filter((x) => x.mine >= 1 && x.score >= (back ? 0.15 : 0.25)).slice(0, 4).map((x) => x.chat); return near.length ? { maybe: near } : null;
}
/** What the AI is asked when the words alone do not settle it. Only titles and first lines are shown to it. */
export const whichChat = (text, chats) => ({ question: `A person starts a new conversation with this message. Does it continue the same piece of work as one of the earlier conversations? The same client or topic alone is not enough if the work is different.\n\nMessage: ${text.slice(0, 600)}`, options: chats.map((c) => `${c.title} / latest: ${([...c.messages].reverse().find((m) => m.role === 'user')?.text || '').replace(/\s+/g, ' ').slice(0, 160)}`) });
