// The only things the web page can ask the computer app to do. Every request is checked again in core.js.
(() => {
  if (window.top !== window || location.origin !== '__SITE__') return; const W = window.chrome?.webview; const M = window.webkit?.messageHandlers?.kiki; let n = 0; const wait = new Map(); const subs = [];
  const send = W ? W.postMessage.bind(W) : M.postMessage.bind(M); const ask = (op, args = null) => new Promise((ok, no) => { const i = ++n; wait.set(i, [ok, no]); send(JSON.stringify({ i, op, args })); });
  const take = (m) => { if (m.event) { subs.forEach((f) => f(m.event, m.data)); return; } const w = wait.get(m.i); wait.delete(m.i); if (w) m.ok ? w[0](m.value) : w[1](new Error(m.error)); };
  if (W) W.addEventListener('message', (e) => take(e.data)); else Object.defineProperty(window, '__kiki', { value: take });
  window.kikiDesktop = Object.freeze({
    os: '__OS__', canWake: true, act: (op, args) => ask('act', { op, args }), openUrl: (u) => ask('open', u), signIn: (o) => ask('signin', o), windowMode: (m) => ask('window', m), status: (o) => ask('status', o), cursor: (o) => ask('cursor', o),
    setWake: (w) => ask('wake', w), setKey: (k) => ask('key', k), setKeep: (v) => ask('keep', v), setStartup: (v) => ask('startup', v), peek: (o) => ask('peek', o), teach: (v) => ask('teach', v), load: () => ask('load'), play: (o) => ask('play', o), call: () => ask('call'), on: (fn) => { subs.push(fn); },
  });
})();
