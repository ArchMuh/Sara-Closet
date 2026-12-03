'use strict';
const http = require('node:http');
const { sanitizeQuery } = require('./validate');

const MAX_BODY = 4 * 1024;

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(json);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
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
function createLookupHandler({ barcode, feed, search, rateLimitPerMin = 30, now = () => Date.now(), log = () => {} }) {
  const hits = new Map();
  const limited = (ip) => {
    const t = now();
    const recent = (hits.get(ip) || []).filter((x) => t - x < 60000);
    recent.push(t);
    hits.set(ip, recent);
    if (hits.size > 5000) hits.clear();
    return recent.length > rateLimitPerMin;
  };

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
          },
        });
      }
      if (req.method === 'POST' && url.pathname === '/v1/lookup') {
        const ip = (req.socket && req.socket.remoteAddress) || 'unknown';
        if (limited(ip)) return send(res, 429, { error: 'rate limited' });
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
        });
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
