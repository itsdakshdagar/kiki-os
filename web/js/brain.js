// The brain: plain Markdown notes. Kept on this device for speed and in the person's own Google Drive folder.
import { BRAND } from './brand.js';
import { googleFetch } from './api.js';

export const KINDS = ['person', 'preference', 'project', 'routine', 'fact'];
const slug = (t) => t.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'note';
const words = (t) => (t.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []).filter((w) => !STOP.has(w));
const STOP = new Set('the a an and or of to in on at is are was be it my me you your for with this that from as by do does can what who when where how please hey'.split(' '));
export const looksSecret = (t) => /\b(password|passcode|pin code|otp|cvv|api[ _-]?key|secret key)\b\s*(is|:|=)|\bsk-[\w-]{16,}|\bnvapi-[\w-]{16,}|\bAIza[\w-]{20,}|\b(?:\d[ -]?){13,19}\b/i.test(t);
export const linksIn = (body) => [...body.matchAll(/\[\[([^\]]{1,80})\]\]/g)].map((x) => slug(x[1]));

export function toMarkdown(n) { return `---\ntitle: ${JSON.stringify(n.title)}\nkind: ${n.kind}\nupdated: ${n.updated}\n---\n\n${n.body}\n`; }
export function fromMarkdown(id, text) {
  const x = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text); const head = Object.fromEntries((x?.[1] || '').split(/\r?\n/).map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
  let title = head.title || id; try { title = JSON.parse(title); } catch { /* plain title, typed by hand */ }
  return { id, title: String(title).slice(0, 80), kind: KINDS.includes(head.kind) ? head.kind : 'fact', body: (x ? x[2] : text).trim().slice(0, 20_000), updated: head.updated || new Date().toISOString() };
}

