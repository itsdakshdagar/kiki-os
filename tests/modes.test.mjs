// Play, Work, and the cleaner that tidies what was heard.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { tidy } from '../web/js/tidy.js'; import { follow, isPlay, rank } from '../web/js/work.js'; import { can, MOVES, pace, phrases, Player, read, teachable } from '../web/js/play.js';

test('false starts, repeats and filler sounds are taken out', () => {
  for (const [from, to] of [
    ["I think we'll be done for the D… done for the day.", "I think we'll be done for the day."], ["I think we'll be done for the D, done for the day.", "I think we'll be done for the day."], ['Um, send the the report to, uh, Priya.', 'Send the report to, Priya.'],
    ['I want to I want to open Gmail', 'I want to open Gmail'], ['Open the pro- project file', 'Open the project file'], ['I want to go... I want to buy a car.', 'I want to buy a car.'], ['can you can you check my mail', 'can you check my mail'],
    ['Book a table. Scratch that, call the restaurant.', 'Book a table. call the restaurant.'], ['Call Sam at five. Thanks for watching!', 'Call Sam at five.'], ['Thank you for watching.', ''], ['[Music]', ''], ['Please subscribe.', ''], ['...', ''], ['', ''],
    ['I, I, I need the the the file', 'I need the file'], ['So what I what I need is a plan', 'So what I need is a plan'],
  ]) assert.equal(tidy(from), to, from);
});
test('words that were meant stay exactly as they were said', () => {
  for (const s of ['This is very very important.', 'No no, leave it.', 'Call 98 98 98 12 12.', 'swipe up swipe up', 'jaldi jaldi karo', 'I know that that is wrong.', 'He had had enough.', 'Thank you.', 'Thank you so much.', 'Delete that file.', 'It is 5 mm wide.', 'Go. Go now.', 'The plan for the planning team', 'I want to go. I want to buy a car.', 'Bye bye', 'Is it in the in-tray?', 'From A to B, from A to C', 'again and again', 'Send it to me and to Mehak', 'We need more and more people', 'Subscribe me to the newsletter', 'one on one with Rohit']) assert.equal(tidy(s), s);
  assert.equal(tidy('Ich komme um um acht', { lang: 'de' }), 'Ich komme um um acht'); assert.equal(tidy('मुझे मेल भेजो'), 'मुझे मेल भेजो'); const long = Array.from({ length: 800 }, (_, i) => `word${i}`).join(' '); const t = performance.now(); assert.equal(tidy(long), long); assert.ok(performance.now() - t < 400);
});

const chat = (id, title, mine, theirs = 'Done.', updated = '2026-12-30T10:00:00Z') => ({ id, title, updated, messages: [].concat(mine).flatMap((text) => [{ role: 'user', text }, { role: 'assistant', text: theirs }]) });
const CHATS = [chat('a', 'Draft the Snitch campus proposal', ['Draft the Snitch campus proposal for Delhi colleges', 'Add a budget of two lakh'], 'Here is the proposal with a budget table.'), chat('b', 'Plan my sister\'s birthday dinner', ['Plan my sister\'s birthday dinner on Saturday']), chat('c', 'Debug the website login', ['The login button on my website does nothing']), { ...chat('play-android', 'Play around', ['Draft the Snitch proposal']) }];
test('a new request goes back to the chat it belongs to, and only then', () => {
  for (const [t, id] of [['Change the budget in the Snitch proposal', 'a'], ['Continue the birthday plan', 'b'], ['The login on my website is broken again', 'c'], ['Carry on with the Snitch one', 'a']]) assert.equal(follow(t, CHATS)?.chat?.id, id, t);
  for (const t of ['Hi', 'What is the weather in Delhi', 'Write a poem about rain', 'Plan tomorrow for me', 'Help me with a new proposal for Zomato', 'Which emails need a reply?', 'Add milk to my list']) assert.equal(follow(t, CHATS)?.chat, undefined, t);
  assert.equal(follow('Snitch proposal', []), null); assert.ok(rank('Draft the Snitch proposal', CHATS).every((r) => !isPlay(r.chat.id)));
  const two = [chat('x', 'Snitch proposal for Delhi', 'Snitch proposal for Delhi'), chat('y', 'Snitch proposal for Mumbai', 'Snitch proposal for Mumbai')]; const f = follow('Shorten the Snitch proposal', two); assert.equal(f.chat, undefined); assert.equal(f.maybe.length, 2); assert.equal(follow('Shorten the Snitch proposal for Mumbai', two).chat.id, 'y');
});

