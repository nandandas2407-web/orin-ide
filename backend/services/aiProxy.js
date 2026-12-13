'use strict';
/**
 * AI proxy — lets the browser talk to any OpenAI-compatible provider without
 * CORS problems (NVIDIA NIM, Groq, OpenRouter, Gemini, Mistral, local Ollama…),
 * streams Server-Sent Events straight through, and syncs live model lists.
 */
const { Readable } = require('stream');

const FREE_CACHE = { t: 0, data: null };
const FREE_TTL = 10 * 60 * 1000;

function cleanHeaders(h) {
  const out = {};
  for (const [k, v] of Object.entries(h || {})) {
    const key = String(k).toLowerCase();
    if (['host', 'origin', 'referer', 'content-length', 'connection', 'cookie'].includes(key)) continue;
    if (typeof v !== 'string') continue;
    out[k] = v;
  }
  return out;
}

function validUrl(u) {
  try { const x = new URL(u); return x.protocol === 'http:' || x.protocol === 'https:'; } catch { return false; }
}

/** POST /api/ai/proxy  { url, headers, body }  → streams or returns upstream response */
async function proxy(req, res) {
  const { url, headers, body } = req.body || {};
  if (!url || !body) return res.status(400).json({ error: { message: 'Missing url or body' } });
  if (!validUrl(url)) return res.status(400).json({ error: { message: 'Invalid url' } });

  const ac = new AbortController();
  res.on('close', () => { if (!res.writableEnded) ac.abort(); });

  try {
    const upstream = await fetch(url, {
      method: 'POST',
      headers: cleanHeaders(headers),
      body: JSON.stringify(body),
      signal: ac.signal,
    });
    res.status(upstream.status);
    const ct = upstream.headers.get('content-type') || 'application/json';
    res.set('Content-Type', ct);

    if (body.stream && upstream.ok && upstream.body) {
      res.set({ 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
      res.flushHeaders();
      Readable.fromWeb(upstream.body).on('error', () => res.end()).pipe(res);
      return;
    }
    // Errors and non-stream replies: pass the raw text through untouched so the
    // browser sees the provider's real error message instead of a proxy crash.
    res.send(await upstream.text());
  } catch (e) {
    if (ac.signal.aborted) return;
    console.error('[AI Proxy]', e.message);
    if (!res.headersSent) res.status(502).json({ error: { message: 'Proxy error: ' + (e.cause?.code || e.message) } });
    else res.end();
  }
}

/** POST /api/ai/models  { url, headers } → provider's /models JSON */
async function models(req, res) {
  const { url, headers } = req.body || {};
  if (!validUrl(url)) return res.status(400).json({ error: { message: 'Invalid url' } });
  try {
    const upstream = await fetch(url, { headers: cleanHeaders(headers), signal: AbortSignal.timeout(20000) });
    res.status(upstream.status).set('Content-Type', upstream.headers.get('content-type') || 'application/json');
    res.send(await upstream.text());
  } catch (e) {
    res.status(502).json({ error: { message: 'Could not reach provider: ' + (e.cause?.code || e.message) } });
  }
}

/** GET /api/ai/free-models → live OpenRouter free models (public endpoint, no key). */
async function freeModels(req, res) {
  const force = req.query.force === '1';
  if (!force && FREE_CACHE.data && Date.now() - FREE_CACHE.t < FREE_TTL) return res.json({ cached: true, models: FREE_CACHE.data });
  try {
    const r = await fetch('https://openrouter.ai/api/v1/models', { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const list = (j.data || [])
      .filter(m => m.id && (m.id.endsWith(':free') || (m.pricing && Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0)))
      .filter(m => !/embed|moderation|rerank/i.test(m.id))
      .map(m => ({
        id: m.id,
        name: m.name || m.id,
        ctx: m.context_length || m.top_provider?.context_length || 0,
        maxOut: m.top_provider?.max_completion_tokens || 0,
        tools: Array.isArray(m.supported_parameters) && m.supported_parameters.includes('tools'),
        created: m.created || 0,
        free: true,
      }))
      .sort((a, b) => b.created - a.created);
    FREE_CACHE.t = Date.now(); FREE_CACHE.data = list;
    res.json({ cached: false, models: list });
  } catch (e) {
    if (FREE_CACHE.data) return res.json({ cached: true, stale: true, models: FREE_CACHE.data });
    res.status(502).json({ error: { message: 'Could not fetch free models: ' + (e.cause?.code || e.message) } });
  }
}

module.exports = { proxy, models, freeModels };
