'use strict';
const T0 = Date.now();
const express   = require('express');
const http      = require('http');
const WebSocket = require('ws');
const path      = require('path');
const fs        = require('fs');
const os        = require('os');
const zlib      = require('zlib');
const { spawn } = require('child_process');
const { localOnly, sameOrigin, originOk, allowedClient } = require('./services/netGuard');

const app    = express();
const server = http.createServer(app);

// ── WebSocket: same-origin + allowed-client only (blocks cross-site hijacking) ──
const wss = new WebSocket.Server({
  server, path: '/ws', perMessageDeflate: { threshold: 2048 },
  verifyClient: ({ origin, req }) =>
    allowedClient(req.socket.remoteAddress || '') && originOk(origin, req.headers.host),
});

app.disable('x-powered-by');
const FRONTEND = path.join(__dirname, '../frontend/public');
const HOME = process.env.HOME || '/root';
const EXPORT_BASE = path.join(HOME, 'orin-ide-projects');
const SKIP = ['node_modules', '.git', '__pycache__'];

// Lazy heavy deps — keeps cold start fast.
const lazy = (name) => { let m; return () => (m || (m = require(name))); };
const _unzipper = lazy('unzipper');
const _archiver = lazy('archiver');

function ensureDir(d) { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); }
function safeName(n) { return typeof n === 'string' && /^[a-zA-Z0-9_\-. ]{1,128}$/.test(n) && n !== '.' && n !== '..'; }

// ── Cross-site protection for every API call ───────────────────────────────
app.use('/api', sameOrigin);

app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: true, limit: '100mb' }));

// three.js is fetched once on demand and cached locally (Beast Mode)
const threeVendor = require('./services/threeVendor');
app.use(threeVendor.middleware);
app.get('/api/beast/status', localOnly, (req, res) => res.json(threeVendor.status()));
app.post('/api/beast/prefetch', localOnly, async (req, res) => { try { res.json(await threeVendor.prefetch()); } catch (e) { res.status(503).json({ error: e.message }); } });

