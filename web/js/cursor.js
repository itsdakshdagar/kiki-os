// The assistant's cursor. One file, used by the website, the computer app and the Android app, so it looks the same everywhere.
// The materials, shapes and motion follow Glide by fr4gout (github.com/fr4gout/glide, MIT licence, see LICENSES.md), rewritten for a canvas.
(() => {
  const TAU = Math.PI * 2; const N = 90; const mix = (a, b, t) => a + (b - a) * t; const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const MATERIALS = {
    glass: { name: 'Glass', about: 'Clear, with light along the edge', speed: 1, damp: 1, stretch: 1, press: 0.84, tail: ['#ffffff', '#1e1e24'], ring: '#ffffff' },
    metal: { name: 'Metal', about: 'Polished chrome, heavy', speed: 0.85, damp: 1.2, stretch: 0.4, press: 0.93, tail: ['#dee6eb', '#4b5661'], ring: '#e6eef4' },
    ink: { name: 'Ink', about: 'Dark and quick, leaves a trail', speed: 1.1, damp: 0.92, stretch: 1.5, press: 0.78, tail: ['#ff8fb8', '#35091f'], ring: '#ff5f97' },
    clay: { name: 'Clay', about: 'Soft and warm', speed: 0.88, damp: 1.15, stretch: 0.8, press: 0.62, tail: ['#fab298', '#be584c'], ring: '#f7a68c' },
    contrast: { name: 'High contrast', about: 'Black and white, easiest to see', speed: 1, damp: 1, stretch: 0.8, press: 0.86, tail: ['#ffffff', '#000000'], ring: '#ffffff' },
  };
  const FEELS = { crisp: { name: 'Crisp', hz: 9, damp: 1, lead: 0.4 }, smooth: { name: 'Smooth', hz: 4.6, damp: 0.78, lead: 0.55 }, liquid: { name: 'Liquid', hz: 2.9, damp: 0.52, lead: 0.4 } };
  const DEFAULTS = { material: 'glass', feel: 'smooth', size: 100, strength: 100, stretch: true, tail: true, clicks: true, breathe: true, labels: true, sound: false };
  const ARROW = 'M.9 1.5C.2 .1 1.2-.4 2.7 .2L23.4 8.6C25.9 9.7 25.7 12 23.1 12.7L15 15C14.1 15.3 13.6 15.8 13.3 16.7L10.7 24.3C9.8 26.8 7.6 26.7 6.7 24.2Z';
  const HAND = 'M-2.2 1.6C-2.2-.6 2.2-.6 2.2 1.6L2.2 10.4C2.8 9 5.6 9.2 5.9 10.9C6.7 9.9 9.2 10.3 9.5 12C10.4 11.2 13 11.7 13 13.8L13 19.6C13 25.2 9.4 28.2 4.8 28.2C.2 28.2-2.2 26-4.2 22.4L-7.8 16.2C-8.8 14-6.4 12.5-4.7 14.3L-2.2 17Z';
  const PATHS = {
    arrow: ARROW, hand: HAND, text: 'M-5-12Q-5-13-4-13L4-13Q5-13 5-12Q5-10.6 4-10.6L1.5-10.6L1.5 10.6L4 10.6Q5 10.6 5 12Q5 13 4 13L-4 13Q-5 13-5 12Q-5 10.6-4 10.6L-1.5 10.6L-1.5-10.6L-4-10.6Q-5-10.6-5-12Z',
    disc: 'M0-12A12 12 0 0 1 0 12A12 12 0 0 1 0-12Z', grab: 'M-8-5C-8-9-3.6-9.6-3-7C-2.4-9.8 1.4-9.8 2-7.2C2.8-9.4 6-9.2 6.4-6.6C7.6-8 10.6-7.4 10.6-4.4L10.6 2.6C10.6 8.6 6.8 11 1.6 11C-4.6 11-7.4 8-9.6 3.6C-11.4-.2-9.4-2.2-8-1Z',
    open: 'M-8.6-1C-9.6-10-6-11-5.2-7.4L-4.4-3L-4-11.6C-3.6-14.4-.4-14.4-.2-11.6L.2-3.6L1.6-12C2.2-14.6 5.2-14 5-11.2L4.4-3L6.8-8.8C8-11 10.8-9.8 10.2-7.2L8.6 3.6C7.6 9.8 4.4 12 .4 12C-4 12-6.6 9.8-8.4 6.6L-13 .4C-14-1.8-11.6-3.4-10-1.8Z',
    move: 'M0-14L4.4-9L1.7-9L1.7-1.7L9-1.7L9-4.4L14 0L9 4.4L9 1.7L1.7 1.7L1.7 9L4.4 9L0 14L-4.4 9L-1.7 9L-1.7 1.7L-9 1.7L-9 4.4L-14 0L-9-4.4L-9-1.7L-1.7-1.7L-1.7-9L-4.4-9Z', resize: 'M-14 0L-7.6-5.6L-7.6-1.7L7.6-1.7L7.6-5.6L14 0L7.6 5.6L7.6 1.7L-7.6 1.7L-7.6 5.6Z',
    cross: 'M-1.2-13L1.2-13L1.2-1.2L13-1.2L13 1.2L1.2 1.2L1.2 13L-1.2 13L-1.2 1.2L-13 1.2L-13-1.2L-1.2-1.2Z', up: 'M0-14L7-6L2-6L2 12Q2 14 0 14Q-2 14-2 12L-2-6L-7-6Z',
  };
  // name: outline, turn in degrees, mark drawn on top
  const KINDS = { arrow: ['arrow'], hand: ['hand'], text: ['text'], wait: ['disc', 0, 'spin'], done: ['disc', 0, 'tick'], 'zoom-in': ['disc', 0, 'plus'], 'zoom-out': ['disc', 0, 'minus'], move: ['move'], 'resize-x': ['resize'], 'resize-y': ['resize', 90], 'resize-nw': ['resize', 45], 'resize-ne': ['resize', -45], no: ['disc', 0, 'bar'], cross: ['cross'], help: ['disc', 0, 'ask'], up: ['up'], open: ['open'], grab: ['grab'] };
  const cache = {};
  function outline(kind) {
    if (cache[kind]) return cache[kind]; const [name, deg = 0] = KINDS[kind]; const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', PATHS[name]); const len = p.getTotalLength(); const a = (deg * Math.PI) / 180; const pts = [];
    for (let i = 0; i < N; i++) { const q = p.getPointAtLength((i / N) * len); pts.push([q.x * Math.cos(a) - q.y * Math.sin(a), q.x * Math.sin(a) + q.y * Math.cos(a)]); }
    if (kind !== 'arrow') { const base = outline('arrow'); const c = pts.reduce((s, v) => [s[0] + v[0] / N, s[1] + v[1] / N], [0, 0]); let best = Infinity; let shift = 0; for (let s = 0; s < N; s++) { let d = 0; for (let i = 0; i < N; i += 6) d += Math.hypot(pts[(i + s) % N][0] - c[0] - base[i][0] + 11, pts[(i + s) % N][1] - c[1] - base[i][1] + 11); if (d < best) { best = d; shift = s; } } pts.push(...pts.splice(0, shift)); }
    return (cache[kind] = pts);
  }

  class KikiCursor {
    /** `own` follows the person's mouse, so it is tuned to stay close. Otherwise it is the assistant's. */
    constructor(canvas, { own = false, ...options } = {}) {
      this.c = canvas; this.g = canvas.getContext('2d'); this.own = own; this.o = { ...DEFAULTS }; this.p = [0, 0]; this.v = [0, 0]; this.to = [0, 0]; this.last = [0, 0]; this.lead = [0, 0]; this.kind = 'arrow'; this.fromPts = null; this.morph = 1; this.fx = []; this.trail = []; this.squash = 1; this.down = false; this.alpha = 0; this.on = false; this.rest = 0; this.t = 0; this.label = null; this.labelA = 0; this.bead = 0; this.waiting = []; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.set(options); this.fit = () => { const d = Math.min(devicePixelRatio || 1, 2); this.d = d; canvas.width = Math.round(innerWidth * d); canvas.height = Math.round(innerHeight * d); this.dirty = null; }; addEventListener('resize', this.fit); this.fit();
    }
    set(o) { for (const k of Object.keys(DEFAULTS)) if (typeof o?.[k] === typeof DEFAULTS[k]) this.o[k] = o[k]; if (!MATERIALS[this.o.material]) this.o.material = 'glass'; if (!FEELS[this.o.feel]) this.o.feel = 'smooth'; this.o.size = clamp(this.o.size, 50, 300); this.o.strength = clamp(this.o.strength, 0, 200); this.wake(); }
    show(x, y) { if (!this.on && x !== undefined) { this.p = [x, y]; this.v = [0, 0]; this.trail = []; } if (x !== undefined) { this.to = [x, y]; this.last = [x, y]; } this.on = true; this.wake(); }
    hide() { this.on = false; this.label = null; this.wake(); }
    /** Glide to a point. Resolves when it gets there. */
    move(x, y) { this.to = [x, y]; if (!this.on) this.show(); this.rest = 0; this.wake(); if (this.own) return undefined; if (this.still) { this.p = [x, y]; return Promise.resolve(); } return new Promise((ok) => { this.waiting.push({ ok, until: performance.now() + 1100 }); }); }
    shape(kind) { if (!KINDS[kind] || kind === this.kind) return; this.fromPts = this.points(); this.kind = kind; this.morph = 0; this.wake(); }
    press() { this.squash = Math.min(this.squash, MATERIALS[this.o.material].press); this.snap = this.t + 0.14; if (this.o.clicks) this.fx.push({ kind: 'click', x: this.to[0], y: this.to[1], at: this.t, r: [...Array(7)].map(() => Math.random()) }); if (this.o.sound) this.tap(); this.wake(); }
    hold(on) { this.down = on; this.wake(); }
    say(text) { this.label = text && this.o.labels ? String(text).slice(0, 60) : null; if (this.label) this.shown = this.label; this.wake(); }
    scroll(dir) { this.bead = dir === 'up' ? -1 : 1; this.wake(); }
    /** A ring round the cursor that empties as a timer runs. 0 to 1, or null for none. */
    timer(left) { this.left = left; this.wake(); }
    tap() { try { const a = (this.audio ||= new AudioContext()); const o = a.createOscillator(); const g = a.createGain(); o.frequency.value = { glass: 1900, metal: 1300, ink: 520, clay: 320, contrast: 900 }[this.o.material]; g.gain.setValueAtTime(0.05, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.07); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.08); } catch { /* no sound on this device */ } }
    points() { const to = outline(this.kind); if (this.morph >= 1 || !this.fromPts) return to; const t = this.morph; const s = 1 - 0.34 * Math.sin(t * Math.PI); const e = t * t * (3 - 2 * t); return to.map((q, i) => [mix(this.fromPts[i][0], q[0], e) * s, mix(this.fromPts[i][1], q[1], e) * s]); }
    wake() { if (this.running) return; this.running = true; this.then = performance.now(); requestAnimationFrame((n) => this.frame(n)); }
    frame(now) {
      const dt = Math.min(0.04, Math.max(0.001, (now - this.then) / 1000)); this.then = now; this.t += dt; const m = MATERIALS[this.o.material]; const f = FEELS[this.o.feel]; const speed = Math.hypot(...this.v); const k = this.o.strength / 100;
      let w = Math.min(300, TAU * f.hz * m.speed * (this.own ? 3.2 : 0.95) * (1 + 0.7 * (1 - Math.min(speed / 700, 1)))); if (this.snap > this.t) w = 165; const z = f.damp * m.damp * (this.own ? 1.1 : 1); const steps = Math.ceil(dt / 0.002); const h = dt / steps;
      for (const i of [0, 1]) { const tv = (this.to[i] - this.last[i]) / dt; this.lead[i] = mix(this.lead[i], this.own ? tv : 0, 0.5); this.last[i] = this.to[i]; if (this.still) { this.p[i] = this.to[i]; this.v[i] = 0; } else for (let s = 0; s < steps; s++) { const a = w * w * (this.to[i] - this.p[i]) + f.lead * z * w * this.lead[i] - 2 * z * w * this.v[i]; this.v[i] += a * h; this.p[i] += this.v[i] * h; } }
      const far = Math.hypot(this.to[0] - this.p[0], this.to[1] - this.p[1]); this.rest = far < 0.5 && speed < 4 ? this.rest + dt : 0; this.waiting = this.waiting.filter((q) => { if ((far < 2.5 && speed < 160) || now > q.until) { q.ok(); return false; } return true; });
      this.squash = mix(this.squash, this.down ? m.press : 1, Math.min(1, dt * 13)); this.morph = Math.min(1, this.morph + dt / 0.17); this.alpha = mix(this.alpha, this.on ? 1 : 0, Math.min(1, dt * 14)); this.labelA = mix(this.labelA, this.label ? 1 : 0, Math.min(1, dt * 12)); this.bead = Math.abs(this.bead) < 0.02 ? 0 : this.bead * Math.exp(-dt * 2.6);
      if (this.o.tail) this.trail.push([this.p[0], this.p[1], this.t]); while (this.trail.length && this.t - this.trail[0][2] > (this.o.material === 'ink' ? 0.42 : 0.28)) this.trail.shift(); this.fx = this.fx.filter((e) => this.t - e.at < 0.56);
      this.paint(m, speed, k); const quiet = !this.fx.length && this.morph >= 1 && !this.bead && this.kind !== 'wait' && Math.abs(this.squash - (this.down ? m.press : 1)) < 0.002 && Math.abs(this.labelA - (this.label ? 1 : 0)) < 0.01 && !this.waiting.length;
      if ((!this.on && this.alpha < 0.01) || (quiet && this.on && this.alpha > 0.99 && (this.rest > 62 || (this.rest > 0.6 && (!this.o.breathe || this.own || this.still))))) { this.running = false; if (!this.on) { this.wipe(); this.waiting.splice(0).forEach((q) => q.ok()); } return; } requestAnimationFrame((n) => this.frame(n));
    }
    wipe() { if (this.dirty) { const [x, y, w, h] = this.dirty; this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(x, y, w, h); } this.dirty = null; }
    paint(m, speed, k) {
      const g = this.g; const d = this.d; this.wipe(); const size = (this.o.size / 100) * 1.12; const [x, y] = this.p; g.setTransform(d, 0, 0, d, 0, 0); g.globalAlpha = this.alpha; g.lineCap = 'round'; g.lineJoin = 'round'; const box = [x - 70 * size, y - 70 * size, x + 90 * size, y + 90 * size]; const grow = (px, py, r) => { box[0] = Math.min(box[0], px - r); box[1] = Math.min(box[1], py - r); box[2] = Math.max(box[2], px + r); box[3] = Math.max(box[3], py + r); };
      if (this.o.tail && this.trail.length > 2 && speed > 60) { const ox = this.kind === 'arrow' ? 9 * size : 0; for (const [col, extra, al] of [[m.tail[1], 1.6, 0.28], [m.tail[0], 0, 0.62]]) { g.strokeStyle = col; for (let i = 1; i < this.trail.length; i++) { const t = i / this.trail.length; const [a, b] = [this.trail[i - 1], this.trail[i]]; g.globalAlpha = this.alpha * al * t * Math.min(1, speed / 500); g.lineWidth = (3.2 * t * (this.o.material === 'ink' ? 1.7 : 1) + extra) * size; g.beginPath(); g.moveTo(a[0] + ox, a[1] + ox); g.lineTo(b[0] + ox, b[1] + ox); g.stroke(); grow(a[0] + ox, a[1] + ox, 12 * size); } } g.globalAlpha = this.alpha; }
      for (const e of this.fx) this.effect(e, m, size, grow);
      g.save(); g.translate(x, y); const lean = this.kind === 'text' ? 0 : clamp(this.v[0] / 85, -18, 18) * 0.5 * k * (Math.PI / 180); if (this.o.stretch && speed > 40) { const a = Math.atan2(this.v[1], this.v[0]); const s = Math.min(0.34, (0.34 * speed) / 5000) * m.stretch * k; g.rotate(a); g.scale(1 + s, 1 - s * 0.55); g.rotate(-a); } g.rotate(lean);
      const breath = this.o.breathe && !this.own && !this.still && this.rest > 2 ? 1 + 0.02 * Math.sin(((this.rest - 2) / 4) * TAU) : 1; g.scale(size * this.squash * breath, size * this.squash * breath); this.body(this.points(), m); if (KINDS[this.kind][2]) this.mark(KINDS[this.kind][2]);
      if (typeof this.left === 'number') { g.lineWidth = 2.4; g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.arc(9, 10, 25, 0, TAU); g.stroke(); g.strokeStyle = m.ring; g.beginPath(); g.arc(9, 10, 25, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(this.left, 0, 1)); g.stroke(); }
      if (this.bead) { g.globalAlpha = this.alpha * Math.min(1, Math.abs(this.bead) * 2); const px = 30; g.fillStyle = 'rgba(6,10,14,.6)'; g.beginPath(); g.roundRect(px, -2, 6, 30, 3); g.fill(); g.fillStyle = m.ring; g.beginPath(); g.arc(px + 3, 13 + (1 - Math.abs(this.bead)) * 10 * Math.sign(this.bead), 3, 0, TAU); g.fill(); g.globalAlpha = this.alpha; } g.restore();
      if (this.labelA > 0.01 && this.shown) { g.globalAlpha = this.alpha * this.labelA; g.font = "500 14px Bahnschrift,'Kiki Text',sans-serif"; const tw = g.measureText(this.shown).width; const wide = tw + 24; let lx = x + 28 * size; const ly = clamp(y + 26 * size, 4, innerHeight - 32); if (lx + wide > innerWidth - 8) lx = Math.max(8, x - wide - 12); g.fillStyle = 'rgba(4,8,12,.86)'; g.strokeStyle = m.ring; g.lineWidth = 1; g.beginPath(); g.moveTo(lx + 8, ly); g.lineTo(lx + wide, ly); g.lineTo(lx + wide, ly + 20); g.lineTo(lx + wide - 8, ly + 28); g.lineTo(lx, ly + 28); g.lineTo(lx, ly + 8); g.closePath(); g.fill(); g.globalAlpha *= 0.8; g.stroke(); g.globalAlpha = this.alpha * this.labelA; g.fillStyle = '#eaf6fb'; g.textBaseline = 'middle'; g.fillText(this.shown, lx + 12, ly + 15); grow(lx, ly, 4); grow(lx + wide, ly + 28, 4); }
      g.globalAlpha = 1; const [a, b] = [Math.floor(box[0] * d) - 2, Math.floor(box[1] * d) - 2]; this.dirty = [a, b, Math.ceil(box[2] * d) + 2 - a, Math.ceil(box[3] * d) + 2 - b];
    }
    body(pts, m) {
      const g = this.g; const path = new Path2D(); pts.forEach((p, i) => (i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1]))); path.closePath(); const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]); const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; const grad = (...stops) => { const q = g.createLinearGradient(x0, y0, mix(x0, x1, 0.75), y1); stops.forEach(([a, c]) => q.addColorStop(a, c)); return q; }; const slide = 0.5 + 0.5 * Math.sin(this.p[0] / 160 + this.p[1] / 220 + this.t * 0.35); const thin = this.kind === 'text' || this.kind === 'cross';
      for (const [dy, a] of [[4.5, 0.1], [2.8, 0.16], [1.3, 0.24]]) { g.save(); g.translate(0.4, dy); g.fillStyle = `rgba(0,0,0,${a})`; g.fill(path); g.restore(); }
      const mat = this.o.material; if (mat === 'contrast') { g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 3.4; g.stroke(path); g.fill(path); return; }
      if (mat === 'glass') {
        g.fillStyle = 'rgba(150,190,215,.16)'; g.fill(path); g.fillStyle = grad([0, 'rgba(255,255,255,.62)'], [0.42, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,.42)']); g.fill(path); g.save(); g.clip(path);
        for (const [ox, oy, c] of [[1.5, 1.2, 'rgba(255,70,90,.5)'], [-1.4, -1.1, 'rgba(70,150,255,.6)'], [0.5, -0.9, 'rgba(90,255,190,.28)']]) { g.save(); g.translate(ox, oy); g.strokeStyle = c; g.lineWidth = 3.4; g.stroke(path); g.restore(); } // light splits a little at the edge
        const sx = mix(x0 - 6, x1 + 6, slide); const band = g.createLinearGradient(sx - 7, y0, sx + 7, y0 + 8); band.addColorStop(0, 'rgba(255,255,255,0)'); band.addColorStop(0.5, 'rgba(255,255,255,.55)'); band.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = band; g.fillRect(x0 - 10, y0 - 10, x1 - x0 + 20, y1 - y0 + 20); g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = thin ? 1.4 : 2.6; g.stroke(path); g.restore(); g.strokeStyle = 'rgba(12,20,30,.6)'; g.lineWidth = 0.7; g.stroke(path); return;
      }
      if (mat === 'metal') { const s = (v) => clamp(v + (slide - 0.5) * 0.16, 0, 1); g.fillStyle = grad([0, '#969ca8'], [s(0.14), '#ffffff'], [s(0.3), '#aeb8c2'], [s(0.44), '#464e5a'], [s(0.52), '#6d7884'], [s(0.62), '#f7fbff'], [s(0.78), '#a3aeb9'], [1, '#dfe7ee']); g.fill(path); g.save(); g.clip(path); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.5; g.stroke(path); g.restore(); g.strokeStyle = '#303844'; g.lineWidth = 0.9; g.stroke(path); return; }
      if (mat === 'ink') { g.strokeStyle = 'rgba(255,236,244,.94)'; g.lineWidth = 2.6; g.stroke(path); g.fillStyle = grad([0, '#8a1d52'], [0.4, '#4a142e'], [1, '#1e0411']); g.fill(path); g.save(); g.clip(path); g.fillStyle = 'rgba(255,190,220,.42)'; g.beginPath(); g.ellipse(x0 + 5, y0 + 5, 5.5, 2, 0.7, 0, TAU); g.fill(); g.restore(); return; }
      g.fillStyle = grad([0, '#ffe2cf'], [0.45, '#f7a68c'], [1, '#d4685f']); g.fill(path); g.save(); g.clip(path); const q = g.createRadialGradient(x0 + 5, y0 + 5, 0, x0 + 5, y0 + 5, 11); q.addColorStop(0, 'rgba(255,255,255,.7)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.restore(); g.strokeStyle = '#a8453f'; g.lineWidth = 1; g.stroke(path);
    }
    mark(kind) {
      const g = this.g; const dark = this.o.material !== 'ink'; g.strokeStyle = dark ? '#0b1218' : '#ffeef5'; g.lineWidth = 2.6; g.beginPath(); if (kind === 'spin') { const a = this.t * 5; g.arc(0, 0, 6, a, a + 4.2); } else if (kind === 'tick') { g.moveTo(-5, 0.4); g.lineTo(-1.4, 4); g.lineTo(5.4, -4); } else if (kind === 'bar') { g.arc(0, 0, 6.4, 0, TAU); g.moveTo(-4.5, -4.5); g.lineTo(4.5, 4.5); } else if (kind === 'ask') { g.arc(0, -2.6, 3.4, Math.PI, Math.PI * 2.4); g.lineTo(0, 2.4); g.moveTo(0, 6.2); g.lineTo(0, 6.3); } else { g.moveTo(-5, 0); g.lineTo(5, 0); if (kind === 'plus') { g.moveTo(0, -5); g.lineTo(0, 5); } } g.stroke();
    }
    effect(e, m, size, grow) {
      const g = this.g; const t = (this.t - e.at) / 0.56; const out = 1 - (1 - t) ** 3; const mat = this.o.material; const s = size; grow(e.x, e.y, 60 * s); g.strokeStyle = g.fillStyle = m.ring; g.globalAlpha = this.alpha * (1 - t) ** 1.4;
      if (mat === 'ink' || mat === 'clay') { e.r.forEach((r, i) => { if (mat === 'clay' && i > 5) return; const a = (i / (mat === 'ink' ? 7 : 6)) * TAU + r; const far = (12 + r * 22) * out * s; g.beginPath(); g.arc(e.x + Math.cos(a) * far, e.y + Math.sin(a) * far, (mat === 'ink' ? 2 + r * 2.6 : 3.4) * (1 - t * 0.7) * s, 0, TAU); g.fill(); }); return; }
      for (const [late, wide] of mat === 'metal' ? [[0, 1.2], [0.16, 1.2]] : [[0, 3], [0.2, 1.6]]) { const u = clamp((t - late) / (1 - late), 0, 1); if (!u) continue; g.lineWidth = wide * (1 - u * 0.6) * s; g.beginPath(); g.arc(e.x, e.y, mix(6, 32, 1 - (1 - u) ** 3) * s, 0, TAU); g.stroke(); }
    }
  }
  Object.assign(KikiCursor, { MATERIALS, FEELS, KINDS, DEFAULTS }); globalThis.KikiCursor = KikiCursor;
})();
