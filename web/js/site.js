import { BRAND, MODES } from './brand.js';
import { h } from './dom.js';
import { brainForm, World } from './world.js';
import { RULES } from './route.js';
import { BRANCHES, demo, film } from './film.js';
import { cursorSample, decode, makeNotch, pointer } from './hud.js';
import { hush, ready, say, wake } from './site-voice.js';
const $ = (s) => document.querySelector(s); const $$ = (s) => [...document.querySelectorAll(s)]; const still = matchMedia('(prefers-reduced-motion: reduce)').matches; const wide = () => innerWidth > 900;
document.title = BRAND.name; const [first, ...rest] = BRAND.name.split(' '); $$('[data-name]').forEach((e) => { if (e.closest('.mark')) e.replaceChildren(first, ' ', h('i', {}, rest.join(' '))); else e.textContent = BRAND.name; }); $('[data-version]').textContent = BRAND.version;
const notch = makeNotch(() => settle()); notch.set({ state: 'idle', text: BRAND.name }); pointer.start({ material: 'glass' });
/** A form made of dots. If this device cannot draw it, the page works without it. */
const world = (canvas, options) => { try { const w = new World(canvas, options); if (w.ok) return w; } catch (e) { console.warn(e); } canvas.hidden = true; return null; };

let shape = null;
// The hero: one centre, everything linked to it. Point to look inside; press to send it out again.
const hero = $('.hero'); const earth = world($('#world'), { frame: () => { const W = hero.clientWidth; const H = hero.clientHeight; return wide() ? { x: W * 0.4, y: H * 0.02, w: W * 0.6, h: H * 0.98 } : { x: 0, y: H * 0.06, w: W, h: H * 0.5 }; } }); earth?.burst();
hero.addEventListener('pointermove', (e) => { const r = hero.getBoundingClientRect(); earth?.aim(e.clientX - r.x, e.clientY - r.y); }); hero.addEventListener('pointerleave', () => { if (earth) earth.mouse.to = 0; }); $('#world').addEventListener('click', () => earth?.burst());
film($('.stage'), $$('.steps button'), $('#hold'), $('#hear'));

// The notch answers. Press it, pick a question, and hear the app's own voice while the dots and the light move with it.
const SAID = { hello: "Hi, I'm Kiki. I live up here. Ask me something.", what: 'I remember your world. I work on your screen while you watch. And I stop the moment you say so.', safe: 'Your brain lives in your own Google Drive. And before I send, pay or delete anything, I wait for your yes.', kind: "You're doing better than you think. And if today is heavy, we can take it one small step at a time.", where: 'Windows, Mac, Android and iPhone. Sign in once on each, and I know you everywhere.', features: "That's everything I can do. Pick one, and watch the dots change.", get: "Pick your device. I'll be right there." };
const ASKS = [['what', 'What can you do?'], ['safe', 'Is it safe?'], ['kind', 'Say something nice'], ['where', 'Where do you work?']]; const glow = $('.glow'); const chips = h('div', { class: 'n-asks' }, ASKS.map(([id, q]) => h('button', { type: 'button', onclick: () => tell(id, q) }, q))); const quietly = h('button', { type: 'button', class: 'n-quiet', onclick: () => settle() }, 'Close'); notch.more.firstChild.append(chips, quietly);
let talk = 0; function settle() { talk++; hush(); notch.level(null); glow.style.setProperty('--loud', 0); glow.classList.remove('on'); notch.pinned = false; notch.set({ state: 'idle', text: BRAND.name, note: '' }); }
async function tell(id, q) {
  const mine = ++talk; hush(); await wake().catch(() => {}); notch.pinned = true; glow.classList.add('on'); if (q) { notch.set({ state: 'listen', text: q }); notch.open(true); await new Promise((ok) => setTimeout(ok, still ? 0 : 480)); if (mine !== talk) return; }
  notch.set({ state: 'say', note: SAID[id] }); decode(notch.text, 'KIKI'); earth?.burst(); await say(id, (v) => { if (mine !== talk) return; notch.level(v); glow.style.setProperty('--loud', v.toFixed(2)); for (const w of [earth, shape]) if (w && v > 0.03) w.pulse = Math.max(w.pulse, v); }); if (mine !== talk) return; notch.level(null); glow.style.setProperty('--loud', 0);
}
notch.line.addEventListener('click', (e) => { e.stopImmediatePropagation(); if (notch.pinned) return settle(); ready(Object.keys(SAID)); const at = $$('main > section').find((s) => { const r = s.getBoundingClientRect(); return r.top < innerHeight / 2 && r.bottom > innerHeight / 2; })?.id; return tell(SAID[at] ? at : 'hello'); }, true); notch.line.setAttribute('aria-label', 'Talk to Kiki');
addEventListener('keydown', (e) => { if (e.key === 'Escape' && notch.pinned) settle(); }); document.addEventListener('pointerdown', (e) => { if (notch.pinned && !notch.el.contains(e.target)) settle(); });
// Once, a moment after the page opens, it says that it can be pressed.
setTimeout(() => { if (notch.pinned || notch.state !== 'idle') return; decode(notch.text, 'Press me'); notch.el.classList.add('hint'); setTimeout(() => { notch.el.classList.remove('hint'); if (!notch.pinned) decode(notch.text, BRAND.name); }, 3600); }, 2600);

