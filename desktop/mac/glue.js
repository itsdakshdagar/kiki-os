// Joins core.js to the Mac app. Swift offers __host(id, op, json), __later(id, ms) and __reply(json), and calls the functions below.
(() => {
  const wait = new Map(); let n = 0; const keep = (w) => { wait.set(++n, w); return n; }; const take = (i) => { const w = wait.get(i); wait.delete(i); return w; };
  const core = globalThis.KikiCore({ risk: globalThis.KikiRisk, later: (f, ms) => { __later(keep([f]), ms); }, host: (op, args = {}) => new Promise((ok, no) => { __host(keep([ok, no]), op, JSON.stringify(args ?? {})); }) });
  globalThis.__fire = (i) => { take(i)?.[0](); };
  globalThis.__done = (i, ok, v) => { const w = take(i); if (w) ok ? w[0](JSON.parse(v)) : w[1](new Error(v)); };
  globalThis.__event = (name, data) => { core.event(name, JSON.parse(data)); };
  globalThis.__page = (raw) => { const { i, op, args } = JSON.parse(raw); core.page(op, args).then((value) => __reply(JSON.stringify({ i, ok: true, value: value ?? null })), (e) => __reply(JSON.stringify({ i, ok: false, error: e.message }))); };
})();
