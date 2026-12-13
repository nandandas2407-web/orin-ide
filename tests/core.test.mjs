import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const C = await import(pathToFileURL(path.resolve('frontend/public/js/beast/core.js')).href);

test('physics: gravity, landing, walls, ledges, jump, triggers, dynamic bodies', () => {
  const w = new C.Physics({ floor: { on: false } });
  w.add({ id: 'g', type: 'static', pos: [0, -0.5, 0], half: [20, 0.5, 20] });
  const p = w.add({ id: 'p', type: 'player', pos: [0, 3, 0], half: [0.4, 0.9, 0.4] });
  for (let i = 0; i < 120; i++) w.step(1 / 60);
  assert.ok(Math.abs(p.pos[1] - 0.9) < 0.02 && p.onGround, 'lands on ground');
  w.add({ id: 'w', type: 'static', pos: [3, 1, 0], half: [0.5, 1, 5] });
  for (let i = 0; i < 120; i++) { p.vel[0] = 5; w.step(1 / 60); }
  assert.ok(p.pos[0] <= 3 - 0.5 - 0.4 + 0.01, 'blocked by wall');
  p.pos = [0, 0.9, 10]; p.vel = [0, 0, 0];
  w.add({ id: 'l', type: 'static', pos: [0, 0.15, 12], half: [3, 0.15, 1] });
  let maxY = 0; for (let i = 0; i < 120; i++) { p.vel[2] = 4; w.step(1 / 60); maxY = Math.max(maxY, p.pos[1]); }
  assert.ok(maxY > 1.15 && p.pos[2] > 13.5, 'steps up a ledge');
  p.pos = [0, 0.9, -10]; p.vel = [0, 0, 0]; for (let i = 0; i < 20; i++) w.step(1 / 60);
  p.vel[1] = 9.5; w.step(1 / 60); assert.ok(p.pos[1] > 0.9 && !p.onGround, 'jump leaves the ground');
  const ev = []; w.onTrigger = (a, b, ph) => ev.push(ph);
  w.add({ id: 't', type: 'trigger', pos: [0, 1, -10], half: [1, 1, 1], gravity: false });
  p.pos = [0, 1, -10]; w.step(1 / 60); p.pos = [0, 1, -30]; w.step(1 / 60);
  assert.equal(ev.join(), 'enter,exit');
  const ball = w.add({ id: 'b', type: 'dynamic', pos: [8, 5, 8], half: [0.5, 0.5, 0.5] }); for (let i = 0; i < 200; i++) w.step(1 / 60);
  assert.ok(Math.abs(ball.pos[1] - 0.5) < 0.02, 'dynamic body comes to rest');
});

test('input: axes clamp, press/release lifecycle', () => {
  const inp = new C.InputState(); inp.setJoystick(1, 1); inp.setKeyAxis(1, 0);
  assert.ok(Math.abs(Math.hypot(inp.move.x, inp.move.y) - 1) < 1e-6);
  inp.press('jump'); assert.ok(inp.pressed('jump') && inp.button('jump'));
  inp.endFrame(); assert.ok(!inp.pressed('jump') && inp.button('jump'));
  inp.release('jump'); assert.ok(inp.released('jump') && !inp.button('jump'));
});

test('scripts compile, hooks attach, syntax errors are caught', () => {
  const s = C.compileScript('self.x = 5; self.update=(dt)=>{ self.y=dt }'); assert.ok(s.ok);
  const self = {}; s.fn(self, {}, {}, {}); assert.equal(self.x, 5); assert.equal(typeof self.update, 'function');
  assert.ok(!C.compileScript('let = ;').ok);
});

test('scene validation sanitises hostile / malformed data', () => {
  const v = C.validateScene({ objects: [{ type: 'bogus', pos: ['a', 2, 3], physics: 'weird', color: 'red' }, { type: 'model', model: 'x.glb', scl: [1, 2, 3] }], controls: [{ type: 'x', x: 500, size: 1 }], settings: { sun: { el: 500 } }, globals: ['a.js', 'a.js', '../x'] });
  assert.equal(v.objects[0].type, 'box'); assert.equal(v.objects[0].pos[0], 0); assert.equal(v.objects[0].physics, 'none'); assert.equal(v.objects[0].color, '#9D5CFF');
  assert.equal(v.controls[0].x, 100); assert.equal(v.controls[0].size, 36); assert.equal(v.settings.sun.el, 90); assert.deepEqual(v.globals, ['a.js']);
});

test('every preset game is valid and every script compiles', () => {
  for (const [name, make] of Object.entries(C.STARTERS)) {
    const d = make(); assert.ok(d.objects.length > 0, name);
    for (const [k, code] of Object.entries(d.scripts)) assert.ok(C.compileScript(code, k).ok, `${name}/${k}`);
    for (const o of d.objects) if (o.script) assert.ok(d.scripts[o.script], `${name}: missing ${o.script}`);
  }
  assert.equal(C.STARTERS['Coin Collector']().objects.filter(o => o.tag === 'coin').length, 10);
});

test('game systems and prefab scripts compile; dependencies exist', () => {
  for (const [k, v] of Object.entries(C.SYSTEMS)) { for (const [f, code] of Object.entries(v.scripts)) assert.ok(C.compileScript(code, f).ok, `${k}/${f}`); for (const n of v.needs || []) assert.ok(C.GAME_SCRIPTS[n], `${k} needs ${n}`); }
  for (const [k, code] of Object.entries(C.GAME_SCRIPTS)) assert.ok(C.compileScript(code, k).ok, k);
  for (const [k, code] of Object.entries(C.SCRIPT_TEMPLATES)) assert.ok(C.compileScript(code, k).ok, k);
});

test('AI output parsing: scene, scripts, controls, truncation detection', () => {
  const ai = C.parseAIOutput('Here you go\n<scene>```json\n{"name":"X","objects":[{"type":"box"}]}\n```</scene>\n<script name="enemy">\n```js\nself.update=()=>{}\n```\n</script><controls>[{"type":"button"}]</controls>');
  assert.equal(ai.scene.name, 'X'); assert.equal(ai.scripts['enemy.js'], 'self.update=()=>{}'); assert.ok(Array.isArray(ai.controls)); assert.ok(ai.notes.startsWith('Here you go'));
  assert.ok(C.aiOutputIncomplete('<script name="a.js">self.x=1')); assert.ok(!C.aiOutputIncomplete('<script name="a.js">x</script>'));
});

test('mergeSettings only accepts values of the right type', () => {
  const s = C.DEFAULT_SETTINGS(); C.mergeSettings(s, { sun: { el: 10, color: 5 }, fog: { on: false }, nope: 1 });
  assert.equal(s.sun.el, 10); assert.notEqual(s.sun.color, 5); assert.equal(s.fog.on, false); assert.equal(s.nope, undefined);
});
