#!/usr/bin/env node
// Syntax-checks every source file (CommonJS and ES modules) and scans for leftover emoji. Used by CI.
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process'), os = require('os');
const root = path.join(__dirname, '..'); let bad = 0;
const walk = (d, out = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (['node_modules', '.git', 'vendor'].includes(e.name)) continue; const p = path.join(d, e.name); e.isDirectory() ? walk(p, out) : out.push(p); } return out; };
const files = walk(root).filter(f => /\.(js|mjs)$/.test(f));
for (const f of files) {
  const isModule = /[\\/]beast[\\/]/.test(f) || f.endsWith('.mjs');
  let target = f;
  if (isModule && f.endsWith('.js')) { target = path.join(os.tmpdir(), 'chk-' + path.basename(f) + '.mjs'); fs.copyFileSync(f, target); }
  const r = spawnSync(process.execPath, ['--check', target], { encoding: 'utf8' });
  if (r.status !== 0) { bad++; console.error('SYNTAX ERROR in', path.relative(root, f), '\n', r.stderr.split('\n').slice(0, 4).join('\n')); }
}
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
for (const f of walk(path.join(root, 'frontend/public')).filter(f => /\.(js|css|html)$/.test(f) && !/icons\.js$/.test(f))) {
  fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (EMOJI.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l)) { console.warn('emoji in', path.relative(root, f) + ':' + (i + 1), l.trim().slice(0, 70)); } });
}
console.log(`${files.length} files checked, ${bad} problem(s)`); process.exit(bad ? 1 : 0);
