// Companies, departments, the shared brain and tools. Every rule about who may do what lives here, on the server.
import { check, HttpError, isListed } from './http.js';
import { randomToken } from './crypto.js';

const PUBLIC_MAIL = /^(gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|icloud|me|mac|proton|protonmail|pm|aol|zoho|zohomail|rediffmail|yandex|gmx|mail|tutanota|tuta|fastmail|hey|duck|web|t-online|freenet|qq|163|126|sina|sohu|naver|daum|hanmail|comcast|verizon|att|sbcglobal|bellsouth|cox|charter|btinternet|sky|orange|wanadoo|free|laposte|sfr|libero|virgilio|seznam|wp|onet|interia|o2|abv|ukr|rambler|bk|inbox|list|uol|bol|terra|sify|indiatimes|in|mailinator|yopmail|guerrillamail|simplelogin|posteo|mailbox|hushmail|runbox)\.[a-z.]+$/;
export const domainOf = (email) => email.toLowerCase().split('@')[1];
export const isWork = (email) => !PUBLIC_MAIL.test(domainOf(email));
export const LEVELS = ['management', 'head', 'executive', 'associate'];
const id = () => randomToken(12); const now = () => Date.now(); const DAY = 86400_000;
const no = (why, status = 403) => { throw new HttpError(status, why); };

const TABLES = [
  'CREATE TABLE IF NOT EXISTS spaces (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, domain TEXT UNIQUE, owner TEXT UNIQUE, created INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS departments (id TEXT PRIMARY KEY, space TEXT NOT NULL, name TEXT NOT NULL, UNIQUE(space, name))',
  "CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, space TEXT NOT NULL, email TEXT NOT NULL, name TEXT NOT NULL, handle TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', dept TEXT, level TEXT NOT NULL, status TEXT NOT NULL, sub TEXT, UNIQUE(space, email))",
  'CREATE INDEX IF NOT EXISTS members_email ON members(email)',
  'CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, space TEXT NOT NULL, dept TEXT, title TEXT NOT NULL, body TEXT NOT NULL, hidden INTEGER NOT NULL, status TEXT NOT NULL, by TEXT NOT NULL, updated INTEGER NOT NULL, rev TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS notes_space ON notes(space, status, updated)',
  "CREATE TABLE IF NOT EXISTS asks (id TEXT PRIMARY KEY, space TEXT NOT NULL, note TEXT NOT NULL, by TEXT NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL, until INTEGER NOT NULL DEFAULT 0, decided TEXT, at INTEGER NOT NULL, UNIQUE(note, by))",
  "CREATE TABLE IF NOT EXISTS tools (id TEXT PRIMARY KEY, space TEXT NOT NULL, name TEXT NOT NULL, purpose TEXT NOT NULL, html TEXT NOT NULL DEFAULT '', link TEXT NOT NULL DEFAULT '', depts TEXT NOT NULL, by TEXT NOT NULL, updated INTEGER NOT NULL, rev TEXT NOT NULL, editor TEXT)",
  'CREATE TABLE IF NOT EXISTS seen (tool TEXT NOT NULL, member TEXT NOT NULL, rev TEXT NOT NULL, PRIMARY KEY (tool, member))',
  'CREATE INDEX IF NOT EXISTS tools_space ON tools(space)',
  'CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, tool TEXT NOT NULL, coll TEXT NOT NULL, body TEXT NOT NULL, aud TEXT, open INTEGER NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS items_tool ON items(tool, coll, at)',
];
const made = new WeakSet();
export async function database(env) {
  if (!env.DB) no('Teams and tools need a database. Follow SETUP.md, part 3.', 503);
  if (!made.has(env.DB)) { await env.DB.batch(TABLES.map((t) => env.DB.prepare(t))); made.add(env.DB); }
  const q = (sql, ...v) => env.DB.prepare(sql).bind(...v);
  return { one: (...a) => q(...a).first(), all: async (...a) => (await q(...a).all()).results, run: async (...a) => (await q(...a).run()).meta, batch: (list) => env.DB.batch(list.map((a) => q(...a))) };
}
/** Someone a company has added may sign in even when their address is not on the site's own list. Their own personal space does not count. */
export async function isInvited(env, email) {
  if (!env.DB) return false; const db = await database(env);
  return Boolean(await db.one("SELECT 1 AS yes FROM members m JOIN spaces s ON s.id = m.space WHERE m.email = ?1 AND m.status IN ('active','invited') AND s.kind = 'company'", email.toLowerCase()));
}

