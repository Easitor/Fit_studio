'use strict';

const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = ['exercises', 'plan', 'coach', 'equipment', 'training-tools', 'plan-advisor', 'backup', 'experience']
  .map(name => fs.readFileSync('js/' + name + '.js', 'utf8')).join('\n');
const { PLAN, EX, Coach, Equipment, T, A, Backup, Experience } = vm.runInNewContext(source +
  '\n({PLAN, EX, Coach, Equipment, T: TrainingTools, A: PlanAdvisor, Backup, Experience})');
assert.equal(PLAN.phaseOfWeek(1), 1);
assert.equal(PLAN.isDeload(4), true);
assert.ok(Equipment.items.length);
for (const primary of ['strength', 'hypertrophy', 'sport', 'fatloss']) {
  const q = { ...Coach.defaultQ(), primary, goals: [primary], blocked: [2], sport: 'basketball', sportDays: [3] };
  const p = Coach.buildPlan(Coach.generate(q));
  assert.equal(Backup.storeIssue({ planData: JSON.parse(JSON.stringify(p.meta)) }), '');
  assert.equal(Backup.storeIssue({ planData: { ...p.meta, weekMap: {} } }), 'planData');
  assert.equal(p.WEEK_MAP[2], 'R');
  assert.equal(p.WEEK_MAP[3], 'SP');
  const gym = Object.values(p.SESSIONS).filter(s => s.gym);
  assert.ok(gym.length);
  for (const s of gym) {
    assert.ok(s.ex.every(id => EX[id]));
    const variant = Coach.injurySession(s);
    assert.ok(variant.ex.length && variant.ex.every(id => EX[id]));
    assert.ok(variant.cooldown.length);
  }
}
for (const [pullups, target] of [[null, '先记录当前次数'], [0, '0 → 4个'], [8, '8 → 12个']]) {
  const plan = Coach.generate({ ...Coach.defaultQ(), pullups });
  assert.equal(plan.goals.find(goal => goal.label === '引体向上').target, target);
  assert.equal(Backup.storeIssue({ planData: JSON.parse(JSON.stringify(plan)) }), '');
}
assert.equal(T.loadPlates(85, 20, [20, 10, 2.5]).weight, 85);
assert.ok(T.warmupSteps(85, T.plateDefaults).every(step => step.w < 85));
const day = '2026-06-01';
const summary = T.summarizeWeek({
  dates: [day], days: { [day]: { gym: true, done: true } }, setsOf: x => [x], unitFor: () => '次',
  warmups: { [day]: { squat: [{ r: 8 }] } },
  logs: ['2026-05-30', day].map((d, i) => ({ d, id: 'bb-squat', w: 50, r: 6 + i }))
});
assert.equal(summary.completedGym, 1);
assert.equal(summary.improvements[0].before, 6);
assert.equal(summary.warmupSets, 1);
console.log('PASS plans, equipment, injury variants, warm-up, weekly progress');

const records = [
  { d: '2026-05-01', id: 'plank', r: 30 },
  { d: day, id: 'plank', sets: [{ r: 35, unit: '秒' }, { r: 0 }, null] },
  { d: day, id: 'plank', pain: true, sets: [{ r: 25, unit: '秒' }] },
  { d: '2026-04-01', id: 'plank', pain: true, sets: [] },
  { d: day, id: 'bb-row', sets: [{ w: 50, r: 5 }, { w: -1, r: 5 }] },
  { d: day, id: 'invalid', sets: [{ r: Infinity }] }
];
const setsOf = rec => rec.sets || [rec];
const history = T.exerciseHistory(records, setsOf);
assert.equal(history.size, 2);
assert.equal(history.get('bb-row')[0].sets.length, 1);
assert.deepEqual(Array.from(history.get('plank'), d => d.date), [day, '2026-05-01', '2026-04-01']);
assert.deepEqual(Array.from(history.get('plank')[0].sets, s => s.r), [35, 25]);
assert.ok(history.get('plank')[0].pain && history.get('plank')[2].pain);
const earlier = T.exerciseHistory(records, setsOf, 'plank', day);
assert.equal(earlier.size, 1);
assert.equal(earlier.get('plank')[0].sets[0].r, 30);
assert.equal(records[1].sets.length, 3);
console.log('PASS exercise history, same-day grouping, prior dates, legacy sets and pain flags');

