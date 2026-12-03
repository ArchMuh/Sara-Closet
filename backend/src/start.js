'use strict';
const { createServer } = require('./server.js');
const { depsFromEnv } = require('./config.js');

const server = createServer(depsFromEnv());
const port = Number(process.env.PORT || 8787);
server.listen(port, () => console.log(`Sara server listening on :${port}`));
