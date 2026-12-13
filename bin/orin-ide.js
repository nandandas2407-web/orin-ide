#!/usr/bin/env node
'use strict';

const path = require('path');
const fs   = require('fs');
const os   = require('os');
const { spawn, spawnSync } = require('child_process');

const pkg        = require('../package.json');
const serverPath = path.join(__dirname, '..', 'backend', 'server.js');
const setupScript= path.join(__dirname, '..', 'setup.sh');

// Flag written BEFORE setup starts so a killed setup never re-runs
const firstRunFlag = path.join(os.homedir(), '.orin-ide-setup-done');

const G = '\x1b[32m';
const C = '\x1b[36m';
const Y = '\x1b[33m';
const B = '\x1b[1m';
const R = '\x1b[0m';

console.log(`\n${B}${C}  ◆ OrinIDE v${pkg.version}${R}  \x1b[2magentic AI IDE · plan → code → verify → review${R}`);

// ── Detect Termux ─────────────────────────────────────────────
const isTermux = !!(
  process.env.PREFIX && process.env.PREFIX.includes('com.termux')
);

// ── First-run setup (Termux only) ─────────────────────────────
if (isTermux && !fs.existsSync(firstRunFlag)) {
  console.log(`${Y}${B}First run on Termux — running full setup...${R}\n`);

  // Write flag FIRST so a Ctrl+C mid-setup never causes re-install
  fs.writeFileSync(firstRunFlag, pkg.version);

  if (fs.existsSync(setupScript)) {
    spawnSync('chmod', ['+x', setupScript]);
    const result = spawnSync('bash', [setupScript], { stdio: 'inherit' });
    if (result.status !== 0) {
      console.log(`\n${Y}⚠  Some packages had warnings — non-fatal.${R}\n`);
    }
  } else {
    console.log(`${Y}⚠  setup.sh not found, skipping.${R}\n`);
  }

  console.log(`\n${G}${B}✔ Setup complete! Starting OrinIDE...${R}\n`);
}

// ── Flags ─────────────────────────────────────────────────────
const args = process.argv.slice(2);
let port = parseInt(process.env.PORT, 10) || 3000;
const portIdx = args.findIndex(a => a === '--port' || a === '-p');
if (portIdx !== -1 && args[portIdx + 1]) port = parseInt(args[portIdx + 1], 10);
const lan = args.includes('--lan');
const noOpen = args.includes('--no-open');
if (args.includes('-h') || args.includes('--help')) {
  console.log('Usage: orin-ide [--port N] [--lan] [--no-open]\n  --lan      share on your private network (Wi-Fi)\n  --no-open  do not open the browser');
  process.exit(0);
}

// ── Launch server (no extra work, no fixed delays) ─────────────
const env = { ...process.env, PORT: String(port) };
if (lan) env.ORIN_ALLOW_LAN = '1';
const server = spawn(process.execPath, [serverPath], { stdio: ['inherit', 'inherit', 'inherit', 'ipc'], env });

// Open the browser the moment the server says it is ready (not after a blind 1.2s sleep)
server.on('message', (m) => {
  if (!m || m.type !== 'ready') return;
  if (!isTermux && !noOpen && !process.env.CI) {
    const url = `http://127.0.0.1:${m.port}`;
    try {
      if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }).unref();
      else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
    } catch (_) {}
  }
});

server.on('error', err => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});

server.on('close', code => { process.exit(code ?? 0); });

process.on('SIGINT',  () => { server.kill('SIGINT');  });
process.on('SIGTERM', () => { server.kill('SIGTERM'); });