// ── Static files: gzip for remote clients, sensible caching ────────────────
const GZ = new Map();
const COMPRESSIBLE = /\.(js|css|html|svg|json|map|txt|md)$/i;
app.use((req, res, next) => {
  if (req.method !== 'GET' || !COMPRESSIBLE.test(req.path)) return next();
  if (!/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next();
  const ip = req.socket.remoteAddress || '';
  if (/^(::1|127\.|::ffff:127\.)/.test(ip)) return next(); // loopback: compression only wastes CPU
  const file = path.join(FRONTEND, decodeURIComponent(req.path));
  if (!file.startsWith(FRONTEND) || !fs.existsSync(file)) return next();
  try {
    const st = fs.statSync(file);
    if (!st.isFile() || st.size < 1024) return next();
    const key = file + ':' + st.mtimeMs;
    let buf = GZ.get(key);
    if (!buf) { buf = zlib.gzipSync(fs.readFileSync(file), { level: 6 }); GZ.set(key, buf); }
    res.set({ 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Content-Length': buf.length });
    res.type(path.extname(file));
    res.set('Cache-Control', req.path.startsWith('/vendor/') ? 'public, max-age=604800, immutable' : 'no-cache');
    return res.end(buf);
  } catch { return next(); }
});

app.use(express.static(FRONTEND, {
  etag: true,
  setHeaders(res, file) {
    // Vendor bundles (Monaco, xterm, fonts) never change → cache hard.
    // Our own JS/CSS revalidate with ETag (fast 304) instead of no-store.
    res.setHeader('Cache-Control', file.includes(`${path.sep}vendor${path.sep}`)
      ? 'public, max-age=604800, immutable' : 'no-cache');
  },
}));

app.use('/api/files',    require('./routes/files'));
app.use('/api/terminal', require('./routes/terminal'));
app.use('/api/preview',  require('./routes/preview'));
app.use('/api/export',   require('./routes/export'));

// ══════════════════════════════════════════════════════════════════════════════
// ZIP IMPORT / EXPORT
// ══════════════════════════════════════════════════════════════════════════════
app.get('/api/export-zip/:proj', localOnly, (req, res) => {
  const proj = req.params.proj;
  if (!safeName(proj)) return res.status(400).json({ error: 'Invalid project name' });
  const dir = path.join(EXPORT_BASE, proj);
  if (!fs.existsSync(dir)) return res.status(404).json({ error: 'Project not found' });

  const safe = proj.replace(/[^a-zA-Z0-9_\-.]/g, '_');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${safe}.zip"`);
  res.setHeader('Cache-Control', 'no-store');

  const arc = new (_archiver().ZipArchive)({ zlib: { level: 6 } });
  arc.on('error', e => { console.error('[export error]', e.message); if (!res.headersSent) res.status(500).end(); else res.end(); });
  arc.pipe(res);
  arc.directory(dir, proj, entry => (SKIP.some(s => entry.name.split('/').includes(s)) ? false : entry));
  arc.finalize();
});

/** Extract a ZIP buffer into ~/orin-ide-projects/<name>. Shared by every import route. */
async function importZipBuffer(zipBuf, fileName, requestedName) {
  const dir = await _unzipper().Open.buffer(zipBuf);
  const entries = dir.files.filter(e => e.type !== 'Directory');
  if (!entries.length) { const e = new Error('ZIP is empty'); e.status = 400; throw e; }

  const filePaths = dir.files.map(e => e.path.replace(/\\/g, '/'));
  const roots = [...new Set(filePaths.map(p => p.split('/')[0]).filter(Boolean))];
  let strip = '';
  if (roots.length === 1 && filePaths.some(p => p.includes('/'))) {
    const candidate = roots[0] + '/';
    if (filePaths.every(p => p.startsWith(candidate) || p === roots[0])) strip = candidate;
  }

  let projName = (requestedName || '').trim();
  if (!projName) projName = strip ? strip.replace(/\/$/, '') : (fileName || 'imported').replace(/\.zip$/i, '');
  projName = projName.replace(/[^a-zA-Z0-9_\-. ]/g, '_').trim() || 'imported-project';

  const projPath = path.join(EXPORT_BASE, projName);
  ensureDir(projPath);

  let count = 0;
  for (const entry of entries) {
    let rel = entry.path.replace(/\\/g, '/');
    if (strip && rel.startsWith(strip)) rel = rel.slice(strip.length);
    if (!rel) continue;
    if (SKIP.some(s => rel === s || rel.startsWith(s + '/') || rel.includes('/' + s + '/'))) continue;
    const dest = path.resolve(projPath, rel);
    if (dest !== projPath && !dest.startsWith(projPath + path.sep)) continue; // zip-slip guard
    ensureDir(path.dirname(dest));
    fs.writeFileSync(dest, await entry.buffer());
    count++;
  }
  return { success: true, projectName: projName, filesExtracted: count };
}

// Preferred: raw binary body (no 33% base64 bloat, no giant JSON string — works on phones).
app.post('/api/import-zip-raw', localOnly,
  express.raw({ type: () => true, limit: '1gb' }),
  async (req, res) => {
    try {
      if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'No ZIP data provided' });
      res.json(await importZipBuffer(req.body, req.query.fileName, req.query.name));
    } catch (e) {
      console.error('[import-zip-raw]', e.message);
      res.status(e.status || 500).json({ error: 'Import failed: ' + e.message });
    }
  });

// Legacy JSON/base64 route — kept so cached older frontends still work.
app.post('/api/import-zip', localOnly, async (req, res) => {
  try {
    const { zipData, fileName, projectName } = req.body || {};
    if (!zipData) return res.status(400).json({ error: 'No ZIP data provided' });
    res.json(await importZipBuffer(Buffer.from(zipData, 'base64'), fileName, projectName));
  } catch (e) {
    console.error('[import-zip]', e.message);
    res.status(e.status || 500).json({ error: 'Import failed: ' + e.message });
  }
});

// Asset pack (ZIP of models/textures/audio) -> extracted into <project>/<dir> (default game/assets), folders preserved
app.post('/api/import-assets-zip', localOnly, express.raw({ type: () => true, limit: '1gb' }), async (req, res) => {
  try {
    const project = String(req.query.project || ''); if (!safeName(project)) return res.status(400).json({ error: 'Invalid project' });
    const sub = String(req.query.dir || 'game/assets').replace(/\\/g, '/').split('/').filter(Boolean);
    if (!sub.length || sub.some(p => p === '..' || !/^[\w\-. ]+$/.test(p))) return res.status(400).json({ error: 'Invalid folder' });
    if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'No ZIP data' });
    const base = path.resolve(EXPORT_BASE, project, ...sub); ensureDir(base);
    const dir = await _unzipper().Open.buffer(req.body);
    const entries = dir.files.filter(e => e.type !== 'Directory' && !/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)/.test(e.path));
    const paths = entries.map(e => e.path.replace(/\\/g, '/')); const roots = [...new Set(paths.map(p => p.split('/')[0]))];
    const strip = roots.length === 1 && paths.every(p => p.includes('/')) ? roots[0] + '/' : '';
    const written = [];
    for (const e of entries) {
      let rel = e.path.replace(/\\/g, '/'); if (strip && rel.startsWith(strip)) rel = rel.slice(strip.length); if (!rel) continue;
      const dest = path.resolve(base, rel); if (!dest.startsWith(base + path.sep)) continue;
      ensureDir(path.dirname(dest)); fs.writeFileSync(dest, await e.buffer()); written.push(sub.join('/') + '/' + rel);
    }
    res.json({ success: true, count: written.length, files: written.slice(0, 500) });
  } catch (e) { res.status(500).json({ error: 'Pack import failed: ' + e.message }); }
});