const periods = [
  { date: '2026-03-10', sets: [{ w: 200, r: 10 }] },
  { date: '2026-03-09', sets: [{ w: 15, r: 5 }, { w: 20, r: 6, unit: '次/侧' }] },
  { date: '2026-03-08', sets: [], pain: true },
  { date: '2026-03-03', sets: [{ w: 30, r: 30, unit: '秒' }, { r: 50, unit: '米' }] },
  { date: '2026-03-02', sets: [{ w: 10, r: 5 }] },
  { date: '2026-02-24', sets: [{ w: 10, r: 6 }] },
  { date: '2026-02-23', sets: [{ w: 10, r: 8 }] }
];
const trend = T.exerciseTrend(periods, '2026-03-09', 7, '次');
assert.equal(trend.previousStart, '2026-02-24');
assert.equal(trend.current.sets, 4);
assert.equal(trend.current.days, 2);
assert.equal(trend.current.painDays, 1);
assert.equal(trend.current.volume.get('次'), 75);
assert.equal(trend.current.volume.get('次/侧'), 120);
assert.equal(trend.current.volume.size, 2);
assert.equal(trend.current.amounts.get('秒'), 30);
assert.equal(trend.current.amounts.get('米'), 50);
assert.equal(trend.previous.volume.get('次'), 110);
assert.equal(T.exerciseTrend(periods, '2026-03-09', 28, '次').current.sets, 7);
console.log('PASS rolling trends, calendar boundaries, pain-only days and unit isolation');

const metricsDay = (d, rpe) => ({ d, id: 'goblet-squat', sets: [1,2].map(() => ({ w: 12, r: 10, rpe })) });
const metrics = rows => T.dashboard(T.exerciseHistory(rows, setsOf), EX, () => '次', '2026-03-02', 7);
const week = [metricsDay('2026-03-02', 8), metricsDay('2026-02-24', 8)];
const older = [metricsDay('2026-02-23', 7), metricsDay('2026-02-17', 7)];
const result = metrics([...week, ...older, metricsDay('2026-03-03', 10), metricsDay('2026-02-16', 10)]);
assert.equal(result.days, 2);
assert.equal(result.sets, 4);
assert.equal(result.previousSets, 4);
assert.equal(result.volume, 480);
assert.equal(result.series[0].date, '2026-02-24');
assert.equal(result.muscles.length, 3);
assert.ok(result.muscles.every(m => m.sets === 4 && m.volume === 160));
assert.equal(result.fatigue.signal, 'rising');
assert.equal(metrics([metricsDay('2026-03-02', 9), metricsDay('2026-03-02', 9),
  metricsDay('2026-03-01', 0)]).fatigue.signal, 'sparse');
assert.equal(metrics([metricsDay('2026-03-01', 10)]).fatigue.flags[0].high, 2);
assert.equal(metrics([]).fatigue.signal, 'sparse');
assert.equal(metrics(week).fatigue.signal, 'steady');
assert.equal(metrics([week[0], metricsDay('2026-03-02', 9)]).fatigue.signal, 'sparse');
assert.equal(metrics([week[0], metricsDay('2026-03-01', 9)]).fatigue.signal, 'high');
assert.equal(metrics([...week, { d: '2026-03-01', id: 'plank', pain: true, sets: [] }]).fatigue.signal, 'pain');
assert.equal(metrics([...week, ...Array.from({ length: 3 }, () => metricsDay('2026-03-01', 0))]).fatigue.signal, 'sparse');
console.log('PASS dashboard calendar windows, muscle shares, RPE coverage, pain and effort signals');
const mixed = metrics([{ d: '2026-03-02', id: 'custom', sets: [
  { w: 5, r: 15, unit: '秒' }, { w: 5, r: 20, unit: '米' }, { w: 0, r: 8 }, { w: 5, r: 8, unit: '次/侧' }
] }]);
assert.equal(mixed.volume, 40);
assert.equal(mixed.muscles[0].group, 'unknown');
assert.equal(mixed.muscles[0].sets, 4);
assert.equal(T.setVolume({ w: 10, r: 30 }, '秒'), 0);
console.log('PASS weighted time, distance and bodyweight excluded from tonnage, unilateral reps counted once');

