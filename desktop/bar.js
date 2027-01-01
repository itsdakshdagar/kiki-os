// The notch over the whole screen, and on Windows also the room where core.js runs. Clicks pass through except on the notch itself.
const notch = new globalThis.KikiNotch({ onstop: () => window.local.send('stop'), onopen: () => window.local.send('open') }); let over = false;
const hover = (x, y) => { const now = x >= 0 && notch.el.contains(document.elementFromPoint(x, y)); if (now !== over) { over = now; window.local.send('over', now); if (!now) notch.open(false); } };
let core; const wait = new Map(); let n = 0;
if (window.chrome?.webview) {
  const host = (op, args = {}) => new Promise((ok, no) => { const i = ++n; wait.set(i, [ok, no]); window.local.send('host', { i, op, args }); });
  core = globalThis.KikiCore({ host: (op, args) => (op === 'bar-text' ? Promise.resolve(notch.set(args)) : host(op, args)), risk: globalThis.KikiRisk });
}
window.local.onText(async (m) => {
  if (m.at) { hover(...m.at); return; } if (m.done) { const w = wait.get(m.done); wait.delete(m.done); if (w) m.ok ? w[0](m.value) : w[1](new Error(m.error)); return; } if (m.name) { core.event(m.name, m.data); return; }
  if (m.page) { const { i, op, args } = JSON.parse(m.page); let back; try { back = { i, ok: true, value: await core.page(op, args) ?? null }; } catch (e) { back = { i, ok: false, error: e.message }; } window.local.send('reply', back); return; }
  notch.set(m);
});
window.local.send('ready');
