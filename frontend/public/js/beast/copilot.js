/* ================================================================
   BEAST COPILOT — a live chat assistant with full control of Beast Mode.
   Say "add a joystick", "make the robot the player", "animate my GLB",
   "make it night", "test the game and fix it" — it does it, live, while it talks.
   Protocol: <do>{"op":"…"}</do> actions + <script name="x.js">…</script> files,
   executed the moment each block finishes streaming. Works with any model.
   ================================================================ */
import { lenientJSON, mergeSettings, validateScene, makeObject, SKY_PRESETS, CONTROL_PRESETS, compileScript, BEAST_API_DOC, newId, aiOutputIncomplete, SYSTEMS, STARTERS, STARTER_INFO } from './core.js';

export const COPILOT_SYS = `You are BEAST COPILOT, the AI game developer built into a Unity/Godot-style 3D game editor (three.js, mobile-first).
You have FULL CONTROL of the editor. You act by emitting action blocks; the editor executes each block live the moment you finish writing it, then tells you the result. Never claim you did something unless you emitted the action.

ACTIONS — each is  <do>{"op":"…", …}</do>  (valid JSON, one op per block, as many blocks as you need)
 list_scene {}                                   -> objects, assets, controls, scripts, animation clips (use it when unsure)
 add_object {type,name,pos:[x,y,z],rot,scl,color,physics,tag,script,model,map,emissive,roughness,metalness,opacity,light:{intensity,color,distance}}
      type: box|sphere|cylinder|cone|plane|capsule|torus|model|empty|pointlight|spotlight   (model needs "model":"game/assets/x.glb")
 add_prefab {name:"Player|Coin|Enemy|Bounce pad|Moving platform|Checkpoint|Goal|Ground|Wall|Platform|Stairs|Point light|Spot light|Empty", pos:[x,y,z]}
 update_object {target, …any add_object property…}    target = object name, id, or "selected"
 delete_object {target}      duplicate_object {target}      select {target}      focus {target}
 set_lighting {preset:"Day|Sunset|Night|Overcast|Neon", sun:{az,el,intensity,color,shadows}, ambient:{intensity,color}, sky:{top,bottom}, env:{map:"game/assets/sky.hdr",background:true}, music:{file:"game/assets/theme.mp3",volume:.5}, fog:{on,color,near,far}, exposure, bloom:{on,strength,radius,threshold}, vignette}
 set_game {camera:{mode:"third|first|top|side",distance,height,fov}, player:{speed,jump,sprint}, gravity, floor:{on,y}, quality:"low|med|high"}
 add_control {type:"joystick|button|dpad", action:"move|look|jump|sprint|shoot|action|<custom>", label, key, x,y (percent of screen), size, color}
 update_control {target (id|action|label), …props}      remove_control {target}      set_controls_preset {name:"Platformer|Third person|Shooter|Runner|D-pad"}
 write_script {name:"x.js", code:"…"}   (or a <script name="x.js">…</script> block — preferred for long code)
 attach_script {target, script}     delete_script {name}
 set_animation {target, clip, map:{idle,walk,run,jump}}   -> autoplay clip and/or map clips used by the built-in player controller
 list_clips {target}
 play_test {seconds:1-8, inputs:[{t:0,hold:"move",x:0,y:1,for:2},{t:1,press:"jump"}]} -> runs the game with simulated input and reports player position, errors, HUD text
 read_console {}      list_assets {}      undo {}
 scatter {prefab|type, count≤200, area:[cx,cz,w,d], y, scl|scaleRange:[min,max], colors:[…], physics, tag, script, name, seed}   -> random placement of many objects (trees, rocks, coins, enemies…)
 array {pattern:"line|ring|grid", count|rows+cols, start:[x,y,z], step:[dx,dy,dz], center, radius, prefab|type, …props}   -> evenly spaced objects (platform staircases, coin rings, fences)
 ground {size:[w,d], color, y}     build_arena {size:[w,d], height, color, ground:true}   -> floor and enclosing walls in one action
 apply_template {name}   list_templates {}     -> start from a playable preset ("Sky Islands (3D platformer)", "Movement Gym", "FPS Target Arena", "Endless Runner 3D", "Coin Collector", "Playground", "Empty")
 add_system {name | names:[…]}   remove_system {name}   list_systems {}
      ready-made, tested game systems: score_hud, lives_respawn, health, timer, collect_all_win, wave_spawner, shooter, air_jump, day_night. PREFER these over rewriting the same logic.
 set_scene {…full scene JSON…}   (only for brand-new games; prefer small precise actions)

RECIPES (do the whole job, not half of it)
 • "add a joystick": add_control joystick action "move" (left, x≈15,y≈76). Look stick = action "look" (right). Add a jump button: add_control button action "jump" key "Space" (x≈86,y≈78). Make sure a Player object (physics "player", tag "player") exists, otherwise add_prefab Player.
 • "make the player move": the player object needs physics "player"; it is driven automatically by the "move" joystick (+WASD) and jumps on "jump". Tune with set_game player speed/jump. For custom movement write a script with self.controller = false.
 • "use my GLB as the player": update_object the model object: physics "player", tag "player", scl so it is ~1.8 units tall; then set_animation with map. Ensure controls exist.
 • Imported files (see CURRENT STATE assets): models (glb/gltf/fbx/obj/dae/stl/ply) -> add_object type model; textures -> map/normalMap/roughMap/emissiveMap + repeat (tiling) on objects; .hdr/.exr/.jpg skies -> set_lighting env.map; audio -> set_lighting music.file or game.sound(path) in scripts; other files (json/txt) -> await game.loadText(path) in scripts. You cannot import files yourself — if the needed file is missing, tell the user to import it in Library -> Assets.
 • "animate the GLB": list_clips/list_scene to see real clip names. If clips exist: set_animation {clip: idle clip, map:{idle,walk,run,jump}} — the built-in controller switches clips automatically. For objects without clips write a script (self.update with rotation/position/scale motion, or self.play('Clip') on events).
 • Enemies / pickups / platforms: use prefabs or write scripts (see API below). HUD via game.ui.text. Win/lose via game.win / game.gameOver.
 • After building something interactive, run play_test to check it works, read the result, and fix problems.

BUILDING A WHOLE GAME: work in layers — (1) ground/arena + lighting mood, (2) Player + controls + camera, (3) level layout with scatter/array/prefabs, (4) mechanics: enemies, pickups, hazards (scripts), (5) rules via add_system (score, lives/health, timer, win condition), (6) polish (glow, fog, sky, HUD text), then play_test and fix. Every game needs a way to win or lose and visible feedback.
STYLE: first 1-2 short sentences saying what you will do, then the actions, then (after results) a one-line summary. Be concise. Ask a question only if the request is truly ambiguous. Use ONLY assets listed in CURRENT STATE.
OUTPUT RULES: never use "..." or placeholders in code; scripts must be complete; always close every <do> and <script> tag.
${BEAST_API_DOC}`;

