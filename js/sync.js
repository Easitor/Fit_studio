/* ============================================================
 * sync.js — 云同步层（同步空间 + 同步码 + 设备令牌）
 * 身份 = 设备id：档案主键为「设备id~本地档案id」，两人同名也不会互相覆盖
 * 本人档案自动上传；他人档案拉取为只读云档案（cloud: 前缀）
 * 30秒自动轮询 + 保存后2秒防抖推送
 * ============================================================ */
const Sync = (() => {
  const KEY = 'fitstudio_sync_v1';
  const PKEY = 'fitstudio_profiles';
  const DKEY = 'fitstudio_device_seed_v3';
  let cfg = null, notice = '';
  let capacity = '', blocked = 0;
  try { cfg = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { cfg = null; }
  let dirty = false, lastSync = 0, pulling = false, pushing = false, status = 'idle', onChange = null;
  let pushTimer = null, pollTimer = null;
  let probe = 'pending'; /* pending | ok | nocloud | off */

  const isWeb = () => location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const available = () => probe === 'ok';
  async function doProbe() {
    if (!isWeb()) { probe = 'off'; return; }
    try {
      const r = await fetch('/api/ping', { signal: AbortSignal.timeout(15000) });
      const b = await r.json().catch(() => ({}));
      probe = (r.ok && b.ok && b.cloud) ? 'ok' : (r.ok && b.ok ? 'nocloud' : 'off');
    } catch (e) { probe = 'off'; }
  }
  const currentSpace = space => space === cfg && localStorage.getItem(KEY) === JSON.stringify(space);
  const saveCfg = () => localStorage.setItem(KEY, JSON.stringify(cfg));
  function deviceSeed() {
    let seed = localStorage.getItem(DKEY);
    if (!seed || !/^[a-f0-9]{32}$/.test(seed)) {
      seed = crypto.randomUUID().replaceAll('-', '');
      localStorage.setItem(DKEY, seed);
    }
    return seed;
  }
  const dataKeyOf = id => id === 'me' ? 'fitstudio_v1' : 'fitstudio_data_' + id;
  const readReg = () => { try { return JSON.parse(localStorage.getItem(PKEY)) || null; } catch (e) { return null; } };
  const pidOf = localId => cfg.deviceId + '~' + localId;
  const isOwnPid = pid => typeof pid === 'string' && pid.split('~')[0] === (cfg && cfg.deviceId);

  async function api(path, opts = {}) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers);
    /* 令牌与设备id 都是 ASCII，可安全放进请求头；昵称含中文，只走 JSON 正文 */
    if (cfg && cfg.token) { headers['x-sync-device'] = cfg.deviceId; headers['x-sync-token'] = cfg.token; }
    const res = await fetch('/api' + path, Object.assign({}, opts, { headers, signal: AbortSignal.timeout(35000) }));
    const body = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(body.message || body.error || String(res.status)); e.status = res.status; throw e; }
    return body;
  }

  async function pushOwn() {
    if (!cfg || !cfg.code || !cfg.token || !available() || pushing === cfg) return;
    const reg = readReg(); if (!reg) return;
    const space = cfg;
    if (!currentSpace(space)) return;
    pushing = space;
    dirty = false; /* 等待期间的新保存必须保留到下一次推送 */
    let largest = null, skipped = 0;
    try {
      for (const p of reg.list) {
        if (p.cloud) continue;
        let data; try { data = JSON.parse(localStorage.getItem(dataKeyOf(p.id)) || 'null'); } catch (e) { data = null; }
        if (!data) continue;
        const issue = Backup.storeIssue(data);
        if (issue) throw new Error('本机档案格式有误 · ' + issue);
        const body = JSON.stringify({ name: p.name, kind: p.kind, owner: cfg.nickname, data, updatedAt: Date.now() });
        const size = Backup.syncCapacity(body);
        if (!largest || size.bytes > largest.bytes) largest = size;
        if (size.blocked) { skipped++; continue; }
        try {
          await api(`/spaces/${cfg.code}/profiles/${encodeURIComponent(pidOf(p.id))}`, { method: 'PUT', body });
        } catch (error) {
          if (error.status !== 413) throw error;
          skipped++;
        }
        if (!currentSpace(space)) return;
      }
      blocked = skipped;
      const message = skipped ? '伙伴空间有 ' + skipped + ' 个档案超限未上传' :
        largest?.detail ? '伙伴空间单档案接近上限' : '';
      const next = message + (largest?.detail ? ' · 最大请求 ' + largest.detail : '');
      status = skipped ? 'oversize' : 'ok';
      if (!skipped) lastSync = Date.now();
      if (capacity !== next) {
        capacity = next;
        if (onChange) onChange('capacity');
      }
    } catch (e) {
      if (!currentSpace(space)) return;
      dirty = true; /* 推送失败保留脏标记，下次轮询重试 */
      throw e;
    } finally { if (pushing === space) pushing = false; }
  }

  async function pull(manual = false) {
    if (!cfg || !cfg.code || !cfg.token || !available() || pulling === cfg) return;
    const space = cfg;
    if (!currentSpace(space)) return;
    pulling = space;
    try {
      const { profiles: docs } = await api(`/spaces/${cfg.code}/profiles`);
      if (!currentSpace(space)) return;
      const reg = readReg() || { active: 'me', list: [{ id: 'me', name: '示例 · 篮球计划', kind: 'me' }] };
      if (!Array.isArray(docs)) throw new Error('空间返回的档案列表格式有误。');
      const entries = [];
      const seen = new Set();
      let changed = false, activeUpdated = false;
      for (const d of docs) {
        if (typeof d?.profile_id !== 'string') throw new Error('空间档案标识有误。');
        if (isOwnPid(d.profile_id)) continue; /* 自己设备的档案以本地为准（与昵称无关） */
        const id = 'cloud:' + d.profile_id;
        if (seen.has(id)) throw new Error('空间档案标识重复。');
        seen.add(id);
        const issue = Backup.storeIssue(d.data);
        if (issue) throw new Error('伙伴档案格式有误 · ' + issue);
        const existing = reg.list.find(p => p.id === id);
        if (!existing) { reg.list.push({ id, name: d.name, kind: d.kind, cloud: true, owner: d.owner }); changed = true; }
        else { existing.name = d.name; existing.owner = d.owner; existing.kind = d.kind; }
        let prev = null; try { prev = JSON.parse(localStorage.getItem(dataKeyOf(id)) || 'null'); } catch (e) { prev = null; }
        if (!prev || (d.updated_at || 0) > (prev._syncedAt || 0)) {
          entries.push([dataKeyOf(id), JSON.stringify({ ...d.data, _syncedAt: d.updated_at })]);
          changed = true;
          if (reg.active === id) activeUpdated = true;
        }
      }
      for (const p of reg.list) {
        if (p.cloud && String(p.id).startsWith('cloud:') && !seen.has(p.id)) {
          entries.push([dataKeyOf(p.id), null], [dataKeyOf(p.id) + ':bak', null]);
        }
      }
      const before = reg.list.length;
      reg.list = reg.list.filter(p => !p.cloud || seen.has(p.id));
      if (reg.list.length !== before) {
        changed = true;
        if (!reg.list.find(p => p.id === reg.active)) reg.active = reg.list[0] ? reg.list[0].id : 'me';
      }
      if (changed) {
        entries.push([PKEY, JSON.stringify(reg)]);
        Backup.commit(localStorage, entries);
        if (onChange) onChange(activeUpdated ? 'update' : 'profiles');
      }
      lastSync = Date.now(); status = blocked ? 'oversize' : 'ok';
    } catch (e) {
      if (!currentSpace(space)) return;
      status = e.status === 503 ? 'unavailable' : (e.status === 404 ? 'bad-space' : e.status === 401 ? 'reauth' : 'error');
      if (status === 'bad-space') dropCfg('同步空间已不存在，本机训练数据不受影响。可重新创建或加入空间。', 'left');
      else if (status === 'reauth') dropCfg('同步令牌已失效，请重新创建或加入空间（本机训练数据不受影响）。', 'upgrade');
      if (manual) throw e;
    } finally { if (pulling === space) pulling = false; }
  }

  /* 清掉失效配置与只读云档案，但保留本机档案与训练数据 */
  function dropCfg(msg, type) {
    capacity = ''; blocked = 0;
    cfg = null; dirty = false; lastSync = 0; localStorage.removeItem(KEY);
    clearTimeout(pushTimer); clearInterval(pollTimer); pollTimer = null;
    notice = msg || '';
    stripCloud();
    if (onChange) onChange(type || 'left');
  }
  function removeCloudCache(p) {
    if (!p.cloud || !String(p.id).startsWith('cloud:')) return;
    localStorage.removeItem(dataKeyOf(p.id));
    localStorage.removeItem(dataKeyOf(p.id) + ':bak');
  }
  function stripCloud() {
    const reg = readReg();
    if (!reg) return;
    reg.list.forEach(removeCloudCache);
    reg.list = reg.list.filter(p => !p.cloud);
    if (!reg.list.find(p => p.id === reg.active)) reg.active = reg.list[0] ? reg.list[0].id : 'me';
    localStorage.setItem(PKEY, JSON.stringify(reg));
  }

  function markDirty() {
    dirty = true;
    if (!cfg || !cfg.token || !available()) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => pushOwn().catch(() => { status = 'error'; }), 2000);
  }

  async function create(nickname) {
    if (!available()) throw new Error(probe === 'nocloud' ? '云同步服务未就绪' : '当前版本不支持云同步');
    const r = await api('/spaces', { method: 'POST', body: JSON.stringify({ nickname, deviceSeed: deviceSeed() }) });
    cfg = { code: r.code, deviceId: r.deviceId, nickname, token: r.token, role: r.role || 'owner' };
    notice = ''; saveCfg(); startPoll();
    await pushOwn(); await pull();
    return r.code;
  }
  async function join(code, nickname) {
    if (!available()) throw new Error(probe === 'nocloud' ? '云同步服务未就绪' : '当前版本不支持云同步');
    code = String(code || '').trim().toUpperCase();
    const r = await api('/join', { method: 'POST', body: JSON.stringify({ code, deviceSeed: deviceSeed() }) });
    cfg = { code: r.code || code, deviceId: r.deviceId, nickname, token: r.token, role: r.role || 'member' };
    notice = ''; saveCfg(); startPoll();
    await pushOwn(); await pull();
    return r.code || code;
  }
  function leave() {
    status = 'idle';
    dropCfg('', 'left');
  }

  function startPoll() {
    clearInterval(pollTimer);
    pollTimer = setInterval(() => { pull().then(() => { if (dirty) return pushOwn(); }).catch(() => {}); }, 30000);
  }

  function init(cb) {
    onChange = cb;
    /* 旧版配置没有设备令牌：服务端已升级为设备鉴权，必须重新建立连接 */
    if (cfg && !cfg.token) {
      cfg = null; localStorage.removeItem(KEY);
      notice = '云同步已升级为设备鉴权（修复了两人档案互相覆盖的问题），请重新创建或加入空间。本机训练数据不受影响。';
      stripCloud();
    }
    window.addEventListener('offline', () => {
      probe = 'off';
      clearInterval(pollTimer);
      if (onChange) onChange('probe');
    });
    window.addEventListener('online', reconnect);
    window.addEventListener('storage', event => {
      if (event.key === KEY && !currentSpace(cfg)) location.reload();
    });
    reconnect();
  }
  function reconnect() {
    doProbe().then(() => {
      if (onChange) onChange('probe');
      if (cfg && cfg.code && cfg.token && available()) {
        pull().then(() => pushOwn()).catch(() => {});
        startPoll();
      }
    });
  }

  return {
    init, create, join, leave, pull, pushOwn, markDirty, available,
    get cfg() { return cfg; },
    get lastSync() { return lastSync; },
    get status() { return status; },
    get probe() { return probe; },
    get notice() { return notice; },
    get capacity() { return capacity; }
  };
})();
