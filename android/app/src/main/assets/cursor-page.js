// Runs in a clear window over the whole phone screen. Android passes every touch straight through it.
const cursor = new globalThis.KikiCursor(document.getElementById('c')); let off; try { cursor.set(JSON.parse(window.Shell.look())); } catch { /* the usual look */ }
window.tell = async (m) => {
  if (m.set) cursor.set(m.set); if (m.hide) { cursor.hide(); return; } if (m.kind) cursor.shape(m.kind); if (m.say !== undefined) { cursor.say(m.say); clearTimeout(off); off = setTimeout(() => cursor.say(null), 2600); }
  if (m.to) { if (!cursor.on) cursor.show(innerWidth / 2, 40); await cursor.move(...m.to); window.Shell.there(); } if (m.press) cursor.press(); if (m.scroll) { if (!cursor.on) cursor.show(innerWidth / 2, innerHeight / 2); cursor.scroll(m.scroll); }
};
