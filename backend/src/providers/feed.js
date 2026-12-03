'use strict';
const fs = require('node:fs');
const { candidate } = require('../validate.js');

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Authorised retailer / brand product feed: a JSON array you are licensed to use, e.g. exported from a
 * retailer's affiliate product feed. Each row: { title, brand, gtin | gtins, styleCode, color, size, material, url, retailer }.
 */
function retailerFeed({ file, rows } = {}) {
  let data = rows || null;
  if (!data && file) {
    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      throw new Error(`Could not read RETAILER_FEED_FILE: ${e.message}`);
    }
  }
  const configured = Array.isArray(data) && data.length > 0;
  return {
    id: 'retailerFeed',
    kind: 'feed',
    configured,
    async lookup(q) {
      if (!configured) return { status: 'notConfigured', candidates: [] };
      const out = [];
      for (const r of data) {
        const gtins = [].concat(r.gtins || [], r.gtin || []).map(String);
        const gtinHit = q.gtin && gtins.some((g) => g.replace(/^0+/, '') === q.gtin.replace(/^0+/, ''));
        const codeHit = q.styleCode && norm(r.styleCode) === norm(q.styleCode) && (!q.brand || norm(r.brand).includes(norm(q.brand)) || norm(q.brand).includes(norm(r.brand)));
        if (gtinHit || codeHit) {
          out.push(
            candidate({ ...r, gtins, source: r.retailer ? `${r.retailer} feed` : 'Retailer feed', sourceKind: 'retailerFeed' }),
          );
        }
        if (out.length >= 5) break;
      }
      return { status: 'ok', candidates: out };
    },
  };
}

module.exports = { retailerFeed };
