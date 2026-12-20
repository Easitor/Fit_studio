'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');

module.exports = async random => {
  // Reload the HTTP entry with isolated mock PostgREST settings.
  delete process.env.FIT_ACCOUNT_FILE;
  delete process.env.OPENAI_API_KEY;
  Object.assign(process.env, {
    SUPABASE_URL: 'https://database.invalid', FIT_SUPABASE_SECRET_KEY: 'sb_secret_' + random(),
    SYNC_SECRET: random(), FIT_AI_API_KEY: random(), FIT_AI_BASE_URL: 'https://provider.invalid/v1'
  });
  for (const name of ['server', 'config', 'account-server', 'advisor-server']) {
    delete require.cache[require.resolve('../' + name)];
  }
  const server = require('../server');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const http = global.fetch;
  const tables = { spaces: [], profiles: [], fit_accounts: [] };
  global.fetch = async (url, options) => {
    const parsed = new URL(url);
    if (parsed.origin === 'https://provider.invalid') {
      assert.equal(parsed.pathname, '/v1/chat/completions');
      assert.equal(options.headers.Authorization, 'Bearer ' + process.env.FIT_AI_API_KEY);
      assert.equal(options.headers.apikey, undefined);
      return Response.json({ choices: [{ message: { content: JSON.stringify({ reply: 'ok', changes: [] }) } }] });
    }
    assert.equal(parsed.origin, 'https://database.invalid');
    assert.equal(options.headers.apikey, process.env.FIT_SUPABASE_SECRET_KEY);
    assert.equal(options.headers.Authorization, undefined);
    const table = parsed.pathname.split('/').at(-1);
    const rows = tables[table];
    if (table === 'fit_accounts') {
      const selected = rows.filter(row => ['id','email','auth_version','revision'].every(key =>
        !parsed.searchParams.has(key) || parsed.searchParams.get(key) === 'eq.' + row[key]));
      if (options.method === 'POST') {
        const account = { ...JSON.parse(options.body), sessions: '[]', auth_version: 0, revision: 0, recovery_hash: null, document: {} };
        rows.push(account);
        return Response.json([account]);
      }
      if (options.method === 'PATCH') selected.forEach(row => Object.assign(row, JSON.parse(options.body)));
      if (options.method === 'DELETE') selected.forEach(row => rows.splice(rows.indexOf(row), 1));
      return Response.json(selected);
    }
    if (options.method === 'GET') {
      const key = table === 'spaces' ? 'code' : 'space_code';
      return Response.json(rows.filter(row => 'eq.' + row[key] === parsed.searchParams.get(key)));
    }
    if (options.method === 'POST') rows.push(JSON.parse(options.body));
    else if (options.method === 'DELETE') rows.length = 0;
    else throw new Error('Unexpected operation');
    return new Response(null, { status: 204 });
  };
  async function call(path, method, body, device, status = 200) {
    const res = await http('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method, headers: { 'Content-Type': 'application/json', ...(device ?
        { 'x-sync-device': device.deviceId, 'x-sync-token': device.token } : {}) },
      body: JSON.stringify(body)
    });
    assert.equal(res.status, status);
    return res.json();
  }
  try {
    const auth = async (action, body, cookie = '', status = 200) => {
      const response = await http('http://127.0.0.1:' + server.address().port + '/api/account/' + action, {
        method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(body)
      });
      assert.equal(response.status, status);
      return { data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
    };
    const original = { email: 'account@example.invalid', password: random() };
    const { data, cookie } = await auth('register', original);
    const body = { accountId: data.id, password: original.password };
    const second = await auth('login', original);
    const origin = 'http://127.0.0.1:' + server.address().port;
    const ping = await (await http(origin + '/api/ping')).json();
    assert.deepEqual(ping, { ok: true, cloud: true, sync: 3, accounts: true, ai: true });
    const document = { fitstudio_v1: { logs: [] } };
    const write = await http(origin + '/api/account/data', {
      method: 'PUT', headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ accountId: data.id, revision: 0, document })
    });
    assert.equal(write.status, 200);
    const synced = await http(origin + '/api/account/data', { headers: { cookie: second.cookie } });
    assert.deepEqual((await synced.json()).document, document);
    const advisor = await http(origin + '/api/plan-advisor', {
      method: 'POST', headers: { 'Content-Type': 'application/json', cookie: second.cookie },
      body: JSON.stringify({ consent: true, messages: [{ role: 'user', content: '调整计划' }],
        context: { days: Array.from({ length: 7 }, () => ({})), scope: 'week' } })
    });
    assert.equal(advisor.status, 200);
    assert.equal((await advisor.json()).reply, 'ok');
    console.log('PASS hosted configuration, two-session sync and separate Supabase and AI credentials (mock)');
    const recovery = await require('./accounts.cjs').checkStoredAuth(tables.fit_accounts[0], auth, original, cookie);
    const hash = tables.fit_accounts[0].password_hash;
    for (const invalid of ['bad-format', hash.slice(0, -2), hash + '00']) {
      tables.fit_accounts[0].password_hash = invalid;
      await auth('login', original, '', 401);
    }
    const updated = { ...original, password: random() };
    await auth('reset', { ...updated, recoveryCode: recovery.data.recoveryCode });
    const login = await auth('login', updated);
    await auth('delete', { ...body, password: updated.password, confirm: 'DELETE' }, login.cookie);
    assert.equal(tables.fit_accounts.length, 0);
    console.log('PASS account migration contract, invalid hash 401, reset and deletion (mock PostgREST)');
    const owner = await call('spaces', 'POST', { deviceSeed: random().slice(0, 32), nickname: 'A' });
    const member = await call('join', 'POST', { deviceSeed: random().slice(0, 32), code: owner.code });
    assert.equal(member.role, 'member');
    const space = 'spaces/' + owner.code;
    const profiles = space + '/profiles';
    await call(profiles + '/' + member.deviceId + '~me', 'PUT', { data: { logs: [] } }, member);
    await call(profiles + '/' + owner.deviceId + '~me', 'PUT', { data: {} }, member, 403);
    await call(space, 'DELETE', undefined, member, 403);
    console.log('PASS member cannot write owner profile or close space');
    await call(profiles + '/' + member.deviceId + '~me', 'PUT', { data: { logs: [null] } }, member, 400);
    const list = await call(profiles, 'GET', undefined, owner);
    assert.deepEqual(list.profiles[0].data, { logs: [] });
    await call(space, 'DELETE', undefined, owner);
    assert.equal(tables.spaces.length, 0);
    console.log('PASS space create, join, write, read and close (mock PostgREST)');
  } finally {
    global.fetch = http;
    server.close();
  }
};
