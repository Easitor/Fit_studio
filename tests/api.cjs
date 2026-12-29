'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

module.exports = async origin => {
  const http = global.fetch;
  let calls = 0;
  global.fetch = async (url, options) => {
    assert.equal(url, 'https://provider.invalid/v1/chat/completions');
    const body = JSON.parse(options.body);
    assert.equal(body.messages.at(-1).content, '调整周计划');
    assert.equal(body.model, 'gpt-4.1-mini');
    calls++;
    if (calls === 2) return Response.json({ choices: [{ message: { content: '   ' } }] });
    const content = JSON.stringify({ reply: '请选择日期', changes: [] });
    return Response.json({ choices: [{ message: { content } }] });
  };
  let cookie = '';
  async function request(path, method, value, status) {
    const res = await http(origin + '/api/' + path, {
      method, headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(value)
    });
    assert.equal(res.status, status, path + ' returned ' + res.status);
    if (status === 429) assert.ok(Number(res.headers.get('retry-after')) > 0);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    return res.json();
  }
  try {
    const home = await http(origin + '/', { method: 'HEAD' });
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-security-policy'), /script-src 'self'/);
    assert.equal((await http(origin + '/README.md', { method: 'HEAD' })).status, 404);
    const credentials = { email: 'qa@example.invalid', password: randomUUID() };
    const ping = await request('ping', 'GET', undefined, 200);
    assert.ok(ping.accounts && ping.ai && !ping.cloud);
    await request('account/data', 'GET', undefined, 401);
    await request('plan-advisor', 'POST', {}, 401);
    await request('account/register', 'POST', {}, 400);
    const user = await request('account/register', 'POST', credentials, 200);
    assert.equal(user.revision, 0);
    assert.equal(user.password_hash, undefined);
    await request('account/register', 'POST', credentials, 409);
    await request('account/logout', 'POST', {}, 200);
    await request('account/data', 'GET', undefined, 401);
    await request('account/login', 'POST', { ...credentials, password: randomUUID() }, 401);
    const login = await request('account/login', 'POST', credentials, 200);
    assert.equal(login.id, user.id);
    const record = { accountId: user.id, revision: 0, document: { fitstudio_v1: { logs: [{ d: '2026-02-01', id: 'bb-row', r: 9 }] } } };
    await request('account/data', 'PUT', { ...record, revision: -1 }, 400);
    await request('account/data', 'PUT', { ...record, document: { fitstudio_v1: { logs: [{ r: 9 }] } } }, 400);
    await request('account/data', 'PUT', { ...record, document: { fitstudio_v1: { planData: {} } } }, 400);
    await request('account/data', 'PUT', record, 200);
    await request('account/data', 'PUT', record, 409);
    const {syncLimit, syncCapacity} = require('../js/backup');
    assert.equal(syncLimit,4_000_000);
    const sized = {...record, label:'测🏀'};
    sized.label += 'x'.repeat(syncLimit - Buffer.byteLength(JSON.stringify(sized)));
    const exact = JSON.stringify(sized);
    assert.equal(syncCapacity(exact).bytes, syncLimit);
    assert.equal(syncCapacity(exact).blocked, false);
    assert.equal(syncCapacity('a'.repeat(3_199_999)).detail, '');
    assert.ok(syncCapacity('a'.repeat(3_200_000)).detail);
    await request('account/data','PUT',sized,409);
    sized.label += 'x';
    assert.ok(syncCapacity(JSON.stringify(sized)).blocked);
    await request('account/data','PUT',sized,413);
    console.log('PASS matching UTF-8 client and HTTP limits, including exactly 4 MB and one extra byte');
    const synced = await request('account/data', 'GET', undefined, 200);
    assert.deepEqual(synced.document, record.document);
    assert.equal(synced.revision, 1);
    console.log('PASS ping, registration, login/logout, validation, SQLite sync and stale revision');

    const first = cookie;
    await request('account/register', 'POST', { ...credentials, email: 'other@example.invalid' }, 200);
    const other = cookie;
    assert.deepEqual((await request('account/data', 'GET', undefined, 200)).document, {});
    await request('account/data', 'PUT', record, 401);
    cookie = first;
    assert.deepEqual(await request('account/data', 'GET', undefined, 200), synced);
    console.log('PASS two-account read isolation and rejection of mismatched writes');

    const input = { messages: [{ role: 'user', content: '调整周计划' }],
      context: { days: Array.from({ length: 7 }, () => ({})), scope: 'week' } };
    await request('plan-advisor', 'POST', input, 400);
    assert.equal(calls, 0);
    const reply = await request('plan-advisor', 'POST', { ...input, consent: true }, 200);
    assert.equal(reply.reply, '请选择日期');
    assert.equal(calls, 1);
    const empty = await request('plan-advisor', 'POST', { ...input, consent: true }, 502);
    assert.match(empty.message, /暂时不可用/);
    assert.equal(calls, 2);
    cookie = other;
    const limited = await request('plan-advisor', 'POST', { ...input, consent: true }, 429);
    assert.match(limited.message, /本地建议/);
    assert.equal(calls, 2);
    const { loadConfig } = require('../config');
    assert.equal(loadConfig({}).aiMaxCalls, 100);
    assert.equal(loadConfig({ FIT_AI_MAX_CALLS_24H: '0' }).aiMaxCalls, 0);
    for (const value of ['-1', '1.5', '', 'Infinity', '9007199254740992']) {
      assert.throws(() => loadConfig({ FIT_AI_MAX_CALLS_24H: value }), /FIT_AI_MAX_CALLS/);
    }
    console.log('PASS shared AI limit, Retry-After, invalid configuration and no extra provider call');
    console.log('PASS AI consent, authenticated API and simulated OpenAI response');
  } finally {
    global.fetch = http;
  }
};
