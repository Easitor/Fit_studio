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
    fetch, AbortSignal, TextEncoder, setInterval: fn => { listeners.poll = fn; }, clearInterval() {},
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

  const date = '2026-04-01';
  const doc = v => ({
    fitstudio_profiles: { list: [{ id: 'me', name: 'A' }] },
    fitstudio_v1: { bw: [{ d: date, v }], logs: [] }
  });
  let remote = { id: 'a', revision: 4, document: doc(72) };
  remote.document.fitstudio_v1.sessionNotes = { [date]: { plank: 'cloud' } };
  const local = doc(71);
  local.fitstudio_v1.logs.push({ d: date, id: 'plank', r: 20, uid: 'x' });
  const shared = new Map([
    ['fitstudio_account_v1', '{"id":"a"}'], [baseKey, JSON.stringify({ revision: 3, document: doc(70) })],
    [root + 'fitstudio_v1', JSON.stringify(local.fitstudio_v1)],
    [root + 'fitstudio_profiles', JSON.stringify(local.fitstudio_profiles)]
  ]);
  let writes = 0, race = false, rejectSize = false;
  const connect = () => client(['backup','account'], shared, async (path, options) => {
    if (options.method === 'PUT') {
      const { accountId, document, revision } = JSON.parse(options.body);
      assert.equal(accountId, 'a');
      assert.equal(revision, remote.revision);
      if (rejectSize) return Response.json({}, {status:413});
      if (race) {
        race = false;
        remote.revision++;
        remote.document.fitstudio_v1.bw[0].v++;
        return Response.json({}, { status: 409 });
      }
      writes++;
      remote = { id: 'a', revision: revision + 1, document };
    }
    return Response.json(remote);
  });
  const device = connect();
  const account = device.app;
  await account.sync();
  assert.equal(writes, 0);
  assert.equal(account.conflicts.length, 1);
  assert.equal(account.conflicts[0].local, 71);
  assert.equal(account.conflicts[0].remote, 72);
  const put = device.disk.setItem;
  device.disk.setItem = (key, value) => {
    if (key.endsWith('sync-recovery')) throw new Error('quota');
    put(key, value);
  };
  await assert.rejects(account.sync('local'), /quota/);
  assert.equal(writes, 0);
  device.disk.setItem = put;
  const recovery = root + 'sync-recovery';
  shared.set(recovery,'{"prior":true}');
  rejectSize = true;
  await assert.rejects(account.sync('local'), /未上传/);
  assert.equal(shared.get(recovery),'{"prior":true}');
  assert.equal(writes,0);
  rejectSize = false;
  shared.delete(recovery);
  race = true;
  await account.sync('local');
  assert.equal(account.conflicts[0].remote, 73);
  assert.equal(account.hasRecovery, false);
  assert.equal(writes, 0);
  await account.sync('local');
  assert.equal(writes, 1);
  assert.equal(remote.document.fitstudio_v1.bw[0].v, 71);
  assert.equal(remote.document.fitstudio_v1.sessionNotes[date].plank, 'cloud');
  assert.equal(account.recoveryBackup().data.me.bw[0].v, 73);
  const reloaded = connect().app;
  await reloaded.sync('undo');
  assert.equal(remote.document.fitstudio_v1.bw[0].v, 73);
  assert.equal(remote.document.fitstudio_v1.logs[0].r, 20);
  assert.equal(reloaded.hasRecovery, false);
  console.log('PASS two-device conflict preview, quota protection, stale revision, merge and recovery after reload');

  const changed = JSON.parse(shared.get(root + 'fitstudio_v1'));
  changed.logs = [];
  shared.set(root + 'fitstudio_v1', JSON.stringify(changed));
  remote.document.fitstudio_v1.logs[0].r = 25;
  remote.revision++;
  await reloaded.sync();
  assert.equal(reloaded.conflicts[0].local, undefined);
  changed.bw[0].v = 75;
  shared.set(root + 'fitstudio_v1', JSON.stringify(changed));
  await reloaded.sync('cloud');
  assert.ok(reloaded.conflicts);
  await reloaded.sync('cloud');
  assert.equal(remote.document.fitstudio_v1.logs[0].r, 25);
  assert.equal(remote.document.fitstudio_v1.bw[0].v, 75);
  remote.revision++;
  await assert.rejects(reloaded.sync('undo'), /已有变化/);
  assert.equal(reloaded.recoveryBackup().data.me.logs.length, 0);
  reloaded.clearRecovery();
  assert.equal(reloaded.hasRecovery, false);
  console.log('PASS deletion vs edit, local preview invalidation and refusal to undo over a newer revision');

  const session = (weight, uid) => ({ d: date, id: 'bb-row', quick: true, w: weight, r: 8, rpe: 7,
    sets: [{ uid, w: weight, r: 8, rpe: 7 }] });
  const withSets = JSON.parse(shared.get(root + 'fitstudio_v1'));
  withSets.logs.push(session(20, 'one'));
  shared.set(root + 'fitstudio_v1', JSON.stringify(withSets));
  remote.document.fitstudio_v1.logs.push(session(22, 'two'));
  remote.revision++;
  await reloaded.sync();
  assert.equal(reloaded.conflicts, undefined);
  const logged = remote.document.fitstudio_v1.logs.find(r => r.quick);
  assert.deepEqual(logged.sets.map(s => s.w).sort(), [20, 22]);
  assert.equal(logged.w, 22);
  console.log('PASS simultaneous set appends merge and recompute the top set');

  const localDoc = JSON.parse(shared.get(root + 'fitstudio_v1'));
  localDoc.logs.find(r => r.quick).sets[1].r = 7;
  shared.set(root + 'fitstudio_v1', JSON.stringify(localDoc));
  logged.sets[1].r = 9;
  remote.revision++;
  await reloaded.sync();
  assert.equal(reloaded.conflicts[0].local, 7);
  assert.equal(reloaded.conflicts[0].remote, 9);
  await reloaded.sync('cloud');
  assert.equal(reloaded.recoveryBackup().data.me.logs.find(r => r.quick).sets[1].r, 7);

  remote.document.fitstudio_profiles.list.push({ id: 'extra', name: 'B' });
  remote.document.fitstudio_data_extra = { logs: [] };
  remote.revision++;
  await reloaded.sync();
  shared.delete(root + 'fitstudio_data_extra');
  shared.set(root + 'fitstudio_profiles', JSON.stringify(local.fitstudio_profiles));
  remote.document.fitstudio_data_extra.logs.push(session(10, 'three'));
  remote.revision++;
  await reloaded.sync();
  assert.equal(reloaded.conflicts[0].path[0], 'fitstudio_data_extra');
  await reloaded.sync('local');
  assert.equal(remote.document.fitstudio_data_extra, undefined);
  assert.equal(reloaded.recoveryBackup().data.extra.logs.length, 1);
  await reloaded.sync('undo');
  assert.equal(remote.document.fitstudio_profiles.list[1].id, 'extra');
  console.log('PASS same-set conflict and restoration of deleted profile with new remote training');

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

  const oversized = {logs:[], note:'测'.repeat(1_333_334)};
  const saved = new Map([
    ['fitstudio_account_v1', '{"id":"a"}'],
    [root + 'fitstudio_v1',JSON.stringify(oversized)],
    [root + 'sync-recovery','{"previous":true}']
  ]);
  let puts = 0;
  const large = client(['backup','account'],saved,async (_, opts) => {
    if (opts.method === 'PUT') { puts++; return Response.json({}, {status:413}); }
    return Response.json({id:'a', revision:0, document:{}});
  }).app;
  const prior = new Map(saved);
  await assert.rejects(large.sync(), error => error.status === 413);
  assert.equal(puts,0,'Oversized account must not be uploaded');
  assert.deepEqual(saved,prior);
  assert.match(large.capacity,/未上传/);
  console.log('PASS account UTF-8 limit checked before network write, local data preserved');

  const space = new Map([
    ['fitstudio_sync_v1',JSON.stringify({code:'T',token:'test',deviceId:'a'})],
    ['fitstudio_profiles',JSON.stringify({active:'me',list:[{id:'me',name:'A'},{id:'other',name:'B'}]})],
    ['fitstudio_v1',JSON.stringify(oversized)], ['fitstudio_data_other','{}']
  ]);
  const sent = [];
  const partner = client(['backup','sync'],space,async (path,opts) => {
    if (path === '/api/ping') return Response.json({ok:true,cloud:true});
    if (opts.method === 'PUT') sent.push(JSON.parse(opts.body).name);
    return Response.json({profiles:[]});
  });
  partner.app.init(() => {});
  await tick();
  assert.deepEqual(sent,['B']);
  assert.match(partner.app.capacity,/未上传/);
  await partner.app.pull(true);
  assert.match(partner.app.capacity,/未上传/);
  space.set('fitstudio_v1','{}');
  await partner.app.pushOwn();
  assert.deepEqual(sent,['B','A','B']);
  assert.equal(partner.app.capacity,'');
  console.log('PASS oversized partner profile does not block smaller profiles and warning clears on retry');
};
