'use strict';
/**
 * three.js vendor cache.
 * Beast Mode needs three.js (+ loaders). Instead of bloating the download we fetch
 * a pinned release ONCE (≈2-3 MB) the first time Beast Mode opens, cache it under
 * frontend/public/vendor/three and serve it locally forever after (works offline).
 *   /vendor/three/three.module.js        -> three/build/three.module.js
 *   /vendor/three/addons/<path>          -> three/examples/jsm/<path>
 */
const fs = require('fs');
const path = require('path');

const VERSION = '0.160.0';
const CDNS = [`https://cdn.jsdelivr.net/npm/three@${VERSION}`, `https://unpkg.com/three@${VERSION}`];
const DIR = path.join(__dirname, '../../frontend/public/vendor/three');
const inflight = new Map();

// Everything Beast Mode imports (dependencies are discovered automatically).
const CORE = [
  'three.module.js',
  'addons/loaders/GLTFLoader.js', 'addons/loaders/FBXLoader.js', 'addons/loaders/OBJLoader.js', 'addons/loaders/MTLLoader.js',
  'addons/loaders/RGBELoader.js', 'addons/loaders/EXRLoader.js', 'addons/loaders/TGALoader.js', 'addons/loaders/ColladaLoader.js', 'addons/loaders/STLLoader.js', 'addons/loaders/PLYLoader.js',
  'addons/controls/OrbitControls.js', 'addons/controls/TransformControls.js',
  'addons/postprocessing/EffectComposer.js', 'addons/postprocessing/RenderPass.js',
  'addons/postprocessing/UnrealBloomPass.js', 'addons/postprocessing/OutputPass.js',
  'addons/utils/SkeletonUtils.js', 'addons/utils/BufferGeometryUtils.js',
];

const SAFE = /^[a-zA-Z0-9_\-./]+$/;
function remoteFor(rel) {
  if (rel === 'three.module.js') return 'build/three.module.js';
  if (rel.startsWith('addons/')) return 'examples/jsm/' + rel.slice(7);
  return null;
}
function localFile(rel) { return path.join(DIR, rel); }
function valid(rel) { return SAFE.test(rel) && !rel.includes('..') && /\.(js|json)$/.test(rel) && !!remoteFor(rel); }

async function download(rel) {
  const dest = localFile(rel);
  if (fs.existsSync(dest)) return dest;
  if (inflight.has(rel)) return inflight.get(rel);
  const p = (async () => {
    let lastErr;
    for (const base of CDNS) {
      try {
        const r = await fetch(`${base}/${remoteFor(rel)}`, { signal: AbortSignal.timeout(30000) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const text = await r.text();
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest + '.tmp', text); fs.renameSync(dest + '.tmp', dest);
        // pull relative imports of addons (e.g. FBXLoader -> curves/NURBSCurve.js, libs/fflate.module.js)
        if (rel.startsWith('addons/')) {
          const dir = path.posix.dirname(rel);
          const deps = [...text.matchAll(/(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g)].map(m => path.posix.normalize(path.posix.join(dir, m[1])));
          await Promise.all(deps.filter(valid).map(d => download(d).catch(() => {})));
        }
        return dest;
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('download failed');
  })().finally(() => inflight.delete(rel));
  inflight.set(rel, p);
  return p;
}

/** Express middleware: serve from cache, downloading on first request. */
async function middleware(req, res, next) {
  if (!req.path.startsWith('/vendor/three/')) return next();
  const rel = decodeURIComponent(req.path.slice('/vendor/three/'.length));
  if (!valid(rel)) return res.status(404).type('text/plain').send('Not found');
  try {
    const file = await download(rel);
    res.set('Cache-Control', 'public, max-age=604800, immutable');
    res.type('application/javascript').sendFile(file);
  } catch (e) {
    res.status(503).type('text/plain').send(
      'Beast Mode needs to download the 3D engine once (' + (e.cause?.code || e.message) + '). Connect to the internet and reload, or run: npm run vendor:three');
  }
}

function status() {
  return { version: VERSION, ready: CORE.every(f => fs.existsSync(localFile(f))), cached: CORE.filter(f => fs.existsSync(localFile(f))).length, total: CORE.length };
}
async function prefetch() {
  for (const f of CORE) await download(f);
  return status();
}

module.exports = { middleware, status, prefetch, VERSION };
