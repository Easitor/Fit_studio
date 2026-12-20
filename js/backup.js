'use strict';

const Backup = (() => {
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
  const set = row => record(row) && ['w', 'r', 'rpe'].every(k => row[k] == null || Number.isFinite(row[k]));
  const rules = {
    bw: x => Number.isFinite(x.v),
    lifts: x => exercise(x.id) && Number.isFinite(x.w) && Number.isFinite(x.r),
    logs: x => exercise(x.id) && set(x) && (x.sets == null || (Array.isArray(x.sets) && x.sets.every(set)))
  };
  function validStore(doc) {
    return record(doc) && Object.entries(rules).every(([key, check]) => doc[key] == null ||
      (Array.isArray(doc[key]) && doc[key].every(x => record(x) && date(x.d) && check(x))));
  }

  function valid(backup) {
    if (!record(backup)) return false;
    const { profiles, data } = backup;
    if (!record(data) || !Array.isArray(profiles?.list)) return false;
    const ids = new Set();
    for (const p of profiles.list) {
      if (p?.cloud) continue;
      if (!validProfile(p) || ids.has(p.id)) return false;
      ids.add(p.id);
      if (!Object.hasOwn(data, p.id)) continue; // profiles without saved workouts
      if (!validStore(data[p.id])) return false;
    }
    return ids.size > 0;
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
  return { collect, valid, validStore, validProfile, preferences, commit };
})();
