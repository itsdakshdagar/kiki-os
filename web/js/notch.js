// The notch: a slim black tab joined to the top edge. One file for the website, the computer app and the Android app.
(() => {
  const CSS = `
.notch{--n-accent:#cdd5df;position:fixed;z-index:20;top:0;left:50%;transform:translateX(-50%);width:max-content;max-width:min(520px,calc(100vw - 32px));font:500 14px/16px Bahnschrift,'Kiki Text',sans-serif;color:#f2f3f5;filter:drop-shadow(0 8px 16px rgba(0,0,0,.4));cursor:default;user-select:none;-webkit-user-select:none}
.notch[data-state=off]{transform:translate(-50%,-110%)}.notch{transition:transform .36s cubic-bezier(.2,.9,.25,1)}
.notch::before,.notch::after{content:'';position:absolute;top:0;width:10px;height:10px;background:radial-gradient(circle at 0 100%,transparent 9.5px,#000 10px)}.notch::before{right:100%}.notch::after{left:100%;transform:scaleX(-1)}
.notch-in{display:grid;grid-template-rows:auto 0fr;background:linear-gradient(var(--n-accent),var(--n-accent)) 50% 100%/40px 2px no-repeat #000;border-radius:0 0 18px 18px;overflow:hidden;padding-top:var(--n-top,env(safe-area-inset-top));transition:grid-template-rows .32s cubic-bezier(.2,.9,.25,1),width .32s cubic-bezier(.2,.9,.25,1)}
.notch.open .notch-in{grid-template-rows:auto 1fr}
.notch-line{display:flex;align-items:center;gap:10px;height:30px;padding:0 14px;border:0;background:none;color:inherit;font:inherit;width:100%;text-align:left;cursor:inherit}
.notch-wave{display:flex;align-items:center;gap:2px;height:14px;flex:none}.notch-wave i{width:2px;height:14px;border-radius:1px;background:var(--n-accent);transform:scaleY(.16);transform-origin:center;transition:transform .2s}
.notch[data-state=work] .notch-wave i{animation:n-w 1s ease-in-out infinite}.notch[data-state=listen] .notch-wave i{animation:n-w .5s ease-in-out infinite}.notch-wave i:nth-child(2){animation-delay:-.62s!important}.notch-wave i:nth-child(3){animation-delay:-.27s!important}.notch-wave i:nth-child(4){animation-delay:-.81s!important}@keyframes n-w{0%,100%{transform:scaleY(.2)}50%{transform:scaleY(1)}}
.notch[data-state=ask],.notch[data-state=teach]{--n-accent:#ff3346}.notch[data-state=ask] .notch-wave i{transform:scaleY(.7)}
.notch[data-loud] .notch-wave i{animation:none!important;transition:transform .06s linear}.notch-text{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.notch-count{color:var(--n-accent);font-variant-numeric:tabular-nums}
.notch-more{min-height:0;overflow:hidden}.notch-body{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:2px 14px 14px;width:0;min-width:100%}.notch.open .notch-body{min-width:min(264px,calc(100vw - 32px));box-sizing:border-box}.notch-body p{margin:0;min-width:0;display:flex;gap:8px;white-space:nowrap;color:rgba(238,235,228,.74)}.notch-body p b{color:#f2f3f5;font-weight:600}.notch-body p span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.notch-body .notch-note{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:6;overflow:hidden;white-space:pre-line;line-height:20px;color:#f2f3f5}.notch-body .notch-note[hidden]{display:none}.notch-keys{display:flex;gap:8px}.notch-stop{flex:1;min-width:0;min-height:36px;padding:8px 16px;border:0;border-radius:18px;background:#c40f24;color:#fff;font:400 14px/20px 'Kiki Key',Bahnschrift,sans-serif;cursor:pointer}.notch-stop:hover{background:#e8192c}.notch-open{background:#26282d}.notch-open:hover{background:#383b42}.notch[data-state=say] .notch-stop:not(.notch-open){display:none}.notch-stop:focus-visible,.notch-line:focus-visible{outline:2px solid var(--n-accent);outline-offset:-3px}
@media (prefers-reduced-motion:reduce){.notch,.notch *{animation:none!important;transition:none!important}}`;
  const make = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  class KikiNotch {
    constructor({ onstop, onopen, parent = document.body, hover = true, onsize } = {}) {
      if (!KikiNotch.sheet) { KikiNotch.sheet = new CSSStyleSheet(); KikiNotch.sheet.replaceSync(CSS); document.adoptedStyleSheets = [...document.adoptedStyleSheets, KikiNotch.sheet]; }
      this.text = make('span', 'notch-text'); this.text.setAttribute('role', 'status'); this.count = make('span', 'notch-count'); this.line = make('button', 'notch-line', make('span', 'notch-wave', ...[0, 1, 2, 3].map(() => make('i'))), this.text, this.count); this.line.type = 'button'; this.line.setAttribute('aria-expanded', 'false');
      this.list = make('div'); this.list.style.cssText = 'display:grid;grid-template-columns:minmax(0,1fr);gap:8px'; this.stop = make('button', 'notch-stop', 'Stop everything'); this.stop.type = 'button'; this.stop.addEventListener('click', () => onstop?.()); this.note = make('p', 'notch-note'); this.note.hidden = true; const keys = make('div', 'notch-keys', this.stop); if (onopen) { const o = make('button', 'notch-stop notch-open', 'Open'); o.type = 'button'; o.addEventListener('click', () => onopen()); keys.append(o); } this.more = make('div', 'notch-more', make('div', 'notch-body', this.note, this.list, keys)); this.more.inert = true; this.el = make('div', 'notch', make('div', 'notch-in', this.line, this.more)); this.state = 'off'; this.el.dataset.state = 'off';
      this.line.addEventListener('click', () => this.open(!this.isOpen)); if (hover) { this.el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && this.busy) this.open(true); }); this.el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !this.pinned) this.open(false); }); } parent.append(this.el); if (onsize) new ResizeObserver(() => onsize(this.el.offsetWidth, this.el.offsetHeight)).observe(this.el);
    }
    get busy() { return this.state === 'work' || this.state === 'ask' || this.state === 'listen' || this.state === 'say' || this.state === 'teach'; }
    open(on) { this.isOpen = on && this.busy; this.el.classList.toggle('open', this.isOpen); this.more.inert = !this.isOpen; this.line.setAttribute('aria-expanded', String(this.isOpen)); }
    /** Moves the four bars with a voice. 0 to 1, or null to let them rest. */
    level(v) { const bars = this.line.querySelectorAll('.notch-wave i'); if (v === null) { delete this.el.dataset.loud; bars.forEach((b) => { b.style.transform = ''; }); return; } this.el.dataset.loud = ''; bars.forEach((b, i) => { b.style.transform = `scaleY(${Math.min(1, 0.16 + v * [1.1, 1.7, 1.4, 0.9][i]).toFixed(2)})`; }); }
    /** state: off, idle, work, listen, ask, say (a spoken answer, with its words in `note`). agents: [{ name, text }] */
    set({ state, text, agents, accent, note }) {
      if (state || note !== undefined) { this.note.textContent = note || ''; this.note.hidden = !note; }
      if (accent) this.el.style.setProperty('--n-accent', accent); if (text !== undefined) this.text.textContent = text; if (agents) { this.count.textContent = agents.length > 1 ? String(agents.length) : ''; this.list.replaceChildren(...agents.slice(0, 5).map((a) => make('p', '', make('b', '', a.name), make('span', '', a.text)))); }
      if (state) { this.state = state; this.el.dataset.state = state; this.stop.textContent = state === 'teach' ? 'Done' : 'Stop everything'; if (!this.busy) this.open(false); else if (state === 'say') this.open(true); }
    }
  }
  globalThis.KikiNotch = KikiNotch;
})();
