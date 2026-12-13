'use strict';
/* ================================================================
   API PLUS — the new AI client
   Fixes in this rewrite:
   1. SSE parsing buffers partial lines. The old parser split every network
      chunk on "\n" and silently dropped any JSON line that was cut in half —
      on mobile networks that corrupted code mid-file.
   2. Truncated output is continued automatically (finish_reason=length) and
      stitched back together, so a file is never left half-written.
   3. max_tokens comes from the real model limits, and self-adjusts if a
      provider rejects the number.
   4. Works with every provider (OpenAI-compatible + native Anthropic) and
      surfaces the provider's real error instead of masking it.
   5. Retries 429/5xx with back-off; free OpenRouter models can fall back to
      the auto-router.
   ================================================================ */
(function () {
  if (!window.API || !window.Providers) return;
  const P = Providers;

  const MAX_AUTO_CONTINUES = 20;

  function sleep(ms, signal) {
    return new Promise((res, rej) => {
      const t = setTimeout(res, ms);
      signal && signal.addEventListener('abort', () => { clearTimeout(t); rej(new DOMException('Aborted', 'AbortError')); }, { once: true });
    });
  }

  /** Output budget for a model — generous, but never above what it supports. */
  function outputBudget(model, ctx, requested) {
    if (requested) return requested;
    const hard = model?.maxOut || 0;
    let want = Math.min(Math.floor(ctx * 0.5), 32768);
    if (ctx <= 8192) want = 2048;
    else if (ctx <= 16384) want = 4096;
    else if (ctx <= 32768) want = 8192;
    else if (want > 16384) want = 16384;     // sensible default; auto-continue handles the rest
    if (hard) want = Math.min(want, hard);
    return Math.max(1024, want);
  }

  /** Remove text the model repeated at the seam when asked to continue. */
  function stitch(prev, next) {
    if (!next) return '';
    const tail = prev.slice(-600);
    const max = Math.min(tail.length, next.length, 600);
    for (let n = max; n >= 12; n--) {
      if (tail.endsWith(next.slice(0, n))) return next.slice(n);
    }
    // Model restarted the last line? Drop an exact duplicated last line.
    const lastLine = prev.split('\n').pop();
    if (lastLine.length > 12 && next.startsWith(lastLine)) return next.slice(lastLine.length);
    return next;
  }

  /** Is the code/markup still open? (used only when the provider gives no finish reason) */
  function looksOpen(text) {
    if (!text) return false;
    if (__g('ResponseCompleteness') && ResponseCompleteness.isIncomplete) return ResponseCompleteness.isIncomplete(text, null);
    return ((text.match(/^```/gm) || []).length % 2) === 1;
  }

  async function readSSE(res, onEvent, signal) {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      if (signal && signal.aborted) { try { reader.cancel(); } catch {} throw new DOMException('Aborted', 'AbortError'); }
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.search(/\r?\n/)) >= 0) {
        const line = buf.slice(0, idx);
        buf = buf.slice(buf[idx] === '\r' ? idx + 2 : idx + 1);
        if (!line.startsWith('data:')) continue;
        const d = line.slice(5).trim();
        if (!d) continue;
        if (d === '[DONE]') return;
        let parsed; try { parsed = JSON.parse(d); } catch { continue; }
        onEvent(parsed);
      }
    }
    // flush a final line without trailing newline
    const tail = buf.trim();
    if (tail.startsWith('data:')) {
      const d = tail.slice(5).trim();
      if (d && d !== '[DONE]') { try { onEvent(JSON.parse(d)); } catch {} }
    }
  }

  async function errorFrom(res, provider, model) {
    let msg = `API error ${res.status}`;
    let raw = '';
    try {
      raw = await res.text();
      const j = JSON.parse(raw);
      msg = j.error?.message || j.error?.metadata?.raw || (typeof j.error === 'string' ? j.error : '') || j.message || j.detail || msg;
    } catch { if (raw) msg = raw.slice(0, 300); }
    if (res.status === 401 || res.status === 403) msg = `Invalid or unauthorised API key for ${provider.name}. Check Settings → Providers. (${msg})`;
    else if (res.status === 402) msg = `${provider.name}: insufficient credits. (${msg})`;
    else if (res.status === 404) msg = `${provider.name}: model "${model}" not found — tap “Sync latest models”. (${msg})`;
    else if (res.status === 429) msg = `${provider.name}: rate limit reached. (${msg})`;
    const err = new Error(msg); err.status = res.status; err.raw = raw;
    return err;
  }

  /** One streaming request. Returns { text, finish, usage }. */
  async function once({ provider, apiKey, model, messages, maxTokens, temperature, onChunk, signal, base, isCont }) {
    // What the UI should show so far (continuation overlap is trimmed live)
    const view = (t) => (isCont ? base + stitch(base, t) : base + t);
    const baseURL = provider.baseURL.replace(/\/+$/, '');
    const native = provider.isAnthropicNative || /api\.anthropic\.com/.test(baseURL);
    let url, headers, body;

    if (native) {
      url = baseURL + '/messages';
      const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
      const conv = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }));
      headers = { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
      body = { model, messages: conv, stream: true, max_tokens: maxTokens, temperature, ...(system ? { system } : {}) };
    } else {
      url = baseURL + '/chat/completions';
      headers = { 'Content-Type': 'application/json' };
      if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
      if (provider.id === 'openrouter') { headers['HTTP-Referer'] = location.origin; headers['X-Title'] = 'OrinIDE'; }
      for (const h of provider.headers || []) if (h.key) headers[h.key] = h.value;
      body = { model, messages, stream: true, temperature, max_tokens: maxTokens };
      // Ask for usage on the final chunk where supported (harmless elsewhere)
      if (provider.id === 'openrouter' || provider.id === 'openai-direct') body.stream_options = { include_usage: true };
    }

    // Local Ollama is called directly (it lives on the user's machine, and the proxy
    // would add nothing); everything else goes through the proxy so CORS never matters.
    let res;
    const direct = provider.local;
    try {
      res = direct
        ? await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal })
        : await fetch('/api/ai/proxy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, headers, body }), signal });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      // Proxy unreachable (server down) → last resort direct call
      if (!direct) res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal });
      else throw e;
    }
    if (!res.ok) throw await errorFrom(res, provider, model);

    let text = '', finish = null, usage = null;
    await readSSE(res, (p) => {
      if (native) {
        if (p.type === 'content_block_delta' && p.delta?.text) { text += p.delta.text; onChunk && onChunk(p.delta.text, view(text)); }
        else if (p.type === 'message_start' && p.message?.usage) usage = { prompt_tokens: p.message.usage.input_tokens, completion_tokens: 0 };
        else if (p.type === 'message_delta') {
          if (p.usage) usage = { ...(usage || {}), completion_tokens: p.usage.output_tokens };
          if (p.delta?.stop_reason) finish = p.delta.stop_reason;
        } else if (p.type === 'error') throw new Error(p.error?.message || 'Anthropic stream error');
      } else {
        if (p.error) throw new Error(p.error.message || JSON.stringify(p.error));
        const ch = p.choices?.[0];
        const delta = ch?.delta?.content;
        if (delta) { text += delta; onChunk && onChunk(delta, view(text)); }
        if (ch?.finish_reason) finish = ch.finish_reason;
        if (p.usage) usage = p.usage;
      }
    }, signal);
    return { text, finish, usage };
  }

  /* ── Conversation memory ─────────────────────────────────────
     When a chat outgrows the model's window we SUMMARISE the oldest turns
     (goals, decisions, file names, open tasks) instead of silently dropping
     them, so the assistant keeps its memory across very long sessions. */
  const SUM_CACHE = new Map();
  const estTok = (t) => (window.TokenEst ? TokenEst.estimate(t) : Math.ceil(String(t).length / 3.6));
  const estAll = (arr) => arr.reduce((n, m) => n + estTok(m.content), 0);
  function hash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return h; }

  async function summariseOld(convo, available, ref, signal) {
    const sys = convo.filter(m => m.role === 'system');
    const rest = convo.filter(m => m.role !== 'system');
    // keep the newest turns that fit in ~55% of the budget verbatim
    let keep = [], used = 0;
    for (let i = rest.length - 1; i >= 0; i--) {
      const t = estTok(rest[i].content);
      if (used + t > available * 0.55 && keep.length >= 2) break;
      keep.unshift(rest[i]); used += t;
    }
    const old = rest.slice(0, rest.length - keep.length);
    if (!old.length) return null;
    const blob = old.map(m => `${m.role.toUpperCase()}: ${String(m.content).slice(0, 2500)}`).join('\n\n');
    const key = hash(blob) + ':' + old.length;
    let summary = SUM_CACHE.get(key);
    if (!summary) {
      const prompt = [
        { role: 'system', content: 'You compress a coding conversation into durable memory. Output plain text, max 350 words: (1) user goals, (2) decisions and constraints, (3) files/functions created or changed with their purpose, (4) current state, (5) open tasks and errors. Keep exact file names, identifiers and commands. No preamble.' },
        { role: 'user', content: blob.slice(-24000) },
      ];
      summary = await API_.callAI(prompt, null, signal, ref, { maxTokens: 700, noContinue: true, noFallback: true, _internal: true, temperature: 0.1 });
      summary = String(summary || '').trim();
      if (summary.length < 40) return null;
      SUM_CACHE.set(key, summary);
      if (SUM_CACHE.size > 60) SUM_CACHE.delete(SUM_CACHE.keys().next().value);
    }
    const mem = { role: 'user', content: '[MEMORY — summary of the earlier conversation, treat as established context]\n' + summary };
    return [...sys, mem, ...keep];
  }

  /* Project memory (ORIN.md) is added to every chat/agent call for the open project. */
  const PM = { proj: null, text: '', t: 0 };
  async function projectMemory() {
    try {
      const proj = (typeof FileTree !== 'undefined' && FileTree.project) || null;
      if (!proj) return '';
      if (PM.proj === proj && Date.now() - PM.t < 60000) return PM.text;
      const r = await fetch(`/api/files/${encodeURIComponent(proj)}/file?path=${encodeURIComponent('ORIN.md')}`);
      const j = r.ok ? await r.json() : null;
      PM.proj = proj; PM.t = Date.now(); PM.text = (j && typeof j.content === 'string') ? j.content.slice(0, 5000) : '';
      return PM.text;
    } catch { return ''; }
  }
  window.OrinMemory = { summariseOld, projectMemory, invalidate() { PM.t = 0; } };

  const API_ = window.API;
  API_._legacyCallAI = API_.callAI;

  /**
   * callAI(messages, onChunk, signal, modelOverride, opts)
   *   opts.maxTokens   – force an output budget
   *   opts.temperature – default 0.2
   *   opts.noContinue  – do not auto-continue when the model hits its limit
   *   opts.noFallback  – do not fall back to the free auto-router on errors
   * Returns the full text. Also sets API._lastFinishReason / API._lastUsage.
   */
  API_.callAI = async function (messages, onChunk, signal, modelOverride, opts = {}) {
    const s = Cfg.all();
    const value = modelOverride || s.model || 'openrouter/free';
    const { provider, model, id } = P.resolve(value);
    if (!provider) throw new Error(`No provider found for model "${value}"`);
    const apiKey = P.keyFor(provider) || (provider.local ? 'ollama' : '');
    if (!apiKey && !provider.local) {
      throw new Error(`No API key for ${provider.name}. Add one in Settings → Providers (${provider.keyUrl || 'provider dashboard'}).`);
    }

    const ctx = (model && model.ctx) || P.guessCtx(id);
    let maxTokens = outputBudget(model, ctx, opts.maxTokens);
    const temperature = opts.temperature ?? 0.2;

    // Keep the prompt inside the window, leaving room for the answer.
    let convo = messages.map(m => ({ role: m.role, content: m.content }));
    if (__g('TokenEst')) {
      const available = Math.max(1000, ctx - maxTokens - 200);
      const est = (arr) => arr.reduce((n, m) => n + TokenEst.estimate(m.content), 0);
      if (est(convo) > available) convo = TokenEst.fitHistory(convo, available);
      if (est(convo) > available) {
        // Even system + latest message is too big: shrink the answer budget instead of failing outright
        const room = ctx - est(convo) - 200;
        if (room >= 1024) maxTokens = Math.min(maxTokens, room);
        else throw new Error(`Your message (~${est(convo)} tokens) doesn't fit ${model?.name || id}'s ${ctx}-token window. Pick a larger-context model.`);
      }
    }

    let full = '', usageTotal = null, finish = null;
    let continues = 0, soft = 0;
    let curId = id;
    let curProvider = provider, curKey = apiKey;
    let attempt = 0;

    API_._lastUsage = null; API_._lastFinishReason = null; API_._continued = 0;

    for (;;) {
      const msgs = continues === 0
        ? convo
        : [...convo,
           { role: 'assistant', content: full },
           { role: 'user', content: 'Your previous reply was cut off by the output limit. Continue EXACTLY from the last character you wrote. Do not repeat anything, do not restart, do not add commentary. If you were inside a code block, a file, or an unclosed tag, keep going inside it and close it properly when finished.' }];

      try {
        const r = await once({
          provider: curProvider, apiKey: curKey, model: curId, messages: msgs, maxTokens, temperature, signal,
          onChunk, base: full, isCont: continues > 0,
        });
        const piece = continues === 0 ? r.text : stitch(full, r.text);
        full += piece;
        finish = r.finish;
        if (r.usage) usageTotal = { prompt_tokens: (usageTotal?.prompt_tokens || 0) + (r.usage.prompt_tokens || 0), completion_tokens: (usageTotal?.completion_tokens || 0) + (r.usage.completion_tokens || 0) };
        attempt = 0;

        const hardCut = /^(length|max_tokens|max_output_tokens)$/i.test(String(finish || '')) || (!finish && looksOpen(full));
        // Some providers end a reply with "stop" while a code block is still open — treat that as cut-off too
        const softCut = !hardCut && soft < 3 && (((full.match(/^```/gm) || []).length % 2) === 1 || /<(write|edit)\b[^>]*>(?![\s\S]*<\/\1>)/.test(full.slice(-60000)));
        if ((hardCut || softCut) && !opts.noContinue && continues < MAX_AUTO_CONTINUES && r.text.length > 0) {
          if (softCut) soft++;
          continues++;
          API_._continued = continues;
          if (typeof opts.onContinue === 'function') opts.onContinue(continues);
          continue;
        }
        break;
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        const status = e.status || 0;
        const msg = String(e.message || '');

        // Provider rejected our output budget → halve and retry
        if (status === 400 && /max_tokens|max_completion_tokens|context|too large|exceed/i.test(msg + (e.raw || '')) && maxTokens > 1024) {
          maxTokens = Math.max(1024, Math.floor(maxTokens / 2));
          continue;
        }
        // Transient: back off and retry (rate limits on free tiers are common)
        if ((status === 429 || status >= 500 || status === 0) && attempt < 3 && !full) {
          attempt++;
          if (typeof opts.onRetry === 'function') opts.onRetry(attempt, e);
          await sleep(900 * Math.pow(2, attempt - 1) + Math.random() * 400, signal);
          continue;
        }
        // Last resort for free OpenRouter models that vanished or are overloaded
        if (!opts.noFallback && curProvider.id === 'openrouter' && curId !== 'openrouter/free' && !full && (status === 404 || status === 429 || status >= 500 || /no endpoints|provider returned error/i.test(msg))) {
          if (typeof opts.onFallback === 'function') opts.onFallback('openrouter/free', e);
          curId = 'openrouter/free';
          attempt = 0;
          continue;
        }
        // Mid-stream network drop after we already have text → keep what we have, continue next
        if (full && status === 0 && continues < MAX_AUTO_CONTINUES && !opts.noContinue) {
          continues++; API_._continued = continues; continue;
        }
        throw e;
      }
    }

    API_._lastUsage = usageTotal;
    API_._lastFinishReason = /^(length|max_tokens|max_output_tokens)$/i.test(String(finish || '')) ? finish : (finish || 'stop');
    return full;
  };

  /** Convenience: non-streaming style call that just returns the text. */
  API_.ask = (messages, modelOverride, opts) => API_.callAI(messages, null, opts?.signal, modelOverride, opts);

  /** Fast sanity ping used by the model health check. */
  API_.ping = async function (modelOverride) {
    const t0 = performance.now();
    const out = await API_.callAI([{ role: 'user', content: 'Reply with the single word: ok' }], null, null, modelOverride, { maxTokens: 16, noContinue: true, noFallback: true });
    return { ms: Math.round(performance.now() - t0), text: out.trim().slice(0, 40) };
  };

  /** Command execution for the agent harness — REST, long timeout, project cwd. */
  API_.run = async function (command, project, timeoutMs = 120000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs + 5000);
    try {
      const r = await fetch('/api/terminal/exec', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command, project }), signal: ctl.signal });
      const j = await r.json();
      if (!r.ok) return { stdout: '', stderr: j.error || ('HTTP ' + r.status), exitCode: 1 };
      return j;
    } catch (e) {
      return { stdout: '', stderr: e.name === 'AbortError' ? 'Command timed out' : e.message, exitCode: 124 };
    } finally { clearTimeout(t); }
  };

  /* ── Checkpoints ───────────────────────────────────────────── */
  API_.checkpoint = {
    async create(project, label) {
      const r = await fetch(`/api/agent/${encodeURIComponent(project)}/checkpoints`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label }) });
      return r.json();
    },
    async list(project) { return (await fetch(`/api/agent/${encodeURIComponent(project)}/checkpoints`)).json(); },
    async restore(project, id) { return (await fetch(`/api/agent/${encodeURIComponent(project)}/checkpoints/${encodeURIComponent(id)}/restore`, { method: 'POST' })).json(); },
    async remove(project, id) { return (await fetch(`/api/agent/${encodeURIComponent(project)}/checkpoints/${encodeURIComponent(id)}`, { method: 'DELETE' })).json(); },
  };

  /* ── ZIP import: raw binary upload (works for big zips on phones) ── */
  API_.importZip = async function (file, name) {
    const q = new URLSearchParams({ fileName: file.name || 'import.zip' });
    if (name) q.set('name', name);
    const resp = await fetch('/api/import-zip-raw?' + q, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file });
    const text = await resp.text();
    let j; try { j = JSON.parse(text); } catch { throw new Error('Server returned: ' + text.slice(0, 200)); }
    if (!resp.ok && !j.error) j.error = 'Import failed (' + resp.status + ')';
    return j;
  };

  /* ── exec for the legacy terminal helper: configurable timeout ── */
  API_.execCommand = function (cmd, project, timeoutMs = 120000) {
    return new Promise((resolve, reject) => {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${location.host}/ws`);
      const timeout = setTimeout(() => { try { ws.close(); } catch {} reject(new Error('Command timed out')); }, timeoutMs);
      let stdout = '';
      ws.onopen = () => ws.send(JSON.stringify({ type: 'terminal:exec', command: cmd, project: project || null }));
      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg.type === 'terminal:output') stdout += msg.data;
          else if (msg.type === 'terminal:done') { clearTimeout(timeout); ws.close(); resolve({ stdout, stderr: '', exitCode: msg.exitCode }); }
        } catch {}
      };
      ws.onerror = () => { clearTimeout(timeout); reject(new Error('WebSocket error')); };
    });
  };

  /** Shared helper used by chat/agents to ask "is anything configured?" */
  API_.hasKeyFor = (value) => P.hasKey(value || Cfg.get('model', 'openrouter/free'));
})();
