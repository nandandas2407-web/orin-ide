/* ================================================================
   BEAST RUNTIME — builds a scene from JSON with three.js and runs it.
   The same file powers the in-IDE editor viewport, play mode, and exported games.
   ================================================================ */
import * as THREE from 'three';
import { Physics, InputState, compileScript, validateScene, makeObject, DEFAULT_SETTINGS } from './core.js';
import { ControlsOverlay } from './controls.js';
import { createArt } from './art.js';

const PRIMS = {
  box: () => new THREE.BoxGeometry(1, 1, 1),
  sphere: () => new THREE.SphereGeometry(0.5, 32, 20),
  cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 32),
  cone: () => new THREE.ConeGeometry(0.5, 1, 32),
  plane: () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  capsule: () => new THREE.CapsuleGeometry(0.4, 1.0, 8, 16),
  torus: () => new THREE.TorusGeometry(0.5, 0.18, 16, 36),
};
const MODEL_EXT = /\.(glb|gltf|fbx|obj|dae|stl|ply)$/i;
export const isModelPath = (p) => MODEL_EXT.test(String(p || ''));

export class Game {
  constructor({ container, data, assetUrl, mode = 'edit', log = () => {} }) {
    this.container = container; this.assetUrl = assetUrl || ((p) => p); this.log = log; this.mode = mode;
    this.data = validateScene(data); this.nodes = new Map(); this.mixers = []; this.playing = false;
    this.onFrame = null; this.onPlayChange = null; this._raf = 0; this._disposed = false;
    this.texLoader = new THREE.TextureLoader(); this.texCache = new Map(); this.modelCache = new Map();

    const q = this.data.settings.quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: q !== 'low', powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.canvas = this.renderer.domElement; this.canvas.className = 'bg-canvas'; this.canvas.style.touchAction = 'none';
    container.appendChild(this.canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1200); this.camera.position.set(9, 7, 11); this.camera.lookAt(0, 1, 0);
    this.clock = new THREE.Clock();

    // sky dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color('#3f86f0') }, bottom: { value: new THREE.Color('#cfe6ff') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y*0.5+0.5,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, pow(h,0.8)), 1.0);\n#include <colorspace_fragment>\n }',
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 16), this.skyMat); this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    this.hemi = new THREE.HemisphereLight('#a8b8ff', '#403a52', 0.55); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff1d6', 2.4); this.sun.castShadow = true; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);

    this.vignette = document.createElement('div'); this.vignette.className = 'bg-vignette'; container.appendChild(this.vignette);

    if (mode === 'edit') {
      this.grid = new THREE.GridHelper(80, 80, 0x9D5CFF, 0x3a3560); this.grid.material.transparent = true; this.grid.material.opacity = 0.35; this.scene.add(this.grid);
    }

    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(container); this.resize();
    this.applySettings();
    this._loop = this._loop.bind(this); this._raf = requestAnimationFrame(this._loop);
  }

  /* ───────── settings / lighting / effects ───────── */
  async applySettings(patch) {
    if (patch) Object.assign(this.data.settings, patch);
    const s = this.data.settings, r = this.renderer;
    const az = THREE.MathUtils.degToRad(s.sun.az), el = THREE.MathUtils.degToRad(s.sun.el);
    this.sun.position.set(Math.cos(el) * Math.sin(az) * 80, Math.sin(el) * 80, Math.cos(el) * Math.cos(az) * 80);
    this.sun.color.set(s.sun.color); this.sun.intensity = s.sun.intensity * Math.max(0.05, Math.min(1, Math.sin(el) * 3 + 0.2));
    this.sun.castShadow = !!s.sun.shadows;
    const q = s.quality, ms = q === 'high' ? 2048 : q === 'med' ? 1024 : 512;
    if (this.sun.shadow.mapSize.x !== ms) { this.sun.shadow.mapSize.set(ms, ms); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -45; sc.right = sc.top = 45; sc.near = 1; sc.far = 220; sc.updateProjectionMatrix();
    this.hemi.color.set(s.ambient.color); this.hemi.groundColor.set(s.ambient.color).multiplyScalar(0.35); this.hemi.intensity = s.ambient.intensity;
    this.skyMat.uniforms.top.value.set(s.sky.top); this.skyMat.uniforms.bottom.value.set(s.sky.bottom);
    this.scene.fog = s.fog.on ? new THREE.Fog(s.fog.color, s.fog.near, s.fog.far) : null;
    r.toneMappingExposure = s.exposure;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : q === 'med' ? 1.5 : 1));
    this.vignette.style.opacity = String(s.vignette);
    this.camera.fov = s.camera.fov; this.camera.updateProjectionMatrix();
    await this._setupBloom(); await this._setupEnv();
    this.resize();
  }

  /* image-based lighting / skybox from an imported .hdr .exr .jpg .png */
  async _setupEnv() {
    const e = this.data.settings.env || {}; if (this._envKey === e.map + '|' + e.background) return; this._envKey = e.map + '|' + e.background;
    if (!e.map) { this.scene.environment = null; this.scene.background = null; this.sky.visible = true; return; }
    try {
      const url = this.assetUrl(e.map); let tex;
      if (/\.hdr$/i.test(e.map)) { const { RGBELoader } = await import('three/addons/loaders/RGBELoader.js'); tex = await new RGBELoader().loadAsync(url); }
      else if (/\.exr$/i.test(e.map)) { const { EXRLoader } = await import('three/addons/loaders/EXRLoader.js'); tex = await new EXRLoader().loadAsync(url); }
      else { tex = await new THREE.TextureLoader().loadAsync(url); tex.colorSpace = THREE.SRGBColorSpace; }
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromEquirectangular(tex).texture; pm.dispose();
      if (e.background) { this.scene.background = tex; this.sky.visible = false; } else { this.scene.background = null; this.sky.visible = true; }
    } catch (err) { this.log('error', 'Environment map failed: ' + err.message); }
  }

  async _setupBloom() {
    const b = this.data.settings.bloom;
    if (!b.on) { this.composer = null; return; }
    try {
      if (!this._fx) {
        const [a, c, d, e] = await Promise.all([
          import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
          import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/OutputPass.js')]);
        this._fx = { EffectComposer: a.EffectComposer, RenderPass: c.RenderPass, UnrealBloomPass: d.UnrealBloomPass, OutputPass: e.OutputPass };
      }
      const { EffectComposer, RenderPass, UnrealBloomPass, OutputPass } = this._fx;
      const w = this.container.clientWidth || 300, h = this.container.clientHeight || 300;
      if (!this.composer) {
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), b.strength, b.radius, b.threshold);
        this.composer.addPass(this.bloomPass); this.composer.addPass(new OutputPass());
      }
      this.bloomPass.strength = b.strength; this.bloomPass.radius = b.radius; this.bloomPass.threshold = b.threshold;
      this.composer.setSize(w, h);
    } catch (e) { this.log('error', 'Bloom unavailable: ' + e.message); this.composer = null; }
  }

  resize() {
    const w = Math.max(2, this.container.clientWidth), h = Math.max(2, this.container.clientHeight);
    this.renderer.setSize(w, h, false); this.canvas.style.width = '100%'; this.canvas.style.height = '100%';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.composer) this.composer.setSize(w, h);
  }

  /* ───────── building objects ───────── */
  texture(path, o = {}) {
    if (!path) return null;
    const srgb = o.srgb !== false, rep = o.repeat || [1, 1], key = `${path}|${srgb ? 's' : 'l'}|${rep[0]}x${rep[1]}`;
    if (this.texCache.has(key)) return this.texCache.get(key);
    const onErr = () => this.log('error', 'Texture failed: ' + path);
    let t;
    if (/\.tga$/i.test(path)) { t = new THREE.Texture(); import('three/addons/loaders/TGALoader.js').then(({ TGALoader }) => new TGALoader().loadAsync(this.assetUrl(path))).then(tx => { t.image = tx.image; t.needsUpdate = true; }).catch(onErr); }
    else t = this.texLoader.load(this.assetUrl(path), undefined, undefined, onErr);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    if (t.repeat && t.repeat.set) t.repeat.set(rep[0], rep[1]);
    this.texCache.set(key, t); return t;
  }
  applyMaps(m, d) {
    const rep = d.repeat || [1, 1];
    m.map = d.map ? this.texture(d.map, { repeat: rep }) : null; m.normalMap = d.normalMap ? this.texture(d.normalMap, { srgb: false, repeat: rep }) : null;
    m.roughnessMap = d.roughMap ? this.texture(d.roughMap, { srgb: false, repeat: rep }) : null; m.emissiveMap = d.emissiveMap ? this.texture(d.emissiveMap, { repeat: rep }) : null;
    if (d.emissiveMap && d.emissive === '#000000') m.emissive.set('#ffffff'); m.needsUpdate = true;
  }

  makeMaterial(d) {
    const m = new THREE.MeshStandardMaterial({ color: d.color, roughness: d.roughness, metalness: d.metalness, emissive: d.emissive, emissiveIntensity: d.emissiveIntensity, transparent: d.opacity < 1, opacity: d.opacity });
    if (d.map) m.color.set('#ffffff'); this.applyMaps(m, d);
    return m;
  }

  async addObject(d) {
    const group = new THREE.Group(); group.name = d.name; group.userData.id = d.id;
    this.nodes.set(d.id, group); this.scene.add(group);
    this.applyTransform(d);
    group.visible = d.visible;
    if (PRIMS[d.type]) {
      const mesh = new THREE.Mesh(PRIMS[d.type](), this.makeMaterial(d)); mesh.castShadow = d.castShadow; mesh.receiveShadow = d.receiveShadow; mesh.userData.id = d.id;
      group.add(mesh); group.userData.mesh = mesh;
    } else if (d.type === 'pointlight' || d.type === 'spotlight') {
      const L = d.type === 'pointlight' ? new THREE.PointLight(d.light.color, d.light.intensity, d.light.distance, 2) : new THREE.SpotLight(d.light.color, d.light.intensity, d.light.distance, 0.6, 0.4, 2);
      L.castShadow = d.castShadow && d.type === 'spotlight'; group.add(L); group.userData.light = L;
      if (this.mode === 'edit') { const g = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color: d.light.color, wireframe: true })); g.userData.id = d.id; g.userData.helper = true; group.add(g); }
    } else if (d.type === 'empty') {
      if (this.mode === 'edit') { const a = new THREE.AxesHelper(0.8); a.userData.id = d.id; a.userData.helper = true; group.add(a); }
    } else if (d.type === 'model') {
      await this._loadModel(d, group);
    }
    return group;
  }

  async _loadModel(d, group) {
    if (!d.model) return;
    const url = this.assetUrl(d.model); const ext = d.model.split('.').pop().toLowerCase();
    try {
      let root, anims = [];
      if (this.modelCache.has(d.model + '|src')) { const c = this.modelCache.get(d.model + '|src'); root = (await import('three/addons/utils/SkeletonUtils.js')).clone(c.root); anims = c.anims; }
      else {
        if (ext === 'glb' || ext === 'gltf') { const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); const g = await new GLTFLoader().loadAsync(url); root = g.scene; anims = g.animations || []; }
        else if (ext === 'fbx') { const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js'); root = await new FBXLoader().loadAsync(url); anims = root.animations || []; }
        else if (ext === 'dae') { const { ColladaLoader } = await import('three/addons/loaders/ColladaLoader.js'); const c = await new ColladaLoader().loadAsync(url); root = c.scene; anims = c.animations || []; }
        else if (ext === 'stl') { const { STLLoader } = await import('three/addons/loaders/STLLoader.js'); const g = await new STLLoader().loadAsync(url); root = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.6 })); }
        else if (ext === 'ply') { const { PLYLoader } = await import('three/addons/loaders/PLYLoader.js'); const g = await new PLYLoader().loadAsync(url); if (!g.attributes.normal) g.computeVertexNormals(); root = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.6, vertexColors: !!g.attributes.color })); }
        else {
          const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js'); const loader = new OBJLoader();
          try { const { MTLLoader } = await import('three/addons/loaders/MTLLoader.js'); const mtl = await new MTLLoader().setResourcePath(url.slice(0, url.lastIndexOf('/') + 1)).loadAsync(url.replace(/\.obj$/i, '.mtl')); mtl.preload(); loader.setMaterials(mtl); } catch { /* no .mtl next to it — plain material */ }
          root = await loader.loadAsync(url);
        }
        this.modelCache.set(d.model + '|src', { root, anims });
        if (ext === 'glb' || ext === 'gltf' || ext === 'fbx' || ext === 'dae') root = (await import('three/addons/utils/SkeletonUtils.js')).clone(root);
      }
      root.traverse(o => { if (o.isMesh) { o.castShadow = d.castShadow; o.receiveShadow = d.receiveShadow; o.userData.id = d.id; if (o.material && !Array.isArray(o.material) && (d.map || d.normalMap || d.roughMap || d.emissiveMap)) { o.material = o.material.clone(); this.applyMaps(o.material, d); } } });
      group.add(root); group.userData.mesh = root; group.userData.anims = anims;
      if (anims.length) {
        const mixer = new THREE.AnimationMixer(root); group.userData.mixer = mixer; this.mixers.push(mixer);
        const clip = anims.find(a => a.name === d.anim) || (d.anim === '' ? null : null);
        if (clip) mixer.clipAction(clip).play();
      }
    } catch (e) {
      this.log('error', `Model failed (${d.model}): ${e.message}`);
      const ph = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ef4444', wireframe: true })); ph.userData.id = d.id; group.add(ph);
    }
  }

  applyTransform(d, node = this.nodes.get(d.id)) {
    if (!node) return;
    node.position.set(d.pos[0], d.pos[1], d.pos[2]); node.rotation.set(d.rot[0], d.rot[1], d.rot[2]); node.scale.set(d.scl[0], d.scl[1], d.scl[2]);
  }
  refreshObject(d) {
    const n = this.nodes.get(d.id); if (!n) return;
    n.visible = d.visible; this.applyTransform(d, n);
    const mesh = n.userData.mesh;
    if (mesh && mesh.isMesh && mesh.material && !Array.isArray(mesh.material)) {
      const m = mesh.material; m.color.set(d.map ? '#ffffff' : d.color); m.roughness = d.roughness; m.metalness = d.metalness; m.emissive.set(d.emissive); m.emissiveIntensity = d.emissiveIntensity;
      m.transparent = d.opacity < 1; m.opacity = d.opacity; this.applyMaps(m, d);
      mesh.castShadow = d.castShadow; mesh.receiveShadow = d.receiveShadow;
    } else if (mesh && d.type === 'model') {
      mesh.traverse(o => { if (o.isMesh) { o.castShadow = d.castShadow; o.receiveShadow = d.receiveShadow; if (o.material && !Array.isArray(o.material) && (d.map || d.normalMap || d.roughMap || d.emissiveMap)) this.applyMaps(o.material, d); } });
    }
    const L = n.userData.light; if (L) { L.color.set(d.light.color); L.intensity = d.light.intensity; L.distance = d.light.distance; }
  }
  removeObject(id) {
    const n = this.nodes.get(id); if (!n) return;
    this.scene.remove(n); n.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.nodes.delete(id);
    const mx = n.userData.mixer; if (mx) this.mixers = this.mixers.filter(m => m !== mx);
  }
  async rebuild(data) {
    await this.stopPlay();
    this.container.querySelectorAll(':scope > .bc-root, :scope > .bg-hud, :scope > .bg-end').forEach(n => n.remove());
    for (const id of [...this.nodes.keys()]) this.removeObject(id);
    this.data = validateScene(data || this.data);
    await this.applySettings();
    for (const d of this.data.objects) await this.addObject(d);
  }

  /* ───────── editor helpers ───────── */
  pick(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    const hits = ray.intersectObjects([...this.nodes.values()], true);
    for (const h of hits) { if (h.object.userData.id && !(this.grid && h.object === this.grid)) return h.object.userData.id; }
    return null;
  }
  groundPoint(clientX, clientY, y = 0) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    const p = new THREE.Vector3(); const ok = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p);
    return ok ? [Math.round(p.x * 2) / 2, y, Math.round(p.z * 2) / 2] : [0, y, 0];
  }
  boundsOf(id) { const n = this.nodes.get(id); return n ? new THREE.Box3().setFromObject(n) : null; }
  frame(id) {
    const b = this.boundsOf(id); if (!b || b.isEmpty()) return null;
    const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()).length() || 2;
    return { target: c, distance: Math.max(3, s * 1.8) };
  }

  /* ───────── main loop ───────── */
  _loop() {
    if (this._disposed) return;
    this._raf = requestAnimationFrame(this._loop);
    const dt = Math.min(this.clock.getDelta(), 0.1);
    if (this.playing) this._playStep(dt);
    for (const m of this.mixers) m.update(dt);
    this.sky.position.copy(this.camera.position);
    if (this.onFrame) this.onFrame(dt);
    if (this.composer && this.data.settings.bloom.on) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  /* ───────── PLAY MODE ───────── */
  async play({ hud = true } = {}) {
    if (this.playing) return;
    this._snap = this.data.objects.map(d => ({ id: d.id, pos: d.pos.slice(), rot: d.rot.slice(), scl: d.scl.slice(), visible: d.visible }));
    this._spawned = new Set(); this._objDefs = new Map(this.data.objects.map(d => [d.id, d]));
    const S = this.data.settings;
    this.input = new InputState();
    this.physics = new Physics({ gravity: S.gravity, floor: S.floor });
    this.gos = new Map(); this.state = {}; this.time = 0; this.ended = false; this._shake = 0; this._pairCd = new Map();
    this.hudBox = document.createElement('div'); this.hudBox.className = 'bg-hud'; this.container.appendChild(this.hudBox); this._hud = new Map();
    this.controlsUI = new ControlsOverlay(this.container, this.input, {}); this.controlsUI.setControls(this.data.controls);
    if (this.grid) this.grid.visible = false;
    this.cam = { yaw: 0, pitch: 0.35, pos: this.camera.position.clone() };

    for (const d of this.data.objects) this._makeGO(d, this.nodes.get(d.id));
    this.physics.onCollide = (a, b) => this._pair(a, b, 'onCollide');
    this.physics.onTrigger = (t, m, ph) => { this._call(t.go, 'onTrigger', m.go, ph); this._call(m.go, 'onTrigger', t.go, ph); };

    this.api = this._makeAPI(); window.__beastGame = this;
    const mu = this.data.settings.music; if (mu && mu.file) this.music(mu.file, mu.volume);
    this.playing = true; this.onPlayChange && this.onPlayChange(true);
    // scripts
    this.rootGOs = [];
    for (const nm of [this.data.main, ...(this.data.globals || [])]) { const code = this.data.scripts[nm]; if (!code || this.rootGOs.some(g => g.script === nm)) continue; const g = { name: nm, tag: '', hooks: {}, script: nm }; this.rootGOs.push(g); this._runScript(g, code, nm); }
    for (const go of this.gos.values()) { const d = go.def; if (d.script && this.data.scripts[d.script]) this._runScript(go, this.data.scripts[d.script], d.script); }
    for (const go of [...this.gos.values(), ...this.rootGOs]) this._call(go, 'start');
  }

  _bodyFor(d, node) {
    if (d.physics === 'none') return null;
    node.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(node); if (box.isEmpty()) return null;
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    let half = [size.x / 2, size.y / 2, size.z / 2];
    if (d.physics === 'player') half = [Math.min(half[0], 0.5), half[1], Math.min(half[2], 0.5)];
    if (d.physics === 'trigger') half = half.map(h => h * 1.15 + 0.1);
    return { id: d.id, type: d.physics === 'dynamic' ? 'dynamic' : d.physics, pos: [c.x, c.y, c.z], half, off: [c.x - node.position.x, c.y - node.position.y, c.z - node.position.z], gravity: d.physics !== 'trigger', solid: d.tag === 'solid' };
  }

  _makeGO(d, node, defer = false) {
    const G = this; const body = defer ? null : this._bodyFor(d, node);
    const go = {
      id: d.id, def: d, name: d.name, tag: d.tag, node, body, hooks: {}, destroyed: false,
      get position() { return node.position; }, get rotation() { return node.rotation; }, get scale() { return node.scale; },
      get mesh() { return node; },
      get velocity() { return body ? body.vel : [0, 0, 0]; }, set velocity(v) { if (body) body.vel = [v[0], v[1], v[2]]; },
      get onGround() { return !!(body && body.onGround); },
      get visible() { return node.visible; }, set visible(v) { node.visible = !!v; },
      setColor(c) { node.traverse(o => { if (o.isMesh && o.material && o.material.color) { if (Array.isArray(o.material)) return; o.material = o.material.clone(); o.material.color.set(c); } }); },
      move(dx, dy, dz) { node.position.x += dx || 0; node.position.y += dy || 0; node.position.z += dz || 0; if (body) { body.pos[0] += dx || 0; body.pos[1] += dy || 0; body.pos[2] += dz || 0; } },
      teleport(x, y, z) { node.position.set(x, y, z); if (body) { body.pos[0] = x + body.off[0]; body.pos[1] = y + body.off[1]; body.pos[2] = z + body.off[2]; body.vel[0] = body.vel[1] = body.vel[2] = 0; } },
      lookAt(x, y, z) { const p = node.position; node.rotation.y = Math.atan2(x - p.x, z - p.z); },
      get clips() { return (node.userData.anims || []).map(a => a.name); },
      play(name, o = {}) {
        const mx = node.userData.mixer, an = node.userData.anims || []; if (!mx) return false;
        const clip = an.find(a => a.name === name) || an.find(a => a.name.toLowerCase() === String(name).toLowerCase()); if (!clip) return false;
        const next = mx.clipAction(clip); if (go._act === next && !o.restart) return true;
        if (next.reset) next.reset(); if (next.setLoop && THREE.LoopOnce !== undefined) next.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
        next.clampWhenFinished = !!o.once; if (next.fadeIn) next.fadeIn(o.fade ?? 0.2); next.play();
        if (go._act && go._act !== next && go._act.fadeOut) go._act.fadeOut(o.fade ?? 0.2); go._act = next; return true;
      },
      stopAnim() { const mx = node.userData.mixer; if (mx) mx.stopAllAction(); go._act = null; },
      destroy() { G._destroy(go); },
    };
    if (body) { body.go = go; this.physics.add(body); }
    this.gos.set(d.id, go); node.userData.go = go;
    if (d.physics === 'player' && !this.player) this.player = go;
    return go;
  }

  _runScript(go, code, name) {
    const c = compileScript(code, name);
    if (!c.ok) { this.log('error', `Script ${name}: ${c.error}`); return; }
    const self = new Proxy(go, {
      get: (t, k) => (k in t ? t[k] : t.hooks[k]),
      set: (t, k, v) => { if (['start', 'update', 'onCollide', 'onTrigger', 'onDestroy'].includes(k)) t.hooks[k] = v; else t[k] = v; return true; },
    });
    try { c.fn(self, this.api, THREE, this.input); } catch (e) { this.log('error', `Script ${name}: ${e.message}`); }
  }
  _call(go, hook, ...a) {
    if (!go || !go.hooks || typeof go.hooks[hook] !== 'function') return;
    try { go.hooks[hook](...a); } catch (e) { this.log('error', `${go.name}.${hook}: ${e.message}`); go.hooks[hook] = null; }
  }
  _pair(a, b, hook) {
    const k = a.id + '|' + b.id, now = this.time; if ((this._pairCd.get(k) || 0) > now) return; this._pairCd.set(k, now + 0.12);
    if (a.go) this._call(a.go, hook, b.go); if (b.go) this._call(b.go, hook, a.go);
  }
  _destroy(go) {
    if (go.destroyed) return; go.destroyed = true; this._call(go, 'onDestroy');
    if (go.body) this.physics.remove(go.body);
    this.gos.delete(go.id); this.removeObject(go.id);
    if (go === this.player) this.player = null;
  }

  _makeAPI() {
    const G = this;
    return {
      get settings() { return G.data.settings; }, get ended() { return G.ended; }, get time() { return G.time; }, get state() { return G.state; }, get camera() { return G.camera; }, get player() { return G.player; },
      find: (name) => { for (const go of G.gos.values()) if (go.name === name) return go; return null; },
      findAll: (tag) => [...G.gos.values()].filter(go => go.tag === tag),
      random: (a = 0, b = 1) => a + Math.random() * (b - a),
      log: (...a) => G.log('log', a.map(String).join(' ')),
      destroy: (o) => { if (o && o.destroy) o.destroy(); },
      spawn: (what, o = {}) => {
        const model = isModelPath(what);
        const d = makeObject(model ? 'model' : (PRIMS[what] || what === 'empty' ? what : 'box'), o.name || String(what).split('/').pop(), {
          pos: o.pos || [0, 0, 0], rot: o.rot || [0, 0, 0], scl: o.scl || [1, 1, 1], color: o.color || '#9D5CFF', physics: o.physics || 'none', tag: o.tag || '', script: o.script || '', model: model ? what : '',
        });
        G._objDefs.set(d.id, d); G._spawned.add(d.id);
        const group = new THREE.Group(); group.userData.id = d.id; G.nodes.set(d.id, group); G.scene.add(group); G.applyTransform(d, group);
        let go;
        if (PRIMS[d.type]) { const mesh = new THREE.Mesh(PRIMS[d.type](), G.makeMaterial(d)); mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.id = d.id; group.add(mesh); group.userData.mesh = mesh; go = G._makeGO(d, group); }
        else { go = G._makeGO(d, group, true); G._loadModel(d, group).then(() => { if (go.destroyed) return; const b = G._bodyFor(d, group); if (b) { b.go = go; go.body = b; G.physics.add(b); } }); }
        if (go.body) { if (o.velocity) go.body.vel = o.velocity.slice(); if (o.gravity === false) go.body.gravity = false; }
        if (d.script && G.data.scripts[d.script]) { G._runScript(go, G.data.scripts[d.script], d.script); G._call(go, 'start'); }
        return go;
      },
      ui: { text: (id, text) => G._hudText(id, text) },
      gameOver: (msg) => G._end('GAME OVER', msg, '#ef4444'),
      win: (msg) => G._end('YOU WIN', msg, '#22c55e'),
      setSun: (p = {}) => { Object.assign(G.data.settings.sun, p); G.applySettings(); },
      setSky: (p = {}) => { Object.assign(G.data.settings.sky, p); G.applySettings(); },
      shake: (a = 0.4) => { G._shake = Math.max(G._shake, a); },
      music: (path, vol) => G.music(path, vol), assetUrl: (p) => G.assetUrl(p), loadText: async (p) => (await fetch(G.assetUrl(p))).text(),
      sound: (path, vol = 1) => { try { const a = new Audio(G.assetUrl(path)); a.volume = Math.max(0, Math.min(1, vol)); a.play().catch(() => {}); } catch { /* ignore */ } },
    };
  }

  music(path, vol = 0.5) {
    try { if (this._music) { this._music.pause(); } const a = new Audio(this.assetUrl(path)); a.loop = true; a.volume = Math.max(0, Math.min(1, vol)); a.play().catch(() => {}); this._music = a; } catch { /* ignore */ }
  }
  _hudText(id, text) {
    let el = this._hud.get(id);
    if (!el) { el = document.createElement('div'); el.className = 'bg-hud-line'; this.hudBox.appendChild(el); this._hud.set(id, el); }
    el.textContent = String(text);
  }
  _end(title, msg, color) {
    if (this.ended) return; this.ended = true;
    const o = document.createElement('div'); o.className = 'bg-end'; o.style.setProperty('--c', color);
    o.innerHTML = `<div class="bg-end-box"><h2></h2><p></p><button type="button">Play again</button></div>`;
    o.querySelector('h2').textContent = title; o.querySelector('p').textContent = msg || '';
    o.querySelector('button').addEventListener('click', async () => { o.remove(); await this.stopPlay(); await this.play(); });
    this.container.appendChild(o); this._endEl = o;
  }

  _playStep(dt) {
    this.time += dt; const S = this.data.settings, inp = this.input, P = this.player, cam = this.cam;
    // built-in character controller
    if (P && P.body && !this.ended && P.controller !== false) {
      const b = P.body, mv = inp.move, look = inp.look;
      const mode = S.camera.mode;
      cam.yaw -= look.x * dt * 2.6; cam.pitch = Math.max(-0.2, Math.min(1.2, cam.pitch + look.y * dt * 1.8 * (mode === 'first' ? -1 : 1)));
      // swipe: finger right turns right, finger up looks up
      cam.yaw -= inp.drag.x * 0.006; cam.pitch = Math.max(-0.2, Math.min(1.2, cam.pitch + inp.drag.y * 0.004)); inp.drag.x = inp.drag.y = 0;
      if (mode === 'top') cam.yaw = 0;
      const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = -fz, rz = fx;
      let dx, dz;
      if (mode === 'side') { dx = mv.x; dz = 0; } else if (mode === 'top') { dx = mv.x; dz = -mv.y; } else { dx = fx * mv.y + rx * mv.x; dz = fz * mv.y + rz * mv.x; }
      const sp = S.player.speed * (inp.button('sprint') ? S.player.sprint : 1);
      const accel = b.onGround ? 14 : 5, k = Math.min(1, accel * dt);
      b.vel[0] += (dx * sp - b.vel[0]) * k; b.vel[2] += (dz * sp - b.vel[2]) * k;
      P._coyote = b.onGround ? 0.12 : Math.max(0, (P._coyote || 0) - dt);
      P._buffer = inp.pressed('jump') ? 0.12 : Math.max(0, (P._buffer || 0) - dt);
      if (P._buffer > 0 && P._coyote > 0) { b.vel[1] = S.player.jump; P._coyote = 0; P._buffer = 0; }
      if (Math.hypot(dx, dz) > 0.1 && mode !== 'first') { const want = Math.atan2(dx, dz); let d = want - P.node.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); P.node.rotation.y += d * Math.min(1, 12 * dt); }
      if (mode === 'first') P.node.rotation.y = cam.yaw + Math.PI;
    }
    if (P && P.body && P.controller !== false && !this.ended) this._autoAnim(P);
    this.physics.step(dt);
    for (const go of this.gos.values()) if (go.body) { const b = go.body; go.node.position.set(b.pos[0] - b.off[0], b.pos[1] - b.off[1], b.pos[2] - b.off[2]); }
    for (const go of [...this.gos.values(), ...this.rootGOs]) this._call(go, 'update', dt);
    // scripts may move bodies directly via position: write back for kinematic statics
    for (const go of this.gos.values()) if (go.body && go.body.type !== 'dynamic' && go.body.type !== 'player') {
      const b = go.body, nx = go.node.position.x + b.off[0], ny = go.node.position.y + b.off[1], nz = go.node.position.z + b.off[2];
      const dx = nx - b.pos[0], dy = ny - b.pos[1], dz = nz - b.pos[2];
      if (b.type === 'static' && (dx || dy || dz) && P && P.body && P.body.onGround) {       // carry whoever stands on a moving platform
        const pb = P.body, feet = pb.pos[1] - pb.half[1], top = b.pos[1] + b.half[1];
        if (Math.abs(feet - top) < 0.2 && Math.abs(pb.pos[0] - b.pos[0]) < b.half[0] + pb.half[0] && Math.abs(pb.pos[2] - b.pos[2]) < b.half[2] + pb.half[2]) { pb.pos[0] += dx; pb.pos[1] += dy; pb.pos[2] += dz; }
      }
      b.pos[0] = nx; b.pos[1] = ny; b.pos[2] = nz;
    }
    if (this._artFor !== this.physics) { this._art?.dispose(); this._art = createArt(this); this._artFor = this.physics; }
    this._art.step(dt);
    // games with their own controller (runner) also own the camera
    if (!P || P.controller !== false) this._camera(dt);
    inp.endFrame();
  }

  /* picks idle / walk / run / jump clips of a character model by name (or by the object's animMap) */
  _pickClip(go, state) {
    const names = go.clips; if (!names.length) return null;
    const map = (go.def.animMap || {})[state]; if (map && names.includes(map)) return map;
    const RE = { idle: /idle|stand|breath|rest|wait/i, walk: /walk/i, run: /run|sprint|jog/i, jump: /jump|fall|air/i };
    const find = (re) => names.find(n => re.test(n));
    return find(RE[state]) || (state === 'run' ? find(RE.walk) : state === 'walk' ? find(RE.run) : state === 'jump' ? find(RE.idle) : null) || (state === 'idle' ? null : null);
  }
  _autoAnim(P) {
    if (!P.clips.length) return; const b = P.body, S = this.data.settings;
    const sp = Math.hypot(b.vel[0], b.vel[2]);
    const st = (!b.onGround && (P._coyote || 0) <= 0) ? 'jump' : sp > S.player.speed * 1.25 ? 'run' : sp > 0.6 ? 'walk' : 'idle';
    if (P._st === st) return; P._st = st; const nm = this._pickClip(P, st); if (nm) P.play(nm);
  }

  _camera(dt) {
    const S = this.data.settings, c = S.camera, P = this.player, cam = this.cam; if (!P) return;
    const t = P.node.position, head = new THREE.Vector3(t.x, t.y + 1.0, t.z); let want, look = head.clone();
    if (c.mode === 'first') { want = new THREE.Vector3(t.x, t.y + 0.7, t.z); P.node.visible = false; }
    else {
      P.node.visible = true;
      if (c.mode === 'top') want = new THREE.Vector3(head.x, head.y + c.distance * 2.2, head.z + 0.01);
      else if (c.mode === 'side') want = new THREE.Vector3(head.x, head.y + c.height * 0.4, head.z + c.distance * 1.6);
      else { const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch); want = new THREE.Vector3(head.x + Math.sin(cam.yaw) * cp * c.distance, head.y + sp * c.distance + 0.5, head.z + Math.cos(cam.yaw) * cp * c.distance); }
    }
    const k = c.mode === 'first' ? 1 : Math.min(1, 9 * dt); cam.pos.lerp(want, k); this.camera.position.copy(cam.pos);
    if (c.mode === 'first') { this.camera.rotation.order = 'YXZ'; this.camera.rotation.set(-cam.pitch + 0.35, cam.yaw, 0); }
    else this.camera.lookAt(look);
    if (this._shake > 0.001) { this.camera.position.x += (Math.random() - 0.5) * this._shake; this.camera.position.y += (Math.random() - 0.5) * this._shake; this._shake *= Math.pow(0.02, dt); }
  }

  async stopPlay() {
    this._art?.dispose(); this._art = this._artFor = null;
    if (!this.playing) return;
    this.playing = false;
    for (const go of [...this.gos.values()]) if (this._spawned.has(go.id)) { this.removeObject(go.id); }
    for (const id of this._spawned) this.removeObject(id);
    for (const s of this._snap) { const d = this.data.objects.find(o => o.id === s.id); const n = this.nodes.get(s.id); if (d && n) { n.position.set(...s.pos); n.rotation.set(...s.rot); n.scale.set(...s.scl); n.visible = s.visible; } }
    if (this._music) { this._music.pause(); this._music = null; }
    this.controlsUI && this.controlsUI.destroy(); this.hudBox && this.hudBox.remove(); this._endEl && this._endEl.remove();
    this.player = null; this.physics = null; this.gos = new Map(); this.input = null;
    this.camera.rotation.order = 'XYZ'; if (this.grid) this.grid.visible = true;
    this.onPlayChange && this.onPlayChange(false);
  }

  dispose() {
    this._disposed = true; cancelAnimationFrame(this._raf); this.ro.disconnect();
    if (this.playing) { this.playing = false; this.controlsUI && this.controlsUI.destroy(); }
    this.renderer.dispose(); this.canvas.remove(); this.vignette.remove();
  }
}

export { THREE, validateScene, DEFAULT_SETTINGS };
