'use strict';
/* ================================================================
   ICONS — one inline-SVG icon set for the whole IDE (no emoji).
   Ico('bolt')            -> '<svg class="ico">…</svg>' string
   EmojiSVG               -> replaces any emoji that older modules still
                             print with the matching SVG, at runtime.
   ================================================================ */
(function () {
  const P = {
    bolt: 'M13 2L3 14h8l-1 8 10-12h-8l1-8z',
    users: 'M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM21 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    undo: 'M3 7v6h6M21 17a9 9 0 0 0-15-6.7L3 13',
    redo: 'M21 7v6h-6M3 17a9 9 0 0 1 15-6.7L21 13',
    layers: 'M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
    clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
    eraser: 'M20 20H8l-4-4a2 2 0 0 1 0-3l9-9a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-8 8M8.5 8.5l7 7',
    folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z',
    file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zM14 2v6h6',
    book: 'M2 4h7a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H2V4zM22 4h-7a3 3 0 0 0-3 3v14a2 2 0 0 1 2-2h8V4z',
    search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
    pencil: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z',
    edit: 'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z',
    trash: 'M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
    play: 'M6 4l14 8-14 8V4z',
    ban: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM4.9 4.9l14.2 14.2',
    hourglass: 'M6 2h12M6 22h12M6 2v4a6 6 0 0 0 3 5l1 1-1 1a6 6 0 0 0-3 5v4M18 2v4a6 6 0 0 1-3 5l-1 1 1 1a6 6 0 0 1 3 5v4',
    alert: 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
    xcircle: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM15 9l-6 6M9 9l6 6',
    x: 'M18 6L6 18M6 6l12 12',
    ok: 'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4L12 14l-3-3',
    check: 'M20 6L9 17l-5-5',
    stop: 'M6 6h12v12H6z',
    refresh: 'M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M3 21v-5h5',
    save: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8',
    swap: 'M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3',
    tab: 'M3 12h14M13 6l6 6-6 6M21 4v16',
    list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    flask: 'M9 3h6M10 3v6L4 19a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-10V3',
    eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    flag: 'M4 22V4M4 4h13l-2 4 2 4H4',
    help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
    wrench: 'M14.7 6.3a4 4 0 0 0-5 5L3 18l3 3 6.7-6.7a4 4 0 0 0 5-5l-2.4 2.4-2.6-.6-.6-2.6 2.6-2.5z',
    reply: 'M15 14l5-5-5-5M4 20v-7a4 4 0 0 1 4-4h12',
    image: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
    video: 'M23 7l-7 5 7 5V7zM3 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
    terminal: 'M4 17l6-6-6-6M12 19h8',
    bot: 'M12 8V4M8 4h8M5 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM9 14h.01M15 14h.01',
    globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z',
    spark: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z',
    bug: 'M8 2l1.9 1.9M16 2l-1.9 1.9M9 7.1V6a3 3 0 0 1 6 0v1.1M12 20a6 6 0 0 1-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3a6 6 0 0 1-6 6zM12 20v-9M6 13H2M22 13h-4M3 21c0-2 1.5-3.5 3.5-4M21 21c0-2-1.5-3.5-3.5-4',
    branch: 'M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9',
    up: 'M12 19V5M5 12l7-7 7 7',
    down: 'M12 5v14M19 12l-7 7-7-7',
    right: 'M5 12h14M12 5l7 7-7 7',
    palette: 'M12 22a10 10 0 1 1 10-10c0 3-2 4-4 4h-2a2 2 0 0 0-1 3.7c.6.5.5 2.3-3 2.3zM7.5 11h.01M10.5 7h.01M15.5 8h.01',
    cpu: 'M9 9h6v6H9zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3M5 5h14v14H5z',
    lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
    send: 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z',
    copy: 'M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
    dot: 'M12 12h.01',
  };
  window.ICON_PATHS = P;
  window.Ico = function (name, size) {
    const d = P[name] || P.dot;
    const s = size ? ` width="${size}" height="${size}"` : '';
    return `<svg class="ico ico-${name}"${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  };

  /* emoji -> icon name (anything not listed is simply removed) */
  const MAP = {
    '⚠': 'alert', '✔': 'check', '✓': 'check', '✅': 'ok', '✘': 'x', '✖': 'x', '❌': 'xcircle', '✕': 'x',
    '↑': 'up', '↓': 'down', '→': 'right', '🔧': 'wrench', '🛠': 'wrench', '📄': 'file', '🎬': 'video', '🎥': 'video',
    '🤖': 'bot', '🕸': 'globe', '🧠': 'layers', '🐞': 'bug', '🐛': 'bug', '✨': 'spark', '📁': 'folder', '📂': 'folder',
    '💻': 'terminal', '🌿': 'branch', '🎨': 'palette', '⚡': 'bolt', '👥': 'users', '📋': 'list', '📜': 'clock',
    '🔎': 'search', '🔍': 'search', '📝': 'pencil', '✏': 'edit', '🗑': 'trash', '▶': 'play', '⛔': 'ban', '⏳': 'hourglass',
    '❓': 'help', '🎉': 'flag', '💾': 'save', '🕰': 'clock', '🩹': 'wrench', '🧪': 'flask', '🧐': 'eye', '🧹': 'eraser',
    '📖': 'book', '🖼': 'image', '📷': 'image', '⚙': 'cpu', '🔒': 'lock', '🚀': 'bolt', '📦': 'layers', '⏱': 'clock',
  };
  const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B06}\u{2B07}\u{23E9}-\u{23FF}\u{2705}\u{274C}\u{2728}\u{26A0}\u{2713}\u{2714}\u{2715}\u{2716}\u{25B6}]\uFE0F?/gu;
  window.EmojiSVG = { MAP, EMO };

  function convert(node) {
    const t = node.nodeValue;
    if (!t || !EMO.test(t)) { EMO.lastIndex = 0; return; }
    EMO.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let last = 0, m;
    while ((m = EMO.exec(t))) {
      if (m.index > last) frag.appendChild(document.createTextNode(t.slice(last, m.index)));
      const key = m[0].replace(/\uFE0F/g, '');
      const name = MAP[key];
      if (name) { const s = document.createElement('span'); s.className = 'ico-w'; s.innerHTML = Ico(name); frag.appendChild(s); }
      last = EMO.lastIndex;
    }
    if (last < t.length) frag.appendChild(document.createTextNode(t.slice(last)));
    node.parentNode.replaceChild(frag, node);
  }
  const SKIP = /^(SCRIPT|STYLE|TEXTAREA|INPUT|CODE|PRE|OPTION|SELECT)$/;
  function walk(root) {
    if (root.nodeType === 3) { if (!SKIP.test(root.parentNode?.nodeName || '') && !root.parentNode.closest?.('.monaco-editor,.xterm,.te,.cm,.chat-code,.hx-step-b,.os-ta')) convert(root); return; }
    if (root.nodeType !== 1 || SKIP.test(root.nodeName) || root.closest?.('.monaco-editor,.xterm,.te,.os-ta')) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    const nodes = []; let n; while ((n = w.nextNode())) nodes.push(n);
    for (const x of nodes) if (!SKIP.test(x.parentNode.nodeName) && !x.parentNode.closest('.monaco-editor,.xterm,.te,.os-ta,pre,code')) convert(x);
    // attributes can't hold SVG — strip emoji from them
    if (root.querySelectorAll) for (const el of root.querySelectorAll('[title],[placeholder],[aria-label]')) for (const a of ['title', 'placeholder', 'aria-label']) { const v = el.getAttribute(a); if (v && EMO.test(v)) { EMO.lastIndex = 0; el.setAttribute(a, v.replace(EMO, '').trim()); } EMO.lastIndex = 0; }
  }
  window.EmojiSVG.run = walk;

  let queued = new Set(), raf = 0;
  const flush = () => { raf = 0; const q = queued; queued = new Set(); q.forEach(n => { if (n.isConnected) walk(n); }); };
  function start() {
    walk(document.body);
    new MutationObserver(muts => {
      for (const m of muts) for (const n of m.addedNodes) queued.add(n);
      for (const m of muts) if (m.type === 'characterData') queued.add(m.target);
      if (!raf) raf = requestAnimationFrame(flush);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
