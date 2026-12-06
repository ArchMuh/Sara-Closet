'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const { sanitizeQuery } = require('./validate.js');
const { studioPrompt, tryOnPrompt, selfTryOnPrompt, editTryOnPrompt, analyzeRequest, stylistRequest, fashnStepPrompt, baseModelPrompt, SLOT_WORDS } = require('./prompts.js');

const MAX_BODY = 4 * 1024;
/** Images arrive downscaled (≈1024 px JPEG); Vercel caps request bodies at 4.5 MB. */
const MAX_IMAGE_BODY = 4 * 1024 * 1024;
const MAX_IMAGE_B64 = 1.5 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(json);
}

function readBody(req, max = MAX_BODY) {
  // Hosts such as Vercel may have read the body already.
  if (req.body !== undefined && req.body !== null) {
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if (Buffer.byteLength(raw) > max) return Promise.reject(Object.assign(new Error('body too large'), { status: 413 }));
    return Promise.resolve(raw);
  }
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > max) {
        reject(Object.assign(new Error('body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** One validated input image, or null. */
function imageInput(v) {
  if (!v || typeof v !== 'object') return null;
  const mimeType = IMAGE_TYPES.includes(v.mimeType) ? v.mimeType : null;
  const data = typeof v.data === 'string' && /^[A-Za-z0-9+/=\s]+$/.test(v.data) && v.data.length <= MAX_IMAGE_B64 ? v.data.replace(/\s/g, '') : null;
  return mimeType && data ? { mimeType, data } : null;
}

function sameSecret(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

async function run(provider, q) {
  if (!provider) return { status: 'notConfigured', candidates: [] };
  try {
    return await provider.lookup(q);
  } catch (e) {
    return { status: 'error', candidates: [], error: e.message };
  }
}

/**
 * Lookup service. Providers are injected so they can be swapped or faked in tests.
 * Logs never include request bodies (no user data at rest).
 */
function createLookupHandler({
  barcode,
  feed,
  search,
  image = null,
  tryon = null,
  accessCode = null,
  rateLimitPerMin = 30,
  imageRateLimitPerMin = 8,
  now = () => Date.now(),
  log = () => {},
}) {
  const limiter = (perMin) => {
    const hits = new Map();
    return (ip) => {
      const t = now();
      const recent = (hits.get(ip) || []).filter((x) => t - x < 60000);
      recent.push(t);
      hits.set(ip, recent);
      if (hits.size > 5000) hits.clear();
      return recent.length > perMin;
    };
  };
  const limited = limiter(rateLimitPerMin);
  const imageLimited = limiter(imageRateLimitPerMin);
  const analyzeLimited = limiter(imageRateLimitPerMin * 4);
  // A FASHN look is several steps (one per piece), so it gets more room than one Gemini image.
  const fashnLimited = limiter(imageRateLimitPerMin * 3);
  const clientIp = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || 'unknown';

  /** Shared checks for the paid image routes. Returns the parsed body, or null after replying. */
  async function imageRequest(req, res, limit = imageLimited) {
    if (!image || !image.configured) {
      send(res, 503, { error: 'AI photos are not set up on this server (GEMINI_API_KEY is missing)' });
      return null;
    }
    // The image routes cost money per call, so they can be locked with an access code.
    if (accessCode && !sameSecret(req.headers['x-sara-access'], accessCode)) {
      send(res, 401, { error: 'wrong or missing access code' });
      return null;
    }
    if (limit(clientIp(req))) {
      send(res, 429, { error: 'too many requests, wait a minute' });
      return null;
    }
    try {
      return JSON.parse((await readBody(req, MAX_IMAGE_BODY)) || '{}');
    } catch (e) {
      send(res, e.status === 413 ? 413 : 400, { error: e.status === 413 ? 'images too large' : 'invalid JSON' });
      return null;
    }
  }

  async function generate(res, kind, req) {
    try {
      const out = await image.generate(req);
      log({ event: kind, ok: true });
      return send(res, 200, { image: out });
    } catch (e) {
      log({ event: kind, ok: false, message: e.message });
      return send(res, e.status || 502, { error: e.message });
    }
  }

  return async function handler(req, res) {
    const url = new URL(req.url || '/', 'http://localhost');
    try {
      if (req.method === 'GET' && url.pathname === '/v1/health') {
        return send(res, 200, {
          ok: true,
          providers: {
            barcode: barcode && barcode.configured ? 'ok' : 'notConfigured',
            feed: feed && feed.configured ? 'ok' : 'notConfigured',
            search: search && search.configured ? 'ok' : 'notConfigured',
            image: image && image.configured ? 'ok' : 'notConfigured',
            fashn: tryon && tryon.configured ? 'ok' : 'notConfigured',
          },
          accessCodeRequired: !!accessCode,
        });
      }
      if (req.method === 'POST' && url.pathname === '/v1/lookup') {
        if (limited(clientIp(req))) return send(res, 429, { error: 'rate limited' });
        let body;
        try {
          body = JSON.parse((await readBody(req)) || '{}');
        } catch (e) {
          if (e.status === 413) return send(res, 413, { error: 'body too large' });
          return send(res, 400, { error: 'invalid JSON' });
        }
        const q = sanitizeQuery(body);
        if (!q.gtin && !q.styleCode) return send(res, 400, { error: 'gtin or styleCode required' });
        const [b, f, s] = await Promise.all([run(barcode, q), run(feed, q), run(search, q)]);
        const candidates = [...b.candidates, ...f.candidates, ...s.candidates].filter((c) => c.title && c.source && c.sourceKind);
        log({ event: 'lookup', barcode: b.status, feed: f.status, search: s.status, results: candidates.length });
        return send(res, 200, {
          candidates,
          providers: { barcode: b.status, feed: f.status, search: s.status },
          ...(s.info ? { searchInfo: s.info } : {}),
        });
      }
      if (req.method === 'POST' && url.pathname === '/v1/studio') {
        const body = await imageRequest(req, res);
        if (!body) return undefined;
        const img = imageInput(body.image);
        if (!img) return send(res, 400, { error: 'image required (jpeg, png or webp, base64)' });
        return generate(res, 'studio', { prompt: studioPrompt({ label: body.label, details: body.details, material: body.material }), images: [img], aspectRatio: '2:3' });
      }
      if (req.method === 'POST' && url.pathname === '/v1/analyze') {
        const body = await imageRequest(req, res, analyzeLimited);
        if (!body) return undefined;
        const img = imageInput(body.image);
        if (!img) return send(res, 400, { error: 'image required (jpeg, png or webp, base64)' });
        const { prompt, schema } = analyzeRequest(body.vocab);
        try {
          const out = await image.analyze({ prompt, schema, images: [img] });
          const items = (Array.isArray(out && out.items) ? out.items : []).slice(0, 8);
          log({ event: 'analyze', ok: true, items: items.length });
          return send(res, 200, { items });
        } catch (e) {
          log({ event: 'analyze', ok: false, message: e.message });
          return send(res, e.status || 502, { error: e.message });
        }
      }
      if (req.method === 'POST' && url.pathname === '/v1/stylist') {
        const body = await imageRequest(req, res, analyzeLimited);
        if (!body) return undefined;
        const { prompt, schema, count } = stylistRequest(body);
        if (count < 2) return send(res, 400, { error: 'at least two outfits are needed' });
        try {
          const out = await image.analyze({ prompt, schema, images: [] });
          const ranking = (Array.isArray(out && out.ranking) ? out.ranking : []).slice(0, 20);
          log({ event: 'stylist', ok: true, outfits: count });
          return send(res, 200, { ranking });
        } catch (e) {
          log({ event: 'stylist', ok: false, message: e.message });
          return send(res, e.status || 502, { error: e.message });
        }
      }
      if (req.method === 'POST' && url.pathname === '/v1/tryon/edit') {
        // Change pieces on an existing try-on photo: same person and pose, only the listed pieces change.
        const body = await imageRequest(req, res);
        if (!body) return undefined;
        const base = imageInput(body.base);
        if (!base) return send(res, 400, { error: 'the current photo is required' });
        const face = body.face ? imageInput(body.face) : null;
        const changes = (Array.isArray(body.changes) ? body.changes.slice(0, 6) : [])
          .map((c) => ({ slot: c && SLOT_WORDS[c.slot] ? c.slot : 'accessory', label: c && c.label, from: c && typeof c.from === 'string' ? c.from : null, under: c && typeof c.under === 'string' ? c.under : null, over: c && typeof c.over === 'string' ? c.over : null, image: imageInput(c && c.image) }))
          .filter((c) => c.image);
        const removes = (Array.isArray(body.removes) ? body.removes.slice(0, 6) : []).map((r) => ({ slot: r && SLOT_WORDS[r.slot] ? r.slot : 'accessory', label: r && r.label }));
        if (!changes.length && !removes.length) return send(res, 400, { error: 'nothing to change' });
        const images = [base, ...(face ? [face] : []), ...changes.map((c) => c.image)];
        return generate(res, 'tryon', { prompt: editTryOnPrompt({ changes, removes, hasFace: !!face }), images, aspectRatio: '2:3', keepIdentity: true });
      }
      if (req.method === 'POST' && url.pathname === '/v1/tryon/fashn') {
        // One FASHN step: put ONE piece on the person in the photo (the app dresses a look piece by piece).
        if (!tryon || !tryon.configured) return send(res, 503, { error: 'FASHN is not set up on this server (FASHN_API_KEY is missing)' });
        const body = await imageRequest(req, res, fashnLimited);
        if (!body) return undefined;
        const person = imageInput(body.person);
        const product = imageInput(body.product);
        if (!person || !product) return send(res, 400, { error: 'a person photo and a product photo are required' });
        const slot = SLOT_WORDS[body.slot] ? body.slot : 'accessory';
        const prompt = fashnStepPrompt({ slot, label: body.label, under: typeof body.under === 'string' ? body.under : null, over: typeof body.over === 'string' ? body.over : null });
        try {
          const out = await tryon.tryOn({ person, product, prompt });
          log({ event: 'fashn', ok: true });
          return send(res, 200, { image: out });
        } catch (e) {
          log({ event: 'fashn', ok: false, message: e.message });
          return send(res, e.status || 502, { error: e.message });
        }
      }
      if (req.method === 'POST' && url.pathname === '/v1/tryon/base') {
        // A plain base model for FASHN "On a model"; the app keeps it and reuses it for every look.
        const body = await imageRequest(req, res);
        if (!body) return undefined;
        const person = ['woman', 'man', 'neutral'].includes(body.person) ? body.person : 'woman';
        return generate(res, 'tryonBase', { prompt: baseModelPrompt({ person, body: body.body }), images: [], aspectRatio: '2:3', keepIdentity: true });
      }
      if (req.method === 'POST' && url.pathname === '/v1/tryon') {
        const body = await imageRequest(req, res);
        if (!body) return undefined;
        const raw = Array.isArray(body.items) ? body.items.slice(0, 8) : [];
        const items = raw
          .map((it) => ({ slot: it && SLOT_WORDS[it.slot] ? it.slot : 'accessory', label: it && it.label, image: imageInput(it && it.image) }))
          .filter((it) => it.image);
        if (!items.length) return send(res, 400, { error: 'at least one item image required' });
        // "On me": up to 3 photos of the user themselves, sent first so the prompt can refer to them.
        const self = (Array.isArray(body.self) ? body.self.slice(0, 3) : []).map(imageInput).filter(Boolean);
        if (body.person === 'me') {
          if (!self.length) return send(res, 400, { error: 'at least one photo of yourself required' });
          const images = [...self, ...items.map((it) => it.image)];
          return generate(res, 'tryon', { prompt: selfTryOnPrompt({ items, selfCount: self.length, hasFace: body.selfFace === true, body: body.body, hair: body.hair }), images, aspectRatio: '2:3', keepIdentity: true });
        }
        const person = ['woman', 'man', 'neutral'].includes(body.person) ? body.person : 'woman';
        // The higher-fidelity model: the lite one drops or invents details (bag hardware, handles) in full-body shots.
        return generate(res, 'tryon', { prompt: tryOnPrompt({ items, person, body: body.body, hair: body.hair }), images: items.map((it) => it.image), aspectRatio: '2:3', keepIdentity: true });
      }
      return send(res, 404, { error: 'not found' });
    } catch (e) {
      log({ event: 'error', message: e.message });
      return send(res, 500, { error: 'internal error' });
    }
  };
}

function createServer(deps) {
  return http.createServer(createLookupHandler(deps));
}

module.exports = { createServer, createLookupHandler };
