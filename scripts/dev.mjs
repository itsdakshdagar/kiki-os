// Local server: serves web/ and runs the functions/ folder the same way Cloudflare Pages does. Used for testing.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };
export function readEnv(file = path.join(root, '.env')) { if (!fs.existsSync(file)) return {}; return Object.fromEntries(fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')]; })); }
export async function runFunction(request, env) {
  const name = new URL(request.url).pathname.replace(/^\/+|\/+$/g, ''); let file = path.join(root, 'functions', `${name}.js`); let params = {};
  const mw = await import(pathToFileURL(path.join(root, 'functions/api/_middleware.js')));
  if (/^api\/tool\/[\w-]+$/.test(name)) { file = path.join(root, 'functions/api/tool/[id].js'); params = { id: name.split('/')[2] }; }
  const ok = /^[\w/-]+$/.test(name) && (params.id || !name.includes('_')) && fs.existsSync(file); const mod = ok ? await import(pathToFileURL(file)) : {};
  const handler = mod[`onRequest${request.method[0]}${request.method.slice(1).toLowerCase()}`] || mod.onRequest;
  return mw.onRequest({ request, env, next: async () => (handler ? handler({ request, env, params }) : new Response('Not found', { status: ok ? 405 : 404 })) });
}
/** The same rules the live site follows, read from web/_headers. A line starting with ! takes a header away before the next one is set. */
function staticHeaders(at) {
  const out = {}; let on = false; for (const l of (fs.existsSync(path.join(root, 'web/_headers')) ? fs.readFileSync(path.join(root, 'web/_headers'), 'utf8') : '').split(/\r?\n/)) {
    if (/^\S/.test(l)) { const r = l.trim(); on = r.endsWith('*') ? at.startsWith(r.slice(0, -1)) : at === r; } else if (on && l.trim().startsWith('!')) delete out[l.trim().slice(1).trim()]; else if (on && l.includes(':')) { const i = l.indexOf(':'); const k = l.slice(0, i).trim(); out[k] = out[k] ? `${out[k]}, ${l.slice(i + 1).trim()}` : l.slice(i + 1).trim(); }
  } return out;
}
export function serve(port, env) {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://localhost:${port}`);
      if (url.pathname.startsWith('/api/')) {
        const abort = new AbortController(); res.on('close', () => abort.abort());
        const body = ['GET', 'HEAD'].includes(req.method) ? undefined : req; const r = await runFunction(new Request(url, { method: req.method, headers: req.headers, body, duplex: 'half', signal: abort.signal }), env);
        const h = {}; r.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; }); const c = r.headers.getSetCookie(); if (c.length) h['set-cookie'] = c; res.writeHead(r.status, h); if (r.body) for await (const chunk of r.body) res.write(chunk); return res.end();
      }
      let p = path.normalize(path.join(root, 'web', decodeURIComponent(url.pathname))); if (!p.startsWith(path.join(root, 'web'))) { res.writeHead(403); return res.end(); }
      if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { ...staticHeaders(url.pathname), 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(p).pipe(res);
    } catch (e) { console.error(e); if (!res.headersSent) res.writeHead(500); res.end(); }
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const port = Number(process.env.PORT || 8788); const env = readEnv(); try { env.DB = (await import('./local-db.mjs')).localDatabase(path.join(root, '.local.db')); } catch { console.warn('Teams and tools need Node 24 or later here.'); } await serve(port, env); console.log(`Open http://localhost:${port}`); }
