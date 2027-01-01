// The rules behind Kiki's moods, set times, skills, jobs shown once and warnings. No screen and no AI in here, so every rule can be tested.
import { rank, looksSecret } from './brain.js';
import { adviceFor } from './improve.js';

/** How Kiki should sound, from the person's own words. Decided on this device. */
const LOW = /\b(sad|cry(ing)?|tired|exhausted|lonely|alone|scared|afraid|anxious|anxiety|nervous|worried|stress(ed)?|overwhelmed|hurt|heartbroken|broke up|miss (him|her|them|you)|failed|depressed|hopeless|give up|rough|hard day|bad day|grief|died|udaas|thak gay[ai])\b|\b(not|n't) (feeling )?(so |very |really )?(happy|good|great|ok|okay|fine|well)\b/i;
const HIGH = /\b(amazing|awesome|great news|good news|so happy|excited|yay|we won|i won|i did it|got (the|a) (job|deal|client)|promot(ed|ion)|celebrat\w+|love it|passed)\b|!{2,}/i; const FUN = /\b(joke|haha+|lol|lmao|funny|bored|tease|silly|roast|gossip|guess what)\b/i;
export const moodOf = (t) => (LOW.test(t) ? 'soft' : HIGH.test(t) ? 'bright' : FUN.test(t) ? 'play' : 'calm');
/** Words that mean someone may be in danger. The help line is shown by the app itself, so it never depends on an AI. */
const DANGER = /\b(kill(ing)? myself|suicid\w*|end (my life|it all)|want to die|don'?t want to (live|be alive)|hurt(ing)? myself|harm(ing)? myself|self[- ]harm|marna chaht[ai])\b/i;
export const helpLine = (t, zone = Intl.DateTimeFormat().resolvedOptions().timeZone) => (!DANGER.test(t) ? '' : /Kolkata|Calcutta/.test(zone) ? 'If you might hurt yourself, please call 112 now. Tele-MANAS is free, day and night, on 14416. If you can, tell someone near you.' : 'If you might hurt yourself, please call your local emergency number now, and tell someone near you.');

/** Does this request talk about whatever is on the screen? */
export const aboutScreen = (t) => /\b(this|that|the|open) (e-?mail|mail|page|screen|window|document|doc|message|chat|thread|article|sheet|form|pdf|post|tab|site)\b|\b(my|the) screen\b|\bin front of me\b|^\s*(please )?(summari[sz]e|explain|translate|reply to|read|rewrite|fix) (this|it)\b/i.test(t);

/** Jobs at set times. `last` is the day a job last ran, so it can never run twice in a day. */
export const today = (d = new Date()) => d.toLocaleDateString('en-CA');
export function checkJob(j) { return !j || typeof j.text !== 'string' || j.text.trim().length < 3 || j.text.length > 600 ? 'Say what it should do.' : !/^([01]\d|2[0-3]):[0-5]\d$/.test(j.at || '') ? 'Choose a time.' : !['every', 'weekdays'].includes(j.days) ? 'Choose the days.' : looksSecret(j.text) ? 'Leave passwords and card numbers out.' : null; }
export const newJob = (j, now = new Date()) => ({ id: `j${now.getTime().toString(36)}`, text: j.text.trim(), at: j.at, days: j.days, on: true, last: minutes(j.at) <= now.getHours() * 60 + now.getMinutes() ? today(now) : '' });
const minutes = (at) => Number(at.slice(0, 2)) * 60 + Number(at.slice(3));
/** The jobs to run now. One that was missed still runs when the app opens, for up to twelve hours. */
export const due = (jobs, now = new Date()) => (jobs || []).filter((j) => { if (!j.on || checkJob(j) || j.last === today(now) || (j.days === 'weekdays' && [0, 6].includes(now.getDay()))) return false; const late = now.getHours() * 60 + now.getMinutes() - minutes(j.at); return late >= 0 && late <= 720; });

/** Skills: small instructions that fit some requests. They can shape an answer. They cannot add tools or loosen an approval. */
export function checkSkill(s) {
  if (!s || [s.name, s.when, s.text].some((v) => typeof v !== 'string' || !v.trim())) return 'Fill in all three boxes.'; if (s.name.length > 40 || s.when.length > 160 || s.text.length > 900) return 'That is too long. Keep the instructions under 900 characters.'; if (looksSecret(s.text)) return 'Leave passwords and keys out.';
  return adviceFor({ id: 'v1', advice: { all: s.text }, level: {} }, 'all') ? null : 'A skill cannot change approvals, permission, security or spending.';
}
export function skillsFor(skills, text) { const on = (skills || []).filter((s) => s.on && !checkSkill(s)); return on.length ? rank(on.map((s) => ({ ...s, title: s.name, body: s.when, updated: '' })), text, 2) : []; }

/** A job shown once becomes numbered steps in plain words, which the person can read and change. */
export function stepsText(steps) {
  const q = (s) => `"${String(s || '').replace(/\s+/g, ' ').replace(/"/g, "'").trim().slice(0, 300)}"`; let where = ''; const out = [];
  for (const s of steps || []) { const place = `${s.process || ''} ${s.title || ''}`.trim(); if (s.process && s.process !== where) { where = s.process; out.push(`In ${where}${s.title ? `, window ${q(s.title)}` : ''}:`); } if (!place && !s.name) continue; if (s.do === 'click') { const kind = { edit: 'box', document: 'box', combobox: 'list', listitem: 'item', dataitem: 'row', menuitem: 'menu', tabitem: 'tab', hyperlink: 'link', text: '', custom: '', pane: '', group: '', window: '' }[String(s.type).toLowerCase()] ?? String(s.type || '').toLowerCase(); out.push(s.name === 'the password box' ? 'Click the password box. The person fills this in' : `Click ${s.name ? q(s.name) : 'an item without a name'}${kind ? ` (${kind})` : ''}`); }; if (s.do === 'type' && s.text && !looksSecret(s.text)) out.push(`Put ${q(s.text)} in ${s.name ? q(s.name) : 'the box'}`); else if (s.do === 'press') out.push(`Press ${s.name}`); }
  return out.filter((x, i) => x !== out[i - 1]).map((x, i) => `${i + 1}. ${x}`).join('\n');
}
export const routineNote = (name, steps) => ({ title: name.trim().slice(0, 80), kind: 'routine', body: `Steps the person showed once. Follow them in order. Names, dates and amounts may change each time, so use the ones in the request and ask if one is missing. Look before each step. Stop and ask before anything is sent, paid or deleted.\n\n${steps.trim()}`.slice(0, 8000) });

/** Warns only when a computer has been struggling for three checks in a row. */
export function struggling(list) { const l = list.slice(-3); if (l.length < 3) return ''; if (l.every((x) => x.mem >= 92)) return `Your computer is almost out of memory (${l[2].mem}% used). Closing apps you are not using will help.`; return l.every((x) => x.cpu >= 95) ? `Your computer has been working flat out (${l[2].cpu}%). Something may be stuck.` : ''; }

/** What each voice says when Vision brings it in. */
export const HERE = { vision: 'Vision here. I will lead this one.', jarvis: 'Jarvis here. I will check every detail.', ultron: 'Ultron. I will find what is wrong with it.', friday: 'Friday here. On it.', karen: 'Karen here. Happy to help.', edith: 'Edith here. Starting now.' };
