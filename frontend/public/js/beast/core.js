/* ================================================================
   BEAST CORE — engine-independent game logic (no three.js, no DOM)
   physics · input · script host · scene data · templates · AI parsing
   Everything here is unit-testable in plain Node.
   ================================================================ */

/** Deep-merge a patch into settings, only accepting values of the same type (used by the Copilot). */
export function mergeSettings(base, patch) {
  for (const k of Object.keys(patch || {})) {
    const v = patch[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object') mergeSettings(base[k], v);
    else if (v !== undefined && typeof v === typeof base[k]) base[k] = v;
  }
  return base;
}

export const TYPES = ['box', 'sphere', 'cylinder', 'cone', 'plane', 'capsule', 'torus', 'model', 'empty', 'pointlight', 'spotlight'];
export const PHYSICS = ['none', 'static', 'dynamic', 'player', 'trigger'];

export const DEFAULT_SETTINGS = () => ({
  sun: { az: 40, el: 52, intensity: 2.4, color: '#fff1d6', shadows: true },
  ambient: { intensity: 0.55, color: '#a8b8ff' },
  sky: { top: '#3f86f0', bottom: '#cfe6ff' },
  fog: { on: true, color: '#cfe6ff', near: 40, far: 160 },
  exposure: 1.0,
  bloom: { on: false, strength: 0.55, radius: 0.5, threshold: 0.85 },
  vignette: 0.22,
  gravity: -24,
  floor: { on: true, y: 0 },
  quality: 'med',
  env: { map: '', background: false },
  music: { file: '', volume: 0.5 },
  camera: { mode: 'third', distance: 7, height: 3.2, fov: 60 },
  player: { speed: 6.5, jump: 9.5, sprint: 1.7 },
});

export const SKY_PRESETS = {
  Day:      { sun: { az: 40, el: 55, intensity: 2.4, color: '#fff1d6' }, ambient: { intensity: 0.55, color: '#a8b8ff' }, sky: { top: '#3f86f0', bottom: '#cfe6ff' }, fog: { color: '#cfe6ff' }, exposure: 1.0, bloom: { on: false } },
  Sunset:   { sun: { az: 250, el: 9, intensity: 2.0, color: '#ff9a4d' }, ambient: { intensity: 0.45, color: '#ff9cc2' }, sky: { top: '#3b2a78', bottom: '#ff9566' }, fog: { color: '#e88a6a' }, exposure: 1.05, bloom: { on: true, strength: 0.5, radius: 0.6, threshold: 0.8 } },
  Night:    { sun: { az: 200, el: 24, intensity: 0.45, color: '#8aa4ff' }, ambient: { intensity: 0.22, color: '#4b5cc4' }, sky: { top: '#050816', bottom: '#1b2350' }, fog: { color: '#0b1030' }, exposure: 1.1, bloom: { on: true, strength: 0.8, radius: 0.7, threshold: 0.6 } },
  Overcast: { sun: { az: 90, el: 60, intensity: 1.0, color: '#e6ecf5' }, ambient: { intensity: 0.9, color: '#c9d3e6' }, sky: { top: '#9aa6b8', bottom: '#d7dde7' }, fog: { color: '#cdd4df' }, exposure: 1.0, bloom: { on: false } },
  Neon:     { sun: { az: 300, el: 18, intensity: 0.7, color: '#b36bff' }, ambient: { intensity: 0.3, color: '#3b2a78' }, sky: { top: '#0a0420', bottom: '#3d0a6b' }, fog: { color: '#1a0838' }, exposure: 1.15, bloom: { on: true, strength: 1.2, radius: 0.8, threshold: 0.4 } },
};

export const CONTROL_PRESETS = {
  Platformer: [
    { type: 'joystick', action: 'move', label: '', x: 16, y: 76, size: 132 },
    { type: 'button', action: 'jump', label: 'JUMP', key: 'Space', x: 86, y: 76, size: 84 },
    { type: 'button', action: 'sprint', label: 'RUN', key: 'ShiftLeft', x: 70, y: 86, size: 58 },
  ],
  'Third person': [
    { type: 'joystick', action: 'move', label: '', x: 15, y: 76, size: 130 },
    { type: 'joystick', action: 'look', label: '', x: 85, y: 62, size: 110 },
    { type: 'button', action: 'jump', label: 'JUMP', key: 'Space', x: 86, y: 84, size: 70 },
    { type: 'button', action: 'action', label: 'USE', key: 'KeyE', x: 68, y: 82, size: 58 },
  ],
  Shooter: [
    { type: 'joystick', action: 'move', label: '', x: 15, y: 76, size: 130 },
    { type: 'joystick', action: 'look', label: '', x: 80, y: 58, size: 110 },
    { type: 'button', action: 'shoot', label: 'FIRE', key: 'Mouse0', x: 90, y: 80, size: 80 },
    { type: 'button', action: 'jump', label: 'JUMP', key: 'Space', x: 72, y: 86, size: 60 },
  ],
  Runner: [
    { type: 'button', action: 'jump', label: 'JUMP', key: 'Space', x: 85, y: 78, size: 92 },
    { type: 'button', action: 'slide', label: 'SLIDE', key: 'KeyS', x: 15, y: 78, size: 92 },
  ],
  'D-pad': [
    { type: 'dpad', action: 'move', label: '', x: 16, y: 76, size: 140 },
    { type: 'button', action: 'jump', label: 'A', key: 'Space', x: 88, y: 80, size: 74 },
    { type: 'button', action: 'action', label: 'B', key: 'KeyE', x: 74, y: 88, size: 60 },
  ],
};

let _n = 0;
export const newId = (p = 'o') => p + Date.now().toString(36).slice(-4) + (++_n).toString(36) + Math.random().toString(36).slice(2, 4);

export function makeObject(type, name, o = {}) {
  const prim = ['box', 'sphere', 'cylinder', 'cone', 'plane', 'capsule', 'torus'].includes(type);
  return {
    id: newId(), name: name || type, type,
    pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1],
    color: '#9D5CFF', roughness: 0.6, metalness: 0.05, emissive: '#000000', emissiveIntensity: 1, opacity: 1,
    map: '', normalMap: '', roughMap: '', emissiveMap: '', repeat: [1, 1], model: '', physics: 'none', tag: '', script: '', animMap: {},
    castShadow: true, receiveShadow: true, visible: true, anim: '',
    light: { intensity: 40, color: '#ffffff', distance: 25 },
    ...(prim ? {} : {}), ...o,
  };
}