const T = (max, min = 1) => ({ type: 'string', max, min }); const ID = { type: 'string', pattern: /^[\w-]{16}$/ }; const DEPT = { type: 'string', pattern: /^([\w-]{16})?$/, max: 16 }; const FLAG = { type: 'boolean' }; const opt = (s) => ({ ...s, optional: true });
const EMAIL = { type: 'string', max: 254, pattern: /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-zA-Z]{2,}$/ }; const COLL = { type: 'string', pattern: /^[\w-]{1,40}$/ };
export const SHAPES = {
  get: {}, personal: {}, join: {}, leave: {}, accept: { space: ID, yes: FLAG },
  setup: { name: T(80), departments: { type: 'array', max: 20, items: T(40) } },
  'member.save': { email: EMAIL, name: T(60), level: { enum: LEVELS }, dept: DEPT }, 'member.remove': { id: ID },
  'dept.save': { id: opt(ID), name: T(40) }, 'dept.remove': { id: ID }, 'profile.save': { name: T(60), handle: { type: 'string', pattern: /^[a-z0-9._]{0,24}$/ }, title: T(60, 0) },
  'note.save': { id: opt(ID), dept: DEPT, title: T(80), body: T(20000), hidden: FLAG }, 'note.remove': { id: ID }, 'note.decide': { id: ID, yes: FLAG, rev: ID },
  ask: { note: ID, reason: T(400) }, 'ask.decide': { id: ID, yes: FLAG, days: { type: 'number', min: 0, max: 365 } }, 'ask.end': { id: ID },
  'tool.save': { id: opt(ID), name: T(60), purpose: T(200), html: opt(T(400_000, 0)), link: opt(T(500, 0)), depts: { type: 'array', max: 40, items: ID } }, 'tool.remove': { id: ID }, 'tool.source': { id: ID }, 'tool.open': { id: ID, rev: ID },
  'data.list': { tool: ID, coll: COLL, after: opt({ type: 'number', min: 0, max: 9e15 }) }, 'data.add': { tool: ID, coll: COLL, value: { type: 'json', max: 8000 }, to: opt({ type: 'string', pattern: /^(person|department):[\w-]{16}$/ }), shared: opt(FLAG) },
  'data.update': { tool: ID, id: ID, value: { type: 'json', max: 8000 } }, 'data.remove': { tool: ID, id: ID }, 'data.names': { tool: ID },
};
// Other companies' products. A tool here should be the team's own, so these are turned away with a reason.
const OUTSIDE = /(^|\.)(slack|discord|clickup|notion|asana|trello|monday|hubspot|salesforce|zoho|atlassian|airtable|canva|figma|apollo|whatsapp|telegram|zoom|teams\.microsoft)\.(com|io|so|org|us)$/;
function ownLink(v) {
  let u; try { u = new URL(v); } catch { no('That is not a web address.', 400); }
  if (u.protocol !== 'https:' || u.username || u.password) no('Use an https address.', 400);
  if (OUTSIDE.test(u.hostname)) no('That is another company\'s product. Describe what you need instead, and make your own version of it.', 400); return u.href;
}
const boss = (me) => me.level === 'management'; const leads = (me, dept) => boss(me) || (me.level === 'head' && Boolean(dept) && me.dept === dept);
const canUse = (tool, me) => { const d = JSON.parse(tool.depts); return tool.space === me.space && (boss(me) || !d.length || d.includes(me.dept)); };

