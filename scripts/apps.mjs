// Gets the computer and phone apps ready to build: gives them your website's address and the same cursor and notch the website uses.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'); const at = (...p) => path.join(root, ...p);
const config = JSON.parse(fs.readFileSync(at('desktop/config.json'), 'utf8')); const given = (process.env.SITE_URL || config.site || '').trim().replace(/\/+$/, '');
const stop = (why) => { console.error(`Stopped: ${why}`); process.exit(1); };
if (!given) stop('the apps do not know your website address. In GitHub open Settings, Secrets and variables, Actions, Variables, and add SITE_URL. See SETUP.md, part 5.');
let site; try { site = new URL(given); } catch { stop(`SITE_URL is not a web address: ${given}`); }
if (site.protocol !== 'https:' || site.port || site.username || site.pathname !== '/' || site.search || site.hash || !/^[a-z0-9.-]+$/.test(site.hostname)) stop('SITE_URL must be only the address, such as https://my-kiki.pages.dev');
fs.writeFileSync(at('desktop/config.json'), `${JSON.stringify({ ...config, site: site.origin })}\n`);
for (const f of ['cursor.js', 'notch.js']) fs.copyFileSync(at('web/js', f), at('android/app/src/main/assets', f));
for (const f of ['kiki-text.ttf', 'kiki-text-bold.ttf', 'kiki-key.ttf']) fs.copyFileSync(at('web/fonts', f), at('android/app/src/main/assets', f));
fs.writeFileSync(at('android/site.properties'), `site=${site.origin}\n`); console.log(`The apps will open ${site.origin}`);
