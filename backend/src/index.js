'use strict';
const { createServer } = require('./server');
const { depsFromEnv } = require('./config');

const server = createServer(depsFromEnv());
const port = Number(process.env.PORT || 8787);
server.listen(port, () => console.log(`Sara server listening on :${port}`));
