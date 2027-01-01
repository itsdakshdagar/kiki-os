const cursor = new globalThis.KikiCursor(document.getElementById('c')); let off;
window.local.onText(async (m) => {
  if (m.set) cursor.set(m.set); if (m.hide) { cursor.hide(); return; } if (m.kind) cursor.shape(m.kind); if (m.say !== undefined) { cursor.say(m.say); clearTimeout(off); off = setTimeout(() => cursor.say(null), 2600); }
  if (m.from) cursor.show(...m.from); if (m.to) { await cursor.move(...m.to); window.local.send('there', m.n); } if (m.press) cursor.press(); if (m.scroll) cursor.scroll(m.scroll);
});
window.local.send('cursor-ready');
