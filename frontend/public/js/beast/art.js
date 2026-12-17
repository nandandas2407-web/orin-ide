/* Play-mode art layer: dresses primitive objects and adds scenery. Visual only, physics untouched. */
import * as THREE from 'three';
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o });
const G = { box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(0.5, 18, 14), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 18), cone: new THREE.ConeGeometry(0.5, 1, 9), rock: new THREE.DodecahedronGeometry(0.5), gem: new THREE.OctahedronGeometry(0.6), ring: new THREE.TorusGeometry(0.5, 0.08, 8, 28) };
function add(to, geo, mat, p = [0, 0, 0], s = [1, 1, 1], r) { const m = new THREE.Mesh(G[geo], mat); m.position.set(...p); m.scale.set(...s); if (r) m.rotation.set(...r); m.castShadow = m.receiveShadow = true; to.add(m); return m; }
const rnd = (a, b) => a + Math.random() * (b - a);
function tex(base, line, n, rx, ry) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},.07)`; x.fillRect(rnd(0, 128), rnd(0, 128), 3, 3); }
  if (line) { x.strokeStyle = line; x.lineWidth = n; x.strokeRect(0, 0, 128, 128); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function tree(to, x, y, z, s = 1) { const g = new THREE.Group(); add(g, 'cyl', M('#6b4226'), [0, 0.6, 0], [0.3, 1.2, 0.3]); for (let i = 0; i < 3; i++) add(g, 'cone', M(['#2f7d46', '#3a9455', '#48a862'][i]), [0, 1.5 + i * 0.55, 0], [1.8 - i * 0.4, 1.1, 1.8 - i * 0.4]); g.position.set(x, y, z); g.scale.setScalar(s); to.add(g); return g; }
function cloud(to, x, y, z) { const g = new THREE.Group(), m = M('#ffffff', { emissive: '#667', roughness: 1 }); for (let i = 0; i < 5; i++) add(g, 'ball', m, [i * 1.6 - 3, rnd(0, 0.7), rnd(-1, 1)], [rnd(2.5, 4), rnd(1.5, 2.5), 2.5]).castShadow = false; g.position.set(x, y, z); to.add(g); }

/* replace a primitive's look; returns a group in world units */
function skin(go) {
  const n = go.node, mesh = n.userData.mesh || n; if (!mesh.isMesh) return null;
  mesh.material = mesh.material.clone(); mesh.material.visible = false;
  const g = new THREE.Group(), s = n.scale; g.scale.set(1 / s.x, 1 / s.y, 1 / s.z);
  g.quaternion.copy(n.quaternion).invert(); n.add(g); return g;
}
const dress = {
  player(go, g, a) {
    const shirt = M(go.node.userData.mesh?.material.color || '#8b5cf6'), skinM = M('#e0ac82'), dark = M('#23232e');
    add(g, 'box', shirt, [0, 0.1, 0], [0.55, 0.65, 0.32]); add(g, 'ball', skinM, [0, 0.66, 0], [0.45, 0.45, 0.45]);
    add(g, 'box', dark, [0, 0.82, -0.02], [0.48, 0.16, 0.46]); add(g, 'box', dark, [0, 0.67, 0.21], [0.3, 0.08, 0.05]); add(g, 'box', dark, [0, 0.12, -0.24], [0.36, 0.45, 0.16]);
    a.limbs = [[-0.16, -0.22, dark], [0.16, -0.22, dark], [-0.39, 0.38, shirt], [0.39, 0.38, shirt]].map(([x, y, m]) => { const j = new THREE.Group(); j.position.set(x, y, 0); add(j, 'box', m, [0, -0.34, 0], [0.19, 0.66, 0.2]); add(j, 'box', y < 0 ? M('#fff') : skinM, [0, -0.68, y < 0 ? 0.06 : 0], [0.2, 0.13, y < 0 ? 0.32 : 0.2]); g.add(j); return j; });
  },
  coin(go, g) { const gold = M('#ffc928', { metalness: 0.85, roughness: 0.25, emissive: '#6b4a00' }); add(g, 'cyl', gold, [0, 0, 0], [0.8, 0.12, 0.8], [Math.PI / 2, 0, 0]); add(g, 'ring', gold, [0, 0, 0], [0.8, 0.8, 1.2]); add(g, 'gem', gold, [0, 0, 0], [0.3, 0.4, 0.2]); },
  gem(go, g) { add(g, 'gem', M('#38e8ff', { metalness: 0.4, roughness: 0.1, emissive: '#0a7c99' }), [0, 0, 0], [0.8, 1, 0.8]); },
  enemy(go, g) { const body = M('#d93a4a'), w = M('#fff'), k = M('#111'); add(g, 'ball', body, [0, 0, 0], [1, 0.9, 1]); for (const x of [-0.18, 0.18]) { add(g, 'ball', w, [x, 0.1, 0.42], [0.24, 0.24, 0.2]); add(g, 'ball', k, [x, 0.1, 0.52], [0.1, 0.12, 0.08]); add(g, 'cone', k, [x * 1.6, 0.5, 0], [0.18, 0.4, 0.18], [0, 0, -x * 2]); add(g, 'box', k, [x, -0.45, 0.05], [0.25, 0.14, 0.4]); } },
  target(go, g) { ['#e53935', '#fff', '#e53935', '#fff', '#e53935'].forEach((c, i) => add(g, 'cyl', M(c, { emissive: c, emissiveIntensity: 0.25 }), [0, 0, i * 0.012], [1.5 - i * 0.3, 0.14, 1.5 - i * 0.3], [Math.PI / 2, 0, 0])); add(g, 'ring', M('#9aa', { metalness: 0.8 }), [0, 0, 0], [1.55, 1.55, 1.5]); },
  obstacle(go, g) {
    const s = go.node.scale, paint = M(['#e53935', '#1e88e5', '#fbc02d', '#43a047'][Math.floor(rnd(0, 4))], { metalness: 0.5, roughness: 0.35 }), dark = M('#15151c'), lamp = M('#f33', { emissive: '#f00' });
    add(g, 'box', paint, [0, -0.45, 0], [s.x, 0.8, s.z + 0.6]); add(g, 'box', paint, [0, 0.3, 0], [s.x * 0.85, 0.7, s.z]); add(g, 'box', dark, [0, 0.35, 0], [s.x * 0.87, 0.45, s.z * 0.85]);
    for (const x of [-1, 1]) { for (const z of [-1, 1]) add(g, 'cyl', dark, [x * s.x / 2, -0.75, z * s.z / 2], [0.55, 0.3, 0.55], [0, 0, Math.PI / 2]); add(g, 'box', lamp, [x * s.x * 0.35, -0.35, (s.z + 0.6) / 2], [0.35, 0.18, 0.05]); }
  },
};

export function createArt(game) {
  const root = new THREE.Group(); game.scene.add(root);
  const P = game.player, fps = game.data.settings.camera.mode === 'first', runner = P && P.controller === false;
  game.hemi.intensity = Math.max(game.hemi.intensity, fps ? 1.3 : 1.1);
  if (P && !fps) P.node.rotation.y = Math.PI; // start facing away from the camera
  game.hemi.color.lerp(new THREE.Color('#fff'), 0.7); game.hemi.groundColor.set('#777788');
  if (fps) { game.hemi.intensity = 2; game.renderer.toneMappingExposure = 1.35; }
  const done = new Map(), bits = [], a = { limbs: null, t: 0 }, loop = [];
  const all = [...game.gos.values()];
  // surfaces
  for (const go of all) {
    const mesh = go.node.userData.mesh, s = go.node.scale;
    if (!mesh || !go.body || go.body.type !== 'static' || (go.tag && go.tag !== 'cover') || s.x < 1) continue;
    const c = '#' + mesh.material.color.getHexString(), flat = s.y <= 1.2 && s.x >= 4;
    mesh.material = M('#fff', { map: tex(c, 'rgba(0,0,0,.35)', flat ? 3 : 8, Math.max(1, s.x / 3), Math.max(1, (flat ? s.z : s.y) / 3)) });
  }
  if (runner) {
    const road = game.find?.('Road') || all.find(g => g.name === 'Road');
    if (road) road.node.userData.mesh.material = M('#fff', { map: tex('#30303a', null, 0, 3, 100) });
    const line = M('#f4f4f4'), win = tex('#2b3152', '#ffd98a', 26, 3, 6), post = M('#555a66');
    for (let i = 0; i < 20; i++) for (const x of [-1.5, 1.5]) loop.push({ o: add(root, 'box', line, [x, 0.02, -i * 6], [0.14, 0.02, 2.6]), span: 120 });
    for (let i = 0; i < 12; i++) for (const x of [-1, 1]) {
      const h = rnd(6, 18); loop.push({ o: add(root, 'box', M('#fff', { map: win }), [x * rnd(12, 16), h / 2, -i * 11], [7, h, 8]), span: 132 });
      const l = new THREE.Group(); add(l, 'cyl', post, [0, 2.2, 0], [0.16, 4.4, 0.16]); add(l, 'ball', M('#fff3c4', { emissive: '#ffd76a' }), [-x * 0.4, 4.4, 0], [0.5, 0.3, 0.5]); l.position.set(x * 6, 0, -i * 11); root.add(l); loop.push({ o: l, span: 132 });
    }
  } else if (fps) {
    const glow = M('#22d3ee', { emissive: '#22d3ee', emissiveIntensity: 0.45 });
    for (const z of [-23.4, 19.4]) for (const y of [0.3, 5.6]) add(root, 'box', glow, [0, y, z], [43, 0.12, 0.1]);
    for (const x of [-21.4, 21.4]) for (const y of [0.3, 5.6]) add(root, 'box', glow, [x, y, -2], [0.1, 0.12, 43]);
    const gun = a.gun = new THREE.Group(), steel = M('#3a3f4b', { metalness: 0.8, roughness: 0.3 });
    add(gun, 'box', steel, [0, 0, 0], [0.12, 0.14, 0.5]); add(gun, 'cyl', steel, [0, 0.03, -0.36], [0.07, 0.3, 0.07], [Math.PI / 2, 0, 0]); add(gun, 'box', M('#181a20'), [0, -0.14, 0.12], [0.09, 0.2, 0.12]); add(gun, 'box', M('#22d3ee'), [0, 0.085, 0], [0.03, 0.02, 0.3]); add(gun, 'ball', M('#e0ac82'), [0, -0.16, 0.12], [0.16, 0.14, 0.18]);
    a.flash = add(gun, 'gem', M('#ffd23f', { emissive: '#ffb300', emissiveIntensity: 1 }), [0, 0.03, -0.56], [0.16, 0.16, 0.28]);
    gun.position.set(0.28, -0.26, -0.65); game.camera.near = 0.05; game.camera.updateProjectionMatrix(); game.camera.add(gun); game.scene.add(game.camera);
    a.cross = document.createElement('div'); a.cross.textContent = '+'; a.cross.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#fff;font:28px monospace;pointer-events:none'; game.container.appendChild(a.cross);
  } else if (/^(Sky Islands|Coin Collector|Movement Gym)$/.test(game.data.name)) {
    for (let i = 0; i < 16; i++) cloud(root, rnd(-60, 60), rnd(14, 28), rnd(-90, 40));
    if (game.data.settings.floor.on) for (let i = 0; i < 40; i++) { const t = i / 40 * Math.PI * 2, r = rnd(26, 40); i % 4 ? tree(root, Math.cos(t) * r, 0, Math.sin(t) * r, rnd(0.9, 1.8)) : add(root, 'rock', M('#7d7f8c'), [Math.cos(t) * r, 0.5, Math.sin(t) * r], [rnd(1, 3), rnd(1, 2), rnd(1, 3)]); }
    else for (const go of all) { const s = go.node.scale, p = go.node.position; if (!/^Island/.test(go.name)) continue; add(root, 'cone', M('#6d5138'), [p.x, p.y - s.y / 2 - 2, p.z], [s.x, 4, s.z], [Math.PI, 0, 0]); for (const x of [-1, 1]) tree(root, p.x + x * (s.x / 2 - 0.5), p.y + s.y / 2, p.z - s.z / 2 + 0.5, 0.7); }
  }
  return {
    step(dt) {
      a.t += dt;
      const alive = new Set();
      for (const go of game.gos.values()) {
        const kind = go === game.player ? 'player' : go.tag; if (!dress[kind]) continue; alive.add(go);
        let d = done.get(go);
        if (!d) { const g = skin(go); if (!g) continue; dress[kind](go, g, a); done.set(go, d = { g, kind, pos: go.node.position.clone() }); }
        d.pos.copy(go.node.position);
      }
      // burst when something is collected or destroyed near the player
      for (const [go, d] of done) if (!alive.has(go)) {
        done.delete(go); if (d.kind === 'obstacle' || (game.player && d.pos.z > game.player.node.position.z + 8)) continue;
        const m = M({ coin: '#ffd23f', gem: '#38e8ff' }[d.kind] || '#ff5252', { emissive: '#553300' });
        for (let i = 0; i < 16; i++) { const o = add(root, 'box', m, d.pos.toArray(), [0.14, 0.14, 0.14]); bits.push({ o, v: new THREE.Vector3(rnd(-4, 4), rnd(1, 6), rnd(-4, 4)), life: 0.7 }); }
      }
      for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.life -= dt; b.v.y -= 14 * dt; b.o.position.addScaledVector(b.v, dt); if (b.life <= 0) { root.remove(b.o); bits.splice(i, 1); } }
      const pl = game.player;
      if (pl?.body && a.limbs) { const v = Math.hypot(pl.body.vel[0], pl.body.vel[2]); a.run = (a.run || 0) + dt * v * 1.7; const s = Math.sin(a.run) * Math.min(1, v * 0.14); a.limbs.forEach((l, i) => { l.rotation.x = pl.body.onGround ? (i === 0 || i === 3 ? s : -s) : -0.6; }); }
      if (runner && pl) { for (const l of loop) while (l.o.position.z > pl.node.position.z + 14) l.o.position.z -= l.span; const d = done.get(pl); if (d) d.g.rotation.y = Math.PI; }
      if (a.gun) { const fire = game.input.button('shoot'); a.flash.visible = fire && Math.sin(a.t * 45) > 0; a.gun.position.z = -0.65 + (fire ? Math.abs(Math.sin(a.t * 22)) * 0.06 : 0); a.gun.position.y = -0.26 + Math.sin(a.t * 2) * 0.006; }
    },
    dispose() { game.scene.remove(root); if (a.gun) game.camera.remove(a.gun); a.cross?.remove(); },
  };
}
