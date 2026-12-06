'use strict';
const { candidate } = require('../validate.js');

/**
 * Style-code web search through Gemini with Google Search grounding, using the server's Gemini key.
 * Used when Google Custom Search keys are not set. Only brand + style code (+ colour) are sent, never a
 * photo. This server never opens shop pages itself: Google searches, and Gemini reads the results.
 *
 * Gemini writes its answer as JSON, but a link it writes is only kept when its website is one of the
 * pages Google actually returned (the grounding sources), so a made-up link is dropped. Results are
 * web pages, so the app never treats them as an exact match.
 */
const DEFAULT_MODEL = 'gemini-3.1-flash-lite';
/** Tried in order when the default doesn't actually search (see lookup). */
const FALLBACK_MODELS = ['gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-3.5-flash-lite'];
/** "7844/577/681": the article-number format Inditex brands (Zara, Stradivarius, Bershka…) print. */
const INDITEX_CODE = /^\d{4}\/\d{3}(\/\d{3})?$/;

function host(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** Same site: "zara.com" matches "www.zara.com" and "zara.com/ae/en/…". */
function sameSite(a, b) {
  return !!a && !!b && (a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`));
}

/** Reads the first JSON array in the text (Gemini sometimes wraps it in ``` fences). */
function parseItems(text) {
  const m = String(text || '').match(/\[[\s\S]*\]/);
  if (!m) return [];
  try {
    const arr = JSON.parse(m[0]);
    return Array.isArray(arr) ? arr.filter((x) => x && typeof x === 'object') : [];
  } catch {
    return [];
  }
}

function buildPrompt(q) {
  const code = q.styleCode;
  const who = q.brand
    ? `by the brand "${q.brand}"`
    : INDITEX_CODE.test(code)
      ? '(brand not given; this code format is used by Inditex brands such as Zara, Stradivarius, Bershka, Pull&Bear, Massimo Dutti and Oysho)'
      : '(brand not given)';
  return [
    `Search the web for the clothing product with the style code / article number "${code}" ${who}.`,
    q.color ? `Its colour may be "${q.color}".` : '',
    'Only list product pages that show this exact code. If you find none, answer [].',
    'Answer with only a JSON array (at most 5 items), no other text. Each item:',
    '{"title": product name as the page shows it, "brand": brand, "url": the product page link, "price": price with currency as shown or null,',
    ' "color": colour name or null, "material": main fabric or null, "category": e.g. "shirt", "jeans" or null}',
  ]
    .filter(Boolean)
    .join('\n');
}

function geminiSearch({ key, model = DEFAULT_MODEL, fetchImpl = fetch, timeoutMs = 20000 } = {}) {
  const configured = !!key;
  let preferred = null;
  let noneSearch = false;
  return {
    id: 'geminiSearch',
    kind: 'search',
    configured,
    async lookup(q) {
      if (!configured) return { status: 'notConfigured', candidates: [] };
      const code = (q.styleCode || '').trim();
      // A short code alone is too vague to search; a shop article number like 7844/577/681 is not.
      if (!code || (!q.brand && !INDITEX_CODE.test(code) && code.replace(/[^a-z0-9]/gi, '').length < 6)) {
        return { status: 'skipped', candidates: [] };
      }
      // Not every model really searches: the lite one answers from memory and ignores the search tool.
      // Try models in order, keep the first answer that Google Search grounded, and remember that model.
      const tried = [];
      const errors = [];
      let json = null;
      let used = null;
      // After one full round with no model searching, only the default is asked (keeps lookups fast and cheap).
      for (const m of noneSearch ? [model] : [...new Set([preferred || model, model, ...FALLBACK_MODELS])]) {
        tried.push(m);
        const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: buildPrompt({ ...q, styleCode: code }) }] }],
            tools: [{ google_search: {} }],
            generationConfig: { temperature: 0 },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          // Unknown or retired model name: try the next one. Anything else is a real error.
          if (res.status === 404 || res.status === 400) {
            errors.push(`${m}: ${res.status} ${String((body && body.error && body.error.message) || '').slice(0, 120)}`);
            continue;
          }
          throw new Error(`Search HTTP ${res.status}${body && body.error && body.error.message ? `: ${body.error.message}` : ''}`);
        }
        json = body;
        used = m;
        if ((((body.candidates || [])[0] || {}).groundingMetadata || {}).groundingChunks) {
          preferred = m;
          break;
        }
      }
      if (!json) throw new Error(`Search: no usable model (${tried.join(', ')})`);
      if (!preferred && tried.length > 1) noneSearch = true;
      const cand = (json.candidates || [])[0] || {};
      const text = ((cand.content || {}).parts || []).map((p) => p.text || '').join('');
      // Websites Google really returned. Chunk titles are the site name ("zara.com"); the uri is a redirect.
      const chunks = ((cand.groundingMetadata || {}).groundingChunks || []).map((c) => c && c.web).filter(Boolean);
      const sites = chunks.map((w) => (typeof w.title === 'string' ? w.title.toLowerCase().replace(/^www\./, '') : null)).filter(Boolean);
      const seen = new Set();
      const candidates = [];
      for (const it of parseItems(text)) {
        const h = typeof it.url === 'string' ? host(it.url) : null;
        if (!h || !sites.some((s) => sameSite(h, s)) || seen.has(it.url)) continue;
        seen.add(it.url);
        const c = candidate({
          title: it.title,
          brand: it.brand || q.brand,
          url: it.url,
          price: it.price,
          color: it.color,
          material: it.material,
          category: it.category,
          source: h,
          sourceKind: 'webSearch',
        });
        if (c.title && c.url) candidates.push(c);
        if (candidates.length >= 5) break;
      }
      // Counts only (no content): how many items Gemini listed, how many sources Google returned, how many were kept.
      return { status: 'ok', candidates, info: { listed: parseItems(text).length, sources: sites.length, kept: candidates.length, grounded: !!cand.groundingMetadata, queries: ((cand.groundingMetadata || {}).webSearchQueries || []).length, model: used, tried, errors } };
    },
  };
}

/** Google Custom Search when its keys are set, otherwise Gemini's Google Search. */
function pickSearch(cse, gem) {
  return cse && cse.configured ? cse : gem;
}

module.exports = { geminiSearch, pickSearch, parseItems, INDITEX_CODE };
