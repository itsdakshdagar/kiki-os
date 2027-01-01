// Copies the website into dist/ and refuses to publish if it finds anything that looks like a secret key.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'); const out = path.join(root, 'dist');
const SECRET = /sk-ant-[\w-]{20,}|nvapi-[\w-]{20,}|AIza[\w-]{30,}|GOCSPX-[\w-]{10,}|ghp_\w{20,}|-----BEGIN [A-Z ]*PRIVATE KEY/;
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => { const p = path.join(dir, e.name); return e.isDirectory() ? files(p) : [p]; });
for (const f of ['web', 'functions', 'server', 'desktop', 'android', 'scripts', 'improve'].flatMap((d) => files(path.join(root, d)))) if (!/\.(png|mp3|ico|jar|keystore|wasm|ttf)$/.test(f) && !/node_modules|improve[\\/]\.env$/.test(f) && SECRET.test(fs.readFileSync(f, 'utf8'))) { console.error(`Stopped: ${path.relative(root, f)} contains something that looks like a secret key.`); process.exit(1); }
fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(path.join(root, 'web'), out, { recursive: true });
const brand = fs.readFileSync(path.join(out, 'js/brand.js'), 'utf8'); const repo = process.env.GITHUB_REPO || '';
if (repo && !/^[\w.-]+\/[\w.-]+$/.test(repo)) { console.error('Stopped: GITHUB_REPO must look like name/repository.'); process.exit(1); }
if (repo) fs.writeFileSync(path.join(out, 'js/brand.js'), brand.replace(/repo: '[^']*'/, `repo: '${repo}'`));
const contact = (process.env.CONTACT_EMAIL || '').trim(); if (contact && !/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(contact)) { console.error('Stopped: CONTACT_EMAIL must be one email address.'); process.exit(1); }
if (contact) for (const p of ['privacy', 'terms']) { const f = path.join(out, p, 'index.html'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/<span data-contact>[^<]*<\/span>/, `<a href="mailto:${contact}">${contact}</a>`)); } else console.warn('Note: set CONTACT_EMAIL, so the privacy page says who to write to.');
if (!repo && /repo: ''/.test(brand)) console.warn('Note: set GITHUB_REPO so the download buttons work. See SETUP.md, part 3.');
console.log(`Built ${files(out).length} files into dist/`);
