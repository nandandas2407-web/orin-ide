/* ================================================================
   BEAST MODE EDITOR — a Unity/Godot-style 3D game maker that works with touch.
   Hierarchy · Scene view + gizmos · Inspector · Library (drag & drop) · Lighting & effects
   Mobile controls designer · Script editor · AI game builder · Console · Play · Export
   ================================================================ */
import { Game, THREE, isModelPath } from './runtime.js';
import { initCopilot } from './copilot.js';
import { ControlsOverlay } from './controls.js';
import {
  InputState, STARTERS, STARTER_INFO, SKY_PRESETS, CONTROL_PRESETS, SCRIPT_TEMPLATES, GAME_SCRIPTS, validateScene, makeObject, newId,
  parseAIOutput, aiOutputIncomplete, BEAST_API_DOC, compileScript, DEFAULT_SETTINGS,
} from './core.js';

const $ = (s, r) => (r || S.root).querySelector(s);
const $$ = (s, r) => [...(r || S.root).querySelectorAll(s)];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const I = (n) => (window.Ico ? window.Ico(n) : '');
const toast = (m, t, ms) => { try { window.toast(m, t || 'inf', ms || 2200); } catch { /* ignore */ } };
const ICON = { box: 'layers', sphere: 'dot', cylinder: 'layers', cone: 'flag', plane: 'file', capsule: 'users', torus: 'refresh', model: 'bot', empty: 'dot', pointlight: 'spark', spotlight: 'spark' };

const S = {
  root: null, project: null, game: null, orbit: null, tc: null, box: null, sel: null, hist: [], hi: -1, saveT: 0, histT: 0,
  playing: false, aiRef: '', assets: [], ctlUI: null, selCtl: null, script: null, tool: 'translate', snap: false, logs: [], errs: 0, ai: { busy: false, ctl: null }, cycle: 0,
};
const D = () => S.game.data;
const assetUrl = (p) => `/api/preview/${encodeURIComponent(S.project)}/${String(p).split('/').map(encodeURIComponent).join('/')}`;

/* ───────────────────────── prefabs ───────────────────────── */
const PREFABS = [
  { name: 'Ground', icon: 'layers', make: (p) => [makeObject('box', 'Ground', { pos: [p[0], -0.5, p[2]], scl: [40, 1, 40], color: '#3b8f5a', physics: 'static', castShadow: false })] },
  { name: 'Wall', icon: 'layers', make: (p) => [makeObject('box', 'Wall', { pos: [p[0], 1.5, p[2]], scl: [6, 3, 0.6], color: '#7C3AED', physics: 'static' })] },
  { name: 'Platform', icon: 'layers', make: (p) => [makeObject('box', 'Platform', { pos: [p[0], 1, p[2]], scl: [4, 0.5, 4], color: '#22d3ee', physics: 'static' })] },
  { name: 'Stairs', icon: 'layers', make: (p) => Array.from({ length: 8 }, (_, i) => makeObject('box', 'Step ' + (i + 1), { pos: [p[0], 0.15 + i * 0.3, p[2] - i * 1.1], scl: [3, 0.3 + i * 0.3, 1.1], color: i % 2 ? '#a78bfa' : '#8b5cf6', physics: 'static' })) },
  { name: 'Player', icon: 'users', make: (p) => [makeObject('capsule', 'Player', { pos: [p[0], 1.2, p[2]], color: '#c9a6ff', physics: 'player', tag: 'player' })] },
  { name: 'Coin', icon: 'spark', script: 'collect.js', make: (p) => [makeObject('torus', 'Coin', { pos: [p[0], 1.2, p[2]], scl: [0.5, 0.5, 0.5], rot: [Math.PI / 2, 0, 0], color: '#ffd23f', emissive: '#ffb300', emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.25, physics: 'trigger', tag: 'coin', script: 'collect.js' })] },
  { name: 'Enemy', icon: 'bug', script: 'enemy_patrol.js', make: (p) => [makeObject('sphere', 'Enemy', { pos: [p[0], 0.6, p[2]], color: '#ef4444', physics: 'trigger', tag: 'enemy', script: 'enemy_patrol.js' })] },
  { name: 'Bounce pad', icon: 'up', script: 'bounce.js', make: (p) => [makeObject('cylinder', 'Bounce Pad', { pos: [p[0], 0.15, p[2]], scl: [2, 0.3, 2], color: '#ec4899', emissive: '#ec4899', emissiveIntensity: 0.6, physics: 'trigger', tag: 'bounce', script: 'bounce.js' })] },
  { name: 'Moving platform', icon: 'swap', script: 'mover.js', make: (p) => [makeObject('box', 'Moving Platform', { pos: [p[0], 1, p[2]], scl: [4, 0.5, 4], color: '#f59e0b', physics: 'static', script: 'mover.js' })] },
  { name: 'Checkpoint', icon: 'flag', script: 'checkpoint.js', make: (p) => [makeObject('cylinder', 'Checkpoint', { pos: [p[0], 0.7, p[2]], scl: [1.2, 1.4, 1.2], color: '#fbbf24', physics: 'trigger', tag: 'checkpoint', script: 'checkpoint.js' })] },
  { name: 'Goal', icon: 'flag', script: 'goal.js', make: (p) => [makeObject('cone', 'Goal', { pos: [p[0], 1.1, p[2]], scl: [1.4, 2.2, 1.4], color: '#fde047', emissive: '#facc15', emissiveIntensity: 0.9, physics: 'trigger', tag: 'goal', script: 'goal.js' })] },
  { name: 'Point light', icon: 'spark', make: (p) => [makeObject('pointlight', 'Point Light', { pos: [p[0], 3, p[2]], light: { intensity: 60, color: '#ffd9a0', distance: 30 } })] },
  { name: 'Spot light', icon: 'spark', make: (p) => [makeObject('spotlight', 'Spot Light', { pos: [p[0], 5, p[2]], light: { intensity: 120, color: '#ffffff', distance: 40 } })] },
  { name: 'Empty', icon: 'dot', make: (p) => [makeObject('empty', 'Empty', { pos: p.slice() })] },
];
const PRIMS = ['box', 'sphere', 'cylinder', 'cone', 'plane', 'capsule', 'torus'];

/* ───────────────────────── open / close ───────────────────────── */
export const Beast = {
  async open(project) {
    if (S.root) return;
    S.project = project;
    S.root = document.createElement('div'); S.root.id = 'beast-root'; S.root.className = 'bm';
    S.root.innerHTML = TEMPLATE; document.body.appendChild(S.root); document.body.classList.add('bm-open');
    wireShell(); showLoading('Loading 3D engine…');
    try {
      await boot();
    } catch (e) {
      console.error(e);
      $('#bm-view').innerHTML = `<div class="bm-fatal"><h3>3D engine could not start</h3><p>${esc(e.message)}</p><p class="bm-dim">Beast Mode downloads three.js (~2 MB) once and caches it locally. Connect to the internet, then retry, or run <code>npm run vendor:three</code>.</p><button class="bm-btn pri" id="bm-retry">Retry download</button></div>`;
      $('#bm-retry').addEventListener('click', async () => { $('#bm-retry').textContent = 'Downloading…'; try { await fetch('/api/beast/prefetch', { method: 'POST' }); } catch { /* ignore */ } location.reload(); });
    } finally { hideLoading(); }
  },
  close() {
    if (!S.root) return;
    flushSave(); try { S.game && S.game.dispose(); } catch { /* ignore */ }
    window.removeEventListener('keydown', onKey); S.root.remove(); S.root = null; S.game = null; S.orbit = null; S.tc = null; document.body.classList.remove('bm-open');
  },
};

async function boot() {
  const game = new Game({ container: $('#bm-view'), data: { name: 'Untitled' }, assetUrl, mode: 'edit', log: log });
  S.game = game;
  const [{ OrbitControls }, { TransformControls }] = await Promise.all([import('three/addons/controls/OrbitControls.js'), import('three/addons/controls/TransformControls.js')]);
  const orbit = new OrbitControls(game.camera, game.canvas); orbit.enableDamping = true; orbit.dampingFactor = 0.12; orbit.target.set(0, 1, 0); orbit.maxPolarAngle = Math.PI * 0.495;
  orbit.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }; orbit.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  S.orbit = orbit;
  const tc = new TransformControls(game.camera, game.canvas); tc.setSize(1.1); S.tc = tc; game.scene.add(tc);
  tc.addEventListener('dragging-changed', (e) => { orbit.enabled = !e.value; });
  tc.addEventListener('objectChange', () => { const d = selDef(), n = S.game.nodes.get(S.sel); if (!d || !n) return; d.pos = [n.position.x, n.position.y, n.position.z].map(r3); d.rot = [n.rotation.x, n.rotation.y, n.rotation.z].map(r3); d.scl = [n.scale.x, n.scale.y, n.scale.z].map(r3); syncTransformInputs(); scheduleSave(); });
  tc.addEventListener('mouseUp', () => pushHist());
  game.onFrame = () => {
    if (!game.playing) orbit.update(); // never fight the game camera
    if (S.box) S.box.update();
    if (S.cycle) { const s = D().settings; s.sun.az = (s.sun.az + 0.35) % 360; s.sun.el = 8 + (Math.sin(performance.now() / 4000) * 0.5 + 0.5) * 70; S.game.applySettings(); }
  };
  game.onPlayChange = (on) => { S.playing = on; S.root.classList.toggle('bm-playing', on); orbit.enabled = !on; tc.enabled = !on; tc.visible = !on; if (S.box) S.box.visible = !on; };
  wireViewport();
  window.addEventListener('keydown', onKey); window.__beastEditor = S;

  // load project data or offer presets
  let data = null;
  await refreshAssets();
  try {
    const tr = await API.getTree(S.project); let has = false;
    (function walk(items) { for (const i of items || []) { if (i.path === 'game/scene.json') has = true; if (i.children) walk(i.children); } })(tr.tree);
    if (has) { const r = await API.readFile(S.project, 'game/scene.json'); if (r && typeof r.content === 'string') data = JSON.parse(r.content); }
  } catch { /* none yet */ }
  if (data) { await loadData(data); pushHist(true); } else { await loadData(STARTERS['Sky Islands (3D platformer)']()); pushHist(true); openPresets(true); }
  setupCopilot(); renderAll(); log('log', 'Beast Mode ready. Drag items from the Library into the scene, or tap them to add.');
}

