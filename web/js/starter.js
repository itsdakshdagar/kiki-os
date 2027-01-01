// A head start for the brain: a prompt for the AI someone already uses, a reader for its answer, and the one file that holds it all.
const SECTIONS = [['person', 'People'], ['preference', 'Preferences'], ['project', 'Projects'], ['routine', 'Routines'], ['fact', 'Facts']];
export const ABOUT = 'About me.md'; export const WHO = 'who-i-am';

export const PROMPT = `I am moving what you know about me into my own assistant, Kiki. Write it down as one plain Markdown file.

Use everything you can see about me: saved memories, custom instructions and our past chats. Write only what you really know. If you are unsure, leave it out. Do not guess, flatter or fill gaps.

Use exactly these six headings, in this order:

# Who I am
Three to six sentences: what I do, where, what I am working towards, and how I see things.

# People
# Preferences
# Projects
# Routines
# Facts

Under each of those five headings, write one line per item, like this:
- Short title: one to three sentences with the useful detail.

What goes where:
- People: who matters to me, and how they are connected to me. Names and roles only, nothing private about them.
- Preferences: tone, style, tools, food, how I like answers, what annoys me.
- Projects: what I am building or planning, where it stands, what comes next, my goals.
- Routines: what I do daily or weekly, and how I like regular work done.
- Facts: background, skills, places, important dates, decisions I have made.

When an item mentions another one, put its title in double square brackets, like [[Project name]].
Write as many items as you have good information for, up to 100.
Leave out passwords, card, bank and ID numbers, and medical details.
Reply with the file only, with no introduction and no closing remarks.`;

const kindOf = (t) => (/who i am|^about|summary|overview|profile/i.test(t) ? 'who' : /people|person|relation|family|friend|team|contact/i.test(t) ? 'person' : /prefer|style|tone|taste|like/i.test(t) ? 'preference' : /project|goal|plan/i.test(t) ? 'project' : /routine|habit|schedule|workflow/i.test(t) ? 'routine' : /fact|background|skill|other|detail/i.test(t) ? 'fact' : null);
const bare = (t) => t.replace(/\*\*|__|`/g, '').replace(/^[\s:]+|[\s:]+$/g, '').trim();
const empty = (t) => /^(none|n\/a|unknown|not (known|sure|available)|nothing)\b.{0,40}$/i.test(t);
/** Reads the other AI's answer. Small differences in layout are fine. Answers { who, items: [{ kind, title, body }] }. */
export function readAnswer(raw) {
  const text = String(raw).slice(0, 80_000).replace(/\r\n?/g, '\n').replace(/^```\w*\n?|\n?```\s*$/gm, ''); const who = []; const items = []; let at = null; let last = null;
  for (const line of text.split('\n')) {
    const t = line.trim(); if (!t || /^[-*_]{3,}$/.test(t)) { last = null; continue; }
    const head = /^#{1,4}\s+(.+)$/.exec(t) || /^\*\*([^*:]{2,40}):?\*\*:?$/.exec(t) || (/^[A-Z][\w ]{2,24}:?$/.test(t) && kindOf(t) ? [t, t] : null);
    if (head) { const k = kindOf(bare(head[1])); if (k) { at = k; last = null; continue; } if (at && at !== 'who') { last = { kind: at, title: bare(head[1]).slice(0, 80), body: '' }; items.push(last); continue; } continue; }
    if (at === 'who') { who.push(bare(t.replace(/^[-*•]\s+/, ''))); continue; } if (!at) continue;
    const item = /^(?:[-*•]|\d{1,3}[.)])\s+(.+)$/.exec(t); if (item && !/^\s{2,}/.test(line)) {
      const s = item[1]; const m = /^\*\*(.{1,90}?):?\*\*\s*[:\u2013\u2014-]?\s*(.*)$/.exec(s) || /^((?:\[\[[^\]]+\]\]|[^:\u2014]){1,80}?)\s*(?::\s+|\s+[\u2013\u2014]\s+)(.+)$/.exec(s); const title = bare((m ? m[1] : s.split(/\s+/).slice(0, 7).join(' ')).replace(/\[\[|\]\]/g, '')).slice(0, 80); const body = (m ? m[2] : s).replace(/\*\*/g, '').trim();
      last = null; if (!title || empty(title) || (body && empty(body))) continue; last = { kind: at, title, body }; items.push(last);
    } else if (last) last.body = `${last.body} ${t.replace(/^[-*•]\s+/, '').replace(/\*\*/g, '')}`.trim(); else if (!empty(t)) { last = { kind: at, title: bare(t.replace(/\[\[|\]\]/g, '')).split(/\s+/).slice(0, 7).join(' ').slice(0, 80), body: t.replace(/\*\*/g, '') }; items.push(last); }
  }
  return { who: who.join(' ').trim().slice(0, 4000), items: items.filter((i) => i.title).map((i) => ({ ...i, body: (i.body || i.title).slice(0, 1200) })).slice(0, 200) };
}

/* One readable file with everything in it. Each entry ends with a mark, so a change typed by hand can be told from one Kiki wrote. */
const mark = (t) => { let n = 0x811c9dc5; for (const c of t.replace(/\s+/g, ' ').trim()) { n ^= c.codePointAt(0); n = Math.imul(n, 0x01000193); } return (n >>> 0).toString(36); };
const sign = (n) => mark(`${n.kind}|${n.title}|${n.body}`); const shield = (t) => t.replace(/<!--|-->/g, '').replace(/^(\\*#)/gm, '\\$1').trim(); const unshield = (t) => t.replace(/^\\(\\*#)/gm, '$1');
export function writeAbout(notes, name) {
  const sorted = [...notes].sort((a, b) => a.title.localeCompare(b.title, 'en') || a.id.localeCompare(b.id)); const entry = (n) => `### ${n.title.replace(/\s+/g, ' ')}\n\n${shield(n.body)}\n\n<!-- kiki ${n.id} ${sign({ ...n, body: unshield(shield(n.body)) })} -->\n`; const who = sorted.find((n) => n.id === WHO);
  return `# About ${name}\n\nKept by Kiki, and yours to edit. Change an entry, or add your own under a heading with three # signs, and Kiki learns it the next time it syncs.\n\n${who ? `## Who I am\n\n${entry(who)}\n` : ''}${SECTIONS.map(([k, t]) => { const list = sorted.filter((n) => n.kind === k && n.id !== WHO); return list.length ? `## ${t}\n\n${list.map(entry).join('\n')}\n` : ''; }).join('')}`.trimEnd() + '\n';
}
/** Finds what a person changed or added in that file. Entries Kiki wrote and nobody touched are left out. */
export function readAbout(text) {
  const out = []; let kind = 'fact'; let now = null; const done = () => { if (!now) return; const m = /<!-- kiki ([^\s]{1,80}) (\w+) -->/.exec(now.body); const body = unshield(now.body.replace(/<!--[\s\S]*?-->/g, '').trim()); const n = { id: m?.[1] || null, title: now.title, kind: now.kind, body }; if (body && sign(n) !== m?.[2]) out.push(n); now = null; };
  for (const line of String(text).slice(0, 2_000_000).replace(/\r\n?/g, '\n').split('\n')) { const a = /^## (.+)$/.exec(line); const b = /^### (.+)$/.exec(line); if (a) { done(); kind = SECTIONS.find(([, t]) => t.toLowerCase() === a[1].trim().toLowerCase())?.[0] || 'fact'; } else if (b) { done(); now = { title: b[1].trim().slice(0, 80), kind, body: '' }; } else if (now) now.body += `${line}\n`; }
  done(); return out;
}
