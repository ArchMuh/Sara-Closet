'use strict';

/** Keeps only the identifiers a lookup needs; everything else in the request is ignored. */
function sanitizeQuery(body) {
  const o = body && typeof body === 'object' ? body : {};
  const clean = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
  const gtin = typeof o.gtin === 'string' && /^\d{8,14}$/.test(o.gtin) ? o.gtin : null;
  return {
    gtin,
    brand: clean(o.brand, 60),
    styleCode: clean(o.styleCode, 40),
    color: clean(o.color, 40),
    size: clean(o.size, 16),
  };
}

/** Normalises a provider candidate to the app's ProductCandidate shape. */
function candidate(fields) {
  const s = (v, max = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
  const url = s(fields.url, 2000);
  return {
    title: s(fields.title) || '',
    brand: s(fields.brand, 80),
    gtins: Array.isArray(fields.gtins) ? fields.gtins.filter((g) => typeof g === 'string' && /^\d{8,14}$/.test(g)) : [],
    styleCode: s(fields.styleCode, 40),
    color: s(fields.color, 60),
    size: s(fields.size, 20),
    material: s(fields.material, 120),
    category: s(fields.category, 80),
    url: url && /^https:\/\//i.test(url) ? url : null,
    image: (() => {
      const i = s(fields.image, 2000);
      const u = i && i.replace(/^http:\/\//i, 'https://');
      return u && /^https:\/\/\S+$/i.test(u) ? u : null;
    })(),
    price: s(fields.price, 40),
    source: fields.source,
    sourceKind: fields.sourceKind,
  };
}

module.exports = { sanitizeQuery, candidate };
