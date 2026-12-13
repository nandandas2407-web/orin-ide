'use strict';
/* ================================================================
   PERF PLUS — terminal, panels, images, API
   Terminal : output is batched per animation frame, lines are never split
              across network chunks, ANSI colours render, the DOM and the
              saved session are bounded (the old code grew forever and wrote
              the whole session to localStorage on every output chunk).
   Panels   : drag handles are rAF-throttled; editor re-layout is coalesced.
   Images   : decoded off-thread + lazy; big photos are downscaled in the
              browser before upload (faster on phones, smaller projects).
   API      : identical in-flight GETs are shared; reads reuse a 1.5 s cache
              that every write invalidates.
   ================================================================ */
(function () {
  const raf = (f) => requestAnimationFrame(f);

  /* ───────────── API: de-dupe + micro-cache ───────────── */
  (function apiLayer() {
    const nativeFetch = window.fetch.bind(window);
    const inflight = new Map();
    const cache = new Map();
    const TTL = 400;
    window.fetch = function (input, init) {
      try {
        const url = typeof input === 'string' ? input : input.url;
        const method = ((init && init.method) || (typeof input !== 'string' && input.method) || 'GET').toUpperCase();
        if (!url || !url.startsWith('/api/files/') && !url.startsWith('/api/terminal/')) return nativeFetch(input, init);
        if (method !== 'GET') {
          cache.clear();
          return nativeFetch(input, init);
        }
        if (url.startsWith('/api/terminal/') || (init && init.signal)) return nativeFetch(input, init);
        const hit = cache.get(url);
        if (hit && Date.now() - hit.t < TTL) return Promise.resolve(hit.res.clone());
        let p = inflight.get(url);
        if (!p) {
          p = nativeFetch(input, init).then(res => { if (res.ok) cache.set(url, { t: Date.now(), res: res.clone() }); return res; })
            .finally(() => inflight.delete(url));
          inflight.set(url, p);
          if (cache.size > 80) cache.delete(cache.keys().next().value);
        }
        return p.then(r => r.clone());
      } catch (e) { return nativeFetch(input, init); }
    };
  })();

  /* ───────────── Terminal ───────────── */
  const ANSI16 = ['#3b3b4f', '#f87171', '#4ade80', '#fbbf24', '#7C9CFF', '#C084FC', '#67E8F9', '#d8d4e6',
                  '#6b6788', '#fca5a5', '#86efac', '#fde68a', '#a5b4fc', '#e9d5ff', '#a5f3fc', '#ffffff'];
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const stripAnsi = (s) => s.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, '').replace(/\x1b\[[0-9;?]*[ -\/]*[@-~]/g, '');

  function color256(n) {
    if (n < 16) return ANSI16[n];
    if (n >= 232) { const v = 8 + (n - 232) * 10; return `rgb(${v},${v},${v})`; }
    n -= 16; const r = Math.floor(n / 36), g = Math.floor(n / 6) % 6, b = n % 6, f = x => x ? 55 + x * 40 : 0;
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  }
  function ansiHtml(text, st) {
    text = text.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, '').replace(/\x1b\[[0-9;?]*[ -\/]*[@-ln-~]/g, '');
    let out = '', last = 0, m; const re = /\x1b\[([0-9;]*)m/g;
    const open = () => { let css = ''; if (st.fg) css += 'color:' + st.fg + ';'; if (st.bold) css += 'font-weight:700;'; if (st.dim) css += 'opacity:.6;'; return css ? `<span style="${css}">` : ''; };
    let cur = open();
    const emit = (t) => { if (!t) return; out += cur ? cur + esc(t) + '</span>' : esc(t); };
    while ((m = re.exec(text))) {
      emit(text.slice(last, m.index)); last = re.lastIndex;
      const c = (m[1] || '0').split(';').map(Number);
      for (let i = 0; i < c.length; i++) {
        const v = c[i];
        if (v === 0) { st.fg = ''; st.bold = st.dim = false; }
        else if (v === 1) st.bold = true; else if (v === 2) st.dim = true; else if (v === 22) st.bold = st.dim = false;
        else if (v >= 30 && v <= 37) st.fg = ANSI16[v - 30]; else if (v >= 90 && v <= 97) st.fg = ANSI16[v - 82];
        else if (v === 39) st.fg = '';
        else if (v === 38 && c[i + 1] === 5) { st.fg = color256(c[i + 2]); i += 2; }
        else if (v === 38 && c[i + 1] === 2) { st.fg = `rgb(${c[i + 2]},${c[i + 3]},${c[i + 4]})`; i += 4; }
      }
      cur = open();
    }
    emit(text.slice(last));
    return out;
  }

  const MAX_DOM = 1800, MAX_SAVED = 600;

  function patchTerminal() {
    const T = window.TermMgr; if (!T || T._perf) return; T._perf = true;
    const q = []; let partial = '', liveEl = null, flushing = false, ansiState = { fg: '', bold: false, dim: false };
    const box = () => document.getElementById('term-lines');
    const atBottom = (c) => c.scrollHeight - c.scrollTop - c.clientHeight < 70;

    function flush() {
      flushing = false;
      const c = box(); if (!c) { q.length = 0; return; }
      const stick = atBottom(c);
      const frag = document.createDocumentFragment();
      let budget = 400;                                  // lines per frame — keeps the UI responsive on floods
      while (q.length && budget--) {
        const it = q.shift();
        const d = document.createElement('div'); d.className = 'tl ' + it.type;
        if (it.html) d.innerHTML = it.html; else d.textContent = it.text;
        frag.appendChild(d);
      }
      if (liveEl) { liveEl.remove(); liveEl = null; }
      c.appendChild(frag);
      if (partial) { liveEl = document.createElement('div'); liveEl.className = 'tl out live'; liveEl.innerHTML = ansiHtml(partial.slice(partial.lastIndexOf('\r') + 1), { ...ansiState }); c.appendChild(liveEl); }
      const extra = c.childElementCount - MAX_DOM;
      if (extra > 0) for (let i = 0; i < extra + 200 && c.firstElementChild; i++) c.firstElementChild.remove();
      if (stick) c.scrollTop = c.scrollHeight;
      if (q.length) { flushing = true; raf(flush); }
    }
    const schedule = () => { if (!flushing) { flushing = true; raf(flush); } };

    // ── persistence: bounded + debounced ──
    let saveT = 0;
    const origSave = T._saveSessions.bind(T);
    T._saveSessions = function () {
      clearTimeout(saveT);
      saveT = setTimeout(() => {
        for (const s of Object.values(this._sessions)) if (s.lines.length > MAX_SAVED) s.lines = s.lines.slice(-MAX_SAVED);
        origSave();
      }, 700);
    };
    window.addEventListener('pagehide', () => { clearTimeout(saveT); for (const s of Object.values(T._sessions)) if (s.lines.length > MAX_SAVED) s.lines = s.lines.slice(-MAX_SAVED); origSave(); });

    // ── output entry point ──
    T._out = function (data) {
      if (!data) return;
      const sess = this._getActive();
      partial += data;
      let idx;
      while ((idx = partial.indexOf('\n')) >= 0) {
        let line = partial.slice(0, idx).replace(/\r$/, ''); partial = partial.slice(idx + 1);
        line = line.slice(line.lastIndexOf('\r') + 1);
        const plain = stripAnsi(line);
        if (plain === '' && !line) continue;
        q.push({ type: 'out', html: ansiHtml(line, ansiState) });
        if (sess) sess.lines.push({ type: 'out', text: plain.slice(0, 400) });
      }
      if (partial.length > 8000) { q.push({ type: 'out', html: ansiHtml(partial, ansiState) }); partial = ''; }
      this._outputBuf = ((this._outputBuf || '') + stripAnsi(data)).slice(-20000);
      this._saveSessions();
      schedule();
    };

    T._printFallback = function (type, text) {
      const c = box(); if (!c) return;
      q.push({ type, text: String(text) });
      schedule();
    };

    T._replaySession = function () {
      const s = this._getActive(); if (!s) return;
      const c = box(); if (c) c.innerHTML = '';
      q.length = 0; partial = ''; liveEl = null;
      const frag = document.createDocumentFragment();
      for (const l of s.lines.slice(-MAX_DOM)) { const d = document.createElement('div'); d.className = 'tl ' + l.type; d.textContent = l.text; frag.appendChild(d); }
      if (c) { c.appendChild(frag); c.scrollTop = c.scrollHeight; }
      this.history = [...(s.history || [])]; this.histIdx = -1;
    };

    const origClear = T.clear.bind(T);
    T.clear = function () { q.length = 0; partial = ''; liveEl = null; origClear(); };

    // ── connection: backoff, heartbeat, queued sends ──
    let tries = 0, hb = 0;
    T._connectWS = function () {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      let ws;
      try { ws = new WebSocket(`${proto}//${location.host}/ws`); } catch { return setTimeout(() => this._connectWS(), 3000); }
      this.ws = ws;
      ws.onopen = () => {
        tries = 0;
        if (!this.fallback) { this.fallback = true; this._showFallback(); }
        this._printFallback('inf', 'Connected to backend.');
        const cwd = (typeof FileTree !== 'undefined' && FileTree.project) ? `${this.BASE}/${FileTree.project}` : this.BASE;
        ws.send(JSON.stringify({ type: 'terminal:create', cwd }));
        clearInterval(hb); hb = setInterval(() => { if (ws.readyState === 1) ws.send('{"type":"ping"}'); }, 25000);
        if (typeof FileTree !== 'undefined' && FileTree.project) this.startWatcher();
      };
      ws.onmessage = (e) => {
        let msg; try { msg = JSON.parse(e.data); } catch { return; }
        switch (msg.type) {
          case 'terminal:output': case 'terminal:ready': this._out(msg.data || ''); break;
          case 'terminal:done':
            if (msg.exitCode !== 0) { this._printFallback('err', `[Exit code: ${msg.exitCode}]`); this._healFromError(this._outputBuf || ''); }
            this._outputBuf = ''; this._running = false; break;
          case 'terminal:exit': this._printFallback('inf', '[Process exited]'); break;
          case 'watch:change': if (typeof PreviewMgr !== 'undefined') PreviewMgr.onFileChange(msg.path); break;
        }
      };
      ws.onclose = () => {
        clearInterval(hb);
        const wait = Math.min(15000, 800 * Math.pow(1.6, tries++));
        if (tries < 3) this._printFallback('inf', '[Disconnected — reconnecting…]');
        setTimeout(() => this._connectWS(), wait);
      };
      ws.onerror = () => {};
    };
    if (T.ws) { try { T.ws.onclose = null; T.ws.close(); } catch {} T._connectWS(); }
  }

  /* ───────────── Panels ───────────── */
  function patchResizer() {
    const R = window.Resizer; if (!R || R._perf) return; R._perf = true;
    const orig = R._drag.bind(R);
    let layoutT = 0;
    const relayout = () => { clearTimeout(layoutT); layoutT = setTimeout(() => { try { EditorMgr.layout(); } catch {} try { TermMgr.fitAddon && TermMgr.fitAddon.fit(); } catch {} }, 80); };
    R._drag = function (handle, onMove, onEnd) {
      let pending = null, scheduled = false;
      const throttled = (e) => { pending = e; if (!scheduled) { scheduled = true; raf(() => { scheduled = false; onMove(pending); }); } };
      return orig(handle, (e) => { document.body.classList.add('is-dragging'); throttled(e); }, () => { document.body.classList.remove('is-dragging'); onEnd && onEnd(); relayout(); });
    };
    if (R._inited) { try { R.init(); } catch {} }
  }

  /* ───────────── Images ───────────── */
  function patchImages() {
    const tune = (img) => { if (!img.loading) img.loading = 'lazy'; img.decoding = 'async'; };
    document.querySelectorAll('img').forEach(tune);
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) { if (n.nodeType !== 1) continue; if (n.tagName === 'IMG') tune(n); else n.querySelectorAll && n.querySelectorAll('img').forEach(tune); } })
      .observe(document.body, { childList: true, subtree: true });

    const A = window.API; if (!A || !A.uploadAsset) return;
    const origUp = A.uploadAsset.bind(A);
    A.uploadAsset = async function (proj, file, destPath) {
      try {
        if (/^image\/(jpeg|png|webp)$/.test(file.type) && (file.size > 1.2 * 1024 * 1024) && window.createImageBitmap) {
          const MAX = 2560;
          const bmp = await createImageBitmap(file);
          const scale = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
          if (scale < 1 || file.size > 3 * 1024 * 1024) {
            const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
            const cv = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
            cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
            const blob = cv.convertToBlob ? await cv.convertToBlob({ type: file.type, quality: 0.86 }) : await new Promise(r => cv.toBlob(r, file.type, 0.86));
            bmp.close && bmp.close();
            if (blob && blob.size < file.size * 0.95) file = new File([blob], file.name, { type: file.type });
          } else bmp.close && bmp.close();
        }
      } catch (e) { /* fall back to the original file */ }
      return origUp(proj, file, destPath);
    };
  }

  /* ───────────── Editor feel ───────────── */
  function polishEditor() {
    const E = window.EditorMgr; if (!E || !E.instance) return setTimeout(polishEditor, 400);
    E.instance.updateOptions({ smoothScrolling: true, cursorSmoothCaretAnimation: 'on', cursorBlinking: 'smooth', mouseWheelScrollSensitivity: 1, fastScrollSensitivity: 5, renderLineHighlight: 'all' });
  }

  /* Escape closes the top-most dialog (Feature Hub and several modals could not be dismissed from the keyboard) */
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (window.OSheet && OSheet._el) { OSheet.close(); return; }
    if (document.getElementById('beast-root')) return;                       // Beast Mode handles its own dialogs
    const hub = document.getElementById('feature-hub-bg');
    if (hub && !hub.classList.contains('hidden')) { e.preventDefault(); __g('FeatureHub').toggle(); return; }
    const open = [...document.querySelectorAll('.modal-bg:not(.hidden)')].pop();
    if (open) { e.preventDefault(); open.classList.add('hidden'); }
  });

  function boot() { patchTerminal(); patchResizer(); patchImages(); polishEditor(); }
  if (document.readyState === 'complete') setTimeout(boot, 50); else window.addEventListener('load', () => setTimeout(boot, 50));
})();
