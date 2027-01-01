// Three short scenes of the product at work, played with its real notch, cursor and brain. Every name in them is made up.
import { h } from './dom.js';
import { brainForm, World } from './world.js';
import { cursorSample } from './hud.js';
import { hush, ready, say as sayClip, wake } from './site-voice.js';
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const BRANCHES = [{ id: 'person', name: 'People', color: '#f2b8ab' }, { id: 'preference', name: 'Preferences', color: '#e8c47c' }, { id: 'project', name: 'Projects', color: '#ff2436' }, { id: 'routine', name: 'Routines', color: '#e08f5c' }, { id: 'fact', name: 'Facts', color: '#cdd5df' }];
/** Made-up notes, spread over the given branches. */
export const demo = (groups, each) => { const notes = []; for (let k = 0; k < each; k++) for (const g of groups) notes.push({ group: g.id }); const n = notes.length; return { notes, groups, links: Array.from({ length: Math.round(n * 0.5) }, (_, i) => [(i * 7) % n, (i * 11 + 4) % n]).filter(([a, b]) => a !== b) }; };

export function film(box, steps, pause, hear) {
  let aloud = false; const clip = async (id, least) => { const rest = wait(least); if (aloud && shown) await sayClip(id, (v) => { notch.level(v); box.style.setProperty('--loud', v.toFixed(2)); }); notch.level(null); await rest; };
  let run = 0; let now = -1; let shown = false; let held = still; const wait = (ms) => new Promise((ok) => setTimeout(ok, still ? 0 : ms));
  const notch = new globalThis.KikiNotch({ parent: box, hover: false }); notch.set({ state: 'idle', text: 'KIKI' });
  const hand = h('div', { class: 'f-hand' }, cursorSample('glass', 2)); const said = h('p', { class: 'f-said' }); const set = h('div', { class: 'f-set' }); box.append(set, said, hand); let globe = null;
  const win = (name, title, ...kids) => h('div', { class: `f-win ${name}` }, h('header', {}, h('i'), h('i'), h('i'), h('span', {}, title)), h('div', { class: 'f-in' }, kids));
  const to = async (el, ms = 700) => { const b = box.getBoundingClientRect(); const r = el.getBoundingClientRect(); hand.style.opacity = 1; hand.style.transform = `translate(${r.x - b.x + Math.min(r.width * 0.5, 120)}px, ${r.y - b.y + r.height * 0.5}px)`; await wait(ms); }; const press = async () => { hand.classList.add('press'); await wait(180); hand.classList.remove('press'); };
  const type = async (el, text, live, gap = 34) => { if (still) { el.textContent = text; return; } for (let i = 1; i <= text.length && live(); i++) { el.textContent = text.slice(0, i); await wait(gap); } }; const speak = async (text, live) => { said.className = 'f-said on'; said.textContent = ''; for (const w of text.split(' ')) { if (!live()) return; said.append(h('span', {}, `${w} `)); await wait(170); } };
  const doc = () => win('f-doc', 'Launch plan', h('h4', {}, 'Launch plan'), ...[92, 84, 96, 61].map((w) => h('u', { style: `width:${w}%` })), h('h4', {}, 'What is left'), ...[70, 88, 54].map((w) => h('u', { style: `width:${w}%` })));

  const scenes = [
    async (live) => { // Say its name: nothing you were doing moves.
      set.replaceChildren(doc()); await wait(900); if (!live()) return; notch.set({ state: 'listen', text: 'Listening', agents: [] }); await Promise.all([speak('“Hey Kiki, what did I promise Aarav?”', live), clip('person', 0)]); await wait(700); if (!live()) return;
      notch.set({ state: 'work', text: 'Looking in your brain', agents: [{ name: 'Memory keeper', text: 'Three notes about Aarav' }] }); if (!still) notch.open(true); await wait(1700); if (!live()) return; said.className = 'f-said'; notch.set({ state: 'say', text: 'KIKI', agents: [], note: 'The new launch date, by Friday. You also said you would send him the budget sheet.' }); await clip('promise', 4200); await wait(600);
    },
    async (live) => { // Let it work: the window folds into the notch, the cursor does the job, and the last step waits for you.
      const ask = h('p', { class: 'f-ask' }); const app = win('f-app', '', h('div', { class: 'f-core' }), ask); const cells = [['Venue booked', '4 March'], ['Creators briefed', '11 March'], ['Launch day', '20 March']]; const dates = cells.map(() => h('span', { class: 'cell' })); const share = h('b', { class: 'f-key' }, 'Share'); const sheet = win('f-sheet', 'Launch dates', share, h('div', { class: 'f-grid' }, h('strong', {}, 'Step'), h('strong', {}, 'Date'), ...cells.flatMap(([a], i) => [h('span', {}, a), dates[i]])));
      set.replaceChildren(sheet, app); await wait(600); await type(ask, 'Put the new dates in the launch sheet and share it with Aarav', live, 26); await wait(500); if (!live()) return; app.classList.add('away'); notch.set({ state: 'work', text: 'Filling in the dates', agents: [{ name: 'Doer', text: 'Launch dates' }] }); await clip('onit', 700);
      for (let i = 0; i < 3 && live(); i++) { await to(dates[i], 520); await press(); dates[i].classList.add('on'); await type(dates[i], cells[i][1], live, 40); await wait(120); } if (!live()) return; await to(share, 620);
      notch.set({ state: 'ask', text: 'Waiting for your yes' }); const yes = h('b', { class: 'f-yes' }, 'Share it'); const card = h('div', { class: 'f-card' }, h('h4', {}, 'Share this sheet?'), h('p', {}, 'Launch dates, with Aarav, who can read it but not change it.'), h('div', {}, h('b', {}, 'Cancel'), yes)); set.append(card); hand.style.opacity = still ? 0 : 0.35; await clip('share', still ? 0 : 2100); if (!live() || still) return;
      yes.classList.add('on'); await wait(320); card.remove(); await press(); notch.set({ state: 'say', text: 'KIKI', agents: [], note: 'Done. The dates are in, and Aarav can read the sheet.' }); await clip('done', 3000); await wait(600);
    },
    async (live) => { // Ask your brain: one part lights up, and the answer says where it came from.
      const c = h('canvas'); const q = h('p', { class: 'f-ask' }); const names = h('div', { class: 'f-names' }); set.replaceChildren(c, names, h('div', { class: 'f-pill' }, q)); const data = demo(BRANCHES, 5); const slim = box.clientWidth < 640; const draw = (only) => brainForm({ ...data, only, tall: slim });
      try { globe = new World(c, { shape: 'seed', spin: 0, yaw: -0.16, pitch: 0.12, frame: () => ({ x: 0, y: 24, w: c.clientWidth, h: c.clientHeight - 88 }) }); globe.sway = 0.16; globe.morph('web', { custom: draw(null), speed: 0.7 }); if (slim) globe.scaleTo = globe.scale = 1.5; if (still) globe.draw(0); const tips = BRANCHES.map((b, i) => { const el = h('span', { style: `--c:${b.color}` }, b.name); names.append(el); return () => { const p = globe.project(data.notes.length + i); el.style.transform = `translate(${Math.min(c.clientWidth - el.offsetWidth - 8, p.x + 12)}px, ${p.y - 12}px)`; }; }); globe.onframe = () => tips.forEach((f) => f()); if (still) globe.draw(0); } catch (e) { console.warn(e); }
      await wait(1500); await type(q, 'Who signs off the launch budget?', live); await wait(300); if (!live()) return; notch.set({ state: 'work', text: 'Following the links to People', agents: [] }); names.children[0].classList.add('on'); globe?.ok && globe.morph('web', { custom: draw('person'), speed: 1.4, calm: true }); await wait(1900); if (!live()) return;
      notch.set({ state: 'say', text: 'KIKI', note: 'Meera does. The figure was agreed on Monday.', agents: [{ name: 'From', text: 'Meera, Launch' }] }); await clip('budget', 4600);
    },
  ];
  async function play(i) {
    const mine = ++run; hush(); notch.level(null); const live = () => run === mine; now = i; steps.forEach((s, k) => s.setAttribute('aria-pressed', String(k === i))); globe = null; hand.style.opacity = 0; said.className = 'f-said'; notch.set({ state: 'idle', text: 'KIKI', agents: [], note: '' }); await scenes[i](live); if (live() && !held && shown) play((i + 1) % scenes.length); else if (live()) now = held ? now : -1;
  }
  steps.forEach((s, i) => s.addEventListener('click', () => play(i))); const label = () => { pause.textContent = held ? 'Play all' : 'Pause'; }; label(); pause.hidden = still; pause.addEventListener('click', () => { held = !held; label(); if (!held) play(Math.max(0, now)); });
  const sound = async (on) => { aloud = on; hear.textContent = on ? 'Sound off' : 'Hear Kiki'; hear.setAttribute('aria-pressed', String(on)); box.classList.toggle('aloud', on); if (!on) { hush(); return; } await wake().catch(() => {}); ready(['person', 'promise', 'onit', 'share', 'done', 'budget']); play(Math.max(0, now)); };
  hear.addEventListener('click', () => sound(!aloud)); notch.el.addEventListener('click', () => { if (aloud) play(Math.max(0, now)); else sound(true); });
  new IntersectionObserver(([e]) => { shown = e.isIntersecting; if (!shown && aloud) hush(); if (shown && now < 0) play(0); }, { threshold: 0.35 }).observe(box);
}
