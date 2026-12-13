import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Boots the real server on a random port with a throw-away HOME and exercises the API.
const home = mkdtempSync(path.join(tmpdir(), 'orin-test-'));
const port = 3900 + Math.floor(Math.random() * 90);
const srv = spawn(process.execPath, ['backend/server.js'], { env: { ...process.env, HOME: home, PORT: String(port), ORIN_STRICT_PORT: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
const base = `http://127.0.0.1:${port}`;
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start')), 8000); srv.stdout.on('data', d => { if (String(d).includes('ready')) { clearTimeout(t); res(); } }); srv.on('exit', c => rej(new Error('server exited ' + c))); });
test.after(() => { srv.kill(); rmSync(home, { recursive: true, force: true }); });

test('health endpoint', async () => { const j = await (await fetch(base + '/api/health')).json(); assert.equal(j.ok, true); });

test('cross-site requests to the API are blocked', async () => {
  const r = await fetch(base + '/api/files/projects', { headers: { Origin: 'http://evil.example' } }); assert.equal(r.status, 403);
});

test('zip import → export round trip', async () => {
  // no extra deps: build a tiny stored-ZIP by hand
  const crc = (buf) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xFFFFFFFF; for (const b of buf) x = t[(x ^ b) & 255] ^ (x >>> 8); return (x ^ 0xFFFFFFFF) >>> 0; };
  const name = Buffer.from('demo/hello.txt'), data = Buffer.from('hi'), c = crc(data);
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt32LE(c, 14); lh.writeUInt32LE(2, 18); lh.writeUInt32LE(2, 22); lh.writeUInt16LE(name.length, 26);
  const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt32LE(c, 16); cd.writeUInt32LE(2, 20); cd.writeUInt32LE(2, 24); cd.writeUInt16LE(name.length, 28); cd.writeUInt32LE(0, 42);
  const local = Buffer.concat([lh, name, data]); const central = Buffer.concat([cd, name]);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(central.length, 12); end.writeUInt32LE(local.length, 16);
  const zip = Buffer.concat([local, central, end]);
  const imp = await (await fetch(base + '/api/import-zip-raw?fileName=demo.zip', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: zip })).json();
  assert.equal(imp.success, true); assert.equal(imp.filesExtracted, 1);
  const file = await (await fetch(`${base}/api/files/${imp.projectName}/file?path=hello.txt`)).json(); assert.equal(file.content, 'hi');
  const out = await fetch(`${base}/api/export-zip/${imp.projectName}`); assert.equal(out.status, 200); assert.equal(out.headers.get('content-type'), 'application/zip');
});

test('checkpoints: snapshot, change, restore', async () => {
  await fetch(`${base}/api/files/cp/file`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: 'a.txt', content: 'one' }) });
  const cp = await (await fetch(`${base}/api/agent/cp/checkpoints`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label: 't' }) })).json();
  await fetch(`${base}/api/files/cp/file`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: 'a.txt', content: 'two' }) });
  await fetch(`${base}/api/agent/cp/checkpoints/${cp.checkpoint.id}/restore`, { method: 'POST' });
  const f = await (await fetch(`${base}/api/files/cp/file?path=a.txt`)).json(); assert.equal(f.content, 'one');
});

test('three.js vendor route refuses path traversal and unknown files', async () => {
  for (const p of ['/vendor/three/../../server.js', '/vendor/three/addons/../../../x.js', '/vendor/three/evil.txt']) { const r = await fetch(base + p); assert.ok([400, 404].includes(r.status), p + ' -> ' + r.status); }
});

test('asset-pack import rejects bad folders', async () => {
  const r = await fetch(`${base}/api/import-assets-zip?project=cp&dir=../../etc`, { method: 'POST', body: Buffer.from('x') }); assert.equal(r.status, 400);
});