/** Clamp + normalise anything (hand edited JSON, AI output) into a safe scene. */
export function validateScene(d) {
  const out = { version: 1, name: 'Untitled', settings: DEFAULT_SETTINGS(), objects: [], controls: [], scripts: {}, main: 'main.js', globals: [] };
  if (!d || typeof d !== 'object') return out;
  const num = (v, def) => (Number.isFinite(+v) ? +v : def);
  const vec = (v, def) => (Array.isArray(v) && v.length === 3 ? v.map((x, i) => num(x, def[i])) : def.slice());
  const col = (v, def) => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : def);
  out.name = String(d.name || out.name).slice(0, 60);
  out.main = String(d.main || 'main.js');
  if (Array.isArray(d.globals)) out.globals = [...new Set(d.globals.filter(g => typeof g === 'string' && /^[\w\-. ]{1,60}$/.test(g)))].slice(0, 30);
  const deepMerge = (a, b) => { for (const k of Object.keys(b || {})) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') deepMerge(a[k], b[k]); else if (b[k] !== undefined && typeof b[k] === typeof a[k]) a[k] = b[k]; } return a; };
  deepMerge(out.settings, d.settings);
  const s = out.settings;
  s.sun.el = Math.max(-5, Math.min(90, num(s.sun.el, 50))); s.exposure = Math.max(0.1, Math.min(3, num(s.exposure, 1)));
  s.vignette = Math.max(0, Math.min(1, num(s.vignette, 0.2)));
  const seen = new Set();
  for (const raw of (Array.isArray(d.objects) ? d.objects : []).slice(0, 2000)) {
    if (!raw || typeof raw !== 'object') continue;
    const type = TYPES.includes(raw.type) ? raw.type : 'box';
    const o = makeObject(type, String(raw.name || type).slice(0, 60));
    o.id = (typeof raw.id === 'string' && raw.id && !seen.has(raw.id)) ? raw.id : newId(); seen.add(o.id);
    o.pos = vec(raw.pos, [0, 0, 0]); o.rot = vec(raw.rot, [0, 0, 0]); o.scl = vec(raw.scl, [1, 1, 1]);
    o.color = col(raw.color, o.color); o.emissive = col(raw.emissive, o.emissive);
    o.roughness = num(raw.roughness, o.roughness); o.metalness = num(raw.metalness, o.metalness);
    o.emissiveIntensity = num(raw.emissiveIntensity, 1); o.opacity = Math.max(0, Math.min(1, num(raw.opacity, 1)));
    o.map = String(raw.map || ''); o.normalMap = String(raw.normalMap || ''); o.roughMap = String(raw.roughMap || ''); o.emissiveMap = String(raw.emissiveMap || ''); o.model = String(raw.model || '');
    if (Array.isArray(raw.repeat) && raw.repeat.length === 2) o.repeat = raw.repeat.map(v => Math.max(0.01, Math.min(200, num(v, 1))));
    o.physics = PHYSICS.includes(raw.physics) ? raw.physics : 'none';
    o.tag = String(raw.tag || '').slice(0, 30); o.script = String(raw.script || '');
    o.castShadow = raw.castShadow !== false; o.receiveShadow = raw.receiveShadow !== false; o.visible = raw.visible !== false;
    o.anim = String(raw.anim || '');
    if (raw.animMap && typeof raw.animMap === 'object') for (const k of ['idle', 'walk', 'run', 'jump']) if (typeof raw.animMap[k] === 'string') o.animMap[k] = raw.animMap[k].slice(0, 80);
    if (raw.light && typeof raw.light === 'object') o.light = { intensity: num(raw.light.intensity, 40), color: col(raw.light.color, '#ffffff'), distance: num(raw.light.distance, 25) };
    out.objects.push(o);
  }
  for (const c of (Array.isArray(d.controls) ? d.controls : []).slice(0, 40)) {
    if (!c || typeof c !== 'object') continue;
    out.controls.push({
      id: typeof c.id === 'string' && c.id ? c.id : newId('c'),
      type: ['joystick', 'button', 'dpad'].includes(c.type) ? c.type : 'button',
      action: String(c.action || 'action').slice(0, 30), label: String(c.label || '').slice(0, 12), key: String(c.key || '').slice(0, 20),
      x: Math.max(0, Math.min(100, num(c.x, 50))), y: Math.max(0, Math.min(100, num(c.y, 50))),
      size: Math.max(36, Math.min(260, num(c.size, 80))), color: col(c.color, '#9D5CFF'), opacity: Math.max(0.1, Math.min(1, num(c.opacity, 0.85))),
    });
  }
  if (d.scripts && typeof d.scripts === 'object') for (const [k, v] of Object.entries(d.scripts)) if (typeof v === 'string' && /^[\w\-. ]{1,60}$/.test(k)) out.scripts[k] = v.slice(0, 200000);
  return out;
}

/* ────────────────────────── INPUT ────────────────────────── */
export class InputState {
  constructor() { this.joy = { x: 0, y: 0 }; this.key = { x: 0, y: 0 }; this.look = { x: 0, y: 0 }; this._down = new Set(); this._pressed = new Set(); this._released = new Set(); this.drag = { x: 0, y: 0 }; }
  get move() {
    let x = this.joy.x + this.key.x, y = this.joy.y + this.key.y; const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    return { x, y };
  }
  setJoystick(x, y) { this.joy.x = x; this.joy.y = y; }
  setKeyAxis(x, y) { this.key.x = x; this.key.y = y; }
  setLook(x, y) { this.look.x = x; this.look.y = y; }
  press(n) { if (!this._down.has(n)) { this._down.add(n); this._pressed.add(n); } }
  release(n) { if (this._down.delete(n)) this._released.add(n); }
  button(n) { return this._down.has(n); }
  pressed(n) { return this._pressed.has(n); }
  released(n) { return this._released.has(n); }
  endFrame() { this._pressed.clear(); this._released.clear(); }
  reset() { this.joy.x = this.joy.y = this.key.x = this.key.y = this.look.x = this.look.y = 0; this._down.clear(); this._pressed.clear(); this._released.clear(); }
}

/* ────────────────────────── PHYSICS ────────────────────────── */
/* AABB world: static / dynamic / player / trigger bodies. Axis-separated
   resolution, step-up on small ledges, floor plane, enter/exit triggers. */