// Every feature in one place. Choosing one rebuilds the dots into it.
const TEAMS = [['Finance', '#ff2436'], ['Creative', '#e8c47c'], ['Operations', '#cdd5df'], ['Client servicing', '#e08f5c'], ['Hiring', '#f2b8ab']].map(([name, color], id) => ({ id, name, color }));
const mats = h('div', { class: 'mats', role: 'group', 'aria-label': 'Cursor material' }); const fill = (on) => mats.replaceChildren(...Object.entries(globalThis.KikiCursor.MATERIALS).map(([k, m]) => h('button', { type: 'button', 'aria-pressed': String(k === on), title: m.about, onclick: () => { pointer.set({ material: k }); fill(k); if (!matchMedia('(pointer: fine)').matches) pointer.point(mats, { label: m.name, press: true }); } }, cursorSample(k, 3), m.name))); fill('glass');
const FEATURES = [
  ['A brain you own', 'What it learns about you is a plain note in a folder in your own Google Drive. Notes link to each other, so asking about a project brings back its people. Read them, change them, delete them. Passwords and card numbers are refused.', { brain: [BRANCHES, 14] }],
  ['Learns from every mistake', 'Say "No, I meant the other one" and it keeps the lesson for next time. Once a week it can test a better version of its own instructions on your past jobs. You see the scores and decide.', { form: 'veronica' }],
  ['Comes when called', 'Say its name, or press a key you choose, from any app. It answers from a slim notch at the top and leaves your work where it is.', { form: 'jarvis' }],
  ['Reads what you are looking at', 'Open an email, call Kiki and say "summarise this mail". It reads the words in that window as you speak. It skips password managers and the banking windows it recognises.', { form: 'edith' }],
  ['Works on your screen', 'It clicks, types and fills in while you watch. The window folds into the notch so nothing is in the way.', { form: 'friday' }],
  ['Learns a job by watching', 'On Windows, do a job once while Kiki watches. It writes the steps, you check them, and next time you ask for the same job with a new name or amount.', { form: 'brain' }],
  ['Someone to talk to', 'Chat about your day or a decision you are stuck on. Its voice turns brighter or softer with your mood. It is an AI, not a therapist, and it says so.', { form: 'karen' }],
  ['Asks before it matters', 'Sending, paying, deleting and posting always wait for your yes. You can change an email before it goes. Press Stop, press Escape twice or move your mouse, and it stops.', { form: 'seed', accent: '#ff2436' }],
  ['Nine minds, one memory', 'One gives blunt advice and works behind glass, so it can think but never touch your device. One explains things simply. One gets things done. Kiki picks the right one for each request, and each has its own form and its own free voice, or its own machine sounds.', { form: 'ultron' }],
  ['Splits big jobs up', 'One mind hands parts of a job to several helpers at once, each heard in its own voice, then puts the results together. You can stop any one of them.', { form: 'vision' }],
  ['Has things ready', 'Pick a time and a job, such as a morning briefing. The answer waits in your chat, as long as the app is running.', { form: 'jarvis' }],
  ['Skills you teach it', 'Write down how you like something done, such as client updates. Kiki follows it whenever a request fits, and it can never skip your yes.', { form: 'seed' }],
  ['Knows today', 'Weather, exchange rates, meanings, holidays, books, research papers and coin prices come from free public sources, with the source named. These work before you add any AI key.', { form: 'world' }],
  ['A cursor you can see', 'Its cursor shows what it is touching. Yours can match it. Pick a material and move your pointer.', { form: 'edith' }, mats],
  ['One brain for a company', 'A personal Gmail is all you need for yourself. With a work address, management sets up departments and people. Each department keeps its own part. Need something from another one? Ask, and its head says yes or no.', { brain: [TEAMS, 14] }],
  ['Tools you make yourself', 'Describe what you need and it builds it, or bring a page you made in your own Claude. Team chat and a task board are ready to add.', { form: 'dummy' }],
];
const box = $('#features'); const list = $('.list'); let chosen = -1;
const items = FEATURES.map(([name, text, , extra], i) => { const id = `f${i}`; const b = h('button', { type: 'button', 'aria-expanded': 'false', 'aria-controls': id, onclick: () => choose(i) }, name); const panel = h('div', { id, hidden: true }, h('p', {}, text), extra); list.append(h('h3', {}, b), panel); return { b, panel }; });
function look(i) { if (!shape) return; const v = FEATURES[i][2]; if (v.brain) shape.morph(`brain${i}`, { custom: brainForm(demo(...v.brain)) }); else shape.morph(v.form, { accent: v.accent || MODES[v.form]?.accent }); shape.look(v.form === 'world' ? -1.35 : -0.4, 0.22); }
function choose(i) { if (i === chosen) return; chosen = i; items.forEach((x, k) => { x.b.setAttribute('aria-expanded', String(k === i)); x.panel.hidden = k !== i; }); look(i); }
choose(0); new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); shape = world(box.querySelector('canvas'), { shape: 'seed', yaw: -0.4, pitch: 0.22, frame: () => { const c = box.querySelector('canvas'); return wide() ? { x: c.clientWidth * 0.44, y: 0, w: c.clientWidth * 0.56, h: c.clientHeight } : { x: 0, y: 0, w: c.clientWidth, h: c.clientHeight }; } }); look(chosen); }, { rootMargin: '0px 0px -30% 0px' }).observe(box);