const target = { s: 2, r: '8–12' };
const sessions = (r, rpe) => ['25','18','11','04'].map(d => ({
  date: '2026-04-' + d, sets: [0,1].map(() => ({ w: 20, r, rpe, unit: '次' }))
}));
const signal = days => Coach.progression(days, target, '次').kind;
const strong = sessions(12, 7);
assert.equal(signal(strong), 'up');
assert.equal(signal(strong.slice(0, 1)), 'hold');
assert.equal(Coach.progression(strong, target, '次', true).kind, 'paused');
assert.equal(Coach.progression(strong, target, '秒').kind, 'other');
assert.equal(signal(sessions(12, 0)), 'missing');
assert.equal(signal(sessions(10, 9.5)), 'down');
strong[0].sets[1].r = 9;
assert.equal(signal(strong), 'hold');
strong[0].pain = true;
assert.equal(signal(strong), 'pain');
const flat = sessions(10, 8);
assert.equal(signal(flat), 'plateau');
assert.equal(signal(flat.slice(0, 3)), 'hold');
flat[0].sets.forEach(set => { set.rpe = 7; });
assert.equal(signal(flat), 'hold');
flat[0].sets[1].w = 22;
assert.equal(signal(flat), 'partial');
console.log('PASS progression checks every set, effort, pain, comparable days and possible plateau');

const rowId = 'bb-row';
const advice = logs => Coach.suggestions(PLAN, { logs, done: {}, ov: {}, wov: {} }, 1,
  '2026-04-26', [{ id: rowId, rx: target, sets: 2 }]).find(s => s.id === rowId);
const eligible = sessions(12, 7).map(d => ({ id: rowId, d: d.date, sets: d.sets }));
eligible.push({ id: rowId, d: '2026-05-01', pain: true });
assert.equal(advice(eligible).w, 22.5);
eligible[0].sets[1].rpe = 8;
assert.equal(advice(eligible.slice(0, 2)), undefined);
assert.equal(advice(eligible).kind, 'hint');
eligible.push({ id: rowId, d: '2026-04-25', pain: true });
assert.equal(advice(eligible).kind, 'swap');
console.log('PASS coach ignores future logs and checks all sets and same-day pain');

const lifts = [25, 20, 25, 10].map(w => ({ w, r: 5, id: rowId, d: '2026-04-01' }));
lifts[3].r = 10;
assert.deepEqual([...T.liftRecords(lifts)], [lifts[3], lifts[2]]);
assert.ok(T.liftRecords(lifts.slice(1, 2)).has(lifts[1]));
console.log('PASS manual lift PRs compare like repetitions and retain the first tie');

const prDays = T.exerciseHistory([
  { d: '2026-05-01', id: 'row', r: 6, w: 20 },
  { d: '2026-05-02', id: 'row', sets: [{ r: 8, w: 20 }, { r: 7, w: 20 }, { r: 50, unit: '秒' }] },
  { d: '2026-05-03', id: 'row', r: 8, w: 20 },
  { d: '2026-05-04', id: 'row', r: 9, w: 30 }
], setsOf).get('row');
const pr = T.personalRecords(prDays, '2026-05-03', '次');
assert.equal(pr.events.length, 2);
assert.equal(pr.records.find(r => r.unit === 'kg·次').value, 300);
assert.equal(pr.records.find(r => r.unit === 'kg').date, '2026-05-01');
assert.equal(pr.records.find(r => r.unit === '次').date, '2026-05-02');
assert.equal(pr.records.find(r => r.unit === '秒').value, 50);
assert.equal(T.personalRecords(prDays, '2026-05-04', '次').records.find(r => r.unit === 'kg').value, 30);
console.log('PASS dated PRs, ties, same-load best, time units and daily volume');

