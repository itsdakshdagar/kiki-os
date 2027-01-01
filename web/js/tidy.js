// Cleans up what was heard before anything acts on it: no "um", no words said twice by accident, no half words from a false start.
// It only ever takes words away. It never guesses a new one, so it cannot put words in anyone's mouth.
const bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{M}\p{N}']+/gu, ''); // how a word sounds, without its punctuation
/** Small words people repeat while they think. Anything else said twice may be meant: "very very", "jaldi jaldi", "swipe up swipe up". */
const SMALL = new Set('a an the i to of in is it we you my for on with this can if but or and what when where who they he she are was were will would should could have has our your their from at by be do does not just so as i\'m i\'ll it\'s we\'re'.split(' '));
/** Said by speech engines over silence and noise, never by people giving an order. They come from the subtitles the engines learned from. */
const GHOST = /^(?:(?:thank you|thanks)(?: so much| very much)? for (?:watching|listening)|please (?:like and )?subscribe(?: to (?:my|our|the) channel)?|(?:like and )?subscribe to (?:my|our|the) channel|(?:sub)?titles? by .{2,60}|transcri(?:bed|ption) by .{2,60}|see you in the next video|.{0,20}amara\.org.{0,20})$/i;
const NOISE = /[[(](?:music|applause|laughter|silence|noise|inaudible|blank_audio|coughs?|sighs?|beep)[\])]|[\u266a\u266b]+/gi;
const breaks = (w) => /(?:\u2026|\.{2,}|[-\u2013\u2014])["')]*$/.test(w); // the speaker stopped here
const ends = (w) => /[.!?\u0964]["')]*$/.test(w) && !breaks(w);

export function tidy(raw, { lang = 'en' } = {}) {
  let t = String(raw || '').replace(NOISE, ' ').replace(/\s+/g, ' ').trim(); if (!t) return '';
  const lines = t.match(/[^.!?\u0964]+(?:[.!?\u0964]+|$)\s*/g) || [t]; const real = lines.filter((s) => !GHOST.test(s.trim().replace(/[.!?]+$/, ''))); if (real.length < lines.length) t = real.join('').trim(); if (!/[\p{L}\p{N}]/u.test(t)) return '';
  let w = t.replace(/\s+([-\u2013\u2014])\s+/g, '$1 ').replace(/(\u2026|\.{3})(?=\S)/g, '$1 ').split(/\s+/);
  // "um" is a word in German and Portuguese, so sounds are only dropped in languages where they mean nothing.
  if (/^(en|hi)\b/i.test(lang)) w = w.flatMap((x, i) => { if (!/^(?:u+m+|u+h+|uh+m+|e+rm+|h+m{2,}|m{3,})$/i.test(bare(x))) return [x]; const mark = /[.!?\u2026]+$/.exec(x)?.[0]; if (mark && i && w[i - 1]) w[i - 1] = w[i - 1].replace(/,$/, ''); return []; });
  for (let again = true, guard = 0; again && guard < 200; guard++) { again = false; const b = w.map(bare); const cut = (i, n) => { w.splice(i, n); again = true; };
    const same = (i, j, n) => { for (let k = 0; k < n; k++) if (!b[i + k] || b[i + k] !== b[j + k]) return false; return true; };
    scan: for (let i = 0; i < w.length; i++) {
      // A half word straight before the whole one: "pro- project".
      if (w[i + 1] && breaks(w[i]) && b[i] && b[i + 1].length > b[i].length && b[i + 1].startsWith(b[i])) { cut(i, 1); break; }
      for (let n = Math.min(10, w.length - i); n >= 1; n--) {
        const half = b[i + n]; const whole = b[i + 2 * n + 1];
        // "done for the D, done for the day": the same words, a half word, then the same words and the whole one.
        if (half && whole && half.length < whole.length && whole.startsWith(half) && (n > 1 || breaks(w[i + n])) && same(i, i + n + 1, n)) { cut(i, n + 1); break scan; }
        // The sentence was dropped and begun again: "I want to go... I want to buy a car".
        if (n > 1) for (let gap = 1; gap <= 6 && i + n + gap < w.length; gap++) if (breaks(w[i + n + gap - 1]) && (!i || ends(w[i - 1])) && same(i, i + n + gap, n)) { cut(i, n + gap); break scan; }
        if (!same(i, i + n, n)) continue; const part = b.slice(i, i + n); if (part.some((x) => /\d/.test(x)) || w.slice(i, i + n).some(ends)) continue;
        if (n === 1 ? SMALL.has(part[0]) || breaks(w[i]) : n > 2 || part.some((x) => SMALL.has(x))) { cut(i, n); break scan; }
      }
    }
  }
  t = w.join(' ').replace(/(?:^|(?<=[.!?]\s))[^.!?]*?\bscratch that\b[,.!]*\s*(?=\S)/gi, '').replace(/\s+([,.!?])/g, '$1').replace(/,(?=[.!?])/g, '').replace(/^[\s,.;:\u2026-]+/, '').trim();
  return /^\p{Lu}/u.test(String(raw).trim()) && t ? t[0].toUpperCase() + t.slice(1) : t;
}