const DRIVE = 'https://www.googleapis.com/drive/v3/files'; const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
class Drive {
  async folder() {
    if (this.id) return this.id;
    const q = encodeURIComponent(`name='${BRAND.folder.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const found = (await (await googleFetch(`${DRIVE}?q=${q}&fields=files(id)&orderBy=createdTime`)).json()).files[0];
    this.id = found?.id || (await (await googleFetch(`${DRIVE}?fields=id`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: BRAND.folder, mimeType: 'application/vnd.google-apps.folder' }) })).json()).id;
    return this.id;
  }
  async list() {
    const out = []; let page = ''; const q = encodeURIComponent(`'${await this.folder()}' in parents and trashed=false`);
    do { const r = await (await googleFetch(`${DRIVE}?q=${q}&pageSize=1000&fields=nextPageToken,files(id,name,modifiedTime)${page && `&pageToken=${encodeURIComponent(page)}`}`)).json(); out.push(...r.files); page = r.nextPageToken || ''; } while (page);
    return out;
  }
  async read(id) { return (await googleFetch(`${DRIVE}/${id}?alt=media`)).text(); }
  async write(id, name, text) {
    if (id) return (await googleFetch(`${UPLOAD}/${id}?uploadType=media&fields=id,modifiedTime`, { method: 'PATCH', headers: { 'content-type': 'text/plain; charset=utf-8' }, body: text })).json();
    const b = `b${crypto.randomUUID()}`; const meta = { name, parents: [await this.folder()], mimeType: name.endsWith('.md') ? 'text/markdown' : 'text/plain' };
    return (await googleFetch(`${UPLOAD}?uploadType=multipart&fields=id,modifiedTime`, { method: 'POST', headers: { 'content-type': `multipart/related; boundary=${b}` }, body: `--${b}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\ncontent-type: text/plain; charset=UTF-8\r\n\r\n${text}\r\n--${b}--` })).json();
  }
  trash(id) { return googleFetch(`${DRIVE}/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{"trashed":true}' }); }
}

const open = (name) => new Promise((ok, no) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const kv = (db, mode, fn) => new Promise((ok, no) => { const t = db.transaction('kv', mode); const r = fn(t.objectStore('kv')); t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); });

/** Ranks notes by how rare and how prominent the shared words are, then follows links one step. */
export function rank(all, query, limit, linkedTo = () => null) {
  const q = [...new Set(words(query))]; if (!q.length || !all.length) return [];
  const docs = all.map((n) => ({ n, t: words(n.title), b: words(n.body) })); const hit = (list, w) => list.filter((x) => x === w || (w.length > 3 && x.startsWith(w)) || (x.length > 3 && w.startsWith(x))).length;
  const idf = q.map((w) => Math.log(1 + all.length / (1 + docs.filter((d) => hit(d.t, w) || hit(d.b, w)).length)));
  const scored = docs.map((d) => ({ n: d.n, s: q.reduce((s, w, i) => { const b = hit(d.b, w); return s + idf[i] * (hit(d.t, w) * 3 + (b * 2.2) / (b + 1.2 + d.b.length / 120)); }, 0) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, limit);
  const out = scored.map((x) => x.n); for (const n of scored.slice(0, 2).map((x) => x.n)) for (const l of linksIn(n.body)) { const linked = linkedTo(l); if (linked && !out.includes(linked) && out.length < limit + 2) out.push(linked); } return out;
}

export class Brain extends EventTarget {
  constructor() { super(); this.notes = new Map(); this.settings = {}; this.files = {}; this.status = 'device'; }
  /** Loads what this device already knows. Call sync() afterwards to catch up with Drive. */
  async open(user) {
    this.db = await open(`brain-${user.id}`); const saved = await kv(this.db, 'readonly', (s) => s.get('all'));
    if (saved) { this.notes = new Map(saved.notes.map((n) => [n.id, n])); this.settings = saved.settings || {}; this.files = saved.files || {}; this.dirty = new Set(saved.dirty || []); this.gone = new Set(saved.gone || []); this.examples = saved.examples || []; }
    this.dirty ||= new Set(); this.gone ||= new Set(); this.examples ||= [];
    this.drive = new Drive(); this.changed();
  }
  changed() { this.dispatchEvent(new Event('change')); }
  persist() { return kv(this.db, 'readwrite', (s) => s.put({ notes: [...this.notes.values()], settings: this.settings, files: this.files, dirty: [...this.dirty], gone: [...this.gone], examples: this.examples }, 'all')); }
  later() { clearTimeout(this.timer); if (this.drive) this.timer = setTimeout(() => this.sync(), 1200); }
  /** Two-way sync. A change made here that has not been uploaded yet wins; otherwise Drive wins. */
  async sync() {
    if (!this.drive) return; if (this.syncing) { this.again = true; return this.syncing; }
    this.syncing = (async () => {
      this.status = 'syncing'; this.changed();
      try {
        const remote = await this.drive.list(); const byName = new Map(remote.map((f) => [f.name, f]));
        for (const id of [...this.gone]) { const f = byName.get(`${id}.md`); if (f) { await this.drive.trash(f.id); byName.delete(f.name); } this.gone.delete(id); delete this.files[`${id}.md`]; }
        const pull = [...byName.values()].filter((f) => (f.name.endsWith('.md') || f.name === 'settings.json') && !this.dirty.has(f.name) && this.files[f.name]?.at !== f.modifiedTime);
        for (let i = 0; i < pull.length; i += 8) await Promise.all(pull.slice(i, i + 8).map(async (f) => {
          const text = await this.drive.read(f.id);
          if (f.name === 'settings.json') { try { this.settings = JSON.parse(text); } catch { /* keep ours if the file was damaged */ } } else { const id = f.name.slice(0, -3); this.notes.set(id, fromMarkdown(id, text)); }
          this.files[f.name] = { id: f.id, at: f.modifiedTime };
        }));
        for (const name of Object.keys(this.files)) if (!byName.has(name) && !this.dirty.has(name)) { if (name.endsWith('.md')) this.notes.delete(name.slice(0, -3)); delete this.files[name]; }
        for (const name of [...this.dirty]) {
          const text = name === 'settings.json' ? JSON.stringify(this.settings, null, 2) : name === 'examples.jsonl' ? this.examples.map((e) => JSON.stringify(e)).join('\n') : this.notes.has(name.slice(0, -3)) ? toMarkdown(this.notes.get(name.slice(0, -3))) : null;
          this.dirty.delete(name); if (text === null) continue;
          try { const f = await this.drive.write(byName.get(name)?.id, name, text); this.files[name] = { id: f.id, at: f.modifiedTime }; } catch (e) { this.dirty.add(name); throw e; }
        }
        this.status = 'drive'; this.error = null;
      } catch (e) { this.status = 'waiting'; this.error = e.message; }
      await this.persist(); this.changed();
    })();
    await this.syncing; this.syncing = null; if (this.again) { this.again = false; return this.sync(); }
  }
  async setSetting(patch) { Object.assign(this.settings, patch); this.dirty.add('settings.json'); await this.persist(); this.changed(); this.later(); }
  async save({ id, title, kind = 'fact', body }) {
    title = String(title).trim().slice(0, 80); body = String(body).trim().slice(0, 20_000);
    if (!title || !body) throw new Error('A note needs a title and some text.'); if (looksSecret(body) || looksSecret(title)) throw new Error('This looks like a password, card number or key, so it was not saved.');
    const key = id || slug(title); const note = { id: key, title, kind: KINDS.includes(kind) ? kind : 'fact', body, updated: new Date().toISOString() };
    this.notes.set(key, note); this.gone.delete(key); this.dirty.add(`${key}.md`); await this.persist(); this.changed(); this.later(); return note;
  }
  async remove(id) { this.notes.delete(id); this.dirty.delete(`${id}.md`); this.gone.add(id); await this.persist(); this.changed(); this.later(); }
  async keepExample(input, output, mode) { this.examples.push({ messages: [{ role: 'user', content: input }, { role: 'assistant', content: output }], mode, at: new Date().toISOString() }); this.dirty.add('examples.jsonl'); await this.persist(); this.later(); }
  /** One rule learned from a correction. The newest 40 are kept. */
  async addLesson(text, from) { const l = { id: `l${Date.now().toString(36)}`, text: String(text).slice(0, 240), from: String(from || '').slice(0, 200), at: new Date().toISOString() }; const old = (this.settings.lessons || []).filter((o) => o.text.toLowerCase() !== l.text.toLowerCase()); await this.setSetting({ lessons: [...old, l].slice(-40) }); return l; }
  async dropLesson(id) { await this.setSetting({ lessons: (this.settings.lessons || []).filter((l) => l.id !== id) }); }
  async wipe() { delete this.settings.lessons; delete this.settings.playbook; delete this.settings.playbooks; for (const id of [...this.notes.keys()]) this.gone.add(id); this.notes.clear(); this.examples = []; this.dirty.clear(); this.dirty.add('settings.json'); if (this.files['examples.jsonl'] || this.drive) this.dirty.add('examples.jsonl'); await this.persist(); this.changed(); await this.sync(); }
  search(query, limit = 6) { return rank([...this.notes.values()], query, limit, (id) => this.notes.get(id)); }
  people(name) { const q = words(name); return [...this.notes.values()].filter((n) => n.kind === 'person' && q.every((w) => words(`${n.title} ${n.body}`).some((x) => x.startsWith(w)))); }
}