export class Physics {
  constructor({ gravity = -24, floor = { on: true, y: 0 }, stepHeight = 0.45 } = {}) {
    this.gravity = gravity; this.floor = floor; this.stepHeight = stepHeight;
    this.bodies = []; this.onCollide = null; this.onTrigger = null; this._touch = new Set();
  }
  add(b) {
    b.vel = b.vel || [0, 0, 0]; b.onGround = false; b.gravity = b.gravity !== false; b.active = true;
    this.bodies.push(b); return b;
  }
  remove(b) { const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); b.active = false; }
  static overlap(a, b) {
    const E = 1e-4;   // resting contact must not count as overlap (float noise)
    return Math.abs(a.pos[0] - b.pos[0]) < a.half[0] + b.half[0] - E && Math.abs(a.pos[1] - b.pos[1]) < a.half[1] + b.half[1] - E && Math.abs(a.pos[2] - b.pos[2]) < a.half[2] + b.half[2] - E;
  }
  step(dt) {
    dt = Math.min(dt, 0.1);
    const n = Math.max(1, Math.ceil(dt / (1 / 90))); const h = dt / n;
    for (let i = 0; i < n; i++) this._sub(h);
    this._triggers();
  }
  _sub(h) {
    const solids = this.bodies.filter(b => b.type === 'static' || (b.type === 'dynamic' && b.solid));
    for (const m of this.bodies) {
      if (m.type !== 'dynamic' && m.type !== 'player') continue;
      if (m.gravity) m.vel[1] += this.gravity * h;
      m.onGround = false;
      for (const ax of [0, 2, 1]) {
        m.pos[ax] += m.vel[ax] * h;
        for (const s of solids) {
          if (s === m || !Physics.overlap(m, s)) continue;
          if (ax !== 1 && m.type === 'player') {            // step up small ledges instead of stopping
            const rise = (s.pos[1] + s.half[1]) - (m.pos[1] - m.half[1]);
            if (rise > 0 && rise <= this.stepHeight) { m.pos[1] += rise + 0.001; continue; }
          }
          const d = m.pos[ax] - s.pos[ax];
          m.pos[ax] = d >= 0 ? s.pos[ax] + s.half[ax] + m.half[ax] : s.pos[ax] - s.half[ax] - m.half[ax];
          if (ax === 1 && d >= 0 && m.vel[1] <= 0) m.onGround = true;
          const hit = (ax === 1) ? Math.abs(m.vel[1]) : Math.hypot(m.vel[0], m.vel[2]);
          m.vel[ax] = 0;
          if (this.onCollide && hit > 0.01) this.onCollide(m, s);
        }
      }
      if (this.floor && this.floor.on && m.pos[1] - m.half[1] < this.floor.y) {
        m.pos[1] = this.floor.y + m.half[1]; if (m.vel[1] < 0) m.vel[1] = 0; m.onGround = true;
      }
    }
  }
  _triggers() {
    const trig = this.bodies.filter(b => b.type === 'trigger'); if (!trig.length) return;
    const movers = this.bodies.filter(b => b.type === 'player' || b.type === 'dynamic');
    const now = new Set();
    for (const t of trig) for (const m of movers) {
      if (!Physics.overlap(t, m)) continue;
      const key = t.id + '|' + m.id; now.add(key);
      if (!this._touch.has(key) && this.onTrigger) this.onTrigger(t, m, 'enter');
    }
    for (const key of this._touch) if (!now.has(key) && this.onTrigger) {
      const [a, b] = key.split('|'); const t = this.bodies.find(x => x.id === a), m = this.bodies.find(x => x.id === b);
      if (t && m) this.onTrigger(t, m, 'exit');
    }
    this._touch = now;
  }
}

/* ────────────────────────── SCRIPTS ────────────────────────── */
/** Scripts are plain JS function bodies receiving (self, game, THREE, input).
    They attach hooks:  self.start / self.update(dt) / self.onCollide(other) /
    self.onTrigger(other, 'enter'|'exit') / self.onDestroy                     */
export function compileScript(code, name = 'script') {
  try {
    const fn = new Function('self', 'game', 'THREE', 'input', '"use strict";\n' + code + '\n//# sourceURL=beast/' + name);
    return { ok: true, fn };
  } catch (e) { return { ok: false, error: e.message }; }
}