// ══════════════════════════════════════════════════════════════════════════════
// AI: proxy · live model sync · checkpoints
// ══════════════════════════════════════════════════════════════════════════════
const ai = require('./services/aiProxy');
app.post('/api/ai/proxy',  localOnly, ai.proxy);
app.post('/api/ai/models', localOnly, ai.models);
app.get('/api/ai/free-models', localOnly, ai.freeModels);

const cp = require('./services/checkpoints');
const cpRoute = (fn) => (req, res) => {
  try { res.json(fn(req)); } catch (e) { res.status(400).json({ error: e.message }); }
};
app.get('/api/agent/:proj/checkpoints',            localOnly, cpRoute(r => ({ checkpoints: cp.list(r.params.proj) })));
app.post('/api/agent/:proj/checkpoints',           localOnly, cpRoute(r => ({ checkpoint: cp.create(r.params.proj, r.body?.label) })));
app.post('/api/agent/:proj/checkpoints/:id/restore', localOnly, cpRoute(r => cp.restore(r.params.proj, r.params.id)));
app.delete('/api/agent/:proj/checkpoints/:id',     localOnly, cpRoute(r => { cp.remove(r.params.proj, r.params.id); return { ok: true }; }));

app.get('/api/health', (_, res) => res.json({ ok: true, t: Date.now(), uptime: process.uptime(), version: require('../package.json').version }));

// ══════════════════════════════════════════════════════════════════════════════
// WebSocket terminal / streaming exec
// ══════════════════════════════════════════════════════════════════════════════
const termMgr  = require('./services/terminalManager');
const watchMgr = require('./services/watcherManager');
const { detectShell } = require('./services/shellDetect');

const { BASE, TERMUX_PATH } = require('./routes/terminal');

// Track running streaming processes per connection
const runningProcs = new Map();

