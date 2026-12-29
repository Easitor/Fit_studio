'use strict';

const { randomBytes } = require('node:crypto');
process.chdir(require('node:path').join(__dirname, '..'));

// Test-only configuration. No inherited database, AI or deployment settings.
for (const key of Object.keys(process.env)) {
  if (/^(FIT_|OPENAI_|SUPABASE_|SYNC_SECRET|HOST$|PORT$)/i.test(key)) delete process.env[key];
}
const random = () => randomBytes(32).toString('hex');
Object.assign(process.env, {
  FIT_ACCOUNT_FILE: ':memory:', FIT_AUTH_SECRET: random(), OPENAI_API_KEY: random(),
  FIT_AI_MAX_CALLS_24H: '2', FIT_AI_BASE_URL: 'https://provider.invalid/v1'
});

const server = require('../server');
server.listen(0, '127.0.0.1', async () => {
  process.env.TEST_ORIGIN = 'http://127.0.0.1:' + server.address().port;
  try {
    await require('./verify.cjs');
    await require('./offline.cjs');
    require('./domain.cjs');
    require('./retention.cjs')();
    require('./export-sets.cjs')();
    await require('./maintenance.cjs')();
    await require('./sync.cjs')();
    await require('./api.cjs')(process.env.TEST_ORIGIN);
    await require('./accounts.cjs')(process.env.TEST_ORIGIN);
    await require('./spaces.cjs')(random);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