/* ────────────────────────── AI OUTPUT ────────────────────────── */
export function lenientJSON(t) {
  t = t.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(t); } catch { /* try trimming to outermost braces */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* fallthrough */ } }
  return null;
}
export function parseAIOutput(text) {
  const out = { scene: null, settings: null, controls: null, scripts: {}, notes: '' };
  const grab = (tag) => { const m = text.match(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>', 'i')); return m ? lenientJSON(m[1]) : null; };
  out.scene = grab('scene'); out.settings = grab('settings'); out.controls = grab('controls');
  const re = /<script\s+name\s*=\s*["']([^"']+)["']\s*>([\s\S]*?)<\/script>/gi; let m;
  while ((m = re.exec(text))) {
    let code = m[2].replace(/^\r?\n/, '').replace(/\r?\n\s*$/, '');
    const f = code.match(/^```[\w]*\r?\n([\s\S]*?)\r?\n```\s*$/); if (f) code = f[1];
    if (/^[\w\-. ]{1,60}$/.test(m[1])) out.scripts[m[1].endsWith('.js') ? m[1] : m[1] + '.js'] = code;
  }
  out.notes = text.replace(/<(scene|settings|controls)>[\s\S]*?<\/\1>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '').trim().slice(0, 1200);
  return out;
}

/** Truncated AI replies: report anything still open so the caller can ask to continue. */
export function aiOutputIncomplete(text) {
  return /<(scene|settings|controls|script)\b[^>]*>(?![\s\S]*<\/\1>)/i.test(text) || ((text.match(/^```/gm) || []).length % 2) === 1;
}

export const BEAST_API_DOC = `
BEAST MODE GAME API (JavaScript, runs on three.js r160, mobile + desktop)

SCENE JSON (inside <scene>…</scene>):
{ "name":"My Game", "settings":{ "sun":{"az":40,"el":52,"intensity":2.4,"color":"#fff1d6"}, "ambient":{"intensity":.55,"color":"#a8b8ff"},
  "sky":{"top":"#3f86f0","bottom":"#cfe6ff"}, "fog":{"on":true,"color":"#cfe6ff","near":40,"far":160}, "exposure":1, "bloom":{"on":false,"strength":.55,"radius":.5,"threshold":.85},
  "vignette":.2, "env":{"map":"game/assets/sky.hdr|exr|jpg","background":true}, "music":{"file":"game/assets/theme.mp3","volume":.5}, "gravity":-24, "floor":{"on":true,"y":0}, "camera":{"mode":"third|first|top|side|free","distance":7,"height":3.2,"fov":60}, "player":{"speed":6.5,"jump":9.5,"sprint":1.7} },
  "objects":[ { "name":"Ground","type":"box|sphere|cylinder|cone|plane|capsule|torus|model|empty|pointlight|spotlight",
     "pos":[x,y,z],"rot":[rx,ry,rz in radians],"scl":[sx,sy,sz],"color":"#hex","roughness":.6,"metalness":.05,"emissive":"#hex","opacity":1,
     "model":"game/assets/x.glb|fbx|obj|dae|stl|ply (type model)","map":"game/assets/albedo.png","normalMap":"…","roughMap":"…","emissiveMap":"…","repeat":[4,4],"physics":"none|static|dynamic|player|trigger","tag":"coin","script":"coin.js" } ],
  "controls":[ {"type":"joystick|button|dpad","action":"move|look|jump|sprint|shoot|action|<any custom name>","label":"JUMP","key":"Space","x":86,"y":78,"size":84} ],
  "main":"main.js" }
Unit cube = 1 meter. y is up. The "player" physics object is moved by the left joystick (action "move") and jumps on action "jump" automatically.

SCRIPTS (inside <script name="coin.js">…</script>): plain function body with (self, game, THREE, input). Attach hooks:
  self.start = () => {};  self.update = (dt) => {};  self.onCollide = (other) => {};  self.onTrigger = (other, phase) => {} // phase 'enter'|'exit'
self: .name .tag .position .rotation .scale (THREE objects) .velocity [x,y,z] .onGround .visible .mesh (THREE.Object3D) .setColor('#hex') .move(dx,dy,dz) .teleport(x,y,z) .lookAt(x,y,z) .play('clipName') .destroy()
      set self.controller = false to replace the built-in player controller with your own movement
game: .find(name) .findAll(tag) .spawn(typeOrModelPath,{pos:[x,y,z],color,scl,physics,tag,script,velocity:[x,y,z],gravity:false}) .settings (live: .player.speed/.jump, .camera.mode, .gravity …) .destroy(obj) .time .state (shared object) .camera .player
      .ui.text(id,text) (HUD label) .sound(path,vol) .assetUrl(path) .loadText(path)→Promise (read any imported text/JSON file) .gameOver(msg) .win(msg) .random(a,b) .log(...) .setSun({el,az,intensity}) .setSky({top,bottom}) .shake(amount)
input: .move{x,y} (-1..1, y forward) .look{x,y} .button('jump') held, .pressed('shoot') this frame, .released(name)
Never use imports, fetch, document or window inside scripts.`;

/* ────────────────────────── STARTERS ────────────────────────── */
const P = (type, name, pos, o = {}) => makeObject(type, name, { pos, ...o });

export const SCRIPT_TEMPLATES = {
  'Spin': `// Spin the object forever
self.update = (dt) => { self.rotation.y += dt * 2; };`,
  'Bob up & down': `const y0 = self.position.y;
self.update = (dt) => { self.position.y = y0 + Math.sin(game.time * 2) * 0.4; };`,
  'Patrol': `// Walk back and forth along X
const a = self.position.x - 4, b = self.position.x + 4; let dir = 1;
self.update = (dt) => {
  self.position.x += dir * 2.5 * dt;
  if (self.position.x > b) dir = -1; if (self.position.x < a) dir = 1;
};`,
  'Chase player': `self.update = (dt) => {
  const p = game.player; if (!p) return;
  const dx = p.position.x - self.position.x, dz = p.position.z - self.position.z, d = Math.hypot(dx, dz);
  if (d > 1.2 && d < 25) { self.position.x += dx / d * 3 * dt; self.position.z += dz / d * 3 * dt; self.lookAt(p.position.x, self.position.y, p.position.z); }
};`,
  'Collect (trigger)': `self.update = (dt) => { self.rotation.y += dt * 3; };
self.onTrigger = (other, phase) => {
  if (phase !== 'enter' || other.tag !== 'player') return;
  game.state.score = (game.state.score || 0) + 1;
  game.ui.text('score', 'Score: ' + game.state.score);
  self.destroy();
};`,
  'Shoot (button)': `let cd = 0;
self.update = (dt) => {
  cd -= dt;
  if (input.pressed('shoot') && cd <= 0) {
    cd = 0.25;
    const b = game.spawn('sphere', { pos: [self.position.x, self.position.y + 1, self.position.z], scl: [0.3, 0.3, 0.3], color: '#ffd23f', physics: 'dynamic', tag: 'bullet' });
    const a = self.rotation.y; b.velocity = [Math.sin(a) * 20, 2, Math.cos(a) * 20];
  }
};`,
};

const COIN_SCRIPT = SCRIPT_TEMPLATES['Collect (trigger)'];
const MAIN_SCRIPT = `// Global game script — runs once; use it for rules, HUD and win/lose.
game.state.score = 0;
game.ui.text('score', 'Score: 0');
self.update = (dt) => {
  const left = game.findAll('coin').length;
  if (left === 0 && !game.state.won) { game.state.won = true; game.win('All coins collected!'); }
  if (game.player && game.player.position.y < -20) game.gameOver('You fell!');
};`;


/* ───────── complete game scripts ───────── */
const PLAT_MAIN = `// 3D platformer rules: lives, coins, respawn
const st = game.state;
st.lives = 3; st.coins = 0; st.invuln = 0; st.spawn = [0, 1.6, 0];
st.total = game.findAll('coin').length;
const hud = () => { game.ui.text('lives', 'Lives: ' + st.lives); game.ui.text('coins', 'Coins: ' + st.coins + ' / ' + st.total); };
hud();
st.addCoin = () => { st.coins++; hud(); };
st.hurt = () => {
  if (st.invuln > 0 || !game.player) return;
  st.lives--; st.invuln = 1.5; game.shake(0.6); hud();
  if (st.lives <= 0) { game.gameOver('Out of lives! Coins: ' + st.coins + ' / ' + st.total); return; }
  game.player.teleport(st.spawn[0], st.spawn[1], st.spawn[2]);
};
self.update = (dt) => {
  st.invuln = Math.max(0, st.invuln - dt);
  if (game.player && game.player.position.y < -12) st.hurt();
};`;
const PLAT_COIN = `self.update = (dt) => { self.rotation.y += dt * 3; };
self.onTrigger = (other, phase) => {
  if (phase !== 'enter' || other.tag !== 'player') return;
  game.state.addCoin(); game.sound && game.sound('coin'); self.destroy();
};`;
const PLAT_BOUNCE = `self.onTrigger = (other, phase) => {
  if (phase !== 'enter' || other.tag !== 'player') return;
  other.velocity = [other.velocity[0], 17, other.velocity[2]]; game.shake(0.15);
};`;
const PLAT_ENEMY = `const x0 = self.position.x, ph = self.position.z;
self.update = (dt) => { self.position.x = x0 + Math.sin(game.time * 1.2 + ph) * 3; self.rotation.y += dt * 2; };
self.onTrigger = (other, phase) => {
  if (phase !== 'enter' || other.tag !== 'player') return;
  if (other.velocity[1] < -1 && other.position.y > self.position.y + 0.4) { other.velocity = [other.velocity[0], 11, other.velocity[2]]; game.shake(0.2); self.destroy(); }
  else game.state.hurt();
};`;
const PLAT_MOVER = `const x0 = self.position.x;
self.update = (dt) => { self.position.x = x0 + Math.sin(game.time * 0.9) * 4; };`;
const PLAT_CHECK = `self.onTrigger = (other, phase) => {
  if (phase !== 'enter' || other.tag !== 'player') return;
  game.state.spawn = [self.position.x, self.position.y + 1.6, self.position.z]; self.setColor('#22c55e');
};`;
const PLAT_GOAL = `self.update = (dt) => { self.rotation.y += dt * 1.5; };
self.onTrigger = (other, phase) => {
  if (phase !== 'enter' || other.tag !== 'player') return;
  game.win('Level complete!  Coins ' + game.state.coins + ' / ' + game.state.total);
};`;

const FPS_MAIN = `// FPS arena: shoot as many targets as you can in 60 seconds
const st = game.state; st.score = 0; st.time = 60; let cd = 0;
game.ui.text('score', 'Targets: 0'); game.ui.text('time', 'Time: 60');
self.update = (dt) => {
  cd -= dt; st.time -= dt;
  game.ui.text('time', 'Time: ' + Math.max(0, Math.ceil(st.time)));
  if (st.time <= 0) game.gameOver('Targets hit: ' + st.score);
  if (input.button('shoot') && cd <= 0 && game.player) {
    cd = 0.16;
    const d = new THREE.Vector3(); game.camera.getWorldDirection(d);
    const ray = new THREE.Ray(game.camera.position.clone(), d), hit = new THREE.Vector3();
    let best = null, dist = 200;
    for (const o of [...game.findAll('target'), ...game.findAll('cover')]) {
      const s = o.node.scale, box = new THREE.Box3().setFromCenterAndSize(o.node.position, new THREE.Vector3(s.x * 1.2, s.y * 1.2, s.z * 1.2));
      if (ray.intersectBox(box, hit) && hit.distanceTo(ray.origin) < dist) { dist = hit.distanceTo(ray.origin); best = o; }
    }
    if (best && best.tag === 'target') { best.destroy(); st.score++; game.ui.text('score', 'Targets: ' + st.score); game.shake(0.08); }
    else game.shake(0.02);
  }
  if (game.findAll('target').length < 6) game.spawn('box', { pos: [game.random(-16, 16), game.random(1, 4), game.random(-16, 4)], scl: [1.2, 1.2, 1.2], color: '#ef4444', physics: 'static', tag: 'target', script: 'target.js' });
};`;
const FPS_BULLET = `let life = 3;
self.update = (dt) => { life -= dt; if (life < 0) self.destroy(); };
self.onCollide = (other) => {
  if (other.tag === 'target') { other.destroy(); game.state.score++; game.ui.text('score', 'Targets: ' + game.state.score); game.shake(0.1); }
  self.destroy();
};`;
const FPS_TARGET = `const x0 = self.position.x, y0 = self.position.y, k = Math.random() * 6;
self.update = (dt) => { self.position.x = x0 + Math.sin(game.time * 0.8 + k) * 3; self.position.y = y0 + Math.sin(game.time * 1.7 + k) * 0.5; self.rotation.y += dt; };`;

const RUN_MAIN = `// Endless runner: dodge the blocks. Distance = score.
const st = game.state; st.dist = 0; st.next = -25; st.speed = 11;
game.ui.text('score', 'Distance: 0 m');
self.update = (dt) => {
  const p = game.player; if (!p) return;
  st.speed = Math.min(26, 11 + st.dist / 60);
  st.dist = Math.max(st.dist, -p.position.z);
  game.ui.text('score', 'Distance: ' + Math.floor(st.dist) + ' m');
  while (st.next > p.position.z - 90) {
    const lane = [-3, 0, 3][Math.floor(Math.random() * 3)];
    game.spawn('box', { pos: [lane, 1, st.next], scl: [2.2, 2, 1.2 + Math.random() * 1.5], color: ['#ef4444', '#f59e0b', '#ec4899'][Math.floor(Math.random() * 3)], physics: 'static', tag: 'obstacle', script: 'cleanup.js' });
    if (Math.random() < 0.6) game.spawn('torus', { pos: [[-3, 0, 3][Math.floor(Math.random() * 3)], 1.4, st.next + 5], scl: [0.5, 0.5, 0.5], color: '#ffd23f', physics: 'trigger', tag: 'gem', script: 'gem.js', rot: [Math.PI / 2, 0, 0] });
    st.next -= 11 + Math.random() * 8 - Math.min(5, st.dist / 150);
  }
};`;
const RUN_PLAYER = `// auto-run: swipe or push the stick left/right to change lane, swipe up / JUMP to jump
self.controller = false;
let lane = 0, sx = 0, sy = 0, held = false;
self.update = (dt) => {
  const b = self.velocity, st = game.state, mx = input.move.x;
  sx += input.drag.x; sy += input.drag.y; input.drag.x = input.drag.y = 0;
  let turn = 0, jump = input.pressed('jump');
  if (Math.abs(sx) > 40) { turn = Math.sign(sx); sx = sy = 0; }
  if (sy < -40) { jump = true; sx = sy = 0; }
  sx *= 0.9; sy *= 0.9;
  if (Math.abs(mx) > 0.5 && !held) turn = Math.sign(mx);
  held = Math.abs(mx) > 0.5;
  lane = Math.max(-1, Math.min(1, lane + turn));
  self.velocity = [(lane * 3 - self.position.x) * 12, jump && self.onGround ? 11 : b[1], -st.speed];
  game.camera.position.set(self.position.x * 0.5, self.position.y + 3.6, self.position.z + 8);
  game.camera.lookAt(self.position.x * 0.5, self.position.y + 0.8, self.position.z - 7);
};
self.onCollide = (other) => { if (other.tag === 'obstacle') game.gameOver('You ran ' + Math.floor(game.state.dist) + ' m'); };`;
const RUN_GEM = `self.update = (dt) => { self.rotation.y += dt * 4; if (game.player && self.position.z > game.player.position.z + 12) self.destroy(); };
self.onTrigger = (o, ph) => { if (ph === 'enter' && o.tag === 'player') { game.state.dist += 10; self.destroy(); } };`;
const RUN_CLEAN = `self.update = () => { if (game.player && self.position.z > game.player.position.z + 14) self.destroy(); };`;
const RUN_GROUND = `self.update = () => { if (game.player) self.position.z = game.player.position.z - 100; };`;

const GYM_MAIN = `// MOVEMENT GYM — tune the feel live. Tap ACTION to cycle camera mode.
const st = game.state, S = game.settings; const modes = ['third', 'first', 'top', 'side']; st.coins = 0;
game.ui.text('help', 'Gym: ACTION = camera mode · SPRINT = run · JUMP');
self.update = (dt) => {
  const p = game.player; if (!p) return;
  if (input.pressed('action')) { S.camera.mode = modes[(modes.indexOf(S.camera.mode) + 1) % modes.length]; }
  const v = Math.hypot(p.velocity[0], p.velocity[2]).toFixed(1);
  game.ui.text('stats', 'Speed ' + v + ' m/s   Jump ' + S.player.jump + '   Gravity ' + S.gravity + '   Cam ' + S.camera.mode + (p.onGround ? '   [grounded]' : ''));
  if (p.position.y < -15) p.teleport(0, 2, 0);
};`;

const mk = (type, name, pos, o = {}) => P(type, name, pos, o);
const solid = (name, pos, scl, color, o = {}) => mk('box', name, pos, { scl, color, physics: 'static', ...o });

/* generic, standalone prefab scripts (no dependency on a main script) */
export const GAME_SCRIPTS = {
  'collect.js': SCRIPT_TEMPLATES['Collect (trigger)'],
  'bounce.js': PLAT_BOUNCE,
  'mover.js': PLAT_MOVER,
  'spin.js': SCRIPT_TEMPLATES['Spin'],
  'patrol.js': SCRIPT_TEMPLATES['Patrol'],
  'enemy_patrol.js': `const x0 = self.position.x, ph = self.position.z;
self.update = (dt) => { self.position.x = x0 + Math.sin(game.time * 1.2 + ph) * 3; self.rotation.y += dt * 2; };
self.onTrigger = (other, phase) => {
  if (phase !== 'enter' || other.tag !== 'player') return;
  if (other.velocity[1] < -1 && other.position.y > self.position.y + 0.4) { other.velocity = [other.velocity[0], 11, other.velocity[2]]; self.destroy(); }
  else if (game.state.hurt) game.state.hurt(); else game.gameOver('Caught by an enemy!');
};`,
  'checkpoint.js': `self.onTrigger = (other, phase) => {
  if (phase !== 'enter' || other.tag !== 'player') return;
  game.state.spawn = [self.position.x, self.position.y + 1.6, self.position.z]; self.setColor('#22c55e');
};`,
  'goal.js': `self.update = (dt) => { self.rotation.y += dt * 1.5; };
self.onTrigger = (other, phase) => { if (phase === 'enter' && other.tag === 'player') game.win('Level complete!'); };`,
  'chase.js': SCRIPT_TEMPLATES['Chase player'],
  'shoot.js': SCRIPT_TEMPLATES['Shoot (button)'],
};


/* ───────── ready-made game SYSTEMS (global scripts) the Copilot / Director can drop in ───────── */
GAME_SCRIPTS['chase_enemy.js'] = `self.update = (dt) => {
  const p = game.player; if (!p) return;
  const dx = p.position.x - self.position.x, dz = p.position.z - self.position.z, d = Math.hypot(dx, dz) || 1;
  if (d < 45) { self.position.x += dx / d * 3.2 * dt; self.position.z += dz / d * 3.2 * dt; self.rotation.y += dt * 3; }
};
self.onTrigger = (o, ph) => {
  if (ph !== 'enter' || o.tag !== 'player') return;
  if (o.velocity[1] < -1 && o.position.y > self.position.y + 0.4) { o.velocity = [o.velocity[0], 10, o.velocity[2]]; if (game.state.addScore) game.state.addScore(5); self.destroy(); }
  else if (game.state.hurt) game.state.hurt(); else if (game.state.damage) game.state.damage(20); else game.gameOver('Caught!');
};`;
GAME_SCRIPTS['bullet_generic.js'] = `let life = 3;
self.update = (dt) => { life -= dt; if (life < 0) self.destroy(); };
const hit = (o) => { if (o.tag === 'enemy' || o.tag === 'target') { o.destroy(); if (game.state.addScore) game.state.addScore(1); game.shake(0.1); } self.destroy(); };
self.onCollide = hit;
self.onTrigger = (o, ph) => { if (ph === 'enter' && (o.tag === 'enemy' || o.tag === 'target')) hit(o); };`;

export const SYSTEMS = {
  score_hud: { desc: 'Score counter on screen. Any script can call game.state.addScore(n).', globals: ['sys_score.js'], scripts: { 'sys_score.js': `const st = game.state; st.score = st.score || 0;
st.addScore = (n = 1) => { st.score += n; game.ui.text('score', 'Score: ' + st.score); };
game.ui.text('score', 'Score: ' + st.score);` } },
  lives_respawn: { desc: 'Lives counter, respawn at start/checkpoint, fall detection. Scripts call game.state.hurt() to cost a life; checkpoints set game.state.spawn.', globals: ['sys_lives.js'], scripts: { 'sys_lives.js': `const st = game.state; st.lives = 3; st.invuln = 0;
const p0 = game.player; st.spawn = p0 ? [p0.position.x, p0.position.y + 0.3, p0.position.z] : [0, 2, 0];
const hud = () => game.ui.text('lives', 'Lives: ' + st.lives); hud();
st.hurt = () => {
  if (st.invuln > 0 || !game.player) return;
  st.lives--; st.invuln = 1.5; game.shake(0.6); hud();
  if (st.lives <= 0) { game.gameOver('Out of lives! Score: ' + (st.score || 0)); return; }
  game.player.teleport(st.spawn[0], st.spawn[1], st.spawn[2]);
};
self.update = (dt) => { st.invuln = Math.max(0, st.invuln - dt); if (game.player && game.player.position.y < -15) st.hurt(); };` } },
  health: { desc: 'Health points with damage and death. Scripts call game.state.damage(n).', globals: ['sys_health.js'], scripts: { 'sys_health.js': `const st = game.state; st.hp = 100; st.invuln = 0;
const hud = () => game.ui.text('hp', 'Health: ' + Math.max(0, Math.round(st.hp))); hud();
st.damage = (n = 10) => { if (st.invuln > 0) return; st.hp -= n; st.invuln = 0.6; game.shake(0.4); hud(); if (st.hp <= 0) game.gameOver('You died. Score: ' + (st.score || 0)); };
self.update = (dt) => { st.invuln = Math.max(0, st.invuln - dt); if (game.player && game.player.position.y < -20) st.damage(1000); };` } },
  timer: { desc: 'Countdown timer; losing when it hits zero. Set game.state.timeLimit in another script to change 90s.', globals: ['sys_timer.js'], scripts: { 'sys_timer.js': `const st = game.state; st.time = st.timeLimit || 90;
self.update = (dt) => { if (game.ended) return; st.time -= dt; game.ui.text('time', 'Time: ' + Math.max(0, Math.ceil(st.time))); if (st.time <= 0) game.gameOver('Time is up! Score: ' + (st.score || 0)); };` } },
  collect_all_win: { desc: 'Win when every object tagged "coin" is collected.', globals: ['sys_collect_win.js'], scripts: { 'sys_collect_win.js': `const total = game.findAll('coin').length; game.state.total = total;
if (total) game.ui.text('coins', 'Coins: 0 / ' + total);
self.update = () => {
  if (!total || game.state.won) return; const left = game.findAll('coin').length;
  game.ui.text('coins', 'Coins: ' + (total - left) + ' / ' + total);
  if (left === 0) { game.state.won = true; game.win('All coins collected!' + (game.state.score ? ' Score: ' + game.state.score : '')); }
};` } },
  wave_spawner: { desc: 'Spawns chasing enemies around the player in escalating waves (tag "enemy").', globals: ['sys_waves.js'], needs: ['chase_enemy.js'], scripts: { 'sys_waves.js': `let t = 3, wave = 0;
self.update = (dt) => {
  const p = game.player; if (!p || game.ended) return; t -= dt;
  if (t <= 0 && game.findAll('enemy').length < 4 + wave) {
    wave++; t = Math.max(2, 7 - wave * 0.25);
    const a = Math.random() * Math.PI * 2, r = 14 + Math.random() * 6;
    game.spawn('sphere', { pos: [p.position.x + Math.cos(a) * r, 0.5, p.position.z + Math.sin(a) * r], color: '#ef4444', physics: 'trigger', tag: 'enemy', script: 'chase_enemy.js' });
    game.ui.text('wave', 'Wave ' + wave);
  }
};` } },
  shooter: { desc: 'Hold the "shoot" button to fire bullets where the camera looks. Bullets destroy objects tagged "enemy" or "target".', globals: ['sys_shooter.js'], needs: ['bullet_generic.js'], scripts: { 'sys_shooter.js': `let cd = 0;
self.update = (dt) => {
  cd -= dt;
  if (input.button('shoot') && cd <= 0 && game.player) {
    cd = 0.18; const d = new THREE.Vector3(); game.camera.getWorldDirection(d); const o = game.camera.position.clone().addScaledVector(d, 1.6);
    game.spawn('sphere', { pos: [o.x, o.y, o.z], scl: [0.25, 0.25, 0.25], color: '#ffd23f', physics: 'dynamic', tag: 'bullet', script: 'bullet_generic.js', velocity: [d.x * 45, d.y * 45, d.z * 45], gravity: false });
    game.shake(0.04);
  }
};` } },
  air_jump: { desc: 'Double jump: press jump once more in the air.', globals: ['sys_airjump.js'], scripts: { 'sys_airjump.js': `let jumps = 0;
self.update = () => {
  const p = game.player; if (!p) return;
  if (p.onGround) jumps = 0;
  else if (input.pressed('jump') && jumps < 1 && (p._coyote || 0) <= 0) { jumps++; p.velocity = [p.velocity[0], game.settings.player.jump * 0.92, p.velocity[2]]; game.shake(0.05); }
};` } },
  day_night: { desc: 'Sun moves across the sky continuously.', globals: ['sys_daynight.js'], scripts: { 'sys_daynight.js': `let acc = 0;
self.update = (dt) => {
  acc += dt; if (acc < 0.25) return; const s = game.settings.sun;
  s.az = (s.az + acc * 6) % 360; s.el = 8 + (Math.sin(game.time * 0.12) * 0.5 + 0.5) * 70; acc = 0; game.setSun({});
};` } },
};

export const STARTER_INFO = {
  'Sky Islands (3D platformer)': { icon: 'flag', desc: 'Full 3D platformer: coins, enemies, bounce pads, moving platforms, checkpoint, lives and a goal.' },
  'Movement Gym': { icon: 'bolt', desc: 'Test arena: stairs, gaps, bounce pads, moving platforms. Switch camera modes live.' },
  'FPS Target Arena': { icon: 'eye', desc: 'First-person shooter: 60 seconds, moving targets, tap FIRE.' },
  'Endless Runner 3D': { icon: 'play', desc: 'Auto-run, dodge obstacles in 3 lanes, collect gems, speed ramps up.' },
  'Coin Collector': { icon: 'spark', desc: 'Relaxed starter: collect every coin under a sunset sky.' },
  'Playground': { icon: 'folder', desc: 'Ground, blocks and a bouncy ball. Free play.' },
  'Empty': { icon: 'file', desc: 'Blank scene with a floor.' },
};

export const STARTERS = {
  'Sky Islands (3D platformer)': () => {
    const o = [];
    o.push(mk('capsule', 'Player', [0, 1.4, 0], { color: '#c9a6ff', physics: 'player', tag: 'player' }));
    o.push(solid('Island Start', [0, -0.5, 0], [10, 1, 10], '#7C3AED'));
    o.push(solid('Island 2', [0, -0.5, -12], [6, 1, 6], '#9D5CFF'));
    o.push(solid('Island 3', [0, 0, -20], [6, 2, 6], '#c084fc'));
    o.push(solid('Moving Platform', [0, 0.75, -28], [4, 0.5, 4], '#f59e0b', { script: 'mover.js' }));
    o.push(solid('Island 4', [0, 0.5, -36], [9, 1, 9], '#22d3ee'));
    o.push(mk('cylinder', 'Checkpoint', [-3, 1.5, -34], { scl: [1.2, 1.4, 1.2], color: '#fbbf24', physics: 'trigger', tag: 'checkpoint', script: 'checkpoint.js' }));
    o.push(mk('cylinder', 'Bounce Pad', [0, 1.1, -39], { scl: [2, 0.3, 2], color: '#ec4899', emissive: '#ec4899', emissiveIntensity: 0.6, physics: 'trigger', tag: 'bounce', script: 'bounce.js' }));
    o.push(solid('Island 5', [0, 5, -50], [9, 1, 9], '#4ade80'));
    o.push(mk('cone', 'Goal', [0, 7, -50], { scl: [1.4, 2.2, 1.4], color: '#fde047', emissive: '#facc15', emissiveIntensity: 0.9, physics: 'trigger', tag: 'goal', script: 'goal.js' }));
    o.push(mk('sphere', 'Enemy 1', [0, 1.4, -35], { color: '#ef4444', physics: 'trigger', tag: 'enemy', script: 'enemy.js' }));
    o.push(mk('sphere', 'Enemy 2', [0, 7, -52], { color: '#ef4444', physics: 'trigger', tag: 'enemy', script: 'enemy.js', scl: [0.9, 0.9, 0.9] }));
    [[0, 1.2, -4], [2, 1.2, -9], [0, 1.2, -12], [-2, 2.2, -19], [2, 2.2, -21], [0, 2.8, -28], [3, 2.6, -36], [-3, 2.6, -38], [0, 8, -48], [3, 6.5, -52]].forEach((p, i) =>
      o.push(mk('torus', 'Coin ' + (i + 1), p, { scl: [0.45, 0.45, 0.45], rot: [Math.PI / 2, 0, 0], color: '#ffd23f', emissive: '#ffb300', emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.25, physics: 'trigger', tag: 'coin', script: 'coin.js' })));
    return validateScene({ name: 'Sky Islands', objects: o, controls: CONTROL_PRESETS['Third person'], settings: { ...SKY_PRESETS.Day, floor: { on: false, y: 0 }, camera: { mode: 'third', distance: 8, height: 3.5, fov: 62 }, player: { speed: 6.5, jump: 10, sprint: 1.6 } },
      scripts: { 'main.js': PLAT_MAIN, 'coin.js': PLAT_COIN, 'bounce.js': PLAT_BOUNCE, 'enemy.js': PLAT_ENEMY, 'mover.js': PLAT_MOVER, 'checkpoint.js': PLAT_CHECK, 'goal.js': PLAT_GOAL } });
  },
  'Movement Gym': () => {
    const o = [];
    o.push(mk('capsule', 'Player', [0, 2, 0], { color: '#9D5CFF', physics: 'player', tag: 'player' }));
    o.push(solid('Floor', [0, -0.5, 10], [30, 1, 60], '#2d2a4a', { castShadow: false }));
    for (let i = 0; i < 10; i++) o.push(solid('Step ' + (i + 1), [-8, 0.15 + i * 0.3, -2 - i * 1.2], [4, 0.3 + i * 0.3, 1.2], i % 2 ? '#a78bfa' : '#8b5cf6'));
    [2, 3, 4, 5, 6].forEach((g, i) => { o.push(solid('Gap pad ' + (i + 1), [6, 0.4, 4 - i * 9], [4, 0.8, 4], '#22d3ee')); });
    o.push(solid('Wall 1m', [0, 0.5, -8], [6, 1, 0.6], '#f59e0b'));
    o.push(solid('Wall 1.8m', [0, 0.9, -12], [6, 1.8, 0.6], '#ef4444'));
    o.push(solid('Tall block', [0, 2.5, -18], [3, 5, 3], '#64748b'));
    o.push(mk('cylinder', 'Bounce Pad', [-4, 0.15, 8], { scl: [2, 0.3, 2], color: '#ec4899', emissive: '#ec4899', emissiveIntensity: 0.6, physics: 'trigger', tag: 'bounce', script: 'bounce.js' }));
    o.push(solid('Mover', [10, 0.4, 20], [4, 0.5, 4], '#f59e0b', { script: 'mover.js' }));
    o.push(mk('sphere', 'Ball', [3, 4, 6], { color: '#f472b6', physics: 'dynamic', tag: 'ball' }));
    return validateScene({ name: 'Movement Gym', objects: o, controls: CONTROL_PRESETS['Third person'], settings: { ...SKY_PRESETS.Overcast, floor: { on: true, y: 0 } }, scripts: { 'main.js': GYM_MAIN, 'bounce.js': PLAT_BOUNCE, 'mover.js': PLAT_MOVER } });
  },
  'FPS Target Arena': () => {
    const o = [];
    o.push(mk('capsule', 'Player', [0, 1.2, 12], { color: '#9D5CFF', physics: 'player', tag: 'player' }));
    o.push(solid('Arena Floor', [0, -0.5, -2], [44, 1, 44], '#27273a', { castShadow: false }));
    [[0, 3, -24, 44, 6, 1], [0, 3, 20, 44, 6, 1], [-22, 3, -2, 1, 6, 44], [22, 3, -2, 1, 6, 44]].forEach((w, i) => o.push(solid('Wall ' + (i + 1), [w[0], w[1], w[2]], [w[3], w[4], w[5]], '#3f3f63')));
    [[-8, 1.5, 0], [8, 1.5, -6], [0, 1.5, -10], [-10, 1.5, -14], [11, 1.5, 6]].forEach((p, i) => o.push(solid('Cover ' + (i + 1), p, [3, 3, 3], '#7C3AED', { tag: 'cover' })));
    for (let i = 0; i < 6; i++) o.push(mk('box', 'Target ' + (i + 1), [-15 + i * 6, 2 + (i % 2), -16 + (i % 3) * 3], { scl: [1.2, 1.2, 1.2], color: '#ef4444', physics: 'static', tag: 'target', script: 'target.js' }));
    return validateScene({ name: 'FPS Target Arena', objects: o, controls: CONTROL_PRESETS['Shooter'], settings: { ...SKY_PRESETS.Neon, bloom: { on: false, strength: 0, radius: 0, threshold: 1 }, camera: { mode: 'first', distance: 6, height: 3, fov: 75 }, player: { speed: 7, jump: 8.5, sprint: 1.5 } }, scripts: { 'main.js': FPS_MAIN, 'bullet.js': FPS_BULLET, 'target.js': FPS_TARGET } });
  },
  'Endless Runner 3D': () => {
    const o = [];
    o.push(mk('capsule', 'Player', [0, 1.2, 0], { color: '#c9a6ff', physics: 'player', tag: 'player', script: 'player.js' }));
    o.push(mk('box', 'Road', [0, -0.5, -100], { scl: [10, 1, 400], color: '#2a2745', castShadow: false, script: 'ground.js' }));
    return validateScene({ name: 'Endless Runner', objects: o, controls: CONTROL_PRESETS['Runner'].filter(c => c.label !== 'SLIDE' && c.action !== 'slide').concat([{ type: 'joystick', action: 'move', label: '', x: 16, y: 76, size: 120 }]),
      settings: { ...SKY_PRESETS.Sunset, camera: { mode: 'third', distance: 9, height: 4, fov: 70 }, floor: { on: true, y: 0 }, fog: { on: true, color: '#e88a6a', near: 30, far: 120 }, gravity: -30 },
      scripts: { 'main.js': RUN_MAIN, 'player.js': RUN_PLAYER, 'gem.js': RUN_GEM, 'cleanup.js': RUN_CLEAN, 'ground.js': RUN_GROUND } });
  },
  'Playground': () => {
    const o = [];
    o.push(P('box', 'Ground', [0, -0.5, 0], { scl: [60, 1, 60], color: '#4a8f5c', physics: 'static', receiveShadow: true, castShadow: false }));
    o.push(P('capsule', 'Player', [0, 1.2, 0], { color: '#9D5CFF', physics: 'player', tag: 'player' }));
    [[6, 0.75, 0, 3, 1.5, 3, '#c9a6ff'], [-7, 1.5, 4, 4, 3, 4, '#7C3AED'], [3, 2.5, -9, 5, 0.5, 3, '#f59e0b'], [10, 0.5, -6, 2, 1, 2, '#ef4444'], [-3, 4.5, -14, 4, 0.5, 4, '#22d3ee']]
      .forEach((b, i) => o.push(P('box', 'Block ' + (i + 1), [b[0], b[1], b[2]], { scl: [b[3], b[4], b[5]], color: b[6], physics: 'static' })));
    o.push(P('sphere', 'Bouncy ball', [-2, 6, 6], { color: '#f472b6', physics: 'dynamic', tag: 'ball' }));
    return validateScene({ name: 'Playground', objects: o, controls: CONTROL_PRESETS['Platformer'], scripts: { 'main.js': '// Global script\nself.update = (dt) => { if (game.player && game.player.position.y < -20) game.gameOver("You fell!"); };' } });
  },
  'Coin Collector': () => {
    const o = [];
    o.push(P('box', 'Ground', [0, -0.5, 0], { scl: [50, 1, 50], color: '#35507a', physics: 'static', castShadow: false }));
    o.push(P('capsule', 'Player', [0, 1.2, 0], { color: '#9D5CFF', physics: 'player', tag: 'player' }));
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, r = 6 + (i % 3) * 3.5;
      o.push(P('torus', 'Coin ' + (i + 1), [Math.cos(a) * r, 1.2, Math.sin(a) * r], { scl: [0.5, 0.5, 0.5], color: '#ffd23f', emissive: '#ffb300', emissiveIntensity: 0.7, physics: 'trigger', tag: 'coin', script: 'coin.js', rot: [Math.PI / 2, 0, 0], metalness: 0.8, roughness: 0.25 }));
    }
    [[8, 1, 8], [-9, 1, 3], [2, 1, -11], [-6, 1, -8]].forEach((p, i) => o.push(P('cylinder', 'Pillar ' + (i + 1), p, { scl: [2, 2, 2], color: '#8b5cf6', physics: 'static' })));
    return validateScene({ name: 'Coin Collector', objects: o, controls: CONTROL_PRESETS['Platformer'], settings: SKY_PRESETS.Sunset, scripts: { 'main.js': MAIN_SCRIPT, 'coin.js': COIN_SCRIPT } });
  },
  'Empty': () => validateScene({ name: 'Empty', objects: [P('box', 'Ground', [0, -0.5, 0], { scl: [40, 1, 40], color: '#3a3a52', physics: 'static', castShadow: false })], controls: [], scripts: { 'main.js': '// Global script\nself.update = (dt) => {};' } }),
};
