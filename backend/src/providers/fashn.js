'use strict';

/**
 * FASHN virtual try-on (https://fashn.ai), model "tryon-max": puts ONE product onto the person in a photo,
 * keeping the person, pose and background. Async API: POST /v1/run returns an id; GET /v1/status/{id} is
 * polled until it completes. Images go as data URIs and come back as base64 (return_base64), so nothing
 * is left on FASHN's CDN by us. The API key stays on this server.
 */
const BASE = 'https://api.fashn.ai/v1';
const DEFAULT_MODEL = 'tryon-max';
const DONE = new Set(['completed', 'failed', 'canceled', 'cancelled']);

function dataUri(img) {
  return `data:${img.mimeType};base64,${img.data}`;
}

/** An output entry as { mimeType, data }: a data URI, bare base64, or (fallback) a URL to fetch. */
async function toImage(out, fetchImpl) {
  if (typeof out !== 'string' || !out) return null;
  const m = out.match(/^data:(image\/[a-z+.-]+);base64,(.+)$/s);
  if (m) return { mimeType: m[1] === 'image/jpg' ? 'image/jpeg' : m[1], data: m[2] };
  if (/^https?:\/\//.test(out)) {
    const res = await fetchImpl(out);
    if (!res.ok) throw Object.assign(new Error(`FASHN: result download failed (HTTP ${res.status})`), { status: 502 });
    const buf = Buffer.from(await res.arrayBuffer());
    return { mimeType: sniff(buf), data: buf.toString('base64') };
  }
  const buf = Buffer.from(out, 'base64');
  return buf.length > 100 ? { mimeType: sniff(buf), data: out.replace(/\s/g, '') } : null;
}

function sniff(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  if (buf[0] === 0x52 && buf[1] === 0x49) return 'image/webp';
  return 'image/jpeg';
}

function errorText(e) {
  if (!e) return '';
  if (typeof e === 'string') return e;
  return [e.name, e.message].filter(Boolean).join(': ') || JSON.stringify(e).slice(0, 200);
}

function fashn({ key, model = DEFAULT_MODEL, fetchImpl = fetch, pollMs = 2500, timeoutMs = 110000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now() } = {}) {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` };
  const fail = (msg, status = 502) => Object.assign(new Error(`FASHN: ${msg}`), { status });

  return {
    configured: !!key,
    name: 'fashn',
    /**
     * Dresses the person in `person` in the product in `product`. `prompt` is a short styling note
     * (how to wear it). Resolves to { mimeType, data }.
     */
    async tryOn({ person, product, prompt }) {
      if (!key) throw fail('not configured', 503);
      const inputs = { model_image: dataUri(person), product_image: dataUri(product), return_base64: true };
      if (prompt) inputs.prompt = String(prompt).slice(0, 600);
      const started = now();
      const res = await fetchImpl(`${BASE}/run`, { method: 'POST', headers, body: JSON.stringify({ model_name: model, inputs }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.id) {
        const msg = errorText(json.error) || json.message || `HTTP ${res.status}`;
        throw fail(msg, res.status === 401 || res.status === 403 ? 502 : res.status === 429 ? 429 : 502);
      }
      while (now() - started < timeoutMs) {
        await sleep(pollMs);
        const st = await fetchImpl(`${BASE}/status/${encodeURIComponent(json.id)}`, { headers });
        const s = await st.json().catch(() => ({}));
        if (!st.ok) throw fail(errorText(s.error) || `status HTTP ${st.status}`);
        if (!DONE.has(s.status)) continue;
        if (s.status !== 'completed') throw fail(errorText(s.error) || `run ${s.status}`);
        const img = await toImage(Array.isArray(s.output) ? s.output[0] : null, fetchImpl);
        if (!img) throw fail('no image in the result');
        return img;
      }
      throw fail('timed out', 504);
    },
  };
}

module.exports = { fashn, DEFAULT_MODEL };