test('orders are understood however they are said', () => {
  for (const [t, want] of [['Swipe up.', { move: 'next' }], ['Hey Kiki, next please', { move: 'next' }], ['swipe up three times', { move: 'next', times: 3 }], ['swipe up swipe up', { move: 'next', times: 2 }], ['swipe up every 5 seconds', { move: 'next', every: 5 }], ['every ten seconds', { move: 'keep', every: 10 }], ['swipe down twice', { move: 'previous', times: 2 }], ['stop', { move: 'hold' }], ['stop playing', { move: 'end' }], ['open instagram', { move: 'open', app: 'instagram' }], ['next 900 times', null], ['swipe up every 1 seconds', { move: 'next', every: 2 }], ['send money to Sam', null], ['', null]]) assert.deepEqual(read(t), want, t);
  assert.equal(read('flick it'), null); assert.deepEqual(read('flick it', { 'flick it': 'next' }), { move: 'next' }); assert.equal(read('x y', { 'x y': 'like' }, 'windows'), null); assert.equal(read('__proto__'), null); assert.equal(read('constructor', {}), null);
  const all = Object.values(MOVES).flat(); assert.equal(new Set(all).size, all.length); for (const k of ['android', 'windows', 'mac']) for (const p of phrases({ 'flick it': 'next' }, k)) { assert.match(p, /^[\p{L}\p{N} ]{2,40}$/u); assert.ok(read(p, { 'flick it': 'next' }, k), p); }
  assert.ok(!can('windows').includes('like')); assert.equal(teachable('Next'), null); assert.equal(teachable('open it'), null); assert.equal(teachable('Flick it!'), 'flick it');
});
test('the player acts in order, repeats at a pace, learns the pace and always stops', async () => {
  const did = []; const timers = []; let now = 0; const p = new Player({ kind: 'android', act: async (m) => { did.push(m); }, tell: () => {}, later: (f, ms) => { timers.push([f, ms]); return timers.length; }, stopLater: (i) => { if (i) timers[i - 1] = null; }, clock: () => now }); const fire = async () => { const t = timers.filter(Boolean).pop(); timers.length = 0; await t[0](); };
  await p.do({ move: 'next', times: 3 }); assert.deepEqual(did, ['next', 'next', 'next']); await p.do({ move: 'again' }); assert.equal(did.length, 4); await p.do({ move: 'keep' }); assert.equal(p.every, 10); await fire(); await fire(); assert.equal(did.length, 6); await p.do({ move: 'faster' }); assert.equal(p.every, 7); await p.do({ move: 'hold' }); assert.equal(p.every, 0); assert.equal(timers.filter(Boolean).length, 0);
  for (let i = 0; i < 8; i++) { now += 4000; await p.do({ move: 'next' }); } assert.equal(pace(p.gaps), 4); await p.do({ move: 'keep' }); assert.equal(p.every, 4); await p.do({ move: 'back' }); assert.equal(p.every, 0);
  const told = []; const bad = new Player({ kind: 'android', act: async () => { throw new Error('No.'); }, tell: (w, e) => told.push(e.message), later: (f) => { timers.push([f]); return timers.length; }, stopLater: () => {} }); timers.length = 0; await bad.do({ move: 'keep' }); await fire(); assert.deepEqual(told, ['No.']); assert.equal(bad.every, 0);
  const slow = new Player({ kind: 'android', act: () => new Promise((ok) => { setTimeout(ok, 5); }), later: () => 1, stopLater: () => {} }); let n = 0; const act = slow.act; slow.act = (m) => { n++; return act(m); }; const run = slow.do({ move: 'next', times: 20 }); setTimeout(() => slow.hold(), 22); await run; assert.ok(n < 10, `${n}`);
});
test('the phone listens for and does only what Play can ask for', () => {
  const j = (f) => readFileSync(new URL(`../android/app/src/main/java/dev/kikios/app/${f}.java`, import.meta.url), 'utf8'); for (const op of ['swipe', 'tap']) { assert.ok(j('Control').includes(`case "${op}"`)); assert.ok(j('Risk').includes(`op.equals("${op}")`)); } const order = j('Risk'); assert.ok(order.indexOf('MONEY.matcher(where)') < order.indexOf('op.equals("swipe")'));
});
