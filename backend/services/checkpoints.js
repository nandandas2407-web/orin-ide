'use strict';
/**
 * Time-travel checkpoints.
 * Snapshots a project folder before an AI agent touches it so any run can be
 * undone with one click. Stored outside the project in ~/.orin-ide-checkpoints.
 */
const fs = require('fs');
const path = require('path');

const HOME = process.env.HOME || '/root';
const PROJECTS = path.join(HOME, 'orin-ide-projects');
const STORE = path.join(HOME, '.orin-ide-checkpoints');
const SKIP = new Set(['node_modules', '.git', '__pycache__', '.venv', 'venv', 'dist', 'build', '.next']);
const MAX_PER_PROJECT = 25;

const okName = (n) => typeof n === 'string' && /^[a-zA-Z0-9_\-. ]{1,128}$/.test(n) && n !== '.' && n !== '..';
const okId = (n) => typeof n === 'string' && /^[0-9]{10,}-[a-z0-9]{3,8}$/.test(n);

function projDir(p) { return path.join(PROJECTS, p); }
function cpDir(p, id) { return path.join(STORE, p, id); }

function filter(src) { return !SKIP.has(path.basename(src)); }

function countFiles(dir) {
  let n = 0;
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (SKIP.has(e.name)) continue;
      if (e.isDirectory()) walk(path.join(d, e.name)); else n++;
    }
  })(dir);
  return n;
}

function create(project, label) {
  if (!okName(project)) throw new Error('Invalid project');
  const src = projDir(project);
  if (!fs.existsSync(src)) throw new Error('Project not found');
  const id = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  const dest = cpDir(project, id);
  fs.mkdirSync(path.join(dest, 'files'), { recursive: true });
  fs.cpSync(src, path.join(dest, 'files'), { recursive: true, filter });
  const meta = { id, project, label: String(label || 'Checkpoint').slice(0, 120), ts: Date.now(), files: countFiles(src) };
  fs.writeFileSync(path.join(dest, 'meta.json'), JSON.stringify(meta));
  prune(project);
  return meta;
}

function list(project) {
  if (!okName(project)) throw new Error('Invalid project');
  const base = path.join(STORE, project);
  if (!fs.existsSync(base)) return [];
  const out = [];
  for (const id of fs.readdirSync(base)) {
    try { out.push(JSON.parse(fs.readFileSync(path.join(base, id, 'meta.json'), 'utf8'))); } catch {}
  }
  return out.sort((a, b) => b.ts - a.ts);
}

function prune(project) {
  const all = list(project);
  for (const m of all.slice(MAX_PER_PROJECT)) fs.rmSync(cpDir(project, m.id), { recursive: true, force: true });
}

function restore(project, id) {
  if (!okName(project) || !okId(id)) throw new Error('Invalid id');
  const snap = path.join(cpDir(project, id), 'files');
  if (!fs.existsSync(snap)) throw new Error('Checkpoint not found');
  // Safety net: snapshot the current state first so a restore is itself undoable.
  const safety = create(project, 'Before restore of ' + id.slice(0, 8));
  const dst = projDir(project);
  for (const e of fs.readdirSync(dst)) {
    if (SKIP.has(e)) continue;
    fs.rmSync(path.join(dst, e), { recursive: true, force: true });
  }
  fs.cpSync(snap, dst, { recursive: true });
  return { restored: id, safety: safety.id };
}

function remove(project, id) {
  if (!okName(project) || !okId(id)) throw new Error('Invalid id');
  fs.rmSync(cpDir(project, id), { recursive: true, force: true });
}

module.exports = { create, list, restore, remove };
