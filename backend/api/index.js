'use strict';
// Vercel entry point: /v1/* is rewritten here (see vercel.json) and handled by the same code as the
// plain Node server. The original path travels in ?__p= in case the host reports the rewritten URL.
const { createLookupHandler } = require('../src/server.js');
const { depsFromEnv } = require('../src/config.js');

const handler = createLookupHandler(depsFromEnv());

module.exports = (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (!url.pathname.startsWith('/v1/')) {
    const p = url.searchParams.get('__p');
    if (p && p.startsWith('/v1/')) req.url = p;
  }
  return handler(req, res);
};