/* ───────────────────────── data / history / save ───────────────────────── */
async function loadData(d, keepSel) {
  await S.game.rebuild(d);
  select(keepSel && S.game.nodes.has(S.sel) ? S.sel : null);
  if (!S.script || !D().scripts[S.script]) S.script = Object.keys(D().scripts)[0] || null;
  const f = S.game.frame(D().objects.find(o => o.physics === 'player')?.id); if (f && S.orbit) { S.orbit.target.copy(f.target); S.game.camera.position.set(f.target.x + 9, f.target.y + 7, f.target.z + 11); }
}
function scheduleSave() { clearTimeout(S.saveT); S.saveT = setTimeout(flushSave, 700); setSaveState('Unsaved'); }
async function flushSave() {
  clearTimeout(S.saveT); if (!S.game || !S.project) return;
  try { await API.writeFile(S.project, 'game/scene.json', JSON.stringify(D(), null, 1)); setSaveState('Saved'); } catch (e) { setSaveState('Save failed'); }
}
function setSaveState(t) { const el = S.root && $('#bm-save'); if (el) el.textContent = t; }
function pushHist(force) {
  clearTimeout(S.histT);
  const doit = () => { const j = JSON.stringify(D()); if (S.hist[S.hi] === j) return; S.hist = S.hist.slice(0, S.hi + 1); S.hist.push(j); if (S.hist.length > 60) S.hist.shift(); S.hi = S.hist.length - 1; updateUndoBtns(); };
  force ? doit() : (S.histT = setTimeout(doit, 300));
}
async function undo(dir) {
  clearTimeout(S.histT); const j = JSON.stringify(D()); if (S.hist[S.hi] !== j) pushHist(true);
  const ni = S.hi + dir; if (ni < 0 || ni >= S.hist.length) return;
  S.hi = ni; await loadData(JSON.parse(S.hist[ni]), true); renderAll(); scheduleSave(); updateUndoBtns();
}
function updateUndoBtns() { if (!S.root) return; $('#bm-undo').disabled = S.hi <= 0; $('#bm-redo').disabled = S.hi >= S.hist.length - 1; }
function commit(def, rebuild) { if (def) S.game.refreshObject(def); scheduleSave(); pushHist(); if (rebuild) renderHierarchy(); }
const r3 = (v) => Math.round(v * 1000) / 1000;
const selDef = () => (S.sel ? D().objects.find(o => o.id === S.sel) : null);

/* ───────────────────────── selection / objects ───────────────────────── */
function select(id) {
  S.sel = id;
  if (S.box) { S.game.scene.remove(S.box); S.box = null; }
  const n = id && S.game.nodes.get(id);
  if (S.tc) { S.tc.detach(); if (n && !S.playing) { S.tc.attach(n); S.tc.setMode(S.tool); } }
  if (n) { S.box = new THREE.BoxHelper(n, 0x9d5cff); S.game.scene.add(S.box); }
  if (S.root) { renderHierarchy(); renderInspector(); }
}

async function addDef(defs, { at } = {}) {
  const arr = Array.isArray(defs) ? defs : [defs];
  for (const d of arr) { D().objects.push(d); await S.game.addObject(d); }
  // make sure the scripts these objects use exist
  for (const d of arr) if (d.script && !D().scripts[d.script] && GAME_SCRIPTS[d.script]) D().scripts[d.script] = GAME_SCRIPTS[d.script];
  const first = arr[0];
  if (first.type === 'model') await fitModel(first);
  select(first.id); pushHist(true); scheduleSave(); renderScripts();
  return first;
}
async function fitModel(d) {
  const b = S.game.boundsOf(d.id); if (!b || b.isEmpty()) return;
  const size = b.getSize(new THREE.Vector3()); const m = Math.max(size.x, size.y, size.z);
  if (m > 25 || m < 0.2) { const k = 2 / m; d.scl = [r3(d.scl[0] * k), r3(d.scl[1] * k), r3(d.scl[2] * k)]; S.game.applyTransform(d); }
  const b2 = S.game.boundsOf(d.id); if (b2) { d.pos[1] = r3(d.pos[1] - b2.min.y + 0); S.game.applyTransform(d); }
}
function viewCenterGround() { const r = S.game.canvas.getBoundingClientRect(); return S.game.groundPoint(r.left + r.width / 2, r.top + r.height / 2); }
function removeSel() { const d = selDef(); if (!d) return; D().objects = D().objects.filter(o => o !== d); S.game.removeObject(d.id); select(null); pushHist(true); scheduleSave(); }
async function duplicateSel() {
  const d = selDef(); if (!d) return; const c = JSON.parse(JSON.stringify(d)); c.id = newId(); c.name = d.name + ' copy'; c.pos = [d.pos[0] + 1.5, d.pos[1], d.pos[2] + 1.5];
  await addDef(c);
}
function focusSel() { const f = S.game.frame(S.sel); if (!f) return; S.orbit.target.copy(f.target); const dir = S.game.camera.position.clone().sub(f.target).normalize(); S.game.camera.position.copy(f.target.clone().addScaledVector(dir, f.distance)); }

/* ───────────────────────── viewport interaction ───────────────────────── */
function wireViewport() {
  const cv = S.game.canvas; let down = null;
  cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now(), tcAxis: S.tc && S.tc.axis }; });
  cv.addEventListener('pointerup', e => {
    if (!down || S.playing) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; const gizmo = down.tcAxis || (S.tc && S.tc.dragging); down = null;
    if (moved < 7 && dt < 450 && !gizmo) { const id = S.game.pick(e.clientX, e.clientY); select(id); }
  });
  // native file drop (desktop): import and place
  const v = $('#bm-view');
  ['dragenter', 'dragover'].forEach(ev => v.addEventListener(ev, e => { e.preventDefault(); v.classList.add('drop'); }));
  v.addEventListener('dragleave', () => v.classList.remove('drop'));
  v.addEventListener('drop', async e => { e.preventDefault(); v.classList.remove('drop'); if (e.dataTransfer.files.length) await importFiles([...e.dataTransfer.files], [e.clientX, e.clientY]); });
}
function onKey(e) {
  if (e.key === 'Escape' && S.root) { const m = S.root.querySelector('.bm-modal'); if (m) { m.remove(); return; } if (S.playing) { stop(); return; } }
  if (!S.root || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || S.playing) return;
  const k = e.key.toLowerCase(), m = e.ctrlKey || e.metaKey;
  if (m && k === 'z') { e.preventDefault(); undo(e.shiftKey ? 1 : -1); } else if (m && k === 'y') { e.preventDefault(); undo(1); } else if (m && k === 'd') { e.preventDefault(); duplicateSel(); } else if (m && k === 's') { e.preventDefault(); flushSave(); toast('Saved', 'ok'); }
  else if (k === 'delete' || k === 'backspace') removeSel(); else if (k === 'w') setTool('translate'); else if (k === 'e') setTool('rotate'); else if (k === 'r') setTool('scale'); else if (k === 'f') focusSel();
}
function setTool(t) { S.tool = t; if (S.tc) S.tc.setMode(t); $$('.bm-tool').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); }

