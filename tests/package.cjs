'use strict';

// Run against an extracted server archive, independently of the source tree.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');

async function main() {
  const root = fs.realpathSync(process.argv[2]);
  assert.notEqual(root, fs.realpathSync(path.join(__dirname, '..')), 'Provide the extracted server directory');
  process.chdir(root);
  for (const key of Object.keys(process.env)) {
    if (/^(FIT_|OPENAI_|SUPABASE_|SYNC_SECRET|WEBSITE_|HOST$|PORT$)/i.test(key)) delete process.env[key];
  }
  const server = require(path.join(root, 'server.js'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const get = name => fetch(base + '/' + name, {redirect:'error', signal:AbortSignal.timeout(5000)});
    const ping = await get('api/ping');
    assert.equal(ping.status,200);
    assert.deepEqual(await ping.json(), {ok:true, cloud:false, sync:3, accounts:false, ai:false});
    const assets = ['index.html','manifest.json','sw.js'];
    for (const directory of ['js','css','icons']) {
      for (const name of fs.readdirSync(directory)) assets.push(directory + '/' + name);
    }
    for (const asset of assets) {
      const response = await get(asset === 'index.html' ? '' : asset);
      assert.equal(response.status,200,asset);
      const bytes = Buffer.from(await response.arrayBuffer());
      assert.ok(bytes.length && bytes.equals(fs.readFileSync(asset)),asset);
    }
    console.log('PASS standalone server with optional services disabled and', assets.length, 'web assets');
  } finally {
    server.close();
  }
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
