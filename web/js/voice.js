import { platform, native, on } from './native.js';
import { api } from './api.js';
import { SOUND } from './brand.js';
import { MACHINE, shape } from './sound.js';
import { tidy } from './tidy.js';
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
let active = null;
export const listening = () => Boolean(active);
export const stopListening = () => active?.stop();
/** Listens for one sentence. Resolves with the words, cleaned of slips unless `exact` is asked for, or an empty string. `whisper` says this site can recognise speech itself. */
export const listen = async (o) => { const t = await hear(o); return o.exact ? t : tidy(t, { lang: o.lang || navigator.language }); };
async function hear({ onPartial, onLevel, geminiKey, lang, whisper, names }) {
  stopSpeaking();
  if (platform === 'android') return new Promise((ok, no) => {
    active = { stop: () => native.call('stopListening') }; const done = (f, v) => { if (!active) return; active = null; f(v); }; current = { partial: onPartial, level: onLevel, final: (t) => done(ok, t), error: (e) => done(no, new Error(e)) }; native.call('listen', { lang: lang || '', names: (names || '').split(', ').filter(Boolean) }).catch((e) => done(no, e));
  });
  if (whisper || (platform !== 'web' && geminiKey)) return record({ onLevel, geminiKey, lang, names });
  if (platform === 'web' && Rec) return new Promise((ok, no) => {
    const r = new Rec(); let text = ''; r.lang = lang || navigator.language; r.interimResults = true; active = { stop: () => r.stop() };
    r.onresult = (e) => { text = [...e.results].map((x) => x[0].transcript).join(''); onPartial?.(text); }; r.onend = () => { active = null; ok(text.trim()); };
    r.onerror = (e) => { if (['no-speech', 'aborted'].includes(e.error)) return; active = null; no(new Error(e.error === 'not-allowed' ? 'Allow the microphone for this site, then try again.' : 'Speech could not be recognised. Try again or type instead.')); }; r.start();
  });
  if (!geminiKey) throw new Error('Voice on this device needs a Gemini key. It is free: add one in Settings.');
  return record({ onLevel, geminiKey, lang, names });
}
let current = null;
for (const n of ['partial', 'final', 'level', 'error']) on(`speech-${n}`, (v) => current?.[n]?.(v));
async function record({ onLevel, geminiKey, lang, names }) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).catch(() => { throw new Error('Allow the microphone, then try again.'); });
  const ctx = new AudioContext(); const meter = ctx.createAnalyser(); meter.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(meter); const rec = new MediaRecorder(stream); const chunks = []; rec.ondataavailable = (e) => chunks.push(e.data);
  const buf = new Float32Array(1024); let spoke = 0; let quiet = 0; const began = Date.now(); let floor = 0.006;
  await new Promise((ok) => {
    rec.onstop = ok; rec.start(250); active = { stop: () => rec.state === 'recording' && rec.stop() };
    // The room's own noise sets the bar for what counts as speech, so a fan or a quiet voice does not break it.
    const tick = setInterval(() => { meter.getFloatTimeDomainData(buf); const level = Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length); onLevel?.(Math.min(1, level * 9)); floor = level < floor ? level * 0.3 + floor * 0.7 : floor * 0.995 + level * 0.005; if (level > Math.max(0.01, Math.min(0.03, floor * 3))) { spoke++; quiet = 0; } else quiet++; if ((spoke > 2 && quiet > 14) || (!spoke && Date.now() - began > 7000) || Date.now() - began > 45_000 || rec.state !== 'recording') { clearInterval(tick); if (rec.state === 'recording') rec.stop(); } }, 80);
  });
  active = null; stream.getTracks().forEach((t) => t.stop()); if (spoke < 2) { ctx.close(); return ''; }
  const audio = await ctx.decodeAudioData(await new Blob(chunks).arrayBuffer()); ctx.close(); return (await api('ai/transcribe', { audio: await toWav(audio), ...(geminiKey ? { key: geminiKey } : {}), ...(/^[a-z]{2}(-[A-Z]{2})?$/.test(lang || '') ? { lang } : {}), ...(names ? { names: names.slice(0, 240) } : {}) })).text;
}
async function toWav(audio) {
  const rate = 16000; const off = new OfflineAudioContext(1, Math.ceil(audio.duration * rate), rate); const src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start(); const pcm = (await off.startRendering()).getChannelData(0);
  const v = new DataView(new ArrayBuffer(44 + pcm.length * 2)); const s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  pcm.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true)); const bytes = new Uint8Array(v.buffer); let out = ''; for (let i = 0; i < bytes.length; i += 32768) out += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(out);
}

