// The notch, both cursors, and text that settles into place.
import { h } from './dom.js';
import './notch.js'; import './cursor.js';

/** Text that settles out of noise. The real words are always there for screen readers. */
export function decode(el, text) {
  el.setAttribute('aria-label', text); if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = text; return el; } const pool = 'ABCDEFGHKLMNPRSTUVXYZ0123456789/+='; const began = performance.now(); const token = (el.token = {});
  const tick = (now) => { if (el.token !== token) return; const done = Math.floor(((now - began) / 320) * text.length); el.textContent = done >= text.length ? text : text.slice(0, done) + [...text.slice(done)].map((c) => (c === ' ' ? ' ' : pool[Math.floor(Math.random() * pool.length)])).join(''); if (done < text.length) requestAnimationFrame(tick); }; el.textContent = text; requestAnimationFrame(tick); return el;
}

/* Two cursors: the assistant's, which shows what it is touching, and your own pointer inside this app. */
const layer = () => { const c = h('canvas', { class: 'pointer', 'aria-hidden': 'true' }); c.popover = 'manual'; document.body.append(c); return c; }; const lift = (c) => { try { if (c.matches(':popover-open')) c.hidePopover(); c.showPopover(); } catch { /* older browser: still drawn, only not above dialogs */ } };
const center = (el) => { const r = el.getBoundingClientRect(); return r.width ? [Math.min(innerWidth - 40, r.x + Math.min(r.width * 0.5, 120)), Math.max(8, Math.min(innerHeight - 40, r.y + r.height / 2))] : null; };
export const pointer = {
  start(options) { if (this.ai) return this.set(options); this.aiLayer = layer(); this.ai = new globalThis.KikiCursor(this.aiLayer, options); this.mineLayer = layer(); this.mine = new globalThis.KikiCursor(this.mineLayer, { ...options, own: true, labels: false }); if (matchMedia('(hover: hover) and (pointer: fine)').matches) this.follow(); this.set(options); return undefined; },
  set(o = {}) { this.o = { ...this.o, ...o }; this.ai?.set(this.o); this.mine?.set({ ...this.o, labels: false }); const own = this.following && this.o.mine !== false; document.documentElement.classList.toggle('own-cursor', Boolean(own)); if (!own) this.mine?.hide(); },
  /** Dialogs open above everything, so the cursors are lifted above them again. */
  lift() { if (this.aiLayer) { lift(this.aiLayer); if (this.following) lift(this.mineLayer); } },
  follow() {
    this.following = true; const kind = (t) => { if (!t?.closest) return 'arrow'; if (t.closest(':disabled,[aria-disabled=true]')) return 'no'; if (t.closest('textarea,input:not([type=checkbox],[type=range],[type=submit],[type=file])')) return 'text'; if (t.closest('a,button,select,label,summary,[role=button],input')) return 'hand'; if (t.closest('#app > canvas')) return this.held ? 'grab' : 'open'; return 'arrow'; };
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || this.o.mine === false) return; const m = this.mine; if (!m.on) { m.show(e.clientX, e.clientY); lift(this.mineLayer); } m.move(e.clientX, e.clientY); m.shape(kind(e.target)); }, { passive: true });
    addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || this.o.mine === false) return; this.held = true; this.mine.press(); this.mine.hold(true); this.mine.shape(kind(e.target)); }); addEventListener('pointerup', () => { this.held = false; this.mine.hold(false); }); document.documentElement.addEventListener('pointerleave', () => this.mine.hide()); addEventListener('blur', () => this.mine.hide()); document.addEventListener('pointerover', (e) => { if (e.target.tagName === 'IFRAME') this.mine.hide(); });
    addEventListener('wheel', (e) => { if (this.o.mine !== false && Math.abs(e.deltaY) > 2) this.mine.scroll(e.deltaY < 0 ? 'up' : 'down'); }, { passive: true });
  },
  /** Glide the assistant's cursor to part of the page and say what it is doing there. */
  async point(el, { label, press = false, kind = 'arrow' } = {}) { if (!this.ai || this.o.show === false) return; const to = el && center(el); if (!to) { this.ai.say(label); return; } if (!this.ai.on) { this.ai.show(innerWidth * 0.32, innerHeight * 0.48); lift(this.aiLayer); } this.ai.shape(kind); this.ai.say(label); await this.ai.move(...to); if (press) this.ai.press(); },
  done() { if (!this.ai?.on) return; this.ai.say(null); this.ai.shape('done'); clearTimeout(this.off); this.off = setTimeout(() => this.ai.hide(), 700); }, stop() { this.ai?.hide(); },
};
/** Pictures of each cursor for the settings page. */
export const cursorSample = (material, k = 1) => { const c = h('canvas', { width: 80 * k, height: 80 * k }); requestAnimationFrame(() => { const K = globalThis.KikiCursor; const one = Object.create(K.prototype); Object.assign(one, { g: c.getContext('2d'), o: { ...K.DEFAULTS, material }, kind: 'arrow', p: [0, 0], t: 0 }); one.g.setTransform(2.4 * k, 0, 0, 2.4 * k, 14 * k, 10 * k); one.g.lineJoin = 'round'; one.kind = 'arrow'; one.morph = 1; one.body(one.points(), K.MATERIALS[material]); }); return c; };
export const makeNotch = (onstop) => new globalThis.KikiNotch({ onstop });
