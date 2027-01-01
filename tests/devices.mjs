// Opens the website and the app in the browser engines that phones and computers use, and stops the build if a page breaks.
// Used by GitHub: npm install --no-save playwright && npx playwright install --with-deps webkit chromium firefox
import fs from 'node:fs'; import { spawn } from 'node:child_process'; import { webkit, chromium, firefox, devices } from 'playwright';
const base = process.env.TEST_URL || 'http://localhost:8788'; const dir = 'test-photos'; fs.mkdirSync(dir, { recursive: true });
const server = process.env.TEST_URL ? null : spawn(process.execPath, ['scripts/dev.mjs'], { stdio: 'inherit' }); await new Promise((r) => setTimeout(r, 2500));
const LIST = [['iphone', webkit, devices['iPhone 15']], ['iphone-small', webkit, devices['iPhone SE']], ['ipad', webkit, devices['iPad Pro 11']], ['mac-safari', webkit, { viewport: { width: 1440, height: 900 } }], ['android', chromium, devices['Pixel 7']], ['chrome', chromium, { viewport: { width: 1440, height: 900 } }], ['firefox', firefox, { viewport: { width: 1280, height: 800 } }]];
let bad = 0;
await Promise.all(LIST.map(async ([name, engine, device]) => {
  const b = await engine.launch(); try {
    const p = await (await b.newContext(device)).newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
    for (const [page, path] of [['site', '/'], ['app', '/app/']]) {
      await p.goto(base + path); await p.waitForTimeout(3500); await p.screenshot({ path: `${dir}/${name}-${page}.png` });
      const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); const words = (await p.innerText('body')).trim().length;
      const ok = !errors.length && wide <= 1 && words > 20; if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, page, ok ? '' : JSON.stringify({ errors, wide, words }));
    }
  } catch (e) { bad++; console.log('FAIL', name, e.message); } finally { await b.close(); }
}));
server?.kill(); process.exit(bad ? 1 : 0);
