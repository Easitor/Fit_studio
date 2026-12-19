'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { migrate, matches } = require('../account-server');
const { OpenAIProvider } = require('../openai-provider');

module.exports = async origin => {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE fit_accounts(id TEXT, document TEXT); INSERT INTO fit_accounts VALUES ('sample','{}')");
  migrate(db);
  migrate(db);
  const old = db.prepare('SELECT * FROM fit_accounts').get();
  assert.equal(old.document, '{}');
  assert.equal(old.sessions, '[]');
  assert.equal(old.auth_version, 0);
  db.close();
  const salt = 'a'.repeat(32) + ':';
  for (const malformed of [null, 'invalid', salt + '0'.repeat(126), salt + 'x'.repeat(128), salt + '0'.repeat(130)]) {
    assert.equal(await matches(randomUUID(), malformed), false);
  }
  const original = global.fetch;
  try {
    const provider = new OpenAIProvider({ baseUrl: 'https://provider.invalid' });
    for (const choices of [[], [{}], [{ message: { content: '  ' } }], [{ message: { content: [] } }]]) {
      global.fetch = async () => Response.json({ choices });
      await assert.rejects(provider.propose({ messages: [] }), /no message content/);
    }
  } finally { global.fetch = original; }
  console.log('PASS repeatable SQLite migration, malformed hash and empty model content');

  const email = 'lifecycle@example.invalid';
  const password = randomUUID(), fresh = randomUUID();
  const post = async (action, body, status = 200, cookie = '') => {
    const response = await fetch(origin + '/api/account/' + action, {
      method: 'POST', body: JSON.stringify(body), headers: { cookie, 'Content-Type': 'application/json' }
    });
    assert.equal(response.status, status, action + ' status ' + response.status);
    if (status === 429) {
      const delay = Number(response.headers.get('retry-after'));
      assert.ok(Number.isInteger(delay) && delay > 0 && delay <= 300);
    }
    return { data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
  async function check(cookie, status) {
    const response = await fetch(origin + '/api/account/data', { headers: { cookie } });
    assert.equal(response.status, status);
    await response.text();
  }
  const first = await post('register', { email, password });
  const second = await post('login', { email, password });
  const accountId = first.data.id;
  const body = { accountId, password };
  await post('logout', {}, 200, first.cookie);
  await check(first.cookie, 401);
  await check(second.cookie, 200);
  const other = await post('login', { email, password });
  await post('revoke', body, 200, second.cookie);
  await check(other.cookie, 401);
  await check(second.cookie, 401);
  console.log('PASS individual logout and all-device revocation');

  const third = await post('login', { email, password });
  const issue = async () => (await post('recovery', body, 200, third.cookie)).data.recoveryCode;
  const previous = await issue(), recoveryCode = await issue();
  assert.ok(recoveryCode && previous !== recoveryCode);
  await post('reset', { email, recoveryCode: previous, password: fresh }, 401);
  await post('reset', { email, recoveryCode, password: fresh });
  await check(third.cookie, 401);
  await post('reset', { email, recoveryCode, password }, 401);
  await post('login', { email, password }, 401);
  const reset = await post('login', { email, password: fresh });
  await post('password', { accountId, password: fresh, newPassword: password }, 200, reset.cookie);
  await check(reset.cookie, 401);
  const current = await post('login', { email, password });
  await post('delete', body, 400, current.cookie);
  await post('delete', { ...body, confirm: 'DELETE' }, 200, current.cookie);
  await check(current.cookie, 401);
  await post('login', { email, password }, 401);
  console.log('PASS recovery rotation, single-use reset, password change and confirmed account deletion');

  const missing = { email: 'limit@example.invalid', password, recoveryCode: randomUUID() };
  for (let i = 0; i < 12; i++) await post('reset', missing, 401);
  await post('reset', missing, 429);
  console.log('PASS account rate limit and Retry-After');
};

// Exercise the HTTP handlers with the isolated PostgREST row from spaces.cjs.
module.exports.checkStoredAuth = async (row, auth, credentials, cookie) => {
  const body = { accountId: row.id, password: credentials.password };
  const sessions = JSON.parse(row.sessions);
  for (const bad of ['not-json', '{}', 'null', '[null]', undefined]) {
    row.sessions = bad;
    await auth('recovery', body, cookie, 401);
  }
  row.sessions = JSON.stringify([...sessions, null, { sid: randomUUID(), until: 1 }]);
  const recovery = await auth('recovery', body, cookie);
  assert.deepEqual(JSON.parse(row.sessions), sessions);
  const hash = row.recovery_hash;
  for (const bad of [null, 123, 'f'.repeat(62), 'g'.repeat(64), hash + '00']) {
    row.recovery_hash = bad;
    await auth('reset', { ...credentials, recoveryCode: recovery.data.recoveryCode }, '', 401);
  }
  row.recovery_hash = hash;
  console.log('PASS invalid sessions and recovery hashes return 401, expired sessions removed');
  return recovery;
};