// How it works: these rows are the app's own rules, so what you read is what happens.
const cell = (role, cls, ...kids) => h('div', { role, class: cls }, ...kids);
const PEOPLE = {
  kiki: ['Friend', 'Chats, listens and gives an honest view. Its voice changes with your mood, and it passes real work to the others.', 'Small talk, big choices, hard days'],
  ultron: ['Straight talker', 'Finds the weak points, says what nobody wants to hear, then gives you a plan. It only thinks and writes.', 'Business plans, big choices, strategy'],
  vision: ['Organiser', 'Splits a big job into parts, gives each to a helper, checks the work and joins it into one answer.', 'Research, comparisons, launches'],
  jarvis: ['Exact one', 'Works point by point and checks itself before it says it is done.', 'Contracts, budgets, reports, code'],
  friday: ['Doer', 'Writes, replies, books and fills things in, and tells you what comes next.', 'Mail, messages, meetings, tasks'],
  veronica: ['Memory keeper', 'Finds, links and corrects what you asked it to remember.', 'People, projects, promises'],
  karen: ['Coach', 'Patient and warm, with one small step at a time.', 'Nerves, practice, confidence'],
  edith: ['Teacher', 'Explains one idea at a time, with no jargon.', 'New topics, how things work'],
  dummy: ['Quick one', 'Short answers in as few words as possible.', 'Names, one-liners, quick lists'],
};
$('.table').append(cell('row', 'line top', ...['Who', 'What it does', 'Good for', 'Try saying'].map((t) => cell('columnheader', '', t))), ...RULES.map((r, i) => { const [name, does, good] = PEOPLE[r.mode]; return cell('row', `line ${i ? '' : 'lead'}`, cell('cell', 'name', name), cell('cell', '', does), cell('cell', '', h('small', { class: 'only' }, 'Good for: '), good), cell('cell', '', h('small', { class: 'only' }, 'Try: '), `\u201c${r.like}\u201d`)); }));

