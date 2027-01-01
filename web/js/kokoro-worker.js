// Speaks with Kokoro-82M on this device, in its own thread, so the app never stutters. The words never leave the device.
import { env, InferenceSession, Tensor } from '/voice/ort.wasm.min.mjs';
import { phonemes, readList } from './phonemes.js';
const AT = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/'; const STORE = 'kiki-voices';
/** Every file is pinned to one version and checked by its fingerprint before it is used. */
export const FILES = { 'onnx/model_quantized.onnx': [92361116, 'fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478'], 'voices/bm_daniel.bin': [522240, '6b3194bbceffb746733cbc22c8f593dd44e401a71d53895a2dca891bc595a1e8'], 'voices/bm_fable.bin': [522240, 'f889083196807b4adb15e9204252165f503b8d33d3982e681c52443c49d798f1'], 'voices/bm_george.bin': [522240, 'c4b235a4c1f2cd3b939fed08b899ce9385638b763f7b73a59616c4fc9bd6c9bc'], 'voices/am_fenrir.bin': [522240, 'c27989f741f7ee34d273a39d8a595cc0837d35f5ced9a29b7cc162614616df43'], 'voices/bf_emma.bin': [522240, '669fe0647f9dd04fcab92f1439a40eeb4c8b4ab1f82e4996fe3d918ce4a63b73'], 'voices/af_heart.bin': [522240, 'd583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b'], 'voices/af_bella.bin': [522240, 'f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b'], 'voices/af_jessica.bin': [522240, 'a240a5e3c15b43563d6e923bdca8ef5613a23471d9b77653694012435df23bd8'], 'voices/af_alloy.bin': [522240, 'c4a6b876047fd7fb472edf4ebd63cfac7c3b958a7cae7c106e8f038ca6308c45'] };
/** Kokoro's own symbol table. A symbol's place is its number; _ marks numbers it does not use. */
const IDS = ';:,.!?__\u2014\u2026"()\u201c\u201d \u0303\u02a3\u02a5\u02a6\u02a8\u1d5d\uab67AI_____O_Q_ST__W_Y\u1d4aabcdef_hijklmnopqrstuvwxyz\u0251\u0250\u0252\u00e6__\u03b2\u0254\u0255\u00e7_\u0256\u00f0\u02a4\u0259_\u025a\u025b\u025c__\u025f_\u0261______\u0265_\u0268\u026a\u029d______\u026f\u0270\u014b\u0273\u0272\u0274\u00f8_\u0278\u03b8\u0153__\u0279_\u027e\u027b_\u0281\u027d\u0282\u0283\u0288\u02a7_\u028a\u028b_\u028c\u0263\u0264_\u03c7\u028e___\u0292\u0294_______\u02c8\u02cc\u02d0___\u02b0_\u02b2____\u2193_\u2192\u2197\u2198___\u1d7b';
let session = null; const lists = {}; const styles = {};
const hex = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
async function file(name, tell) {
  const box = await caches.open(STORE); const kept = await box.match(`/${name}`); if (kept) return kept.arrayBuffer(); if (!tell) throw new Error('missing');
  const [size, sum] = FILES[name]; const r = await fetch(AT + name, { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error('The voices could not be downloaded. Try again.');
  const bytes = new Uint8Array(size); let at = 0; const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; if (at + value.length > size) throw new Error('The voices did not arrive in one piece. Try again.'); bytes.set(value, at); at += value.length; tell(value.length); }
  if (at !== size || await hex(bytes) !== sum) throw new Error('The voices did not arrive in one piece. Try again.'); await box.put(`/${name}`, new Response(bytes)); return bytes.buffer;
}
async function ready() { if (session) return; const model = await file('onnx/model_quantized.onnx'); env.wasm.wasmPaths = '/voice/'; env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(8, Math.floor((navigator.hardwareConcurrency || 2) / 2))) : 1; env.logLevel = 'error'; session = await InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }); }
/** A voice is one or more recorded styles, mixed by weight. */
async function style(mix) { const key = JSON.stringify(mix); if (styles[key]) return styles[key]; let sum = null; for (const [name, weight] of Object.entries(mix)) { const v = new Float32Array(await file(`voices/${name}.bin`)); sum ||= new Float32Array(v.length); for (let i = 0; i < v.length; i++) sum[i] += v[i] * weight; } return (styles[key] = sum); }
async function say({ text, mix, speed }) {
  await ready(); const gb = Object.keys(mix)[0][0] === 'b'; const a = gb ? 'gb' : 'us'; lists[a] ||= readList(await (await fetch(`/voice/words-${a}.txt`)).text()); const ids = [...phonemes(text, lists[a], gb)].map((c) => IDS.indexOf(c) + 1).filter(Boolean).slice(0, 508);
  const all = await style(mix); const row = Math.min(ids.length, all.length / 256 - 1); const began = performance.now();
  const out = await session.run({ input_ids: new Tensor('int64', BigInt64Array.from([0, ...ids, 0], BigInt), [1, ids.length + 2]), style: new Tensor('float32', all.slice(row * 256, row * 256 + 256), [1, 256]), speed: new Tensor('float32', new Float32Array([speed]), [1]) });
  const wave = Float32Array.from(Object.values(out)[0].data); return { wave, took: (performance.now() - began) / 1000, long: wave.length / 24000, threads: env.wasm.numThreads };
}
const JOBS = {
  has: async () => { const box = await caches.open(STORE); for (const n of Object.keys(FILES)) if (!await box.match(`/${n}`)) return false; return true; },
  get: async (_, tell) => { const total = Object.values(FILES).reduce((s, f) => s + f[0], 0); let got = 0; for (const n of Object.keys(FILES)) { const box = await caches.open(STORE); if (await box.match(`/${n}`)) { got += FILES[n][0]; tell(got / total); continue; } await file(n, (b) => { got += b; tell(got / total); }); } return true; },
  drop: async () => { session = null; await caches.delete(STORE); return true; }, warm: async () => { await ready(); return true; }, say,
};
let line = Promise.resolve(); // one job at a time, in the order they were asked for
self.onmessage = ({ data: { id, op, arg } }) => { line = line.then(async () => { try { const r = await JOBS[op](arg, (part) => self.postMessage({ id, part })); self.postMessage({ id, ok: r }, r?.wave ? [r.wave.buffer] : []); } catch (e) { self.postMessage({ id, error: e.message || 'The voice stopped.' }); } }); };
