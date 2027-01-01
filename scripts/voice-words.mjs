// Makes the two small word lists the voices read from. Source: the open dictionaries of Misaki (Apache 2.0). Usage: node scripts/voice-words.mjs <folder with us_gold.json and gb_gold.json>
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { ending } from '../web/js/phonemes.js';
const from = process.argv[2]; const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../web/voice');
for (const a of ['us', 'gb']) {
  const gold = JSON.parse(fs.readFileSync(path.join(from, `${a}_gold.json`), 'utf8')); const map = new Map(); const put = (k, v) => { if (/^[a-z][a-z']*$/.test(k) && v) map.set(k, v); };
  for (const cased of [true, false]) for (const [k, v] of Object.entries(gold)) { if ((k !== k.toLowerCase()) !== cased || (cased && k === k.toUpperCase() && k.length > 1)) continue; put(k.toLowerCase(), typeof v === 'string' ? v : [v.DEFAULT, ...['VERB', 'NOUN'].filter((t) => v[t] && v[t] !== v.DEFAULT).map((t) => `${t[0]}${v[t]}`)].join('|')); }
  for (const [k, v] of Object.entries(gold)) if (k.length > 1 && k === k.toUpperCase() && !map.has(k.toLowerCase()) && typeof v === 'string') put(k.toLowerCase(), v);
  const full = new Map(map); for (const [k, v] of full) if (ending(k, (w) => full.get(w)?.split('|')[0], a === 'gb') === v) map.delete(k); // the ending rules already say these correctly
  const text = [...map].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([k, v]) => `${k} ${v}`).join('\n'); fs.writeFileSync(path.join(out, `words-${a}.txt`), text); console.log(a, map.size, 'words', Buffer.byteLength(text));
}