export async function currentMember(db, user) {
  const email = user.email.toLowerCase();
  const rows = (await db.all("SELECT m.*, s.kind, s.name AS company, s.domain FROM members m JOIN spaces s ON s.id = m.space WHERE m.email = ?1 ORDER BY s.kind = 'company' DESC", email)).filter((r) => !r.sub || r.sub === user.sub); // a reused address on a new Google account gets nothing
  const me = rows.find((r) => r.status === 'active') || null; if (me && !me.sub) await db.run('UPDATE members SET sub = ?1 WHERE id = ?2 AND sub IS NULL', user.sub, me.id); return { me, rows };
}
export async function toolFor(db, user, toolId) {
  const { me } = await currentMember(db, user); if (!me) no('Join or set up a workspace first.');
  const tool = await db.one('SELECT * FROM tools WHERE id = ?1', toolId); if (!tool || !canUse(tool, me)) no('That tool is not available to you.', 404); return { me, tool };
}

const OPS = {
  async setup(a, { db, user, me, env }) {
    const email = user.email.toLowerCase(); const domain = domainOf(email); if (!isWork(email)) no('Use your work address to set up a company.', 400); if (me?.kind === 'company') no('You already belong to a company.', 409);
    if (!isListed(env, email) && !(env.OPEN_SIGNUP === 'true' && user.hd === domain)) no(env.OPEN_SIGNUP === 'true' ? 'Google does not manage this address for a company, so it cannot set one up. Ask whoever runs this site to add you.' : 'Ask whoever runs this site to add your address before you set up a company.');
    const space = id(); const names = [...new Set(a.departments.map((d) => d.trim()).filter(Boolean))];
    try { await db.run("INSERT INTO spaces (id, kind, name, domain, created) VALUES (?1, 'company', ?2, ?3, ?4)", space, a.name.trim(), domain, now()); } catch { no('Your company was already set up by someone else. Ask to join it.', 409); }
    await db.batch([["INSERT INTO members (id, space, email, name, level, status) VALUES (?1, ?2, ?3, ?4, 'management', 'active')", id(), space, email, user.name], ...names.map((n) => ['INSERT INTO departments (id, space, name) VALUES (?1, ?2, ?3)', id(), space, n])]);
  },
  async personal(_, { db, user, me }) {
    if (me) return; const email = user.email.toLowerCase(); await db.run("INSERT INTO spaces (id, kind, name, owner, created) VALUES (?1, 'personal', 'Personal', ?2, ?3) ON CONFLICT(owner) DO NOTHING", id(), email, now());
    const s = await db.one('SELECT id FROM spaces WHERE owner = ?1', email); await db.run("INSERT INTO members (id, space, email, name, level, status) VALUES (?1, ?2, ?3, ?4, 'management', 'active') ON CONFLICT(space, email) DO NOTHING", id(), s.id, email, user.name);
  },
  async join(_, { db, user, me }) {
    if (me?.kind === 'company') no('You already belong to a company.', 409); const email = user.email.toLowerCase(); const s = isWork(email) && await db.one('SELECT id FROM spaces WHERE domain = ?1', domainOf(email)); if (!s) no('Your company is not set up yet.', 404);
    await db.run("INSERT INTO members (id, space, email, name, level, status) VALUES (?1, ?2, ?3, ?4, 'associate', 'pending') ON CONFLICT(space, email) DO NOTHING", id(), s.id, email, user.name);
  },
  async accept(a, { db, rows, me }) { const r = rows.find((x) => x.space === a.space && x.status === 'invited'); if (!r) no('That invitation has ended.', 404); if (a.yes && me?.kind === 'company') no('Leave your current company first.', 409); await (a.yes ? db.run("UPDATE members SET status = 'active' WHERE id = ?1", r.id) : db.run('DELETE FROM members WHERE id = ?1', r.id)); },
  async leave(_, { db, me }) {
    if (me.kind !== 'company') no('You are not in a company.', 409); if (boss(me) && !await db.one("SELECT 1 AS y FROM members WHERE space = ?1 AND level = 'management' AND status = 'active' AND id != ?2", me.space, me.id)) no('You are the only manager. Make someone else a manager first.', 409);
    await db.batch([['DELETE FROM asks WHERE by = ?1 AND space = ?2', me.id, me.space], ['DELETE FROM members WHERE id = ?1', me.id]]);
  },
  async 'member.save'(a, { db, me }) {
    if (!boss(me) || me.kind !== 'company') no('Only management can change the team.'); const email = a.email.toLowerCase(); const dept = a.dept || null; if (dept && !await db.one('SELECT 1 AS y FROM departments WHERE id = ?1 AND space = ?2', dept, me.space)) no('That department does not exist.', 400);
    if (a.level !== 'management' && !dept) no('Choose a department.', 400); if (email === me.email && a.level !== 'management') no('You cannot remove your own management access. Ask another manager to do it.', 400);
    const old = await db.one('SELECT id, status FROM members WHERE space = ?1 AND email = ?2', me.space, email); const status = !old ? 'invited' : old.status === 'pending' ? 'active' : old.status;
    await db.run('INSERT INTO members (id, space, email, name, dept, level, status) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT(space, email) DO UPDATE SET name = ?4, dept = ?5, level = ?6, status = ?7', old?.id || id(), me.space, email, a.name.trim(), dept, a.level, status);
  },
  async 'member.remove'(a, { db, me }) { if (!boss(me) || me.kind !== 'company') no('Only management can change the team.'); if (a.id === me.id) no('You cannot remove yourself. Ask another manager to do it.', 400); await db.batch([['DELETE FROM asks WHERE by = ?1 AND space = ?2', a.id, me.space], ['DELETE FROM members WHERE id = ?1 AND space = ?2', a.id, me.space]]); },
  async 'dept.save'(a, { db, me }) { if (!boss(me) || me.kind !== 'company') no('Only management can change departments.'); try { if (a.id) await db.run('UPDATE departments SET name = ?1 WHERE id = ?2 AND space = ?3', a.name.trim(), a.id, me.space); else await db.run('INSERT INTO departments (id, space, name) VALUES (?1, ?2, ?3)', id(), me.space, a.name.trim()); } catch { no('There is already a department with that name.', 409); } },
  async 'dept.remove'(a, { db, me }) {
    if (!boss(me)) no('Only management can change departments.');
    for (const t of ['members', 'notes']) if (await db.one(`SELECT 1 AS y FROM ${t} WHERE dept = ?1 AND space = ?2`, a.id, me.space)) no(`Move this department's ${t === 'members' ? 'people' : 'notes'} somewhere else first.`, 409);
    if ((await db.all('SELECT depts FROM tools WHERE space = ?1', me.space)).some((t) => JSON.parse(t.depts).includes(a.id))) no('Take this department off its tools first.', 409); await db.run('DELETE FROM departments WHERE id = ?1 AND space = ?2', a.id, me.space);
  },
  async 'profile.save'(a, { db, me }) { await db.run('UPDATE members SET name = ?1, handle = ?2, title = ?3 WHERE id = ?4', a.name.trim(), a.handle, a.title.trim(), me.id); },
  async 'note.save'(a, { db, me }) {
    const dept = a.dept || null; if (me.kind !== 'company') no('The shared brain is for companies.'); if (dept && !await db.one('SELECT 1 AS y FROM departments WHERE id = ?1 AND space = ?2', dept, me.space)) no('That department does not exist.', 400);
    const old = a.id && await db.one('SELECT * FROM notes WHERE id = ?1 AND space = ?2', a.id, me.space); if (a.id && !old) no('That note is gone.', 404); const mine = old && old.status === 'waiting' && old.by === me.id; if (old && !mine && !leads(me, old.dept)) no('Only the head of that department can change this note.');
    if (dept && dept !== me.dept && !boss(me)) no('You can only add notes to your own department.'); const status = leads(me, dept) ? 'live' : 'waiting';
    const full = await db.one('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(body)), 0) AS size FROM notes WHERE space = ?1 AND id != ?2', me.space, old?.id || ''); if (full.n >= 2000 || full.size + a.body.length > 8e6) no('The company brain is full. Delete some old notes first.', 409);
    if (status === 'waiting' && (await db.one("SELECT COUNT(*) AS n FROM notes WHERE space = ?1 AND by = ?2 AND status = 'waiting' AND id != ?3", me.space, me.id, old?.id || '')).n >= 10) no('You already have 10 notes waiting. Your department head needs to look at those first.', 409);
    await db.run('INSERT INTO notes (id, space, dept, title, body, hidden, status, by, updated, rev) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10) ON CONFLICT(id) DO UPDATE SET dept = ?3, title = ?4, body = ?5, hidden = ?6, status = ?7, updated = ?9, rev = ?10', old?.id || id(), me.space, dept, a.title.trim(), a.body.trim(), a.hidden ? 1 : 0, status, old?.by || me.id, now(), id());
  },
  async 'note.remove'(a, { db, me }) { const n = await db.one('SELECT * FROM notes WHERE id = ?1 AND space = ?2', a.id, me.space); if (!n) return; if (!leads(me, n.dept) && !(n.status === 'waiting' && n.by === me.id)) no('Only the head of that department can delete this note.'); await db.batch([['DELETE FROM asks WHERE note = ?1', n.id], ['DELETE FROM notes WHERE id = ?1', n.id]]); },
  async 'note.decide'(a, { db, me }) { const n = await db.one("SELECT * FROM notes WHERE id = ?1 AND space = ?2 AND status = 'waiting'", a.id, me.space); if (!n || !leads(me, n.dept)) no('That note is not waiting for you.'); // only the exact text the head saw may be decided on
    const done = await db.run(a.yes ? "UPDATE notes SET status = 'live' WHERE id = ?1 AND rev = ?2 AND status = 'waiting'" : "DELETE FROM notes WHERE id = ?1 AND rev = ?2 AND status = 'waiting'", n.id, a.rev); if (!done.changes) no('This note was changed after you opened it. Read it again.', 409); },
  async ask(a, { db, me }) {
    const n = await db.one("SELECT * FROM notes WHERE id = ?1 AND space = ?2 AND status = 'live' AND hidden = 0", a.note, me.space); if (!n) no('That note cannot be requested.', 404); if (!n.dept || n.dept === me.dept || boss(me)) no('You can already read that.', 409);
    await db.run("INSERT INTO asks (id, space, note, by, reason, status, at) VALUES (?1, ?2, ?3, ?4, ?5, 'waiting', ?6) ON CONFLICT(note, by) DO UPDATE SET reason = ?5, status = 'waiting', until = 0, decided = NULL, at = ?6 WHERE status != 'yes' OR until < ?6", id(), me.space, n.id, me.id, a.reason.trim(), now());
  },
  async 'ask.decide'(a, { db, me }) { const k = await db.one("SELECT k.id, n.dept FROM asks k JOIN notes n ON n.id = k.note WHERE k.id = ?1 AND k.space = ?2 AND k.status = 'waiting'", a.id, me.space); if (!k || !leads(me, k.dept)) no('That request is not waiting for you.'); await db.run('UPDATE asks SET status = ?1, until = ?2, decided = ?3 WHERE id = ?4', a.yes ? 'yes' : 'no', a.yes ? (a.days ? now() + a.days * DAY : 9e15) : 0, me.id, k.id); },
  async 'ask.end'(a, { db, me }) { const k = await db.one('SELECT k.id, n.dept FROM asks k JOIN notes n ON n.id = k.note WHERE k.id = ?1 AND k.space = ?2', a.id, me.space); if (!k || !leads(me, k.dept)) no('Only the head of that department can do this.'); await db.run('DELETE FROM asks WHERE id = ?1', k.id); },
  async 'tool.save'(a, { db, me }) {
    const old = a.id && await db.one('SELECT * FROM tools WHERE id = ?1 AND space = ?2', a.id, me.space); if (a.id && !old) no('That tool is gone.', 404); const reach = (d) => boss(me) || (me.level === 'head' && d.length === 1 && d[0] === me.dept);
    if (!reach(a.depts) || (old && !reach(JSON.parse(old.depts)))) no(me.level === 'head' ? 'You can add tools for your own department only.' : 'Only management and department heads can add tools.');
    const have = new Set((await db.all('SELECT id FROM departments WHERE space = ?1', me.space)).map((d) => d.id)); if (a.depts.some((d) => !have.has(d))) no('That department does not exist.', 400);
    const html = a.html ?? old?.html ?? ''; const link = a.link ? ownLink(a.link) : a.link === '' ? '' : old?.link ?? ''; if (Boolean(html) === Boolean(link)) no('Add either a tool file or a link to a tool you made.', 400); if (!old && (await db.one('SELECT COUNT(*) AS n FROM tools WHERE space = ?1', me.space)).n >= 100) no('This workspace already has 100 tools.', 409);
    const swapped = old && (html !== old.html || link !== old.link); const rev = !old || swapped ? id() : old.rev; // a changed tool is announced to each person before it runs again
    const key = old?.id || id(); await db.run('INSERT INTO tools (id, space, name, purpose, html, link, depts, by, updated, rev, editor) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11) ON CONFLICT(id) DO UPDATE SET name = ?3, purpose = ?4, html = ?5, link = ?6, depts = ?7, updated = ?9, rev = ?10, editor = ?11', key, me.space, a.name.trim(), a.purpose.trim(), html, link, JSON.stringify([...new Set(a.depts)]), old?.by || me.id, now(), rev, swapped ? me.id : old?.editor || null); if (swapped) await saw(db, key, me, rev); return { id: key };
  },
  async 'tool.open'(a, { db, user }) { const { me, tool } = await toolFor(db, user, a.id); if (tool.rev !== a.rev) no('This tool was changed again just now. Open it once more.', 409); await saw(db, tool.id, me, tool.rev); },
  async 'tool.remove'(a, { db, me }) { const t = await db.one('SELECT * FROM tools WHERE id = ?1 AND space = ?2', a.id, me.space); if (!t) return; const d = JSON.parse(t.depts); if (!boss(me) && !(me.level === 'head' && d.length === 1 && d[0] === me.dept)) no('Only management can remove this tool.'); await db.batch([['DELETE FROM items WHERE tool = ?1', t.id], ['DELETE FROM seen WHERE tool = ?1', t.id], ['DELETE FROM tools WHERE id = ?1', t.id]]); },
  async 'tool.source'(a, { db, user }) { const { me, tool } = await toolFor(db, user, a.id); if (!boss(me) && me.level !== 'head') no('Only management and heads can see how a tool is made.'); return { html: tool.html }; },
  async 'data.list'(a, { db, user }) { const { me } = await toolFor(db, user, a.tool); const rows = await db.all("SELECT i.id, i.body, i.aud, i.open, i.by, i.at, m.name FROM items i LEFT JOIN members m ON m.id = i.by WHERE i.tool = ?1 AND i.coll = ?2 AND i.at > ?3 AND (i.aud IS NULL OR i.by = ?4 OR i.aud = ?5 OR i.aud = ?6) ORDER BY i.at DESC LIMIT 500", a.tool, a.coll, a.after || 0, me.id, `person:${me.id}`, `department:${me.dept || '-'}`); return { items: rows.reverse().map((r) => ({ id: r.id, value: JSON.parse(r.body), by: r.by, name: r.name || 'Former member', to: r.aud, at: r.at, mine: r.by === me.id })) }; },
  async 'data.names'(a, { db, user }) { const { me } = await toolFor(db, user, a.tool); return { names: (await db.all('SELECT DISTINCT coll FROM items WHERE tool = ?1 AND (aud IS NULL OR by = ?2 OR aud = ?3 OR aud = ?4) LIMIT 50', a.tool, me.id, `person:${me.id}`, `department:${me.dept || '-'}`)).map((r) => r.coll) }; },
  async 'data.add'(a, { db, user }) {
    const { me } = await toolFor(db, user, a.tool); if (a.to) { const [kind, who] = a.to.split(':'); if (!await db.one(`SELECT 1 AS y FROM ${kind === 'person' ? 'members' : 'departments'} WHERE id = ?1 AND space = ?2`, who, me.space)) no('There is nobody like that here.', 400); }
    if ((await db.one('SELECT COUNT(*) AS n FROM items WHERE tool = ?1', a.tool)).n >= 20000) no('This tool is full. Delete some old entries first.', 409);
    const key = id(); await db.run('INSERT INTO items (id, tool, coll, body, aud, open, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)', key, a.tool, a.coll, JSON.stringify(a.value ?? null), a.to || null, a.shared ? 1 : 0, me.id, now()); return { id: key };
  },
  async 'data.update'(a, { db, user }) { const { me } = await toolFor(db, user, a.tool); const i = await item(db, a, me); await db.run('UPDATE items SET body = ?1, at = ?2 WHERE id = ?3', JSON.stringify(a.value ?? null), now(), i.id); },
  async 'data.remove'(a, { db, user }) { const { me } = await toolFor(db, user, a.tool); const i = await item(db, a, me); await db.run('DELETE FROM items WHERE id = ?1', i.id); },
};
const saw = (db, tool, me, rev) => db.run('INSERT INTO seen (tool, member, rev) VALUES (?1, ?2, ?3) ON CONFLICT(tool, member) DO UPDATE SET rev = ?3', tool, me.id, rev);
async function item(db, a, me) {
  const i = await db.one('SELECT * FROM items WHERE id = ?1 AND tool = ?2', a.id, a.tool); const sees = i && (!i.aud || i.by === me.id || i.aud === `person:${me.id}` || i.aud === `department:${me.dept || '-'}`);
  if (!sees) no('That entry is gone.', 404); if (i.by !== me.id && !i.open && !boss(me)) no('Only the person who added this can change it.'); return i;
}

