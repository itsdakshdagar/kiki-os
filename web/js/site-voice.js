// Kiki's voice on the website: short recordings made with the app's own voice. Nothing loads or plays until someone asks to hear it.
let ctx = null; let now = null; let turn = 0; const kept = new Map();
const load = async (id) => { if (!kept.has(id)) kept.set(id, fetch(`/sound/${id}.mp3`).then((r) => { if (!r.ok) throw new Error('No sound'); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)).catch((e) => { kept.delete(id); throw e; })); return kept.get(id); };
/** Call from a press, so the browser allows sound. */
export const wake = () => { ctx ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)(); return ctx.resume(); };
export const ready = (ids) => Promise.allSettled(ids.map(load));
export function hush() { turn++; try { now?.stop(); } catch { /* already finished */ } now = null; }
/** Says one line. `onlevel` gets how loud it is, 0 to 1, on every frame. Answers true if it was heard to the end. */
export async function say(id, onlevel = () => {}) {
  hush(); const mine = turn; if (!ctx) return false; let clip; try { clip = await load(id); } catch { return false; } if (mine !== turn) return false;
  const src = ctx.createBufferSource(); src.buffer = clip; const ear = ctx.createAnalyser(); ear.fftSize = 512; src.connect(ear); ear.connect(ctx.destination); const d = new Float32Array(512); now = src; let on = true;
  const look = () => { if (!on) return; ear.getFloatTimeDomainData(d); onlevel(Math.min(1, Math.sqrt(d.reduce((s, v) => s + v * v, 0) / 512) * 5)); requestAnimationFrame(look); }; look();
  await new Promise((ok) => { src.onended = ok; src.start(); }); on = false; onlevel(0); if (now === src) now = null; return mine === turn;
}
