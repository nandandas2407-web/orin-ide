'use strict';
window.__g = window.__g || function (n) { try { return (0, eval)(n); } catch (e) { return undefined; } };
/* ================================================================
   PROVIDERS PLUS
   - Adds NVIDIA NIM, Gemini, Cerebras, Mistral (+ refreshed Groq, etc.)
   - Live model sync: newest free OpenRouter models, NVIDIA, Groq, any
     OpenAI-compatible /models endpoint (through the local proxy, so no CORS)
   - "Model refs" (providerId::modelId) so the same model name on two
     providers never collides — this is what lets every agent role pick a
     model from ANY provider.
   - Real context windows (no more "everything is 8K" guessing)
   ================================================================ */
(function () {
  const VERSION = 3;             // bump to refresh built-in curated lists on users' machines
  const SYNC_TTL = 6 * 3600e3;   // auto-sync live lists every 6h

  /* ── Curated defaults (used before the first live sync / offline) ── */
  const CURATED = [
    {
      id: 'openrouter', name: 'OpenRouter', baseURL: 'https://openrouter.ai/api/v1', sync: 'openrouter',
      keyUrl: 'https://openrouter.ai/keys', note: 'Free models need no credit card',
      models: [
        { id: 'openrouter/free', name: 'Free Router (auto)', free: true, ctx: 131072 },
        { id: 'openai/gpt-oss-120b:free', name: 'GPT-OSS 120B', free: true, ctx: 131072 },
        { id: 'z-ai/glm-4.5-air:free', name: 'GLM 4.5 Air', free: true, ctx: 131072 },
        { id: 'qwen/qwen3-coder:free', name: 'Qwen3 Coder', free: true, ctx: 262144 },
        { id: 'deepseek/deepseek-chat-v3.1:free', name: 'DeepSeek V3.1', free: true, ctx: 65536 },
        { id: 'google/gemma-3-27b-it:free', name: 'Gemma 3 27B', free: true, ctx: 131072 },
        { id: 'anthropic/claude-sonnet-4.5', name: 'Claude Sonnet 4.5', ctx: 200000, pinned: true },
        { id: 'openai/gpt-5', name: 'GPT-5', ctx: 400000, pinned: true },
        { id: 'deepseek/deepseek-v3.2', name: 'DeepSeek V3.2', ctx: 131072, pinned: true },
      ],
    },
    {
      id: 'nvidia', name: 'NVIDIA NIM', baseURL: 'https://integrate.api.nvidia.com/v1', sync: 'openai', freeTier: true,
      keyUrl: 'https://build.nvidia.com/settings/api-keys', note: 'Free API credits at build.nvidia.com',
      models: [
        { id: 'nvidia/llama-3.1-nemotron-ultra-253b-v1', name: 'Nemotron Ultra 253B', ctx: 131072 },
        { id: 'nvidia/llama-3.3-nemotron-super-49b-v1', name: 'Nemotron Super 49B', ctx: 131072 },
        { id: 'nvidia/nemotron-nano-9b-v2', name: 'Nemotron Nano 9B v2', ctx: 131072 },
        { id: 'qwen/qwen3-coder-480b-a35b-instruct', name: 'Qwen3 Coder 480B', ctx: 262144 },
        { id: 'qwen/qwen2.5-coder-32b-instruct', name: 'Qwen2.5 Coder 32B', ctx: 131072 },
        { id: 'deepseek-ai/deepseek-r1', name: 'DeepSeek R1', ctx: 131072 },
        { id: 'moonshotai/kimi-k2-instruct', name: 'Kimi K2', ctx: 131072 },
        { id: 'meta/llama-3.3-70b-instruct', name: 'Llama 3.3 70B', ctx: 131072 },
        { id: 'openai/gpt-oss-120b', name: 'GPT-OSS 120B', ctx: 131072 },
        { id: 'mistralai/codestral-22b-instruct-v0.1', name: 'Codestral 22B', ctx: 32768 },
      ],
    },
    {
      id: 'groq', name: 'Groq (Fast Inference)', baseURL: 'https://api.groq.com/openai/v1', sync: 'openai', freeTier: true,
      keyUrl: 'https://console.groq.com/keys', note: 'Generous free tier, very fast',
      models: [
        { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B', ctx: 131072, maxOut: 32768 },
        { id: 'openai/gpt-oss-120b', name: 'GPT-OSS 120B', ctx: 131072, maxOut: 32768 },
        { id: 'openai/gpt-oss-20b', name: 'GPT-OSS 20B', ctx: 131072, maxOut: 32768 },
        { id: 'moonshotai/kimi-k2-instruct', name: 'Kimi K2', ctx: 131072, maxOut: 16384 },
        { id: 'qwen/qwen3-32b', name: 'Qwen3 32B', ctx: 131072, maxOut: 32768 },
        { id: 'meta-llama/llama-4-scout-17b-16e-instruct', name: 'Llama 4 Scout', ctx: 131072, maxOut: 8192 },
        { id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B Instant', ctx: 131072, maxOut: 8192 },
      ],
    },
    {
      id: 'gemini', name: 'Google Gemini', baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai', sync: 'openai', freeTier: true,
      keyUrl: 'https://aistudio.google.com/apikey', note: 'Free tier in AI Studio',
      models: [
        { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', ctx: 1048576 },
        { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', ctx: 1048576 },
        { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash', ctx: 1048576 },
      ],
    },
    {
      id: 'cerebras', name: 'Cerebras', baseURL: 'https://api.cerebras.ai/v1', sync: 'openai', freeTier: true,
      keyUrl: 'https://cloud.cerebras.ai', note: 'Free tier, extremely fast',
      models: [
        { id: 'gpt-oss-120b', name: 'GPT-OSS 120B', ctx: 131072 },
        { id: 'qwen-3-coder-480b', name: 'Qwen3 Coder 480B', ctx: 131072 },
        { id: 'llama-3.3-70b', name: 'Llama 3.3 70B', ctx: 65536 },
      ],
    },
    {
      id: 'mistral', name: 'Mistral', baseURL: 'https://api.mistral.ai/v1', sync: 'openai', freeTier: true,
      keyUrl: 'https://console.mistral.ai/api-keys', note: 'Free "Experiment" tier',
      models: [
        { id: 'codestral-latest', name: 'Codestral', ctx: 262144 },
        { id: 'mistral-large-latest', name: 'Mistral Large', ctx: 131072 },
        { id: 'devstral-medium-latest', name: 'Devstral Medium', ctx: 131072 },
      ],
    },
    {
      id: 'anthropic-direct', name: 'Anthropic (Direct)', baseURL: 'https://api.anthropic.com/v1', isAnthropicNative: true, sync: 'anthropic',
      keyUrl: 'https://console.anthropic.com/settings/keys',
      models: [
        { id: 'claude-sonnet-4-5', name: 'Claude Sonnet 4.5', ctx: 200000, maxOut: 64000 },
        { id: 'claude-opus-4-1', name: 'Claude Opus 4.1', ctx: 200000, maxOut: 32000 },
        { id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5', ctx: 200000, maxOut: 64000 },
      ],
    },
    {
      id: 'openai-direct', name: 'OpenAI (Direct)', baseURL: 'https://api.openai.com/v1', sync: 'openai',
      keyUrl: 'https://platform.openai.com/api-keys',
      models: [
        { id: 'gpt-5', name: 'GPT-5', ctx: 400000, maxOut: 128000 },
        { id: 'gpt-5-mini', name: 'GPT-5 mini', ctx: 400000, maxOut: 128000 },
        { id: 'gpt-4.1', name: 'GPT-4.1', ctx: 1047576, maxOut: 32768 },
        { id: 'gpt-4o', name: 'GPT-4o', ctx: 128000, maxOut: 16384 },
        { id: 'o4-mini', name: 'o4-mini', ctx: 200000, maxOut: 100000 },
      ],
    },
    {
      id: 'deepseek', name: 'DeepSeek (Direct)', baseURL: 'https://api.deepseek.com/v1', sync: 'openai',
      keyUrl: 'https://platform.deepseek.com/api_keys',
      models: [
        { id: 'deepseek-chat', name: 'DeepSeek Chat (V3.x)', ctx: 131072, maxOut: 8192 },
        { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner (R1)', ctx: 131072, maxOut: 32768 },
      ],
    },
    {
      id: 'together', name: 'Together AI', baseURL: 'https://api.together.xyz/v1', sync: 'openai',
      keyUrl: 'https://api.together.ai/settings/api-keys',
      models: [
        { id: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', name: 'Llama 3.3 70B Turbo', ctx: 131072 },
        { id: 'Qwen/Qwen2.5-Coder-32B-Instruct', name: 'Qwen2.5 Coder 32B', ctx: 32768 },
      ],
    },
    {
      id: 'ollama', name: 'Ollama (Local)', baseURL: 'http://localhost:11434/v1', apiKey: 'ollama', local: true,
      models: [
        { id: 'qwen2.5-coder', name: 'Qwen 2.5 Coder', ctx: 32768 },
        { id: 'llama3.2', name: 'Llama 3.2', ctx: 131072 },
      ],
    },
  ];

  const ORDER = ['openrouter', 'nvidia', 'groq', 'gemini', 'cerebras', 'mistral', 'anthropic-direct', 'openai-direct', 'deepseek', 'together', 'ollama'];

  /* ── Context-window heuristics for providers that don't report it ── */
  function guessCtx(id) {
    const s = String(id).toLowerCase();
    let m = s.match(/(\d{2,4})k\b/); if (m) { const n = parseInt(m[1], 10) * 1024; if (n >= 4096) return n; }
    if (/gemini/.test(s)) return 1048576;
    if (/claude/.test(s)) return 200000;
    if (/gpt-5/.test(s)) return 400000;
    if (/gpt-4\.1/.test(s)) return 1047576;
    if (/gpt-4o|gpt-4-turbo/.test(s)) return 128000;
    if (/qwen3-coder|kimi-k2|codestral/.test(s)) return 262144;
    if (/gpt-oss|llama-3\.[1-3]|llama-4|nemotron|deepseek|qwen3|qwen2\.5|glm|gemma-3|kimi|mistral-large|devstral/.test(s)) return 131072;
    if (/gemma/.test(s)) return 8192;
    if (/mixtral|mistral|codellama|phi-?3/.test(s)) return 32768;
    return 32768;
  }
  function guessMaxOut(id, ctx) {
    const s = String(id).toLowerCase();
    if (/claude.*(sonnet|haiku)/.test(s)) return 64000;
    if (/gpt-5/.test(s)) return 128000;
    if (/llama-3\.1-8b|llama-4|8b-instant/.test(s)) return 8192;
    return Math.max(4096, Math.min(16384, Math.floor((ctx || 32768) / 4)));
  }

  const NON_CHAT = /(embed|rerank|moderation|guard|safety|reward|whisper|tts|stt|speech|audio|dall-e|image|imagen|veo|vision-only|clip|retriev|parse|ocr|translate|transcribe|nv-|riva|-vl-|vlm|\bvl\b|aqa|bge-|e5-|nemoretriever|cosmos|bio|molmim|diffusion|sdxl|stable)/i;

  function titleize(id) {
    const tail = id.split('/').pop().replace(/[:@].*$/, '');
    return tail.replace(/[-_]+/g, ' ').replace(/\b(\w)/g, c => c.toUpperCase()).replace(/\bGpt\b/, 'GPT').replace(/\bGlm\b/, 'GLM').replace(/\bLlama\b/, 'Llama');
  }

  /* ── Core API ──────────────────────────────────────────────── */
  const P = window.Providers;
  if (!P) return;

  P.CURATED = CURATED;
  P.guessCtx = guessCtx;
  P.guessMaxOut = guessMaxOut;

  P._BUILTIN = CURATED.map(p => ({ ...p, apiKey: p.apiKey || '', models: p.models.map(m => ({ ...m })) }));

  /** Merge new built-ins into whatever the user already stored; never touches keys. */
  P.migrate = function () {
    let list = Cfg.get('providers', null);
    if (!Array.isArray(list)) list = [];
    const ver = Cfg.get('providers-v', 0);
    const byId = new Map(list.map(p => [p.id, p]));

    for (const c of CURATED) {
      const have = byId.get(c.id);
      if (!have) { list.push({ ...c, apiKey: c.apiKey || '', models: c.models.map(m => ({ ...m })) }); continue; }
      // Always refresh metadata, keep the user's key / custom base URL when they edited it.
      for (const k of ['name', 'sync', 'keyUrl', 'note', 'freeTier', 'isAnthropicNative', 'local']) if (c[k] !== undefined) have[k] = c[k];
      if (!have.baseURL) have.baseURL = c.baseURL;
      if (ver < VERSION) {
        // Replace stale built-in model lists but keep anything the user added (custom:true)
        const custom = (have.models || []).filter(m => m.custom);
        have.models = [...c.models.map(m => ({ ...m })), ...custom];
      }
      // Fill missing context windows on existing entries
      for (const m of have.models || []) if (!m.ctx) m.ctx = guessCtx(m.id);
    }
    // Stable, sensible order
    list.sort((a, b) => {
      const ia = ORDER.indexOf(a.id), ib = ORDER.indexOf(b.id);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    Cfg.set('providers', list);
    Cfg.set('providers-v', VERSION);
  };

  const origInit = P.init.bind(P);
  P.init = function () { origInit(); this.migrate(); };

  /* Model refs: "providerId::modelId" */
  P.REF = '::';
  P.parseRef = function (s) {
    const i = String(s || '').indexOf(P.REF);
    return i > 0 ? { pid: s.slice(0, i), mid: s.slice(i + 2) } : null;
  };
  P.ref = function (pid, mid) { return pid + P.REF + mid; };

  /** Use a plain id when this provider is the first one that owns it, else a ref. */
  P.refFor = function (pid, mid) {
    for (const p of P.list()) {
      if ((p.models || []).some(m => m.id === mid)) return p.id === pid ? mid : P.ref(pid, mid);
    }
    return P.ref(pid, mid);
  };

  /** Resolve any model string (plain id, ref, ollama/xxx) → { provider, model, id } */
  P.resolve = function (value) {
    const list = P.list();
    const r = P.parseRef(value);
    if (r) {
      const provider = list.find(p => p.id === r.pid);
      if (provider) {
        const model = (provider.models || []).find(m => m.id === r.mid) || { id: r.mid, name: r.mid, ctx: guessCtx(r.mid) };
        return { provider, model, id: r.mid };
      }
      value = r.mid;
    }
    for (const p of list) {
      const m = (p.models || []).find(m => m.id === value);
      if (m) return { provider: p, model: m, id: value };
    }
    if (String(value).startsWith('ollama/')) {
      const provider = list.find(p => p.id === 'ollama');
      const id = value.slice(7);
      return { provider, model: { id, name: id }, id };
    }
    const provider = list.find(p => p.id === 'openrouter');
    return { provider, model: { id: value, name: value, ctx: guessCtx(value) }, id: value };
  };

  P.keyFor = function (provider) {
    if (!provider) return '';
    if (provider.apiKey) return provider.apiKey;
    if (provider.id === 'openrouter') return Cfg.get('apiKey', '');
    return '';
  };
  P.hasKey = function (value) {
    const { provider } = P.resolve(value);
    return !!(provider && (provider.local || P.keyFor(provider)));
  };
  P.anyKey = function () {
    for (const p of P.list()) { if (!p.local && P.keyFor(p)) return P.keyFor(p); }
    return '';
  };
  P.configured = function () {
    return P.list().filter(p => p.local ? (__g('OllamaMgr') && OllamaMgr.isDetected) : P.keyFor(p) || p.id === 'openrouter');
  };

  /** Chat-capable models for every usable provider, tagged with a ref. */
  P.allRefs = function (opts = {}) {
    const out = [];
    for (const p of P.configured()) {
      for (const m of p.models || []) {
        if (opts.freeOnly && !(m.free || p.freeTier)) continue;
        out.push({ ref: P.refFor(p.id, m.id), id: m.id, name: m.name || m.id, provider: p.id, providerName: p.name, ctx: m.ctx || guessCtx(m.id), free: !!(m.free || p.freeTier), tools: !!m.tools });
      }
    }
    return out;
  };

  /* ── Live sync ─────────────────────────────────────────────── */
  function authHeaders(p) {
    const key = P.keyFor(p);
    if (p.isAnthropicNative) return { 'x-api-key': key, 'anthropic-version': '2023-06-01' };
    return key ? { Authorization: 'Bearer ' + key } : {};
  }

  async function postJSON(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const txt = await r.text();
    let j = null; try { j = JSON.parse(txt); } catch {}
    return { ok: r.ok, status: r.status, json: j, text: txt };
  }

  /**
   * Sync one provider's model list.
   * Returns { ok, count, free, error }.
   */
  P.syncProvider = async function (id) {
    const p = P.get(id);
    if (!p) return { ok: false, error: 'Unknown provider' };
    if (p.local) {
      if (__g('OllamaMgr')) { await OllamaMgr.detect(); return { ok: OllamaMgr.isDetected, count: OllamaMgr.models.length }; }
      return { ok: false, error: 'Ollama not detected' };
    }

    try {
      let models = [];
      if (p.sync === 'openrouter') {
        // 1) Newest free models — public endpoint, works without any key.
        const r = await fetch('/api/ai/free-models' + (P._forceNext ? '?force=1' : ''));
        const j = await r.json();
        if (!r.ok) throw new Error(j.error?.message || 'HTTP ' + r.status);
        const free = (j.models || []).map(m => ({ id: m.id, name: m.name.replace(/\s*\(free\)\s*/i, ''), ctx: m.ctx || guessCtx(m.id), maxOut: m.maxOut || 0, tools: m.tools, free: true, created: m.created }));
        // The auto-router always first, then newest → oldest.
        const router = free.find(m => m.id === 'openrouter/free') || { id: 'openrouter/free', name: 'Free Router (auto)', free: true, ctx: 131072 };
        const rest = free.filter(m => m.id !== 'openrouter/free');
        // 2) Keep curated paid favourites + anything the user added by hand.
        const keep = (p.models || []).filter(m => (m.pinned || m.custom) && !m.free);
        models = [router, ...rest, ...keep];
      } else {
        if (!P.keyFor(p)) return { ok: false, error: 'No API key' };
        const url = p.baseURL.replace(/\/+$/, '') + '/models' + (p.isAnthropicNative ? '?limit=100' : '');
        const r = await postJSON('/api/ai/models', { url, headers: authHeaders(p) });
        if (!r.ok) {
          const msg = r.json?.error?.message || r.json?.error || r.json?.message || ('HTTP ' + r.status);
          throw new Error(r.status === 401 || r.status === 403 ? 'Invalid API key (' + r.status + ')' : String(msg));
        }
        const raw = r.json?.data || r.json?.models || [];
        models = raw
          .map(m => {
            let mid = String(m.id || m.name || '').replace(/^models\//, '');
            if (!mid) return null;
            const ctx = m.context_length || m.context_window || m.max_context_length || m.inputTokenLimit || guessCtx(mid);
            return { id: mid, name: m.display_name || titleize(mid), ctx, maxOut: m.max_completion_tokens || m.outputTokenLimit || 0, tools: !!m.supports_tools, free: !!p.freeTier };
          })
          .filter(m => m && !NON_CHAT.test(m.id));
        // Gemini lists many non-chat entries
        if (p.id === 'gemini') models = models.filter(m => /gemini|gemma/.test(m.id));
        // De-dupe + best first (bigger/newer models earlier is impossible to know; sort by name stable)
        const seen = new Set(); models = models.filter(m => !seen.has(m.id) && seen.add(m.id));
        // Put curated favourites on top so the list starts with strong coders
        const fav = new Set((CURATED.find(c => c.id === p.id)?.models || []).map(m => m.id));
        models.sort((a, b) => (fav.has(b.id) - fav.has(a.id)) || a.id.localeCompare(b.id));
        const custom = (p.models || []).filter(m => m.custom && !models.some(x => x.id === m.id));
        models = [...models, ...custom];
      }
      if (!models.length) return { ok: false, error: 'Provider returned no chat models' };
      P.update(id, { models, lastSync: Date.now(), syncError: '' });
      return { ok: true, count: models.length, free: models.filter(m => m.free).length };
    } catch (e) {
      P.update(id, { syncError: e.message });
      return { ok: false, error: e.message };
    }
  };

  /** Sync every provider that is usable (has a key, or OpenRouter). */
  P.syncAll = async function ({ silent = false, force = false } = {}) {
    P._forceNext = force;
    const targets = P.list().filter(p => p.sync && (p.id === 'openrouter' || P.keyFor(p)));
    const results = await Promise.all(targets.map(async p => [p, await P.syncProvider(p.id)]));
    P._forceNext = false;
    try { __g('ModelPicker') && ModelPicker.refreshProviderModels(); } catch {}
    try { __g('SettingsMgr') && SettingsMgr._renderProviders && SettingsMgr._renderProviders(); } catch {}
    try { __g('AgentsMgr') && AgentsMgr._renderConfigRow && AgentsMgr._renderConfigRow(); } catch {}
    window.dispatchEvent(new CustomEvent('orin:models-synced', { detail: results.map(([p, r]) => ({ id: p.id, ...r })) }));
    if (!silent) {
      const ok = results.filter(([, r]) => r.ok), bad = results.filter(([, r]) => !r.ok);
      const total = ok.reduce((n, [, r]) => n + (r.count || 0), 0);
      if (ok.length) toast(`Synced ${total} models from ${ok.length} provider${ok.length > 1 ? 's' : ''}`, 'ok', 2500);
      for (const [p, r] of bad) toast(`${p.name}: ${r.error}`, 'wrn', 3500);
    }
    return results;
  };

  P.autoSync = function () {
    const stale = P.list().some(p => p.sync && (p.id === 'openrouter' || P.keyFor(p)) && (!p.lastSync || Date.now() - p.lastSync > SYNC_TTL));
    if (stale) P.syncAll({ silent: true });
  };

  /* ── TokenEst: real context windows ───────────────────────── */
  if (__g('TokenEst')) {
    TokenEst.getModelLimit = function (value) {
      const { model, id } = P.resolve(value);
      return (model && model.ctx) || guessCtx(id || value);
    };
    TokenEst.isSmallContext = function (value) { return TokenEst.getModelLimit(value) <= 8192; };
    TokenEst.getProjectBudget = function (value) {
      const limit = TokenEst.getModelLimit(value);
      return Math.max(0, Math.floor(limit * 0.6) - 4096);       // leave 40% + 4K for output
    };
  }

  /* ── API._resolveModel → refs aware ───────────────────────── */
  if (window.API) {
    API._resolveModel = function (value) {
      const { provider, model, id } = P.resolve(value);
      return { provider, model, id };
    };
  }

  /* ── Any configured provider key satisfies the "do you have a key?" gate ── */
  const origAll = Cfg.all.bind(Cfg);
  Cfg.all = function () {
    const o = origAll();
    if (!o.apiKey) o.apiKey = P.anyKey();
    return o;
  };

  /* ================================================================
     MODEL PICKER — grouped by provider, searchable, with FREE / ctx badges
     ================================================================ */
  function fmtCtx(n) { return n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0) + 'M' : n >= 1000 ? Math.round(n / 1024) + 'K' : String(n); }
  window.fmtCtx = fmtCtx;

  function installPicker() {
    if (!__g('ModelPicker')) return;
    ModelPicker.refreshProviderModels = function () {
      const groups = document.getElementById('mpd-groups');
      if (!groups) return;
      groups.innerHTML = '';
      const current = this.getModel();

      const head = document.createElement('div');
      head.className = 'mpd-sync-row';
      head.innerHTML = `<button class="mpd-sync-btn" type="button">${Ico('refresh')} Sync latest models</button><span class="mpd-sync-hint"></span>`;
      const newest = Math.max(0, ...P.list().map(p => p.lastSync || 0));
      head.querySelector('.mpd-sync-hint').textContent = newest ? 'Updated ' + (typeof timeAgo === 'function' ? timeAgo(new Date(newest)) : new Date(newest).toLocaleTimeString()) : 'Not synced yet';
      head.querySelector('button').addEventListener('click', async (e) => {
        e.stopPropagation();
        e.target.disabled = true; e.target.textContent = 'Syncing…';
        await P.syncAll({ force: true });
      });
      groups.appendChild(head);

      const providers = P.list().filter(p => P.keyFor(p) || p.id === 'openrouter' || (p.local && __g('OllamaMgr') && OllamaMgr.isDetected));
      for (const p of providers) {
        const models = p.models || [];
        const nFree = models.filter(m => m.free).length;
        const section = document.createElement('div');
        section.className = 'mpd-provider-group';
        section.innerHTML = `
          <div class="mpd-section-title">${esc(p.name)}${p.freeTier || nFree ? ` <span class="mpd-badge free">${nFree ? nFree + ' free' : 'free tier'}</span>` : ''}${P.keyFor(p) || p.local ? '' : ' <span class="mpd-hint">(no key — free models only)</span>'}</div>
          <div class="mpd-list"></div>`;
        const list = section.querySelector('.mpd-list');
        if (!models.length) list.innerHTML = '<div class="mpd-empty-sub">No models yet — tap “Sync latest models”.</div>';
        for (const m of models) {
          const ref = P.refFor(p.id, m.id);
          const opt = document.createElement('button');
          opt.type = 'button';
          opt.className = 'mpd-opt' + (ref === current || m.id === current ? ' active' : '');
          opt.dataset.value = ref;
          opt.dataset.label = m.name || m.id;
          opt.innerHTML = `<span class="mpd-name">${esc(m.name || m.id)}</span><span class="mpd-badges">${m.free ? '<span class="mpd-badge free">FREE</span>' : ''}<span class="mpd-badge ctx">${fmtCtx(m.ctx || guessCtx(m.id))}</span></span>`;
          opt.addEventListener('click', () => { this.setModel(ref, m.name || m.id); this._close(); });
          list.appendChild(opt);
        }
        groups.appendChild(section);
      }
      if (!providers.length) groups.innerHTML += '<div class="mpd-empty">Add an API key in Settings → Providers.</div>';
    };

    const origSet = ModelPicker.setModel.bind(ModelPicker);
    ModelPicker.setModel = function (value, label) {
      if (!label || label === value) { const r = P.resolve(value); label = r.model?.name || value; }
      origSet(value, label);
    };
    ModelPicker.refreshProviderModels();
  }

  /* ── Settings → Providers: sync button + clearer status ─────── */
  function installSettings() {
    const S = __g('SettingsMgr');
    if (!S) return;
    const origRender = S._renderProviders.bind(S);
    S._renderProviders = function () {
      origRender();
      const list = document.getElementById('s-provider-list');
      if (!list) return;
      // Decorate each row with free counts / last sync / get-key link
      const rows = list.querySelectorAll('.s-provider-item');
      P.list().forEach((p, i) => {
        const row = rows[i]; if (!row) return;
        const meta = row.querySelector('.s-provider-meta');
        const nFree = (p.models || []).filter(m => m.free).length;
        if (meta) meta.innerHTML += (nFree ? ` &middot; <b style="color:var(--gr)">${nFree} free</b>` : '') + (p.lastSync ? ` &middot; synced ${typeof timeAgo === 'function' ? timeAgo(new Date(p.lastSync)) : 'recently'}` : '') + (p.syncError ? ` &middot; <span style="color:var(--rd)">${esc(p.syncError)}</span>` : '');
        if (p.keyUrl && !P.keyFor(p) && !p.local) {
          const miss = row.querySelector('.s-provider-key-missing');
          if (miss) miss.innerHTML = `No API key &mdash; <a href="${p.keyUrl}" target="_blank" rel="noopener" style="color:var(--ac)">get one</a>${p.note ? ' · ' + esc(p.note) : ''}`;
        }
        // Built-in providers (other than OpenRouter) previously had no way to enter a key: ensure edit works
        const edit = row.querySelector('.s-prov-edit');
        if (!edit && p.id !== 'openrouter') {
          const actions = row.querySelector('.s-provider-actions');
          const b = document.createElement('button');
          b.className = 'ib sm s-prov-edit'; b.title = 'Edit key & settings'; b.innerHTML = Ico('edit');
          b.addEventListener('click', () => S._openProviderModal(p.id));
          actions && actions.prepend(b);
        }
      });
      if (!document.getElementById('btn-sync-all-models')) {
        const b = document.createElement('button');
        b.id = 'btn-sync-all-models'; b.className = 'btn-add-prov-inline'; b.style.cssText = 'margin-bottom:8px;border-style:solid';
        b.innerHTML = Ico('refresh') + ' Sync latest free models from all providers';
        b.addEventListener('click', async () => { b.disabled = true; b.textContent = 'Syncing…'; await P.syncAll({ force: true }); b.disabled = false; b.innerHTML = Ico('refresh') + ' Sync latest free models from all providers'; });
        list.parentNode.insertBefore(b, list);
      }
    };
    S._testProviderById = async function (id) {
      const p = P.get(id); if (!p) return;
      toast(`Syncing ${p.name}…`, 'inf', 1500);
      const r = await P.syncProvider(id);
      if (r.ok) toast(`${p.name}: ${r.count} models${r.free ? ` (${r.free} free)` : ''}`, 'ok');
      else toast(`${p.name}: ${r.error}`, 'err', 4000);
      this._renderProviders();
      __g('ModelPicker') && ModelPicker.refreshProviderModels();
    };
  }

  function boot() {
    P.migrate();
    installPicker();
    installSettings();
    // Wait until the rest of the app finished initialising, then sync quietly
    setTimeout(() => P.autoSync(), 1500);
  }
  if (document.readyState === 'loading') window.addEventListener('load', boot); else setTimeout(boot, 0);
  window.addEventListener('load', () => setTimeout(() => { try { installPicker(); installSettings(); } catch {} }, 600));
})();