/** What one person may see. Locked notes carry a title only, never their text. */
async function view(db, user) {
  const { me, rows } = await currentMember(db, user); const email = user.email.toLowerCase(); const work = isWork(email); const invites = rows.filter((r) => r.status === 'invited').map((r) => ({ space: r.space, company: r.company, domain: r.domain }));
  const base = { domain: domainOf(email), invites, state: 'ready' };
  if (me?.kind !== 'company' && work) { const s = await db.one('SELECT name FROM spaces WHERE domain = ?1', domainOf(email)); base.found = s?.name || null; base.waiting = rows.some((r) => r.status === 'pending'); }
  if (!me) return { ...base, state: work ? (base.found ? 'join' : 'new') : 'personal' };
  const lead = (d) => leads(me, d); const [departments, people, live, waiting, asks, tools, seen] = await Promise.all([
    db.all('SELECT id, name FROM departments WHERE space = ?1 ORDER BY name', me.space), db.all('SELECT id, name, handle, title, email, dept, level, status FROM members WHERE space = ?1 ORDER BY name', me.space),
    db.all("SELECT * FROM notes WHERE space = ?1 AND status = 'live' ORDER BY updated DESC LIMIT 2000", me.space), // waiting notes are counted apart, so nobody can push the real ones out
    db.all("SELECT * FROM notes WHERE space = ?1 AND status = 'waiting' AND (by = ?2 OR ?3 = 1 OR (?4 != '' AND dept = ?4)) ORDER BY updated DESC LIMIT 200", me.space, me.id, boss(me) ? 1 : 0, me.level === 'head' ? me.dept || '' : ''), db.all('SELECT * FROM asks WHERE space = ?1', me.space), db.all("SELECT id, space, name, purpose, link, depts, by, updated, rev, editor FROM tools WHERE space = ?1 ORDER BY name", me.space), db.all('SELECT tool, rev FROM seen WHERE member = ?1', me.id)]);
  const notes = [...waiting, ...live]; const opened = new Map(seen.map((s) => [s.tool, s.rev]));
  const granted = new Map(asks.filter((k) => k.by === me.id).map((k) => [k.note, k.status === 'yes' && k.until < now() ? 'ended' : k.status])); const byId = new Map(notes.map((n) => [n.id, n])); const name = new Map(people.map((p) => [p.id, p.name]));
  return {
    ...base, me: { id: me.id, name: me.name, handle: me.handle, title: me.title, email: me.email, dept: me.dept, level: me.level }, space: { id: me.space, kind: me.kind, name: me.company, domain: me.domain }, departments,
    people: people.filter((p) => boss(me) || p.status === 'active').map((p) => (boss(me) || p.id === me.id ? p : { id: p.id, name: p.name, handle: p.handle, title: p.title, dept: p.dept, level: p.level, status: p.status })),
    notes: notes.flatMap((n) => {
      const head = { id: n.id, dept: n.dept, title: n.title, updated: n.updated, by: name.get(n.by) || 'Former member' }; const own = n.by === me.id;
      if (n.status === 'waiting') return own || lead(n.dept) ? [{ ...head, body: n.body, waiting: true, edit: true, rev: n.rev }] : [];
      if (!n.dept || n.dept === me.dept || boss(me) || granted.get(n.id) === 'yes') return [{ ...head, body: n.body, hidden: Boolean(n.hidden), edit: lead(n.dept) }]; return n.hidden ? [] : [{ ...head, locked: true, asked: granted.get(n.id) || null }];
    }),
    asks: asks.filter((k) => lead(byId.get(k.note)?.dept) && byId.has(k.note) && (k.status === 'waiting' || (k.status === 'yes' && k.until > now()))).map((k) => ({ id: k.id, note: byId.get(k.note).title, dept: byId.get(k.note).dept, by: name.get(k.by) || 'Former member', from: people.find((p) => p.id === k.by)?.dept || null, reason: k.reason, status: k.status, until: k.until })),
    tools: tools.filter((t) => canUse(t, me)).map((t) => { const d = JSON.parse(t.depts); return { id: t.id, name: t.name, purpose: t.purpose, link: t.link, depts: d, updated: t.updated, rev: t.rev, by: name.get(t.by) || 'Former member', changed: t.editor && opened.get(t.id) !== t.rev ? name.get(t.editor) || 'Former member' : null, edit: boss(me) || (me.level === 'head' && d.length === 1 && d[0] === me.dept) }; }),
  };
}
const OPEN = new Set(['get', 'setup', 'personal', 'join', 'accept']);
export async function handle(env, user, body) {
  const op = typeof body?.op === 'string' && Object.hasOwn(SHAPES, body.op) ? body.op : no('Unknown request.', 400); const { op: _, ...args } = body; check(args, { type: 'object', fields: SHAPES[op] });
  const db = await database(env); const { me, rows } = await currentMember(db, user); if (!OPEN.has(op) && !me) no('Join or set up a workspace first.');
  if (op === 'get') return view(db, user); const out = await OPS[op](args, { db, user, me, rows, env }); return op.startsWith('data.') || op === 'tool.source' ? out || { ok: true } : { ...(await view(db, user)), saved: out?.id };
}
