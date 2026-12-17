# Changelog

## 1.3.1
### Added
- **Beast Mode**: a Unity/Godot-style 3D game maker. Scene view with gizmos, hierarchy, inspector, library with drag and drop, lighting and effects, on-screen controls designer, script editor, console, play mode and standalone export.
- **Beast Copilot**: live chat AI that operates the editor (objects, prefabs, lighting, controls, scripts, animation clips, play-tests) with per-turn undo.
- **Game Director**: designs and builds a complete game from one sentence, step by step, then play-tests and fixes it.
- **AI in every panel**: Inspector, Lighting, Controls, Game, Scripts, Hierarchy and Library each have an Ask-AI box.
- Macro ops (`scatter`, `array`, `build_arena`, `ground`, `apply_template`) and nine ready-made game **systems** (score, lives, health, timer, win condition, waves, shooter, air jump, day-night).
- Seven playable presets: Sky Islands (3D platformer), Movement Gym, FPS Target Arena, Endless Runner 3D, Coin Collector, Playground, Empty.
- **Universal asset import**: GLB, GLTF, FBX, OBJ(+MTL), DAE, STL, PLY models; PNG/JPG/WEBP/TGA/TIFF/GIF textures; HDR/EXR skies; audio; ZIP packs; folders; any other file. Albedo, normal, roughness and glow maps with tiling; image-based lighting; background music.
- Character animation: clip picker and automatic idle/walk/run/jump switching for the player.
- Resizable, collapsible panels, maximizable dock, floating Copilot window, draggable sheets on phones.
- **Orin Harness**: planner, coder and reviewer agents (any provider each) with tools, self-healing verify loop, checkpoints, `ORIN.md` memory and slash commands.
- Live model sync (newest free OpenRouter models, NVIDIA NIM, Groq, Gemini, Cerebras, Mistral) with a unified model picker.
- Conversation memory: long chats are summarised instead of forgotten.
- Purple glass theme, SVG icon set (no emoji), motion system, mobile touch editor with symbol bar.
- Social preview, demo tour, Docker, devcontainer, CI, tests, community files.

### Fixed
- Streaming parser dropped data split across network chunks (corrupted code on mobile).
- Replies cut off at the output limit are continued and stitched automatically.
- Agent mode and chat required an OpenRouter key even for other providers.
- ZIP import/export on mobile (raw upload, any file picker, no double download).
- `start.sh` ran `npm install` on every launch (now ~0.1 s start).
- Terminal grew without bound and wrote the whole session on every chunk.

### Security
- Cross-origin API and WebSocket requests are rejected; loopback-only by default; ZIP and vendor routes hardened.