// ── Security: validate commands coming over WebSocket ────────────────────
// Note: this is a UX guard against accidental destruction, not a complete
// security boundary. A determined local user already has shell access.
const BANNED_PATTERNS = [
  /\brm\b.*\s+[\/~]/,          // catches -rf, -r -f, --no-preserve-root, etc.
  /\bmkfs\b/,
  /\bdd\b.*\bif=/,
  /:\(\)\s*\{.*:\s*\|.*:\s*&\s*\}.*:/,  // fork bomb
];
const MAX_CMD_LEN = 4096;

function validateCommand(cmd) {
  if (typeof cmd !== 'string' || cmd.length === 0) return 'command required';
  if (cmd.length > MAX_CMD_LEN) return 'command too long';
  for (const pat of BANNED_PATTERNS) {
    if (pat.test(cmd)) return 'command not allowed';
  }
  return null;
}

// ── Security: project name whitelist for WebSocket paths ─────────────────
function safeProject(name) {
  return !name || /^[a-zA-Z0-9_\-. ]{1,128}$/.test(name);
}

const MAX_OUTPUT_BYTES = 10 * 1024 * 1024; // 10 MB cap per execution

wss.on('connection', (ws) => {
  // ── Security: connection limit (max 10 concurrent WS clients) ────────────
  if (wss.clients.size > 10) {
    ws.close(1008, 'Too many connections');
    return;
  }
  const cid = Date.now() + '_' + Math.random().toString(36).slice(2);

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());

      // ── Real-time streaming exec over WebSocket ──────────────
      if (msg.type === 'terminal:exec') {
        const { command, project } = msg;

        const err = validateCommand(command);
        if (err) {
          ws.send(JSON.stringify({ type: 'terminal:output', data: `\r\nError: ${err}\r\n` }));
          ws.send(JSON.stringify({ type: 'terminal:done', exitCode: 1 }));
          return;
        }

        if (!safeProject(project)) {
          ws.send(JSON.stringify({ type: 'terminal:output', data: '\r\nError: invalid project name\r\n' }));
          ws.send(JSON.stringify({ type: 'terminal:done', exitCode: 1 }));
          return;
        }

        // Kill previous proc for this connection if still running
        if (runningProcs.has(cid)) {
          try { runningProcs.get(cid).kill(); } catch {}
          runningProcs.delete(cid);
        }

        const cwd = project ? path.join(BASE, project) : BASE;
        const shell = detectShell();

        const child = spawn(shell, ['-c', command], {
          cwd,
          env: {
            ...process.env,
            TERM: 'xterm-256color',
            FORCE_COLOR: '1',
            PYTHONUNBUFFERED: '1',
            PATH: TERMUX_PATH,
          },
        });

        runningProcs.set(cid, child);

        let totalBytes = 0, outputCapped = false;

        // Coalesce bursts: one WebSocket frame per ~16 ms instead of one per tiny chunk.
        let buf = '', timer = null;
        const flushOut = () => {
          timer = null;
          if (!buf || ws.readyState !== WebSocket.OPEN) { buf = ''; return; }
          const data = buf; buf = '';
          ws.send(JSON.stringify({ type: 'terminal:output', data }));
        };
        const send = (data) => {
          buf += data;
          if (buf.length > 32768) { clearTimeout(timer); flushOut(); }
          else if (!timer) timer = setTimeout(flushOut, 16);
        };

        const sendSafe = (chunk) => {
          if (outputCapped) return;
          const s = chunk.toString();
          const len = Buffer.byteLength(s);
          totalBytes += len;
          if (totalBytes > MAX_OUTPUT_BYTES) {
            outputCapped = true;
            send(s.slice(0, Math.max(0, MAX_OUTPUT_BYTES - (totalBytes - len))));
            send('\r\n[output truncated — limit reached]\r\n');
            return;
          }
          send(s);
        };

        child.stdout.on('data', d => sendSafe(d));
        child.stderr.on('data', d => sendSafe(d));

        child.on('close', (code) => {
          clearTimeout(timer); flushOut();
          runningProcs.delete(cid);
          if (ws.readyState === WebSocket.OPEN)
            ws.send(JSON.stringify({ type: 'terminal:done', exitCode: code ?? 0 }));
        });

        child.on('error', (err) => {
          runningProcs.delete(cid);
          send('\r\nError: ' + err.message + '\r\n');
        });

        return;
      }

      // ── Kill running process (Ctrl+C) ────────────────────────
      if (msg.type === 'terminal:kill') {
        if (runningProcs.has(cid)) {
          try { runningProcs.get(cid).kill('SIGINT'); } catch {}
          runningProcs.delete(cid);
          if (ws.readyState === WebSocket.OPEN)
            ws.send(JSON.stringify({ type: 'terminal:output', data: '\r\n^C\r\n' }));
        }
        return;
      }

      // ── Send stdin to running process ────────────────────────
      if (msg.type === 'terminal:stdin') {
        const proc = runningProcs.get(cid);
        if (proc && proc.stdin && !proc.stdin.destroyed) {
          proc.stdin.write(msg.data);
        }
        return;
      }

      // ── Original PTY-based terminal (node-pty path) ──────────
      if (msg.type === 'terminal:create') termMgr.create(cid, ws, msg.cwd);
      else if (msg.type === 'terminal:input') termMgr.write(cid, msg.data);
      else if (msg.type === 'terminal:resize') termMgr.resize(cid, msg.cols, msg.rows);
      else if (msg.type === 'watch:start') watchMgr.watch(msg.projectPath, ws);
      else if (msg.type === 'watch:stop')  watchMgr.stop(msg.projectPath);

    } catch (e) { console.error('ws msg error:', e.message); }
  });

  ws.on('close', () => {
    termMgr.destroy(cid);
    if (runningProcs.has(cid)) {
      try { runningProcs.get(cid).kill(); } catch {}
      runningProcs.delete(cid);
    }
  });

  ws.send(JSON.stringify({ type: 'connected', cid }));
});