/* ───────────────────────── assets / import ───────────────────────── */
const kindOf = (p) => /\.(glb|gltf|fbx|obj|dae|stl|ply)$/i.test(p) ? 'model' : /\.(hdr|exr)$/i.test(p) ? 'env' : /\.(png|jpe?g|webp|gif|bmp|svg|tga|tiff?|avif)$/i.test(p) ? 'texture' : /\.(mp3|wav|ogg|m4a|aac|flac|opus)$/i.test(p) ? 'audio' : 'other';
const WEB_IMG = /\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i;
const safeSeg = (s) => String(s).replace(/[^\w.\- ]+/g, '_').replace(/^\.+/, '_').slice(0, 80) || 'file';
const fmtSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n > 1024 ? Math.round(n / 1024) + ' KB' : (n || 0) + ' B');
async function refreshAssets() {
  try {
    const r = await API.getTree(S.project); const out = [];
    (function walk(items) { for (const i of items || []) { if (i.type === 'file' && i.path.startsWith('game/assets/')) out.push({ path: i.path, name: i.name, kind: kindOf(i.name), size: i.size }); if (i.children) walk(i.children); } })(r.tree);
    S.assets = out;
  } catch { S.assets = []; }
  if (S.root) renderAssets();
}
async function importFiles(files, dropAt) {
  if (!files.length) return; showLoading(`Importing ${files.length} file${files.length > 1 ? 's' : ''}…`);
  const added = []; const bad = [];
  try {
    // ZIP packs are unpacked on the server (folders preserved) — ideal for glTF with textures, or whole asset packs
    for (const f of files.filter(f => /\.zip$/i.test(f.name))) {
      const r = await fetch(`/api/import-assets-zip?project=${encodeURIComponent(S.project)}&dir=game/assets`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: f });
      const j = await r.json().catch(() => ({ error: 'bad response' }));
      if (j.error) { bad.push(`${f.name}: ${j.error}`); continue; } added.push(...(j.files || []));
    }
    const rest = files.filter(f => !/\.zip$/i.test(f.name)); let idx = 0;
    const worker = async () => {
      while (idx < rest.length) {
        const f = rest[idx++]; const rel = (f.webkitRelativePath || '').split('/').filter(Boolean); const parts = rel.length > 1 ? rel.slice(1) : [f.name];   // folder import keeps sub-folders
        const dest = 'game/assets/' + parts.map(safeSeg).join('/');
        try { const res = await API.uploadAsset(S.project, f, dest); if (res && res.error) bad.push(`${f.name}: ${res.error}`); else added.push(dest); } catch (err) { bad.push(`${f.name}: ${err.message}`); }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    await refreshAssets(); try { FileTree.refresh(); } catch { /* ignore */ }
  } finally { hideLoading(); }
  for (const m of bad.slice(0, 3)) toast(m, 'err', 4500);
  const by = (k) => added.filter(p => kindOf(p) === k);
  const dropObj = dropAt ? S.game.pick(dropAt[0], dropAt[1]) : null; const target = dropObj ? D().objects.find(o => o.id === dropObj) : selDef();
  const models = by('model'); const pos = dropAt ? S.game.groundPoint(dropAt[0], dropAt[1]) : viewCenterGround();
  if (models.length) await addModel(models[0], pos);
  else if (by('texture').length && target) { target.map = by('texture')[0]; commit(target); renderInspector(); }
  if (by('env').length) { D().settings.env.map = by('env')[0]; D().settings.env.background = false; await S.game.applySettings(); renderLighting(); scheduleSave(); pushHist(true); }
  if (by('audio').length && !D().settings.music.file) { D().settings.music.file = by('audio')[0]; renderLighting(); scheduleSave(); pushHist(true); }
  const parts = ['model', 'texture', 'env', 'audio', 'other'].map(k => [k, by(k).length]).filter(([, n]) => n).map(([k, n]) => `${n} ${{ model: 'model', texture: 'texture', env: 'sky/env', audio: 'audio', other: 'other' }[k]}${n > 1 ? 's' : ''}`);
  if (added.length) toast(`Imported ${parts.join(', ')}${models.length ? ' — model added to the scene' : ''}`, 'ok', 3500);
  const gltf = added.find(p => /\.gltf$/i.test(p)); if (gltf && !added.some(p => /\.(bin|png|jpe?g|webp)$/i.test(p))) toast('This .gltf may need its .bin and texture files too — import them together, or as a ZIP.', 'wrn', 6000);
}
async function deleteAsset(path) {
  if (!confirm('Delete ' + path.split('/').pop() + ' from the project?')) return;
  try { await API.deleteFile(S.project, path); } catch { /* ignore */ }
  D().objects.forEach(o => { for (const k of ['model', 'map', 'normalMap', 'roughMap', 'emissiveMap']) if (o[k] === path) o[k] = ''; });
  const s = D().settings; if (s.env.map === path) s.env.map = ''; if (s.music.file === path) s.music.file = '';
  await refreshAssets(); await S.game.rebuild(D()); renderAll(); scheduleSave(); pushHist(true);
}
let _preview = null;
function previewAudio(path) { try { if (_preview) { _preview.pause(); _preview = null; } const a = new Audio(assetUrl(path)); a.volume = 0.6; a.play().catch(() => {}); _preview = a; setTimeout(() => { if (_preview === a) { a.pause(); _preview = null; } }, 8000); } catch { /* ignore */ } }
async function addModel(path, pos) {
  const name = path.split('/').pop().replace(/\.[^.]+$/, '');
  return addDef(makeObject('model', name, { pos: pos.slice(), model: path, physics: 'none' }));
}
async function addTextureTo(path) { const d = selDef(); if (!d) { toast('Select an object first', 'wrn'); return; } d.map = path; commit(d); renderInspector(); }

/* ───────────────────────── library drag & drop ───────────────────────── */
function wireLibrary() {
  const lib = $('#bm-lib');
  lib.addEventListener('pointerdown', e => {
    if (e.target.closest('.bm-del')) return; const it = e.target.closest('.bm-item'); if (!it || it.dataset.noadd) return;
    const start = { x: e.clientX, y: e.clientY }; let ghost = null, active = false, timer = null; const touch = e.pointerType !== 'mouse';
    const begin = () => { active = true; it.classList.add('drag'); ghost = document.createElement('div'); ghost.className = 'bm-ghost'; ghost.innerHTML = it.innerHTML; document.body.appendChild(ghost); try { it.setPointerCapture(e.pointerId); } catch { /* ignore */ } if (navigator.vibrate) navigator.vibrate(10); };
    if (touch) timer = setTimeout(begin, 230);
    const move = (ev) => {
      const d = Math.hypot(ev.clientX - start.x, ev.clientY - start.y);
      if (!active) { if (!touch && d > 4) begin(); else if (touch && d > 10) { clearTimeout(timer); cleanup(); } }
      if (active) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; const over = overView(ev); $('#bm-view').classList.toggle('drop', over); ev.preventDefault(); }
    };
    const up = async (ev) => {
      clearTimeout(timer); const wasActive = active; cleanup();
      if (wasActive) { if (overView(ev)) await dropItem(it, S.game.groundPoint(ev.clientX, ev.clientY), ev); }
      else if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 8) await dropItem(it, viewCenterGround());
    };
    const tm = (ev) => { if (active) ev.preventDefault(); }; window.addEventListener('touchmove', tm, { passive: false });
    const cleanup = () => { window.removeEventListener('touchmove', tm); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cleanup); if (ghost) ghost.remove(); it.classList.remove('drag'); $('#bm-view').classList.remove('drop'); active = false; };
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cleanup);
  });
}
function overView(ev) { const r = $('#bm-view').getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; }
async function dropItem(it, pos, ev) {
  const k = it.dataset.kind, v = it.dataset.v;
  if (k === 'prim') await addDef(makeObject(v, v[0].toUpperCase() + v.slice(1), { pos: [pos[0], v === 'plane' ? 0.01 : 0.5, pos[2]] }));
  else if (k === 'prefab') await addDef(PREFABS.find(p => p.name === v).make(pos));
  else if (k === 'model') await addModel(v, pos);
  else if (k === 'texture') { const id = ev ? S.game.pick(ev.clientX, ev.clientY) : null; if (id) select(id); await addTextureTo(v); }
  else if (k === 'env') { D().settings.env.map = v; await S.game.applySettings(); renderLighting(); scheduleSave(); pushHist(true); toast('Sky lighting set', 'ok'); }
  else if (k === 'audio') { if (ev && !overView(ev)) previewAudio(v); else { D().settings.music.file = v; renderLighting(); scheduleSave(); pushHist(true); toast('Background music set', 'ok'); } }
}

/* ───────────────────────── panels: rendering ───────────────────────── */
function renderAll() { renderHierarchy(); renderLibrary(); renderAssets(); renderInspector(); renderLighting(); renderGame(); renderControls(); renderScripts(); updateUndoBtns(); $('#bm-name').value = D().name; }

function renderHierarchy() {
  const q = ($('#bm-hsearch').value || '').toLowerCase(); const list = $('#bm-hier');
  list.innerHTML = D().objects.filter(o => !q || o.name.toLowerCase().includes(q)).map(o =>
    `<div class="bm-row ${o.id === S.sel ? 'on' : ''}" data-id="${o.id}"><span class="bm-ic">${I(ICON[o.type] || 'dot')}</span><span class="bm-nm">${esc(o.name)}</span>${o.physics !== 'none' ? `<i class="bm-tag">${o.physics}</i>` : ''}${o.script ? `<span class="bm-ic dim" title="${esc(o.script)}">${I('pencil')}</span>` : ''}<button class="bm-eye" data-eye="${o.id}" aria-label="Toggle visibility">${I(o.visible ? 'eye' : 'ban')}</button></div>`).join('') || '<div class="bm-empty">Scene is empty — drag something in.</div>';
  $('#bm-hcount').textContent = D().objects.length;
}

function renderLibrary() {
  $('#bm-lib-objects').innerHTML = askRow('library', 'Ask AI… e.g. “add a forest of 30 trees”') +
    `<div class="bm-sec">Shapes</div><div class="bm-grid">${PRIMS.map(p => `<div class="bm-item" data-kind="prim" data-v="${p}"><span class="bm-ico3 ${p}"></span><b>${p}</b></div>`).join('')}</div>` +
    `<div class="bm-sec">Game objects</div><div class="bm-grid">${PREFABS.map(p => `<div class="bm-item" data-kind="prefab" data-v="${esc(p.name)}">${I(p.icon)}<b>${esc(p.name)}</b></div>`).join('')}</div>` +
    `<div class="bm-hint">Tap to add at the centre of the view · hold and drag onto the scene</div>`;
  $('#bm-lib-games').innerHTML = Object.keys(STARTERS).map(n => { const inf = STARTER_INFO[n] || {}; return `<button class="bm-card" data-game="${esc(n)}">${I(inf.icon || 'play')}<div><b>${esc(n)}</b><span>${esc(inf.desc || '')}</span></div></button>`; }).join('');
}
function renderAssets() {
  const box = $('#bm-lib-assets'); if (!box) return;
  const del = (x) => `<button class="bm-del" data-del="${esc(x.path)}" aria-label="Delete ${esc(x.name)}" title="Delete">${I('x')}</button>`;
  const tile = (x) => {
    const sz = `<small>${fmtSize(x.size)}</small>`;
    if (x.kind === 'texture') return `<div class="bm-item tex" data-kind="texture" data-v="${esc(x.path)}" title="${esc(x.path)}">${del(x)}${WEB_IMG.test(x.name) ? `<img loading="lazy" src="${assetUrl(x.path)}" alt="">` : `<span class="bm-ph">${I('image')}</span>`}<b>${esc(x.name)}</b>${sz}</div>`;
    if (x.kind === 'model') return `<div class="bm-item" data-kind="model" data-v="${esc(x.path)}" title="${esc(x.path)}">${del(x)}${I('bot')}<b>${esc(x.name)}</b>${sz}</div>`;
    if (x.kind === 'env') return `<div class="bm-item" data-kind="env" data-v="${esc(x.path)}" title="${esc(x.name)} — tap to use as sky lighting">${del(x)}${I('globe')}<b>${esc(x.name)}</b>${sz}</div>`;
    if (x.kind === 'audio') return `<div class="bm-item" data-kind="audio" data-v="${esc(x.path)}" title="${esc(x.name)} — tap to preview, drag onto the scene to use as music">${del(x)}${I('play')}<b>${esc(x.name)}</b>${sz}</div>`;
    return `<div class="bm-item" data-noadd="1" title="${esc(x.path)}">${del(x)}${I('file')}<b>${esc(x.name)}</b>${sz}</div>`;
  };
  const grp = (kind, title) => { const a = S.assets.filter(x => x.kind === kind); return a.length ? `<div class="bm-sec">${title} <i>${a.length}</i></div><div class="bm-grid">${a.map(tile).join('')}</div>` : ''; };
  const total = S.assets.reduce((n, a) => n + (a.size || 0), 0);
  box.innerHTML = `<div class="bm-drop"><div class="bm-btnrow" style="justify-content:center"><button class="bm-btn pri" id="bm-import">${I('up')} Files</button><button class="bm-btn" id="bm-import-dir">${I('folder')} Folder</button></div><div class="bm-dim">Models: GLB GLTF FBX OBJ DAE STL PLY · Textures: PNG JPG WEBP TGA TIFF GIF · Sky: HDR EXR · Audio: MP3 WAV OGG · <b>ZIP packs</b> (unpacked with folders) · anything else is stored too.<br>You can also drop files straight onto the scene.</div></div>`
    + (grp('model', '3D models') + grp('texture', 'Textures — drop onto an object to apply') + grp('env', 'Sky / environment lighting') + grp('audio', 'Audio') + grp('other', 'Other files') || '<div class="bm-empty">No assets yet.</div>')
    + (S.assets.length ? `<div class="bm-hint">${S.assets.length} files · ${fmtSize(total)} in game/assets/</div>` : '');
  $('#bm-import').addEventListener('click', () => $('#bm-file').click()); $('#bm-import-dir').addEventListener('click', () => $('#bm-dir').click());
}

