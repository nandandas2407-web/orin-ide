'use strict';
/* Beast Mode launcher: adds the entry points and lazy-loads the editor (and three.js) on first use. */
(function () {
  let busy = false;
  async function open() {
    if (busy || document.getElementById('beast-root')) return; busy = true;
    try {
      let proj = (typeof FileTree !== 'undefined') && FileTree.project;
      if (!proj) {
        proj = 'beast-game-' + Math.random().toString(36).slice(2, 6);
        const r = await API.createProject(proj); if (r && r.error) throw new Error(r.error);
        await FileTree.openProject(proj);
      }
      const m = await import('/js/beast/editor.js');
      await m.Beast.open(proj);
    } catch (e) { console.error(e); try { toast('Beast Mode: ' + e.message, 'err', 5000); } catch (_) { alert(e.message); } }
    finally { busy = false; }
  }
  window.BeastMode = { open, close: async () => { if (!document.getElementById('beast-root')) return; const m = await import('/js/beast/editor.js'); m.Beast.close(); } };

  function mount() {
    if (!document.getElementById('beast-css')) { const l = document.createElement('link'); l.id = 'beast-css'; l.rel = 'stylesheet'; l.href = '/css/beast.css'; document.head.appendChild(l); }
    // desktop activity bar
    const bar = document.querySelector('#activity-bar .ab-top') || document.querySelector('#activity-bar');
    if (bar && !document.getElementById('ab-beast')) {
      const b = document.createElement('button'); b.id = 'ab-beast'; b.className = 'ab-btn'; b.title = 'Beast Mode — 3D game maker'; b.setAttribute('aria-label', 'Beast Mode');
      b.innerHTML = Ico('bolt', 20); b.addEventListener('click', open); bar.appendChild(b);
    }
    // mobile top bar
    const top = document.getElementById('mob-topbar') || document.querySelector('.mob-topbar');
    if (top && !document.getElementById('mob-beast')) {
      const b = document.createElement('button'); b.id = 'mob-beast'; b.className = 'beast-pill'; b.setAttribute('aria-label', 'Beast Mode');
      b.innerHTML = Ico('bolt', 16) + '<span>BEAST</span>'; b.addEventListener('click', open); top.appendChild(b);
    }
    // floating launcher as a fallback that always works
    // floating launcher only as a fallback, so it never covers the send button / symbol bar
    if (!document.getElementById('ab-beast') && !document.getElementById('mob-beast') && !document.getElementById('beast-fab')) {
      const f = document.createElement('button'); f.id = 'beast-fab'; f.className = 'beast-fab'; f.setAttribute('aria-label', 'Open Beast Mode game maker');
      f.innerHTML = Ico('bolt', 18) + '<span>Beast Mode</span>'; f.addEventListener('click', open); document.body.appendChild(f);
    }
  }
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'b') { e.preventDefault(); open(); } });
  if (document.readyState === 'complete') setTimeout(mount, 100); else window.addEventListener('load', () => setTimeout(mount, 100));
})();