// ── JSON error handler — never send HTML error pages to API callers ─────────
app.use('/api', (err, req, res, next) => {
  console.error('[API error]', err.message || err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

app.get('/{*path}', (req, res) => {
  // A missing static asset must 404, not silently return index.html
  // (that surfaces as a confusing "Unexpected token '<'" in the browser).
  if (/\.[a-zA-Z0-9]+$/.test(req.path) && !req.path.endsWith('.html')) {
    return res.status(404).type('text/plain').send('Not found: ' + req.path);
  }
  res.sendFile(path.join(FRONTEND, 'index.html'));
});

// ── Listen (loopback by default; --lan / HOST=0.0.0.0 to share on your network) ──
const HOST = process.env.HOST || (process.env.ORIN_ALLOW_LAN === '1' ? '0.0.0.0' : '127.0.0.1');
let PORT = parseInt(process.env.PORT, 10) || 3000;

function lanAddrs() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(i.address);
  }
  return out;
}

function start(attempt = 0) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && attempt < 10 && !process.env.ORIN_STRICT_PORT) {
      console.log(`  Port ${PORT} is busy — trying ${PORT + 1}`);
      PORT++; start(attempt + 1);
    } else { console.error('Failed to start:', err.message); process.exit(1); }
  });
  server.listen(PORT, HOST, () => {
    const ms = Date.now() - T0;
    console.log(`\n  ◆ OrinIDE ready in ${ms} ms`);
    console.log(`  ➜ Local : http://127.0.0.1:${PORT}`);
    if (HOST === '0.0.0.0') for (const a of lanAddrs()) console.log(`  ➜ LAN   : http://${a}:${PORT}`);
    console.log(`  ➜ Data  : ~/orin-ide-projects/\n`);
    if (process.send) process.send({ type: 'ready', port: PORT });
  });
}
start();

process.on('uncaughtException', e => console.error('[uncaught]', e.message));
process.on('unhandledRejection', e => console.error('[unhandled]', e && e.message || e));