// The page takes the colour of the part you are looking at, and long lines slide as you move.
const see = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) document.body.dataset.ground = e.target.dataset.ground; }, { rootMargin: '-50% 0px -49% 0px' }); $$('main > section').forEach((s) => see.observe(s));
// The film has its own notch, so the page's one steps aside while the film is on screen.
new IntersectionObserver(([e]) => { notch.el.style.visibility = e.isIntersecting ? 'hidden' : ''; if (e.isIntersecting && notch.pinned) settle(); }, { rootMargin: '-8px 0px -70% 0px' }).observe($('.stage'));
const slide = () => { for (const p of $$('[data-slide]')) { const r = p.parentElement.getBoundingClientRect(); const k = (innerHeight / 2 - (r.y + r.height / 2)) / innerHeight; p.style.setProperty('--x', (Math.max(-1, Math.min(1, k)) * 34 * p.dataset.slide - (p.dataset.slide < 0 ? 0 : 6)).toFixed(2)); } }; let due = false; if (!still) { addEventListener('scroll', () => { if (!due) { due = true; requestAnimationFrame(() => { due = false; slide(); }); } }, { passive: true }); slide(); }
new IntersectionObserver(([e]) => document.body.classList.toggle('past', !e.isIntersecting), { rootMargin: '-80px 0px 0px' }).observe(hero);
const menu = $('#menu'); let night = null; $('#menukey').addEventListener('click', () => { menu.showModal(); if (wide()) { night ||= world($('#menu canvas'), { shape: 'ultron', accent: MODES.ultron.accent, yaw: 0.4 }); night?.burst(); } }); $('#menuclose').addEventListener('click', () => menu.close()); $$('#menu a').forEach((a) => a.addEventListener('click', () => menu.close()));

const ua = navigator.userAgent; const ios = /iPhone|iPad/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1); const mine = ios ? 'ios' : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : /Mac/.test(ua) ? 'mac' : '';
const file = (f) => (BRAND.repo ? `https://github.com/${BRAND.repo}/releases/latest/download/${f}` : null);
const apps = [['windows', 'Windows', 'About half a megabyte. Windows 10 and 11', file('KIKI-OS.exe'), 'Download for Windows'], ['mac', 'Mac', 'Disk image for Apple and Intel Macs', file('KIKI-OS.dmg'), 'Download for Mac'], ['android', 'Android', 'App file for Android 8 and later', file('KIKI-OS.apk'), 'Download for Android'], ['ios', 'iPhone', 'Also iPad. Added to your Home Screen from Safari', '#iphone', 'See the steps']]; apps.sort((a, b) => (b[0] === mine) - (a[0] === mine));
$('#downloads').append(...apps.map(([id, name, about, href, label]) => { const inner = [h('span', { class: 'get-name' }, name), h('span', {}, id === mine ? `This device. ${about}` : about), h('span', { class: 'do' }, !href ? 'Not ready yet' : label.startsWith('Download') ? 'Download' : label)]; return href ? h('a', { class: id === mine ? 'mine' : '', href }, inner) : h('div', { class: id === mine ? 'mine' : '' }, inner); }));
const own = apps.find((a) => a[0] === mine); if (own?.[3]) { $('#primary').href = own[3]; $('#primary').textContent = own[4].replace('See the steps', 'Add to your iPhone'); }
if (!BRAND.repo) $('#getnote').textContent = 'The app files appear here as soon as the first build is published.';
$('#share').addEventListener('click', async (e) => { const url = location.origin; if (navigator.share) await navigator.share({ title: BRAND.name, url }).catch(() => {}); else { await navigator.clipboard.writeText(url); e.target.textContent = 'Link copied'; } });

// Reading down, the buttons step aside. Any move up brings them back.
let lastY = scrollY; addEventListener('scroll', () => { const y = scrollY; if (Math.abs(y - lastY) < 8) return; $('.bar').classList.toggle('off', y > lastY && y > innerHeight); lastY = y; }, { passive: true });
