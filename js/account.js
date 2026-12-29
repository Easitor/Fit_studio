'use strict';

const Account = (() => {
  const disk = window.localStorage;
  const marker = 'fitstudio_account_v1';
  const read = key => { try { return JSON.parse(disk.getItem(key)); } catch { return null; } };
  const staticSite = location.hostname.endsWith('.github.io');
  let user = staticSite ? null : read(marker);
  const prefix = user ? 'fit-account:' + user.id + ':' : '';
  const baseKey = prefix + 'sync-base';
  const recoveryKey = prefix + 'sync-recovery';
  let pending = null;
  let capacity = '';
  let status = '', busy = null, timer = null, notify = () => {};
  let features = { staticSite };
  const scoped = /^fitstudio_(v1|profiles|data_.+|preimport_v1|lastexport_v1)(:bak)?$/;
  const dataset = /^fitstudio_(v1|profiles|data_[A-Za-z0-9_-]{1,80})$/;
  const physical = key => user && scoped.test(key) ? prefix + key : key;
  const get = (object, key) => Object.hasOwn(object || {}, key) ? object[key] : undefined;
  // REST 存储可能重排对象键，数组顺序仍然有意义。
  function equal(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && equal(a[key], b[key]));
  }
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const statusText = value => { status = value; notify('status'); };

  function checked(doc) {
    const issue = Backup.accountIssue(doc);
    if (issue) throw new Error('档案格式有误 · ' + issue + '，已停止同步。');
    return doc;
  }
  function snapshot(root) {
    const result = {};
    for (let i = 0; i < disk.length; i++) {
      const key = disk.key(i);
      if (!key.startsWith(root)) continue;
      const name = key.slice(root.length);
      if (!dataset.test(name)) continue;
      const data = read(key);
      if (!object(data)) throw new Error('本机档案无法读取，已停止同步。');
      if (name === 'fitstudio_profiles') result[name] = {
        list: (Array.isArray(data.list) ? data.list : []).filter(profile => profile && typeof profile.id === 'string' && !profile.cloud)
      };
      else result[name] = data;
    }
    return checked(result);
  }
  function install(root, document, confirmed, identity) {
    checked(document);
    checked(confirmed.document);
    const entries = [];
    const current = snapshot(root);
    const active = read(root + 'fitstudio_profiles')?.active;
    for (const key of Object.keys(current)) {
      if (!Object.hasOwn(document, key)) {
        entries.push([root + key, null], [root + key + ':bak', null]);
      }
    }
    for (const [key, value] of Object.entries(document)) {
      if (!dataset.test(key)) continue;
      const data = key === 'fitstudio_profiles' ? { ...value, active: value.list.find(p => p.id === active)?.id || value.list[0]?.id } : value;
      const raw = JSON.stringify(data);
      if (disk.getItem(root + key) !== raw) entries.push([root + key, raw]);
    }
    entries.push([root + 'sync-base', JSON.stringify(confirmed)]);
    if (identity) entries.push([marker, JSON.stringify(identity)]);
    Backup.commit(disk, entries);
  }

  function combine(previous, local, remote, path = [], conflicts, preferCloud = false) {
    function conflict() {
      conflicts?.push({ path, local, remote });
      return preferCloud ? remote : local;
    }
    const child = (a, b, c, key) => combine(a, b, c, [...path, key], conflicts, preferCloud);
    if (equal(local, previous)) return remote;
    if (equal(remote, previous) || equal(local, remote)) return local;
    if (local === undefined || remote === undefined) {
      if (previous !== undefined) return conflict();
      return local ?? remote;
    }
    // 两端都重做了计划时，整份选择，避免拼出不存在的课程和日期组合。
    if (path.length === 2 && path[1] === 'planData') return conflict();
    if (object(local) && object(remote)) {
      const result = Object.create(null);
      const regroup = path.length === 3 && path[1] === 'logs' && Array.isArray(local.sets) && Array.isArray(remote.sets);
      for (const key of new Set([...Object.keys(remote), ...Object.keys(local)])) {
        if (regroup && ['w', 'r', 'rpe'].includes(key)) continue;
        const value = child(get(previous, key), get(local, key), get(remote, key), key);
        if (value !== undefined) result[key] = value;
      }
      if (regroup) {
        // 顶组是逐组记录的派生值，避免两端各追加一组时出现虚假冲突。
        const top = result.sets.reduce((a, b) => ((b.w || 0) > (a.w || 0) ||
          ((b.w || 0) === (a.w || 0) && b.r > a.r)) ? b : a, { w: 0, r: 0 });
        Object.assign(result, { w: top.w || 0, r: top.r || 0, rpe: top.rpe || 0 });
      }
      return result;
    }
    if (Array.isArray(local) && Array.isArray(remote) && path[1] !== 'planData') {
      const type = path.at(-1);
      const itemKey = (item, occurrences) => {
        const key = type === 'list' ? item?.id : type === 'bw' ? item?.d : item?.uid || item?.key ||
          (type === 'logs' && item?.quick ? [item.d, item.id, 'quick'].join(':') : JSON.stringify(item));
        const count = occurrences.get(key) || 0;
        occurrences.set(key, count + 1);
        return key + '#' + count;
      };
      const index = items => {
        const occurrences = new Map();
        return new Map(items.map(item => [itemKey(item, occurrences), item]));
      };
      const a = index(Array.isArray(previous) ? previous : []), b = index(local), c = index(remote);
      return [...new Set([...c.keys(), ...b.keys()])].map(key => child(a.get(key), b.get(key), c.get(key), key))
        .filter(item => item !== undefined);
    }
    return conflict();
  }

  function mergeAccount(previous, local, remote, conflicts, preferCloud) {
    const merged = combine(previous, local, remote, [], conflicts, preferCloud);
    const list = merged.fitstudio_profiles?.list;
    if (!list) return merged;
    // 删除档案与继续记组相遇时，保留记录的一侧也需要恢复档案入口。
    const restored = [];
    for (const p of previous.fitstudio_profiles?.list || []) {
      const key = p.id === 'me' ? 'fitstudio_v1' : 'fitstudio_data_' + p.id;
      if (!merged[key] || list.some(item => item.id === p.id)) continue;
      const profile = [local, remote].flatMap(doc => doc.fitstudio_profiles?.list || []).find(item => item.id === p.id);
      if (profile) restored.push(profile);
    }
    if (!restored.length) return merged;
    return { ...merged, fitstudio_profiles: { list: list.concat(restored) } };
  }

  async function api(path, method = 'GET', value) {
    return request(path, method, JSON.stringify(value));
  }
  async function request(path, method, body) {
    if (staticSite) throw new Error('网页版仅支持本机训练。');
    const result = await fetch('/api/' + path, {
      method, headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
      body, signal: AbortSignal.timeout(35000)
    });
    const data = await result.json().catch(() => ({}));
    if (!result.ok) throw Object.assign(new Error(data.message || '连接暂时不可用。'), { status: result.status });
    return data;
  }
  function schedule() {
    if (!user) return;
    clearTimeout(timer);
    timer = setTimeout(() => sync().catch(() => {}), 850);
  }
  const storage = {
    matches: (eventKey, key) => eventKey === physical(key),
    get length() { return disk.length; },
    key(index) { return disk.key(index); },
    getItem: key => disk.getItem(physical(key)),
    setItem(key, value) {
      const target = physical(key);
      if (disk.getItem(target) === value) return;
      disk.setItem(target, value);
      if (dataset.test(key)) schedule();
    },
    removeItem(key) {
      disk.removeItem(physical(key));
      if (dataset.test(key)) schedule();
    }
  };

  function ensureUser() {
    if (read(marker)?.id !== user.id) throw Object.assign(new Error('登录账号已切换。'), { status: 401 });
  }

  // 选择只对预览过的本机快照和云端版本生效。请求期间仍可继续记组。
  async function runSync(action) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const latest = await api('account/data');
      ensureUser();
      if (latest.id !== user.id) throw Object.assign(new Error('登录账号已切换，请重新登录。'), { status: 401 });
      const base = read(baseKey);
      if (base?.revision > latest.revision) continue;
      const sent = snapshot(prefix);
      const previous = base?.document || {};
      const remote = checked(latest.document);
      const conflicts = [];
      const preferCloud = action === 'cloud';
      let merged = mergeAccount(previous, sent, remote, conflicts, preferCloud);
      let priorRecovery, checkpoint, alternate;
      if (action === 'undo') {
        const saved = read(recoveryKey);
        if (!saved || saved.revision !== latest.revision || base?.revision !== latest.revision ||
            !equal(sent, saved.expected) || !equal(remote, saved.expected)) {
          throw new Error('记录已有变化，不能直接撤销。可导出备用版本核对。');
        }
        merged = checked(saved.alternate);
      } else if (conflicts.length) {
        if (!action || !pending || pending.revision !== latest.revision ||
            pending.base !== base?.revision || !equal(pending.sent, sent)) {
          pending = { conflicts, sent, revision: latest.revision, base: base?.revision };
          statusText('同步暂停 · ' + conflicts.length + ' 处冲突，请核对两个版本。');
          return;
        }
        checked(merged);
        alternate = checked(mergeAccount(previous, sent, remote, null, !preferCloud));
      } else if (action) {
        pending = null;
        throw new Error('冲突已变化，请重新同步。');
      }
      checked(merged);
      const changed = !equal(merged, remote);
      const body = JSON.stringify({ accountId: user.id, revision: latest.revision, document: merged });
      const size = Backup.syncCapacity(body);
      capacity = size.detail ? (size.blocked ? '账号已超出上传上限' : '账号同步接近上限') + ' · ' + size.detail : '';
      if (size.blocked && changed) {
        capacity = '账号同步超限，修改未上传 · ' + size.detail;
        throw Object.assign(new Error(capacity), { status: 413 });
      }
      // 容量预检通过后才替换冲突备用版本。
      if (alternate) {
        priorRecovery = disk.getItem(recoveryKey);
        checkpoint = JSON.stringify({ expected: merged, alternate, revision: latest.revision + Number(changed) });
        disk.setItem(recoveryKey, checkpoint);
      }
      let confirmed = latest;
      if (changed) {
        try { confirmed = await request('account/data', 'PUT', body); }
        catch (error) {
          if (error.status !== 409 && error.status !== 413) throw error;
          if (checkpoint && disk.getItem(recoveryKey) === checkpoint) {
            if (priorRecovery === null) disk.removeItem(recoveryKey);
            else disk.setItem(recoveryKey, priorRecovery);
          }
          if (error.status === 413) {
            capacity = '服务端拒绝了过大的账号数据，修改未上传';
            throw Object.assign(new Error(capacity), { status: 413 });
          }
          if (action === 'undo') throw new Error('云端已有新改动，请重新同步并核对备用版本。');
          action = null;
          continue;
        }
      }
      ensureUser();
      const current = snapshot(prefix);
      const next = mergeAccount(sent, current, confirmed.document);
      const saved = read(baseKey);
      if (saved?.revision > confirmed.revision) { action = null; continue; }
      install(prefix, next, confirmed);
      pending = null;
      if (action === 'undo') disk.removeItem(recoveryKey);
      if (!equal(current, next)) notify('data');
      if (!equal(next, confirmed.document)) schedule();
      statusText('已同步 · ' + new Date().toLocaleTimeString('zh-CN'));
      return;
    }
    throw new Error('两端同时更新，请稍后再同步。');
  }
  function sync(action) {
    if (!user) return Promise.resolve();
    if (action && !['local', 'cloud', 'undo'].includes(action)) return Promise.reject(new Error('未知同步操作'));
    if (busy && action) return Promise.reject(new Error('正在同步，请稍后再试。'));
    if (!busy) {
      // 重新联网时本轮已包含离线编辑，取消那次尚未触发的延迟同步。
      clearTimeout(timer);
      busy = runSync(action).catch(error => {
        statusText(error.status === 401 ? '登录已过期，本机修改已保留。请重新登录。' : '同步暂缓 · ' + error.message);
        throw error;
      }).finally(() => {
        busy = null;
        notify('status');
      });
      statusText('正在同步…');
    }
    return busy;
  }

  function recoveryBackup() {
    ensureUser();
    const alternate = checked(read(recoveryKey)?.alternate);
    const list = alternate.fitstudio_profiles?.list;
    if (!list?.length) throw new Error('备用版本缺少档案列表。');
    return Backup.collect({ list }, id => alternate[id === 'me' ? 'fitstudio_v1' : 'fitstudio_data_' + id], () => null);
  }
  function clearRecovery() {
    ensureUser();
    disk.removeItem(recoveryKey);
    notify('status');
  }

  async function signIn(action, email, password, importDevice) {
    if (busy) await busy.catch(() => {});
    const incoming = await api('account/' + action, 'POST', { email, password });
    const root = 'fit-account:' + incoming.id + ':';
    const { document, revision } = incoming;
    checked(document);
    const cached = snapshot(root);
    const original = read(root + 'sync-base');
    // 重新登录时保留旧基线，交给下一次同步检查两端离线编辑。
    const existing = original ? cached : document;
    const imported = importDevice ? combine({}, existing, snapshot('')) : existing;
    install(root, imported, original || { document, revision }, { id: incoming.id, email: incoming.email });
    location.reload();
  }
  async function logout() {
    await sync().catch(error => { if (error.status !== 401) throw error; });
    await api('account/logout', 'POST', {});
    disk.removeItem(marker);
    location.reload();
  }
  function bindSecurity() {
    const reset = document.getElementById('accountResetForm');
    const manage = document.getElementById('accountManage');
    const result = document.getElementById('recoveryResult');
    const select = manage.elements.actionType;
    function hideCode() {
      result.value = '';
      result.parentElement.hidden = true;
    }
    function choose() {
      hideCode();
      for (const [key, action] of [['newPassword', 'password'], ['confirmPassword', 'password'], ['confirm', 'delete']]) {
        const input = manage.elements[key];
        input.value = '';
        input.disabled = input.parentElement.hidden = select.value !== action;
      }
      manage.querySelector('output').textContent = '';
    }
    select.onchange = choose;
    choose();
    document.getElementById('accountSecurity').addEventListener('toggle', event => {
      if (!event.target.open) { manage.reset(); choose(); }
    });
    for (const form of [reset, manage]) {
      form.onsubmit = async event => {
        event.preventDefault();
        const button = form.querySelector('button');
        if (button.disabled) return;
        const action = form === reset ? 'reset' : select.value;
        const output = form.querySelector('output');
        if (form === manage && !user) {
          output.textContent = '请先登录个人账号。';
          return;
        }
        const body = Object.fromEntries(new FormData(form));
        if ((action === 'reset' || action === 'password') &&
            body.confirmPassword !== (action === 'reset' ? body.password : body.newPassword)) {
          output.textContent = '两次输入的新密码不一致。';
          return;
        }
        delete body.confirmPassword;
        delete body.actionType;
        if (form === manage) body.accountId = user.id;
        if (action === 'delete' && !confirm('永久注销 ' + user.email + ' 并删除服务端个人档案？此操作不能撤销。')) return;
        if (action === 'password' && !confirm('改密会退出所有设备并停用旧恢复码。重新登录后请生成新码。继续？')) return;
        button.disabled = select.disabled = true;
        output.textContent = '正在处理…';
        hideCode();
        try {
          const data = await api('account/' + action, 'POST', body);
          if (action === 'recovery') {
            result.value = data.recoveryCode;
            result.parentElement.hidden = false;
            output.textContent = '请保存恢复码，收起后将不再显示。';
            result.select();
          } else if (action === 'reset') {
            form.reset();
            output.textContent = '重置成功。请用新密码登录，再生成新的恢复码。';
          } else {
            if (read(marker)?.id === user.id) disk.removeItem(marker);
            location.reload();
          }
        } catch (error) {
          output.textContent = error.message;
        } finally {
          form.querySelectorAll('input:not([readonly])').forEach(input => { input.value = ''; });
          button.disabled = select.disabled = false;
        }
      };
    }
    window.addEventListener('pagehide', hideCode);
    window.addEventListener('storage', event => {
      if (event.key === marker && read(marker)?.id !== user?.id) location.reload();
    });
  }
  function init(callback) {
    if (staticSite) return;
    bindSecurity();
    notify = callback;
    api('ping').then(result => { features = result; notify('status'); }).catch(() => {});
    if (!user) return;
    const refresh = () => sync().catch(() => {});
    refresh();
    setInterval(refresh, 12000);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  }
  return { storage, init, signIn, logout, sync, api, recoveryBackup, clearRecovery,
    get capacity() { return capacity; },
    get syncing() { return !!busy; },
    get conflicts() { return pending?.conflicts; },
    get hasRecovery() { return !!user && disk.getItem(recoveryKey) !== null; },
    get user() { return user; },
    get features() { return features; }, get status() { return status; } };
})();
