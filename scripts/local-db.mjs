// A local stand-in for Cloudflare D1, for testing on your own computer. It speaks the small part of D1 this project uses.
import { DatabaseSync } from 'node:sqlite';
export function localDatabase(file = ':memory:') {
  const db = new DatabaseSync(file);
  const statement = (sql, values = []) => {
    const named = Object.fromEntries(values.map((v, i) => [`?${i + 1}`, v])); const args = values.length ? [named] : [];
    return { bind: (...v) => statement(sql, v), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => ({ meta: db.prepare(sql).run(...args) }), sync: () => db.prepare(sql).run(...args) };
  };
  return { prepare: (sql) => statement(sql), batch: async (list) => { db.exec('BEGIN'); try { const out = list.map((s) => s.sync()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}