const context = { reference: day, scope: 'week', lowerKeys: [], catalog: EX, sessions: PLAN.SESSIONS,
  days: [{ target: day, date: day, label: '周一', weekday: 1, session: 'A',
    exercises: [{ id: 'bb-squat', sets: 4, reps: '8' }] }] };
const suggest = content => A.suggest([{ role: 'user', content }], context).changes;
const changes = suggest('宿舍徒手练 20 分钟');
assert.equal(A.validate(changes, context)[0].exercises[0].id, 'bw-squat');
assert.equal(A.validate(suggest('受伤了'), context, true)[0].session, 'R');
const dates = { ...context, days: [
  context.days[0],
  { ...context.days[0], weekday: 5, label: '周五', date: '2026-06-05', target: '2026-06-05' },
  { ...context.days[0], weekday: 6, label: '周六', date: '2026-06-06', target: '2026-06-06' }
] };
const ask = (...lines) => A.suggest(lines.map(content => ({ role: 'user', content })), dates);
const revised = ask('周五在宿舍练25分钟', '改成周六', '只有15分钟');
assert.equal(revised.changes[0].target, '2026-06-06');
assert.equal(revised.minutes, 15);
assert.equal(revised.changes[0].home, true);
assert.equal(ask('周五在宿舍练25分钟', '改到周六').changes.length, 2);
assert.equal(ask('下周五练25分钟').changes.length, 0);
assert.equal(ask('2026-07-01练25分钟').changes.length, 0);
assert.equal(ask('周五练25分钟', '2026-06-06只能练20分钟').changes[0].target, '2026-06-06');
console.log('PASS advisor corrections, time budget, multi-turn swap and out-of-week targets');
context.days[0].locked = true;
assert.equal(A.validate(changes, context), null);
const backup = Backup.collect({ active: 'cloud:other', list: [
  { id: 'me', name: 'Test', kind: 'me' }, { id: 'cloud:other', cloud: true }
] }, () => ({ logs: [] }), () => null);
assert.equal(backup.profiles.active, 'me');
assert.deepEqual(Object.keys(backup.data), ['me']);
assert.equal(backup.profiles.list.length, 1);
assert.ok(!('sync' in backup) && Backup.valid(backup));
for (const invalid of [null, [], { profiles: backup.profiles, data: [] }]) {
  assert.equal(Backup.valid(invalid), false);
}
backup.data.me.logs = 1;
assert.ok(!Backup.valid(backup));
console.log('PASS local assistant, locked dates, backup scope and import validation');

const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
assert.equal(manifest.display, 'standalone');
assert.equal(manifest.start_url, '.');
for (const icon of manifest.icons) {
  const bytes = fs.readFileSync(icon.src);
  assert.equal(bytes.readUInt32BE(16) + 'x' + bytes.readUInt32BE(20), icon.sizes);
}
console.log('PASS PWA manifest and PNG dimensions');

const data = new Map([['old', 'saved']]);
const disk = {
  getItem: key => data.get(key) ?? null,
  removeItem: key => data.delete(key),
  setItem(key, value) {
    if (key === 'full') throw new Error('quota');
    data.set(key, value);
  }
};
assert.throws(() => Backup.commit(disk, [['old', 'change'], ['new', 'insert'], ['full', 'stop']]), /quota/);
assert.deepEqual([...data], [['old', 'saved']]);
console.log('PASS simulated import quota rollback');

assert.equal(Backup.storeIssue({ stepSeconds: { [day]: { warmup: [15, 20] } },
  exDone: { [day]: ['plank'] }, warmupDone: { [day]: { plank: [{ w: 0, r: 10 }] } } }), '');
