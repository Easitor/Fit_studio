/* Short sessions, warm-ups, plate loading and weekly review. */
const TrainingTools = (() => {
  const plateDefaults = { bar: 20, plates: [20, 15, 10, 5, 2.5, 1.25] };

  function minutesFor(items, warmupMinutes) {
    const seconds = items.reduce((total, item) => {
      const target = String(item.rx.r);
      const range = target.match(/^(\d+)(?:[–-](\d+))?\s*(秒|分钟)/);
      const work = range ? Number(range[2] || range[1]) * (range[3] === "分钟" ? 60 : 1) : target.includes('/侧') ? 55 : 40;
      return total + item.sets * work + Math.max(0, item.sets - 1) * (item.rx.rest ?? 90) + 45;
    }, 0);
    return Math.ceil(warmupMinutes + seconds / 60);
  }

  function shorten(items, warmupMinutes, limit) {
    const full = items.map(item => ({ ...item, sets: item.rx.s }));
    if (!limit || minutesFor(full, warmupMinutes) <= limit || !items.length) return full;
    const priority = [...items.filter(item => item.main), ...items.filter(item => !item.main)];
    const chosen = priority.filter(item => item.completedSets > 0)
      .map(item => ({ ...item, sets: Math.max(1, Math.min(item.rx.s, item.completedSets)) }));
    for (const item of priority) {
      if (item.completedSets > 0) continue;
      const candidate = { ...item, sets: Math.min(2, item.rx.s) };
      if (item.main && minutesFor([...chosen, candidate], warmupMinutes) > limit) candidate.sets = 1;
      if (minutesFor([...chosen, candidate], warmupMinutes) <= limit) chosen.push(candidate);
    }
    if (!chosen.length) chosen.push({ ...priority[0], sets: 1 });
    for (const item of chosen) {
      while (item.sets < item.rx.s) {
        item.sets++;
        if (minutesFor(chosen, warmupMinutes) <= limit) continue;
        item.sets--;
        break;
      }
    }
    const selected = new Map(chosen.map(item => [item.original, item]));
    return items.map(item => selected.get(item.original)).filter(Boolean);
  }

  function loadPlates(target, bar, plates) {
    if (![target, bar].every(n => Number.isFinite(n) && n >= 0 && n <= 1000) || target < bar) return null;
    const barCents = Math.round(bar * 100);
    const targetCents = Math.floor(target * 100 + 1e-8);
    if (targetCents < barCents) return null;
    const side = Math.floor((targetCents - barCents) / 2);
    const sizes = [...new Set(plates.filter(n => Number.isFinite(n) && n >= 0.25 && n <= 100)
      .map(n => Math.round(n * 100)))].sort((a, b) => b - a);
    const count = new Array(side + 1).fill(Infinity);
    const last = new Array(side + 1);
    count[0] = 0;
    for (let total = 1; total <= side; total++) {
      for (const size of sizes) {
        if (size > total || count[total - size] + 1 >= count[total]) continue;
        count[total] = count[total - size] + 1;
        last[total] = size;
      }
    }
    let achieved = side;
    while (achieved > 0 && !last[achieved]) achieved--;
    const perSide = {};
    for (let n = achieved; n > 0; n -= last[n]) {
      const kg = last[n] / 100;
      perSide[kg] = (perSide[kg] || 0) + 1;
    }
    return {
      weight: (barCents + achieved * 2) / 100,
      perSide: Object.entries(perSide).map(([kg, quantity]) => [Number(kg), quantity])
        .sort(([a], [b]) => b - a)
    };
  }

  function warmupSteps(weight, plateSettings) {
    if (!Number.isFinite(weight) || weight <= 0) return [];
    const steps = [];
    const add = (w, reps) => {
      if (w < weight && !steps.some(step => step.w === w)) steps.push({ w, r: reps });
    };
    if (plateSettings && plateSettings.bar > 0) add(plateSettings.bar, 8);
    for (const [ratio, reps] of [[0.5, 8], [0.7, 5], [0.85, 3]]) {
      const target = weight * ratio;
      const load = plateSettings ? loadPlates(target, plateSettings.bar, plateSettings.plates) : null;
      if (plateSettings && !load) continue;
      add(load ? load.weight : Math.floor(target * 2) / 2, reps);
    }
    return steps;
  }

  function summarizeWeek({ dates, days, logs, setsOf, warmups, unitFor }) {
    const dateSet = new Set(dates);
    const workouts = new Map();
    const past = new Map();
    const present = new Map();
    let sets = 0;
    let warmupSets = 0;

    for (const rec of logs) {
      if (!rec.d || rec.d > dates[dates.length - 1]) continue;
      const inWeek = dateSet.has(rec.d);
      for (const set of setsOf(rec)) {
        const r = Number(set.r), w = Number(set.w) || 0;
        if (!Number.isFinite(r) || !Number.isFinite(w) || r <= 0 || w < 0) continue;
        if (inWeek) {
          sets++;
          if (!workouts.has(rec.d)) workouts.set(rec.d, new Set());
          workouts.get(rec.d).add(rec.id);
        }
        const unit = unitFor(rec.id);
        const measurements = [[`${rec.id}|r|${w}`, { id: rec.id, value: r, unit, r, w }]];
        if (unit.startsWith('次') && w > 0) measurements.push([`${rec.id}|w|${r}`, { id: rec.id, value: w, unit: 'kg', r, w }]);
        const best = inWeek ? present : past;
        for (const [key, record] of measurements) {
          if (!best.has(key) || record.value > best.get(key).value) best.set(key, record);
        }
      }
    }
    const improvements = new Map();
    for (const [key, record] of present) {
      const previous = past.get(key);
      if (!previous || record.value <= previous.value) continue;
      const change = (record.value - previous.value) / previous.value;
      if (!improvements.has(record.id) || improvements.get(record.id).change < change) {
        improvements.set(record.id, { ...record, before: previous.value, change });
      }
    }

    const summary = dates.map(date => {
      const day = days[date];
      const exercises = workouts.get(date)?.size || 0;
      warmupSets += Object.values(warmups[date] || {}).reduce((total, rows) => total + rows.length, 0);
      return { ...day, date, exercises };
    });
    return {
      days: summary,
      plannedGym: summary.filter(day => day.gym).length,
      completedGym: summary.filter(day => day.gym && day.done).length,
      loggedGym: summary.filter(day => day.gym && day.exercises && !day.done).length,
      court: summary.filter(day => day.court?.practice).length,
      matches: summary.filter(day => day.court?.game).length,
      sets,
      warmupSets,
      improvements: [...improvements.values()].sort((a, b) => b.change - a.change)
    };
  }

  const validSet = set => {
    const reps = Number(set?.r), weight = Number(set?.w ?? 0);
    return Number.isFinite(reps) && reps > 0 && Number.isFinite(weight) && weight >= 0;
  };

  // 同日分次记录合并展示。记组面板只取当前训练日之前的数据。
  function exerciseHistory(logs, setsOf, onlyId, before) {
    const grouped = new Map();
    for (const rec of logs) {
      if (typeof rec?.id !== 'string' || !rec.id || (onlyId && rec.id !== onlyId)) continue;
      if (typeof rec.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(rec.d) || (before && rec.d >= before)) continue;
      const sets = setsOf(rec).filter(validSet);
      if (!sets.length && !rec.pain) continue;
      if (!grouped.has(rec.id)) grouped.set(rec.id, new Map());
      const days = grouped.get(rec.id);
      if (!days.has(rec.d)) days.set(rec.d, { date: rec.d, sets: [], pain: false });
      const day = days.get(rec.d);
      for (const set of sets) day.sets.push(set);
      if (rec.pain) day.pain = true;
    }
    const history = new Map();
    for (const [id, days] of grouped) {
      history.set(id, Array.from(days.values()).sort((a,b) => b.date.localeCompare(a.date)));
    }
    return history;
  }

  // 按本地日历日期的序号划分等长窗口，不受夏令时和浏览器时区影响。
  function exerciseTrend(days, end, span, fallback) {
    const until = Date.parse(end);
    const period = () => ({ days: 0, sets: 0, peak: 0, painDays: 0, amounts: new Map(), volume: new Map() });
    const current = period(), previous = period();
    for (const day of days) {
      const age = (until - Date.parse(day.date)) / 86400000;
      if (!Number.isInteger(age) || age < 0 || age >= span * 2) continue;
      const target = age < span ? current : previous;
      if (day.pain) target.painDays++;
      if (!day.sets.length) continue;
      target.days++;
      for (const set of day.sets) {
        const unit = set.unit || fallback;
        const r = Number(set.r), w = Number(set.w || 0);
        target.sets++;
        target.peak = Math.max(target.peak, w);
        if (!['次', '次/侧', '秒', '米'].includes(unit)) continue;
        target.amounts.set(unit, (target.amounts.get(unit) || 0) + r);
        if (w > 0 && unit.startsWith('次')) target.volume.set(unit, (target.volume.get(unit) || 0) + w * r);
      }
    }
    const date = offset => new Date(until - offset * 86400000).toISOString().slice(0, 10);
    return { current, previous, start: date(span - 1), previousStart: date(2 * span - 1), previousEnd: date(span) };
  }

  // 截至所选日逐日扫描。按单位隔离，平纪录保留首次日期。
  function personalRecords(days, end, fallback) {
    const best = new Map(), events = [];
    function track(key, label, value, date, unit) {
      const previous = best.get(key);
      if (!Number.isFinite(value) || value <= 0 || (previous && value <= previous.value)) return;
      const entry = { label, value, unit, date, before: previous?.value };
      best.set(key, entry);
      if (previous) events.push(entry);
    }
    for (const day of days.slice().reverse()) {
      if (day.date > end) continue;
      const groups = new Map();
      for (const set of day.sets) {
        const unit = set.unit || fallback;
        if (!['次', '次/侧', '米', '秒'].includes(unit)) continue;
        const w = Number(set.w || 0), r = Number(set.r);
        if (!groups.has(unit)) groups.set(unit, { peak: 0, volume: 0, loads: new Map() });
        const group = groups.get(unit);
        group.peak = Math.max(group.peak, w);
        group.loads.set(w, Math.max(group.loads.get(w) || 0, r));
        if (unit.startsWith('次')) group.volume += w * r;
      }
      for (const [unit, group] of groups) {
        track(unit + ':peak', '单组最大重量（' + unit + '）', group.peak, day.date, 'kg');
        track(unit + ':volume', '单日容量', Number(group.volume.toFixed(6)), day.date, 'kg·' + unit);
        for (const [w, amount] of group.loads) {
          track(unit + ':' + w, (w ? w + ' kg' : '无外部负重') + ' 单组', amount, day.date, unit);
        }
      }
    }
    return { records: [...best.values()].sort((a,b) => b.date.localeCompare(a.date)), events: events.reverse() };
  }

  // 主项手工记录按动作和次数分别比较，不并入训练日容量。新记录排在数组前面。
  function liftRecords(lifts) {
    const best = new Map();
    for (let i = lifts.length - 1; i >= 0; i--) {
      const row = lifts[i];
      const key = row.id + ':' + row.r;
      const old = best.get(key);
      if (!old || row.w > old.w || (row.w === old.w && row.d < old.d)) best.set(key, row);
    }
    return new Set(best.values());
  }

  // 容量只计外部负重 × 次数。计时、距离和徒手仍计入正式组。
  function setVolume(set, fallback) {
    const unit = set.unit || fallback;
    const value = Number(set.w) * Number(set.r);
    return (unit === '次' || unit === '次/侧') && validSet(set) && Number.isFinite(value) ? value : 0;
  }

  function dashboard(history, catalog, unitFor, end, span) {
    const until = Date.parse(end);
    const stamp = age => new Date(until - age * 86400000).toISOString().slice(0, 10);
    const series = Array.from({ length: span }, (_, i) => ({ date: stamp(span - i - 1), sets: 0, volume: 0 }));
    const muscles = new Map(), events = [], flags = new Map();
    const week = () => ({ days: new Set(), ratedDays: new Set(), sets: 0, rated: 0, effort: 0, high: 0, pain: new Set() });
    const recent = week(), prior = week();
    let sets = 0, volume = 0, previousSets = 0;
    for (const [id, days] of history) {
      const fallback = unitFor(id);
      const tags = Object.hasOwn(catalog, id) ? catalog[id].muscles : null;
      const groups = tags?.length ? [...new Set(tags)] : ['unknown'];
      if (days.some(d => d.date >= series[0].date && d.date <= end)) {
        const records = personalRecords(days, end, fallback);
        for (const event of records.events) if (event.date >= series[0].date) events.push({ ...event, id });
      }
      for (const day of days) {
        const age = (until - Date.parse(day.date)) / 86400000;
        if (!Number.isInteger(age) || age < 0 || age >= 2 * span) continue;
        if (age < 14) {
          const bucket = age < 7 ? recent : prior;
          const flag = flags.get(day.date) || { date: day.date, pain: false, high: 0 };
          if (day.pain) flag.pain = true;
          if (day.pain) bucket.pain.add(day.date);
          if (day.sets.length) bucket.days.add(day.date);
          bucket.sets += day.sets.length;
          for (const set of day.sets) if (Number.isFinite(set.rpe) && set.rpe > 0 && set.rpe <= 10) {
            bucket.ratedDays.add(day.date);
            bucket.rated++;
            bucket.effort += set.rpe;
            if (set.rpe >= 9) { bucket.high++; flag.high++; }
          }
          if (age < 7 && (flag.pain || flag.high)) flags.set(day.date, flag);
        }
        if (age >= span) { previousSets += day.sets.length; continue; }
        const entry = series[span - age - 1];
        for (const set of day.sets) {
          const load = setVolume(set, fallback);
          sets++; volume += load;
          entry.sets++; entry.volume += load;
          for (const group of groups) {
            if (!muscles.has(group)) muscles.set(group, { group, sets: 0, volume: 0, days: new Set() });
            const muscle = muscles.get(group);
            muscle.sets++;
            muscle.days.add(day.date);
            muscle.volume += load / groups.length;
          }
        }
      }
    }
    const enough = w => w.ratedDays.size >= 2 && w.rated >= 4 && w.rated * 2 >= w.sets;
    const average = w => w.rated ? w.effort / w.rated : null;
    const rise = enough(prior) && average(recent) - average(prior) >= 1 && recent.sets >= prior.sets;
    const signal = recent.pain.size ? 'pain' : !enough(recent) ? 'sparse' :
      recent.high * 2 >= recent.rated ? 'high' : rise ? 'rising' : 'steady';
    return { series, sets, volume, previousSets, days: series.filter(d => d.sets).length,
      muscles: [...muscles.values()].sort((a,b) => b.sets - a.sets || b.volume - a.volume),
      events: events.sort((a,b) => b.date.localeCompare(a.date)),
      fatigue: { signal, flags: [...flags.values()].sort((a,b) => Number(b.pain) - Number(a.pain) || b.date.localeCompare(a.date)),
        recent, prior, mean: average(recent), previousMean: average(prior) } };
  }

  function summarizeTrainingDays(dates, store, setsOf) {
    const days = new Map(dates.map(date => {
      const checks = Array.isArray(store.exDone[date]) ? store.exDone[date].filter(id => typeof id === 'string') : [];
      const warmupSets = Object.values(store.warmupDone[date] || {}).reduce((count, rows) =>
        count + (Array.isArray(rows) ? rows.filter(validSet).length : 0), 0);
      return [date, {
        timedRounds: Object.values(store.stepSeconds?.[date] || {}).some(rounds => Array.isArray(rounds) && rounds.length),
        sets: 0,
        exercises: new Map(checks.map(id => [id, 0])),
        completed: Boolean(store.done[date]),
        lifts: [],
        practice: Boolean(store.courtByDay[date]?.practice),
        game: Boolean(store.courtByDay[date]?.game),
        warmupSets,
        prepSteps: Array.isArray(store.prepDone[date]) ? store.prepDone[date].length : 0,
        recoverySteps: Array.isArray(store.coolDone[date]) ? store.coolDone[date].length : 0
      }];
    }));
    for (const record of store.logs) {
      const day = days.get(record?.d);
      if (!day || !record.id) continue;
      const count = setsOf(record).filter(validSet).length;
      if (!count) continue;
      day.sets += count;
      day.exercises.set(record.id, (day.exercises.get(record.id) || 0) + count);
    }
    for (const lift of store.lifts) {
      const day = days.get(lift?.d);
      if (day && lift.id && validSet(lift)) day.lifts.push(lift);
    }
    for (const day of days.values()) {
      const active = day.completed || day.exercises.size || day.lifts.length || day.practice || day.game ||
        day.timedRounds || day.warmupSets || day.prepSteps || day.recoverySteps;
      day.level = day.sets >= 13 ? 4 : day.sets >= 8 ? 3 : day.sets >= 4 ? 2 : active ? 1 : 0;
    }
    return days;
  }

  return { minutesFor, shorten, loadPlates, plateDefaults, warmupSteps, summarizeWeek, summarizeTrainingDays, exerciseHistory, exerciseTrend, personalRecords, liftRecords, setVolume, dashboard };
})();
