'use strict';
const { candidate } = require('../validate.js');

/**
 * Google Programmable Search Engine (Custom Search JSON API). Results are web pages, so the app
 * never treats them as an exact match. Only brand + style code (+ colour) are sent — never a photo.
 * Check Google's current terms/availability for this API before relying on it.
 */
function googleCse({ key, cx, fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  const configured = !!(key && cx);
  return {
    id: 'googleCse',
    kind: 'search',
    configured,
    async lookup(q) {
      if (!configured) return { status: 'notConfigured', candidates: [] };
      if (!q.styleCode || !q.brand) return { status: 'skipped', candidates: [] };
      const query = [q.brand, q.styleCode, q.color].filter(Boolean).join(' ');
      const url = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(key)}&cx=${encodeURIComponent(cx)}&num=5&q=${encodeURIComponent(query)}`;
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`Search HTTP ${res.status}`);
      const json = await res.json();
      const items = Array.isArray(json.items) ? json.items : [];
      return {
        status: 'ok',
        candidates: items.map((it) => {
          let host = 'Web search';
          try {
            host = new URL(it.link).hostname.replace(/^www\./, '');
          } catch {
            /* keep default */
          }
          return candidate({ title: it.title, url: it.link, source: host, sourceKind: 'webSearch' });
        }),
      };
    },
  };
}

module.exports = { googleCse };
