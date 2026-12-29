'use strict';

const Backup = (() => {
  const syncLimit = 4_000_000;
  // Measure the serialized request including metadata, not JS character count or file size.
  function syncCapacity(body) {
    const bytes = new TextEncoder().encode(body).length;
    const blocked = bytes > syncLimit;
    const warning = bytes >= syncLimit * 0.8;
    const detail = warning ? bytes.toLocaleString('zh-CN') + ' / ' + syncLimit.toLocaleString('zh-CN') + ' 字节' : '';
    return { bytes, blocked, detail };
  }
  const preferences = ['fitstudio_vibe_v1', 'fitstudio_guide_v1', 'fitstudio_page_v1', 'fitstudio_ioshint_v1'];
  const validProfile = p => p && !p.cloud && typeof p.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(p.id) &&
    typeof p.name === 'string' && !Object.hasOwn(Object.prototype, p.id);
  const record = value => value && typeof value === 'object' && !Array.isArray(value);

  function date(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(value);
    return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
  }
  const exercise = id => typeof id === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(id);
  const set = row => record(row) && ['w', 'r', 'rpe'].every(k => row[k] == null ||
    (Number.isFinite(row[k]) && row[k] >= 0)) && (row.rpe == null || row.rpe <= 10) &&
    (row.unit == null || ['次', '次/侧', '米', '秒'].includes(row.unit));
  const rules = {
    bw: x => Number.isFinite(x.v) && x.v > 0,
    lifts: x => exercise(x.id) && Number.isFinite(x.w) && x.w >= 0 && Number.isFinite(x.r) && x.r > 0,
    logs: x => exercise(x.id) && set(x) && (x.sets == null || (Array.isArray(x.sets) && x.sets.every(set)))
  };
  const listOf = (items, check) => Array.isArray(items) && items.every(check);
  const text = value => typeof value === 'string';
  function validPlan(p) {
    if (!record(p) || !record(p.q) || !record(p.q.lifts) || !listOf(p.q.goals, text) ||
        !text(p.splitName) || !Number.isInteger(p.weeks) || p.weeks < 1 ||
        !record(p.sessions) || !record(p.weekMap) || !record(p.dayLabel) || !record(p.phases) ||
        !record(p.rx) || !record(p.loads) || !record(p.diet)) return false;
    return [0,1,2,3,4,5,6].every(d => text(p.weekMap[d]) && Object.hasOwn(p.sessions, p.weekMap[d])) &&
      Object.values(p.sessions).every(s => record(s) && text(s.title) && listOf(s.ex, exercise)) &&
      [1,2,3].every(i => text(p.phases[i]?.name) && listOf(p.phases[i].desc, text)) &&
      Object.values(p.loads).every(load => Number.isFinite(load?.rm) && [1,2,3].every(i => Number.isFinite(load.pct?.[i]))) &&
      listOf(p.lowerKeys, text) && listOf(p.mainLifts, exercise) && listOf(p.deload, Number.isInteger) &&
      Object.values(p.rx).every(table => record(table) && [1,2,3].every(i => record(table[i]))) &&
      listOf(p.goals, record) && listOf(p.notes, text) && listOf(p.testItems, record) &&
      listOf(p.diet.supp, text) && Array.isArray(p.diet.kcal) && p.diet.kcal.length === 2;
  }
  const daily = {
    exDone: ids => listOf(ids, exercise),
    stepSeconds: items => record(items) && Object.values(items).every(rounds =>
      listOf(rounds, n => Number.isSafeInteger(n) && n > 0)),
    warmupDone: items => record(items) && Object.values(items).every(rows => listOf(rows, set)),
    sessionNotes: items => record(items) && Object.values(items).every(text)
  };

  // 返回字段和位置，错误消息不携带记录值、备注或个人信息。
  function storeIssue(doc) {
    if (!record(doc)) return '档案';
    if (doc.start != null && !date(doc.start)) return 'start';
    if (doc.planData != null && !validPlan(doc.planData)) return 'planData';
    for (const [key, check] of Object.entries(rules)) {
      if (doc[key] == null) continue;
      if (!Array.isArray(doc[key])) return key;
      const i = doc[key].findIndex(x => !record(x) || !date(x.d) || !check(x));
      if (i !== -1) return key + ' 第 ' + (i + 1) + ' 条';
    }
    for (const [key, check] of Object.entries(daily)) {
      if (doc[key] == null) continue;
      if (!record(doc[key])) return key;
      for (const [day, items] of Object.entries(doc[key])) {
        if (!date(day)) return key + ' 日期';
        if (!check(items)) return key + ' ' + day;
      }
    }
    return '';
  }
  const validStore = doc => !storeIssue(doc);

  function accountIssue(doc) {
    if (!record(doc)) return '账号文档';
    for (const [key, value] of Object.entries(doc)) {
      if (key === 'fitstudio_profiles') {
        const list = value?.list;
        if (!listOf(list, validProfile) || !list.length || new Set(list.map(p => p.id)).size !== list.length) return '档案列表';
      } else {
        if (!/^fitstudio_(v1|data_[a-zA-Z0-9_-]{1,80})$/.test(key)) return '档案键';
        const issue = storeIssue(value);
        if (issue) return issue;
      }
    }
    return '';
  }
  function backupIssue(backup) {
    if (!record(backup) || !record(backup.data) || !Array.isArray(backup.profiles?.list)) return '备份结构';
    if (backup.version != null && backup.version !== 1) return '不支持的备份版本';
    if (backup.scope != null && !['profile', 'merge', 'all'].includes(backup.scope)) return '未知的导入范围';
    const ids = new Set();
    for (const p of backup.profiles.list) {
      if (p?.cloud) continue;
      if (!validProfile(p) || ids.has(p.id)) return '档案列表';
      ids.add(p.id);
      if (!Object.hasOwn(backup.data, p.id)) continue;
      const issue = storeIssue(backup.data[p.id]);
      if (issue) return '档案 ' + ids.size + ' · ' + issue;
    }
    return ids.size ? '' : '档案列表';
  }
  const valid = backup => !backupIssue(backup);

  function normalizeBackup(input) {
    if (input?.app !== 'fitstudio' || !Array.isArray(input.entries)) return input;
    const list = input.entries.map(item => item?.profile).filter(p => p?.id);
    const data = Object.create(null);
    for (const item of input.entries) {
      if (validProfile(item?.profile) && item.data != null) data[item.profile.id] = item.data;
    }
    return { app: 'fit-studio', version: 1, scope: 'merge', profiles: { active: list[0]?.id, list }, data };
  }

  // CSV v1 contains only validated tokens and numbers. No user-entered labels or notes.
  function setsCSV(doc) {
    if (storeIssue(doc)) throw new TypeError('Invalid training data');
    const rows = ['date,exercise_id,set_index,weight_kg,amount,unit,rpe'];
    const units = { '次': 'reps', '次/侧': 'reps_per_side', '秒': 'seconds', '米': 'meters' };
    for (const log of doc.logs || []) {
      if (log.id.startsWith('-')) throw new TypeError('Unsupported exercise ID');
      const sets = log.sets ?? [log];
      sets.forEach((s, i) => {
        if (!(s.r > 0)) return;
        rows.push([log.d, log.id, i + 1, s.w ?? '', s.r, units[s.unit] ?? '', s.rpe || ''].join(','));
      });
    }
    return rows.join('\r\n') + '\r\n';
  }

  function collect(profiles, readStore, readRaw) {
    const list = profiles.list.filter(p => !p.cloud).map(({ id, name, kind }) => ({ id, name, kind }));
    const active = list.some(p => p.id === profiles.active) ? profiles.active : list[0]?.id;
    const data = Object.create(null);
    for (const p of list) {
      const store = readStore(p.id);
      if (store) data[p.id] = store;
    }
    const settings = {};
    for (const key of preferences) {
      const value = readRaw(key);
      if (value !== null) settings[key] = value;
    }
    return { app: 'fit-studio', version: 1, exportedAt: new Date().toISOString(),
      profiles: { active, list }, data, settings };
  }
  // Only replace the registry after the profile writes. Roll back quota failures
  // synchronously, before any queued account sync can observe a partial import.
  function commit(storage, entries) {
    const previous = entries.map(([key]) => [key, storage.getItem(key)]);
    let count = 0;
    try {
      for (const [key, value] of entries) {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, value);
        count++;
      }
    } catch (error) {
      for (const [key, value] of previous.slice(0, count).reverse()) {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, value);
      }
      throw error;
    }
  }
  return { collect, valid, validStore, validProfile, backupIssue, storeIssue, accountIssue, preferences, commit,
    normalizeBackup, setsCSV, syncLimit, syncCapacity };
})();

// Node 服务端复用相同的文档校验，不加载浏览器或读写存储。
if (typeof module !== 'undefined' && module.exports) module.exports = Backup;
