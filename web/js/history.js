// Past conversations, and the head start for the brain. Both are small sheets over whatever is on screen.
import { h } from './dom.js';
import { looksSecret } from './brain.js';
import { PROMPT, readAnswer, WHO } from './starter.js';
import { isPlay } from './work.js';

const LEFT = 'This message looked like a password or card number, so it was not saved.';
/** What is kept of a conversation. Anything that looks secret is left out of the file. */
export const chatRecord = (id, messages) => ({ id, title: (messages.find((m) => m.role === 'user' && !looksSecret(m.text))?.text || messages.find((m) => m.by)?.by || 'Conversation').replace(/\s+/g, ' ').slice(0, 72), updated: new Date().toISOString(), messages: messages.map((m) => (looksSecret(m.text) ? { ...m, text: LEFT, asked: undefined } : m.asked && looksSecret(m.asked) ? { ...m, asked: undefined } : m)) });
const day = (at, now = new Date()) => { const d = new Date(at); const n = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n < 7 ? 'This week' : d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); };

/** Lists every conversation, newest first. Answers the id of the one that was picked. */
export const pickChat = ({ brain, dialog, approve, current, dropped, play }) => dialog((close) => {
  const list = h('div', { class: 'cmds past' }); let q = '';
  const remove = async (ids, title, yes) => { if (!await approve({ title, rows: [['Conversations', String(ids.length)]], note: 'They move to your Drive bin and disappear from all your devices.', yes, danger: true })) return; await brain.dropChats(ids); if (ids.includes(current)) dropped(); fill(); };
  const fill = () => {
    const all = [...brain.chats.values()].filter((c) => c.messages.length && (!isPlay(c.id) || c.id === play)) /* each kind of device shows only its own Play chat */.sort((a, b) => b.updated.localeCompare(a.updated)); const found = q ? all.filter((c) => `${c.title} ${c.messages.map((m) => m.text).join(' ')}`.toLowerCase().includes(q)) : all; let group = '';
    list.replaceChildren(...found.slice(0, 200).flatMap((c) => { const g = day(c.updated); const top = g === group ? [] : [h('h3', {}, group = g)]; return [...top, h('div', { class: 'old' }, h('button', { type: 'button', 'aria-current': c.id === current ? 'true' : undefined, onclick: () => close(c.id) }, h('b', {}, c.title), h('span', {}, new Date(c.updated).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))), h('button', { class: 'btn low', type: 'button', 'aria-label': `Delete ${c.title}`, onclick: () => remove([c.id], 'Delete this conversation?', 'Delete conversation') }, 'Delete'))]; }));
    if (!found.length) list.append(h('p', { class: 'soft' }, q ? 'Nothing matches that search.' : 'Your conversations appear here, on every device where you use the same Google account.')); clear.hidden = !all.length; clear.onclick = () => remove(all.map((c) => c.id), 'Delete every conversation?', 'Delete all');
  };
  const clear = h('button', { class: 'btn low bad', type: 'button' }, 'Delete all'); const search = h('input', { type: 'search', class: 'field', placeholder: 'Search your conversations', 'aria-label': 'Search your conversations', oninput: (e) => { q = e.target.value.trim().toLowerCase(); fill(); } }); fill();
  return [search, list, h('div', { class: 'acts' }, clear, h('button', { class: 'btn low push', type: 'button', onclick: () => close(null) }, 'Close'))];
}, 'palette');

/** Three steps: copy the prompt, give it to the AI you already use, paste the answer. You see everything before it is saved. */
export function starter({ brain, KIND, done, later }) {
  const root = h('div', { class: 'starter' });
  const ask = (text = '') => {
    const box = h('textarea', { class: 'field', rows: 5, required: true, maxlength: 80000, placeholder: 'Paste the whole answer here', 'aria-label': 'The answer from your AI' }); box.value = text; const msg = h('div'); const full = h('div', { class: 'quote', hidden: true }, PROMPT);
    const copy = h('button', { class: 'btn main low', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(PROMPT); copy.textContent = 'Copied'; } catch { full.hidden = false; see.textContent = 'Hide it'; const r = document.createRange(); r.selectNodeContents(full); getSelection().removeAllRanges(); getSelection().addRange(r); } } }, 'Copy the prompt'); const see = h('button', { class: 'btn low', type: 'button', onclick: () => { full.hidden = !full.hidden; see.textContent = full.hidden ? 'Read it first' : 'Hide it'; } }, 'Read it first');
    root.replaceChildren(h('div', {}, h('h1', {}, 'Bring what your AI already knows'), h('p', { class: 'soft' }, 'The AI you use every day can write down what it knows about you. Kiki reads it once and starts out knowing you.')),
      h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); const r = readAnswer(box.value); if (r.items.length || r.who) review(r, box.value); else msg.replaceChildren(h('p', { class: 'note bad', role: 'alert' }, 'I could not find the headings in that. Copy the whole answer, from "Who I am" to the end, and paste it again.')); } },
        h('ol', { class: 'three' }, h('li', {}, h('p', {}, 'Copy this prompt.'), h('div', { class: 'acts' }, copy, see), full), h('li', {}, h('p', {}, 'Paste it into ChatGPT, Gemini, Claude or whichever AI knows you best, and send it.')), h('li', {}, h('p', {}, 'Paste its answer here.'), box)), msg, h('div', { class: 'acts' }, h('button', { class: 'btn main' }, 'Read the answer'), h('button', { class: 'btn', type: 'button', onclick: later }, 'Do this later'))));
  };
  const review = (r, text) => {
    const all = [...(r.who ? [{ id: WHO, kind: 'fact', title: 'Who I am', body: r.who, top: true }] : []), ...r.items]; const on = new Set(all); const save = h('button', { class: 'btn main', type: 'button' }); const msg = h('div'); const label = () => { save.textContent = `Save ${on.size} ${on.size === 1 ? 'note' : 'notes'}`; save.disabled = !on.size; }; label(); const groups = Object.entries(KIND).map(([k, [name]]) => [name, all.filter((n) => n.kind === k && !n.top)]).filter(([, l]) => l.length); const line = (n) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { if (e.target.checked) on.add(n); else on.delete(n); label(); } }), h('span', {}, h('b', {}, n.title), h('small', {}, n.body.replace(/\[\[|\]\]/g, ''))));
    save.onclick = async () => { save.disabled = true; try { const got = await brain.saveAll([...on].map(({ id, kind, title, body }) => ({ id, kind, title, body }))); done(got); } catch (e) { msg.replaceChildren(h('p', { class: 'note bad', role: 'alert' }, e.message)); save.disabled = false; } };
    root.replaceChildren(h('div', {}, h('h1', {}, 'Is this you?'), h('p', { class: 'soft' }, 'An AI can get things wrong, so untick what is not true. You can change any of it later.')), h('div', { class: 'found' }, all[0]?.top && line(all[0]), groups.flatMap(([name, l]) => [h('h3', {}, `${name}, ${l.length}`), ...l.map(line)])), msg, h('div', { class: 'acts' }, save, h('button', { class: 'btn', type: 'button', onclick: () => ask(text) }, 'Back'))); root.scrollIntoView({ block: 'start' });
  };
  ask(); return root;
}