/* ----- inspector ----- */
const askRow = (ctx, ph) => `<div class="bm-askw"><div class="bm-ask" data-ctx="${ctx}"><input type="text" enterkeyhint="send" placeholder="${esc(ph)}" aria-label="Ask AI"><button type="button" aria-label="Ask AI">${I('spark')}</button></div><div class="bm-ask-s"></div></div>`;
const field = (label, inner) => `<label class="bm-f"><span>${label}</span>${inner}</label>`;
function renderInspector() {
  const box = $('#bm-insp'); const d = selDef();
  if (!d) { box.innerHTML = askRow('inspector', 'Ask AI… e.g. “add a robot player”') + `<div class="bm-empty">Select an object in the scene or hierarchy.<br><span class="bm-dim">Tap an object to select it. Move / rotate / scale with the gizmo.</span></div>`; return; }
  const scripts = Object.keys(D().scripts);
  const textures = S.assets.filter(a => a.kind === 'texture'), models = S.assets.filter(a => a.kind === 'model');
  const anims = (S.game.nodes.get(d.id)?.userData.anims || []).map(a => a.name);
  const isLight = d.type.endsWith('light'), isPrim = PRIMS.includes(d.type);
  box.innerHTML = askRow('inspector', 'Ask AI about “' + d.name + '”… e.g. make it glow') + `
    <div class="bm-ihead"><span class="bm-ic">${I(ICON[d.type] || 'dot')}</span><input class="bm-in bm-big" id="i-name" value="${esc(d.name)}"><i class="bm-tag">${d.type}</i></div>
    <div class="bm-btnrow"><button class="bm-btn" id="i-dup">${I('copy')} Duplicate</button><button class="bm-btn" id="i-focus">${I('search')} Focus</button><button class="bm-btn dng" id="i-del">${I('trash')} Delete</button></div>
    <div class="bm-grp"><div class="bm-gh">Transform</div>
      ${['pos', 'rot', 'scl'].map(k => `<div class="bm-v3"><span class="bm-v3l">${{ pos: 'Position', rot: 'Rotation°', scl: 'Scale' }[k]}</span>${[0, 1, 2].map(i => `<input class="bm-in num" type="number" inputmode="decimal" step="${k === 'rot' ? 5 : 0.1}" data-tf="${k}" data-i="${i}" value="${k === 'rot' ? r3(d.rot[i] * 180 / Math.PI) : r3(d[k][i])}">`).join('')}</div>`).join('')}
      <div class="bm-btnrow"><label class="bm-chk"><input type="checkbox" id="i-snap" ${S.snap ? 'checked' : ''}> Snap</label><button class="bm-btn sm" id="i-ground">Drop to ground</button><button class="bm-btn sm" id="i-uni">Uniform scale</button></div>
    </div>
    ${isPrim || d.type === 'model' ? `<div class="bm-grp"><div class="bm-gh">Material</div>
      ${field('Colour', `<input type="color" id="i-color" value="${d.color}">`)}
      ${field('Roughness', `<input type="range" min="0" max="1" step="0.01" id="i-rough" value="${d.roughness}">`)}
      ${field('Metalness', `<input type="range" min="0" max="1" step="0.01" id="i-metal" value="${d.metalness}">`)}
      ${field('Glow colour', `<input type="color" id="i-emis" value="${d.emissive}">`)}
      ${field('Glow power', `<input type="range" min="0" max="5" step="0.05" id="i-emisi" value="${d.emissiveIntensity}">`)}
      ${field('Opacity', `<input type="range" min="0.05" max="1" step="0.01" id="i-op" value="${d.opacity}">`)}
      ${[['i-map', 'Albedo texture', 'map'], ['i-nmap', 'Normal map', 'normalMap'], ['i-rmap', 'Roughness map', 'roughMap'], ['i-emap', 'Glow map', 'emissiveMap']].map(([id, lb, k]) => field(lb, `<select id="${id}" class="bm-in"><option value="">None</option>${textures.map(t => `<option value="${esc(t.path)}" ${d[k] === t.path ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`)).join('')}
      <div class="bm-v3"><span class="bm-v3l">Tiling</span><input class="bm-in num" type="number" step="0.5" min="0.01" id="i-rep0" value="${d.repeat[0]}"><input class="bm-in num" type="number" step="0.5" min="0.01" id="i-rep1" value="${d.repeat[1]}"><span></span></div>
    </div>` : ''}
    ${d.type === 'model' ? `<div class="bm-grp"><div class="bm-gh">Model</div>
      ${field('File', `<select id="i-model" class="bm-in">${models.map(t => `<option value="${esc(t.path)}" ${d.model === t.path ? 'selected' : ''}>${esc(t.name)}</option>`).join('') || '<option value="">(import a model)</option>'}</select>`)}
      ${anims.length ? field('Autoplay clip', `<select id="i-anim" class="bm-in"><option value="">None</option>${anims.map(a => `<option ${d.anim === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>`) +
        ['idle', 'walk', 'run', 'jump'].map(k => field('Player ' + k, `<select class="bm-in" data-am="${k}"><option value="">Auto-detect</option>${anims.map(a => `<option ${d.animMap && d.animMap[k] === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>`)).join('') + '<div class="bm-hint">When this object is the player, clips switch automatically (idle / walk / run / jump).</div>' : '<div class="bm-hint">This model has no animation clips. Ask the Copilot for a scripted animation.</div>'}</div>` : ''}
    ${isLight ? `<div class="bm-grp"><div class="bm-gh">Light</div>
      ${field('Colour', `<input type="color" id="i-lcol" value="${d.light.color}">`)}${field('Intensity', `<input type="range" min="0" max="300" step="1" id="i-lint" value="${d.light.intensity}">`)}${field('Range', `<input type="range" min="2" max="120" step="1" id="i-ldist" value="${d.light.distance}">`)}</div>` : ''}
    ${!isLight && d.type !== 'empty' ? `<div class="bm-grp"><div class="bm-gh">Physics &amp; gameplay</div>
      ${field('Physics', `<select id="i-phys" class="bm-in">${['none', 'static', 'dynamic', 'player', 'trigger'].map(p => `<option ${d.physics === p ? 'selected' : ''}>${p}</option>`).join('')}</select>`)}
      <div class="bm-hint">static = solid · dynamic = falls &amp; collides · player = you control it · trigger = fires events when touched</div>
      ${field('Tag', `<input class="bm-in" id="i-tag" value="${esc(d.tag)}" placeholder="player, coin, enemy…">`)}
      ${field('Script', `<select id="i-script" class="bm-in"><option value="">None</option>${scripts.map(s => `<option ${d.script === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}<option value="__new">+ New script…</option></select>`)}
      <div class="bm-btnrow"><label class="bm-chk"><input type="checkbox" id="i-cast" ${d.castShadow ? 'checked' : ''}> Casts shadow</label><label class="bm-chk"><input type="checkbox" id="i-recv" ${d.receiveShadow ? 'checked' : ''}> Receives</label></div>
    </div>` : ''}`;
  wireInspector(d);
}
function syncTransformInputs() { const d = selDef(); if (!d || !S.root) return; $$('[data-tf]').forEach(inp => { const k = inp.dataset.tf, i = +inp.dataset.i; if (document.activeElement !== inp) inp.value = k === 'rot' ? r3(d.rot[i] * 180 / Math.PI) : r3(d[k][i]); }); }
function wireInspector(d) {
  const on = (id, ev, fn) => { const el = $('#' + id); if (el) el.addEventListener(ev, fn); };
  on('i-name', 'input', e => { d.name = e.target.value; const n = S.game.nodes.get(d.id); if (n) n.name = d.name; scheduleSave(); const row = $(`.bm-row[data-id="${d.id}"] .bm-nm`); if (row) row.textContent = d.name; });
  on('i-name', 'change', () => pushHist());
  on('i-dup', 'click', duplicateSel); on('i-del', 'click', removeSel); on('i-focus', 'click', focusSel);
  $$('[data-tf]').forEach(inp => {
    inp.addEventListener('input', () => { const k = inp.dataset.tf, i = +inp.dataset.i, v = parseFloat(inp.value); if (!Number.isFinite(v)) return; d[k][i] = k === 'rot' ? v * Math.PI / 180 : v; S.game.applyTransform(d); scheduleSave(); });
    inp.addEventListener('change', () => pushHist());
  });
  on('i-snap', 'change', e => { S.snap = e.target.checked; S.tc.setTranslationSnap(S.snap ? 0.5 : null); S.tc.setRotationSnap(S.snap ? Math.PI / 12 : null); S.tc.setScaleSnap(S.snap ? 0.1 : null); });
  on('i-ground', 'click', () => { const b = S.game.boundsOf(d.id); if (!b) return; d.pos[1] = r3(d.pos[1] - b.min.y); S.game.applyTransform(d); syncTransformInputs(); commit(d); });
  on('i-uni', 'click', () => { const s = d.scl[0]; d.scl = [s, s, s]; S.game.applyTransform(d); syncTransformInputs(); commit(d); });
  const bind = (id, key, conv = (v) => v, redo) => on(id, id.match(/color|emis$|lcol/) ? 'input' : 'input', e => { const v = conv(e.target.value); if (key.startsWith('light.')) d.light[key.slice(6)] = v; else d[key] = v; commit(d); if (redo) renderInspector(); });
  bind('i-color', 'color'); bind('i-rough', 'roughness', parseFloat); bind('i-metal', 'metalness', parseFloat); bind('i-emis', 'emissive'); bind('i-emisi', 'emissiveIntensity', parseFloat); bind('i-op', 'opacity', parseFloat);
  bind('i-lcol', 'light.color'); bind('i-lint', 'light.intensity', parseFloat); bind('i-ldist', 'light.distance', parseFloat);
  on('i-map', 'change', e => { d.map = e.target.value; commit(d); }); on('i-nmap', 'change', e => { d.normalMap = e.target.value; commit(d); }); on('i-rmap', 'change', e => { d.roughMap = e.target.value; commit(d); }); on('i-emap', 'change', e => { d.emissiveMap = e.target.value; commit(d); });
  ['i-rep0', 'i-rep1'].forEach((id, k) => on(id, 'input', e => { const v = parseFloat(e.target.value); if (v > 0) { d.repeat[k] = v; commit(d); } }));
  on('i-model', 'change', async e => { d.model = e.target.value; await S.game.rebuild(D()); select(d.id); pushHist(true); scheduleSave(); });
  on('i-anim', 'change', async e => { d.anim = e.target.value; const n = S.game.nodes.get(d.id), mx = n?.userData.mixer; if (mx) { mx.stopAllAction(); const c = n.userData.anims.find(a => a.name === d.anim); if (c) mx.clipAction(c).play(); } commit(d); });
  $$('[data-am]').forEach(sel => sel.addEventListener('change', () => { d.animMap = d.animMap || {}; if (sel.value) d.animMap[sel.dataset.am] = sel.value; else delete d.animMap[sel.dataset.am]; commit(d); }));
  on('i-phys', 'change', e => { d.physics = e.target.value; commit(d, true); });
  on('i-tag', 'input', e => { d.tag = e.target.value; scheduleSave(); }); on('i-tag', 'change', () => pushHist());
  on('i-script', 'change', e => { if (e.target.value === '__new') { const n = newScript(d.name.replace(/\W+/g, '_').toLowerCase() + '.js'); d.script = n; } else d.script = e.target.value; commit(d, true); renderInspector(); renderScripts(); if (d.script) { S.script = d.script; renderScripts(); } });
  on('i-cast', 'change', e => { d.castShadow = e.target.checked; commit(d); }); on('i-recv', 'change', e => { d.receiveShadow = e.target.checked; commit(d); });
}

/* ----- lighting & effects ----- */
const range = (id, label, min, max, step, val) => `<label class="bm-f"><span>${label}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output>${val}</output></label>`;
function renderLighting() {
  const s = D().settings; const box = $('#bm-light');
  box.innerHTML = askRow('lighting', 'Ask AI… e.g. “foggy horror night”') + `
    <div class="bm-gh">Presets</div><div class="bm-chips">${Object.keys(SKY_PRESETS).map(n => `<button class="bm-chip" data-sky="${n}">${n}</button>`).join('')}<button class="bm-chip ${S.cycle ? 'on' : ''}" id="l-cycle">${I('clock')} Day cycle</button></div>
    <div class="bm-grp"><div class="bm-gh">Sun</div>
      ${range('l-az', 'Direction', 0, 360, 1, s.sun.az)}${range('l-el', 'Height', -5, 90, 1, s.sun.el)}${range('l-si', 'Intensity', 0, 8, 0.05, s.sun.intensity)}
      ${field('Colour', `<input type="color" id="l-sc" value="${s.sun.color}">`)}<label class="bm-chk"><input type="checkbox" id="l-sh" ${s.sun.shadows ? 'checked' : ''}> Shadows</label></div>
    <div class="bm-grp"><div class="bm-gh">Ambient &amp; sky</div>
      ${range('l-ai', 'Ambient', 0, 3, 0.05, s.ambient.intensity)}${field('Ambient colour', `<input type="color" id="l-ac" value="${s.ambient.color}">`)}
      ${field('Sky top', `<input type="color" id="l-st" value="${s.sky.top}">`)}${field('Sky bottom', `<input type="color" id="l-sb" value="${s.sky.bottom}">`)}${range('l-ex', 'Exposure', 0.2, 2.5, 0.05, s.exposure)}</div>
    <div class="bm-grp"><div class="bm-gh">Sky image &amp; music <span class="bm-dim">import in Library → Assets</span></div>
      ${field('Sky / env map', `<select id="l-env" class="bm-in"><option value="">None (gradient sky)</option>${S.assets.filter(a => a.kind === 'env' || (a.kind === 'texture' && WEB_IMG.test(a.name))).map(a => `<option value="${esc(a.path)}" ${s.env.map === a.path ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>`)}
      <label class="bm-chk"><input type="checkbox" id="l-envbg" ${s.env.background ? 'checked' : ''}> Show it as the visible sky</label>
      ${field('Music', `<select id="l-mus" class="bm-in"><option value="">None</option>${S.assets.filter(a => a.kind === 'audio').map(a => `<option value="${esc(a.path)}" ${s.music.file === a.path ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>`)}
      ${range('l-muv', 'Volume', 0, 1, 0.05, s.music.volume)}</div>
    <div class="bm-grp"><div class="bm-gh">Fog</div><label class="bm-chk"><input type="checkbox" id="l-fo" ${s.fog.on ? 'checked' : ''}> Enabled</label>${field('Colour', `<input type="color" id="l-fc" value="${s.fog.color}">`)}${range('l-fn', 'Start', 0, 200, 1, s.fog.near)}${range('l-ff', 'End', 10, 600, 1, s.fog.far)}</div>
    <div class="bm-grp"><div class="bm-gh">Effects</div><label class="bm-chk"><input type="checkbox" id="l-bo" ${s.bloom.on ? 'checked' : ''}> Bloom (glow)</label>${range('l-bs', 'Strength', 0, 3, 0.05, s.bloom.strength)}${range('l-br', 'Radius', 0, 1.5, 0.05, s.bloom.radius)}${range('l-bt', 'Threshold', 0, 1.2, 0.02, s.bloom.threshold)}${range('l-vg', 'Vignette', 0, 1, 0.02, s.vignette)}
      ${field('Quality', `<select id="l-q" class="bm-in">${['low', 'med', 'high'].map(q => `<option ${s.quality === q ? 'selected' : ''}>${q}</option>`).join('')}</select>`)}</div>`;
  const upd = (id, fn, save = true) => { const el = $('#' + id); el.addEventListener('input', e => { fn(e.target.type === 'checkbox' ? e.target.checked : e.target.value); const o = e.target.parentElement.querySelector('output'); if (o) o.textContent = e.target.value; S.game.applySettings(); if (save) { scheduleSave(); pushHist(); } }); };
  upd('l-az', v => s.sun.az = +v); upd('l-el', v => s.sun.el = +v); upd('l-si', v => s.sun.intensity = +v); upd('l-sc', v => s.sun.color = v); upd('l-sh', v => s.sun.shadows = v);
  upd('l-ai', v => s.ambient.intensity = +v); upd('l-ac', v => s.ambient.color = v); upd('l-st', v => s.sky.top = v); upd('l-sb', v => s.sky.bottom = v); upd('l-ex', v => s.exposure = +v);
  upd('l-env', v => s.env.map = v); upd('l-envbg', v => s.env.background = v); upd('l-mus', v => s.music.file = v); upd('l-muv', v => s.music.volume = +v);
  upd('l-fo', v => s.fog.on = v); upd('l-fc', v => s.fog.color = v); upd('l-fn', v => s.fog.near = +v); upd('l-ff', v => s.fog.far = +v);
  upd('l-bo', v => s.bloom.on = v); upd('l-bs', v => s.bloom.strength = +v); upd('l-br', v => s.bloom.radius = +v); upd('l-bt', v => s.bloom.threshold = +v); upd('l-vg', v => s.vignette = +v); upd('l-q', v => s.quality = v);
  $$('[data-sky]', box).forEach(b => b.addEventListener('click', () => { const p = SKY_PRESETS[b.dataset.sky]; for (const k of Object.keys(p)) { if (p[k] && typeof p[k] === 'object') Object.assign(s[k], p[k]); else s[k] = p[k]; } S.game.applySettings(); scheduleSave(); pushHist(true); renderLighting(); }));
  $('#l-cycle').addEventListener('click', () => { S.cycle = S.cycle ? 0 : 1; renderLighting(); });
}

/* ----- game settings ----- */
function renderGame() {
  const s = D().settings; const box = $('#bm-game');
  box.innerHTML = askRow('game', 'Ask AI… e.g. “make jumping floaty like the moon”') + `<div class="bm-grp"><div class="bm-gh">Camera</div>${field('Mode', `<select id="g-cm" class="bm-in">${[['third', 'Third person'], ['first', 'First person'], ['top', 'Top-down'], ['side', 'Side-scroller']].map(([v, n]) => `<option value="${v}" ${s.camera.mode === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}
      ${range('g-cd', 'Distance', 2, 25, 0.5, s.camera.distance)}${range('g-cf', 'Field of view', 30, 110, 1, s.camera.fov)}</div>
    <div class="bm-grp"><div class="bm-gh">Player</div>${range('g-ps', 'Speed', 1, 20, 0.5, s.player.speed)}${range('g-pj', 'Jump power', 3, 20, 0.5, s.player.jump)}${range('g-pr', 'Sprint ×', 1, 3, 0.05, s.player.sprint)}</div>
    <div class="bm-grp"><div class="bm-gh">World</div>${range('g-gr', 'Gravity', -60, -2, 1, s.gravity)}<label class="bm-chk"><input type="checkbox" id="g-fl" ${s.floor.on ? 'checked' : ''}> Invisible floor at y = ${s.floor.y}</label><div class="bm-hint">Turn the floor off for games where you can fall off the world.</div></div>
    <div class="bm-grp"><div class="bm-gh">Project</div>${field('Game name', `<input class="bm-in" id="g-name" value="${esc(D().name)}">`)}${field('Main script', `<select id="g-main" class="bm-in">${Object.keys(D().scripts).map(k => `<option ${D().main === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>`)}</div>`;
  const u = (id, fn) => $('#' + id).addEventListener('input', e => { fn(e.target.type === 'checkbox' ? e.target.checked : e.target.value); const o = e.target.parentElement.querySelector('output'); if (o) o.textContent = e.target.value; S.game.applySettings(); scheduleSave(); pushHist(); });
  u('g-cm', v => s.camera.mode = v); u('g-cd', v => s.camera.distance = +v); u('g-cf', v => s.camera.fov = +v); u('g-ps', v => s.player.speed = +v); u('g-pj', v => s.player.jump = +v); u('g-pr', v => s.player.sprint = +v); u('g-gr', v => s.gravity = +v); u('g-fl', v => s.floor.on = v);
  u('g-name', v => { D().name = v; $('#bm-name').value = v; }); u('g-main', v => D().main = v);
}

/* ----- on-screen controls designer ----- */
function renderControls() {
  const box = $('#bm-ctl'); const defs = D().controls;
  box.innerHTML = askRow('controls', 'Ask AI… e.g. “racing controls with a boost button”') + `<div class="bm-gh">Phone preview <span class="bm-dim">drag controls to move them</span></div><div class="bm-phone" id="bm-phone"><div class="bm-phone-sky"></div></div>
    <div class="bm-chips">${Object.keys(CONTROL_PRESETS).map(n => `<button class="bm-chip" data-cp="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    <div class="bm-btnrow"><button class="bm-btn" data-add="joystick">${I('dot')} Joystick</button><button class="bm-btn" data-add="button">${I('dot')} Button</button><button class="bm-btn" data-add="dpad">${I('dot')} D-pad</button></div><div id="c-props"></div>`;
  if (S.ctlUI) S.ctlUI.destroy();
  S.ctlUI = new ControlsOverlay($('#bm-phone'), new InputState(), { editable: true, onChange: () => { scheduleSave(); pushHist(); }, onSelect: (id) => { S.selCtl = id; renderCtlProps(); } });
  S.ctlUI.scale = Math.max(0.3, Math.min(1, ($('#bm-phone').clientWidth || 300) / 760)); S.ctlUI.setControls(defs, S.selCtl);
  $$('[data-cp]', box).forEach(b => b.addEventListener('click', () => { D().controls = CONTROL_PRESETS[b.dataset.cp].map(c => validateScene({ controls: [{ ...c, id: newId('c') }] }).controls[0]); S.selCtl = null; scheduleSave(); pushHist(true); renderControls(); }));
  $$('[data-add]', box).forEach(b => b.addEventListener('click', () => { const t = b.dataset.add; const c = validateScene({ controls: [{ type: t, action: t === 'button' ? 'action' : 'move', label: t === 'button' ? 'A' : '', x: 50, y: 50, size: t === 'button' ? 76 : 120 }] }).controls[0]; D().controls.push(c); S.selCtl = c.id; scheduleSave(); pushHist(true); renderControls(); }));
  renderCtlProps();
}
function renderCtlProps() {
  const box = $('#c-props'); if (!box) return; const sel = D().controls.find(c => c.id === S.selCtl);
  box.innerHTML = sel ? `<div class="bm-grp"><div class="bm-gh">Selected: ${sel.type}</div>
      ${field('Action', `<input class="bm-in" id="c-act" list="bm-actions" value="${esc(sel.action)}"><datalist id="bm-actions"><option>move</option><option>look</option><option>jump</option><option>sprint</option><option>shoot</option><option>action</option><option>slide</option></datalist>`)}
      ${sel.type === 'button' ? field('Label', `<input class="bm-in" id="c-lab" maxlength="10" value="${esc(sel.label)}">`) + field('Keyboard key', `<input class="bm-in" id="c-key" value="${esc(sel.key)}" placeholder="Space, KeyE…">`) : ''}
      ${range('c-size', 'Size', 40, 220, 2, sel.size)}${field('Colour', `<input type="color" id="c-col" value="${sel.color}">`)}${range('c-op', 'Opacity', 0.2, 1, 0.05, sel.opacity)}
      <button class="bm-btn dng" id="c-del">${I('trash')} Remove control</button></div>`
    : '<div class="bm-hint">Tap a control to edit it. “move” drives the player, “look” turns the camera, “jump” makes the player jump. Any other action name can be read in scripts with input.pressed(\'name\').</div>';
  const bindC = (id, key, conv = v => v) => { const el = $('#' + id); if (el) el.addEventListener('input', e => { sel[key] = conv(e.target.value); const o = e.target.parentElement.querySelector('output'); if (o) o.textContent = e.target.value; S.ctlUI.setControls(D().controls, S.selCtl); scheduleSave(); pushHist(); }); };
  if (sel) { bindC('c-act', 'action'); bindC('c-lab', 'label'); bindC('c-key', 'key'); bindC('c-size', 'size', parseFloat); bindC('c-col', 'color'); bindC('c-op', 'opacity', parseFloat); $('#c-del').addEventListener('click', () => { D().controls = D().controls.filter(c => c !== sel); S.selCtl = null; scheduleSave(); pushHist(true); renderControls(); }); }
}

/* ----- scripts ----- */
function newScript(name, code) { let n = name || 'script.js'; let i = 1; while (D().scripts[n]) n = n.replace(/(\d*)\.js$/, `${++i}.js`); D().scripts[n] = code || '// ' + n + '\nself.update = (dt) => {\n  \n};\n'; S.script = n; scheduleSave(); return n; }
function renderScripts() {
  const box = $('#bm-code'); if (!box) return; const names = Object.keys(D().scripts); if (!S.script || !D().scripts[S.script]) S.script = names[0] || null;
  box.innerHTML = askRow('scripts', 'Ask AI… e.g. “make this enemy shoot back”') + `<div class="bm-code-bar"><select id="s-sel" class="bm-in">${names.map(n => `<option ${n === S.script ? 'selected' : ''}>${esc(n)}</option>`).join('') || '<option>(no scripts)</option>'}</select>
    <button class="bm-btn sm" id="s-new">${I('pencil')} New</button><select id="s-tpl" class="bm-in"><option value="">Template…</option>${Object.keys(SCRIPT_TEMPLATES).map(t => `<option>${esc(t)}</option>`).join('')}</select>
    <button class="bm-btn sm" id="s-attach">${I('right')} Attach to selected</button><button class="bm-btn sm dng" id="s-del">${I('trash')}</button><span class="bm-chk" id="s-status"></span></div>
    <textarea id="s-ed" class="bm-ta" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" ${S.script ? '' : 'disabled'}>${S.script ? esc(D().scripts[S.script]) : ''}</textarea>
    <div class="bm-xk">${['Tab', '{', '}', '(', ')', '[', ']', ';', '=', '>', '<', '"', "'", '`', '.', ',', '+', '-', '*', '/', '!', '&', '|'].map(k => `<button data-k="${k}">${k === 'Tab' ? I('tab') : esc(k)}</button>`).join('')}</div>`;
  const ed = $('#s-ed'); const check = () => { if (!S.script) return; const r = compileScript(ed.value, S.script); $('#s-status').innerHTML = r.ok ? `<span class="ok">${I('check')} OK</span>` : `<span class="bad">${I('alert')} ${esc(r.error)}</span>`; };
  if (S.script) check();
  ed.addEventListener('input', () => { D().scripts[S.script] = ed.value; check(); scheduleSave(); pushHist(); });
  ed.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); document.execCommand('insertText', false, '  '); } });
  $('#s-sel').addEventListener('change', e => { S.script = e.target.value; renderScripts(); });
  $('#s-new').addEventListener('click', () => { const n = prompt('Script name', 'newscript.js'); if (n) { newScript(n.endsWith('.js') ? n : n + '.js'); renderScripts(); } });
  $('#s-tpl').addEventListener('change', e => { const t = SCRIPT_TEMPLATES[e.target.value]; if (!t) return; if (!S.script) newScript('script.js', t); else if (ed.value.trim().split('\n').length < 6 || confirm('Replace the current script with this template?')) D().scripts[S.script] = t; scheduleSave(); pushHist(true); renderScripts(); });
  $('#s-attach').addEventListener('click', () => { const d = selDef(); if (!d || !S.script) { toast('Select an object first', 'wrn'); return; } d.script = S.script; commit(d, true); renderInspector(); toast(`Attached ${S.script} to ${d.name}`, 'ok'); });
  $('#s-del').addEventListener('click', () => { if (!S.script || !confirm('Delete ' + S.script + '?')) return; delete D().scripts[S.script]; D().objects.forEach(o => { if (o.script === S.script) o.script = ''; }); S.script = null; scheduleSave(); pushHist(true); renderScripts(); renderInspector(); });
  $$('.bm-xk button', box).forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); ed.focus(); document.execCommand('insertText', false, b.dataset.k === 'Tab' ? '  ' : b.dataset.k); }));
}

/* ----- console ----- */
function log(type, msg) {
  S.logs.push({ type, msg, t: new Date() }); if (S.logs.length > 300) S.logs.shift();
  if (type === 'error') { S.errs++; const b = S.root && $('#bm-errs'); if (b) { b.textContent = S.errs; b.hidden = false; } }
  const el = S.root && $('#bm-console'); if (!el) return;
  const d = document.createElement('div'); d.className = 'bm-log ' + type; d.textContent = msg; el.appendChild(d); el.scrollTop = el.scrollHeight;
  if (type === 'error') console.warn('[Beast]', msg);
}

/* ───────────────────────── presets dialog ───────────────────────── */
function openPresets(first) {
  const ov = document.createElement('div'); ov.className = 'bm-modal';
  ov.innerHTML = `<div class="bm-mbox"><div class="bm-mh"><b>${first ? 'Start a game' : 'Game presets'}</b><button class="bm-x" aria-label="Close">${I('x')}</button></div><div class="bm-mgrid">${Object.keys(STARTERS).map(n => { const inf = STARTER_INFO[n] || {}; return `<button class="bm-card big" data-game="${esc(n)}">${I(inf.icon || 'play')}<div><b>${esc(n)}</b><span>${esc(inf.desc || '')}</span></div></button>`; }).join('')}</div>${first ? '<div class="bm-hint">You can switch presets any time from Library &rarr; Games. Everything is editable.</div>' : ''}</div>`;
  S.root.appendChild(ov);
  ov.addEventListener('click', async e => { if (e.target === ov || e.target.closest('.bm-x')) { ov.remove(); return; } const c = e.target.closest('[data-game]'); if (c) { ov.remove(); await loadPreset(c.dataset.game); } });
}
async function loadPreset(name) {
  if (D().objects.length > 3 && S.hist.length > 2 && !confirm('Replace the current scene with "' + name + '"? (You can undo.)')) return;
  showLoading('Building ' + name + '…'); try { await loadData(STARTERS[name]()); S.selCtl = null; renderAll(); pushHist(true); scheduleSave(); } finally { hideLoading(); }
  toast(name + ' loaded — press Play', 'ok', 2600);
}

async function addMany(defs) {
  for (const d of defs) D().objects.push(d);
  await Promise.all(defs.map(d => S.game.addObject(d)));
  for (const d of defs) if (d.script && !D().scripts[d.script] && GAME_SCRIPTS[d.script]) D().scripts[d.script] = GAME_SCRIPTS[d.script];
  renderHierarchy(); renderScripts(); pushHist(true); scheduleSave();
}

/* ───────────────────────── Copilot (live AI with full control) ───────────────────────── */
async function restoreHist(i) {
  if (i < 0 || i >= S.hist.length) return; clearTimeout(S.histT); pushHist(true);
  S.hi = i; await loadData(JSON.parse(S.hist[i]), true); renderAll(); scheduleSave(); updateUndoBtns();
}
function setupCopilot() {
  S.cp = initCopilot({
    S, D, $, I, esc, toast, selDef, select, addDef, commit, scheduleSave, pushHist, renderAll, renderHierarchy, renderInspector, renderControls, renderScripts, renderLighting, renderGame,
    loadData, viewCenterGround, focusSel, removeSel, duplicateSel, PREFABS, GAME_SCRIPTS, play, stop, restoreHist, addMany,
    callAI: (...a) => API.callAI(...a), undoStep: () => undo(-1),
    status: (t) => { const el = S.root && $('#cp-status'); if (el) el.textContent = t || ''; },
  });
  S.cp.wire();
}

/* ───────────────────────── play / export ───────────────────────── */
async function play() {
  if (S.playing) return; await flushSave(); S.errs = 0; $('#bm-errs').hidden = true;
  const missing = !D().objects.some(o => o.physics === 'player'); if (missing) toast('Tip: no object has physics “player”. Add the Player from Library → Game objects.', 'wrn', 4500);
  S.tc.detach(); await S.game.play(); log('log', '— Play —');
}
async function stop() { if (!S.playing) return; await S.game.stopPlay(); select(S.sel); log('log', '— Stopped —'); }

async function offerZip() {
  const res = await fetch(`/api/export/${encodeURIComponent(S.project)}/zip?dir=game`);
  if (!res.ok) throw new Error('ZIP download failed (' + res.status + ')');
  const file = new File([await res.blob()], `${S.project}-game.zip`, { type: 'application/zip' });
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;display:flex;gap:8px;padding:10px;border-radius:14px;background:#16161f';
  const btn = (label, fn) => { const b = document.createElement('button'); b.className = 'bm-btn'; b.textContent = label; b.onclick = fn; box.appendChild(b); };
  btn('Save ZIP', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
  if (navigator.canShare?.({ files: [file] })) btn('Share', () => navigator.share({ files: [file], title: file.name }).catch(() => {}));
  btn('Close', () => box.remove());
  document.body.appendChild(box);
}

async function exportGame(open) {
  showLoading('Exporting game…');
  try {
    await flushSave();
    const get = async (p) => (await fetch(p)).text();
    const art = await get('/js/beast/art.js'); await API.writeFile(S.project, 'game/runtime/art.js', art);
    const [core, ctl, rt, css] = await Promise.all([get('/js/beast/core.js'), get('/js/beast/controls.js'), get('/js/beast/runtime.js'), get('/css/beast.css')]);
    const W = (p, c) => API.writeFile(S.project, p, c);
    await Promise.all([W('game/runtime/core.js', core), W('game/runtime/controls.js', ctl), W('game/runtime/runtime.js', rt), W('game/style.css', css)]);
    await W('game/main.js', `import { Game } from './runtime/runtime.js';
const data = await (await fetch('./scene.json')).json();
const root = document.getElementById('app');
const game = new Game({ container: root, data, assetUrl: (p) => './' + p.replace(/^game\\//, ''), mode: 'play', log: (t, m) => (t === 'error' ? console.error(m) : console.log(m)) });
await game.rebuild(data);
await game.play();
document.getElementById('boot').remove();
addEventListener('contextmenu', (e) => e.preventDefault());
`);
    await W('game/index.html', `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<title>${esc(D().name)}</title><link rel="stylesheet" href="style.css">
<style>html,body{margin:0;height:100%;background:#08080C;overflow:hidden;touch-action:none}#app{position:fixed;inset:0}#boot{position:fixed;inset:0;display:grid;place-items:center;color:#c9a6ff;font:600 18px system-ui}</style>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}<\/script>
</head><body><div id="app"></div><div id="boot">Loading…</div><script type="module" src="main.js"><\/script></body></html>
`);
    try { FileTree.refresh(); } catch { /* ignore */ }
    toast('Exported to game/index.html — zip the project to share it', 'ok', 4000);
    if (open) window.open(`/api/preview/${encodeURIComponent(S.project)}/game/index.html`, '_blank');
    else await offerZip();
  } catch (e) { toast('Export failed: ' + e.message, 'err', 5000); } finally { hideLoading(); }
}

/* ───────────────────────── shell wiring ───────────────────────── */
const PANELS = ['hier', 'lib', 'insp', 'light', 'game', 'ctl', 'code', 'ai', 'con'];
function wireShell() {
  $('#bm-close').addEventListener('click', () => Beast.close());
  $('#bm-play').addEventListener('click', play); $('#bm-stop').addEventListener('click', stop);
  $('#bm-undo').addEventListener('click', () => undo(-1)); $('#bm-redo').addEventListener('click', () => undo(1));
  $('#bm-export').addEventListener('click', () => exportGame(true)); $('#bm-presets').addEventListener('click', () => openPresets(false));
  $('#bm-name').addEventListener('input', e => { D().name = e.target.value; scheduleSave(); });
  $('#bm-hsearch').addEventListener('input', renderHierarchy);
  $$('.bm-tool').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
  $('#bm-file').addEventListener('change', async e => { await importFiles([...e.target.files]); e.target.value = ''; });
  $('#bm-dir').addEventListener('change', async e => { await importFiles([...e.target.files]); e.target.value = ''; });
  $('#bm-hier').addEventListener('click', e => { const eye = e.target.closest('[data-eye]'); if (eye) { const d = D().objects.find(o => o.id === eye.dataset.eye); d.visible = !d.visible; commit(d, true); return; } const r = e.target.closest('.bm-row'); if (r) select(r.dataset.id); });
  $('#bm-lib').addEventListener('click', async e => { const dl = e.target.closest('[data-del]'); if (dl) { e.stopPropagation(); await deleteAsset(dl.dataset.del); return; } const au = e.target.closest('.bm-item[data-kind="audio"]'); if (au) previewAudio(au.dataset.v); const en = e.target.closest('.bm-item[data-kind="env"]'); if (en) { D().settings.env.map = en.dataset.v; await S.game.applySettings(); renderLighting(); scheduleSave(); pushHist(true); toast('Sky lighting set from ' + en.dataset.v.split('/').pop(), 'ok'); } const g = e.target.closest('[data-game]'); if (g) await loadPreset(g.dataset.game); const t = e.target.closest('[data-ltab]'); if (t) { $$('[data-ltab]').forEach(x => x.classList.toggle('on', x === t)); $$('.bm-lpane').forEach(p => p.hidden = p.id !== 'bm-lib-' + t.dataset.ltab); } });
  $('#bm-ask-h').innerHTML = askRow('hierarchy', 'Ask AI… e.g. “build a castle level”');
  S.root.addEventListener('click', e => { const b = e.target.closest('.bm-ask button'); if (b) doAsk(b.closest('.bm-ask')); });
  S.root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches && e.target.matches('.bm-ask input')) { e.preventDefault(); doAsk(e.target.closest('.bm-ask')); } });
  wireLayout(); wireLibrary();
  $('#bm-console-fix').addEventListener('click', () => { const t = $('#bm-tabs-b [data-tab="ai"]'); t && t.click(); S.cp.send('Fix the errors in the console. Read them, then correct the scripts or objects.'); });
  $('#bm-console-clear').addEventListener('click', () => { S.logs = []; S.errs = 0; $('#bm-console').innerHTML = ''; $('#bm-errs').hidden = true; });
  $('#bm-tabs-r').addEventListener('click', e => tabClick(e, 'r')); $('#bm-tabs-b').addEventListener('click', e => tabClick(e, 'b')); $('#bm-tabs-l').addEventListener('click', e => tabClick(e, 'l'));
  $('#bm-nav').addEventListener('click', e => {
    const b = e.target.closest('[data-nav]'); if (!b) return; const key = b.dataset.nav;
    const map = { l: ['l', null], 'insp-m': ['r', 'insp'], 'light-m': ['r', 'light'], 'ctl-m': ['r', 'ctl'], b: ['b', null] };
    const [side, tab] = map[key]; const same = S.nav === key; S.nav = same ? '' : key;
    S.root.dataset.panel = same ? '' : side; $$('[data-nav]').forEach(x => x.classList.toggle('on', x.dataset.nav === S.nav));
    if (!same && tab) { const t = $(`#bm-tabs-${side} [data-tab="${tab}"]`); t && t.click(); }
    setTimeout(() => S.game && S.game.resize(), 80);
  });
  $('#bm-fs').addEventListener('click', () => { const el = S.root; (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen && el.requestFullscreen()).catch(() => {}); });
  $('#bm-focus').addEventListener('click', focusSel);
  window.addEventListener('beforeunload', flushSave);
}
function doAsk(row) {
  const inp = row.querySelector('input'); const t = inp.value.trim(); if (!t) return; if (S.chat && S.chat.busy) { toast('Copilot is busy — wait or press Stop', 'wrn'); return; }
  inp.value = ''; const ctx = row.dataset.ctx; const st = row.parentElement.querySelector('.bm-ask-s'); st.textContent = 'Working…'; S.cp.sendFrom(ctx, t, () => { const r = S.root && S.root.querySelector(`.bm-ask[data-ctx="${ctx}"]`); return r && r.parentElement.querySelector('.bm-ask-s'); });
}
/* ───────────────────────── resizable / collapsible / floating panels ───────────────────────── */
const LAYOUT_DEF = { lw: 260, rw: 300, dh: 260, sh: 52 };
function wireLayout() {
  let L = {}; try { L = JSON.parse(localStorage.getItem('beast-layout') || '{}'); } catch { /* ignore */ }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)); const root = S.root;
  const save = () => { try { localStorage.setItem('beast-layout', JSON.stringify(L)); } catch { /* ignore */ } };
  const apply = () => {
    root.style.setProperty('--lw', (L.c_l ? 0 : (L.lw || LAYOUT_DEF.lw)) + 'px'); root.style.setProperty('--rw', (L.c_r ? 0 : (L.rw || LAYOUT_DEF.rw)) + 'px');
    root.style.setProperty('--dh', (L.c_b ? 0 : (L.dmax ? 'calc(100% - 90px)' : (L.dh || LAYOUT_DEF.dh) + 'px'))); root.style.setProperty('--sheet-h', (L.sh || LAYOUT_DEF.sh) + '%');
    root.classList.toggle('c-l', !!L.c_l); root.classList.toggle('c-r', !!L.c_r); root.classList.toggle('c-b', !!L.c_b); root.classList.toggle('d-max', !!L.dmax);
    ['l', 'r', 'b'].forEach(k => { const b = $('#bm-t' + k); if (b) b.classList.toggle('on', !L['c_' + k]); });
    if (S.game) requestAnimationFrame(() => S.game.resize());
  };
  const reset = { l: () => { L.lw = LAYOUT_DEF.lw; L.c_l = false; }, r: () => { L.rw = LAYOUT_DEF.rw; L.c_r = false; }, b: () => { L.dh = LAYOUT_DEF.dh; L.c_b = false; L.dmax = false; } };

  $$('.bm-split').forEach(sp => {
    sp.addEventListener('dblclick', () => { reset[sp.dataset.s](); apply(); save(); });
    sp.addEventListener('pointerdown', e => {
      e.preventDefault(); sp.setPointerCapture(e.pointerId); const w = sp.dataset.s, st = { x: e.clientX, y: e.clientY, lw: L.lw || LAYOUT_DEF.lw, rw: L.rw || LAYOUT_DEF.rw, dh: L.dh || LAYOUT_DEF.dh }; L['c_' + w] = false; L.dmax = false;
      sp.classList.add('drag'); document.body.classList.add('is-dragging'); let raf = 0, last = e;
      const mv = (ev) => { last = ev; if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const mh = $('.bm-center').clientHeight;
        if (w === 'l') L.lw = clamp(st.lw + last.clientX - st.x, 150, 620); else if (w === 'r') L.rw = clamp(st.rw - (last.clientX - st.x), 200, 720); else L.dh = clamp(st.dh - (last.clientY - st.y), 70, mh - 110); apply(); }); };
      const up = () => { sp.releasePointerCapture && sp.releasePointerCapture(e.pointerId); sp.classList.remove('drag'); document.body.classList.remove('is-dragging'); sp.removeEventListener('pointermove', mv); sp.removeEventListener('pointerup', up); sp.removeEventListener('pointercancel', up); save(); };
      sp.addEventListener('pointermove', mv); sp.addEventListener('pointerup', up); sp.addEventListener('pointercancel', up);
    });
  });
  ['l', 'r', 'b'].forEach(k => { const b = $('#bm-t' + k); if (b) b.addEventListener('click', () => { L['c_' + k] = !L['c_' + k]; if (k === 'b') L.dmax = false; apply(); save(); }); });
  $('#bm-dmax').addEventListener('click', () => { L.dmax = !L.dmax; L.c_b = false; apply(); save(); });

  // mobile: drag the grip on any sheet to resize it
  $$('.bm-grip').forEach(g => g.addEventListener('pointerdown', e => {
    e.preventDefault(); g.setPointerCapture(e.pointerId); const main = $('.bm-main').getBoundingClientRect();
    const mv = (ev) => { L.sh = clamp(Math.round((main.bottom - ev.clientY) / main.height * 100), 24, 90); root.style.setProperty('--sheet-h', L.sh + '%'); if (S.game) S.game.resize(); };
    const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); save(); };
    g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  }));
  $$('.bm-grip').forEach(g => g.addEventListener('dblclick', () => { L.sh = L.sh > 70 ? LAYOUT_DEF.sh : 88; apply(); save(); }));

  // Copilot as a floating, draggable, resizable window
  const fl = { on: false };
  function floatCopilot(on) {
    const pane = $('#bm-ai'); if (!pane) return;
    if (on && !fl.on) {
      const w = document.createElement('div'); w.id = 'bm-float'; w.className = 'bm-float';
      w.style.cssText = `left:${L.fx ?? 80}px;top:${L.fy ?? 90}px;width:${L.fw ?? 400}px;height:${L.fh ?? 480}px`;
      w.innerHTML = `<div class="bm-fh"><span>${I('spark')} Copilot</span><div class="bm-sp"></div><button class="bm-btn sm" id="bm-fdock">${I('down')} Dock</button></div><div class="bm-fb"></div><div class="bm-fr" aria-hidden="true"></div>`;
      root.appendChild(w); w.querySelector('.bm-fb').appendChild(pane); pane.hidden = false; pane.dataset.grp = 'f'; fl.on = true; root.classList.add('floating');
      const t = $('#bm-tabs-b [data-tab="code"]'); t && t.click();
      const hdr = w.querySelector('.bm-fh');
      hdr.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; e.preventDefault(); hdr.setPointerCapture(e.pointerId); const o = { x: e.clientX - w.offsetLeft, y: e.clientY - w.offsetTop };
        const mv = ev => { L.fx = clamp(ev.clientX - o.x, 0, innerWidth - 120); L.fy = clamp(ev.clientY - o.y, 0, innerHeight - 60); w.style.left = L.fx + 'px'; w.style.top = L.fy + 'px'; };
        const up = () => { hdr.removeEventListener('pointermove', mv); hdr.removeEventListener('pointerup', up); save(); }; hdr.addEventListener('pointermove', mv); hdr.addEventListener('pointerup', up); });
      const rz = w.querySelector('.bm-fr');
      rz.addEventListener('pointerdown', e => { e.preventDefault(); rz.setPointerCapture(e.pointerId); const o = { x: e.clientX, y: e.clientY, w: w.offsetWidth, h: w.offsetHeight };
        const mv = ev => { L.fw = clamp(o.w + ev.clientX - o.x, 300, innerWidth - 20); L.fh = clamp(o.h + ev.clientY - o.y, 260, innerHeight - 20); w.style.width = L.fw + 'px'; w.style.height = L.fh + 'px'; };
        const up = () => { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); save(); }; rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up); });
      $('#bm-fdock').addEventListener('click', () => floatCopilot(false));
    } else if (!on && fl.on) {
      const w = $('#bm-float'); const dock = $('.bm-dock'); pane.dataset.grp = 'b'; pane.hidden = true; dock.appendChild(pane); w.remove(); fl.on = false; root.classList.remove('floating');
      const t = $('#bm-tabs-b [data-tab="ai"]'); t && t.click();
    }
  }
  $('#bm-dfloat').addEventListener('click', () => floatCopilot(!fl.on));
  S.floatCopilot = floatCopilot; apply();
}

