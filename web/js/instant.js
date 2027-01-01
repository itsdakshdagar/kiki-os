// Commands that need no AI at all. They run at once and cost nothing.
import { MODES } from './brand.js';
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function parseTime(t) {
  const x = /^(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?$/i.exec(t.trim()); if (!x) return null; let h = +x[1]; const m = +(x[2] || 0); const ap = x[3]?.[0].toLowerCase();
  if (m > 59 || h > 23 || (ap && (h < 1 || h > 12))) return null; if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0; return { hour: h, minute: m, exact: Boolean(ap) || h > 12 || h === 0 };
}
export function instant(raw, name = '') {
  let t = raw.trim().replace(/[.!?]+$/, ''); if (name) t = t.replace(new RegExp(`^(?:hey|ok|okay|hi)?[\\s,]*${esc(name)}[\\s,]+`, 'i'), ''); t = t.replace(/^(?:please|can you|could you)\s+/i, '').trim(); let x;
  if (/^(stop|cancel|abort)$/i.test(t)) return { do: 'stop' };
  if (/^(watch me( do (this|a job))?|let me show you( (a|this) job)?|learn (this|a) job)$/i.test(t)) return { do: 'teach' };
  if (/^(brief me|(give me )?(my |the )?(morning |daily )?brief(ing)?|good morning,? brief me)( (today|now))?$/i.test(t)) return { do: 'brief' };
  if ((x = /^(?:switch to|change to|talk to|bring (?:in|me)|be|wake)\s+(\w+)$/i.exec(t)) && (MODES[x[1].toLowerCase()] || /^auto$/i.test(x[1]))) return { do: 'mode', mode: x[1].toLowerCase() };
  if (/^(what(?:'s| is) the time|what time is it|time)$/i.test(t)) return { do: 'say', text: `It's ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` };
  if (/^(what(?:'s| is) (?:the date|today(?:'s date)?)|what day is it|date)$/i.test(t)) return { do: 'say', text: `It's ${new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.` };
  if ((x = /^(?:set (?:an? )?)?timer (?:for )?(\d{1,3})\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)$/i.exec(t)) || (x = /^set (?:an? )?(\d{1,3})[ -]?(second|minute|hour) timer$/i.exec(t))) { const n = +x[1] * ({ s: 1, m: 60, h: 3600 })[x[2][0].toLowerCase()]; return n > 0 && n <= 86400 ? { do: 'timer', seconds: n, label: `${x[1]} ${x[2]}` } : null; }
  if ((x = /^(?:set (?:an? )?alarm|wake me(?: up)?) (?:for |at )?(.+)$/i.exec(t))) { const at = parseTime(x[1]); return at ? { do: 'alarm', ...at } : null; }
  if ((x = /^(?:what(?:'s| is) the |how(?:'s| is) the |show (?:me )?the )?weather(?: like)?(?: today| now| tomorrow)? (?:in|at|for) ([\p{L} .'-]{2,60}?)(?: today| now| tomorrow)?$/iu.exec(t))) return { do: 'know', source: 'weather', what: x[1] };
  if ((x = /^(?:convert |how much is |what is |what's )?([\d,.]{1,16}) ?([a-z]{3}) (?:to|in) ([a-z]{3})$/i.exec(t))) return { do: 'know', source: 'currency', what: `${x[1].replace(/,/g, '')} ${x[2]} to ${x[3]}` };
  if ((x = /^(?:define|meaning of|what does) ([a-z-]{2,40})(?: mean)?$/i.exec(t))) return { do: 'know', source: 'dictionary', what: x[1] };
  if ((x = /^(?:next |public |bank )?holidays in ([\p{L} ]{2,40})$/iu.exec(t))) return { do: 'know', source: 'holidays', what: x[1] };
  if ((x = /^(?:price of |what(?:'s| is) the price of |how much is )(bitcoin|btc|ethereum|eth|solana|dogecoin|xrp)(?: now| today)?$/i.exec(t))) return { do: 'know', source: 'crypto', what: x[1] };
  if ((x = /^remember (?:that )?(.{4,})$/i.exec(t))) return { do: 'remember', text: x[1] };
  if ((x = /^(?:call|dial|ring) (.+)$/i.exec(t))) return { do: 'call', who: x[1] };
  if ((x = /^(?:google|search(?: the web)?(?: for)?) (.+)$/i.exec(t)) && !/\b(mail|email|inbox|brain|notes?)\b/i.test(t)) return { do: 'url', url: `https://www.google.com/search?q=${encodeURIComponent(x[1])}`, text: `Searching for ${x[1]}.` };
  if ((x = /^(?:navigate|directions|take me) to (.+)$/i.exec(t))) return { do: 'url', url: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(x[1])}`, text: `Directions to ${x[1]}.` };
  if ((x = /^(?:open|launch|start) ([\w .&+-]{2,40})$/i.exec(t)) && !/ (and|then|to) /i.test(x[1])) return { do: 'open', what: x[1].trim() };
  if ((x = /^(?:turn )?(?:the )?volume (up|down)$|^(mute|unmute)$/i.exec(t))) return { do: 'volume', to: (x[1] || x[2]).toLowerCase() };
  if (/^(play|pause|play pause|next track|next song|previous track|previous song)$/i.test(t)) return { do: 'media', to: /next/i.test(t) ? 'next' : /prev/i.test(t) ? 'previous' : 'play' };
  return null;
}
/** What "Brief me" asks for. It only reads, and it has to say what it could not check. */
export const BRIEF = 'Give me my briefing for today. If you have the mail tools, search unread mail from the last 24 hours. Search my brain for current projects, promises and dates. Look up the weather only if my brain names my city. Put what needs me first, then today, then anything at risk. Use at most eight short lines, and only what your tools returned. End with one line naming what you could not check, such as my calendar. Do not send, save or change anything.';
/** With no AI key yet, plain questions still get an answer from the encyclopedia. */
export const askWorld = (t) => { const x = /^(?:who|what) (?:is|are|was|were) (?!my\b|your\b)(?:an? |the )?(.{3,80}?)\??$/i.exec(t.trim()) || /^(?:tell me about|explain) (?!my\b)(.{3,80}?)\??$/i.exec(t.trim()); return x && { do: 'know', source: 'encyclopedia', what: x[1] }; };
export const SITES = { youtube: 'https://www.youtube.com', gmail: 'https://mail.google.com', whatsapp: 'https://web.whatsapp.com', maps: 'https://maps.google.com', drive: 'https://drive.google.com', calendar: 'https://calendar.google.com', instagram: 'https://www.instagram.com', linkedin: 'https://www.linkedin.com', github: 'https://github.com', spotify: 'https://open.spotify.com' };
