// Play mode: short spoken orders, done at once with no AI in between. New ways of saying them are learned and kept for this kind of device only.
/** What can be done, and everything that means it. The first phrase is its name. Nothing here can send, buy, type or delete. */
export const MOVES = {
  next: ['swipe up', 'next', 'next one', 'next reel', 'next video', 'skip this'],
  previous: ['swipe down', 'previous', 'previous one', 'last one', 'previous reel', 'previous video'],
  left: ['swipe left'], right: ['swipe right'],
  down: ['scroll down', 'go down'], up: ['scroll up', 'go up'],
  pause: ['pause', 'play', 'pause it', 'play it', 'tap the screen'],
  like: ['like it', 'like this', 'double tap'],
  back: ['go back', 'back'], home: ['go home', 'home screen'],
  louder: ['volume up', 'louder'], quieter: ['volume down', 'quieter'], mute: ['mute', 'mute it'], unmute: ['unmute', 'sound on'],
  again: ['again', 'one more', 'do it again'], keep: ['keep going', 'keep swiping', 'auto swipe'], faster: ['faster'], slower: ['slower'], hold: ['stop', 'hold on', 'wait here', 'stay here'],
  end: ['stop playing', 'stop listening', 'finish playing'],
};
const SECONDS = { five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, sixty: 60 }; const COUNTS = { once: 1, twice: 2, thrice: 3, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
export const APPS = ['instagram', 'youtube', 'facebook', 'snapchat', 'spotify', 'chrome', 'pinterest', 'netflix'];
/** What a phone or computer can really do. A computer has no screen to double tap. */
export const can = (kind) => Object.keys(MOVES).filter((k) => kind === 'android' || !['like', 'home'].includes(k));
export const norm = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const REPEATS = new Set(['next', 'previous', 'left', 'right', 'down', 'up']);

/** Turns words into a move, or null when it has not learned them yet. */
export function read(raw, learned = {}, kind = 'android', name = 'kiki') {
  let t = norm(raw).replace(new RegExp(`^(?:(?:hey|ok|okay|hi|hello) )?${norm(name)} `), '').replace(/^(?:please|can you|could you|now|and|okay|ok) /, '').replace(/ (?:please|now)$/, ''); if (!t) return null; const ok = new Set(can(kind)); let x;
  if (/^(?:stop|stop it|stop now)$/.test(t)) return { move: 'hold' };
  if ((x = /^every (\d{1,3}|[a-z]+) seconds?$/.exec(t))) { const n = Number(x[1]) || SECONDS[x[1]]; return n ? { move: 'keep', every: Math.min(600, Math.max(2, n)) } : null; }
  if ((x = /^(?:open|launch|start) ([\p{L}\p{M}\p{N} ]{2,40})$/u.exec(t))) return { move: 'open', app: x[1] };
  let every; let times = 1; if ((x = /^(.+?) every (\d{1,3}|[a-z]+) seconds?$/.exec(t)) && (Number(x[2]) || SECONDS[x[2]])) { t = x[1]; every = Math.min(600, Math.max(2, Number(x[2]) || SECONDS[x[2]])); }
  if ((x = /^(.+?) (?:(\d{1,2}|[a-z]+) times|(once|twice|thrice))$/.exec(t))) { const n = Number(x[2]) || COUNTS[x[2] || x[3]]; if (n) { t = x[1]; times = Math.min(20, n); } }
  const find = (p) => (learned[p] && ok.has(learned[p]) ? learned[p] : [...ok].find((k) => MOVES[k].includes(p))); let move = find(t);
  // "swipe up swipe up swipe up" is three of them.
  if (!move) { const w = t.split(' '); for (let n = 1; n <= w.length / 2 && !move; n++) if (w.length % n === 0) { const p = w.slice(0, n).join(' '); if (find(p) && Array(w.length / n).fill(p).join(' ') === t) { move = find(p); times = Math.min(20, w.length / n); } } }
  return move ? { move, ...(times > 1 && REPEATS.has(move) ? { times } : {}), ...(every && REPEATS.has(move) ? { every } : {}) } : null;
}
/** Every phrase the device listens for. It knows only these, which is what makes it quick and hard to confuse. */
export const phrases = (learned = {}, kind = 'android') => [...new Set([...can(kind).flatMap((k) => MOVES[k]), ...Object.keys(SECONDS).map((s) => `every ${s} seconds`), ...APPS.map((a) => `open ${a}`), ...Object.keys(learned).filter((p) => can(kind).includes(learned[p]))])];
/** A new phrase has to be something that can be listened for, and must not already mean something else. */
export const teachable = (p) => { const t = norm(p); return /^[\p{L}\p{M}\p{N} ]{2,40}$/u.test(t) && t.split(' ').length <= 6 && !Object.values(MOVES).flat().includes(t) && !/^(stop|open .*|every .*)$/.test(t) ? t : null; };
/** The pace this person likes, from the gaps between their own "next" orders. */
export const pace = (gaps = []) => { const g = gaps.filter((s) => s >= 2 && s <= 120).sort((a, b) => a - b); return g.length < 5 ? 10 : Math.round(g[Math.floor(g.length / 2)]); };
export const name = (move) => { const t = move === 'open' ? 'open an app' : MOVES[move][0]; return t[0].toUpperCase() + t.slice(1); };
export const whichMove = (text, kind) => { const keys = can(kind); return { keys, question: `A person is watching videos hands-free and gives short orders. Which one of these did they mean by "${text.slice(0, 80)}"? Choose none unless it is clearly one of them.`, options: keys.map((k) => MOVES[k].slice(0, 3).join(', ')) }; };

/** Carries out moves. `act` touches the device, `tell` reports each one, `later` is the clock. */
export class Player {
  constructor({ kind, act, tell, learned = {}, gaps = [], later = (f, ms) => setTimeout(f, ms), stopLater = (i) => clearTimeout(i), clock = Date.now }) { Object.assign(this, { kind, act, tell, learned, gaps, later, stopLater, clock }); this.last = null; this.every = 0; this.timer = null; this.busy = Promise.resolve(); this.turn = 0; }
  hold() { this.turn++; this.every = 0; this.stopLater(this.timer); this.timer = null; }
  /** Answers what was done, in words. Errors are passed on to whoever asked. */
  async do(o) {
    const { move } = o; if (move === 'hold') { const was = this.every; this.hold(); return was ? 'Stopped. Say "keep going" to carry on.' : 'Holding.'; } if (move === 'end') { this.hold(); return 'end'; }
    if (move === 'faster' || move === 'slower') { const e = this.every || pace(this.gaps); this.keep(this.last || 'next', Math.max(2, Math.min(600, Math.round(move === 'faster' ? e * 0.7 : e * 1.4)))); return `Every ${this.every} seconds.`; }
    if (move === 'keep') { this.keep(this.last || 'next', o.every || pace(this.gaps)); return `${name(this.last || 'next')}, every ${this.every} seconds.`; }
    const what = move === 'again' ? this.last || 'next' : move; if (this.every) this.hold(); if (REPEATS.has(what)) { const t = this.clock(); if (this.last === what && this.at) this.gaps = [...this.gaps, Math.round((t - this.at) / 1000)].slice(-30); this.at = t; this.last = what; }
    const mine = this.turn; for (let i = 0; i < (o.times || 1) && mine === this.turn; i++) await this.run(what, o.app); if (o.every) { this.keep(what, o.every); return `${name(what)}, every ${o.every} seconds.`; } return '';
  }
  run(what, app) { const job = this.busy.then(() => this.act(what, app)); this.busy = job.catch(() => {}); return job; }
  keep(what, every) { this.hold(); this.last = what; this.every = every; const mine = this.turn; const next = () => { this.timer = this.later(async () => { if (mine !== this.turn) return; try { await this.run(what); if (mine === this.turn) { this.tell?.(what); next(); } } catch (e) { if (mine === this.turn) { this.hold(); this.tell?.(what, e); } } }, every * 1000); }; next(); }
}
