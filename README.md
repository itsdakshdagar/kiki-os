# KIKI OS

Version 1.0. One place for your AI assistant, your memory and your team, on Windows, Mac, Android and iPhone. Each person signs in with Google and brings their own AI key.

- **Set it up:** [SETUP.md](SETUP.md)
- **Security audit and limits:** [SECURITY.md](SECURITY.md)
- **Code by others:** [LICENSES.md](LICENSES.md)
- **Change the name, modes or models:** `web/js/brand.js`

| Folder | What it is |
| --- | --- |
| `web/` | Website and app screens. `web/tools/` holds the ready-made tools |
| `functions/`, `server/` | Sign-in, company data, tools and AI calls, run by Cloudflare |
| `desktop/` | Windows app (`win/`) and Mac app (`mac/`). Both use the web engine already in the system. `core.js` and `risk.js` decide what they may do |
| `android/` | Android app |
| `improve/` | The weekly self-test: `node improve/run.mjs test`. See [improve/README.md](improve/README.md) |
| `tests/` | Automatic checks: `npm test` |

| Where things are kept | Place |
| --- | --- |
| A person's own brain and settings | Their own Google Drive |
| A company's people, notes, requests, tools and tool data | Your Cloudflare D1 database |
| What went well and badly | On the person's own device. Lessons and approved versions are in their Google Drive |
| AI keys | Encrypted, in the person's own settings |

To run it on your computer you need Node 24: copy `.env.example` to `.env`, fill it in, then `npm run dev`.

## Look and type

- `web/fonts` holds Kiki's own typeface, drawn by `scripts/font.mjs`. Change a letter there and run `node scripts/font.mjs`. Nothing is licensed from anyone else.
- The world of dots, on the website and in the brain, is drawn by `web/js/world.js`. `web/js/film.js` plays the scenes on the website.
- Kiki's voice is the `kiki` line under `SOUND` in `web/js/brand.js`. Changing that line changes her voice everywhere.
- `web/js/route.js` decides which mode and AI model answers. The app and the website's table read the same rules.
- Keyboard: Ctrl or Command with K searches everything. Alt with 1 to 5 opens the places in the dock.