for (const [key, bad] of Object.entries({
  stepSeconds: { [day]: { item: [10, -5] } }, exDone: { [day]: {} },
  warmupDone: { [day]: { item: [null] } }, sessionNotes: { [day]: { plank: [1] } },
  planData: { v: 1 }, start: '2025-02-29', logs: [{ d: day, id: 'plank', sets: [{ rpe: 12 }] }]
})) assert.ok(Backup.storeIssue({ [key]: bad }).includes(key));
assert.equal(Backup.valid({ ...backup, version: 2 }), false);
assert.ok(Backup.accountIssue({ fitstudio_profiles: { list: [{ id: 'me', name: 'A' }, { id: 'me', name: 'B' }] } }));
console.log('PASS generated plan round trips, nested training fields and version protection');

const marker = '<img src=x onerror=alert(1)>';
const legacy = { d: day, id: 'bb-row', w: 12, r: 5 };
assert.ok(Backup.validStore({ logs: [legacy], lifts: [legacy], bw: [{ d: day, v: 70 }] }));
assert.ok(Backup.validStore({ logs: [{ ...legacy, sets: [{ w: 10, r: 5 }] }] }));
for (const bad of [
  { bw: [{ d: '2025-02-29', v: 70 }] }, { lifts: [{ ...legacy, w: marker }] },
  { logs: [{ ...legacy, sets: [{ w: marker }] }] }, { lifts: [{ ...legacy, id: marker }] },
  { logs: [{ ...legacy, sets: [null] }] }, { logs: [{ ...legacy, id: marker }] },
  { lifts: [{ ...legacy, d: marker }] }, { bw: [{ d: day, v: Infinity }] }
]) {
  backup.data.me = bad;
  assert.equal(Backup.valid(backup), false);
}
assert.doesNotMatch(JSON.stringify(PLAN.INJURY), /右手|伤手/);
assert.doesNotMatch(JSON.stringify(Coach.injurySession(PLAN.SESSIONS.A)), /右手|伤手/);
console.log('PASS nested backup records, legacy support and neutral injury template');

const motion = vm.runInNewContext(fs.readFileSync('js/motion.js', 'utf8') + '\nMotion');
for (const [id, ex] of Object.entries(EX)) {
  const values = t => JSON.stringify(motion.pose(id, ex, t));
  const points = t => Array.from(values(t).matchAll(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/g), m => Number(m[0]));
  const steps = motion.lesson(id, ex);
  assert.equal(steps[0].t, 0, id);
  assert.ok(steps.every(({ t, label }, i) => t < 1 && (!i || t > steps[i-1].t) && /[一-龥]/.test(label)), id);
  steps.forEach((step, i) => {
    assert.equal(motion.stepAt(steps, step.t), i, id);
    assert.ok(!values(step.t).includes('null'), id);
  });
  const first = points(0);
  assert.ok(first.length >= 30, id);
  assert.ok(first.every((x,i) => Math.abs(x-points(0.999999)[i]) < 0.1), id);
  const seen = new Set();
  for (let i=0;i<120;i++) {
    const frame = values(i/120);
    assert.ok(!frame.includes('null'), id);
    seen.add(frame);
  }
  assert.ok(seen.size > 25, id);
}
console.log('PASS continuous rig sampling and loop closure for 43 exercises');

{
  const days = new Map([
    ['a', ['2028-03-02','2028-03-01','2028-02-29','2028-02-28','2028-02-26'].map(date => ({date, sets:[{}]}))],
    ['b', [{ date:'2028-02-29', sets:[{},{}] }, { date:'2028-02-27', sets:[], pain:true }]]
  ]);
  const result = Experience.summary(days, '2028-03-01', '2028-02-29');
  assert.equal(result.streak, 3);
  assert.deepEqual(Array.from(result.counts), [2,1]);
  assert.equal(Experience.summary(days, '2028-03-01', '2028-03-02').counts.length, 0);
  assert.equal(Experience.summary(days, '2028-03-03', '').streak, 4);
  assert.equal(Experience.summary(days, '2028-03-04', '').streak, 0);
  assert.equal(Experience.summary(new Map(), '2028-03-01', '').streak, 0);
  console.log('PASS daily streak, leap day, pain-only gap, future exclusion and anonymous share counts');
}
