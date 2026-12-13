# Contributing to OrinIDE

Thanks for helping! The project is plain Node.js and browser JavaScript (no build step), so it is easy to hack on.

```bash
git clone https://github.com/nandandas2407-web/orin-ide.git && cd orin-ide
npm install
./start.sh            # http://127.0.0.1:3000
npm run check         # syntax-check every file
npm test              # unit + API tests
```

## Where things live
| Path | What |
|---|---|
| `backend/` | Express server, terminal, files, AI proxy, checkpoints, three.js vendor cache |
| `frontend/public/js/` | The IDE. New v1.2 modules: `providers-plus.js`, `api-plus.js`, `harness.js`, `mobile-plus.js`, `perf-plus.js`, `icons.js` |
| `frontend/public/js/beast/` | Beast Mode: `core.js` (pure logic, unit-tested), `runtime.js` (three.js), `controls.js`, `editor.js`, `copilot.js` |
| `tests/` | `node --test` suites. `core.test.mjs` covers the game logic, `server.test.mjs` boots the real server |

## Guidelines
- **No emoji in the UI.** Use the SVG set in `icons.js` (`Ico('name')`).
- Keep `beast/core.js` free of DOM and three.js so it stays testable.
- New Copilot abilities are ops in `copilot.js` (`OPS`): add the op, document it in `COPILOT_SYS`, add a test if it has pure logic.
- New game systems go in `SYSTEMS` in `beast/core.js`; the tests compile every script.
- Mobile first: check touch targets, the keyboard overlay and 390 px widths.

## Good first issues
Typed docs, more presets (racing, tower defence, puzzle), more game systems, new sky presets, translations, Docker/hosting recipes.

By contributing you agree your work is released under the MIT license.
