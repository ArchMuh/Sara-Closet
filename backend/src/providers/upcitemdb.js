'use strict';
const { candidate } = require('../validate.js');

/**
 * UPCitemdb barcode lookup. https://www.upcitemdb.com/api/explorer
 * With a key: paid endpoint. Without: the public trial endpoint (low daily limit) — fine for testing only.
 */
function upcItemDb({ key, keyType = '3scale', fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  return {
    id: 'upcitemdb',
    kind: 'barcode',
    configured: true,
    async lookup(q) {
      if (!q.gtin) return { status: 'skipped', candidates: [] };
      const base = key ? 'https://api.upcitemdb.com/prod/v1/lookup' : 'https://api.upcitemdb.com/prod/trial/lookup';
      const headers = { Accept: 'application/json' };
      if (key) {
        headers.user_key = key;
        headers.key_type = keyType;
      }
      const res = await fetchImpl(`${base}?upc=${encodeURIComponent(q.gtin)}`, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (res.status === 404) return { status: 'ok', candidates: [] };
      if (!res.ok) throw new Error(`UPCitemdb HTTP ${res.status}`);
      const json = await res.json();
      const items = Array.isArray(json.items) ? json.items : [];
      return {
        status: 'ok',
        candidates: items.slice(0, 5).map((it) =>
          candidate({
            title: it.title,
            brand: it.brand,
            gtins: [it.ean, it.upc, it.gtin].filter(Boolean).map(String),
            styleCode: it.model || null,
            color: it.color,
            size: it.size,
            category: it.category,
            url: Array.isArray(it.offers) && it.offers[0] && it.offers[0].link ? it.offers[0].link : null,
            image: Array.isArray(it.images) ? it.images.find((x) => typeof x === 'string') : null,
            price: price(it),
            source: 'UPCitemdb',
            sourceKind: 'barcodeDatabase',
          }),
        ),
      };
    },
  };
}

function price(it) {
  const offers = Array.isArray(it.offers) ? it.offers : [];
  const o = offers.find((x) => x && typeof x.price === 'number' && x.price > 0);
  if (o) return `${o.price.toFixed(2)} ${o.currency || 'USD'}`;
  return typeof it.lowest_recorded_price === 'number' && it.lowest_recorded_price > 0 ? `${it.lowest_recorded_price.toFixed(2)} ${it.currency || 'USD'}` : null;
}

module.exports = { upcItemDb };
