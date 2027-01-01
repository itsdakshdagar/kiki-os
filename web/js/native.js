// The one doorway between this page and the installed apps. In a plain browser everything here is simply absent.
const D = window.kikiDesktop; const A = window.KikiAndroid;
export const platform = D ? 'desktop' : A ? 'android' : 'web';
const listeners = {}; export const on = (event, fn) => { (listeners[event] ||= []).push(fn); }; const emit = (event, data) => (listeners[event] || []).forEach((f) => f(data));
// Android shows this doorway to every frame, sealed tools included. The app therefore hands a one-time key to the main page only.
let gotKey; const key = new Promise((ok) => { gotKey = ok; });
const androidCall = async (op, args = {}) => { const r = JSON.parse(A.call(await key, op, JSON.stringify(args))); if (!r.ok) throw new Error(r.error || 'The phone could not do that.'); return r.result; };
if (A) { window.kikiNative = (event, data) => { if (event === 'key') gotKey(data); else emit(event, data); }; A.hello(); }
if (D) D.on((event, data) => emit(event, data));

export const native = platform === 'web' ? null : {
  async call(op, args) { if (A) return androidCall(op, args); const r = await D.act(op, args || {}); if (!r.ok) throw Object.assign(new Error(r.error), { stopAll: r.stopped }); return r.result; },
  contacts: A ? async (name) => { try { return await androidCall('contacts', { name }); } catch { return []; } } : null,
  openApp: async (name) => (A ? androidCall('openApp', { name }) : native.call('openApp', { name })),
  openUrl: async (url) => (A ? androidCall('openUrl', { url }) : D.openUrl(url)),
};
/** Looking at and touching the screen: the computer app does it directly, the phone answers a moment later. */
const waiting = new Map(); let turn = 0; on('act-result', (text) => { const r = JSON.parse(text); const w = waiting.get(r.i); waiting.delete(r.i); if (w) r.ok ? w[0](r.result) : w[1](Object.assign(new Error(r.error), { stopAll: Boolean(r.stopped) })); });
export const screenAct = D ? (op, args) => native.call(op, args) : A ? (op, args) => new Promise((ok, no) => { const i = ++turn; waiting.set(i, [ok, no]); androidCall('act', { i, op, args: args || {} }).catch((e) => { waiting.delete(i); no(e); }); }) : null;
/** Play mode: the device listens for short orders by itself and says which one it heard. Answers false when the person said no. */
export const kind = D ? (D.os === 'mac' ? 'mac' : 'windows') : A ? 'android' : 'web';
export const canPlay = Boolean(A || D?.play); export const playOn = (o) => (A ? androidCall('play', o || {}).then(() => true) : D.play(o));
export const phone = A ? { ready: () => androidCall('control', {}), settings: () => androidCall('controlSettings', {}) } : null;
export const setCursor = (o) => (D ? D.cursor(o) : A ? androidCall('cursor', o).catch(() => {}) : null);
export const tellOverlay = (o) => { if (D) D.status(o); else if (A) androidCall('status', o).catch(() => {}); };
export const windowMode = (mode) => D?.windowMode(mode);
export const setWake = (word) => (D ? D.setWake(word) : A ? androidCall('wake', { word }) : null);
/** The key that wakes it from any app. Answers false when another app already has it. */
export const setKey = (key) => D?.setKey(key); export const setKeep = (on) => D?.setKeep(on); export const setStartup = (on) => D?.setStartup(on);
/** Reads the words in the window in front, once. `ask` lets it ask for permission the first time. Answers { text }, { no }, { closed } or null. */
let phoneRead = false; export async function peek(ask, phoneOn) { if (D?.peek) return D.peek({ ask }); if (!A || !phoneOn || (!ask && !phoneRead)) return null; const text = await screenAct('look', {}); phoneRead = true; return { text }; }
export const canTeach = Boolean(D?.teach && D.os === 'win'); export const teach = (on) => D.teach(on);
export const load = () => (D?.load && D.os === 'win' ? D.load() : Promise.resolve(null)); export const callApp = () => D?.call?.();
export const hasWake = Boolean(D?.canWake || A);
const b64url = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** Sign-in happens in the person's normal browser, so this app never sees their Google password. */
export async function browserSignIn(gmail, home) {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48))); localStorage.setItem('signin', JSON.stringify({ verifier, at: Date.now() }));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))); if (home) location.href = `/api/auth/login?home=1&challenge=${challenge}${gmail ? '&gmail=1' : ''}`; else if (A) await androidCall('signIn', { challenge, gmail }); else await D.signIn({ challenge, gmail });
}
export const signingIn = () => Boolean(localStorage.getItem('signin'));
export function takeVerifier() { try { const s = JSON.parse(localStorage.getItem('signin')); localStorage.removeItem('signin'); return Date.now() - s.at < 600_000 ? s.verifier : null; } catch { return null; } }
export const androidReady = () => { if (A) androidCall('ready').catch(() => {}); };