function tabClick(e, grp) {
  const t = e.target.closest('[data-tab]'); if (!t) return;
  $$(`#bm-tabs-${grp} [data-tab]`).forEach(x => x.classList.toggle('on', x === t));
  $$(`[data-grp="${grp}"]`).forEach(p => p.hidden = p.dataset.p !== t.dataset.tab);
  setTimeout(() => S.game && S.game.resize(), 30);
}

const TEMPLATE = `
<div class="bm-top">
  <button class="bm-btn ic" id="bm-close" aria-label="Close Beast Mode">${I('x')}</button>
  <div class="bm-logo">${I('bolt')}<b>BEAST</b></div>
  <input id="bm-name" class="bm-in bm-title" placeholder="Game name" aria-label="Game name">
  <span id="bm-save" class="bm-dim">Saved</span>
  <div class="bm-sp"></div>
  <div class="bm-tools"><button class="bm-btn ic bm-tool on" data-tool="translate" title="Move (W)" aria-label="Move">${I('swap')}</button><button class="bm-btn ic bm-tool" data-tool="rotate" title="Rotate (E)" aria-label="Rotate">${I('refresh')}</button><button class="bm-btn ic bm-tool" data-tool="scale" title="Scale (R)" aria-label="Scale">${I('layers')}</button><button class="bm-btn ic" id="bm-focus" title="Focus (F)" aria-label="Focus">${I('search')}</button></div>
  <div class="bm-tools bm-hide-m"><button class="bm-btn ic on" id="bm-tl" title="Toggle hierarchy / library" aria-label="Toggle left panel">${I('list')}</button><button class="bm-btn ic on" id="bm-tb" title="Toggle scripts / Copilot / console" aria-label="Toggle bottom panel">${I('terminal')}</button><button class="bm-btn ic on" id="bm-tr" title="Toggle inspector" aria-label="Toggle right panel">${I('edit')}</button></div>
  <button class="bm-btn ic" id="bm-undo" aria-label="Undo">${I('undo')}</button><button class="bm-btn ic" id="bm-redo" aria-label="Redo">${I('redo')}</button>
  <button class="bm-btn" id="bm-presets">${I('flag')}<span class="bm-hide-s"> Games</span></button>
  <button class="bm-btn" id="bm-export">${I('globe')}<span class="bm-hide-s"> Export</span></button>
  <button class="bm-btn ic" id="bm-fs" aria-label="Fullscreen">${I('image')}</button>
  <button class="bm-btn play" id="bm-play">${I('play')} Play</button>
</div>
<div class="bm-main">
  <aside class="bm-left" data-side="l"><div class="bm-grip" aria-label="Drag to resize"></div>
    <div class="bm-tabs" id="bm-tabs-l"><button class="on" data-tab="hier">Hierarchy <i id="bm-hcount">0</i></button><button data-tab="lib">Library</button></div>
    <div class="bm-pane" data-grp="l" data-p="hier"><div id="bm-ask-h"></div><input id="bm-hsearch" class="bm-in" type="search" placeholder="Search objects…"><div id="bm-hier" class="bm-list"></div></div>
    <div class="bm-pane" data-grp="l" data-p="lib" id="bm-lib" hidden>
      <div class="bm-subtabs"><button class="on" data-ltab="objects">Objects</button><button data-ltab="assets">Assets</button><button data-ltab="games">Games</button></div>
      <div class="bm-lpane" id="bm-lib-objects"></div><div class="bm-lpane" id="bm-lib-assets" hidden></div><div class="bm-lpane" id="bm-lib-games" hidden></div>
    </div>
  </aside>
  <div class="bm-split v" data-s="l" title="Drag to resize · double-click to reset"></div>
  <section class="bm-center">
    <div class="bm-view" id="bm-view"><div class="bm-droptxt">Drop to place</div></div>
    <div class="bm-stopbar"><button class="bm-btn dng" id="bm-stop">${I('stop')} Stop</button></div>
    <div class="bm-split h" data-s="b" title="Drag to resize · double-click to reset"></div>
    <div class="bm-dock" data-side="b"><div class="bm-grip" aria-label="Drag to resize"></div>
      <div class="bm-tabs" id="bm-tabs-b"><button class="on" data-tab="code">Scripts</button><button data-tab="ai">${I('spark')} Copilot</button><button data-tab="con">Console <i id="bm-errs" hidden>0</i></button><div class="bm-sp"></div><button class="bm-tbtn bm-hide-m" id="bm-dfloat" title="Pop out into a floating window" aria-label="Float">${I('copy')}</button><button class="bm-tbtn bm-hide-m" id="bm-dmax" title="Maximize / restore" aria-label="Maximize">${I('up')}</button></div>
      <div class="bm-pane" data-grp="b" data-p="code" id="bm-code"></div>
      <div class="bm-pane cp" data-grp="b" data-p="ai" id="bm-ai" hidden>
        <div class="cp-bar"><button class="bm-chip" id="cp-model"></button><span class="bm-dim" id="cp-status"></span><div class="bm-sp"></div><button class="bm-btn sm pri" id="cp-director" title="Plan and build a complete game step by step">${I('flag')} Build full game</button><button class="bm-btn sm" id="cp-clear" title="New conversation">${I('eraser')}</button></div>
        <div class="cp-msgs" id="cp-msgs"></div>
        <div class="bm-chips" id="cp-chips"><button class="bm-chip" data-q="Add a joystick and a jump button, and make the player move with them">Joystick + movement</button><button class="bm-chip" data-q="Use my imported GLB model as the player and animate it (idle, walk, run, jump)">Animate my GLB</button><button class="bm-chip" data-q="Make it sunset with glow and fog">Sunset look</button><button class="bm-chip" data-q="Add 4 enemies that chase the player, with a lives counter">Enemies</button><button class="bm-chip" data-q="Test the game for a few seconds and fix any problems you find">Test and fix</button></div>
        <div class="cp-in"><textarea id="cp-in" class="bm-ta sm" rows="2" placeholder="Tell the Copilot what to do… e.g. “add a joystick”, “animate the robot”, “make the floor lava”"></textarea><button class="bm-btn pri" id="cp-go">${I('send')} Send</button></div>
      </div>
      <div class="bm-pane" data-grp="b" data-p="con" hidden><div class="bm-btnrow"><button class="bm-btn sm" id="bm-console-clear">${I('eraser')} Clear</button><button class="bm-btn sm" id="bm-console-fix">${I('spark')} Ask Copilot to fix</button></div><div id="bm-console" class="bm-console"></div></div>
    </div>
  </section>
  <div class="bm-split v" data-s="r" title="Drag to resize · double-click to reset"></div>
  <aside class="bm-right" data-side="r"><div class="bm-grip" aria-label="Drag to resize"></div>
    <div class="bm-tabs" id="bm-tabs-r"><button class="on" data-tab="insp">Inspector</button><button data-tab="light">Lighting</button><button data-tab="ctl">Controls</button><button data-tab="game">Game</button></div>
    <div class="bm-pane" data-grp="r" data-p="insp" id="bm-insp"></div>
    <div class="bm-pane" data-grp="r" data-p="light" id="bm-light" hidden></div>
    <div class="bm-pane" data-grp="r" data-p="ctl" id="bm-ctl" hidden></div>
    <div class="bm-pane" data-grp="r" data-p="game" id="bm-game" hidden></div>
  </aside>
</div>
<nav class="bm-nav" id="bm-nav">
  <button data-nav="l">${I('list')}<span>Scene</span></button><button data-nav="insp-m">${I('edit')}<span>Inspect</span></button><button data-nav="light-m">${I('spark')}<span>Light</span></button>
  <button data-nav="ctl-m">${I('dot')}<span>Controls</span></button><button data-nav="b">${I('pencil')}<span>Copilot</span></button>
</nav>
<input type="file" id="bm-file" multiple hidden>
<input type="file" id="bm-dir" multiple hidden webkitdirectory>`;
