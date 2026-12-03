'use strict';
const { createServer } = require('./server');
const { upcItemDb } = require('./providers/upcitemdb');
const { retailerFeed } = require('./providers/feed');
const { googleCse } = require('./providers/search');

const env = process.env;
const server = createServer({
  barcode: upcItemDb({ key: env.UPCITEMDB_KEY || null, keyType: env.UPCITEMDB_KEY_TYPE || '3scale' }),
  feed: retailerFeed({ file: env.RETAILER_FEED_FILE || null }),
  search: googleCse({ key: env.GOOGLE_CSE_KEY || null, cx: env.GOOGLE_CSE_ID || null }),
  rateLimitPerMin: Number(env.RATE_LIMIT_PER_MIN || 30),
  log: (o) => console.log(JSON.stringify({ t: new Date().toISOString(), ...o })),
});

const port = Number(env.PORT || 8787);
server.listen(port, () => console.log(`Sara lookup server listening on :${port}`));
