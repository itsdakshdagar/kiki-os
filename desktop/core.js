// What the computer app does, written once for Windows and Mac. The native part only offers small actions through `host`.
// `host(op, args)` answers with a promise. `event(name, data)` is called by the native part. `page(op, args)` is called for the web page.
globalThis.KikiCore = function KikiCore({ host, risk, later = setTimeout }) {
  const { assess, clean } = risk; const run = { on: false, play: false, played: false, stopped: false, allowed: false, read: false, teaching: 0 }; let away = false; let look = {}; let typed = ''; let queue = Promise.resolve(); let front = {}; let trip = 0; let awake = false; const arrived = new Map();
  const emit = (event, data) => host('emit', { event, data }); const bar = (m) => host('bar-text', m); const mark = (m) => host('cursor-text', m); const pause = (ms) => new Promise((ok) => { later(ok, ms); });
  const PHRASE = /^[\p{L}\p{M}\p{N} ]{2,40}$/u; const ORDERS = new Set(['up', 'down', 'left', 'right', 'alt+left', 'cmd+left']);
  /** What Play mode may do without the watched run: scroll, and a few keys that only move through things. */
  const isOrder = (op, a) => op === 'scroll' || (op === 'keys' && ORDERS.has(a.keys));
  const endPlay = () => { if (!run.play) return false; run.play = false; host('play', { phrases: null }); return true; };
  const showMain = () => { if (endPlay()) emit('play-off', ''); if (away) { away = false; if (!run.on) shade(false); emit('shown'); } host('main', { show: true }); };
  function shade(on) { if (on) { away = true; host('main', { show: false }); host('bar', { show: true }); } else host('bar', { show: false }); }
  function barMode(on, back = !away) {
    if (on) { if (run.stopped) return; run.on = true; host('main', { show: false }); host('bar', { show: true }); bar({ state: 'work' }); host('watch', { on: true }); }
    else { host('watch', { on: false }); host('bar', { show: false }); mark({ hide: true }); host('cursor', { show: false }); run.on = false; run.stopped = false; if (back) showMain(); }
  }
  const endRun = () => { if (run.on) barMode(false); else if (away) shade(false); away = false; };
  function stop(why) {
    if (run.teaching) { emit('taught'); return; } endPlay();
    if (!run.on && away) { emit('stop', why); away = false; shade(false); return; } if (!run.on || run.stopped) return;
    run.stopped = true; host('watch', { on: false }); bar({ state: 'idle', text: `Stopped. ${why || ''}`.trim(), agents: [] }); mark({ hide: true }); emit('stop', why); later(endRun, 1200);
  }
  /** The phrase was heard, or the key was pressed. If you are in another app the window stays out of your way. */
  async function wakeUp() { if (run.teaching) { emit('taught'); return; } const s = await host('state'); if (!s.site) { showMain(); return; } if (s.locked) { emit('wake', 'locked'); return; } if (!s.here && !run.on) shade(true); emit('wake', s.here ? 'here' : 'away'); }
  /** Play mode: the window goes away and this computer listens for a fixed list of short orders. Every one of them comes from the person's own voice. */
  async function play(o) {
    if (!o) { if (endPlay()) { away = false; shade(false); showMain(); } return true; } if (run.on || run.teaching) return false; const list = (Array.isArray(o.phrases) ? o.phrases : []).filter((p) => typeof p === 'string' && PHRASE.test(p)).slice(0, 200); if (!list.length) throw new Error('There is nothing to listen for.');
    if (!run.play && !run.played && await host('ask', { title: 'Listen and play along?', body: 'It hears short orders such as "next" and "go back", on this computer, and carries them out in the window in front. It can only scroll, press arrow keys, go back, open apps and change the sound.', detail: 'Stop it from the notch, or say "stop playing".', yes: 'Start' }) !== true) return false;
    await host('play', { phrases: list }); run.played = true; if (!run.play) { run.play = true; shade(true); } return true;
  }
  const closed = (at) => { const where = `${at?.process || ''} ${at?.title || ''}`; return assess('look', {}, at || {}).level === 'block' || risk.RULES.MONEY.test(where); };
  /** Reads the words in the window in front, once, while the person is already talking. Only after they called from another app, and only after one yes. Nothing is kept here. */
  async function peek(o) {
    if (!away || run.on || run.teaching) return null; if (!run.read && !run.allowed) { if (o?.ask !== true) return null; if (await host('ask', { title: 'Let your assistant read the window in front?', body: 'When you call it from another app, it reads the words in that window, so you can say "summarise this". It cannot click or type with this.', detail: 'Lasts until you quit this app. Password managers and the banking windows it recognises are skipped. The words are not kept after your request.', yes: 'Allow' }) !== true) return { no: true }; run.read = true; }
    const at = await host('describe', { op: 'look' }); if (closed(at)) return { closed: true }; const text = await host('peek'); return { text: String(text ?? '').slice(0, 24000) };
  }
  /** The person shows a job once. Only names of buttons and finished text come back, never keys as they are pressed, and never passwords. */
  async function teach(on) {
    if (on) { if (run.on || run.teaching) return false; if (await host('ask', { title: 'Watch you do a job once?', body: 'It notes what you click and the text you leave in boxes, in every app, until you press Done in the notch. It does not record pictures, sound or passwords.', detail: 'You read and change the steps before anything is saved. It ends by itself after 10 minutes.', yes: 'Start watching' }) !== true) return false; const n = run.teaching = Date.now(); shade(true); bar({ state: 'teach', text: 'Watching. Do the job once', agents: [], note: '' }); await host('teach', { on: true }); later(() => { if (run.teaching === n) emit('taught'); }, 600000); return true; }
    if (!run.teaching) return []; run.teaching = 0; const steps = await host('teach', { on: false }); away = false; shade(false); showMain(); return (Array.isArray(steps) ? steps : []).filter((x) => !closed(x)).slice(0, 150).map((x) => Object.fromEntries(['do', 'name', 'type', 'text', 'process', 'title'].map((k) => [k, words(x[k], 300)])));
  }
  const halt = () => Object.assign(new Error('Stopped.'), { stopped: true });
  async function askPerson(q) { await host('watch', { on: false }); const yes = await host('ask', q); if (run.on && !run.stopped) await host('watch', { on: true }); return yes === true; }
  /** Moves the assistant's cursor to a point on any screen and waits until it is there, so the press lands under it. */
  async function glide(p, extra) { const seat = await host('cursor', { show: true, x: p.x, y: p.y }); const n = ++trip; const there = new Promise((ok) => { arrived.set(n, ok); later(ok, 1300); }); mark({ from: seat.from, to: seat.to, n, ...extra }); await there; arrived.delete(n); }
  async function act(op, raw) {
    const args = clean(op, raw); const uses = ['look', 'screenshot', 'click', 'type', 'keys', 'scroll'].includes(op);
    if (uses && !(run.play && !run.on && isOrder(op, args))) { if (!run.on || run.stopped) throw halt(); if (!run.allowed) { if (!await askPerson({ title: 'Let your assistant use this computer?', body: 'It can see the window in front, click and type until you quit this app. It asks again before anything is sent, paid for or deleted.', detail: 'Stop it at any time: press Escape twice, or move your mouse.', yes: 'Allow' })) throw Object.assign(new Error('Not allowed.'), { stopped: true }); run.allowed = true; } }
    let where = {}; if (uses && op !== 'scroll') { where = { ...await host('describe', { op, ...args }), typed }; front = where; } const verdict = assess(op, args, where); if (verdict.level === 'block') throw new Error(verdict.why);
    if (verdict.level === 'ask') {
      const what = { click: `Press "${where.name || args.what}"`, type: `Type: ${args.text}`, keys: `Press ${args.keys}`, openApp: `Open ${args.name}` }[op];
      if (!await askPerson({ title: 'Allow this?', body: what, detail: `${verdict.why}${where.title ? ` In: ${where.title.slice(0, 120)}.` : ''}${args.what && op === 'click' ? ` Your assistant calls it: ${args.what}.` : ''}`, yes: 'Allow once' })) throw new Error('The user said no. Do not do this, and do not try another way to do it.'); if (op === 'type' || op === 'keys') typed = '';
    } else if (op === 'type') typed = `${typed}${args.text}`.slice(-6000);
    if (run.stopped && uses) throw halt(); const order = run.play && !run.on;
    if (op === 'click') { await glide(where, { kind: 'hand', say: args.what }); if (run.stopped) throw halt(); mark({ press: true }); } else if (op === 'type') mark({ kind: 'text', say: 'Typing' }); else if (order) { /* the notch says what was heard */ } else if (op === 'keys') mark({ say: `Pressing ${args.keys}` }); else if (op === 'scroll') mark({ scroll: args.direction, say: `Scrolling ${args.direction}` });
    if (op === 'screenshot') return host('capture'); const r = await host('act', { op, ...args, keyList: op === 'keys' ? risk.parseKeys(args.keys) : undefined, at: where }); if (['click', 'keys', 'type'].includes(op) && !order) await pause(180); return r;
  }
  const words = (v, n) => String(v ?? '').slice(0, n);
  const KEY = /^(?=.*(?:Control|Alt|Super|CommandOrControl)\+|(?:Shift\+)?F\d)(?:(?:Control|CommandOrControl|Alt|Super|Shift)\+){0,4}(?:[A-Z0-9]|F(?:[1-9]|1\d|2[0-4])|Space|Enter|Tab|Up|Down|Left|Right|Home|End|PageUp|PageDown|Insert|[`\-=[\];',./\\])$/;
  const web = (url) => { const u = /^https:\/\/[^\s/?#@\\]+(?:[/?#][^\s]*)?$/i.exec(String(url)); if (!u || u[0].length > 4000) throw new Error('Only https addresses can be opened.'); return u[0]; };
  const asked = {
    act: (o) => { const job = queue.then(() => act(String(o?.op), o?.args || {})); queue = job.catch(() => {}); return job.then((result) => ({ ok: true, result }), (x) => ({ ok: false, error: x.message, stopped: Boolean(x.stopped) })); },
    open: (url) => host('open', { url: web(url) }),
    window: (mode) => { if (mode === 'bar') barMode(true); else if (mode === 'notch' && !run.on) shade(true); else if (mode === 'full') { if (run.on) barMode(false, true); showMain(); } else if (mode === 'rest') { if (run.on) barMode(false, false); if (away) { away = false; shade(false); } } },
    play, peek, teach: (on) => teach(on === true), call: () => wakeUp(),
    load: async () => { const l = await host('load'); return { cpu: Math.round(Number(l?.cpu) || 0), mem: Math.round(Number(l?.mem) || 0) }; },
    status: (o) => { if (!run.stopped && !run.teaching) bar({ state: ['idle', 'listen', 'ask', 'say'].includes(o?.state) ? o.state : 'work', note: words(o?.note, 320), text: words(o?.text, 120) || 'Working', accent: /^#[0-9a-f]{6}$/i.test(o?.accent) ? o.accent : '#e8192c', agents: (Array.isArray(o?.agents) ? o.agents : []).slice(0, 5).map((a) => ({ name: words(a?.name, 24), text: words(a?.text, 80) })) }); },
    cursor: (o) => { const set = {}; for (const [k, v] of Object.entries(o || {}).slice(0, 20)) if (/^[a-z]{2,12}$/.test(k) && (typeof v === 'boolean' || Number.isFinite(v) || (typeof v === 'string' && /^[a-z]{2,12}$/.test(v)))) set[k] = v; look = set; mark({ set }); },
    wake: async (word) => { if (word !== null && !/^[\p{L}\p{N} ]{2,24}$/u.test(String(word))) throw new Error('Use letters and numbers only.'); await host('wake', { word }); awake = word !== null; await host('awake', { on: awake }); },
    key: (k) => (k !== null && !KEY.test(String(k)) ? false : host('key', { key: k })), keep: (v) => host('keep', { on: v === true }), startup: (v) => host('startup', { on: v === true }),
    signin: (o) => { if (!/^[\w-]{43}$/.test(String(o?.challenge))) throw new Error('Bad sign-in request.'); return host('signin', { challenge: o.challenge, gmail: o.gmail === true }); },
  };
  return {
    page: async (op, args) => { if (!Object.hasOwn(asked, op)) throw new Error('Not allowed.'); return asked[op](args); },
    event(name, data) {
      if (name === 'wake') return wakeUp(); if (name === 'heard') return run.play && !run.on ? emit('heard', words(data, 60)) : undefined; if (name === 'deaf') { if (endPlay()) { emit('play-off', words(data, 200)); showMain(); } return undefined; } if (name === 'stop') return stop(data); if (name === 'open') { if (run.teaching) return emit('taught'); if (run.on) barMode(false, true); return showMain(); } if (name === 'show') return run.teaching ? emit('taught') : showMain(); if (name === 'away') { if (!run.on && !away && !run.teaching) emit('away'); return undefined; } if (name === 'there') return arrived.get(data)?.();
      if (name === 'crash') { endPlay(); if (run.teaching) { run.teaching = 0; host('teach', { on: false }); } return endRun(); } if (name === 'cursor-ready') return mark({ set: look }); if (name === 'grant' || name === 'grant-failed') { emit(name, data); return showMain(); } if (name === 'wake-off') { awake = false; host('awake', { on: false }); return emit('wake-off', data); } return undefined;
    },
    state: () => ({ away, play: run.play, on: run.on, stopped: run.stopped, allowed: run.allowed, awake, front }),
  };
};
