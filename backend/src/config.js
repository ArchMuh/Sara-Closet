'use strict';
const { upcItemDb } = require('./providers/upcitemdb.js');
const { retailerFeed } = require('./providers/feed.js');
const { googleCse } = require('./providers/search.js');
const { geminiSearch, pickSearch } = require('./providers/geminiSearch.js');
const { gemini } = require('./providers/gemini.js');
const { fashn } = require('./providers/fashn.js');

/** Builds the server's dependencies from environment variables (shared by Node and Vercel entry points). */
function depsFromEnv(env = process.env) {
  return {
    barcode: upcItemDb({ key: env.UPCITEMDB_KEY || null, keyType: env.UPCITEMDB_KEY_TYPE || '3scale' }),
    feed: retailerFeed({ file: env.RETAILER_FEED_FILE || null }),
    // Google Custom Search if its keys are set, else Gemini's built-in Google Search (same Gemini key).
    search: pickSearch(
      googleCse({ key: env.GOOGLE_CSE_KEY || null, cx: env.GOOGLE_CSE_ID || null }),
      geminiSearch({ key: env.SEARCH_WITH_GEMINI === 'off' ? null : env.GEMINI_API_KEY || null, model: env.GEMINI_SEARCH_MODEL || undefined }),
    ),
    image: gemini({ key: env.GEMINI_API_KEY || null, model: env.GEMINI_IMAGE_MODEL || undefined, textModel: env.GEMINI_TEXT_MODEL || undefined, identityModel: env.GEMINI_IDENTITY_MODEL || undefined }),
    tryon: fashn({ key: env.FASHN_API_KEY || null, model: env.FASHN_MODEL || undefined }),
    accessCode: env.SARA_ACCESS_CODE || null,
    rateLimitPerMin: Number(env.RATE_LIMIT_PER_MIN || 30),
    imageRateLimitPerMin: Number(env.IMAGE_RATE_LIMIT_PER_MIN || 8),
    log: (o) => console.log(JSON.stringify({ t: new Date().toISOString(), ...o })),
  };
}

module.exports = { depsFromEnv };