const QUERY_OPS = new Set(['list_scene', 'list_clips', 'play_test', 'read_console', 'list_assets']);
const cap = (s, n = 1800) => (String(s).length > n ? String(s).slice(0, n) + '…' : String(s));
const round = (v) => Math.round(v * 100) / 100;

export function initCopilot(X) {
  const { S, D, $, I, esc, toast } = X;
  S.chat = S.chat || { ui: [], llm: [], busy: false, ctl: null, auto: true };
  const key = () => 'beast-chat:' + S.project;

  /* ───────────── target resolution ───────────── */
  function find(target) {
    const objs = D().objects; const t = String(target ?? 'selected').trim();
    if (!t || t.toLowerCase() === 'selected') return X.selDef() || null;
    const lc = t.toLowerCase();
    return objs.find(o => o.id === t) || objs.find(o => o.name.toLowerCase() === lc) || objs.find(o => o.name.toLowerCase().includes(lc)) || objs.find(o => o.tag.toLowerCase() === lc) || null;
  }
  const names = () => D().objects.slice(0, 40).map(o => o.name).join(', ') || '(none)';
  const need = (o, t) => { if (!o) throw new Error(`No object "${t ?? 'selected'}". Objects: ${names()}`); return o; };
  const clipsOf = (d) => (X.S.game.nodes.get(d.id)?.userData.anims || []).map(a => a.name);
  const assetList = (kind) => S.assets.filter(a => !kind || a.kind === kind).map(a => a.path);

  const SKIP = new Set(['op', 'target']);
  function sanitizeProps(d, p) {
    const merged = { ...d, ...Object.fromEntries(Object.entries(p).filter(([k]) => !SKIP.has(k))) };
    if (p.pos) merged.pos = p.pos; if (p.rot) merged.rot = p.rot; if (p.scl) merged.scl = Array.isArray(p.scl) ? p.scl : (typeof p.scl === 'number' ? [p.scl, p.scl, p.scl] : d.scl);
    if (p.rotDeg) merged.rot = p.rotDeg.map(x => x * Math.PI / 180);
    if (p.light) merged.light = { ...d.light, ...p.light };
    if (p.animMap) merged.animMap = { ...d.animMap, ...p.animMap };
    return validateScene({ objects: [merged] }).objects[0];
  }
  function checkAssets(p) {
    if (p.model && !S.assets.some(a => a.path === p.model)) throw new Error(`Model "${p.model}" is not imported. Assets: ${assetList('model').join(', ') || '(none)'}`);
    for (const k of ['map', 'normalMap', 'roughMap', 'emissiveMap']) if (p[k] && !S.assets.some(a => a.path === p[k])) throw new Error(`Texture "${p[k]}" is not imported. Textures: ${assetList('texture').join(', ') || '(none)'}`);
  }
  const ensureScript = (name) => { if (name && !D().scripts[name]) { if (X.GAME_SCRIPTS[name]) D().scripts[name] = X.GAME_SCRIPTS[name]; else throw new Error(`Script "${name}" does not exist yet — write it first (write_script).`); } };

  /* ───────────── the actions ───────────── */
  const OPS = {
    async list_scene() {
      const d = D();
      return JSON.stringify({
        name: d.name, objects: d.objects.slice(0, 120).map(o => ({ name: o.name, type: o.type, pos: o.pos.map(round), scl: o.scl.map(round), physics: o.physics, tag: o.tag || undefined, script: o.script || undefined, model: o.model || undefined, clips: o.type === 'model' ? clipsOf(o) : undefined, anim: o.anim || undefined, animMap: Object.keys(o.animMap || {}).length ? o.animMap : undefined })),
        controls: d.controls.map(c => ({ type: c.type, action: c.action, label: c.label, x: c.x, y: c.y })), scripts: Object.keys(d.scripts), main: d.main,
        camera: d.settings.camera, player: d.settings.player, assets: { models: assetList('model'), textures: assetList('texture'), audio: assetList('audio') },
      });
    },

    async list_systems() { return Object.entries(SYSTEMS).map(([k, v]) => `${k}: ${v.desc}`).join('\n'); },
    async list_templates() { return Object.keys(STARTERS).map(k => `${k}: ${(STARTER_INFO[k] || {}).desc || ''}`).join('\n'); },
    async apply_template(a) {
      const k = Object.keys(STARTERS).find(k => k.toLowerCase() === String(a.name).toLowerCase()) || Object.keys(STARTERS).find(k => k.toLowerCase().includes(String(a.name).toLowerCase()));
      if (!k) throw new Error('Templates: ' + Object.keys(STARTERS).join(', '));
      await X.loadData(STARTERS[k]()); X.renderAll(); X.pushHist(true); X.scheduleSave(); return `loaded template "${k}"`;
    },
    async add_system(a) {
      const list = a.names || [a.name]; const done = [];
      for (const n of list) {
        const sys = SYSTEMS[String(n)]; if (!sys) throw new Error(`Unknown system "${n}". Available: ${Object.keys(SYSTEMS).join(', ')}`);
        for (const need of sys.needs || []) if (!D().scripts[need] && X.GAME_SCRIPTS[need]) D().scripts[need] = X.GAME_SCRIPTS[need];
        Object.assign(D().scripts, sys.scripts); for (const g of sys.globals) if (!D().globals.includes(g)) D().globals.push(g); done.push(n);
      }
      X.renderScripts(); X.scheduleSave(); X.pushHist(true); return `systems active: ${done.join(', ')} (global scripts: ${D().globals.join(', ')})`;
    },
    async remove_system(a) {
      const sys = SYSTEMS[a.name]; if (!sys) throw new Error('Unknown system'); D().globals = D().globals.filter(g => !sys.globals.includes(g)); for (const f of Object.keys(sys.scripts)) delete D().scripts[f];
      X.renderScripts(); X.scheduleSave(); X.pushHist(true); return `removed system ${a.name}`;
    },
    async ground(a) {
      const [w, d] = a.size || [60, 60]; const def = makeObject('box', a.name || 'Ground', { pos: [0, (a.y ?? 0) - 0.5, 0], scl: [w, 1, d], color: a.color || '#3b8f5a', physics: 'static', castShadow: false, map: a.map || '' });
      checkAssets(def); await X.addMany([def]); return `ground ${w}x${d}`;
    },
    async build_arena(a) {
      const [w, d] = a.size || [40, 40]; const h = a.height ?? 4, t = a.thickness ?? 1, col = a.color || '#5b3fb0'; const defs = [];
      if (a.ground !== false) defs.push(makeObject('box', 'Arena Floor', { pos: [0, -0.5, 0], scl: [w, 1, d], color: a.groundColor || '#2d2a4a', physics: 'static', castShadow: false }));
      [[0, -d / 2, w, t, 'North'], [0, d / 2, w, t, 'South']].forEach(([x, z, sx, sz, n]) => defs.push(makeObject('box', n + ' Wall', { pos: [x, h / 2, z], scl: [sx, h, sz], color: col, physics: 'static' })));
      [[-w / 2, 0, 'West'], [w / 2, 0, 'East']].forEach(([x, z, n]) => defs.push(makeObject('box', n + ' Wall', { pos: [x, h / 2, z], scl: [t, h, d], color: col, physics: 'static' })));
      await X.addMany(defs); return `arena ${w}x${d}, walls ${h} high`;
    },
    async scatter(a) {
      const count = Math.max(1, Math.min(200, a.count | 0 || 10)); const [cx, cz, w, d] = a.area || [0, 0, 40, 40]; let seed = (a.seed ?? Date.now()) | 0;
      const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const pf = a.prefab ? X.PREFABS.find(p => p.name.toLowerCase() === String(a.prefab).toLowerCase()) : null; if (a.prefab && !pf) throw new Error('Unknown prefab. Available: ' + X.PREFABS.map(p => p.name).join(', '));
      const out = []; const colors = Array.isArray(a.colors) ? a.colors : (a.color ? [a.color] : null);
      for (let i = 0; i < count; i++) {
        const x = cx + (rnd() - 0.5) * w, z = cz + (rnd() - 0.5) * d; let defs;
        if (pf) defs = pf.make([x, 0, z]); else { const type = a.type || 'box'; defs = [makeObject(type, `${a.name || type} ${i + 1}`, { pos: [x, a.y ?? 0.5, z] })]; }
        const m = defs[0]; if (pf) { m.pos[0] = x; m.pos[2] = z; if (a.y !== undefined) m.pos[1] = a.y; } if (pf && count > 1) m.name = `${m.name} ${i + 1}`;
        if (a.scl) m.scl = a.scl.slice(); if (a.scaleRange) { const k = a.scaleRange[0] + rnd() * (a.scaleRange[1] - a.scaleRange[0]); m.scl = [k, k, k]; if (!pf && a.y === undefined) m.pos[1] = k / 2; }
        if (colors) m.color = colors[Math.floor(rnd() * colors.length)]; if (a.physics) m.physics = a.physics; if (a.tag !== undefined) m.tag = a.tag; if (a.script) { m.script = a.script; ensureScript(a.script); }
        if (a.rotY) m.rot[1] = rnd() * Math.PI * 2; if (a.name && pf) m.name = `${a.name} ${i + 1}`; out.push(...defs);
      }
      const safe = validateScene({ objects: out }).objects; await X.addMany(safe); return `scattered ${safe.length} objects`;
    },
    async array(a) {
      const pf = a.prefab ? X.PREFABS.find(p => p.name.toLowerCase() === String(a.prefab).toLowerCase()) : null; if (a.prefab && !pf) throw new Error('Unknown prefab. Available: ' + X.PREFABS.map(p => p.name).join(', '));
      const pat = a.pattern || 'line'; const st = a.start || [0, 0.5, 0], step = a.step || [2, 0, 0]; const pos = [];
      if (pat === 'ring') { const n = Math.max(2, Math.min(100, a.count | 0 || 8)), c = a.center || [0, st[1], 0], r = a.radius || 6; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; pos.push([c[0] + Math.cos(t) * r, c[1], c[2] + Math.sin(t) * r]); } }
      else if (pat === 'grid') { const rows = Math.max(1, Math.min(20, a.rows | 0 || 3)), cols = Math.max(1, Math.min(20, a.cols | 0 || 3)); for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) pos.push([st[0] + j * step[0], st[1], st[2] + i * (a.stepZ ?? step[2] ?? 2)]); }
      else { const n = Math.max(1, Math.min(100, a.count | 0 || 5)); for (let i = 0; i < n; i++) pos.push([st[0] + step[0] * i, st[1] + step[1] * i, st[2] + step[2] * i]); }
      const out = []; pos.forEach((p, i) => {
        let defs; if (pf) { defs = pf.make(p); defs[0].pos[0] = p[0]; defs[0].pos[2] = p[2]; defs[0].pos[1] = (a.step ? p[1] : defs[0].pos[1]); } else defs = [makeObject(a.type || 'box', `${a.name || a.type || 'box'} ${i + 1}`, { pos: p })];
        const m = defs[0]; if (pf) m.name = `${m.name} ${i + 1}`; if (a.scl) m.scl = a.scl.slice(); if (a.color) m.color = a.color; if (a.physics) m.physics = a.physics; if (a.tag !== undefined) m.tag = a.tag; if (a.script) { m.script = a.script; ensureScript(a.script); } out.push(...defs);
      });
      const safe = validateScene({ objects: out }).objects; await X.addMany(safe); return `created ${safe.length} objects (${pat})`;
    },
    async list_assets() { return JSON.stringify({ models: assetList('model'), textures: assetList('texture'), skies: assetList('env'), audio: assetList('audio'), other: assetList('other') }); },
    async list_clips(a) { const d = need(find(a.target), a.target); return `clips of ${d.name}: ${clipsOf(d).join(', ') || '(none — static model)'}`; },
    async add_object(a) {
      checkAssets(a); const type = a.type || (a.model ? 'model' : 'box');
      const base = makeObject(type, a.name || type); const pos = a.pos || X.viewCenterGround().map((v, i) => (i === 1 ? (type === 'plane' ? 0.01 : 0.5) : v));
      const def = sanitizeProps({ ...base, pos }, { ...a, type, pos }); def.id = newId(); if (def.script) ensureScript(def.script);
      await X.addDef(def); return `added ${def.type} "${def.name}" at [${def.pos.map(round)}]`;
    },
    async add_prefab(a) {
      const pf = X.PREFABS.find(p => p.name.toLowerCase() === String(a.name).toLowerCase()); if (!pf) throw new Error('Unknown prefab. Available: ' + X.PREFABS.map(p => p.name).join(', '));
      const pos = a.pos || X.viewCenterGround(); const defs = pf.make(pos); await X.addDef(defs); return `added prefab "${pf.name}" (${defs.length} object${defs.length > 1 ? 's' : ''})`;
    },
    async update_object(a) {
      const d = need(find(a.target), a.target); checkAssets(a); if (a.script) ensureScript(a.script);
      const nd = sanitizeProps(d, a); const rebuild = nd.model !== d.model || (a.type && a.type !== d.type);
      nd.id = d.id; Object.assign(d, nd);
      if (rebuild) { await S.game.rebuild(D()); X.select(d.id); } else { S.game.refreshObject(d); X.renderInspector(); X.renderHierarchy(); }
      X.scheduleSave(); X.pushHist(true); return `updated "${d.name}"`;
    },
    async delete_object(a) { const d = need(find(a.target), a.target); X.select(d.id); X.removeSel(); return `deleted "${d.name}"`; },
    async duplicate_object(a) { const d = need(find(a.target), a.target); X.select(d.id); await X.duplicateSel(); return `duplicated "${d.name}"`; },
    async select(a) { const d = need(find(a.target), a.target); X.select(d.id); return `selected "${d.name}"`; },
    async focus(a) { const d = need(find(a.target), a.target); X.select(d.id); X.focusSel(); return `focused "${d.name}"`; },
    async set_lighting(a) {
      const s = D().settings; const { preset, ...rest } = a; delete rest.op;
      if (preset) { const p = SKY_PRESETS[Object.keys(SKY_PRESETS).find(k => k.toLowerCase() === String(preset).toLowerCase())]; if (!p) throw new Error('Presets: ' + Object.keys(SKY_PRESETS).join(', ')); mergeSettings(s, p); }
      if (rest.env && rest.env.map && !S.assets.some(a => a.path === rest.env.map)) throw new Error(`Sky map "${rest.env.map}" is not imported. Available: ${[...assetList('env'), ...assetList('texture')].join(', ') || '(none)'}`);
      if (rest.music && rest.music.file && !S.assets.some(a => a.path === rest.music.file)) throw new Error(`Audio "${rest.music.file}" is not imported. Audio: ${assetList('audio').join(', ') || '(none)'}`);
      mergeSettings(s, rest); await S.game.applySettings(); X.renderLighting(); X.scheduleSave(); X.pushHist(true); return 'lighting updated';
    },
    async set_game(a) {
      const { op, ...rest } = a; mergeSettings(D().settings, rest); await S.game.applySettings(); X.renderGame(); X.scheduleSave(); X.pushHist(true); return 'game settings updated';
    },
    async add_control(a) {
      const t = ['joystick', 'button', 'dpad'].includes(a.type) ? a.type : 'button';
      const c = validateScene({ controls: [{ type: t, action: a.action || (t === 'button' ? 'action' : 'move'), label: a.label ?? (t === 'button' ? String(a.action || 'A').toUpperCase().slice(0, 6) : ''), key: a.key || '', x: a.x ?? 50, y: a.y ?? 50, size: a.size ?? (t === 'button' ? 80 : 130), color: a.color || '#9D5CFF', opacity: a.opacity ?? 0.85 }] }).controls[0];
      D().controls.push(c); X.renderControls(); X.scheduleSave(); X.pushHist(true); return `added ${c.type} "${c.action}" at ${c.x}%,${c.y}%`;
    },
    async update_control(a) {
      const t = String(a.target || '').toLowerCase(); const c = D().controls.find(c => c.id === a.target) || D().controls.find(c => c.action.toLowerCase() === t || c.label.toLowerCase() === t || c.type === t);
      if (!c) throw new Error('No control "' + a.target + '". Controls: ' + D().controls.map(c => c.type + ':' + c.action).join(', '));
      const { op, target, ...p } = a; const v = validateScene({ controls: [{ ...c, ...p }] }).controls[0]; Object.assign(c, v, { id: c.id }); X.renderControls(); X.scheduleSave(); X.pushHist(true); return `updated control ${c.type}:${c.action}`;
    },
    async remove_control(a) {
      const t = String(a.target || '').toLowerCase(); const c = D().controls.find(c => c.id === a.target || c.action.toLowerCase() === t || c.label.toLowerCase() === t); if (!c) throw new Error('No such control');
      D().controls = D().controls.filter(x => x !== c); X.renderControls(); X.scheduleSave(); X.pushHist(true); return `removed control ${c.type}:${c.action}`;
    },
    async set_controls_preset(a) {
      const k = Object.keys(CONTROL_PRESETS).find(k => k.toLowerCase() === String(a.name).toLowerCase()); if (!k) throw new Error('Presets: ' + Object.keys(CONTROL_PRESETS).join(', '));
      D().controls = CONTROL_PRESETS[k].map(c => validateScene({ controls: [{ ...c, id: newId('c') }] }).controls[0]); X.renderControls(); X.scheduleSave(); X.pushHist(true); return `controls preset "${k}" applied`;
    },
    async write_script(a) {
      const name = String(a.name || 'script.js').endsWith('.js') ? a.name : a.name + '.js'; if (!/^[\w\-. ]{1,60}$/.test(name)) throw new Error('Bad script name');
      const r = compileScript(String(a.code || ''), name); D().scripts[name] = String(a.code || ''); S.script = name; X.renderScripts(); X.scheduleSave(); X.pushHist(true);
      if (!r.ok) throw new Error(`saved ${name} but it has a syntax error: ${r.error}`); return `wrote ${name} (${String(a.code).split('\n').length} lines, syntax OK)`;
    },
    async attach_script(a) { const d = need(find(a.target), a.target); if (!D().scripts[a.script]) throw new Error(`No script "${a.script}". Scripts: ${Object.keys(D().scripts).join(', ')}`); d.script = a.script; S.game.refreshObject(d); X.renderInspector(); X.renderHierarchy(); X.scheduleSave(); X.pushHist(true); return `attached ${a.script} to "${d.name}"`; },
    async delete_script(a) { if (!D().scripts[a.name]) throw new Error('No such script'); delete D().scripts[a.name]; D().objects.forEach(o => { if (o.script === a.name) o.script = ''; }); X.renderScripts(); X.renderInspector(); X.scheduleSave(); X.pushHist(true); return `deleted ${a.name}`; },
    async set_animation(a) {
      const d = need(find(a.target), a.target); const clips = clipsOf(d);
      if (!clips.length) throw new Error(`"${d.name}" has no animation clips (static model). Use a script for procedural motion instead.`);
      const pick = (n) => (n ? clips.find(c => c === n) || clips.find(c => c.toLowerCase() === String(n).toLowerCase()) || clips.find(c => c.toLowerCase().includes(String(n).toLowerCase())) : null);
      if (a.clip) { const c = pick(a.clip); if (!c) throw new Error(`No clip "${a.clip}". Clips: ${clips.join(', ')}`); d.anim = c; }
      if (a.map) for (const k of ['idle', 'walk', 'run', 'jump']) if (a.map[k]) { const c = pick(a.map[k]); if (!c) throw new Error(`No clip "${a.map[k]}" for ${k}. Clips: ${clips.join(', ')}`); d.animMap[k] = c; }
      const n = S.game.nodes.get(d.id), mx = n && n.userData.mixer; if (mx && d.anim) { mx.stopAllAction(); const cl = n.userData.anims.find(x => x.name === d.anim); if (cl) mx.clipAction(cl).play(); }
      X.renderInspector(); X.scheduleSave(); X.pushHist(true); return `"${d.name}" animation: ${d.anim || '(none)'}${a.map ? ' · map ' + JSON.stringify(d.animMap) : ''}`;
    },
    async read_console() { const e = S.logs.filter(l => l.type === 'error').slice(-8).map(l => l.msg); return e.length ? 'errors:\n' + e.join('\n') : 'console clean (no errors)'; },
    async undo() { await X.undoStep(); return 'undid last change'; },
    async set_scene(a) {
      const { op, ...scene } = a; const merged = validateScene({ ...scene, scripts: { ...D().scripts, ...(scene.scripts || {}) } });
      await X.loadData(merged); X.renderAll(); X.pushHist(true); X.scheduleSave(); return `scene replaced (${merged.objects.length} objects)`;
    },
    async play_test(a) {
      const secs = Math.max(1, Math.min(8, +a.seconds || 3)); const before = S.logs.length; if (S.playing) await X.stop();
      await X.play(); const g = S.game; await new Promise(r => setTimeout(r, 350));
      const P = g.player, start = P ? [P.position.x, P.position.y, P.position.z].map(round) : null; const timers = [];
      for (const st of (a.inputs || [])) {
        const at = Math.max(0, (+st.t || 0) * 1000);
        timers.push(setTimeout(() => {
          if (!g.input) return;
          if (st.hold === 'move') { g.input.setJoystick(+st.x || 0, +st.y || 0); if (st.for) timers.push(setTimeout(() => g.input && g.input.setJoystick(0, 0), st.for * 1000)); }
          else if (st.hold === 'look') { g.input.setLook(+st.x || 0, +st.y || 0); if (st.for) timers.push(setTimeout(() => g.input && g.input.setLook(0, 0), st.for * 1000)); }
          else if (st.press) { g.input.press(st.press); timers.push(setTimeout(() => g.input && g.input.release(st.press), (st.for || 0.15) * 1000)); }
        }, at));
      }
      await new Promise(r => setTimeout(r, secs * 1000));
      const end = P && !P.destroyed ? [P.position.x, P.position.y, P.position.z].map(round) : null;
      const hud = [...(g.hudBox ? g.hudBox.querySelectorAll('.bg-hud-line') : [])].map(e => e.textContent);
      const res = { player: P ? { start, end, onGround: P.onGround, anim: P._st || undefined } : 'no player object (physics "player")', hud, state: g.state, ended: !!g.ended, objects: g.gos.size };
      timers.forEach(clearTimeout); await X.stop();
      const errs = S.logs.slice(before).filter(l => l.type === 'error').map(l => l.msg);
      return JSON.stringify({ ...res, errors: errs.length ? errs : 'none' });
    },
  };

  async function runOp(spec) {
    const name = spec && spec.op; const fn = OPS[name];
    if (!fn) throw new Error(`Unknown op "${name}". Valid: ${Object.keys(OPS).join(', ')}`);
    return await fn(spec);
  }

  /* ───────────── chat UI ───────────── */
  const box = () => $('#cp-msgs');
  function save() { try { localStorage.setItem(key(), JSON.stringify({ ui: S.chat.ui.slice(-40), llm: S.chat.llm.slice(-24) })); } catch { /* quota */ } }
  function load() { try { const j = JSON.parse(localStorage.getItem(key()) || 'null'); if (j) { S.chat.ui = j.ui || []; S.chat.llm = j.llm || []; } } catch { /* ignore */ } }
  const ico = { ok: 'check', err: 'alert', q: 'search' };
  function renderMsg(m) {
    if (m.role === 'user') return `<div class="cp-m user"><div class="cp-b">${esc(m.text)}</div></div>`;
    const plan = m.plan ? `<div class="cp-plan"><div class="cp-ph">${I('list')} ${esc(m.plan.title || 'Plan')}</div>${m.plan.steps.map(p => `<div class="cp-step ${p.state}"><span class="cp-dot">${p.state === 'done' ? I('check') : p.state === 'warn' ? I('alert') : p.state === 'run' ? '<i class="cp-spin"></i>' : ''}</span><span>${esc(p.t)}</span></div>`).join('')}</div>` : '';
    const acts = (m.acts || []).map(a => `<div class="cp-act ${a.ok ? 'ok' : 'err'}" title="${esc(a.msg)}"><span>${I(a.ok ? (QUERY_OPS.has(a.op) ? 'search' : 'check') : 'alert')}</span><b>${esc(a.op)}</b><i>${esc(cap(a.msg, 140))}</i></div>`).join('');
    return `<div class="cp-m ai"><div class="cp-b">${m.text ? `<div class="cp-t">${esc(m.text)}</div>` : ''}${plan}${acts}${m.live ? '<span class="cp-live"><i></i><i></i><i></i></span>' : ''}${m.undoIdx != null && !m.live && (m.acts || []).some(a => a.ok && !QUERY_OPS.has(a.op)) ? `<button class="cp-undo" data-undo="${m.undoIdx}">${I('undo')} Undo this turn</button>` : ''}</div></div>`;
  }
  function paint() { const el = box(); if (!el) return; const pane = $('#bm-ai'); if (pane) pane.classList.toggle('has-msgs', S.chat.ui.length > 0); const stick = el.scrollHeight - el.scrollTop - el.clientHeight < 90; el.innerHTML = S.chat.ui.length ? S.chat.ui.map(renderMsg).join('') : welcome(); if (stick) el.scrollTop = el.scrollHeight; }
  const welcome = () => `<div class="cp-welcome"><div class="cp-wt">${I('bolt')} Beast Copilot</div><p>I can operate the whole editor. Ask me to build, change, animate, light, script or test your game — I do it live.</p></div>`;

  function stateBlob() {
    const d = D(); const objs = d.objects.slice(0, 80).map(o => `${o.name}[${o.type}${o.physics !== 'none' ? ',' + o.physics : ''}${o.tag ? ',tag:' + o.tag : ''}${o.script ? ',script:' + o.script : ''}${o.model ? ',model' : ''}] @${o.pos.map(round)}`).join('; ');
    const sel = X.selDef();
    return `CURRENT STATE\nGame: ${d.name} · camera ${d.settings.camera.mode} · gravity ${d.settings.gravity}\nSelected: ${sel ? sel.name : '(nothing)'}\nObjects (${d.objects.length}): ${objs || '(none)'}\nControls: ${d.controls.map(c => c.type + ':' + c.action).join(', ') || '(none)'}\nScripts: ${Object.keys(d.scripts).join(', ') || '(none)'}\nAssets: models=[${assetList('model').join(', ')}] textures=[${assetList('texture').join(', ')}] skies=[${assetList('env').join(', ')}] audio=[${assetList('audio').join(', ')}] other=[${assetList('other').join(', ')}]\nModel clips: ${d.objects.filter(o => o.type === 'model').map(o => `${o.name}: ${clipsOf(o).join('/') || 'none'}`).join('; ') || '(no models)'}\nRecent console errors: ${S.logs.filter(l => l.type === 'error').slice(-3).map(l => l.msg).join(' | ') || 'none'}`;
  }
  const stripState = (msgs) => msgs.map((m, i) => (m.role === 'user' && i < msgs.length - 1 ? { ...m, content: m.content.replace(/CURRENT STATE[\s\S]*?(?=\n\nUSER:|$)/, '(state omitted)') } : m));
  const stubScripts = (t) => t.replace(/(<script\s+name\s*=\s*["'][^"']+["']\s*>)[\s\S]*?(<\/script>)/gi, '$1[saved]$2').replace(/("code"\s*:\s*")[\s\S]*?("\s*[,}])/g, '$1[saved]$2');

  /* ───────────── the live agent loop ───────────── */
  const getRef = () => S.aiRef || (window.Harness && Harness.cfg.coder) || Cfg.get('model', 'openrouter/free');
  const wantsFullGame = (t) => /\b(make|build|create|generate|design|code|develop)\b[^.?!\n]{0,70}\bgame\b/i.test(t) && !/\b(add|fix|change|improve|tweak)\b[^.?!\n]{0,25}\b(to|in) (the|my|this) (game|scene)\b/i.test(t) && (D().objects.length <= 4 || /from scratch|full game|complete game|whole game|entire game|new game|step by step/i.test(t));

  /** One agent loop: stream → execute actions live → feed results back (queries / errors) up to maxIter times. */
  async function agentLoop(msg, convo, ref, maxIter, opts = {}) {
    const all = [];
    for (let iter = 0; iter < maxIter; iter++) {
      const ex = makeExecutor(msg, opts);
      const sys = [{ role: 'system', content: COPILOT_SYS + (opts.extraSys || '') }];
      const raw = await X.callAI([...sys, ...convo], (_d, total) => { ex.feed(total); if (!opts.keepText) msg.text = visibleText(total); throttledPaint(); }, S.chat.ctl.signal, ref, { maxTokens: 16000, onContinue: (n) => X.status(`Output limit reached — continuing (${n})…`) });
      let full = raw;
      for (let k = 0; k < 2 && aiOutputIncomplete(full) && !S.chat.ctl.signal.aborted; k++) {
        const more = await X.callAI([...sys, ...convo, { role: 'assistant', content: full }, { role: 'user', content: 'Continue exactly where you stopped (no repetition) and close every open tag.' }], null, S.chat.ctl.signal, ref, { maxTokens: 16000 });
        full += more; ex.feed(full);
      }
      ex.feed(full); await ex.done();
      if (!opts.keepText) msg.text = visibleText(full); paint();
      convo.push({ role: 'assistant', content: stubScripts(full) });
      const results = ex.results; all.push(...results);
      const follow = results.some(r => !r.ok || QUERY_OPS.has(r.op));
      if (!results.length || !follow || iter === maxIter - 1) break;
      convo.push({ role: 'user', content: `<results>\n${results.map(r => `[${r.ok ? 'ok' : 'ERROR'}] ${r.op}: ${cap(r.msg, 2500)}`).join('\n')}\n</results>\n${results.some(r => !r.ok) ? 'Some actions failed — fix them now with new actions.' : 'Continue: finish the task, or reply with a one-line summary if it is complete.'}` });
    }
    return all;
  }

  async function send(text, opts = {}) {
    text = text.trim(); if (!text || S.chat.busy) return;
    const ref = getRef();
    if (!Providers.hasKey(ref)) { toast('Add an API key in Settings → Providers or pick another model', 'wrn', 4500); return; }
    S.chat.busy = true; S.chat.ctl = new AbortController(); setBusy(true);
    X.pushHist(true); const undoIdx = S.hi;
    S.chat.ui.push({ role: 'user', text: opts.display || text }); const msg = { role: 'ai', text: '', acts: [], live: true, undoIdx }; S.chat.ui.push(msg); paint();
    try {
      if (opts.director || (!opts.noDirector && wantsFullGame(text))) await director(text, msg, ref);
      else {
        const user = `${stateBlob()}\n\nUSER: ${text}`; const history = stripState(S.chat.llm); const convo = [...history, { role: 'user', content: user }];
        await agentLoop(msg, convo, ref, 6, opts);
        S.chat.llm = [...history, { role: 'user', content: user }, ...convo.slice(history.length + 1)].slice(-24);
      }
    } catch (e) {
      if (e.name !== 'AbortError') { msg.acts.push({ op: 'error', ok: false, msg: e.message }); toast('Copilot: ' + e.message, 'err', 5000); } else msg.acts.push({ op: 'stopped', ok: false, msg: 'Stopped by you' });
    } finally {
      msg.live = false; S.chat.busy = false; setBusy(false); paint(); save(); X.status('');
      const stEl = opts.status && (typeof opts.status === 'function' ? opts.status() : opts.status); if (stEl) stEl.textContent = (msg.text || '').split('\n')[0].slice(0, 90) || (msg.acts.length ? `${msg.acts.length} action${msg.acts.length > 1 ? 's' : ''} done` : '');
    }
  }

  /* ───────────── GAME DIRECTOR: build a complete game from scratch, step by step ───────────── */
  const DIRECTOR_SYS = `You are the lead game designer of a mobile 3D game studio. Turn the user's idea into a concrete production plan for a game made in a 3D editor with ready-made building blocks.
Output ONLY this block (valid JSON, no comments):
<design>{"title":"…","genre":"platformer|shooter|runner|collector|survival|racing|puzzle|…","pitch":"one sentence","camera":"third|first|top|side","controls":"Platformer|Third person|Shooter|Runner|D-pad","look":"Day|Sunset|Night|Overcast|Neon","playerGoal":"…","win":"…","lose":"…","systems":["score_hud","lives_respawn","health","timer","collect_all_win","wave_spawner","shooter","air_jump","day_night"],
"steps":["…"]}</design>
Rules for "steps": 6-9 concrete, ordered, independently executable build steps. Always cover: (1) world — ground or arena + lighting mood + sky/fog, (2) the Player object, camera mode and on-screen controls, (3) level layout using scatter/array/prefabs (be specific: how many of what, where), (4) hazards/enemies/pickups and their behaviour (scripts), (5) game rules using the ready-made systems (score, lives/health, timer, win condition), (6) polish: glow/bloom, HUD, colours. A step must be doable with 1-6 editor actions. Make the game genuinely playable and fun; it must have a clear win OR lose condition. Only choose "systems" that fit the design.`;

  async function director(brief, msg, ref) {
    const sig = S.chat.ctl.signal; msg.text = 'Designing your game…'; msg.plan = { title: '', steps: [] }; paint(); X.status('Game Director: designing…');
    const raw = await X.callAI([{ role: 'system', content: DIRECTOR_SYS }, { role: 'user', content: `GAME IDEA: ${brief}\n\nAvailable controls presets: ${Object.keys(CONTROL_PRESETS).join(', ')}. Imported assets: models=[${assetList('model').join(', ')}] textures=[${assetList('texture').join(', ')}]. Existing objects: ${D().objects.length}.` }], null, sig, ref, { maxTokens: 6000 });
    const m = raw.match(/<design>([\s\S]*?)<\/design>/i); const design = lenientJSON(m ? m[1] : raw);
    if (!design || !Array.isArray(design.steps) || !design.steps.length) { msg.text = 'I could not plan that as a whole game — doing it directly instead.'; msg.plan = null; paint(); const convo = [{ role: 'user', content: `${stateBlob()}\n\nUSER: ${brief}` }]; await agentLoop(msg, convo, ref, 6, { extraSys: '' }); return; }
    const steps = design.steps.slice(0, 10).map(t => ({ t: String(t), state: 'todo' }));
    if (Array.isArray(design.systems) && design.systems.length) steps.push({ t: `Add game systems: ${design.systems.filter(n => SYSTEMS[n]).join(', ')}`, state: 'todo', systems: design.systems.filter(n => SYSTEMS[n]) });
    steps.push({ t: 'Play-test and fix', state: 'todo', test: true });
    msg.plan = { title: design.title || 'New game', steps }; msg.text = `${design.title || 'New game'} — ${design.pitch || ''}`.trim(); paint();
    const brief2 = { title: design.title, genre: design.genre, pitch: design.pitch, camera: design.camera, controls: design.controls, look: design.look, goal: design.playerGoal, win: design.win, lose: design.lose, systems: design.systems };
    // quick framing before the first step: camera + control scheme come straight from the design
    try { if (design.camera) mergeSettings(D().settings, { camera: { mode: design.camera } }); if (design.look && SKY_PRESETS[design.look]) mergeSettings(D().settings, SKY_PRESETS[design.look]); if (D().name === 'Untitled' || /^(Empty|Playground)$/.test(D().name)) { D().name = String(design.title || D().name).slice(0, 60); } await S.game.applySettings(); X.renderLighting(); X.renderGame(); } catch { /* ignore */ }

    const n = steps.length;
    for (let i = 0; i < n; i++) {
      if (sig.aborted) throw new DOMException('Aborted', 'AbortError');
      const st = steps[i]; st.state = 'run'; paint(); X.status(`Game Director: step ${i + 1}/${n}`);
      if (st.systems) { try { st.state = 'done'; st.note = await OPS.add_system({ names: st.systems }); msg.acts.push({ op: 'add_system', ok: true, msg: st.note }); } catch (e) { st.state = 'warn'; msg.acts.push({ op: 'add_system', ok: false, msg: e.message }); } paint(); continue; }
      if (st.test) { await directorTest(msg, st, ref, brief2); continue; }
      const prompt = `You are building a complete game step by step. Only do the CURRENT STEP now.\nGAME DESIGN: ${JSON.stringify(brief2)}\nALL STEPS: ${steps.filter(x => !x.test && !x.systems).map((x, k) => `${k + 1}. ${x.t}`).join(' | ')}\n\n${stateBlob()}\n\nCURRENT STEP ${i + 1}/${n}: ${st.t}\nUse actions now (reuse what already exists, never duplicate objects, no placeholders). When finished reply "Step done." in one line.`;
      const before = msg.acts.length; const res = await agentLoop(msg, [{ role: 'user', content: prompt }], ref, 4, { keepText: true });
      st.state = res.some(r => !r.ok) && !res.some(r => r.ok && !QUERY_OPS.has(r.op)) ? 'warn' : 'done'; st.count = res.filter(r => r.ok && !QUERY_OPS.has(r.op)).length; paint(); void before;
    }
    msg.text = `${design.title || 'Your game'} is built. Press Play — ${design.playerGoal || design.win || 'have fun'}.`; paint();
    S.chat.llm = [...S.chat.llm, { role: 'user', content: `USER: ${brief}` }, { role: 'assistant', content: `Built the game "${design.title}" (${design.genre}). Systems: ${(design.systems || []).join(', ')}. Win: ${design.win}. Lose: ${design.lose}.` }].slice(-24);
  }

  async function directorTest(msg, st, ref, design) {
    for (let round = 1; round <= 3; round++) {
      let out; try { out = JSON.parse(await OPS.play_test({ seconds: 3, inputs: [{ t: 0, hold: 'move', x: 0, y: 1, for: 2 }, { t: 0.8, press: 'jump' }, { t: 1.6, hold: 'move', x: 1, y: 0.5, for: 1 }] })); } catch (e) { out = { errors: [e.message] }; }
      const moved = out.player && out.player.start && out.player.end ? Math.hypot(out.player.end[0] - out.player.start[0], out.player.end[2] - out.player.start[2]) : 0;
      const errs = Array.isArray(out.errors) ? out.errors : [];
      const problems = [...errs, ...(typeof out.player === 'string' ? ['There is no player object: add the Player prefab (physics "player").'] : []), ...(out.player && moved < 0.5 && !out.ended ? [`The player barely moved (${round2(moved)} m) while the joystick was held: check controls (a "move" joystick), the player's physics, and that it is not stuck inside geometry.`] : [])];
      msg.acts.push({ op: 'play_test', ok: !problems.length, msg: problems.length ? problems.join(' · ').slice(0, 200) : `ok — player moved ${round2(moved)} m, no errors` }); paint();
      if (!problems.length) { st.state = 'done'; paint(); return; }
      if (round === 3) { st.state = 'warn'; paint(); return; }
      X.status(`Game Director: fixing problems (round ${round})…`);
      await agentLoop(msg, [{ role: 'user', content: `You are finishing a game. GAME DESIGN: ${JSON.stringify(design)}\n\n${stateBlob()}\n\nA test run found these problems:\n${problems.join('\n')}\n\nTest result: ${JSON.stringify(out).slice(0, 1500)}\nFix them now with actions (read_console / list_scene if you need more info). Reply "Fixed." when done.` }], ref, 4, { keepText: true });
    }
  }
  const round2 = (v) => Math.round(v * 100) / 100;

  const visibleText = (t) => t.replace(/<do>[\s\S]*?(<\/do>|$)/gi, '').replace(/<script[\s\S]*?(<\/script>|$)/gi, '').replace(/<scene>[\s\S]*?(<\/scene>|$)/gi, '').replace(/<results>[\s\S]*$/i, '').trim();
  let paintT = 0; const throttledPaint = () => { if (!paintT) paintT = setTimeout(() => { paintT = 0; paint(); }, 80); };

  /** Executes each <do>/<script> block the instant its closing tag arrives — so you watch it build. */
  function makeExecutor(msg, opts = {}) {
    let pos = 0, chain = Promise.resolve(); const results = [];
    const RE = /<do>([\s\S]*?)<\/do>|<script\s+name\s*=\s*["']([^"']+)["']\s*>([\s\S]*?)<\/script>|<scene>([\s\S]*?)<\/scene>/gi;
    const record = (op, ok, m) => { const r = { op, ok, msg: String(m) }; results.push(r); msg.acts.push(r); throttledPaint(); const stEl = opts.status && (typeof opts.status === 'function' ? opts.status() : opts.status); if (stEl) stEl.textContent = `${ok ? 'done' : 'failed'} · ${op}: ${cap(m, 70)}`; };
    function job(m) {
      chain = chain.then(async () => {
        if (S.chat.ctl.signal.aborted) return;
        try {
          if (m[1] !== undefined) {
            const j = lenientJSON(m[1]); if (!j) { record('parse', false, 'Invalid JSON in <do>: ' + cap(m[1], 120)); return; }
            for (const spec of (Array.isArray(j) ? j : [j])) { try { record(spec.op, true, await runOp(spec)); } catch (e) { record(spec.op || 'op', false, e.message); } }
          } else if (m[2] !== undefined) {
            try { record('write_script', true, await OPS.write_script({ name: m[2], code: m[3].replace(/^\r?\n/, '').replace(/^```\w*\r?\n([\s\S]*?)\r?\n```\s*$/, '$1').replace(/\r?\n\s*$/, '') })); } catch (e) { record('write_script', false, e.message); }
          } else if (m[4] !== undefined) {
            const sc = lenientJSON(m[4]); if (!sc) { record('set_scene', false, 'Invalid scene JSON'); return; } try { record('set_scene', true, await OPS.set_scene(sc)); } catch (e) { record('set_scene', false, e.message); }
          }
        } catch (e) { record('op', false, e.message); }
      });
    }
    return {
      results,
      feed(text) { RE.lastIndex = pos; let m; while ((m = RE.exec(text))) { job(m); pos = RE.lastIndex; } },
      done: () => chain,
    };
  }

  /* ───────────── wiring ───────────── */
  function setBusy(b) { const btn = $('#cp-go'); if (btn) { btn.innerHTML = b ? `${I('stop')} Stop` : `${I('send')} Send`; btn.dataset.state = b ? 'busy' : ''; } const i = $('#cp-in'); if (i) i.disabled = false; }
  function wire() {
    load(); paint();
    $('#cp-go').addEventListener('click', () => { if (S.chat.busy) { S.chat.ctl.abort(); return; } const i = $('#cp-in'); const t = i.value; i.value = ''; send(t); });
    $('#cp-in').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); $('#cp-go').click(); } });
    $('#cp-model').addEventListener('click', () => { window.ModelSheet ? ModelSheet.open({ title: 'Copilot model', current: S.aiRef, onPick: r => { S.aiRef = r; updateModel(); } }) : toast('Model picker unavailable', 'wrn'); });
    $('#cp-director').addEventListener('click', () => { const i = $('#cp-in'); const t = i.value.trim(); if (!t) { i.focus(); i.placeholder = 'Describe the game to build from scratch… e.g. “a neon rooftop parkour game with coins and drones”'; toast('Type your game idea, then tap Build full game', 'inf', 3000); return; } i.value = ''; send(t, { director: true }); });
    $('#cp-clear').addEventListener('click', () => { S.chat.ui = []; S.chat.llm = []; save(); paint(); });
    $('#cp-chips').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) { $('#cp-in').value = b.dataset.q; $('#cp-in').focus(); } });
    $('#cp-msgs').addEventListener('click', async e => { const u = e.target.closest('[data-undo]'); if (u) { await X.restoreHist(+u.dataset.undo); toast('Reverted that turn', 'ok'); } });
    updateModel();
  }
  function updateModel() { const ref = S.aiRef || (window.Harness && Harness.cfg.coder) || Cfg.get('model', ''); const el = $('#cp-model'); if (el) el.innerHTML = `${I('cpu')} ${esc(window.ModelSheet ? ModelSheet.label(ref) : ref || 'default')}`; }

  const ctxDesc = (ctx) => {
    const sel = X.selDef();
    return ({ inspector: sel ? `Inspector (selected object: "${sel.name}")` : 'Inspector (nothing selected)', lighting: 'Lighting & effects panel', controls: 'on-screen Controls designer', game: 'Game settings panel', scripts: `Scripts editor (current script: ${S.script || 'none'})`, hierarchy: 'Hierarchy (whole scene)', library: 'Library (objects & assets)' })[ctx] || ctx;
  };
  function sendFrom(ctx, text, statusEl) { return send(`[Asked from the ${ctxDesc(ctx)}] ${text}`, { status: statusEl, display: text, noDirector: ctx !== 'hierarchy' && ctx !== 'library' }); }

  return { send, sendFrom, wire, runOp, OPS, paint, director: (t) => send(t, { director: true }) };
}
