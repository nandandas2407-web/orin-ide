<div align="center">

<img src="assets/banner.svg" alt="OrinIDE: agentic AI IDE and 3D game maker" width="100%">

<br>

[![Stars](https://img.shields.io/github/stars/nandandas2407-web/orin-ide?style=for-the-badge&color=9D5CFF&labelColor=08080C)](https://github.com/nandandas2407-web/orin-ide/stargazers)
[![Forks](https://img.shields.io/github/forks/nandandas2407-web/orin-ide?style=for-the-badge&color=7C3AED&labelColor=08080C)](https://github.com/nandandas2407-web/orin-ide/network/members)
[![Issues](https://img.shields.io/github/issues/nandandas2407-web/orin-ide?style=for-the-badge&color=C084FC&labelColor=08080C)](https://github.com/nandandas2407-web/orin-ide/issues)
[![License](https://img.shields.io/badge/license-MIT-C9A6FF?style=for-the-badge&labelColor=08080C)](LICENSE)
[![Version](https://img.shields.io/badge/version-1.3.0-9D5CFF?style=for-the-badge&labelColor=08080C)](CHANGELOG.md)

[![Node](https://img.shields.io/badge/node-%E2%89%A518-7C3AED?style=flat-square&logo=nodedotjs&logoColor=white&labelColor=16161E)](https://nodejs.org)
[![Works on Android](https://img.shields.io/badge/Android-Termux%20ready-9D5CFF?style=flat-square&logo=android&logoColor=white&labelColor=16161E)](#run-it)
[![Docker](https://img.shields.io/badge/Docker-ready-7C3AED?style=flat-square&logo=docker&logoColor=white&labelColor=16161E)](#run-it)
[![Open in Codespaces](https://img.shields.io/badge/Codespaces-open-9D5CFF?style=flat-square&logo=github&logoColor=white&labelColor=16161E)](https://codespaces.new/nandandas2407-web/orin-ide)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-C084FC?style=flat-square&labelColor=16161E)](CONTRIBUTING.md)
![OpenRouter](https://img.shields.io/badge/OpenRouter-free%20models-9D5CFF?style=flat-square&labelColor=16161E)
![NVIDIA NIM](https://img.shields.io/badge/NVIDIA%20NIM-Nemotron-76B900?style=flat-square&logo=nvidia&logoColor=white&labelColor=16161E)
![Groq](https://img.shields.io/badge/Groq-fast-F55036?style=flat-square&labelColor=16161E)
![Gemini](https://img.shields.io/badge/Gemini-free%20tier-4285F4?style=flat-square&logo=googlegemini&logoColor=white&labelColor=16161E)
![Ollama](https://img.shields.io/badge/Ollama-local-ffffff?style=flat-square&logo=ollama&logoColor=white&labelColor=16161E)

### Code with AI agents. Build 3D games by talking to them. All from your phone.

**OrinIDE** is a self-hosted IDE with an **agent harness** (planner, coder and reviewer on any AI provider) and **Beast Mode**, a drag-and-drop **3D game maker** with touch controls and a live AI Copilot that can build a whole game from one sentence.

[**Run it**](#run-it) &nbsp;·&nbsp; [**Beast Mode**](#beast-mode) &nbsp;·&nbsp; [**Harness**](#the-orin-harness) &nbsp;·&nbsp; [**Providers**](#providers-and-live-model-sync) &nbsp;·&nbsp; [**What's new**](#whats-new-in-v130) &nbsp;·&nbsp; [**Roadmap**](#roadmap) &nbsp;·&nbsp; [**Share**](#share-it)

<br>

<img src="assets/demo-tour.gif" alt="OrinIDE tour: harness, model picker, Beast Mode Copilot, assets, controls, lighting, mobile" width="86%">

<sub>If this saves you time, a star helps other people find it. <img src="assets/icons/spark.svg" width="14" height="14" align="top"></sub>

</div>

---

## Why OrinIDE

| | |
|---|---|
| <img src="assets/icons/bot.svg" width="18" height="18" align="top"> **Agents that actually finish** | Plan, code, run, verify, review. Failures go back to the coder automatically. Output is never left cut off in the middle of a file. |
| <img src="assets/icons/globe.svg" width="18" height="18" align="top"> **Your models, your keys** | OpenRouter (newest free models synced live), NVIDIA NIM, Groq, Gemini, Cerebras, Mistral, OpenAI, Anthropic, Ollama. Use a different one per role. |
| <img src="assets/icons/flag.svg" width="18" height="18" align="top"> **Games from a sentence** | Describe a game. The Director designs it, builds it step by step, play-tests it and fixes what breaks. |
| <img src="assets/icons/terminal.svg" width="18" height="18" align="top"> **Made for phones** | Touch editor with a symbol bar, keyboard-aware layout, bottom sheets, working ZIP import/export. Runs in Termux. |
| <img src="assets/icons/lock.svg" width="18" height="18" align="top"> **Local and private** | No account, no cloud. Binds to localhost, blocks cross-site calls. MIT licensed. |

## Run it

<a id="run-it"></a>

```bash
git clone https://github.com/nandandas2407-web/orin-ide.git
cd orin-ide
./start.sh                 # ready in about 0.1 s  →  http://127.0.0.1:3000
```

<details>
<summary><b>Other ways to run it</b> (npx, Docker, Codespaces, Termux, Windows)</summary>

### Android (Termux)

```bash
pkg update -y && pkg install -y nodejs git
npm install -g orin-ide
orin-ide
```

Then open http://127.0.0.1:3000 in Chrome. Tip: use "Add to Home screen" for a full-screen app.

<details>
<summary>Lighter install (Node and git only)</summary>

The normal install also sets up C/C++, Python, Ruby, Lua and PHP so you can run code in those languages. If you only need the IDE:

```bash
npm install -g orin-ide --ignore-scripts
orin-ide
```
</details>

<details>
<summary>Install errors like "dpkg was interrupted"?</summary>

Run `dpkg --configure -a`, then `apt --fix-broken install -y`, then try again. Install Termux from F-Droid or GitHub, not the Play Store.
</details>

| How | Command |
|---|---|
| **npx** | `npx orin-ide` |
| **Docker** | `docker compose up --build` then open http://127.0.0.1:3000 |
| **GitHub Codespaces** | click the Codespaces badge above, the port opens automatically |
| **Android (Termux)** | `pkg install -y nodejs git && git clone https://github.com/nandandas2407-web/orin-ide.git && cd orin-ide && ./start.sh` |
| **Windows / macOS / Linux** | install Node 18+, then `node backend/server.js` |

Launcher switches: `--lan` (share on your Wi-Fi), `-p 8080` (port), `--open` (open the browser), `--install` (force reinstall). Dependencies are installed only when something is missing.

Add your API key in **Settings → Providers**. OpenRouter free models work without a credit card.
</details>

---

## Screenshots

<table>
<tr>
<td width="50%"><img src="assets/screens/ide-harness.png" alt="OrinIDE with the Orin Harness panel"><br><sub><b>Orin Harness</b> next to your code: plan, tool calls, verify, review, undo</sub></td>
<td width="50%"><img src="assets/screens/model-picker.png" alt="Model picker"><br><sub><b>Any provider per role</b> with FREE and context-size badges</sub></td>
</tr>
<tr>
<td><img src="assets/screens/beast-copilot-director.png" alt="Beast Copilot and Game Director"><br><sub><b>Game Director</b> builds a whole game step by step</sub></td>
<td align="center"><img src="assets/screens/beast-controls.png" alt="Controls designer" height="420"><br><sub><b>Touch controls designer</b></sub></td>
</tr>
</table>

<details>
<summary><b>More screenshots</b> (Beast Mode panels and phone)</summary>

<table>
<tr>
<td align="center"><img src="assets/screens/beast-assets.png" alt="Assets" height="460"><br><sub>Assets: models, textures, skies, audio, ZIP packs</sub></td>
<td align="center"><img src="assets/screens/beast-inspector.png" alt="Inspector" height="460"><br><sub>Inspector: material slots, tiling, AI box</sub></td>
<td align="center"><img src="assets/screens/beast-lighting.png" alt="Lighting" height="460"><br><sub>Lighting and effects</sub></td>
</tr>
<tr>
<td align="center"><img src="assets/screens/beast-animation.png" alt="Animation" height="460"><br><sub>GLB animation mapping</sub></td>
<td align="center"><img src="assets/screens/beast-hierarchy.png" alt="Hierarchy" height="460"><br><sub>Hierarchy with Ask-AI</sub></td>
<td align="center"><img src="assets/screens/beast-floating-copilot.png" alt="Floating Copilot" height="460"><br><sub>Copilot as a floating window</sub></td>
</tr>
<tr>
<td align="center"><img src="assets/screens/mobile-beast-copilot.png" alt="Phone: Copilot" height="460"><br><sub>Phone: Copilot sheet</sub></td>
<td align="center"><img src="assets/screens/mobile-beast-controls.png" alt="Phone: controls" height="460"><br><sub>Phone: controls designer</sub></td>
<td align="center"><img src="assets/screens/mobile-editor.png" alt="Phone: touch editor" height="460"><br><sub>Phone: touch editor</sub></td>
</tr>
</table>
</details>

---

## What's new in v1.3.0

| | |
|---|---|
| <img src="assets/icons/bolt.svg" width="18" height="18" align="top"> **Beast Mode** | Unity/Godot-style 3D game maker with touch controls, drag and drop, lighting, scripts, play mode and export |
| <img src="assets/icons/spark.svg" width="18" height="18" align="top"> **Beast Copilot** | Live chat AI that operates the editor: add a joystick, make a model the player, animate it, light the scene, test and fix |
| <img src="assets/icons/flag.svg" width="18" height="18" align="top"> **Game Director** | One sentence in, a complete playable game out (design, build steps, systems, play-test, fixes) |
| <img src="assets/icons/layers.svg" width="18" height="18" align="top"> **AI in every panel** | An Ask-AI box in the Inspector, Lighting, Controls, Game, Scripts, Hierarchy and Library |
| <img src="assets/icons/image.svg" width="18" height="18" align="top"> **Import almost anything** | GLB GLTF FBX OBJ DAE STL PLY, PNG JPG WEBP TGA TIFF, HDR EXR skies, audio, ZIP packs, folders, any other file |
| <img src="assets/icons/users.svg" width="18" height="18" align="top"> **Orin Harness** | Planner, coder, reviewer on different providers, self-healing verify loop, checkpoints, `ORIN.md` memory |
| <img src="assets/icons/refresh.svg" width="18" height="18" align="top"> **Live model sync** | Newest free OpenRouter models plus NVIDIA, Groq, Gemini, Cerebras and Mistral lists |
| <img src="assets/icons/pencil.svg" width="18" height="18" align="top"> **No cut-off code** | Output limits are continued and stitched; long chats are summarised, not forgotten |
| <img src="assets/icons/terminal.svg" width="18" height="18" align="top"> **Faster everything** | Frame-batched terminal with ANSI colour, lazy images, de-duplicated API reads, 0.1 s start-up |
| <img src="assets/icons/lock.svg" width="18" height="18" align="top"> **Safer** | Loopback-only, cross-site requests blocked, hardened ZIP and vendor routes |
| <img src="assets/icons/check.svg" width="18" height="18" align="top"> **Tested** | 14 automated tests (game logic and a real-server API suite) plus CI on Node 18, 20 and 22 |

Full list: [CHANGELOG.md](CHANGELOG.md).

---

## Beast Mode

Tap the **bolt** button (or **BEAST** in the phone top bar, or `Ctrl+Shift+B`).

<img src="assets/screens/beast-copilot-director.png" alt="Game Director plan" width="82%">

### The Copilot builds with you, live

Say things like:

- "add a joystick and make the player move"
- "use my robot.glb as the player and animate it"
- "make it a neon night with glow and fog"
- "add 4 enemies that chase me and a lives counter"
- "test the game and fix any problems"

It acts through real editor actions (objects, prefabs, lighting, camera, controls, scripts, animation clips, play-tests), each one appears the moment it is written, and every turn has an **Undo**. It can run a **play-test with simulated input**, read the result and console errors, and repair its own mistakes.

### Build a whole game from one sentence

Type an idea and tap **Build full game**. The **Game Director**:

1. designs the game (genre, camera, controls, look, win and lose conditions),
2. builds it in checked steps: world, player and controls, level layout, enemies and pickups, rules, polish,
3. adds ready-made **systems** (score, lives, health, timer, win condition, enemy waves, shooter, double jump, day-night),
4. play-tests and fixes problems up to three rounds.

Power tools it uses: `scatter` (hundreds of trees, rocks, coins), `array` (lines, rings, grids), `build_arena`, `ground`, `apply_template`, `add_system`.

### Panels

| Panel | What you do |
|---|---|
| **Scene view** | Orbit with one finger, pinch to zoom, tap to select, move/rotate/scale gizmo with snapping |
| **Hierarchy / Inspector** | Rename, transform, material, textures, physics, tag, script, shadows, visibility, animation clips |
| **Library** | Shapes, game objects (player, coin, enemy, bounce pad, moving platform, checkpoint, goal, lights). Tap to add, or hold and drag onto the scene |
| **Assets** | Import models, textures, skies, audio, ZIP packs and folders. Drop a texture onto an object to apply it |
| **Lighting** | Sun, ambient, sky, fog, exposure, bloom glow, vignette, sky image, music, day cycle, presets (Day, Sunset, Night, Overcast, Neon) |
| **Controls** | Design the joystick, d-pad and buttons on a phone preview; any button name is readable in scripts |
| **Scripts** | JavaScript with templates, live syntax check, symbol bar |
| **Console** | Errors from your scripts, with an "Ask Copilot to fix" button |
| **Play / Export** | Play with real touch controls; export a standalone `game/index.html` |

**Panels are yours to arrange:** drag the splitters to resize (double-click to reset), collapse any panel, maximize the bottom dock, pop the Copilot out into a floating window, and drag the grip on phone sheets. The layout is remembered.

### Playable presets

| Preset | What it is |
|---|---|
| **Sky Islands** | Full 3D platformer: coins, patrolling enemies, bounce pads, moving platform, checkpoint, lives, goal |
| **Movement Gym** | Test arena (stairs, gaps, walls, pads). Switch camera modes live to tune the feel |
| **FPS Target Arena** | First-person shooter, 60 seconds, moving targets |
| **Endless Runner 3D** | Auto-run in three lanes, gems, speed ramps up |
| **Coin Collector** | Relaxed starter under a sunset sky |
| **Playground / Empty** | Free play, blank slate |

### Importing assets

| Kind | Formats |
|---|---|
| Models | GLB, GLTF, FBX, OBJ (+MTL), DAE, STL, PLY (animations included) |
| Textures | PNG, JPG, WEBP, TGA, TIFF, GIF: albedo, normal, roughness and glow slots with tiling |
| Sky / lighting | HDR, EXR, or a JPG/PNG panorama |
| Audio | MP3, WAV, OGG (background music or `game.sound()`) |
| Packs | **ZIP** (unpacked with folders kept), whole **folders** |
| Anything else | Stored in `game/assets/`, readable from scripts with `await game.loadText(path)` |

<details>
<summary><b>Scripting cheat sheet</b></summary>

```js
// attach to any object, or add as a global system
self.update = (dt) => { self.rotation.y += dt; };
self.onTrigger = (other, phase) => {
  if (phase === 'enter' && other.tag === 'player') { game.state.addScore(1); self.destroy(); }
};
// input.move  input.look  input.button('jump')  input.pressed('shoot')
// game.find(name)  game.findAll(tag)  game.spawn(type, {pos, color, physics, script, velocity})
// game.ui.text(id, text)  game.win(msg)  game.gameOver(msg)  game.shake(0.3)  game.settings  game.sound(path)
// self.play('Run')  self.teleport(x, y, z)  self.setColor('#ff0')  self.controller = false
```
</details>

<details>
<summary><b>Limits worth knowing</b></summary>

Physics is box-based (no mesh colliders; rotation is visual only). Draco and KTX2 compressed GLB files are not supported yet. FBX in centimetre units is auto-scaled on import. The 3D engine (three.js, about 2 MB) is downloaded once on first use and cached; `npm run vendor:three` fetches it ahead of time for fully offline use.
</details>

---

## The Orin Harness

<img src="assets/screens/harness-panel.png" alt="Orin Harness" height="420" align="right">

Open **AI Agents → Harness**.

```
 goal ─► Planner ─► Coder ◄──────────────┐
                      │ read ls grep      │ self-heal
                      │ write edit run    │ (up to 3 rounds)
                      ▼                   │
                    Verify ──── fail ─────┘
                      │ pass
                      ▼
                   Reviewer ─ issues ─► Coder fixes ─► Done  (undo any time)
```

| Switch | Effect |
|---|---|
| **Plan** | Planner writes a checklist first |
| **Self-heal** | Runs `node --check`, `py_compile`, `npm test`… and feeds failures back |
| **Review** | A second model audits the final files |
| **Checkpoint** | Snapshot before the run, one-tap undo |
| **Autonomy** | Full, ask before commands, or plan only |

Slash commands: `/plan` `/fix` `/review` `/init` (writes `ORIN.md` project memory) `/undo`.

<details>
<summary><b>How it stays reliable with free models</b></summary>

A plain-text tag protocol (`<write path="…">…</write>`) works with every model, no JSON function-calling needed. Replies cut off at the output limit are continued and stitched; an unclosed `<write>` is completed before saving. Old file bodies are replaced by "saved to disk" stubs so small-context models can run long. A safety filter blocks `sudo`, `rm -rf /`, `curl | sh`, force-push and servers that would hang the loop. Every run is logged to `.orin/runs/`.
</details>

---

## Providers and live model sync

Add keys in **Settings → Providers**, then tap **Sync latest models** (also automatic every 6 hours).

| Provider | Free? | Key |
|---|---|---|
| **OpenRouter** | free models, no card, newest first | openrouter.ai/keys |
| **NVIDIA NIM** (Nemotron, Qwen3-Coder, Kimi, DeepSeek…) | free credits | build.nvidia.com |
| **Groq** | free tier | console.groq.com/keys |
| **Google Gemini** | free tier | aistudio.google.com/apikey |
| **Cerebras**, **Mistral** | free tiers | cloud.cerebras.ai, console.mistral.ai |
| OpenAI, Anthropic, DeepSeek, Together | paid | provider dashboards |
| **Ollama** | local and free | none |

Any OpenAI-compatible endpoint can be added as a custom provider.

---

## Mobile, terminal and performance

- **Touch editor** with syntax colours, auto-indent and a symbol bar (`{ } ( ) ; Tab`), kept in sync with Monaco.
- **Keyboard-aware layout** so the editor is never hidden; bottom sheets you can resize.
- **ZIP import/export** that works on phones (raw upload, any file picker, direct download).
- **Terminal**: frame-batched output, ANSI colours, bounded history, server-side output coalescing.
- **Faster start**: about 0.1 s (the old script ran `npm install` on every launch).
- **Images and API**: lazy decoding, in-browser downscaling of big photos before upload, de-duplicated reads.
- **Motion**: spring and ease transitions, sliding sheets, native-style screen changes, reduced-motion aware.

---

## Project layout

```
backend/              Express server, terminal, files, AI proxy, checkpoints, three.js vendor cache
frontend/public/js/   The IDE (providers-plus, api-plus, harness, mobile-plus, perf-plus, icons, …)
frontend/public/js/beast/
  core.js             game logic: physics, input, scene schema, presets, systems  (pure, unit-tested)
  runtime.js          three.js scene + play mode
  controls.js         on-screen joystick / d-pad / buttons
  editor.js           the Unity/Godot-style editor
  copilot.js          live AI, Game Director, ops
tests/                node --test suites (game logic + real server)
```

Contributing is easy: no build step. See [CONTRIBUTING.md](CONTRIBUTING.md). Run `npm run check` and `npm test` before a PR.

---

## Roadmap

- [x] Agent harness with any provider per role
- [x] Beast Mode 3D editor, Copilot, Game Director
- [x] Universal asset import, texture slots, HDR skies, audio
- [x] Docker, Codespaces, CI, tests
- [ ] Mesh colliders and slopes
- [ ] Draco / KTX2 compressed models
- [ ] Visual scripting (blocks) for non-coders
- [ ] Installable PWA and Android wrapper
- [ ] More presets: racing, tower defence, puzzle
- [ ] Multiplayer prototype
- [ ] Share a game with one link

Ideas welcome in [Discussions](https://github.com/nandandas2407-web/orin-ide/discussions) or as a [feature request](https://github.com/nandandas2407-web/orin-ide/issues/new?template=feature_request.yml).

---

## Share it

Built something with Beast Mode? Post it and tag the repo. Help others find OrinIDE:

[Share on X](https://twitter.com/intent/tweet?text=OrinIDE%3A%20an%20open-source%20agentic%20AI%20IDE%20and%203D%20game%20maker%20that%20runs%20in%20your%20browser%20and%20on%20your%20phone&url=https%3A%2F%2Fgithub.com%2Fnandandas2407-web%2Forin-ide) &nbsp;·&nbsp; [Reddit](https://www.reddit.com/submit?url=https%3A%2F%2Fgithub.com%2Fnandandas2407-web%2Forin-ide&title=OrinIDE%3A%20an%20open-source%20agentic%20AI%20IDE%20and%203D%20game%20maker%20that%20runs%20in%20your%20browser%20and%20on%20your%20phone) &nbsp;·&nbsp; [LinkedIn](https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fgithub.com%2Fnandandas2407-web%2Forin-ide) &nbsp;·&nbsp; [Hacker News](https://news.ycombinator.com/submitlink?u=https%3A%2F%2Fgithub.com%2Fnandandas2407-web%2Forin-ide&t=OrinIDE%3A%20agentic%20AI%20IDE%20and%203D%20game%20maker%20for%20browser%20and%20phone)

<a href="https://star-history.com/#nandandas2407-web/orin-ide&Date"><img src="https://api.star-history.com/svg?repos=nandandas2407-web/orin-ide&type=Date&theme=dark" alt="Star history" width="520"></a>

<a href="https://github.com/nandandas2407-web/orin-ide/graphs/contributors"><img src="https://contrib.rocks/image?repo=nandandas2407-web/orin-ide" alt="Contributors"></a>

---

## Security

OrinIDE can run shell commands, so it is local-first: it binds to `127.0.0.1`, rejects cross-origin API and WebSocket calls, and allows private-network clients only with `--lan`. **Do not expose it to the internet.** Details and reporting: [SECURITY.md](SECURITY.md).

## FAQ

<details><summary><b>The agent says it has no API key</b></summary>
Each role needs a key for its own provider. Pick another model for that role or add the key under Settings → Providers.
</details>
<details><summary><b>A free model returns 404 or 429</b></summary>
Free models rotate and rate-limit. Tap Sync; OpenRouter models fall back to the free auto-router automatically.
</details>
<details><summary><b>Beast Mode says the 3D engine could not start</b></summary>
It downloads three.js once on first use. Connect to the internet and retry, or run <code>npm run vendor:three</code>. It needs a browser with WebGL.
</details>
<details><summary><b>Can I undo what an agent did?</b></summary>
Yes. Harness: Checkpoints, or the Undo button on the run summary. Beast Mode: every Copilot turn has Undo, plus the editor's own undo/redo.
</details>
<details><summary><b>Can I ship the game I made?</b></summary>
Yes. Export writes a standalone <code>game/</code> folder (HTML, runtime, scene, assets). Zip the project and host it anywhere that serves static files.
</details>

---

<div align="center">

**MIT License** · made by [Nandan Das](https://github.com/nandandas2407-web)

If OrinIDE helps you, **[star the repo](https://github.com/nandandas2407-web/orin-ide)** and tell a friend.

</div>
