'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const tick = () => new Promise(resolve => setImmediate(resolve));

function client(files, data, fetch) {
  const listeners = {};
  const disk = {
    get length() { return data.size; },
    key: i => [...data.keys()][i],
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key)
  };
  const context = {
    localStorage: disk, location: { protocol: 'https:', hostname: 'localhost' },
    window: { localStorage: disk, addEventListener: (key, fn) => { listeners[key] = fn; } },
    fetch, AbortSignal, setInterval: fn => { listeners.poll = fn; }, clearInterval() {},
    setTimeout: fn => { listeners.save = fn; }, clearTimeout() {}
  };
  const source = files.map(name => fs.readFileSync('js/' + name + '.js', 'utf8')).join('\n');
  return { disk, listeners, app: vm.runInNewContext(source + '\n' + (files.includes('sync') ? 'Sync' : 'Account'), context) };
}

module.exports = async () => {
  const root = 'fit-account:a:';
  const original = { fitstudio_v1: { logs: [] }, fitstudio_data_old: { logs: [{ d: '2026-01-01', id: 'plank' }] } };
  const baseKey = root + 'sync-base';
  const data = new Map([
    ['fitstudio_account_v1', '{"id":"a"}'], [baseKey, JSON.stringify({ revision: 1, document: original })],
    [root + 'fitstudio_v1', JSON.stringify(original.fitstudio_v1)],
    [root + 'fitstudio_data_old', JSON.stringify(original.fitstudio_data_old)],
    [root + 'fitstudio_data_old:bak', '{}'], ['fitstudio_v1', '{"guest":true}']
  ]);
  const before = new Map(data);
  const latest = { id: 'a', revision: 2, document: { fitstudio_v1: { logs: [{ d: '2026-01-01', id: 'plank', r: 8 }] } } };
  const { app, disk } = client(['backup', 'account'], data, async () => Response.json(latest));
  const save = disk.setItem;
  disk.setItem = (key, value) => {
    if (key === baseKey) throw new Error('quota');
    save(key, value);
  };
  await assert.rejects(app.sync(), /quota/);
  assert.deepEqual(data, before);
  disk.setItem = save;
  await app.sync();
  assert.deepEqual(JSON.parse(data.get(baseKey)), latest);
  assert.equal(data.has(root + 'fitstudio_data_old:bak'), false);
  assert.equal(data.get('fitstudio_v1'), before.get('fitstudio_v1'));
  console.log('PASS account snapshot rollback, retry and guest isolation');

  const installed = new Map(data);
  latest.revision++;
  latest.document = { fitstudio_v1: { logs: [null] } };
  await assert.rejects(app.sync(), /logs 第 1 条/);
  assert.deepEqual(data, installed);
  console.log('PASS invalid account snapshot preserves local document and revision');

  const cloud = 'fitstudio_data_cloud:b~me';
  const cache = new Map([
    ['fitstudio_sync_v1', JSON.stringify({ code: 'A', token: 'test', deviceId: 'a' })],
    ['fitstudio_profiles', JSON.stringify({ active: 'cloud:b~me', list: [{ id: 'me' }, { id: 'cloud:b~me', cloud: true }] })],
    ['fitstudio_v1', '{}'], [cloud, '{}'], [cloud + ':bak', '{}']
  ]);
  let online = false, finish;
  const { app: sync, listeners } = client(['backup', 'sync'], cache, async path => {
    if (!online) throw new Error('offline');
    if (path === '/api/ping') return Response.json({ ok: true, cloud: true });
    if (path.endsWith('/a~me')) return Response.json({});
    return new Promise(resolve => { finish = resolve; });
  });
  sync.init(() => {});
  await tick();
  assert.equal(sync.available(), false);
  online = true;
  listeners.online();
  await tick();
  assert.ok(sync.available());
  finish(Response.json({ profiles: [{ profile_id: 'b~me', data: {}, updated_at: 1 }] }));
  await tick();
  const baseCache = new Map(cache);
  const rejected = sync.pull(true);
  finish(Response.json({ profiles: [
    { profile_id: 'b~me', data: {}, updated_at: 2 },
    { profile_id: 'c~me', data: { stepSeconds: { invalid: {} } }, updated_at: 3 }
  ] }));
  await assert.rejects(rejected, /stepSeconds/);
  assert.deepEqual(cache, baseCache);
  console.log('PASS invalid partner batch leaves registry and all cached profiles untouched');
  const pending = sync.pull();
  sync.leave();
  finish(Response.json({ profiles: [{ profile_id: 'b~me', data: {}, updated_at: 1 }] }));
  await tick();
  await pending;
  assert.equal(sync.status, 'idle');
  assert.equal(cache.has(cloud) || cache.has(cloud + ':bak'), false);
  assert.equal(cache.get('fitstudio_v1'), '{}');
  assert.deepEqual(JSON.parse(cache.get('fitstudio_profiles')), { active: 'me', list: [{ id: 'me' }] });
  console.log('PASS offline reconnect, partner cache cleanup and late response after leave');

  cache.set('fitstudio_sync_v1', JSON.stringify({ code: 'B', token: 'test', deviceId: 'a' }));
  const uploads = [];
  const next = client(['backup', 'sync'], cache, async (path, options) => {
    if (path === '/api/ping') return Response.json({ ok: true, cloud: true });
    if (options.method !== 'PUT') return Response.json({ profiles: [] });
    uploads.push(JSON.parse(options.body).data);
    if (uploads.length === 1) return new Promise(resolve => { finish = resolve; });
    return Response.json({});
  });
  next.app.init(() => {});
  await tick();
  cache.set('fitstudio_v1', '{"logs":[{"d":"2026-01-01","id":"plank"}]}');
  next.app.markDirty();
  next.listeners.save();
  finish(Response.json({}));
  await tick();
  next.listeners.poll();
  await tick();
  assert.deepEqual(uploads, [{}, { logs: [{ d: '2026-01-01', id: 'plank' }] }]);
  console.log('PASS edits during partner upload survive debounce and retry on poll');
};
