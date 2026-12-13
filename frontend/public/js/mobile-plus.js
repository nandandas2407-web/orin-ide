'use strict';
/* ================================================================
   MOBILE PLUS
   - Touch editor: a native <textarea> editor (syntax-highlighted) bound to
     the Monaco model. Monaco's hidden-textarea input is unreliable with
     Android/iOS soft keyboards (lost taps, duplicated letters, no keyboard).
     Tabs, saving, AI edits, search etc. keep working — same model underneath.
   - Extra-keys bar: { } ( ) [ ] ; : " ' < > = / \ | … Tab, undo/redo, save.
   - Keyboard-aware layout via visualViewport (the editor is never hidden
     behind the keyboard).
   ================================================================ */
(function () {
  const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, innerWidth) <= 900;
  const KEYS = ['Tab', '{', '}', '(', ')', '[', ']', ';', ':', '"', "'", '`', '<', '>', '=', '/', '\\', '|', '!', '&', '_', '#', '$', '+', '-', '*', '%', '?'];

  /* ── visual viewport → CSS vars ── */
  function vv() {
    const v = window.visualViewport; if (!v) return;
    const set = () => {
      const h = Math.round(v.height);
      document.documentElement.style.setProperty('--vvh', h + 'px');
      const kb = Math.max(0, window.innerHeight - v.height - v.offsetTop) > 120;
      document.body.classList.toggle('kb-open', kb);
      try { EditorMgr.instance && EditorMgr.instance.layout(); } catch {}
    };
    v.addEventListener('resize', set); v.addEventListener('scroll', set); set();
  }

  /* ── tiny highlighter ── */
  const KW = /\b(function|return|const|let|var|if|else|for|while|do|switch|case|break|continue|class|extends|new|import|export|from|default|async|await|try|catch|finally|throw|typeof|instanceof|in|of|this|super|static|def|elif|lambda|None|True|False|self|pass|with|as|yield|fn|pub|use|mod|impl|struct|enum|match|func|package|interface|public|private|protected|void|int|string|bool|null|undefined|true|false)\b/g;
  function hl(src) {
    const e = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const re = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\b\d[\d_.]*\b)/g;
    let out = '', last = 0, m;
    const kw = t => e(t).replace(KW, '<i class="k">$&</i>');
    while ((m = re.exec(src))) {
      out += kw(src.slice(last, m.index));
      const cls = m[1] ? 'c' : m[2] ? 's' : 'n';
      out += `<i class="${cls}">${e(m[0])}</i>`;
      last = re.lastIndex;
    }
    return out + kw(src.slice(last)) + '\n';
  }

  const T = {
    on: false, ta: null, pre: null, wrap: null, gutter: null, bar: null, timer: 0, applying: false,

    build() {
      const host = document.getElementById('monaco-host'); if (!host || this.wrap) return;
      const w = document.createElement('div'); w.id = 'touch-editor'; w.className = 'te hidden';
      w.innerHTML = `<div class="te-gutter" aria-hidden="true"></div><div class="te-scroll"><pre class="te-pre" aria-hidden="true"></pre><textarea class="te-ta" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" inputmode="text" aria-label="Code editor"></textarea></div>`;
      host.appendChild(w);
      this.wrap = w; this.ta = w.querySelector('.te-ta'); this.pre = w.querySelector('.te-pre'); this.gutter = w.querySelector('.te-gutter');
      const sc = w.querySelector('.te-scroll');
      this.sc = sc;

      this.ta.addEventListener('input', () => { this.paint(); this.push(); });
      this.ta.addEventListener('scroll', () => { this.pre.style.transform = `translate(${-this.ta.scrollLeft}px,${-this.ta.scrollTop}px)`; this.gutter.style.transform = `translateY(${-this.ta.scrollTop}px)`; }, { passive: true });
      this.ta.addEventListener('keydown', e => {
        if (e.key === 'Tab') { e.preventDefault(); this.insert('  '); }
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); this.flush(); EditorMgr.save(); }
        else if (e.key === 'Enter') { // keep indentation
          const v = this.ta.value, s = this.ta.selectionStart, ls = v.lastIndexOf('\n', s - 1) + 1;
          const ind = (v.slice(ls, s).match(/^[ \t]*/) || [''])[0];
          const extra = /[{(\[]\s*$/.test(v.slice(ls, s)) ? '  ' : '';
          e.preventDefault(); this.insert('\n' + ind + extra);
        }
      });
      this.bar = document.createElement('div'); this.bar.className = 'xkeys hidden';
      this.bar.innerHTML = `<button data-k="__undo" class="xk fn" aria-label="Undo">${Ico('undo')}</button><button data-k="__redo" class="xk fn" aria-label="Redo">${Ico('redo')}</button>` + KEYS.map(k => `<button class="xk" data-k="${k.replace(/"/g, '&quot;')}">${k === 'Tab' ? Ico('tab') : k.replace(/</g, '&lt;')}</button>`).join('') +
        `<button data-k="__save" class="xk fn" aria-label="Save">${Ico('save')}</button><button data-k="__mode" class="xk fn" title="Switch Monaco / Touch editor" aria-label="Switch editor">${Ico('swap')}</button>`;
      document.body.appendChild(this.bar);
      // pointerdown + preventDefault keeps the keyboard open
      this.bar.addEventListener('pointerdown', e => {
        const b = e.target.closest('[data-k]'); if (!b) return; e.preventDefault();
        const k = b.dataset.k;
        if (k === '__save') { this.flush(); EditorMgr.save(); }
        else if (k === '__mode') this.toggle();
        else if (k === '__undo') this.on ? document.execCommand('undo') : EditorMgr.instance?.trigger('x', 'undo');
        else if (k === '__redo') this.on ? document.execCommand('redo') : EditorMgr.instance?.trigger('x', 'redo');
        else this.type(k === 'Tab' ? '  ' : k);
      });
    },

    type(s) {
      if (this.on) this.insert(s);
      else EditorMgr.instance?.trigger('keyboard', 'type', { text: s });
    },
    insert(s) {
      const ta = this.ta; ta.focus();
      if (!document.execCommand('insertText', false, s)) { const a = ta.selectionStart, b = ta.selectionEnd; ta.setRangeText(s, a, b, 'end'); ta.dispatchEvent(new Event('input')); }
    },

    paint() {
      const v = this.ta.value;
      this.pre.innerHTML = v.length > 150000 ? v.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '\n' : hl(v);
      const n = v.split('\n').length;
      if (this._n !== n) { this._n = n; let g = ''; for (let i = 1; i <= n; i++) g += i + '\n'; this.gutter.textContent = g; }
    },
    push() {   // textarea → Monaco model (debounced)
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.flush(), 120);
    },
    flush() {
      clearTimeout(this.timer);
      const m = EditorMgr.instance?.getModel(); if (!m || !this.on) return;
      const v = this.ta.value; if (m.getValue() === v) return;
      this.applying = true; m.setValue(v); this.applying = false;
    },
    pull() {   // Monaco model → textarea
      const m = EditorMgr.instance?.getModel(); if (!m) { this.ta.value = ''; this.paint(); this.wrap.classList.add('empty'); return; }
      if (this.ta.value !== m.getValue()) { const p = this.ta.selectionStart; this.ta.value = m.getValue(); try { this.ta.setSelectionRange(p, p); } catch {} }
      this._n = -1; this.paint();
      this.wrap.classList.toggle('empty', !EditorMgr.active);
    },

    enable(v) {
      this.build(); if (!this.wrap) return;
      this.on = v; Cfg.set('touch-editor', v);
      this.wrap.classList.toggle('hidden', !v);
      this.bar.classList.add('hidden');
      document.getElementById('monaco-host').classList.toggle('te-hide', v);
      document.body.classList.toggle('te-on', v);
      if (v) this.pull(); else { this.flush(); try { EditorMgr.instance.layout(); } catch {} }
    },
    toggle() { this.enable(!this.on); toast(this.on ? 'Touch editor' : 'Monaco editor', 'inf', 900); },

    init() {
      vv();
      const start = () => {
        if (!EditorMgr.instance) return setTimeout(start, 300);
        this.build();
        const model = () => { if (this.on && !this.applying) this.pull(); };
        EditorMgr.instance.onDidChangeModel(model);
        EditorMgr.instance.onDidChangeModelContent(() => { if (this.on && !this.applying && this.ta.value !== EditorMgr.instance.getValue()) this.pull(); });
        const pref = Cfg.get('touch-editor', null);
        this.enable(pref === null ? isPhone() : !!pref && isPhone() || pref === true);
                // hide the bar when nothing is being edited
        document.addEventListener('focusin', e => { if (isPhone()) this.bar.classList.toggle('hidden', !(e.target === this.ta || e.target.closest?.('#monaco-host'))); });
        document.addEventListener('focusout', () => { setTimeout(() => { const a = document.activeElement; if (a !== this.ta && !a?.closest?.('#monaco-host')) this.bar.classList.add('hidden'); }, 150); });
      };
      start();
    },
  };
  window.TouchEditor = T;

  /* ── ZIP import/export fixes ── */
  function zipFixes() {
    const inp = document.getElementById('global-zip-input');
    // Android pickers often grey out .zip when MIME is application/x-zip-compressed or octet-stream
    if (inp) inp.setAttribute('accept', '.zip,application/zip,application/x-zip-compressed,application/octet-stream,*/*');
  }

  window.addEventListener('load', () => { zipFixes(); T.init(); });
  /* ── Smooth mobile panel switching (View Transitions API, graceful fallback) ── */
  window.addEventListener('load', () => {
    const M = __g('MobNav'); if (!M || !M.show || M._vt) return; M._vt = true;
    const orig = M.show.bind(M);
    M.show = function (...a) {
      if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return orig(...a);
      try { const t = document.startViewTransition(() => orig(...a)); t.ready.catch(() => {}); t.finished.catch(() => {}); t.updateCallbackDone.catch(() => {}); } catch { orig(...a); }
    };
    // tiny haptic tick on the symbol bar
    document.addEventListener('pointerdown', e => { if (e.target.closest?.('.xk') && navigator.vibrate) navigator.vibrate(6); }, { passive: true });
  });
})();