/* Speaking. Three ways, best first: Kokoro on this device, a Gemini voice, then the device's own voice. Two modes never speak: they answer in writing, with machine sounds. */
let talk = null; let out = null; let turn = 0; const clean = (t) => t.replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, 'a link').replace(/^\s*\[[^\]\n]{3,120}\]\s*$/gm, ' ').replace(/[*_`#>|]|\[|\]\([^)]*\)|\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 900);
/** The first part is short, so the voice starts quickly while the rest is being made. */
export function pieces(t, first = 160, rest = 420) { const s = t.match(/[^.!?\u0964]+[.!?\u0964]*\s*/g) || [t]; const list = []; let now = ''; for (const x of s) { if (now && (now + x).length > (list.length ? rest : first)) { list.push(now.trim()); now = ''; } now += x; } if (now.trim()) list.push(now.trim()); return list.flatMap((x) => x.match(new RegExp(`[\\s\\S]{1,${rest + 270}}`, 'g'))); }
/* The free voices live on the device once they are downloaded. */
let worker = null; const waiting = new Map(); let count = 0;
function ask(op, arg, tell) { if (!worker) { worker = new Worker('/js/kokoro-worker.js', { type: 'module' }); worker.onmessage = ({ data: d }) => { const w = waiting.get(d.id); if (!w) return; if ('part' in d) { w.tell?.(d.part); return; } waiting.delete(d.id); if (d.error) w.no(new Error(d.error)); else w.ok(d.ok); }; worker.onerror = () => { for (const w of waiting.values()) w.no(new Error('The free voices cannot run on this device.')); waiting.clear(); worker = null; }; } return new Promise((ok, no) => { const id = ++count; waiting.set(id, { ok, no, tell }); worker.postMessage({ id, op, arg }); }); }
/** `on`: downloaded. `slow`: this device makes speech more slowly than it is heard, so another voice is used. */
export const free = {
  get on() { return localStorage.getItem('voices') === 'on'; }, get slow() { return Number(localStorage.getItem('voices-speed') || 0) > 1.15; },
  async add(tell) { navigator.storage?.persist?.().catch(() => {}); await ask('get', null, tell); await ask('warm'); await ask('say', { text: 'Ready.', mix: SOUND.jarvis.mix, speed: 1 }); const r = await ask('say', { text: 'Every voice is now on this device, and nothing you say leaves it.', mix: SOUND.jarvis.mix, speed: 1 }); localStorage.setItem('voices-speed', (r.took / r.long).toFixed(2)); localStorage.setItem('voices', 'on'); return r.took / r.long; },
  async drop() { localStorage.removeItem('voices'); localStorage.removeItem('voices-speed'); await ask('drop'); worker?.terminate(); worker = null; },
};
const toned = (mode, mood) => { const s = SOUND[mode] || SOUND.jarvis; return s.moods ? { ...s, ...s.moods[mood] } : s; };
/** The device's own voices, told apart by voice, pitch and pace. */
function plain(text, mode, mood) {
  const s = toned(mode, mood); if (platform === 'android') { native.call('speak', { text, pitch: Math.round(s.pitch * 100), pace: Math.round(s.pace * 100) }).catch(() => {}); return new Promise((ok) => { setTimeout(ok, 400 + (text.length * 68) / s.pace); }); }
  if (!window.speechSynthesis) return undefined; const u = new SpeechSynthesisUtterance(text); const here = (navigator.language || 'en').slice(0, 2); const all = speechSynthesis.getVoices().filter((v) => v.lang.startsWith(here) || v.lang.startsWith('en')); const deep = /ultron|jarvis|vision|dummy/.test(mode); const fit = all.filter((v) => (deep ? /david|mark|guy|ryan|daniel|male|ravi|prabhat|alex|fred/i : /zira|aria|jenny|samantha|heera|neerja|susan|hazel|female|karen|moira/i).test(v.name) && !(deep && /female/i.test(v.name))); if (fit.length) u.voice = fit[Object.keys(SOUND).indexOf(mode) % fit.length]; u.pitch = s.pitch; u.rate = s.pace; return new Promise((ok) => { u.onend = u.onerror = ok; setTimeout(ok, 1500 + (text.length * 110) / s.pace); speechSynthesis.speak(u); });
}
let bus = null; let meter = null; const heard = new Float32Array(512);
/** How loud its voice is at this moment, from 0 to 1, so the dots can move with it. */
export function voiceLevel() { if (!out || !meter) return 0; meter.getFloatTimeDomainData(heard); return Math.min(1, Math.sqrt(heard.reduce((s, v) => s + v * v, 0) / heard.length) * 5); }
const context = async () => { if (!talk) { talk = new AudioContext(); bus = meter = talk.createAnalyser(); meter.fftSize = 512; bus.connect(talk.destination); } if (talk.state === 'suspended') await talk.resume(); return talk; };
let line = Promise.resolve();
/** Says this now, cutting off anything else. Answers true when it was heard to the end. */
export function speak(raw, how) { stopSpeaking(); return (line = say(raw, how, turn)); }
/** Says this when whoever is speaking has finished, so two voices never overlap. */
export function speakNext(raw, how) { const mine = turn; return (line = line.catch(() => {}).then(() => mine === turn && say(raw, how, mine))); }
async function say(raw, { mode = 'jarvis', geminiKey, mood } = {}, mine = turn) {
  const text = clean(raw); if (!text) return true; if (MACHINE[mode]) { const ctx = await context(); if (mine === turn) { out = MACHINE[mode](ctx, bus); await new Promise((ok) => { out.addEventListener('ended', ok); setTimeout(ok, 3000); }); } return mine === turn; }
  const s = toned(mode, mood); const english = !/[^\u0000-\u024f\u2000-\u20cf]/.test(text); const own = free.on && !free.slow && english; if (!own && !geminiKey) { await plain(text, mode, mood); return mine === turn; }
  const list = own ? pieces(text, 80, 260) : pieces(text); const load = own ? (t) => ask('say', { text: t, mix: s.mix, speed: s.speed || 1 }).then((r) => { const b = talk.createBuffer(1, r.wave.length, 24000); b.copyToChannel(r.wave, 0); return b; }) : (t) => api('ai/speak', { key: geminiKey, mode, text: t, ...(s.moods && mood ? { mood } : {}) }).then((r) => { const b = atob(r.audio); const a = new Uint8Array(b.length); for (let k = 0; k < b.length; k++) a[k] = b.charCodeAt(k); return talk.decodeAudioData(a.buffer); });
  await context(); let next = load(list[0]); next.catch(() => {});
  for (let i = 0; i < list.length; i++) {
    let sound; try { sound = await next; } catch { if (mine === turn) await plain(list.slice(i).join(' '), mode, mood); return mine === turn; } // its own voice is not available right now, so the device reads the rest
    if (mine !== turn) return false; if (list[i + 1]) { next = load(list[i + 1]); next.catch(() => {}); } await new Promise((ok) => { out = shape(talk, sound, { ...s, chime: s.chime && !i }, bus); out.addEventListener('ended', ok); }); if (mine !== turn) return false;
  }
  out = null; return true;
}
export function stopSpeaking() { turn++; try { out?.stop(); } catch { /* already finished */ } out = null; if (platform === 'android') native.call('stopSpeaking').catch(() => {}); else window.speechSynthesis?.cancel(); }
