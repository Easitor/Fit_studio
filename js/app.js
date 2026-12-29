/* ============================================================
 * app.js — Fit Studio 交互逻辑（多档案版）
 * 档案：me = 固定篮球计划；custom = 问卷生成的自定义计划
 * 每个档案独立 localStorage 数据；计划对象统一接口 PL
 * ============================================================ */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const localStorage = Account.storage;
  const overlays = [];
  function showOverlay(id, focusId) {
    const panel = $(id);
    if (panel.classList.contains('open')) return;
    const trigger = document.activeElement;
    const previous = overlays.at(-1);
    if (previous) previous.panel.inert = true;
    document.querySelector('.app').inert = $('bottomNav').inert = true;
    overlays.push({panel, trigger});
    panel.inert = false;
    panel.classList.add('open');
    $(focusId).focus({preventScroll:true});
  }
  function hideOverlay(id) {
    const i = overlays.findIndex(item => item.panel.id === id);
    if (i < 0) return;
    const [{panel, trigger}] = overlays.splice(i,1);
    panel.classList.remove('open');
    panel.inert = true;
    if (i < overlays.length) return;
    const parent = overlays.at(-1);
    if (parent) parent.panel.inert = false;
    else document.querySelector('.app').inert = $('bottomNav').inert = false;
    trigger.focus({preventScroll:true});
    if (document.activeElement === document.body && id === 'logModal') $('btnStartWorkout').focus({preventScroll:true});
  }
  const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const KEY = 'fitstudio_v1';
  const PKEY = 'fitstudio_profiles';

  /* ---------- 旧站数据迁移（#migrate=base64url） ----------
   * 旧静态站把 localStorage 数据编码进 URL 带过来；
   * 合并规则：记录类数组取并集去重，设置类本地优先，档案不覆盖只补齐。 */
  let migratedInfo = null;
  (function consumeMigration() {
    const m = location.hash.match(/migrate=([A-Za-z0-9_\-]+)/);
    if (!m) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
    try {
      if (!confirm('是否合并旧站档案？仅接受来自自己的迁移链接，启用同步时合并内容也会上传。')) return;
      const bin = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
      const payload = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
      if (!payload || payload.v !== 1 || !payload.data) throw new Error('bad payload');
      const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
      const parse = raw => { try { const o = JSON.parse(raw); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } };
      const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 配额满时尽力而为 */ } };
      let profileCount = 0;
      const impReg = payload.profiles;
      if (impReg && Array.isArray(impReg.list)) {
        const base = parse(read(PKEY)) || { active: 'me', list: [] };
        if (!Array.isArray(base.list)) base.list = [];
        for (const p of impReg.list) {
          if (!Backup.validProfile(p)) continue;
          if (!base.list.find(x => x.id === p.id)) { base.list.push({ id: p.id, name: p.name, kind: p.kind }); profileCount++; }
        }
        if (!base.list.length) base.list.push({ id: 'me', name: '示例 · 篮球计划', kind: 'me' });
        if (!base.list.find(x => x.id === base.active)) base.active = base.list[0].id;
        write(PKEY, base);
      }
      const ARR = ['bw', 'lifts', 'logs'];
      const MAPS = ['done', 'exDone', 'tests', 'ov', 'wov', 'rxov', 'exSwap', 'rm', 'rmLock',
        'durationByDay', 'warmupDone', 'prepDone', 'coolDone', 'stepSeconds', 'exerciseNotes', 'sessionNotes', 'courtByDay', 'advisorDates', 'advisorWeek'];
      let dataCount = 0;
      for (const key of Object.keys(payload.data)) {
        if (!/^fitstudio_(v1|data_[A-Za-z0-9_\-]+)$/.test(key) || key.includes('cloud:')) continue;
        const imp = parse(payload.data[key]);
        if (!Backup.validStore(imp)) continue;
        const loc = parse(read(key));
        if (!loc) { write(key, imp); dataCount++; continue; }
        const merged = Object.assign({}, imp, loc);
        for (const k of ARR) {
          const a = Array.isArray(imp[k]) ? imp[k] : [], b = Array.isArray(loc[k]) ? loc[k] : [];
          const seen = new Set(b.map(x => JSON.stringify(x)));
          merged[k] = b.concat(a.filter(x => !seen.has(JSON.stringify(x))));
        }
        for (const k of MAPS) {
          const a = imp[k] && typeof imp[k] === 'object' && !Array.isArray(imp[k]) ? imp[k] : {};
          const b = loc[k] && typeof loc[k] === 'object' && !Array.isArray(loc[k]) ? loc[k] : {};
          merged[k] = Object.assign({}, a, b);
        }
        if (imp.start && (!loc.start || imp.start < loc.start)) merged.start = imp.start;
        if (loc.planData == null && imp.planData != null) merged.planData = imp.planData;
        write(key, merged); dataCount++;
      }
      migratedInfo = { profiles: profileCount, data: dataCount };
    } catch (e) { migratedInfo = { error: true }; }
  })();

  /* ---------- 日期工具 ---------- */
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fromISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const mondayOf = d => { const x = new Date(d); const wd = (x.getDay() + 6) % 7; return addDays(x, -wd); };
  let todayISO = iso(new Date());
  const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
  function trainingDate(dateStr) {
    const d = fromISO(dateStr);
    return `${d.getMonth() + 1}月${d.getDate()}日 · 周${WEEKDAYS[d.getDay()]}`;
  }

  /* ---------- 存储安全层 ----------
   * 主键写成功后把上一版完好数据滚存到「:bak」；主键损坏时自动回退一版并提示。
   * 写入失败（配额满等）不再抛错中断交互：内存数据保留 + 常驻提示 + 一键导出。 */
  const BAK = k => k + ':bak';
  const readRaw = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const parseObj = raw => { try { const o = JSON.parse(raw); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } };
  let storageProblem = '';  /* '' | 'quota' */
  let recoverNotice = '';
  function writeKey(key, val) {
    const prev = readRaw(key);
    try { localStorage.setItem(key, val); }
    catch (e) { storageProblem = 'quota'; return false; }
    if (prev && prev !== val) { try { localStorage.setItem(BAK(key), prev); } catch (e) { /* 备份尽力而为 */ } }
    return true;
  }

  /* ---------- 档案注册表 ---------- */
  let profiles;
  {
    let p = parseObj(readRaw(PKEY));
    if (!p || !Array.isArray(p.list) || !p.list.length) {
      const bak = parseObj(readRaw(BAK(PKEY)));
      if (bak && Array.isArray(bak.list) && bak.list.length) {
        p = bak; recoverNotice = '档案列表曾损坏，已从自动备份恢复。';
        try { localStorage.setItem(PKEY, JSON.stringify(p)); } catch (e) { /* 忽略 */ }
      }
    }
    profiles = (p && Array.isArray(p.list) && p.list.length) ? p
      : { active: 'me', list: [{ id: 'me', name: '示例 · 篮球计划', kind: 'me' }, { id: 'friend', name: '我的计划', kind: 'custom' }] };
    if (!profiles.list.find(x => x.id === profiles.active)) profiles.active = profiles.list[0].id;
    try { if (!readRaw(PKEY)) localStorage.setItem(PKEY, JSON.stringify(profiles)); } catch (e) { /* 忽略 */ }
  }
  const saveProfiles = () => {
    const ok = writeKey(PKEY, JSON.stringify(profiles));
    if (!ok) quotaToast();
    return ok;
  };
  const activeProfile = () => profiles.list.find(p => p.id === profiles.active) || profiles.list[0];
  const dataKey = id => id === 'me' ? KEY : 'fitstudio_data_' + id;
  /* 档案列表被替换/撤销时，清掉不再属于任何档案的数据键，避免孤儿数据残留或同号复活 */
  function pruneDataKeys(oldIds, newIds) {
    for (const id of oldIds) if (!newIds.includes(id)) {
      try { localStorage.removeItem(dataKey(id)); localStorage.removeItem(BAK(dataKey(id))); } catch (e) { /* 忽略 */ }
    }
  }

  /* ---------- 当前档案数据 ---------- */
  let store = null, PL = null;
  const pendingStores = new Map();
  function normalize(s) {
    for (const k of ['done', 'exDone', 'tests', 'ov', 'wov', 'rxov', 'exSwap', 'rm', 'rmLock',
      'durationByDay', 'warmupDone', 'prepDone', 'coolDone', 'stepSeconds', 'exerciseNotes', 'sessionNotes', 'courtByDay', 'advisorDates', 'advisorWeek']) {
      if (!s[k] || typeof s[k] !== 'object' || Array.isArray(s[k])) s[k] = {};
    }
    for (const k of ['bw', 'lifts', 'logs']) if (!Array.isArray(s[k])) s[k] = [];
    if (s.forceDeload == null) s.forceDeload = null;
    if (s.injuryWeek == null) s.injuryWeek = false;
    if (s.injuryOffAt === undefined) s.injuryOffAt = null;
    if (s.planData === undefined) s.planData = null;
    if (!s.start) s.start = todayISO;
    return s;
  }
  function loadStore(id) {
    if (pendingStores.has(id)) return pendingStores.get(id);
    const key = dataKey(id);
    const raw = readRaw(key);
    let s = parseObj(raw);
    if (!s) {
      const bak = parseObj(readRaw(BAK(key)));
      if (bak) {
        s = bak;
        const nm = (profiles.list.find(p => p.id === id) || {}).name || id;
        if (raw !== null) recoverNotice = `「${nm}」的数据曾损坏，已从自动备份恢复（最多回退一次保存）。建议导出备份留底。`;
        try { localStorage.setItem(key, JSON.stringify(s)); } catch (e) { /* 忽略 */ }
      }
    }
    s = normalize(s || { start: todayISO });
    if (!readRaw(BAK(key))) { try { localStorage.setItem(BAK(key), JSON.stringify(s)); } catch (e) { /* 忽略 */ } }
    return s;
  }
  const save = (nextStore = store) => {
    const ok = writeKey(dataKey(profiles.active), JSON.stringify(nextStore));
    if (!ok) {
      if (nextStore === store) pendingStores.set(profiles.active, store);
      quotaToast();
    }
    else {
      store = nextStore;
      pendingStores.delete(profiles.active);
      storageProblem = pendingStores.size ? 'quota' : '';
      renderStatus();
    }
    if (ok || nextStore === store) {
      if (!Account.user) Sync.markDirty();
      if ($('page-track').classList.contains('active')) renderTrainingHeatmap();
    }
    return ok;
  };
  function quotaToast() {
    renderStatus();
    toast('⚠ 浏览器存储空间不足：修改暂存内存，请导出备份或清理旧记录', '导出备份', () => openExport());
  }

  /* ---------- 云档案只读守卫 ---------- */
  const isRo = () => !!activeProfile().cloud;
  function guard() {
    if (isRo()) { toast(`云档案只读：这是 ${activeProfile().owner || '对方'} 的数据`); return true; }
    return false;
  }

  /* ---------- 周期 ---------- */
  function weekIndex(date = todayISO) {
    const total = PL && PL.meta ? PL.meta.weeks : 12;
    const days = Coach.dayDiff(date, store.start);
    return Math.min(total, Math.max(1, Math.floor(days / 7) + 1));
  }

  /* ---------- 处方（含自动校准与手动覆盖） ---------- */
  function getRx(id, date = todayISO) {
    const w = weekIndex(date);
    let rx;
    if (PL === PLAN && !PLAN.RX[id]) rx = { s: 3, r: '8–12', rpe: 7, rest: 90, phase: PLAN.phaseOfWeek(w) };
    else rx = PL.rxFor(id, w);
    /* 1RM 自动校准 → 工作重量。手动指定重量(wov)永远优先；计时/计距离动作不适用 */
    const cal = store.rm && store.rm[id];
    if (cal && cal.v > 0 && !store.wov[id] && !/秒|分钟|米/.test(String(rx.r))) {
      const nw = Coach.rmWeight(PL, id, cal.v, rx.phase || PL.phaseOfWeek(w));
      if (nw > 0) { rx.w = nw; rx.wAuto = true; rx.rm = cal.v; }
    }
    const ov = store.rxov[id];
    if (ov) { if (ov.s) rx.s = ov.s; if (ov.r) rx.r = ov.r; rx.manual = true; }
    if (store.wov[id]) { rx.w = store.wov[id]; rx.wManual = true; }
    if (store.forceDeload === w && !rx.deload) { rx.s = Math.max(2, rx.s - 1); rx.rpe = Math.max(4, (rx.rpe || 7) - 2); rx.deload = true; }
    /* 伤病周：下肢动作强制徒手、RPE 封顶 7、取消测试，保护患处 */
    if (injuryActive()) {
      if (INJURY_BW_SET.has(id)) { rx.bw = true; rx.w = 0; delete rx.wManual; delete rx.wAuto; }
      if (rx.rpe) rx.rpe = Math.min(rx.rpe, 7);
      delete rx.test;
    }
    return rx;
  }

  /* ---------- Toast（可带一个操作按钮，如「撤销」） ---------- */
  let toastTimer, toastLock = 0;
  function toast(msg, actLabel, actFn) {
    /* 存储告警优先：6 秒内不被普通成功提示盖掉，避免用户错过「没写进磁盘」 */
    if (toastLock > Date.now() && !/^⚠/.test(msg)) return;
    if (/^⚠/.test(msg)) toastLock = Date.now() + 6000;
    const t = $('toast');
    t.textContent = msg;
    if (actLabel && actFn) {
      const b = document.createElement('button');
      b.className = 'toast-act'; b.textContent = actLabel;
      b.onclick = () => { clearTimeout(toastTimer); t.classList.remove('show'); actFn(); };
      t.appendChild(b);
    }
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), actLabel ? 6000 : 2400);
  }

  /* ---------- 播放器 ---------- */
  function makePlayer(canvas, scrub) {
    const ctx = canvas.getContext('2d');
    const P = { exId: null, playing: true, speed: 1, glow: true, view: 'motion', t: 0, dirty: true, last: 0 };
    function resize() {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      P.dirty = true;
    }
    P.resize = resize;
    P.load = id => { P.exId = id; P.t = 0; P.onLoad?.(id); P.last = 0; P.dirty = true; };
    P.tick = now => {
      if (!P.exId) return;
      const ex = EX[P.exId];
      if (P.last && P.playing) P.t = (P.t + Math.min(100, now - P.last) / 1000 / ex.duration * P.speed) % 1;
      P.last = now;
      if (P.playing || P.dirty) {
        if (P.view === 'motion') Motion.render(ctx, canvas.clientWidth, canvas.clientHeight, ex, P.t, P.exId, P.glow);
        else Fig.render(ctx, canvas.clientWidth, canvas.clientHeight, ex, P.t, { glow: P.glow, view: P.view, id: P.exId });
        if (scrub) scrub.value = Math.round(P.t * 100);
        P.onStep?.(P.t);
        P.dirty = false;
      }
    };
    return P;
  }
  const mainP = makePlayer($('stage'), $('mainScrub'));
  const modalP = makePlayer($('mStage'), $('mScrub'));
  function loop(now) {
    if ($('page-train').classList.contains('active') && $('trainingDemo').open && !$('trainingDemo').hidden) mainP.tick(now);
    if ($('libModal').classList.contains('open')) modalP.tick(now);
    requestAnimationFrame(loop);
  }

  /* ---------- 状态 ---------- */
  let selDate = todayISO;
  let curExId = null;

  const weekdayOf = date => fromISO(date).getDay();
  const doneOn = date => !!(store.done[date] || store.exDone[date]?.length || store.logs.some(record => record.d === date));
  function scheduledAdvice(date) {
    const recurring = store.advisorWeek[weekdayOf(date)];
    const fixed = store.advisorDates[date];
    if (fixed && Object.hasOwn(PL.SESSIONS, fixed.session)) return fixed;
    if (store.ov[date] || !recurring || date < recurring.from || !Object.hasOwn(PL.SESSIONS, recurring.session)) return null;
    return recurring;
  }
  const keyOf = dateStr => scheduledAdvice(dateStr)?.session || store.ov[dateStr] || PL.WEEK_MAP[weekdayOf(dateStr)];
  /* ---------- 伤病周（手动开关） ----------
   * 开启后当周力量课/宿舍课替换为「减少抓握的下肢与核心示例」版本；关闭后 7 天内显示渐进恢复提示。 */
  const injuryActive = () => !!(store && store.injuryWeek);
  const INJURY_BW_SET = new Set([...(PLAN.INJURY_BW || []), ...(Coach.INJURY_BW || [])]);
  function injuryVariant(key, sess) {
    if (PL === PLAN) {
      const v = PLAN.INJURY[key];
      if (!v) return sess;
      return Object.assign({}, sess, v, { title: sess.title + ' · 伤病周', badge: (sess.badge || sess.title) + ' · 伤病周' });
    }
    return Coach.injurySession(sess);
  }
  const sessionOf = dateStr => {
    const key = keyOf(dateStr);
    const sess = PL.SESSIONS[key];
    if (injuryActive() && (sess.gym || key === 'M')) return injuryVariant(key, sess);
    const advice = scheduledAdvice(dateStr);
    if (advice) return { ...sess, title: advice.title || sess.title,
      ex: advice.exercises.map(item => item.id), advised: advice.exercises,
      ...(advice.home ? { gym: false, warmup: [], cooldown: [], extraGear: [], note: '先用几分钟做轻松热身，再开始正式训练。', tips: '' } : {}) };
    return sess;
  };
  function warmupMinutes(sess) {
    return (Number((sess.note || '').match(/热身\s*(\d+)\s*分钟/)?.[1]) || 6) + 2;
  }
  function sessionPlan(dateStr) {
    const sess = sessionOf(dateStr);
    const sw = store.exSwap[dateStr] || {};
    const choice = store.durationByDay[dateStr];
    const limit = choice?.key === keyOf(dateStr) ? Number(choice.minutes) : 0;
    const warmup = warmupMinutes(sess);
    const logged = new Map();
    const checked = store.exDone[dateStr] || [];
    if (limit) {
      for (const rec of store.logs) {
        if (rec.d !== dateStr) continue;
        const count = setsOfRecord(rec).filter(set => set.r > 0).length;
        logged.set(rec.id, (logged.get(rec.id) || 0) + count);
      }
    }
    const all = sess.ex.map((original, index) => {
      const id = sw[original] || original;
      const rx = getRx(id, dateStr);
      const adjusted = sess.advised?.find(item => item.id === original);
      if (adjusted && id === original) {
        rx.s = adjusted.sets;
        rx.r = adjusted.reps;
        delete rx.test;
        if (!rx.wManual) { delete rx.w; delete rx.wAuto; }
        if (sess.gym === false) { delete rx.w; delete rx.wManual; rx.bw = PlanAdvisor.isBodyweight(id); }
        if (rx.rpe) rx.rpe = Math.min(7, rx.rpe);
      }
      return {
        id, original, rx,
        main: PL.mainLifts ? PL.mainLifts.includes(original) : !!sess.gym && index < 2
      };
    });
    let items = TrainingTools.shorten(all, warmup, limit);
    if (limit && (checked.length || logged.size)) {
      const targets = new Map(items.map(item => [item.original, item.sets]));
      const withRecords = all.map(item => ({
        ...item,
        completedSets: Math.min(item.rx.s, Math.max(logged.get(item.id) || 0, checked.includes(item.id) ? 1 : 0))
      }));
      if (withRecords.some(item => item.completedSets > (targets.get(item.original) || 0))) {
        items = TrainingTools.shorten(withRecords, warmup, limit);
      }
    }
    return { all, items, limit, minutes: TrainingTools.minutesFor(items, warmup) };
  }
  const exList = dateStr => sessionPlan(dateStr).items.map(item => item.id);
  /* ---------- 热身步骤：课表结构化数据优先；自定义计划解析 note 文本 ---------- */
  /* 热身文本 → 示范动作匹配（结构化数据未标 ex 时兜底，自定义计划同样生效） */
  const PREP_MATCH = [
    [/单车|椭圆|有氧/, 'cardio-bike'], [/划船机/, 'cardio-row'], [/慢跑|跑步机/, 'jog-in-place'],
    [/踏步|高抬腿/, 'march-in-place'], [/髋屈肌|弓步压髋/, 'hip-flexor-stretch'],
    [/徒手深蹲/, 'bw-squat'], [/侧走/, 'band-lateral-walk'],
    [/扩胸/, 'band-pull-apart'], [/面拉/, 'band-face-pull'],
    [/踝弹跳/, 'pogo-jump'], [/侧弓步/, 'lateral-lunge'], [/卧推/, 'db-bench'],
    [/肩绕环/, 'shoulder-circles'], [/腿摆|动态拉伸|髋绕环|关节绕环/, 'leg-swing']
  ];
  function prepSteps(sess) {
    if (!sess) return [];
    const attach = step => {
      if (step.ex && EX[step.ex]) return step;
      const hit = PREP_MATCH.find(([re]) => re.test(step.t));
      return hit ? { ...step, ex: hit[1] } : step;
    };
    if (Array.isArray(sess.warmup) && sess.warmup.length) return sess.warmup.map(attach);
    const m = String(sess.note || '').match(/热身\s*[\d–\-~]+\s*分钟[：:]\s*(.+)/);
    if (!m) return [];
    return m[1].split('→').map(s => s.trim()).filter(Boolean).map(t => attach({ t, d: '' }));
  }
  /* ---------- 练后恢复步骤：课表结构化数据优先；朋友自定义力量课用通用模板 ---------- */
  const COOL_MATCH = [...PREP_MATCH, [/泡沫轴/, 'foam-roll-quad']];
  const COOL_DEFAULT = [
    { t: '补营养', d: '练后30–60分钟内 · 蛋白质+碳水' },
    { t: '泡沫轴放松', d: '今天练到的肌群各60–90秒 · 避开关节', ex: 'foam-roll-quad' },
    { t: '静态拉伸', d: '今天练到的肌群各30秒×2 · 保持不弹震' },
    { t: '记录 + 睡眠', d: '勾选完成并逐组记录 · 今晚睡够7–9小时' }
  ];
  function coolSteps(sess) {
    if (!sess) return [];
    const attach = step => {
      if (step.ex && EX[step.ex]) return step;
      const hit = COOL_MATCH.find(([re]) => re.test(step.t));
      return hit ? { ...step, ex: hit[1] } : step;
    };
    if (Array.isArray(sess.cooldown) && sess.cooldown.length) return sess.cooldown.map(attach);
    if (sess.gym && Array.isArray(sess.ex) && sess.ex.length) return COOL_DEFAULT.map(attach);
    return [];
  }
  function dayRx(id, date = selDate) {
    const item = sessionPlan(date).items.find(item => item.id === id);
    return item ? { ...item.rx, s: item.sets } : EX[id]?.prepRx ? { ...EX[id].prepRx } : getRx(id, date);
  }

  function renderDuration(plan) {
    $('sessionDuration').hidden = !plan?.items.length;
    if (!plan?.items.length) return;
    $('sessionDurationBudget').value = String(plan.limit);
    $('sessionDurationBudget').disabled = isRo();
    const omitted = plan.all.filter(item => !plan.items.some(kept => kept.original === item.original));
    const reduced = plan.items.filter(item => item.sets < item.rx.s);
    const changes = [
      `预计 ${plan.minutes} 分钟，含热身与组间休息`,
      plan.limit && plan.minutes > plan.limit ? '保留热身和必要动作后超出所选时间' : '',
      omitted.length ? '本次省略：' + omitted.map(item => EX[item.id].name).join('、') : '',
      reduced.length ? '减少组数：' + reduced.map(item => `${EX[item.id].name} ${item.rx.s}→${item.sets} 组`).join('、') : ''
    ];
    $('sessionDurationStatus').textContent = changes.filter(Boolean).join('。');
  }

  $('sessionDurationBudget').onchange = e => {
    if (!PL || guard()) return;
    const minutes = Number(e.target.value);
    if (minutes) store.durationByDay[selDate] = { key: keyOf(selDate), minutes };
    else delete store.durationByDay[selDate];
    const required = exList(selDate);
    const checked = store.exDone[selDate] || [];
    if (store.done[selDate] && !required.every(id => checked.includes(id))) delete store.done[selDate];
    save();
    renderWeek();
    renderSession();
  };
  function selectTrainingDate(date) {
    if (selDate !== date) {
      selDate = date;
      curExId = null;
      $('trainingDemo').open = false;
    }
    renderWeek(); renderSession();
  }
  $('btnTrainingToday').onclick = () => selectTrainingDate(todayISO);
  $('prevTrainingWeek').onclick = () => selectTrainingDate(iso(addDays(fromISO(selDate), -7)));
  $('nextTrainingWeek').onclick = () => selectTrainingDate(iso(addDays(fromISO(selDate), 7)));

  let reviewMonday = null;
  function renderWeeklyReview() {
    $('weeklyReview').hidden = !PL;
    if (!PL || !$('weeklyReview').open) return;
    const monday = reviewMonday || iso(mondayOf(fromISO(selDate)));
    const dates = Array.from({ length: 7 }, (_, i) => iso(addDays(fromISO(monday), i)));
    const shortDate = date => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;
    $('reviewRange').textContent = `${dates[0].slice(0, 4)} · ${shortDate(dates[0])}–${shortDate(dates[6])}`;
    $('reviewNext').disabled = monday >= iso(mondayOf(fromISO(todayISO)));
    const days = Object.fromEntries(dates.map(date => {
      const sess = sessionOf(date);
      const choice = store.durationByDay[date];
      return [date, {
        title: sess.title,
        gym: !!sess.gym,
        team: keyOf(date) === 'BB',
        done: !!store.done[date],
        court: store.courtByDay[date],
        minutes: choice?.key === keyOf(date) ? choice.minutes : 0
      }];
    }));
    const review = TrainingTools.summarizeWeek({
      dates, days, logs: store.logs, setsOf: setsOfRecord, warmups: store.warmupDone,
      unitFor: id => EX[id] ? setUnit(getRx(id)) : '次'
    });
    $('reviewSummary').innerHTML = [
      [`${review.completedGym} / ${review.plannedGym}`,
        `力量课完成 / 计划${review.loggedGym ? ` · 另有 ${review.loggedGym} 天已记录` : ''}`],
      [review.sets, '正式训练组'],
      [review.warmupSets, '已记热身组'],
      [`${review.court} / ${review.matches}`, '已记队训 / 比赛']
    ].map(([value, label]) => `<div class="review-stat"><b>${value}</b><span>${label}</span></div>`).join('');

    const weekRows = $('reviewDays');
    weekRows.replaceChildren();
    for (const day of review.days) {
      const row = document.createElement('div');
      row.className = 'review-day';
      const title = document.createElement('div');
      title.textContent = trainingDate(day.date);
      const planned = document.createElement('span');
      planned.className = 'review-planned';
      planned.textContent = `${day.title}${day.minutes ? ` · ${day.minutes} 分钟版` : ''}`;
      title.append(planned);
      const actual = document.createElement('span');
      actual.className = 'review-actual';
      const activity = [
        day.done ? '训练已完成' : day.exercises ? `已记 ${day.exercises} 个动作` : '',
        day.court?.practice ? '已队训' : '',
        day.court?.game ? '已比赛' : ''
      ].filter(Boolean);
      actual.textContent = activity.join(' · ') || (day.team ? '队训待记录' : '暂无记录');
      const court = document.createElement('div');
      court.className = 'review-court';
      for (const [type, name] of [['practice', '队训'], ['game', '比赛']]) {
        const label = document.createElement('label');
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.dataset.court = type;
        check.dataset.date = day.date;
        check.checked = !!day.court?.[type];
        check.disabled = isRo() || day.date > todayISO;
        check.setAttribute('aria-label', `${trainingDate(day.date)}已完成${name}`);
        check.onchange = () => {
          if (guard()) return;
          const entry = { ...store.courtByDay[day.date], [type]: check.checked };
          if (entry.practice || entry.game) store.courtByDay[day.date] = entry;
          else delete store.courtByDay[day.date];
          save();
          renderWeeklyReview();
          weekRows.querySelector(`[data-date="${day.date}"][data-court="${type}"]`)?.focus({ preventScroll: true });
        };
        label.append(check, name);
        court.append(label);
      }
      row.append(title, actual, court);
      weekRows.append(row);
    }
    const progress = $('reviewProgress');
    const heading = document.createElement('h3');
    heading.textContent = '本周进步';
    progress.replaceChildren(heading);
    const report = document.createElement(review.improvements.length ? 'ul' : 'p');
    if (!review.improvements.length) report.textContent = '有相同次数或负重的历史记录后，这里会显示进步。';
    for (const record of review.improvements) {
      const item = document.createElement('li');
      const reference = record.unit === 'kg' ? `同样 ${record.r} 次` : record.w ? `${record.w} kg` : '同样负重';
      item.textContent = `${EX[record.id]?.name || record.id} · ${reference}，${record.before} → ${record.value} ${record.unit}`;
      report.append(item);
    }
    progress.append(report);
  }
  $('weeklyReview').ontoggle = () => {
    if (!$('weeklyReview').open) return;
    reviewMonday = iso(mondayOf(fromISO(selDate)));
    renderWeeklyReview();
  };
  function changeReviewWeek(days) {
    reviewMonday = iso(addDays(fromISO(reviewMonday || selDate), days));
    renderWeeklyReview();
  }
  $('reviewPrev').onclick = () => changeReviewWeek(-7);
  $('reviewNext').onclick = () => changeReviewWeek(7);

  /* ---------- 周历 ---------- */
  function renderWeek() {
    const strip = $('weekStrip');
    $('prevTrainingWeek').disabled = $('nextTrainingWeek').disabled = !PL;
    $('weekHeading').textContent = '本周安排';
    if (!PL) {
      strip.innerHTML = '<div class="coach-empty">填写健身问卷后，这里会生成你的专属周历</div>';
      $('weekRange').textContent = ''; $('weekDone').textContent = '0'; $('weekTotal').textContent = '0';
      $('sidePhase').textContent = '未生成计划'; $('sideWeek').textContent = '先填写问卷';
      $('sideRing').style.background = 'conic-gradient(rgba(255,255,255,.08) 0 100%)'; $('sideRingNum').textContent = '–';
      return;
    }
    strip.innerHTML = '';
    const ws = mondayOf(fromISO(selDate));
    const we = addDays(ws, 6);
    const offset = Math.round((ws - mondayOf(fromISO(todayISO))) / 604800000);
    $('weekHeading').textContent = offset === -1 ? '上周安排' : offset === 1 ? '下周安排' :
      offset ? ws.getFullYear() + ' 年' : '本周安排';
    $('weekRange').textContent = `${ws.getMonth() + 1}.${ws.getDate()} – ${we.getMonth() + 1}.${we.getDate()}`;
    let doneCount = 0, total = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i), ds = iso(d);
      const key = keyOf(ds);
      const sess = sessionOf(ds);
      const isSession = sess.gym || (sess.advised && sess.ex.length);
      if (isSession) total++;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'day-card' + (isSession ? ' gym' : '') + (ds === todayISO ? ' today' : '') + (store.done[ds] ? ' done' : '') + (ds === selDate ? ' selected' : '');
      card.setAttribute('aria-pressed', ds === selDate);
      card.setAttribute('aria-label', `${trainingDate(ds)}，${sess.title}${store.done[ds] ? '，已完成' : ''}`);
      if (ds === todayISO) card.setAttribute('aria-current', 'date');
      card.innerHTML = `<span class="dow">${WEEKDAYS[d.getDay()]}</span><span class="dnum">${d.getDate()}</span><span class="dlabel"></span>`;
      card.lastElementChild.textContent = scheduledAdvice(ds)?.title || (PL.DAY_LABEL[key] === 'Rest' ? '休息' : PL.DAY_LABEL[key]);
      card.onclick = () => { selectTrainingDate(ds); strip.children[i]?.focus({ preventScroll: true }); };
      strip.appendChild(card);
      if (isSession && store.done[ds]) doneCount++;
    }
    $('weekDone').textContent = doneCount;
    $('weekTotal').textContent = total;
    $('btnTrainingToday').hidden = selDate === todayISO;
    const w = weekIndex(), ph = PL.phaseOfWeek(w);
    $('sidePhase').textContent = PL.PHASES[ph].name + (PL.isDeload(w) || store.forceDeload === w ? ' · 减量周' : '') + (w === (PL.meta ? PL.meta.testWeek : 12) ? ' · 测试周' : '') + (injuryActive() ? ' · 伤病周' : '');
    $('sideWeek').textContent = `第 ${w} / ${PL.meta ? PL.meta.weeks : 12} 周`;
    const totalW = PL.meta ? PL.meta.weeks : 12;
    const pct = Math.round(w / totalW * 100);
    $('sideRing').style.background = `conic-gradient(var(--green) 0 ${pct}%, rgba(255,255,255,.08) ${pct}% 100%)`;
    $('sideRingNum').textContent = w;
    document.querySelectorAll('.phase-card').forEach(c => c.classList.toggle('current', +c.dataset.phase === ph));
  }

  /* ---------- 训练页 ---------- */
  function weightText(ex, rx) {
    if (rx.bw) return '徒手';
    return rx.w ? `${rx.w} kg${rx.wManual ? '（手动）' : rx.wAuto ? '（校准）' : ''}` : ex.start;
  }
  // One clock per profile, date and exercise/step. No rest timer state is shared.
  const workClocks = new Map();
  const setClockKey = 'fitstudio_set_clocks_v1';
  const clockUid = (date, key, target) => JSON.stringify([profiles.active, date, key, target]);
  const timedSet = c => c.id && (c.from !== null || c.elapsed > 0);
  const elapsedMs = c => Math.min(c.limit * 1000, c.elapsed + (c.from === null ? 0 : Math.max(0, Date.now() - c.from)));
  // Only keep the clock, never form values, notes or measurements from other fields.
  function saveSetClocks() {
    const clocks = [];
    for (const c of workClocks.values()) {
      if (!timedSet(c)) continue;
      const { id, date, index, target, limit, from, elapsed, focus, changed } = c;
      clocks.push({ id, date, index, target, limit, from, elapsed, focus, changed });
    }
    try {
      if (clocks.length) sessionStorage.setItem(setClockKey, JSON.stringify({
        account: Account.user?.id ?? null, profile: profiles.active, clocks
      }));
      else sessionStorage.removeItem(setClockKey);
    } catch (e) { /* Private browsing may only support in-memory timers. */ }
  }
  function matchesSet(c) {
    const rec = store.logs.find(r => r.quick && r.d === c.date && r.id === c.id);
    return PL && !isRo() && setsOfRecord(rec).length === c.index &&
      sessionPlan(c.date).items.some(item => item.id === c.id && timeTarget(item.rx.r) === c.target);
  }
  function restoreSetClocks() {
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(setClockKey)); } catch (e) { /* Ignore malformed timers. */ }
    const account = Account.user?.id ?? null;
    if (saved?.profile !== profiles.active || saved.account !== account || !Array.isArray(saved.clocks)) {
      saveSetClocks();
      return;
    }
    const now = Date.now();
    for (const data of saved.clocks) {
      if (!data || typeof data !== 'object') continue;
      const { id, date, index, target, limit, from, elapsed, changed } = data;
      if (typeof id !== 'string' || !Object.hasOwn(EX, id) || typeof date !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}$/.test(date) || iso(fromISO(date)) !== date ||
          !Number.isInteger(limit) || limit < 1 || limit > 86400 || !(target > 0) ||
          !Number.isFinite(changed) || changed > now || now - changed > 86400000 ||
          !Number.isFinite(elapsed) || elapsed < 0 || elapsed > limit * 1000 ||
          (from !== null && (!Number.isFinite(from) || from > now || now - from > 86400000)) ||
          !timedSet(data) || !matchesSet(data)) continue;
      const c = { id, date, index, target, limit, from, elapsed, changed, account,
        focus: data.focus === true, profile: profiles.active, title: EX[id].name };
      if (elapsedMs(c) >= limit * 1000) { c.from = null; c.elapsed = limit * 1000; c.done = true; }
      workClocks.set(clockUid(date, ['set', id, index], target), c);
    }
    saveSetClocks();
  }
  function renderPendingClocks() {
    const list = $('pendingClocks');
    list.replaceChildren();
    for (const [key, c] of workClocks) {
      if (!timedSet(c)) continue;
      if (!matchesSet(c)) { workClocks.delete(key); saveSetClocks(); continue; }
      const button = document.createElement('button');
      button.className = 'btn ghost';
      button.type = 'button';
      const state = c.done ? '时间到，确认记组' : c.from === null ? '已暂停，继续计时' : '计时中，返回动作';
      button.textContent = (c.date === todayISO ? '' : trainingDate(c.date) + ' · ') + c.title + ' · ' + state;
      button.onclick = () => {
        selectTrainingDate(c.date);
        openLog(c.id, c.focus);
      };
      list.appendChild(button);
    }
    list.hidden = !list.childElementCount;
  }
  function finishClock(c) {
    c.done = true; c.elapsed = c.limit * 1000; c.from = null;
    beep(); vibrate([350,100,350]);
    if (c.id) {
      c.changed = Date.now();
      saveSetClocks();
      if (!logContext) renderPendingClocks();
    }
    if (!logContext || c.box?.clock !== c) toast(c.title + ' · 动作时间到');
  }
  function timeTarget(raw) {
    const m = String(raw).match(/(\d+(?:\.\d+)?)(?:\s*[~～—–至-]\s*\d+(?:\.\d+)?)?\s*(分钟|分(?:钟)?(?!组)|秒|min\b|s\b)/i);
    if (!m) return 0;
    return Math.min(86400, Math.round(Number(m[1]) * (/分|min/i.test(m[2]) ? 60 : 1)));
  }
  function attachClock(box, key, target, title, quick = false) {
    const output = quick === true ? $('quickReps') : quick;
    box.clock = null; box.replaceChildren();
    box.hidden = !target;
    if (!target) return;
    const date = quick ? logContext.date : selDate;
    const uid = clockUid(date, key, target);
    let c = workClocks.get(uid);
    if (!c) {
      c = { target, limit:target, elapsed:0, from:null, done:false, profile:profiles.active, account:Account.user?.id ?? null, title };
      if (quick === true) Object.assign(c, { id:key[1], index:key[2], date });
      workClocks.set(uid,c);
    }
    if (c.id) c.focus = !!logContext.focus;
    c.box = box;
    box.clock = c;
    box.className = 'work-clock';
    box.innerHTML = `<div class="clock-line"><strong>动作计时</strong><span role="timer"></span>
      <label>目标 <input type="number" inputmode="numeric" min="1" max="86400" step="1" aria-label="动作目标秒数"> 秒</label></div>
      <progress max="1"></progress>
      <div class="clock-line"><button type="button" class="btn primary run"></button>
      <button type="button" class="btn ghost reset">重置</button>
      ${quick ? '<button type="button" class="btn ghost use">填入实测</button>' : ''}</div>
      <small role="status"></small>`;
    const input = box.querySelector('input');
    input.value = c.limit;
    function changed() {
      if (!c.id) return;
      c.changed = Date.now();
      saveSetClocks();
    }
    function fill() {
      if (quick && box.clock === c && logContext) output.value = Math.round(elapsedMs(c)/1000) || '';
    }
    c.paint = () => {
      const ms = elapsedMs(c);
      const finished = !c.done && ms >= c.limit*1000;
      if (finished) {
        finishClock(c);
        fill();
      }
      if (box.clock !== c || !box.isConnected) return;
      const running = c.from !== null;
      const left = Math.ceil(c.limit-ms/1000);
      box.querySelector('[role=timer]').textContent = Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
      box.querySelector('progress').value = ms/(c.limit*1000);
      input.disabled = running;
      box.querySelector('.run').textContent = running ? '暂停' : c.done ? '再来一次' : ms ? '继续' : '开始';
      if (quick) box.querySelector('.use').disabled = ms < 500 || running;
      const status = box.querySelector('small');
      const msg = (c.done ? '时间到 · ' : running ? '进行中 · ' : ms ? '已暂停 · ' : '计划 '+target+' 秒 · ') + '实测 '+Math.round(ms/1000)+' 秒';
      if (status.textContent !== msg) status.textContent = msg;
      box.classList.toggle('time-up',c.done);
    };
    function reset() {
      c.from = null; c.elapsed = 0; c.done = false;
      changed();
      if (quick) output.value = c.limit;
      c.paint();
    }
    input.onchange = () => {
      if (input.value && input.validity.valid) { c.limit = input.valueAsNumber; reset(); }
      else { input.value = c.limit; toast('请输入 1 至 86400 的整数秒数'); }
    };
    box.querySelector('.reset').onclick = reset;
    box.querySelector('.run').onclick = () => {
      unlockAudio();
      if (c.from !== null) { c.elapsed = elapsedMs(c); c.from = null; fill(); }
      else { if (c.done) reset(); c.from = Date.now(); }
      changed();
      c.paint();
    };
    if (quick) {
      box.querySelector('.use').onclick = fill;
      output.value = c.limit;
      if (c.from === null && c.elapsed > 0) fill();
    }
    c.paint();
  }
  function mountStepClock(row,step,index,section) {
    if (/补营养|睡眠|休息|自查|冰敷|练后\d/.test(step.t + step.d)) return;
    const target = timeTarget(step.d) || timeTarget(step.t) || timeTarget(EX[step.ex]?.prepRx?.r);
    if (!target) return;
    const box = document.createElement('div');
    row.after(box);
    const date = selDate, profile = profiles.active;
    const stepKey = JSON.stringify([section,index,step.t,step.d]);
    attachClock(box,stepKey,target,step.t);
    if (isRo()) return;
    const line = document.createElement('div');
    line.className = 'clock-line round-log';
    line.innerHTML = '<button class="btn ghost" type="button">记本轮秒数</button><button class="btn ghost" type="button">撤销一轮</button><small></small>';
    box.appendChild(line);
    const [record,undo] = line.querySelectorAll('button');
    const rounds = () => store.stepSeconds[date]?.[stepKey] || [];
    function refresh() {
      const values = rounds();
      undo.hidden = !values.length;
      line.querySelector('small').textContent = values.length ? '已记 '+values.join(' / ')+' 秒' : '';
    }
    function commit(values) {
      if (profile !== profiles.active || date !== selDate || guard()) return;
      (store.stepSeconds[date] ||= {})[stepKey] = values;
      save(); refresh();
    }
    record.onclick = () => {
      const clock = box.clock;
      if (clock.from !== null || clock.elapsed < 500) return toast('请先计时并暂停，或等到时间结束');
      commit([...rounds(),Math.round(clock.elapsed/1000)]);
      box.querySelector('.reset').click();
    };
    undo.onclick = () => commit(rounds().slice(0,-1));
    refresh();
  }
  function updateWorkClocks() {
    for (const [key,c] of workClocks) {
      if (profiles.active !== c.profile || c.account !== (Account.user?.id ?? null)) {
        workClocks.delete(key);
        if (c.id) saveSetClocks();
      } else if (c.from !== null) {
        if (c.paint) c.paint();
        else if (elapsedMs(c) >= c.limit * 1000) finishClock(c);
      }
    }
  }
  setInterval(updateWorkClocks,200);
  document.addEventListener('visibilitychange',updateWorkClocks);
  function setUnit(rx) {
    const target = String(rx.r);
    if (timeTarget(target)) return '秒';
    if (target.includes('米')) return '米';
    return target.includes('/侧') ? '次/侧' : '次';
  }
  function setsOfRecord(rec) {
    if (!rec) return [];
    if (Array.isArray(rec.sets)) return rec.sets;
    return rec.r > 0 ? [{ w: rec.w || 0, r: rec.r, rpe: rec.rpe || 0 }] : [];
  }
  function previousLog(id, date) {
    let recent = null;
    for (const rec of store.logs) {
      if (rec.id === id && rec.d < date && (!recent || rec.d > recent.d) && setsOfRecord(rec).length) recent = rec;
    }
    return recent;
  }
  function setText(set, unit) {
    return `${set.w ? set.w + ' kg · ' : ''}${set.r} ${unit}`;
  }
  function renderDaily() {
    $('daily').hidden = !PL || isRo();
    $('dayResults').hidden = true;
    $('shareDay').hidden = true;
    $('shareDay').onclick = null;
    $('streakDetail').hidden = $('daily').hidden;
    if ($('daily').hidden) { Experience.prepareCard($('dayCard'), []); return; }
    const history = TrainingTools.exerciseHistory(store.logs, setsOfRecord);
    const { fatigue, events } = TrainingTools.dashboard(history, EX, historyUnit, todayISO, 28);
    const { streak, counts } = Experience.summary(history, todayISO, selDate);
    const plan = sessionPlan(todayISO);
    const today = sessionOf(todayISO);
    const gear = [...sessionGear(today, plan.items).keys()];
    const equipment = gear.length > 3 ? gear.slice(0, 2).join('、') + '等 ' + gear.length + ' 项' : gear.join('、');
    const title = todayISO === selDate ? '今天' : '回到今天 ↗ ' + today.title;
    $('todayPlan').textContent = plan.items.length
      ? title + ' · 约 ' + plan.minutes + ' 分钟 · ' + (equipment || '无需器械')
      : title + (todayISO === selDate ? ' · 按计划休息或活动' : ' · 无力量课');
    $('todayPlan').onclick = () => {
      if (todayISO !== selDate) selectTrainingDate(todayISO);
      else if (plan.items.length) $('btnTrainingPrep').click();
      else $('sessionListTitle').scrollIntoView({ block:'start' });
    };
    $('todayPlan').title = todayISO !== selDate ? '回到今天' : plan.items.length ? '查看热身与器械' : '查看清单';
    $('dailyRecovery').textContent = { pain:'有不适记录', sparse:'记录不足', high:'用力偏高', rising:'用力上升', steady:'负荷平稳' }[fatigue.signal];
    const pr = events[0];
    $('dailyPR').textContent = pr ? (EX[pr.id]?.name || pr.id) + ' ' + pr.value + pr.unit : '暂无新纪录';
    $('dailyStreak').textContent = streak + ' 天';
    $('streakDetail').textContent = streak
      ? '截至' + (fatigue.recent.days.has(todayISO) ? '今天' : '昨天') + '，连续 ' + streak + ' 天有正式组。按计划休息即可。'
      : '连续训练按有正式组记录的自然日统计，休息日不必追求连练。';
    $('openBreakthrough').onclick = () => {
      goPage('track');
      if (pr) openRecord(pr);
      else {
        $('recentRecords').open = true;
        $('recentRecordTitle').focus();
      }
    };
    const ready = !!store.done[selDate] && counts.length > 0;
    Experience.prepareCard($('dayCard'), ready ? counts : []);
    if (counts.length) {
      $('dayResults').hidden = false;
      const day = selDate === todayISO ? '今日' : trainingDate(selDate);
      const total = counts.reduce((sum, count) => sum + count, 0);
      $('dayTotals').textContent = day + '已记 ' + counts.length + ' 个动作 · ' + total + ' 组';
      $('cardReady').hidden = !ready;
      $('cardAction').textContent = ready ? '预览分享' : '分享成绩';
      $('shareDay').hidden = false;
      $('shareDay').onclick = () => Experience.preview(counts);
    }
  }
  $('openRecovery').onclick = () => {
    goPage('track');
    $('fatigueTitle').focus();
  };
  $('openStreak').onclick = () => {
    goPage('track');
    $('heatmapToday').click();
    $('trainingHeatmapTitle').focus();
  };
  function renderTrainingHero(sess, exs, doneList) {
    renderPendingClocks();
    const start = $('btnStartWorkout');
    const awaiting = exs.filter(id => !doneList.includes(id));
    const started = store.logs.find(rec => rec.d === selDate && awaiting.includes(rec.id) && setsOfRecord(rec).length);
    const next = started?.id || awaiting[0];
    renderDaily();
    $('btnFocus').hidden = !next || isRo();
    $('btnFocus').onclick = () => { if (next) openLog(next, true); };
    const progress = exs.filter(id => doneList.includes(id)).length;
    $('sessionDate').textContent = `${selDate === todayISO ? '今天 · ' : ''}${trainingDate(selDate)}`;
    $('sessionTitle').textContent = sess ? sess.title : '尚未生成计划';
    const label = profileLabel(activeProfile());
    $('btnTrainingProfile').textContent = label || '切换档案';
    $('btnTrainingProfile').setAttribute('aria-label', `切换档案 · 当前 ${label || '未命名'}`);
    $('trainingMeter').hidden = !exs.length;
    $('trainingProgress').max = exs.length || 1;
    $('trainingProgress').value = progress;
    $('sessionProgress').textContent = `${progress} / ${exs.length} 动作完成`;
    start.hidden = !sess;
    if (!sess) {
      $('sessionLead').textContent = '填写健身问卷后，这里会显示你的训练安排。';
    } else if (exs.length) {
      const logged = store.logs.some(rec => rec.d === selDate && setsOfRecord(rec).length);
      $('sessionLead').textContent = next ? `下一项 · ${EX[next].name}` : '本次清单已完成';
      start.textContent = isRo() ? '查看动作示范' : next ? (logged || progress ? '继续训练' : '开始训练') : '查看训练清单';
      start.onclick = () => {
        if (isRo()) showTrainingDemo(next || exs[0]);
        else if (next) openLog(next, false, true);
        else $('sessionListTitle').scrollIntoView({ block: 'start' });
      };
    } else {
      const upcoming = Array.from({ length: 7 }, (_, i) => iso(addDays(fromISO(selDate), i + 1)))
        .find(date => sessionOf(date).ex.length);
      $('sessionLead').textContent = upcoming ? '下次训练 · ' + trainingDate(upcoming) : '未来 7 天暂无训练安排';
      start.hidden = !upcoming;
      start.textContent = '查看下次训练';
      start.onclick = () => selectTrainingDate(upcoming);
    }
  }
  function renderSession() {
    if (!PL) {
      renderTrainingHero(null, [], []);
      renderDuration(null);
      renderWeeklyReview();
      $('trainingDemo').hidden = true;
      $('btnManualRest').hidden = true;
      $('btnInjuryWeek').hidden = true;
      $('btnTrainingPrep').hidden = true;
      $('btnSchedule').hidden = true;
      document.querySelector('.training-support').hidden = true;
      $('sessionNote').textContent = '';
      $('sessionList').innerHTML = '<div class="s-row"><div class="s-idx">✎</div><div class="s-name"><b>先到「健身问卷」页填写信息</b><span>填完自动生成计划、器械清单和教练建议</span></div></div>';
      $('dayTips').innerHTML = ''; $('equipList').innerHTML = ''; $('coachList').innerHTML = ''; $('warmupBox').innerHTML = '';
      $('sessionProgress').textContent = ''; $('btnFinishDay').style.display = 'none';
      $('thumbCol').innerHTML = '';
      return;
    }
    document.querySelector('.training-support').hidden = false;
    const sess = sessionOf(selDate);
    const plan = sessionPlan(selDate);
    const exs = plan.items.map(item => item.id);
    renderDuration(plan);
    const hasEx = exs.length > 0;
    $('trainingDemo').hidden = !hasEx;
    $('btnManualRest').hidden = !hasEx || isRo();
    $('btnTrainingPrep').hidden = !hasEx;
    $('btnFinishDay').style.display = hasEx && !isRo() ? '' : 'none';
    $('btnSchedule').hidden = isRo();
    $('sessionNote').textContent = sess.note || '';
    $('dayTips').innerHTML = escapeHtml(/红绿灯|黄灯|减重30%/.test(sess.tips) ? '疼痛请停止相关动作并咨询医生或物理治疗师。' : sess.tips || '').replace(/&lt;(\/?b|br)&gt;/g, '<$1>');
    $('playerBadge').textContent = sess.badge || '动作示范';
    /* 伤病周开关状态 + 关闭后 7 天渐进恢复提示 */
    const ib = $('btnInjuryWeek');
    ib.hidden = isRo();
    ib.classList.toggle('on', injuryActive());
    ib.textContent = injuryActive() ? '伤病周：开' : '伤病周';
    ib.setAttribute('aria-pressed', String(injuryActive()));
    if (!injuryActive() && store.injuryOffAt) {
      const since = Coach.dayDiff(todayISO, store.injuryOffAt);
      if (since >= 0 && since <= 7) {
        $('dayTips').innerHTML = '<div class="injury-recover">🩹 <b>恢复期：</b>结束伤病周不会自动判断是否适合复训。请按专业评估调整。</div>' + $('dayTips').innerHTML;
      }
    }

    const doneList = store.exDone[selDate] || [];
    renderTrainingHero(sess, exs, doneList);
    const list = $('sessionList'); list.innerHTML = '';
    if (!hasEx) {
      list.innerHTML = '<p class="training-empty">本日没有待记录的动作。可查看周历，或点上方「⇄ 换日/改期」调整安排。</p>';
    }
    /* 热身区块：正式动作之前，可勾选、可看示范 */
    const prep = prepSteps(sess);
    if (prep.length) {
      const donePrep = store.prepDone[selDate] || [];
      const nDone = prep.filter((_, i) => donePrep.includes(i)).length;
      const head = document.createElement('div');
      head.className = 'prep-head' + (nDone === prep.length ? ' done' : '');
      head.innerHTML = `<span class="prep-tag">热身</span><span class="prep-sub">正式动作之前做完</span><span class="prep-count">${nDone}/${prep.length}</span>`;
      list.appendChild(head);
      prep.forEach((step, i) => {
        const row = document.createElement('div');
        row.className = 's-row prep-row' + (donePrep.includes(i) ? ' done' : '');
        row.innerHTML = `<div class="s-idx">W${i + 1}</div>
          <div class="s-name"><b></b><span class="s-meta"></span></div>
          <div class="s-actions">
            ${step.ex && EX[step.ex] ? `<button class="s-view" type="button" aria-label="${escapeHtml(step.t)}动作示范">示范</button>` : ''}
            ${isRo() ? '' : `<label class="s-check-wrap" title="标记热身完成"><input type="checkbox" class="s-check" aria-label="${escapeHtml(step.t)}完成" ${donePrep.includes(i) ? 'checked' : ''}></label>`}
          </div>`;
        row.querySelector('.s-name b').textContent = step.t;
        row.querySelector('.s-meta').textContent = step.d || '';
        const view = row.querySelector('.s-view');
        if (view) view.onclick = () => showTrainingDemo(step.ex);
        const check = row.querySelector('.s-check');
        if (check) check.onchange = e => {
          if (guard()) { e.target.checked = !e.target.checked; return; }
          const arr = store.prepDone[selDate] || [];
          store.prepDone[selDate] = e.target.checked ? [...new Set([...arr, i])] : arr.filter(x => x !== i);
          save(); renderSession();
        };
        list.appendChild(row); mountStepClock(row,step,i,'prep');
      });
    }
    plan.items.forEach((item, i) => {
      const { id, original: orig, sets } = item;
      const ex = EX[id], rx = { ...item.rx, s: sets };
      const swapped = id !== orig;
      const row = document.createElement('div');
      row.className = 's-row' + (doneList.includes(id) ? ' done' : '') + (id === curExId ? ' current' : '');
      const prior = setsOfRecord(previousLog(id, selDate));
      const nSets = store.logs.reduce((n, rec) => n + (rec.id === id && rec.d === selDate ? setsOfRecord(rec).length : 0), 0);
      const status = nSets ? `已记 ${nSets} 组` : prior.length ? `上次 ${setText(prior[prior.length - 1], setUnit(rx))}` : '';
      row.innerHTML = `<div class="s-idx">${i + 1}</div>
        <div class="s-name"><b>${ex.name}</b><span class="s-meta"></span><span class="s-history"></span><span class="s-notes"></span></div>
        <div class="s-actions">
          <button class="s-view" type="button" aria-label="${ex.name}动作示范">示范</button>
          ${isRo() ? '' : `<button class="s-log" type="button" aria-label="记录${ex.name}">记组</button>
          <button class="s-swap${swapped ? ' on' : ''}" type="button" aria-label="替换${ex.name}">换</button>
          <label class="s-check-wrap" title="标记动作完成"><input type="checkbox" class="s-check" aria-label="${ex.name}完成" ${doneList.includes(id) ? 'checked' : ''}></label>`}
        </div>`;
      const unit = /秒|分钟|米|侧/.test(String(rx.r)) ? '' : ' 次';
      row.querySelector('.s-meta').textContent = `${rx.s} 组 × ${rx.r}${unit} · ${weightText(ex, rx)}`;
      row.querySelector('.s-history').textContent = [status, swapped ? `替换自 ${EX[orig].name}` : ''].filter(Boolean).join(' · ');
      row.querySelector('.s-notes').textContent = notePreview(id, selDate);
      row.querySelector('.s-view').onclick = () => showTrainingDemo(id);
      if (!isRo()) {
        row.querySelector('.s-log').onclick = () => openLog(id);
        row.querySelector('.s-swap').onclick = () => openSwap(orig);
        row.querySelector('.s-check').onchange = e => {
          if (guard()) { e.target.checked = !e.target.checked; return; }
          const arr = store.exDone[selDate] || [];
          store.exDone[selDate] = e.target.checked ? [...new Set([...arr, id])] : arr.filter(x => x !== id);
          if (exs.every(id => store.exDone[selDate].includes(id))) store.done[selDate] = true;
          else delete store.done[selDate];
          save(); renderWeek(); renderSession();
        };
      }
      list.appendChild(row);
    });

    /* 练后恢复区块：正式动作之后，可勾选、可看示范 */
    const cool = coolSteps(sess);
    if (cool.length) {
      const doneCool = store.coolDone[selDate] || [];
      const nDone = cool.filter((_, i) => doneCool.includes(i)).length;
      const head = document.createElement('div');
      head.className = 'prep-head cool-head' + (nDone === cool.length ? ' done' : '');
      head.innerHTML = `<span class="prep-tag cool-tag">练后恢复</span><span class="prep-sub">练完回到宿舍照着做</span><span class="prep-count">${nDone}/${cool.length}</span>`;
      list.appendChild(head);
      cool.forEach((step, i) => {
        const row = document.createElement('div');
        row.className = 's-row prep-row cool-row' + (doneCool.includes(i) ? ' done' : '');
        row.innerHTML = `<div class="s-idx">C${i + 1}</div>
          <div class="s-name"><b></b><span class="s-meta"></span></div>
          <div class="s-actions">
            ${step.ex && EX[step.ex] ? `<button class="s-view" type="button" aria-label="${escapeHtml(step.t)}动作示范">示范</button>` : ''}
            ${isRo() ? '' : `<label class="s-check-wrap" title="标记恢复步骤完成"><input type="checkbox" class="s-check" aria-label="${escapeHtml(step.t)}完成" ${doneCool.includes(i) ? 'checked' : ''}></label>`}
          </div>`;
        row.querySelector('.s-name b').textContent = step.t;
        row.querySelector('.s-meta').textContent = step.d || '';
        const view = row.querySelector('.s-view');
        if (view) view.onclick = () => showTrainingDemo(step.ex);
        const check = row.querySelector('.s-check');
        if (check) check.onchange = e => {
          if (guard()) { e.target.checked = !e.target.checked; return; }
          const arr = store.coolDone[selDate] || [];
          store.coolDone[selDate] = e.target.checked ? [...new Set([...arr, i])] : arr.filter(x => x !== i);
          save(); renderSession();
        };
        list.appendChild(row); mountStepClock(row,step,i,'cool');
      });
    }

    $('btnFinishDay').textContent = store.done[selDate] ? '取消本次完成' : '标记本次完成';
    if (hasEx && (!curExId || !exs.includes(curExId))) {
      loadExercise(exs.find(id => !doneList.includes(id)) || exs[0]);
    } else if (hasEx) {
      updateExInfo();
    }
    if ($('trainingDemo').open && hasEx) renderTrainingThumbnails();
    renderFlex(); renderEquip(sess, plan.items); renderWarmup(); renderCoach(); renderWeeklyReview();
  }

  function renderTrainingThumbnails() {
    const exs = exList(selDate);
    const tc = $('thumbCol'); tc.innerHTML = '';
    exs.forEach(id => {
      const b = document.createElement('button');
      b.className = 'thumb' + (id === curExId ? ' active' : '');
      b.title = EX[id].name;
      const c = document.createElement('canvas');
      b.appendChild(c); tc.appendChild(b);
      requestAnimationFrame(() => Fig.thumb(c, EX[id]));
      b.onclick = () => loadExercise(id);
    });

  }
  $('trainingDemo').ontoggle = () => {
    if (!PL || !$('trainingDemo').open || $('trainingDemo').hidden) return;
    renderTrainingThumbnails();
    mainP.last = 0;
    mainP.resize();
  };
  function showTrainingDemo(id) {
    const session = exList(selDate);
    openModal(id, session.includes(id) ? session : []);
  }
  $('btnTrainingPrep').onclick = () => {
    $('equipCard').open = true;
    $('equipCard').scrollIntoView({ block: 'start' });
  };

  /* ---------- 机动改期 ---------- */
  function renderFlex() {
    const def = PL.WEEK_MAP[fromISO(selDate).getDay()];
    const sel = $('dayAssign');
    sel.innerHTML = `<option value="">默认 · ${escapeHtml(PL.DAY_LABEL[def])}</option>` +
      Object.keys(PL.SESSIONS).map(k =>
        `<option value="${escapeHtml(k)}">${escapeHtml(PL.DAY_LABEL[k])} · ${escapeHtml(PL.SESSIONS[k].title)}</option>`).join('');
    sel.value = store.ov[selDate] || '';
    const ws = mondayOf(fromISO(selDate));
    const st = $('swapTarget');
    st.innerHTML = '<option value="">⇄ 与本周某天换日…</option>' +
      [0, 1, 2, 3, 4, 5, 6].map(i => iso(addDays(ws, i))).filter(d => d !== selDate)
        .map(d => `<option value="${d}">${fromISO(d).getMonth() + 1}/${fromISO(d).getDate()} ${escapeHtml(PL.DAY_LABEL[keyOf(d)])}</option>`).join('');
    $('btnResetDay').style.display = store.ov[selDate] ? '' : 'none';
    /* 下肢课间隔检查 */
    const lowerKeys = PL.lowerKeys || ['A', 'C'];
    const lower = [0, 1, 2, 3, 4, 5, 6].map(i => iso(addDays(ws, i)))
      .filter(d => lowerKeys.includes(keyOf(d))).sort();
    let warn = '';
    for (let i = 1; i < lower.length; i++) {
      const gap = Math.round((fromISO(lower[i]) - fromISO(lower[i - 1])) / 86400000);
      if (gap < 2) warn = `⚠ 两次下肢课（${lower[i - 1].slice(5)} 与 ${lower[i].slice(5)}）间隔不足 48 小时，恢复会打折扣——建议把其中一天挪开，或把后一天改成上肢/休息。`;
    }
    const wEl = $('flexWarn');
    wEl.textContent = warn;
    wEl.classList.toggle('show', !!warn);
    const mEl = $('mFlexWarn');
    mEl.textContent = warn;
    mEl.classList.toggle('show', !!warn);
  }
  function openSchedule() {
    if (guard()) return;
    renderFlex();
    $('scheduleDate').innerHTML = `当前选中：<b>${trainingDate(selDate)}</b> · ${escapeHtml(PL.DAY_LABEL[keyOf(selDate)])}。换日后两天安排立即互换，周历同步更新。`;
    showOverlay('scheduleModal','scheduleClose');
  }
  $('btnSchedule').onclick = openSchedule;
  $('scheduleClose').onclick = () => hideOverlay('scheduleModal');
  $('scheduleModal').onclick = e => { if (e.target === $('scheduleModal')) hideOverlay('scheduleModal'); };
  $('dayAssign').onchange = e => {
    if (guard()) { renderFlex(); return; }
    const v = e.target.value;
    delete store.advisorDates[selDate];
    if (v) store.ov[selDate] = v; else delete store.ov[selDate];
    save(); renderWeek(); renderSession();
    toast(v ? '本日安排已调整' : '已恢复默认安排');
  };
  $('swapTarget').onchange = e => {
    if (guard()) { renderFlex(); return; }
    const t = e.target.value;
    if (!t) return;
    const a = keyOf(selDate), b = keyOf(t);
    const aAdvice = scheduledAdvice(selDate), bAdvice = scheduledAdvice(t);
    delete store.advisorDates[selDate]; delete store.advisorDates[t];
    if (aAdvice) store.advisorDates[t] = aAdvice;
    if (bAdvice) store.advisorDates[selDate] = bAdvice;
    store.ov[selDate] = b; store.ov[t] = a;
    save(); renderWeek(); renderSession();
    hideOverlay('scheduleModal');
    toast(`已换日：${PL.DAY_LABEL[a]} ↔ ${PL.DAY_LABEL[b]}`);
  };
  $('btnResetDay').onclick = () => {
    if (guard()) return;
    delete store.ov[selDate];
    delete store.advisorDates[selDate];
    save(); renderWeek(); renderSession();
    toast('已恢复默认安排');
  };
  /* 伤病周手动开关 */
  $('btnInjuryWeek').onclick = () => {
    if (guard()) return;
    store.injuryWeek = !store.injuryWeek;
    if (store.injuryWeek) { store.injuryOffAt = null; toast('伤病周已开启，已减少抓握训练。请跳过不适合的动作。'); }
    else { store.injuryOffAt = todayISO; toast('伤病周已关闭，请先确认适合复训。'); }
    save(); renderWeek(); renderSession();
  };

  /* ---------- 每日器械清单 ---------- */
  const SVG = p => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#7ef0b0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const GEAR_ICONS = [
    [/哑铃/, '<path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/>'],
    [/杠铃/, '<path d="M2 12h20M5 8v8M8 6v12M16 6v12M19 8v8"/>'],
    [/凳/, '<path d="M3 10h18M5 10v7M19 10v7M5 10l2-3h10l2 3"/>'],
    [/垫/, '<rect x="3" y="8" width="18" height="8" rx="3"/><path d="M7 8v8M17 8v8"/>'],
    [/墙/, '<path d="M4 4h16v16H4zM4 9h16M4 14h16M9 4v5M15 9v5M9 14v6"/>'],
    [/单车|椭圆|划船机|有氧/, '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M6 17l4-8h5l3 8M10 9h6"/>'],
    [/弹力带/, '<path d="M3 12c3-6 15-6 18 0c-3 6-15 6-18 0"/>'],
    [/泡沫轴/, '<rect x="4" y="7" width="16" height="10" rx="5"/><path d="M8 7v10"/>'],
    [/壶铃/, '<path d="M8 8a4 4 0 0 1 8 0"/><circle cx="12" cy="14" r="6"/>'],
    [/引体/, '<path d="M3 4h18M7 4v5M17 4v5"/><circle cx="12" cy="13" r="3"/>'],
    [/双杠/, '<path d="M4 8h16M6 8v10M18 8v10"/>'],
    [/跳箱/, '<path d="M4 9h16v10H4zM4 9l3-4h10l3 4"/>'],
    [/绳索|下拉|划船器/, '<path d="M12 3v7M7 10h10M12 10v6M9 16h6"/>'],
    [/深蹲架|卧推架/, '<path d="M5 3v18M19 3v18M5 7h14M5 12h14"/>']
  ];
  const gearIco = name => {
    for (const [re, p] of GEAR_ICONS) if (re.test(name)) return SVG(p);
    return SVG('<circle cx="12" cy="12" r="4"/>');
  };
  function sessionGear(sess, items) {
    const map = new Map();
    items.forEach(({ id, rx }) => (EX[id].gear || []).forEach(g => {
      if (rx.bw && g === '哑铃') return;
      if (!map.has(g)) map.set(g, []);
      map.get(g).push(EX[id].name);
    }));
    for (const g of sess.extraGear || []) {
      if (!map.has(g)) map.set(g, []);
      map.get(g).push('热身');
    }
    return map;
  }
  function renderEquip(sess, items) {
    const map = sessionGear(sess, items);
    const box = $('equipList');
    $('gearCount').textContent = map.size ? `${map.size} 项` : '无需器械';
    if (!map.size) {
      box.innerHTML = '<div class="equip-none">今天无需器械 —— 休息或专项训练即可。</div>';
    } else {
      box.innerHTML = [...map.entries()].map(([g, exs]) =>
        `<div class="equip-row"><span class="eico">${gearIco(g)}</span><span class="equip-name">${escapeHtml(g)}</span><span class="equip-use">${escapeHtml(exs.join('、'))}</span></div>`).join('');
    }
    $('equipNote').innerHTML = PL === PLAN
      ? '参考重量是<b>第一次的试重起点</b>：能标准做 12 次、感觉还能再做 2–3 次就对了；轻松超过 15 次 → 下一组加一档。弹力带/泡沫轴从宿舍带去即可。'
      : '主项重量按 <b>1RM 百分比</b>自动计算（随阶段变化），实际以 RPE 为准：留 2 次余量就对了。点动作行「记录」可手动指定下次重量。';
  }

  /* ---------- 教练建议 ---------- */
  function renderCoach() {
    const box = $('coachList');
    if (!PL) { box.innerHTML = ''; return; }
    const week = weekIndex(selDate);
    const sug = Coach.suggestions(PL, store, week, selDate, sessionPlan(selDate).items)
      .filter(s => !injuryActive() || s.kind === 'deload' || s.kind === 'hint');
    if (injuryActive()) sug.unshift({ kind: 'hint', text: '伤病周期间减少抓握训练，暂停加重建议。请逐项确认动作是否适合，必要时改为休息。' });
    $('coachSub').textContent = PL.PHASES[PL.phaseOfWeek(week)].name + ' · 根据训练记录动态生成';
    if (!sug.length) {
      box.innerHTML = '<div class="coach-empty">当前没有需要调整的地方，按计划执行即可。练后记得点「记录」。</div>';
      return;
    }
    const ICO = { up: '↑', down: '↓', swap: '⇄', deload: '−', hint: 'i' };
    box.innerHTML = '';
    sug.forEach(s => {
      const row = document.createElement('div');
      row.className = 'coach-row';
      row.innerHTML = `<div class="coach-ico ${s.kind}">${ICO[s.kind] || 'i'}</div><div class="coach-text">${escapeHtml(s.text)}</div>`;
      if (s.kind === 'up' || s.kind === 'down') {
        const b = document.createElement('button');
        b.className = 'coach-act'; b.textContent = `采纳 ${s.w}kg`;
        b.onclick = () => { if (guard()) return; store.wov[s.id] = s.w; save(); renderSession(); toast(`已设定 ${EX[s.id].name} 下次 ${s.w}kg`); };
        row.appendChild(b);
      } else if (s.kind === 'swap' && s.alt) {
        const b = document.createElement('button');
        b.className = 'coach-act'; b.textContent = `换 ${EX[s.alt].name}`;
        b.onclick = () => {
          if (guard()) return;
          if (!store.exSwap[selDate]) store.exSwap[selDate] = {};
          store.exSwap[selDate][s.id] = s.alt;
          save(); renderSession(); toast('今日动作已替换');
        };
        row.appendChild(b);
      } else if (s.kind === 'deload' && week === weekIndex()) {
        const b = document.createElement('button');
        b.className = 'coach-act'; b.textContent = '本周减量';
        b.onclick = () => { if (guard()) return; store.forceDeload = weekIndex(); save(); renderWeek(); renderSession(); toast('本周已按减量周执行'); };
        row.appendChild(b);
      }
      box.appendChild(row);
    });
  }

  /* ---------- 主项热身阶梯 ---------- */
  function exerciseUsesBarbell(id) {
    return (EX[id]?.gear || []).includes('杠铃');
  }
  function plateSettings() {
    const settings = store.plateSettings;
    return Number.isFinite(settings?.bar) && Array.isArray(settings.plates) && settings.plates.length
      ? settings : TrainingTools.plateDefaults;
  }
  function plannedWeight(id, rx, date) {
    if (rx.bw) return 0;
    const past = setsOfRecord(previousLog(id, date));
    return Number(rx.w || past[past.length - 1]?.w || presetWeight(id, rx));
  }
  function primaryLifts(date) {
    const plan = sessionPlan(date);
    const mains = plan.items.filter(item => item.main || exerciseUsesBarbell(item.id));
    return (mains.length ? mains : plan.items.filter(item => plannedWeight(item.id, item.rx, date) > 0))
      .slice(0, mains.length ? 2 : 1);
  }

  function renderPlateTool(container, targetWeight) {
    container.innerHTML = `<div class="plate-fields">
      <label>目标总重（kg）<input data-plate="target" type="number" inputmode="decimal" min="0" max="1000" step="0.01"></label>
      <label>空杆（kg）<input data-plate="bar" type="number" inputmode="decimal" min="0.25" max="1000" step="0.01"></label>
      <label class="plate-sizes">可用片重（kg，以逗号分隔）<input data-plate="sizes" type="text" maxlength="100"></label>
      <p data-plate="result" class="plate-result" role="status"></p>
      <button class="btn ghost" data-plate="save" type="button">保存空杆和片重</button>
    </div>`;
    const target = container.querySelector('[data-plate="target"]');
    const bar = container.querySelector('[data-plate="bar"]');
    const sizes = container.querySelector('[data-plate="sizes"]');
    const result = container.querySelector('[data-plate="result"]');
    const saveSettings = container.querySelector('[data-plate="save"]');
    const settings = plateSettings();
    target.value = targetWeight > 0 ? targetWeight : '';
    bar.value = settings.bar;
    sizes.value = settings.plates.join('，');
    saveSettings.hidden = isRo();
    function parseSettings() {
      const raw = sizes.value.trim().split(/[\s,，、]+/).filter(Boolean);
      const values = raw.map(Number);
      if (!Number.isFinite(bar.valueAsNumber) || bar.valueAsNumber < 0.25 || bar.valueAsNumber > 1000 ||
          bar.validity.stepMismatch || !values.length ||
          values.some(n => !Number.isFinite(n) || n < 0.25 || n > 100 || Number(n.toFixed(2)) !== n)) return null;
      return { bar: bar.valueAsNumber, plates: [...new Set(values)].sort((a, b) => b - a) };
    }
    function calculate() {
      const selected = parseSettings();
      if (!selected) { result.textContent = '请输入有效的空杆重量和可用片重。'; return; }
      if (!target.value) { result.textContent = '输入目标总重，查看每边怎么装片。'; return; }
      const targetKg = target.valueAsNumber;
      if (targetKg < selected.bar) { result.textContent = '目标重量低于空杆重量。'; return; }
      const loaded = TrainingTools.loadPlates(targetKg, selected.bar, selected.plates);
      if (!loaded) { result.textContent = '请检查目标总重。'; return; }
      const perSide = loaded.perSide.map(([kg, qty]) => `${kg} kg × ${qty}`).join(' ＋ ');
      const exact = Math.abs(loaded.weight - targetKg) < 0.001;
      result.textContent = `${exact ? '总重' : '最接近且不超过目标'} ${loaded.weight} kg · ${perSide ? '每边 ' + perSide : '仅空杆'}`;
    }
    for (const field of [target, bar, sizes]) field.oninput = calculate;
    saveSettings.onclick = () => {
      if (guard()) return;
      const weights = parseSettings();
      if (!weights) { calculate(); return; }
      store.plateSettings = weights;
      const persisted = save();
      if (persisted) toast('空杆重量和可用杠铃片已保存');
      if (container.id === 'logPlateFields') {
        renderWarmup();
        renderLogWarmup();
      } else renderWarmup(true);
    };
    calculate();
  }

  function renderWarmup(keepPlateInputs = false) {
    const box = $('warmupBox');
    box.replaceChildren();
    if (!PL) return;
    const date = selDate;
    const mains = primaryLifts(date);
    const firstBarbell = mains.find(item => exerciseUsesBarbell(item.id));
    if (!keepPlateInputs) renderPlateTool($('trainingPlateFields'), firstBarbell ? plannedWeight(firstBarbell.id, firstBarbell.rx, date) : 0);
    const savedIds = Object.keys(store.warmupDone[date] || {}).filter(id => Object.hasOwn(EX, id));
    for (const id of new Set([...mains.map(item => item.id), ...savedIds])) {
      const group = warmupGroup(id, date);
      if (group) box.append(group);
    }
  }
  function warmupGroup(id, date) {
    const rx = dayRx(id,date), unit = setUnit(rx);
    const saved = store.warmupDone[date]?.[id] || [];
    const steps = unit.startsWith('次') ? TrainingTools.warmupSteps(
      plannedWeight(id, rx, date), exerciseUsesBarbell(id) ? plateSettings() : null
    ) : [];
    if (!steps.length && !saved.length) return null;
    const entries = steps.map(step => ({
      step, index: saved.findIndex(row => !row.manual && row.w === step.w && row.r === step.r)
    }));
    saved.forEach((step, index) => {
      if (!entries.some(entry => entry.index === index)) entries.push({ step, index });
    });
    const group = document.createElement('div');
    group.className = 'warmup-exercise';
    const title = document.createElement('b');
    title.textContent = `${EX[id].name} · 热身组`;
    group.append(title);
    for (const { step, index } of entries) {
      const label = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = index !== -1;
      check.disabled = isRo();
      check.onchange = () => {
        if (guard()) return;
        const rows = [...(store.warmupDone[date]?.[id] || [])];
        if (check.checked) rows.push(step);
        else if (rows[index] === step || (!rows[index]?.manual && rows[index]?.w === step.w && rows[index].r === step.r)) {
          rows.splice(index, 1);
        }
        saveWarmupRows(date, id, rows);
      };
      label.append(check, `${step.w ? step.w + ' kg' : '徒手'} × ${step.r} ${unit}`);
      group.append(label);
    }
    return group;
  }
  function saveWarmupRows(date, id, rows) {
    const byDay = store.warmupDone[date] ||= {};
    if (rows.length) byDay[id] = rows;
    else delete byDay[id];
    if (!Object.keys(byDay).length) delete store.warmupDone[date];
    save();
    renderWarmup(true);
    if (logContext?.id === id && logContext.date === date) renderLogWarmup();
    renderWeeklyReview();
  }
  function renderLogWarmup() {
    const { id, date } = logContext;
    const fields = $('logWarmupFields');
    fields.replaceChildren();
    const group = warmupGroup(id, date);
    if (group) fields.append(group);
    const form = document.createElement('form');
    form.className = 'warmup-form';
    const unit = setUnit(dayRx(id,date));
    form.innerHTML = `<label>重量（kg）<input name="weight" type="number" inputmode="decimal" min="0" step="any" value="0" required></label>
      <label>完成量（${unit}）<input name="amount" type="number" inputmode="numeric" min="1" step="1" required></label>
      <button class="btn ghost" type="submit">添加热身组</button>`;
    form.onsubmit = e => {
      e.preventDefault();
      if (!canWriteLog() || !form.reportValidity()) return;
      const weight = form.elements.weight.valueAsNumber;
      const amount = form.elements.amount.valueAsNumber;
      const rows = store.warmupDone[date]?.[id] || [];
      const clock = fields.querySelector('.work-clock')?.clock;
      if (clock) { clock.elapsed = 0; clock.done = false; }
      saveWarmupRows(date, id, [...rows, { w: weight, r: amount, manual: true }]);
    };
    const duration = timeTarget(dayRx(id,date).r);
    if (duration) {
      const clock = document.createElement('div');
      fields.append(clock);
      attachClock(clock,['warmup',id,store.warmupDone[date]?.[id]?.length || 0],duration,EX[id].name+'热身',form.elements.amount);
      form.addEventListener('submit', e => {
        if (clock.clock?.from != null) {
          e.preventDefault(); e.stopImmediatePropagation(); toast('请先暂停热身计时');
        }
      },true);
    }
    fields.append(form);
  }

  /* ---------- 训练容量统计 ---------- */
  function drawVolume() {
    const c = $('volChart'); if (!c) return;
    const ctx = c.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const W = c.clientWidth, H = 220;
    c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const history = TrainingTools.exerciseHistory(store.logs, setsOfRecord);
    const now = mondayOf(new Date());
    const weeks = [];
    for (let i = 7; i >= 0; i--) { const ws = addDays(now, -7 * i); weeks.push({ label: `${ws.getMonth() + 1}/${ws.getDate()}`, vol: {}, total: 0 }); }
    const wIndexOf = ds => { const idx = 7 + Math.round((mondayOf(fromISO(ds)) - now) / 86400000 / 7); return (idx >= 0 && idx < 8) ? idx : -1; };
    let totalAll = 0; const sessionDays = new Set(); const muscleTotal = {};
    for (const [id, days] of history) {
      const ex = EX[id]; if (!ex) continue;
      const fallback = historyUnit(id);
      for (const { date, sets } of days) {
        const wi = wIndexOf(date); if (wi < 0 || date > todayISO || !sets.length) continue;
        sessionDays.add(date);
        const ton = sets.reduce((sum, set) => sum + TrainingTools.setVolume(set, fallback), 0);
        if (!ton) continue;
        weeks[wi].total += ton; totalAll += ton;
        const ms = ex.muscles || ['core'];
        ms.forEach(m => { weeks[wi].vol[m] = (weeks[wi].vol[m] || 0) + ton / ms.length; muscleTotal[m] = (muscleTotal[m] || 0) + ton / ms.length; });
      }
    }
    const { streak } = Experience.summary(history, todayISO);
    $('volStats').innerHTML =
      `<div class="vs"><b>${(weeks[7].total / 1000).toFixed(1)}t</b><span>本周容量</span></div>` +
      `<div class="vs"><b>${streak}</b><span>连续训练(天)</span></div>` +
      `<div class="vs"><b>${sessionDays.size}</b><span>近8周训练日</span></div>` +
      `<div class="vs"><b>${(totalAll / 1000).toFixed(1)}t</b><span>近8周总容量</span></div>`;
    const top = Object.entries(muscleTotal).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]);
    const COLORS = ['#3ddc84', '#2dd4bf', '#f0c464', '#ef7a82'];
    $('volLegend').innerHTML = top.length
      ? top.map((m, i) => `<span class="vl"><i style="background:${COLORS[i]}"></i>${Fig.MUSCLE_LABEL[m] || m}</span>`).join('')
      : '<span class="vl">近八周暂无带负重的次数记录</span>';
    if (!top.length) {
      ctx.fillStyle = '#5d6b7e'; ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('按重量与次数统计每周容量（吨）', W / 2, H / 2);
      return;
    }
    const maxV = Math.max(...weeks.map(w => Math.max(...top.map(m => w.vol[m] || 0))), 1);
    const padL = 42, padB = 26, padT = 14, cw = (W - padL - 16) / 8;
    ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1;
    ctx.fillStyle = '#5d6b7e'; ctx.font = '10px sans-serif'; ctx.textAlign = 'right';
    for (let g = 0; g <= 2; g++) {
      const y = padT + (H - padT - padB) * g / 2;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - 12, y); ctx.stroke();
      ctx.fillText(((maxV * (2 - g) / 2) / 1000).toFixed(1) + 't', padL - 6, y + 3);
    }
    weeks.forEach((w, i) => {
      const x0 = padL + i * cw, bw = Math.min(14, (cw - 10) / top.length);
      top.forEach((m, j) => {
        const v = w.vol[m] || 0, h = (H - padT - padB) * v / maxV;
        if (h < 1) return;
        const x = x0 + (cw - bw * top.length) / 2 + j * bw;
        ctx.fillStyle = COLORS[j]; ctx.globalAlpha = .9;
        ctx.beginPath(); ctx.roundRect(x, H - padB - h, bw - 2, h, 3); ctx.fill();
        ctx.globalAlpha = 1;
      });
      ctx.fillStyle = '#5d6b7e'; ctx.textAlign = 'center';
      ctx.fillText(w.label, x0 + cw / 2, H - 8);
    });
  }

  /* ---------- 1RM 自动校准面板 ---------- */
  function renderRM() {
    const box = $('rmList');
    if (!box) return;
    if (!PL) { box.innerHTML = '<div class="coach-empty">先完成问卷生成计划，这里会显示主项 1RM 的自动校准。</div>'; return; }
    const ids = new Set();
    (PL.mainLifts || []).forEach(id => ids.add(id));
    if (PL === PLAN) ME_LIFTS.forEach(id => ids.add(id));
    Object.keys(store.rm || {}).forEach(id => ids.add(id));
    (store.logs || []).forEach(l => { if (Coach.RM_OK.has(l.id)) ids.add(l.id); });
    const list = [...ids].filter(id => EX[id] && Coach.RM_OK.has(id));
    if (!list.length) {
      box.innerHTML = '<div class="coach-empty">还没有可校准的动作。训练后点动作行「记录」，填入重量×次数×RPE，这里会自动反推 1RM 并更新处方重量。</div>';
      return;
    }
    box.innerHTML = '';
    for (const id of list) {
      const cal = store.rm && store.rm[id];
      const L = PL.meta && PL.meta.loads && PL.meta.loads[id];
      const locked = !!(store.rmLock && store.rmLock[id]);
      const base = L ? L.rm : null;
      const cur = cal ? cal.v : base;
      const src = locked ? '已锁定'
        : cal ? `自动校准 · ${cal.n} 次记录`
        : L ? (L.est ? '问卷估算' : '问卷实测') : '暂无数据';
      const row = document.createElement('div');
      row.className = 'rm-row';
      const sample = cal ? `${cal.w}kg×${cal.r} @RPE${cal.rpe || '–'} → ${cal.est}kg · ${cal.at}` : '记录一组 1–12 次、RPE≥7 的动作即可开始校准';
      const delta = (cal && base) ? `（问卷基线 ${base}kg，${cal.v >= base ? '+' : ''}${(cal.v - base).toFixed(1)}kg）` : '';
      row.innerHTML = `<div class="rm-main"><b>${EX[id].name}</b>
          <span class="rm-val">${escapeHtml(cur != null ? cur + 'kg' : '–')}</span>
          <span class="rm-src${locked ? ' locked' : ''}">${escapeHtml(src)}</span></div>
        <div class="rm-sub">${escapeHtml(sample)}${escapeHtml(delta)}</div>`;
      const acts = document.createElement('div');
      acts.className = 'rm-acts';
      const inp = document.createElement('input');
      inp.type = 'number'; inp.step = '2.5'; inp.min = '2.5'; inp.max = '1000'; inp.setAttribute('aria-label', EX[id].name + ' 手动 1RM，千克'); inp.placeholder = '手动 1RM';
      inp.className = 'rm-input'; inp.value = locked && cal ? cal.v : '';
      const setBtn = document.createElement('button');
      setBtn.className = 'coach-act'; setBtn.textContent = '设定';
      setBtn.onclick = () => {
        if (guard()) return;
        const v = parseFloat(inp.value);
        if (!inp.value || !inp.reportValidity()) return;
        store.rm[id] = Object.assign({}, store.rm[id], { v: Coach.round25(v), n: (store.rm[id] && store.rm[id].n) || 0, at: todayISO, sig: 'manual' });
        store.rmLock[id] = true;
        save(); renderRM(); renderSession(); toast(`${EX[id].name} 1RM 已手动设为 ${Coach.round25(v)}kg 并锁定`);
      };
      const lockBtn = document.createElement('button');
      lockBtn.className = 'coach-act';
      lockBtn.textContent = locked ? '🔓 解锁自动' : '🔒 锁定';
      lockBtn.onclick = () => {
        if (guard()) return;
        if (locked) delete store.rmLock[id]; else store.rmLock[id] = true;
        save(); renderRM(); renderSession();
        toast(locked ? '已解锁，后续记录会继续自动校准' : '已锁定，自动校准不再改动该动作');
      };
      acts.append(inp, ' kg'); acts.appendChild(setBtn);
      if (cal || L) acts.appendChild(lockBtn);
      row.appendChild(acts);
      box.appendChild(row);
    }
  }

  /* ---------- 数据备份与迁移 ----------
   * 导出：全量（btnExport）/ 单档案（btnExportCur），统一 fit-studio 格式；
   * 导入：见下方 importFile，兼容旧版 fitstudio entries 格式，导入前自动留快照可撤销。 */
  function download(name, obj) {
    const blob = obj instanceof Blob ? obj : new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  $('btnExportSets').onclick = () => {
    if (activeProfile().cloud) { toast('仅可导出自己的训练组'); return; }
    try {
      const csv = Backup.setsCSV(store);
      const count = csv.split('\r\n').length - 2;
      if (!count) { toast('当前档案还没有已记录的正式组'); return; }
      download(`fitstudio-sets-${todayISO}.csv`, new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      toast(`已导出 ${count} 组，CSV 仅供分析。恢复档案请用 JSON 备份。`);
    } catch { toast('导出失败，请核对档案数据后重试。'); }
  };
  $('btnExportCur').onclick = () => {
    const p = activeProfile();
    if (p.cloud) { toast('云档案以对方设备为准，请在对方设备上导出'); return; }
    const bak = collectBackup();
    bak.scope = 'profile';
    bak.profiles = { active: p.id, list: [p] };
    bak.data = { [p.id]: store };
    download(`fitstudio-${p.id}-${todayISO}.json`, bak);
    toast(`当前档案「${p.name}」已导出，妥善保存`);
    renderBackupCard();
  };

  /* ---------- 新手引导 ---------- */
  const GUIDE_STEPS = [
    { t: '① 你的专属计划', h: '<p>篮球示例的训练页可点「创建我的计划」，也可在侧栏档案下拉框或手机「更多」里选择自己的档案，填写<b>健身问卷</b>，系统自动生成训练、饮食和 12 周目标。</p><p>「训练计划」页看全貌，随时改问卷重新生成，记录会保留。</p>' },
    { t: '② 跟着周历练', h: '<p>「本周训练」顶部周历：<b>绿色 = 力量日</b>。点当天看动作示范、处方、热身阶梯和器械清单。</p><p>时间不固定？点训练清单标题旁的「⇄ 换日/改期」取消 / 换日；两次下肢课间隔不足 48 小时会自动警告。</p>' },
    { t: '③ 边练边记组', h: '<p>点<b>「开始训练」</b>或动作旁的<b>「记组」</b>，逐组填重量、次数和 RPE，保存后自动开始组间休息计时。教练建议会根据训练记录更新。</p><p>数据存本机浏览器，<b>换设备前记得导出备份</b>（数据记录页）。手机可「添加到主屏幕」当 App 用。</p>' }
  ];
  let guideIdx = 0, welcomeGuide = false;
  function renderGuide() {
    const direct = welcomeGuide && PL === PLAN && !isRo() && !$('btnFocus').hidden && selDate === todayISO;
    $('guideStart').hidden = !direct;
    if (welcomeGuide) {
      $('guideStep').innerHTML = '<h3 id="guideHeading">从你的训练目标开始</h3>' +
        '<p>填写问卷，按目标、时间和器械生成个人计划。也可以先试篮球体能或宿舍短训。</p>' +
        '<p id="guideExample"></p>' +
        '<p>首次联网缓存后可离线使用。本机版请定期导出，云版需登录联网同步。</p>';
      $('guideExample').textContent = direct
        ? $('todayPlan').textContent + '。记组后保存在篮球示例档案。'
        : '周四宿舍课约 20 分钟，准备泡沫轴、弹力带和垫子。可先在周历选中周四查看示范。';
      if (direct) $('guideStart').textContent = '开始今日示例 · ' + $('sessionTitle').textContent;
      $('guideDots').hidden = true;
      $('guideNext').textContent = '创建我的计划';
      $('guideSkip').textContent = '先看篮球示例';
      return;
    }
    const s = GUIDE_STEPS[guideIdx];
    $('guideStep').innerHTML = `<h3 id="guideHeading">${s.t}</h3>${s.h}`;
    $('guideDots').hidden = false;
    $('guideDots').innerHTML = GUIDE_STEPS.map((_, i) => `<i class="${i === guideIdx ? 'on' : ''}"></i>`).join('');
    $('guideNext').textContent = guideIdx === GUIDE_STEPS.length - 1 ? '开始使用 ✓' : '下一步 →';
    $('guideSkip').textContent = '跳过';
  }
  function showGuide(welcome = false) {
    welcomeGuide = welcome;
    guideIdx = 0;
    renderGuide();
    showOverlay('guideModal','guideNext');
  }
  function closeGuide() {
    try { localStorage.setItem('fitstudio_guide_v1', '1'); } catch (e) { /* 本次会话仍可继续 */ }
    hideOverlay('guideModal');
  }
  $('guideNext').onclick = () => {
    if (welcomeGuide) { closeGuide(); createPersonalPlan(); }
    else if (guideIdx < GUIDE_STEPS.length - 1) { guideIdx++; renderGuide(); }
    else closeGuide();
  };
  $('guideSkip').onclick = closeGuide;
  $('guideStart').onclick = () => {
    closeGuide();
    if (PL === PLAN && !isRo() && selDate === todayISO && !$('btnFocus').hidden) $('btnFocus').click();
  };
  $('btnReplayGuide').onclick = () => showGuide();

  /* ---------- 训练记录 / 手动调整弹窗（逐组） ---------- */
  let logContext = null, lastQuickSaveAt = 0;
  const RPE_OPTS = '<option value="">RPE</option>' + [5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map(v => `<option value="${v}">${v}</option>`).join('');
  $('quickRpe').innerHTML = RPE_OPTS;
  $('quickRpe').options[0].text = '可选';
  function setRow(w, r, rpe) {
    const row = document.createElement('div');
    row.className = 'set-row';
    const unit = setUnit(dayRx(logContext.id, logContext.date));
    row.innerHTML = `<input type="number" class="sw" step="any" min="0" inputmode="decimal" placeholder="kg" aria-label="重量（kg）">
      <span class="sx">×</span><input type="number" class="sr" min="1" inputmode="numeric" placeholder="${unit}" aria-label="完成量（${unit}）">
      <select class="srpe" aria-label="RPE（可选）">${RPE_OPTS}</select>
      <button class="sdel" type="button" aria-label="移除本组">✕</button>`;
    row.querySelector('.sw').value = w ?? '';
    row.querySelector('.sr').value = r ?? '';
    row.querySelector('.srpe').value = rpe || '';
    row.querySelector('.sdel').onclick = () => { row.remove(); if (!$('logSets').children.length) $('logSets').appendChild(setRow()); };
    return row;
  }
  function quickRecord() {
    const { id, date } = logContext;
    return store.logs.find(rec => rec.quick && rec.id === id && rec.d === date);
  }
  function presetWeight(id, rx) {
    if (rx.bw) return 0;
    if (rx.w) return rx.w;
    const text = EX[id].start;
    if (/^(先徒手|徒手|自重|轻阻力带|泡沫轴)/.test(text)) return 0;
    return text.match(/^(?:(?:每手|配重片)\s*)?(\d+(?:\.\d+)?)(?:[–-]\d+(?:\.\d+)?)?\s*kg/i)?.[1] ?? '';
  }
  function showLoadControls(show) {
    $('weightControls').hidden = $('stepControl').hidden = !show;
    $('addLoad').hidden = show;
  }
  $('addLoad').onclick = () => {
    showLoadControls(true);
    $('quickWeight').focus();
  };
  function notePreview(id, date) {
    const { equipment, cue } = store.exerciseNotes[id] || {};
    const daily = store.sessionNotes[date]?.[id];
    return [equipment, cue, daily ? '本次：' + daily : ''].filter(Boolean).join(' · ');
  }
  function fillLogNotes() {
    const { id, date } = logContext;
    const notes = store.exerciseNotes[id] || {};
    $('logEquipmentNote').value = notes.equipment || '';
    $('logExerciseNote').value = notes.cue || '';
    $('logDayNote').value = store.sessionNotes[date]?.[id] || '';
    $('logNoteStatus').textContent = '';
    $('logNotes').open = !!notePreview(id, date);
  }
  $('logSaveNotes').onclick = () => {
    if (!canWriteLog()) return;
    const { id, date } = logContext;
    const equipment = $('logEquipmentNote').value.trim();
    const cue = $('logExerciseNote').value.trim();
    const daily = $('logDayNote').value.trim();
    if (equipment || cue) store.exerciseNotes[id] = { equipment, cue };
    else delete store.exerciseNotes[id];
    if (daily) (store.sessionNotes[date] ||= {})[id] = daily;
    else if (store.sessionNotes[date]) {
      delete store.sessionNotes[date][id];
      if (!Object.keys(store.sessionNotes[date]).length) delete store.sessionNotes[date];
    }
    const persisted = save();
    renderSession();
    $('logNoteStatus').textContent = persisted ? '备注已保存' : '备注暂存，请导出备份。';
  };
  function updateLogPlateTarget() {
    const target = $('logPlateFields').querySelector('[data-plate="target"]');
    if (!target) return;
    target.value = $('quickWeight').value;
    target.oninput();
  }
  function showPendingSet() {
    const set = readSet($('quickWeight'), $('quickReps'), $('quickRpe'));
    const unit = $('quickRepLabel').textContent;
    $('logQuickStatus').textContent = set ? '待记 · ' + setText(set, unit === '次数' ? '次' : unit) : '';
  }
  $('quickWeight').oninput = () => { updateLogPlateTarget(); showPendingSet(); };
  $('quickReps').oninput = showPendingSet;
  function adjustQuick(field, delta) {
    if (!canWriteLog()) return;
    const input = $(field);
    if (field === 'quickReps' && $('workClock').clock?.from != null) {
      $('logQuickStatus').textContent = '请先暂停动作计时。';
      return;
    }
    const value = input.valueAsNumber;
    if (!Number.isFinite(value)) { input.focus(); return; }
    input.value = Math.max(Number(input.min), Number((value + delta).toFixed(6)));
    if (field === 'quickWeight') updateLogPlateTarget();
    showPendingSet();
  }
  const stepKey = 'fitstudio_weight_step_v1';
  const stepPicker = $('weightStep');
  const savedStep = readRaw(stepKey);
  if (Array.from(stepPicker.options).some(o => o.value === savedStep)) stepPicker.value = savedStep;
  function showStep() {
    $('weightDown').setAttribute('aria-label', '减轻 ' + stepPicker.value + ' 千克');
    $('weightUp').setAttribute('aria-label', '增加 ' + stepPicker.value + ' 千克');
  }
  showStep();
  stepPicker.onchange = () => {
    showStep();
    try { localStorage.setItem(stepKey, stepPicker.value); } catch { /* 仅本页生效 */ }
  };
  $('weightDown').onclick = () => adjustQuick('quickWeight', -Number(stepPicker.value));
  $('weightUp').onclick = () => adjustQuick('quickWeight', Number(stepPicker.value));
  for (const input of [$('quickWeight'), $('quickReps')]) {
    input.onfocus = () => input.select();
    input.onkeydown = e => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      if (input.id === 'quickWeight') $('quickReps').focus();
      else input.blur();
    };
  }
  $('amountDown').onclick = () => adjustQuick('quickReps', -1);
  $('amountUp').onclick = () => adjustQuick('quickReps', 1);
  function renderSetStage(count) {
    const pending = !!(logContext.advance || logContext.review);
    $('logSetTitle').textContent = pending ? '计划组已完成' : `第 ${count + 1} 组`;
    $('logSetInputs').hidden = pending;
    $('logExtraSet').hidden = !pending;
    $('logQuickSave').hidden = pending || !$('logDetails').hidden;
  }
  function renderQuickLog() {
    const { id, date } = logContext;
    const rx = dayRx(id, date), unit = setUnit(rx);
    const sets = setsOfRecord(quickRecord());
    const prior = setsOfRecord(previousLog(id, date));
    const last = sets[sets.length - 1];
    const priorSet = prior[Math.min(sets.length, prior.length - 1)];
    const preset = [last, priorSet].find(set => set && (!set.unit || set.unit === unit));
    renderSetStage(sets.length);
    $('logSetProgress').textContent = `已记 ${sets.length} / ${rx.s} 组`;
    $('logTarget').textContent = `计划 ${rx.s} 组 × ${rx.r}${unit === '次' ? ' 次' : ''} · ${weightText(EX[id], rx)}`;
    const baseWeight = presetWeight(id, rx);
    const weight = preset?.w ?? baseWeight;
    const optionalLoad = baseWeight === 0 || (unit === '秒' && !baseWeight);
    showLoadControls(!optionalLoad || Number(weight) > 0);
    if (optionalLoad) $('logTarget').textContent += ' · 无额外负重按 0 kg 记';
    if (unit === '秒') $('logTarget').textContent += ' · 记录实际秒数';
    $('quickRepLabel').textContent = unit === '次' ? '次数' : unit;
    $('amountDown').setAttribute('aria-label', '减少 1 ' + unit);
    $('amountUp').setAttribute('aria-label', '增加 1 ' + unit);
    $('setMeter').max = rx.s;
    $('setMeter').value = sets.length;
    const reuse = $('usePriorSet'), same = prior[sets.length];
    reuse.hidden = !same || same.r <= 0 || (same.unit && same.unit !== unit) || unit === '秒';
    if (!reuse.hidden) {
      reuse.textContent = '沿用上次第 ' + (sets.length + 1) + ' 组 · ' + setText(same, unit);
      reuse.onclick = () => {
        if (!canWriteLog()) return;
        $('quickWeight').value = same.w ?? 0;
        if (same.w > 0) showLoadControls(true);
        $('quickReps').value = same.r;
        updateLogPlateTarget();
        $('logQuickStatus').textContent = '已填入上次重量和完成量，请确认后记组。';
      };
    }
    $('quickWeight').value = optionalLoad ? weight || 0 : weight;
    updateLogPlateTarget();
    $('quickReps').value = preset?.r ?? (String(rx.r).match(/^\d+/)?.[0] || '');
    attachClock($('workClock'),['set',id,sets.length],timeTarget(rx.r),EX[id].name,true);
    $('quickRpe').value = '';
    $('logLastSet').textContent = last ? `刚记录 · ${setText(last, unit)}`
      : priorSet ? `上次 · ${setText(priorSet, unit)}` : '请按实际完成量记组。';
    $('logUndoSet').hidden = !sets.length;
    $('logFinishExercise').hidden = !sets.length || (store.exDone[date] || []).includes(id);
    $('logFinishExercise').textContent = logContext.focus && !quickRecord()?.pain && nextInSession()
      ? '完成并切换' : '完成动作';
    renderTimer();
  }
  function nextInSession() {
    const { id, date } = logContext;
    return exList(date).find(item => item !== id && !(store.exDone[date] || []).includes(item));
  }
  function focusHint() {
    if (!logContext?.focus) return;
    if (quickRecord()?.pain) { $('focusNext').textContent = '有不适记录，请暂停相关动作。自动切换已关闭。'; return; }
    const next = nextInSession();
    if (logContext.review) {
      $('focusNext').textContent = next ? '确认后切换 · ' + EX[next].name : '确认后结束本次训练';
      return;
    }
    const noRest = dayRx(logContext.id, logContext.date).rest === 0;
    const when = noRest ? '达标后留 5 秒撤销，再自动' : '完成计划组后自动';
    const pending = noRest ? '倒计时结束自动' : '休息结束自动';
    $('focusNext').textContent = (logContext.advance ? pending : when) +
      (next ? '切换 · ' + EX[next].name : '结束本次训练') + ' · 疼痛请停止';
  }
  function cancelAdvance() {
    if (!logContext?.advance) return;
    if (logContext.transitionOnly) stopTimer();
    logContext.advance = false;
    logContext.review = true;
    renderSetStage(setsOfRecord(quickRecord()).length);
    $('focusNext').textContent = '已暂停自动切换，可手动完成动作';
  }
  $('logScroll').addEventListener('input', cancelAdvance);
  $('logScroll').addEventListener('click', e => {
    if (e.target.closest('button,summary')) cancelAdvance();
  }, true);
  $('logExtraSet').onclick = () => {
    logContext.review = false;
    renderSetStage(setsOfRecord(quickRecord()).length);
    focusHint();
    $('quickReps').focus();
  };
  function logOverflow() {
    const box = $('logScroll');
    $('logMore').hidden = !logContext || box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
  }
  $('logScroll').onscroll = logOverflow;
  $('logMore').onclick = () => $('logScroll').scrollBy(0, Math.max(90, $('logScroll').clientHeight * .75));
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(logOverflow);
    for (const id of ['logScroll','logQuickPanel','logDetails']) observer.observe($(id));
  }
  function openLog(id, focus = false, resume = focus) {
    if (guard()) return;
    logContext = { id, date: selDate, profile: profiles.active, focus };
    const rec = quickRecord();
    const hasTimer = [...workClocks.values()].some(c => timedSet(c) && c.id === id && c.date === selDate);
    logContext.review = resume && !hasTimer && !rec?.pain && setsOfRecord(rec).length >= dayRx(id).s;
    $('logModal').classList.toggle('immersive', focus);
    $('focusNext').hidden = !focus;
    focusHint();
    lastQuickSaveAt = 0;
    $('logTitle').textContent = EX[id].name;
    if (focus) loadExercise(id);
    $('logSessionDate').textContent = trainingDate(selDate) +
      (focus ? ' · 沉浸训练 ' + (exList(selDate).indexOf(id)+1) + '/' + exList(selDate).length : '');
    $('logQuickStatus').textContent = logContext.review ? '上次已达标，请确认完成' : '';
    showLogDetails(false);
    fillLogNotes();
    $('logHistory').open = false;
    $('logHistoryDays').replaceChildren();
    $('logWarmup').open = false;
    renderLogWarmup();
    $('logPlates').hidden = !exerciseUsesBarbell(id);
    $('logPlates').open = false;
    $('logPlateFields').replaceChildren();
    $('logTimerSlot').appendChild($('restTimer'));
    renderQuickLog();
    if (exerciseUsesBarbell(id)) renderPlateTool($('logPlateFields'), Number($('quickWeight').value));
    showOverlay('logModal','logClose');
    globalThis.Pilot?.track('start');
    $('logScroll').scrollTop = 0;
    logOverflow();
    document.body.classList.add('logging-workout');
  }
  function closeLog() {
    if (logContext?.transitionOnly) stopTimer();
    hideOverlay('logModal');
    document.body.classList.remove('logging-workout');
    $('trainingTimerHome').appendChild($('restTimer'));
    $('workClock').clock = null;
    $('logWarmupFields').replaceChildren();
    $('logHistoryDays').replaceChildren();
    logContext = null;
    renderPendingClocks();
  }
  function canWriteLog() {
    if (!logContext || guard()) return false;
    if (logContext.profile === profiles.active) return true;
    closeLog();
    toast('档案已切换，请重新打开记录。');
    return false;
  }
  function showLogDetails(show) {
    $('logQuickPanel').hidden = show;
    $('quickFeedback').hidden = show;
    $('logQuickSave').hidden = show || !!(logContext.review || logContext.advance);
    $('logScroll').scrollTop = 0;
    $('logDetails').hidden = !show;
    $('logDetailsBtn').setAttribute('aria-expanded', String(show));
    if (!show) return;
    const { id, date } = logContext;
    const rec = quickRecord();
    const rx = dayRx(id, date);
    const box = $('logSets');
    const sets = setsOfRecord(rec);
    box.replaceChildren(...(sets.length ? sets.map(s => setRow(s.w, s.r, s.rpe)) : [setRow(presetWeight(id, rx))]));
    $('logDate').value = date;
    $('logDate').disabled = !!rec;
    $('logSetColumns').textContent = `重量（kg） · ${setUnit(rx)} · RPE`;
    $('logPain').checked = !!rec?.pain;
    setPainAt(rec?.painAt || null);
    $('ovW').value = store.wov[id] || '';
    $('ovS').value = store.rxov[id]?.s || '';
    $('ovR').value = store.rxov[id]?.r || '';
  }
  function readSet(weight, reps, rpe) {
    const w = weight.valueAsNumber, r = reps.valueAsNumber;
    return Number.isFinite(w) && w >= 0 && Number.isInteger(r) && r > 0
      ? { w, r, rpe: Number(rpe.value) || 0 } : null;
  }
  function writeLog(date, sets, pain, painAt, existing, quick) {
    const top = sets.reduce((a, b) => (b.w > a.w || (b.w === a.w && b.r > a.r)) ? b : a, { w: 0, r: 0, rpe: 0 });
    const rec = { d: date, id: logContext.id, sets, w: top.w, r: top.r, rpe: top.rpe, pain };
    if (existing?.uid) rec.uid = existing.uid;
    else if (!existing && !quick) rec.uid = recordId();
    if (pain && painAt) rec.painAt = painAt;
    if (quick) rec.quick = true;
    if (existing) store.logs.splice(store.logs.indexOf(existing), 1, rec);
    else store.logs.unshift(rec);
  }
  function refreshAfterLog() {
    renderWeek(); renderSession(); drawVolume(); renderRM(); renderBackupCard();
  }
  const recordId = () => crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  /* 疼痛部位：勾选疼痛后才展开，单选，未指定时提供通用提示。 */
  function setPainAt(v) {
    $('painAtRow').style.display = v === null && !$('logPain').checked ? 'none' : '';
    $('painAtNote').style.display = $('painAtRow').style.display;
    $('painAtChips').querySelectorAll('input[name="painAt"]').forEach(r => { r.checked = (r.value === v); });
  }
  const getPainAt = () => {
    const r = $('painAtChips').querySelector('input[name="painAt"]:checked');
    return r ? r.value : null;
  };
  $('logPain').onchange = () => setPainAt($('logPain').checked ? getPainAt() : null);
  $('logAddSet').onclick = () => {
    const rows = $('logSets').querySelectorAll('.set-row');
    const lastW = rows.length ? rows[rows.length - 1].querySelector('.sw').value : '';
    $('logSets').appendChild(setRow(lastW, '', ''));
  };
  $('logClose').onclick = closeLog;
  $('logModal').onclick = e => { if (e.target === $('logModal')) closeLog(); };
  $('logDetailsBtn').onclick = () => { if (canWriteLog()) { showLogDetails(true); $('logQuickBack').focus(); } };
  $('logQuickBack').onclick = () => { showLogDetails(false); $('logDetailsBtn').focus(); };
  $('logQuickSave').onclick = () => {
    if (!canWriteLog() || logContext.review || timerId !== null || Date.now() - lastQuickSaveAt < 450) return;
    const clock = $('workClock').clock;
    if (clock && clock.from !== null) {
      $('logQuickStatus').textContent = '请先暂停动作计时，确认实测秒数。';
      return;
    }
    const weight = $('quickWeight'), reps = $('quickReps');
    const set = readSet(weight, reps, $('quickRpe'));
    if (!set) {
      $('logQuickStatus').textContent = '请填写有效的重量和完成量。徒手动作可填 0 kg。';
      (!Number.isFinite(weight.valueAsNumber) || weight.valueAsNumber < 0 ? weight : reps).focus();
      return;
    }
    const { id, date } = logContext;
    const rec = quickRecord();
    set.unit = clock ? '秒' : setUnit(dayRx(id, date));
    const sets = [...setsOfRecord(rec), { ...set, uid: recordId() }];
    lastQuickSaveAt = Date.now();
    writeLog(date, sets, !!rec?.pain, rec?.painAt, rec, true);
    const saved = save();
    if (saved) globalThis.Pilot?.track('set');
    if (clock) { clock.elapsed = 0; clock.done = false; saveSetClocks(); }
    const rx = dayRx(id, date);
    logContext.advance = logContext.focus && saved && !rec?.pain && sets.length >= rx.s;
    logContext.transitionOnly = logContext.advance && rx.rest === 0;
    startTimer(id, logContext.transitionOnly ? 5 : rx.rest ?? 90);
    if (logContext.advance) focusHint();
    refreshAfterLog();
    renderQuickLog();
    $('logScroll').scrollTop = 0;
    $('logQuickStatus').textContent = saved ? `第 ${sets.length} 组已保存` : '本组暂存在这个页面，请导出备份。';
  };
  $('logUndoSet').onclick = () => {
    if (!canWriteLog()) return;
    const rec = quickRecord();
    cancelAdvance();
    logContext.review = false;
    const sets = setsOfRecord(rec).slice(0, -1);
    if (!rec) return;
    if (sets.length || rec.pain) writeLog(rec.d, sets, rec.pain, rec.painAt, rec, true);
    else store.logs.splice(store.logs.indexOf(rec), 1);
    if (timerId === logContext.id && timerDate === logContext.date) stopTimer();
    const saved = save();
    refreshAfterLog(); renderQuickLog(); focusHint();
    $('logQuickStatus').textContent = saved ? '已撤销最后一组' : '撤销暂存，请导出备份。';
  };
  $('logFinishExercise').onclick = finishExercise;
  function finishExercise() {
    if (!canWriteLog() || !setsOfRecord(quickRecord()).length) return;
    const clock = $('workClock').clock;
    if (clock && timedSet(clock)) {
      $('logQuickStatus').textContent = '这次计时还未记录，请记组或重置后再完成动作。';
      return;
    }
    const focus = logContext.focus;
    const next = focus && !quickRecord()?.pain && nextInSession();
    const { id, date } = logContext;
    if (timerId === id && timerDate === date && timerProfile === profiles.active) stopTimer();
    store.exDone[date] = [...new Set([...(store.exDone[date] || []), id])];
    if (exList(date).every(ex => store.exDone[date].includes(ex))) store.done[date] = true;
    Coach.calibrate(store);
    const saved = save();
    closeLog(); refreshAfterLog();
    if (!saved) return;
    if (next) {
      openLog(next, true);
      $('logQuickStatus').textContent = '已完成 ' + EX[id].name;
      return;
    }
    if (store.done[date] && !$('shareDay').hidden) {
      $('shareDay').focus();
    } else toast('已完成 ' + EX[id].name);
  }
  $('logSave').onclick = () => {
    if (!canWriteLog()) return;
    const id = logContext.id;
    const d = $('logDate').value || selDate;
    const sets = [];
    for (const row of $('logSets').querySelectorAll('.set-row')) {
      const reps = row.querySelector('.sr'), rpe = row.querySelector('.srpe');
      if (reps.value === '' && !reps.validity.badInput && !rpe.value) continue;
      const set = readSet(row.querySelector('.sw'), reps, rpe);
      if (!set) { toast('请检查各组的重量和完成量。'); return; }
      set.unit = setUnit(dayRx(id, logContext.date));
      sets.push(set);
    }
    const pain = $('logPain').checked;
    const existing = quickRecord();
    const addedSet = sets.length > setsOfRecord(existing).length;
    if (existing || sets.length || pain) {
      if (sets.length || pain) writeLog(d, sets, pain, getPainAt(), existing, !!existing);
      else store.logs.splice(store.logs.indexOf(existing), 1);
    }
    const ow = parseFloat($('ovW').value), os = parseInt($('ovS').value), orr = $('ovR').value.trim();
    if (ow > 0) store.wov[id] = ow; else delete store.wov[id];
    if (os > 0 || orr) store.rxov[id] = { s: os > 0 ? os : undefined, r: orr || undefined }; else delete store.rxov[id];
    const cal = Coach.calibrate(store);
    const saved = save();
    if (saved && addedSet) globalThis.Pilot?.track('set');
    closeLog(); refreshAfterLog();
    const hit = cal.find(c => c.id === id);
    if (saved) toast(hit ? `已保存 · ${EX[id].name} 1RM 校准为 ${hit.v}kg` : '已保存，教练建议与容量已更新');
  };
  $('logClearOv').onclick = () => {
    if (!canWriteLog()) return;
    const id = logContext.id;
    delete store.wov[id]; delete store.rxov[id];
    const saved = save();
    $('ovW').value = ''; $('ovS').value = ''; $('ovR').value = '';
    refreshAfterLog();
    if (saved) toast('已清除手动调整，跟随计划');
  };

  function loadExercise(id) {
    curExId = id;
    mainP.load(id);
    updateExInfo();
    const exs = exList(selDate);
    document.querySelectorAll('.thumb').forEach((t, i) => t.classList.toggle('active', exs[i] === id));
    document.querySelectorAll('.s-row').forEach(r => {
      const b = r.querySelector('.s-name b');
      r.classList.toggle('current', b && b.textContent === EX[id].name);
    });
  }

  function updateExInfo() {
    if (!curExId || !PL) return;
    const ex = EX[curExId], rx = dayRx(curExId);
    $('exTitle').textContent = ex.name;
    $('exEn').textContent = ex.en + ' · ' + ex.equip;
    const wChip = rx.w
      ? `<div class="chip hot">${rx.wManual ? '手动重量' : '建议重量'} <b>${escapeHtml(rx.w)}kg</b></div>`
      : `<div class="chip hot">参考重量 <b>${ex.start}</b></div>`;
    $('exChips').innerHTML = wChip +
      `<div class="chip">组数 <b>${escapeHtml(rx.s)}</b></div><div class="chip">${timeTarget(rx.r) ? '时长' : '次数'} <b>${escapeHtml(rx.r)}</b></div>` +
      (rx.rpe ? `<div class="chip">强度 <b>RPE ${escapeHtml(rx.rpe)}</b>（留${Math.max(0, 10 - rx.rpe)}次余量）</div>` : '') +
      (rx.rest ? `<div class="chip">组间休息 <b>${escapeHtml(rx.rest)}s</b></div>` : '') +
      (rx.deload ? `<div class="chip"><b>减量周</b></div>` : '') +
      (rx.test ? `<div class="chip"><b>本周测试</b></div>` : '') +
      (rx.manual ? `<div class="chip"><b>手动处方</b></div>` : '');
    $('exMuscles').innerHTML = ex.muscles.map(m => `<span class="mtag">${Fig.MUSCLE_LABEL[m] || m}</span>`).join('');
    $('exCues').innerHTML = ex.cues.map(c => `<li>${c}</li>`).join('');
  }

  /* ---------- 组间计时 ---------- */
  let timerInt = null, timerEnd = 0, timerId = null, timerProfile = null, warned = false;
  const restKey = 'fitstudio_rest_v1';
  let timerDate = null, pausedMs = 0, timerTotal = 0;
  const restLeft = () => pausedMs || Math.max(0, timerEnd - Date.now());
  function renderTimer() {
    const active = timerId !== null;
    $('restTimer').hidden = !active;
    $('btnManualRest').textContent = active ? '查看计时' : '休息计时';
    $('logQuickSave').disabled = active;
    if (!active) {
      if (logContext && PL) {
        const { id, date } = logContext;
        const rest = dayRx(id, date).rest ?? 90;
        const n = setsOfRecord(quickRecord()).length + 1;
        $('logQuickSave').textContent = '记第 ' + n + ' 组' + (rest > 0 ? '  ·  休息 ' + rest + ' 秒' : '');
      }
      return;
    }
    const left = Math.ceil(restLeft() / 1000);
    $('restMeter').max = Math.ceil(timerTotal / 1000);
    $('restMeter').value = left;
    const purpose = logContext?.transitionOnly ? '切换倒计时' : '组间休息';
    $('restTimer').ariaLabel = purpose;
    $('btnTimer').ariaLabel = logContext?.transitionOnly ? '立即切换' : '结束休息';
    $('timerExercise').textContent = EX[timerId].name + ' · ' + (pausedMs ? '已暂停' : purpose);
    $('btnTimerPause').textContent = pausedMs ? '继续' : '暂停';
    $('timerText').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  }
  // 只在启动和手动调整时保存。切回前台按截止时间校准，暂停期间保留余量。
  function saveRest() {
    try {
      if (timerId === null || logContext?.transitionOnly) sessionStorage.removeItem(restKey);
      else sessionStorage.setItem(restKey, JSON.stringify({
        id: timerId, profile: timerProfile, account: Account.user?.id ?? null, date: timerDate,
        end: timerEnd, pausedMs, total: timerTotal
      }));
    } catch { /* 隐私模式下仍可在本页计时 */ }
  }
  function restoreRest() {
    let r;
    try { r = JSON.parse(sessionStorage.getItem(restKey)); } catch { saveRest(); return; }
    if (!r) return;
    const left = r.pausedMs || r.end - Date.now();
    if (!PL || isRo() || r.profile !== profiles.active || r.account !== (Account.user?.id ?? null)
        || typeof r.id !== 'string' || !Object.hasOwn(EX, r.id)
        || !Number.isFinite(r.end) || !Number.isFinite(r.pausedMs) || r.pausedMs < 0
        || !Number.isFinite(r.total) || left <= 0 || left > r.total || r.total > 86400000
        || Date.now() - r.end > 86400000 || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) {
      saveRest();
      return;
    }
    timerId = r.id;
    timerDate = r.date;
    timerProfile = r.profile;
    timerTotal = r.total;
    timerEnd = r.end;
    pausedMs = r.pausedMs;
    if (!pausedMs) timerInt = setInterval(tickTimer, 250);
    renderTimer();
  }
  function stopTimer() {
    clearInterval(timerInt);
    if (logContext) logContext.transitionOnly = false;
    timerInt = timerId = timerProfile = timerDate = null;
    pausedMs = 0;
    warned = false;
    saveRest();
    renderTimer();
  }
  /* iOS Safari 要求 AudioContext 在用户手势中创建/恢复，否则结束提示音被静音。
   * 首次触摸/按键时解锁一次，计时结束复用同一个上下文。 */
  let audioCtx = null;
  function unlockAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) { /* 无音频环境时静默 */ }
  }
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });
  function beep() {
    try {
      unlockAudio();
      const ac = audioCtx; if (!ac) return;
      [0, 0.25, 0.5].forEach(dt => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.connect(g); g.connect(ac.destination);
        o.frequency.value = 880; g.gain.value = 0.12;
        o.start(ac.currentTime + dt); o.stop(ac.currentTime + 0.15);
      });
    } catch (e) { /* 无音频环境时静默 */ }
  }
  /* ---------- 震动提醒 ----------
   * 手机放在兜里/支架上时听不到提示音，震动更可靠。
   * iOS Safari 不支持 navigator.vibrate，按钮会显示为不可用并说明原因。 */
  const VIBE_KEY = 'fitstudio_vibe_v1';
  const vibeSupported = () => typeof navigator !== 'undefined' && 'vibrate' in navigator;
  let vibeOn = readRaw(VIBE_KEY) !== '0';
  function vibrate(pattern) {
    if (!vibeOn || !vibeSupported()) return false;
    try { return navigator.vibrate(pattern); } catch (e) { return false; }
  }
  function renderVibeBtn() {
    $('vibeControl').hidden = !vibeSupported();
    $('btnVibe').checked = vibeOn;
  }
  $('btnVibe').onchange = () => {
    vibeOn = $('btnVibe').checked;
    try { localStorage.setItem(VIBE_KEY, vibeOn ? '1' : '0'); } catch (e) { /* 本次会话仍可使用 */ }
    if (vibeOn) vibrate(60);
  };
  renderVibeBtn();

  function endRest() {
    const advance = logContext?.advance && logContext.id === timerId && logContext.date === timerDate &&
      logContext.profile === timerProfile && !$('logModal').inert && !quickRecord()?.pain &&
      setsOfRecord(quickRecord()).length >= dayRx(timerId, timerDate).s;
    stopTimer();
    if (advance) finishExercise();
    else if (logContext?.advance) cancelAdvance();
    return advance;
  }
  function tickTimer() {
    if (timerId === null) return;
    const left = Math.ceil(restLeft() / 1000);
    if (left <= 0) {
      const advanced = endRest(); beep(); vibrate([200, 100, 200, 100, 350]);
      if (!advanced) {
        if (logContext && !$('quickFeedback').hidden) $('logQuickStatus').textContent = '休息结束，可以开始下一组';
        else toast('休息结束，可以开始下一组');
      }
      return;
    }
    if (!pausedMs && left <= 3 && !warned) { warned = true; vibrate(60); }
    if ($('restMeter').value !== left) renderTimer();
  }
  function startTimer(id, sec) {
    if (!Number.isFinite(sec) || sec <= 0) return;
    clearInterval(timerInt);
    unlockAudio();
    pausedMs = 0;
    timerTotal = sec * 1000;
    timerEnd = Date.now() + timerTotal;
    timerId = id;
    timerDate = logContext?.date || selDate;
    timerProfile = profiles.active;
    warned = false;
    timerInt = setInterval(tickTimer, 250);
    saveRest();
    vibrate(30);
    renderTimer();
  }
  $('btnTimer').onclick = endRest;
  $('btnTimerPause').onclick = () => {
    if (timerId === null) return;
    if (pausedMs) {
      unlockAudio();
      timerEnd = Date.now() + pausedMs;
      pausedMs = 0;
      timerInt = setInterval(tickTimer, 250);
    } else {
      pausedMs = restLeft();
      if (!pausedMs) return tickTimer();
      clearInterval(timerInt);
      timerInt = null;
    }
    saveRest();
    renderTimer();
  };
  $('btnManualRest').onclick = () => {
    if (!PL || guard()) return;
    if (timerId !== null) { $('btnTimerPause').focus({ preventScroll: true }); return; }
    const all = exList(selDate), done = store.exDone[selDate] || [];
    const id = all.find(item => !done.includes(item)) || all[0];
    if (id) startTimer(id, getRx(id).rest || 90);
  };
  function adjustTimer(dSec) {
    if (timerId === null) return;
    const left = restLeft();
    if (!left) return tickTimer();
    if (pausedMs) {
      pausedMs = Math.max(0, left + dSec * 1000);
      if (!pausedMs) return endRest();
    } else timerEnd += dSec * 1000;
    timerTotal = Math.max(timerTotal, restLeft());
    if (restLeft() > 3000) warned = false;
    saveRest();
    tickTimer();
  }
  $('btnTimerMinus').onclick = () => adjustTimer(-15);
  $('btnTimerPlus').onclick = () => adjustTimer(15);

  /* ---------- 播放器控件 ---------- */
  function bindControls(P, btnPlay, btnSpeed, btnGlow) {
    btnPlay.onclick = () => { P.playing = !P.playing; P.dirty = true; btnPlay.textContent = P.playing ? '❚❚' : '▶'; };
    btnSpeed.onclick = () => {
      P.speed = P.speed === 1 ? 0.5 : P.speed === 0.5 ? 2 : 1;
      btnSpeed.textContent = P.speed + '×';
    };
    btnGlow.onclick = () => { P.glow = !P.glow; P.dirty = true; btnGlow.classList.toggle('glow-on', P.glow); };
  }
  bindControls(mainP, $('btnPlay'), $('btnSpeed'), $('btnGlow'));
  bindControls(modalP, $('mPlay'), $('mSpeed'), $('mGlow'));
  $('btnPrevEx').onclick = () => stepEx(-1);
  $('btnNextEx').onclick = () => stepEx(1);
  function stepEx(d) {
    if (!PL) return;
    const ex = exList(selDate);
    if (!ex.length) return;
    const i = ex.indexOf(curExId);
    loadExercise(ex[(i + d + ex.length) % ex.length]);
  }
  $('btnFinishDay').onclick = () => {
    if (!PL || guard()) return;
    if (store.done[selDate]) delete store.done[selDate];
    else {
      store.done[selDate] = true;
      store.exDone[selDate] = [...exList(selDate)];
    }
    const saved = save();
    renderWeek(); renderSession();
    if (saved && store.done[selDate]) {
      if (!$('shareDay').hidden) $('shareDay').focus();
      else toast('已标记本次训练完成');
    }
  };

  /* ---------- 动作库 ---------- */
  let libCat = '全部', libQuery = '';
  /* 搜索索引：中文名 / 英文名 / id / 分类 / 器械 / 肌群 / 要点，全部小写拼接 */
  const LIB_INDEX = {};
  for (const id of EX_IDS) {
    const ex = EX[id];
    LIB_INDEX[id] = [
      ex.name, ex.en, id, ex.cat, ex.equip,
      ...(ex.muscles || []).map(m => Fig.MUSCLE_LABEL[m] || m),
      ...(ex.gear || []), ...(ex.cues || [])
    ].join(' ').toLowerCase();
  }
  function libMatch(id, tokens) {
    const hay = LIB_INDEX[id];
    return tokens.every(t => hay.includes(t));
  }
  function renderLib() {
    const f = $('libFilter'); f.innerHTML = '';
    CATS.forEach(c => {
      const b = document.createElement('button');
      b.className = 'f-btn' + (c === libCat ? ' active' : '');
      b.textContent = c;
      b.onclick = () => { libCat = c; renderLib(); };
      f.appendChild(b);
    });
    const tokens = libQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const ids = EX_IDS.filter(id => (libCat === '全部' || EX[id].cat === libCat) && (!tokens.length || libMatch(id, tokens)));
    $('libCount').textContent = tokens.length || libCat !== '全部' ? `${ids.length} / ${EX_IDS.length}` : EX_IDS.length;
    const g = $('libGrid'); g.innerHTML = '';
    const empty = $('libEmpty');
    if (!ids.length) {
      empty.style.display = '';
      empty.textContent = `没有匹配「${libQuery.trim() || libCat}」的动作。试试更短的词，或点 ✕ 清空搜索。`;
      return;
    }
    empty.style.display = 'none';
    ids.forEach(id => {
      const ex = EX[id];
      const card = document.createElement('button');
      card.className = 'lib-card';
      card.innerHTML = `<canvas></canvas><b>${ex.name}</b><span class="lib-en">${ex.en} · ${ex.equip}</span>
        <div class="ex-muscles">${ex.muscles.slice(0, 3).map(m => `<span class="mtag">${Fig.MUSCLE_LABEL[m] || m}</span>`).join('')}</div>`;
      g.appendChild(card);
      requestAnimationFrame(() => Fig.thumb(card.querySelector('canvas'), ex));
      card.onclick = () => openModal(id);
    });
  }
  $('libSearch').oninput = e => { libQuery = e.target.value; renderLib(); };
  $('libSearchClear').onclick = () => { libQuery = ''; $('libSearch').value = ''; renderLib(); $('libSearch').focus(); };
  let demoQueue = [];
  function openModal(id, queue = []) {
    demoQueue = queue;
    const ex = EX[id];
    $('mBadge').textContent = ex.cat + ' · ' + ex.muscles.map(m => Fig.MUSCLE_LABEL[m] || m).join(' / ');
    document.querySelector('.demo-box').scrollTop = 0;
    $('mTitle').textContent = ex.name;
    $('mEn').textContent = ex.en + ' · ' + ex.equip;
    $('mChips').innerHTML = `<div class="chip hot">参考重量 <b>${ex.start}</b></div>` +
      (ex.gear && ex.gear.length ? `<div class="chip">器械 <b>${ex.gear.join('、')}</b></div>` : '');
    $('mMuscles').innerHTML = ex.muscles.map(m => `<span class="mtag">${Fig.MUSCLE_LABEL[m] || m}</span>`).join('');
    $('mCues').innerHTML = ex.cues.map(c => `<li>${c}</li>`).join('');
    const equipment = Equipment.byExercise(id);
    const inline = $('mEquipmentGuide');
    inline.hidden = true;
    inline.replaceChildren();
    $('mEquipment').hidden = !equipment;
    if (equipment) renderEquipmentSteps(inline, equipment);
    const index = demoQueue.indexOf(id);
    $('mPrevious').hidden = $('mNext').hidden = index < 0 || demoQueue.length < 2;
    $('mPrevious').disabled = index <= 0;
    $('mNext').disabled = index >= demoQueue.length - 1;
    showOverlay('libModal','mClose');
    modalP.load(id); modalP.playing = true; $('mPlay').textContent = '❚❚';
    requestAnimationFrame(() => modalP.resize());
  }
  function closeDemo() {
    hideOverlay('libModal');
  }
  $('mClose').onclick = closeDemo;
  $('libModal').onclick = e => { if (e.target === $('libModal')) closeDemo(); };
  $('logShowDemo').onclick = () => { if (logContext) showTrainingDemo(logContext.id); };
  $('mEquipment').onclick = () => {
    const guide = $('mEquipmentGuide');
    guide.hidden = !guide.hidden;
    $('mEquipment').setAttribute('aria-expanded', String(!guide.hidden));
    if (!guide.hidden) guide.scrollIntoView({ block: 'nearest' });
  };
  for (const [id, delta] of [['mPrevious', -1], ['mNext', 1]]) {
    $(id).onclick = () => {
      const next = demoQueue[demoQueue.indexOf(modalP.exId) + delta];
      if (next) openModal(next, demoQueue);
    };
  }
  function bindLesson(player, views, scrub, phases, play) {
    function seek(time) {
      player.playing = false;
      player.t = Math.min(0.999, time);
      scrub.value = Math.round(player.t * 100);
      player.dirty = true;
      play.textContent = '▶';
    }
    function updateSteps() {
      phases.replaceChildren();
      if (!player.exId) return;
      const ex = EX[player.exId];
      const motion = player.view === 'motion';
      const steps = motion ? Motion.lesson(player.exId, ex) :
        [{ t: 0, label: '起始' }, { t: 0.5, label: '关键位' }];
      const note = document.createElement('span');
      note.textContent = motion ? '分段停看' : '图示对照';
      phases.append(note);
      const buttons = steps.map(({ t, label }, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.setAttribute('aria-label', `暂停在第 ${i + 1} 段 · ${label}`);
        button.onclick = () => seek(t);
        phases.append(button);
        return button;
      });
      let current = -1;
      player.onStep = time => {
        const next = motion ? Motion.stepAt(steps, time) : Number(Fig.keyPose(player.exId, time));
        if (current === next) return;
        buttons[current]?.removeAttribute('aria-current');
        buttons[next]?.setAttribute('aria-current', 'step');
        current = next;
        const label = steps[next].label;
        const cue = motion && Motion.cue(player.exId, label);
        $(phases.id + 'Tip').textContent = label + ' · ' + (cue || ex.cues[0]);
      };
      player.onStep(player.t);
    }
    player.onLoad = updateSteps;
    views.onclick = event => {
      const view = event.target.dataset.view;
      if (!view) return;
      player.view = view;
      player.dirty = true;
      for (const button of views.children) button.setAttribute('aria-pressed', String(button.dataset.view === view));
      updateSteps();
    };
    scrub.oninput = () => seek(Number(scrub.value)/100);
  }
  bindLesson(mainP, $('mainModes'), $('mainScrub'), $('mainPhases'), $('btnPlay'));
  bindLesson(modalP, $('demoViews'), $('mScrub'), $('modalPhases'), $('mPlay'));

  let equipmentGroup = '';
  function renderEquipmentSteps(container, gear) {
    const list = document.createElement('dl');
    for (const [label, text] of [['怎么认', gear.look], ['怎么调', gear.setup], ['怎么做', gear.motion], ['常见错误', gear.caution]]) {
      const term = document.createElement('dt'), value = document.createElement('dd');
      term.textContent = label; value.textContent = text;
      list.append(term, value);
    }
    container.append(list);
    if (gear.video) {
      const video = document.createElement('a');
      video.className = 'btn ghost';
      video.href = gear.video; video.target = '_blank'; video.rel = 'noopener noreferrer';
      video.textContent = '真人示范 · Mayo Clinic';
      container.append(video);
    }
  }
  function renderEquipment() {
    const filters = $('equipmentFilters');
    filters.replaceChildren();
    for (const group of ['', '上肢', '下肢', '自由重量', '有氧']) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'f-btn' + (equipmentGroup === group ? ' active' : '');
      button.textContent = group || '全部';
      button.onclick = () => { equipmentGroup = group; renderEquipment(); };
      filters.append(button);
    }
    const list = $('equipmentGuides');
    list.replaceChildren();
    const items = Equipment.matching($('equipmentSearch').value, equipmentGroup);
    if (!items.length) {
      const empty = document.createElement('p'); empty.className = 'note';
      empty.textContent = '没有找到。试试铭牌上的英文，或用「全部」分类搜索。';
      list.append(empty);
    }
    for (const gear of items) {
      const card = document.createElement('details'), summary = document.createElement('summary');
      card.className = 'content-card equipment-card';
      const name = document.createElement('strong'), subtitle = document.createElement('span');
      name.textContent = gear.name;
      subtitle.textContent = gear.en + ' · ' + gear.muscles;
      summary.append(name, subtitle);
      const body = document.createElement('div');
      body.className = 'equipment-steps';
      renderEquipmentSteps(body, gear);
      for (const id of gear.exercises) {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'btn ghost'; button.textContent = '动作示范 · ' + EX[id].name;
        button.onclick = () => openModal(id);
        body.append(button);
      }
      card.append(summary, body);
      list.append(card);
    }
    const source = document.createElement('a');
    source.className = 'equipment-source'; source.href = Equipment.basics;
    source.target = '_blank'; source.rel = 'noopener noreferrer'; source.textContent = '力量训练动作与安全说明 · Mayo Clinic';
    list.append(source);
  }
  $('equipmentSearch').oninput = renderEquipment;

  /* ---------- 手动换动作（只改当天，可恢复） ---------- */
  let swapOrig = null;
  const swapCur = () => (store.exSwap[selDate] || {})[swapOrig] || swapOrig;
  function openSwap(origId) {
    if (guard()) return;
    swapOrig = origId;
    $('swapTitle').textContent = `换动作 · ${EX[origId].name}`;
    $('swapNote').innerHTML = `只替换 <b>${escapeHtml(selDate)}</b> 这一天的这个动作，计划模板与其他日期不变。按「同肌群 + 同分类」优先排序。`;
    $('swapSearch').value = '';
    $('swapRestore').style.display = swapCur() !== origId ? '' : 'none';
    renderSwapList('');
    showOverlay('swapModal','swapSearch');
  }
  function renderSwapList(q) {
    const src = EX[swapOrig], cur = swapCur();
    const tokens = String(q || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const shared = id => (EX[id].muscles || []).filter(m => (src.muscles || []).includes(m)).length;
    const cands = EX_IDS
      .filter(id => id !== swapOrig && EX[id].cat !== '热身/灵活性' && (!tokens.length || libMatch(id, tokens)))
      .map(id => ({ id, score: shared(id) * 10 + (EX[id].cat === src.cat ? 5 : 0) }))
      .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
    const box = $('swapList'); box.innerHTML = '';
    if (!cands.length) { box.innerHTML = '<div class="coach-empty">没有匹配的动作，换个词试试。</div>'; return; }
    for (const c of cands) {
      const ex = EX[c.id], n = shared(c.id);
      const row = document.createElement('div');
      row.className = 'swap-row' + (c.id === cur ? ' current' : '');
      row.innerHTML = `<div class="swap-info"><b>${ex.name}</b>
          <span>${ex.en} · ${ex.equip}${n ? ` · 共同肌群 ${n}` : ''}</span>
          <div class="ex-muscles">${ex.muscles.slice(0, 3).map(m => `<span class="mtag">${Fig.MUSCLE_LABEL[m] || m}</span>`).join('')}</div></div>`;
      const b = document.createElement('button');
      b.className = 'coach-act';
      b.textContent = c.id === cur ? '当前' : '选它';
      b.disabled = c.id === cur;
      b.onclick = () => {
        if (guard()) return;
        if (!store.exSwap[selDate]) store.exSwap[selDate] = {};
        store.exSwap[selDate][swapOrig] = c.id;
        /* 换动作后清掉原动作的勾选，避免完成数虚高 */
        if (store.exDone[selDate]) store.exDone[selDate] = store.exDone[selDate].filter(x => x !== swapOrig && x !== c.id);
        delete store.done[selDate];
        save();
        hideOverlay('swapModal');
        if (curExId === swapOrig || curExId === cur) curExId = c.id;
        renderWeek(); renderSession();
        toast(`今日已换成 ${ex.name}`);
      };
      row.appendChild(b);
      box.appendChild(row);
    }
  }
  $('swapSearch').oninput = e => renderSwapList(e.target.value);
  $('swapClose').onclick = () => hideOverlay('swapModal');
  $('swapModal').onclick = e => { if (e.target === $('swapModal')) hideOverlay('swapModal'); };
  $('swapRestore').onclick = () => {
    if (guard() || !swapOrig) return;
    if (store.exSwap[selDate]) {
      delete store.exSwap[selDate][swapOrig];
      if (!Object.keys(store.exSwap[selDate]).length) delete store.exSwap[selDate];
    }
    save();
    hideOverlay('swapModal');
    curExId = null;
    renderWeek(); renderSession();
    toast(`已恢复为 ${EX[swapOrig].name}`);
  };

  /* ---------- 数据记录 ---------- */
  const ME_LIFTS = ['goblet-squat', 'db-rdl', 'db-bench', 'lat-pulldown', 'db-shoulder-press', 'split-squat', 'kb-swing'];
  const ME_TESTS = [
    { k: 'jump', label: '纵跳摸高 (cm)' },
    { k: 'squat', label: '高脚杯深蹲 5RM (kg)' },
    { k: 'bench', label: '哑铃卧推 5RM (kg/手)' },
    { k: 'bw', label: '体重 (kg)' }
  ];
  function historyUnit(id) {
    return PL && Object.hasOwn(EX, id) ? setUnit(EX[id].prepRx || getRx(id)) : '';
  }
  const metricNumber = n => n.toLocaleString('zh-CN', { maximumFractionDigits: 1 });
  function openRecord(event) {
    const choice = $('historyExercise');
    choice.value = event.id;
    choice.onchange();
    $('historyDate').value = event.date;
    $('historyDate').onchange();
    $('prSummary').parentElement.open = true;
    $('prSummary').focus();
  }
  function renderDashboard(history) {
    const span = Number($('performanceSpan').value);
    const report = TrainingTools.dashboard(history, EX, historyUnit, todayISO, span);
    const { series, sets, volume, previousSets, days, fatigue, events } = report;
    const start = series[0].date;
    const change = sets - previousSets;
    $('perfRange').textContent = start + ' 至 ' + todayISO + ' · ' + (!previousSets ? '上期无记录' :
      !change ? '组数与上期持平' : '比上期' + (change > 0 ? '多 ' : '少 ') + Math.abs(change) + ' 组');
    $('perfNumbers').replaceChildren(...[['训练日', days], ['正式组', sets], ['容量 kg·次', metricNumber(volume)], ['突破项', events.length]]
      .map(([label, value]) => {
        const card = document.createElement('div'), number = document.createElement('strong');
        number.textContent = value;
        card.append(number, label);
        return card;
      }));
    const maximum = Math.max(...series.map(day => day.sets));
    const chart = $('perfChart');
    chart.setAttribute('aria-label', '每日正式组数。' + (sets ? series.filter(d => d.sets).map(d => d.date + ' ' + d.sets + ' 组').join('，') : '暂无记录'));
    chart.replaceChildren(...series.map(day => {
      const bar = document.createElement('i');
      bar.title = day.date + ' · ' + day.sets + ' 组';
      bar.style.height = day.sets ? Math.max(5, day.sets / maximum * 100) + '%' : '3px';
      if (day.sets) bar.className = day.sets === maximum ? 'peak' : 'active';
      return bar;
    }));
    $('perfStart').textContent = start.slice(5);
    $('perfPeak').textContent = maximum ? '单日最高 ' + maximum + ' 组' : '记录第一组后显示';
    $('perfEnd').textContent = '今天';
    const { signal, recent, mean, previousMean } = fatigue;
    const [heading, message] = {
      pain: ['有不适标记', '近 7 天有 ' + recent.pain.size + ' 天标记不适。请先查看日历中的记录与备注。'],
      sparse: ['记录不足', '在记组时填写 RPE，便于比较不同训练日的用力程度。'],
      high: ['高用力组较多', '至少一半评分达到 RPE 9。回看这些组的完成质量和休息记录。'],
      rising: ['主观用力上升', '相比前 7 天，平均 RPE 上升至少 1，正式组数没有减少。'],
      steady: ['未触发用力提示', '记录仅反映已填写的训练感受，无法判断身体是否已恢复。']
    }[signal];
    $('fatigueSignal').textContent = heading;
    $('fatigueSignal').dataset.state = signal;
    $('fatigueFacts').textContent = 'RPE 已填 ' + recent.rated + '/' + recent.sets + ' 组 · 高用力 ' + recent.high +
      ' 组 · 平均 ' + (mean?.toFixed(1) || '—') + ' · 前期 ' + (previousMean?.toFixed(1) || '—');
    $('fatigueAdvice').textContent = message;
    $('effortDays').replaceChildren(...fatigue.flags.map(flag => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'coach-act';
      button.textContent = [flag.date.slice(5), flag.pain ? '不适' : '', flag.high ? '高用力 ' + flag.high + ' 组' : ''].filter(Boolean).join(' · ') + ' ›';
      button.onclick = () => {
        heatmapMonthStart = flag.date.slice(0, 7) + '-01';
        heatmapDate = flag.date;
        renderTrainingHeatmap();
        $('heatmapDetailDate').focus();
      };
      return button;
    }));
    function drawMuscles() {
      const field = $('muscleMetric').value;
      const rows = report.muscles.filter(m => m[field] > 0).sort((a,b) => b[field] - a[field]);
      const box = $('muscleBars');
      box.replaceChildren(...rows.map(m => {
        const row = document.createElement('div'), label = document.createElement('span');
        const bar = document.createElement('progress'), amount = document.createElement('b');
        label.textContent = Fig.MUSCLE_LABEL[m.group] || '未分类';
        bar.setAttribute('aria-label', label.textContent);
        bar.max = rows[0][field];
        bar.value = m[field];
        amount.textContent = metricNumber(m[field]) + (field === 'sets' ? ' 组' : ' kg·次');
        row.append(label, bar, amount);
        return row;
      }));
      if (!rows.length) box.textContent = field === 'sets' ? '尚无正式组' : '暂无带负重的次数记录';
      $('muscleNote').textContent = field === 'sets' ? '每个参与肌群各记 1 组，不能相加当作总组数。' :
        '重量 × 次数按动作标注的肌群均分。单侧不翻倍，计时与距离不折算。';
    }
    $('muscleMetric').onchange = drawMuscles;
    drawMuscles();
    $('recentRecordTitle').textContent = '近期突破 · ' + events.length + ' 项';
    const links = $('recordLinks');
    links.replaceChildren(...events.slice(0, 10).map(event => {
      const button = document.createElement('button');
      button.className = 'coach-act';
      button.type = 'button';
      button.textContent = event.date.slice(5) + ' · ' + (EX[event.id]?.name || event.id) + ' · ' + event.label +
        ' ' + event.before + ' → ' + event.value + ' ' + event.unit;
      button.onclick = () => openRecord(event);
      return button;
    }));
    if (!events.length) links.textContent = '首次成绩建立基线，突破后可在这里查看。';
    $('performanceSpan').onchange = () => renderDashboard(history);
  }
  $('jumpCalendar').onclick = () => $('trainingHeatmapTitle').focus();
  const monthStart = date => date.slice(0, 7) + '-01';
  const lastCalendarMonth = () => monthStart(iso(addDays(fromISO(todayISO), 84)));
  $('heatmapToday').onclick = () => {
    heatmapMonthStart = monthStart(todayISO);
    heatmapDate = todayISO;
    renderTrainingHeatmap();
  };
  $('openCalendarDay').onclick = () => {
    selectTrainingDate(heatmapDate);
    goPage('train');
    $('weekStrip').querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  };
  let heatmapMonthStart = monthStart(todayISO);
  let heatmapDate = '';
  let heatmapProfile = '';
  function moveHeatmapMonth(direction) {
    const month = fromISO(heatmapMonthStart);
    month.setMonth(month.getMonth() + direction);
    const next = iso(month);
    if (next > lastCalendarMonth()) return;
    heatmapMonthStart = next;
    heatmapDate = '';
    renderTrainingHeatmap();
  }
  $('heatmapPrev').onclick = () => moveHeatmapMonth(-1);
  $('heatmapNext').onclick = () => moveHeatmapMonth(1);

  function showHeatmapDay(date, day) {
    heatmapDate = date;
    $('heatmapDetailDate').textContent = trainingDate(date);
    $('calendarPlan').textContent = PL ? '当前课表 · ' + sessionOf(date).title : '尚未生成课表';
    $('openCalendarDay').hidden = !PL;
    $('heatmapDetailStatus').textContent = date > todayISO ? '计划预览' : day.sets ? `${day.sets} 组正式训练` :
      day.level ? '已记录活动' : '这天没有训练记录';
    const lines = [];
    const exerciseName = id => EX[id]?.name || id;
    if (day.completed) lines.push('已标记当日训练完成');
    for (const [id, count] of day.exercises) {
      const sets = store.logs.filter(rec => rec.d === date && rec.id === id).flatMap(setsOfRecord);
      const times = sets.filter(set => set?.unit === '秒').map(set => set.r);
      const hard = sets.filter(set => set?.r > 0 && set.rpe >= 9 && set.rpe <= 10).length;
      lines.push(`${exerciseName(id)} · ${count ? count + ' 组' : '已打卡'}` + (times.length ? ' · '+times.join(' / ')+' 秒' : '') + (hard ? ' · 高用力 ' + hard + ' 组' : ''));
    }
    const discomfort = store.logs.filter(l => l.d === date && l.pain).map(l => exerciseName(l.id));
    if (discomfort.length) lines.push('标记不适 · ' + [...new Set(discomfort)].join('、'));
    for (const [id, note] of Object.entries(store.sessionNotes[date] || {})) {
      if (typeof note === 'string' && note) lines.push(exerciseName(id) + ' · ' + note);
    }
    for (const lift of day.lifts) lines.push(`主项 · ${exerciseName(lift.id)} · ${lift.w} kg × ${lift.r} 次`);
    if (day.practice) lines.push('篮球队训');
    if (day.game) lines.push('篮球比赛');
    if (day.warmupSets) lines.push(`热身 · ${day.warmupSets} 组`);
    for (const [key,rounds] of Object.entries(store.stepSeconds[date] || {})) {
      if (!Array.isArray(rounds) || !rounds.length) continue;
      try { lines.push(String(JSON.parse(key)[2])+' · '+rounds.join(' / ')+' 秒'); } catch {}
    }
    if (day.prepSteps) lines.push(`热身流程 · 完成 ${day.prepSteps} 项`);
    if (day.recoverySteps) lines.push(`练后恢复 · 完成 ${day.recoverySteps} 项`);
    const list = $('heatmapDetailList');
    list.replaceChildren(...lines.map(line => {
      const item = document.createElement('li');
      item.textContent = line;
      return item;
    }));
  }

  function renderTrainingHeatmap() {
    if (heatmapProfile !== profiles.active) {
      heatmapProfile = profiles.active;
      heatmapMonthStart = monthStart(todayISO);
      heatmapDate = '';
    }
    const first = fromISO(heatmapMonthStart);
    const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const offset = (first.getDay() + 6) % 7;
    const dates = Array.from({ length }, (_, index) => iso(addDays(first, index)));
    const recordedDates = dates.filter(date => date <= todayISO);
    const days = TrainingTools.summarizeTrainingDays(dates, store, setsOfRecord);
    const active = recordedDates.filter(date => days.get(date).level > 0);
    const totalSets = recordedDates.reduce((sum, date) => sum + days.get(date).sets, 0);
    const selected = days.has(heatmapDate) ? heatmapDate :
      (days.has(todayISO) ? todayISO : active.at(-1) || dates[0]);
    $('heatmapMonth').textContent = `${first.getFullYear()} 年 ${first.getMonth() + 1} 月`;
    $('heatmapSummary').textContent = `${active.length} 天有训练记录 · ${totalSets} 组正式训练`;
    $('heatmapNext').disabled = heatmapMonthStart >= lastCalendarMonth();

    const grid = $('heatmapGrid');
    const focusedDate = grid.contains(document.activeElement) ? document.activeElement.dataset.date : '';
    const fragment = document.createDocumentFragment();
    function label(text, col, row) {
      const element = document.createElement('span');
      element.className = 'heatmap-axis';
      element.textContent = text;
      element.style.gridColumn = col;
      element.style.gridRow = row;
      element.setAttribute('aria-hidden', 'true');
      fragment.append(element);
    }
    for (let i = 0; i < 7; i++) label(WEEKDAYS[(i + 1) % 7], i + 1, 1);

    let selectedCell = null, focusedCell = null;
    dates.forEach((date, index) => {
      const slot = offset + index;
      const cell = document.createElement('button');
      const day = days.get(date);
      const dateLabel = trainingDate(date);
      const planned = PL && sessionOf(date);
      const description = date > todayISO ? '计划预览' : day.sets ? `${day.sets} 组正式训练` : day.level ? '有训练记录' : '无记录';
      cell.type = 'button';
      cell.className = 'heatmap-cell';
      cell.textContent = index + 1;
      cell.dataset.date = date;
      cell.dataset.level = day?.level || 0;
      cell.style.gridColumn = slot % 7 + 1;
      cell.style.gridRow = Math.floor(slot / 7) + 2;
      if (planned?.gym || planned?.ex?.length) cell.classList.add('planned');
      cell.title = dateLabel + ' · ' + description + (planned ? ' · ' + planned.title : '');
      cell.setAttribute('aria-label', cell.title);
      cell.disabled = !day;
      if (date === todayISO) cell.setAttribute('aria-current', 'date');
      if (day) {
        cell.setAttribute('aria-pressed', String(date === selected));
        cell.onclick = () => {
          selectedCell?.setAttribute('aria-pressed', 'false');
          cell.setAttribute('aria-pressed', 'true');
          selectedCell = cell;
          showHeatmapDay(date, day);
        };
      }
      if (date === selected) selectedCell = cell;
      if (date === focusedDate) focusedCell = cell;
      fragment.append(cell);
    });
    grid.replaceChildren(fragment);
    focusedCell?.focus({ preventScroll: true });
    showHeatmapDay(selected, days.get(selected));
  }

  /* ---------- 动作历史：训练页与记录页共用同一份逐组明细 ---------- */
  function showHistoryDays(box, id, days) {
    box.replaceChildren();
    if (!days.length) {
      box.textContent = '此前没有这个动作的训练记录。';
      return;
    }
    const fallback = PL && Object.hasOwn(EX, id) ? setUnit(EX[id].prepRx || getRx(id)) : '';
    const labels = box.id === 'logHistoryDays' ? ['上一次', '上上次'] : ['所选训练', '前一次'];
    days.forEach(({ date, sets, pain }, i) => {
      const card = document.createElement('article');
      const heading = document.createElement('strong');
      heading.textContent = labels[i] + ' · ' + sets.length + ' 组';
      const stamp = document.createElement('time');
      stamp.dateTime = stamp.textContent = date;
      card.append(heading, stamp);
      if (pain) {
        const warning = document.createElement('b');
        warning.textContent = '当日标记不适';
        card.append(warning);
      }
      const rows = document.createElement('ol');
      for (const set of sets) {
        const row = document.createElement('li');
        const unit = ['次','次/侧','米','秒'].includes(set.unit) ? set.unit : fallback;
        row.textContent = setText(set, unit) + (set.rpe > 0 ? ' · RPE ' + set.rpe : '');
        rows.append(row);
      }
      card.append(rows);
      const note = store.sessionNotes[date]?.[id];
      if (typeof note === 'string' && note) {
        const text = document.createElement('p');
        text.textContent = note;
        card.append(text);
      }
      box.append(card);
    });
  }
  $('logHistory').ontoggle = () => {
    if (!logContext || !$('logHistory').open) return;
    const { id, date } = logContext;
    const days = TrainingTools.exerciseHistory(store.logs, setsOfRecord, id, date).get(id) || [];
    showHistoryDays($('logHistoryDays'), id, days.slice(0, 2));
  };

  function renderTrend(days, end, id) {
    const span = Number($('trendSpan').value);
    const selected = days.filter(day => day.date <= end);
    const rx = PL && Object.hasOwn(EX, id) ? dayRx(id, end) : null;
    const unit = rx ? setUnit(rx) : '';
    const progress = Coach.progression(selected, rx, unit, injuryActive());
    $('progressSignal').textContent = progress.text;
    $('progressTarget').textContent = rx ? '按当前目标对照 · ' + rx.s + ' 组 × ' + rx.r : '当前动作暂无处方';
    const { records, events } = TrainingTools.personalRecords(selected, end, unit);
    const list = $('prList');
    list.replaceChildren();
    for (const row of records) {
      const li = document.createElement('li');
      const label = document.createElement('span'), value = document.createElement('strong');
      label.textContent = row.label;
      value.textContent = row.value + ' ' + row.unit;
      const stamp = document.createElement('small');
      stamp.textContent = row.date + (row.before == null ? ' · 首次记录' : ' · 原 ' + row.before + ' ' + row.unit);
      li.append(label, value, stamp);
      list.append(li);
    }
    const broken = events.filter(event => event.date === end);
    $('prSummary').textContent = '个人最佳 PR · ' + (broken.length ? '当日刷新 ' + broken.length + ' 项' :
      records.length ? '截至 ' + end : '暂无有效记录');
    $('prEvents').replaceChildren(...events.slice(0, 10).map(row => {
      const li = document.createElement('li');
      li.textContent = row.date + ' · ' + row.label + ' · ' + row.before + ' → ' + row.value + ' ' + row.unit;
      return li;
    }));
    $('prEventsTitle').hidden = !events.length;
    const fallback = PL && Object.hasOwn(EX, id) ? setUnit(EX[id].prepRx || getRx(id)) : '';
    const { current: a, previous: b, start, previousStart, previousEnd } =
      TrainingTools.exerciseTrend(days, end, span, fallback);
    $('trendRange').textContent = '本期 ' + start + ' 至 ' + end + ' · 上期 ' + previousStart + ' 至 ' + previousEnd;
    const body = $('trendRows');
    body.replaceChildren();
    function row(label, now, before) {
      const tr = body.insertRow();
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = label;
      tr.append(heading);
      for (const value of [now, before]) {
        tr.insertCell().textContent = Number.isFinite(value) ? value.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) : '—';
      }
    }
    row('训练天数', a.days, b.days);
    row('正式组', a.sets, b.sets);
    if (a.peak || b.peak) row('最大重量 kg', a.peak || null, b.peak || null);
    for (const unit of new Set([...a.amounts.keys(), ...b.amounts.keys()])) {
      row('总量 · ' + unit, a.amounts.get(unit), b.amounts.get(unit));
      if (a.volume.has(unit) || b.volume.has(unit)) row('容量 kg·' + unit, a.volume.get(unit), b.volume.get(unit));
    }
    const delta = a.sets - b.sets;
    const change = delta === 0 ? '组数与上期持平' : '比上期' + (delta > 0 ? '多 ' : '少 ') + Math.abs(delta) + ' 组';
    $('trendInsight').textContent = a.painDays ? '本期有 ' + a.painDays + ' 天标记不适，请先回看当日记录和备注。'
      : !a.days || !b.days ? '缺少可对比的训练记录，暂不判断变化。'
      : change + (a.days === b.days ? '，训练天数相同。可对照各组的重量和 RPE。'
        : '，训练天数也有变化。平均每次训练日 ' + (a.sets / a.days).toFixed(1) + ' 组，上期 ' + (b.sets / b.days).toFixed(1) + ' 组。');
    $('trendNote').textContent = '仅统计该动作已记录的正式组。容量按重量 × 次数累加，单侧不翻倍。— 表示无对应数据。';
  }

  function renderExerciseHistory() {
    const history = TrainingTools.exerciseHistory(store.logs, setsOfRecord);
    renderDashboard(history);
    const choice = $('historyExercise'), date = $('historyDate');
    const sameProfile = choice.dataset.profile === profiles.active;
    const selected = sameProfile ? choice.value : '';
    const previousDate = sameProfile ? date.value : '';
    choice.dataset.profile = profiles.active;
    const ids = [...history.keys()].sort((a,b) => history.get(b)[0].date.localeCompare(history.get(a)[0].date));
    choice.replaceChildren(...ids.map(id => new Option(EX[id]?.name || id, id, false, id === selected)));
    $('historyEmpty').hidden = !!ids.length;
    $('historyPanel').hidden = !ids.length;
    choice.onchange = () => changeExercise('');
    function changeExercise(preferred) {
      const days = history.get(choice.value) || [];
      date.onchange = null;
      date.replaceChildren(...days.map(day => new Option(day.date, day.date, false, day.date === preferred)));
      const bars = $('historyBars');
      bars.replaceChildren();
      $('historyDays').replaceChildren();
      $('trendSpan').onchange = null;
      if (!days.length) return;
      $('trendSpan').onchange = () => renderTrend(days, date.value, choice.value);
      const recent = days.slice(0, 6).reverse();
      const max = Math.max(1, ...recent.map(day => day.sets.length));
      $('historySummary').textContent = '共 ' + days.length + ' 天 · 近 ' + recent.length + ' 个训练日的正式组数';
      for (const day of recent) {
        const button = document.createElement('button');
        button.type = 'button';
        button.value = day.date;
        button.setAttribute('aria-label', day.date + ' · ' + day.sets.length + ' 组');
        const bar = document.createElement('i');
        bar.style.height = (day.sets.length / max * 48) + 'px';
        button.append(String(day.sets.length), bar, day.date.slice(5).replace('-', '/'));
        button.onclick = () => { date.value = day.date; date.onchange(); };
        bars.append(button);
      }
      date.onchange = () => {
        for (const button of bars.children) button.setAttribute('aria-pressed', String(button.value === date.value));
        $('trendSpan').onchange();
        const index = date.selectedIndex;
        showHistoryDays($('historyDays'), choice.value, days.slice(index, index + 2));
      };
      date.onchange();
    }
    changeExercise(choice.value === selected ? previousDate : '');
  }

  function initTrack() {
    $('startDate').value = store.start;
    $('startDate').onchange = e => {
      if (!e.target.value || guard()) return;
      store.start = e.target.value; save(); renderWeek(); renderSession();
      toast('计划开始日期已更新');
    };
    const ids = (PL && PL !== PLAN ? PL.mainLifts : ME_LIFTS).filter(id => Object.hasOwn(EX, id));
    $('liftSelect').innerHTML = ids.map(id => `<option value="${escapeHtml(id)}">${EX[id].name}</option>`).join('');
    $('bwAdd').onclick = () => {
      if (guard()) return;
      const v = parseFloat($('bwInput').value);
      if (!v || v < 40 || v > 150) { toast('请输入有效体重 (40–150kg)'); return; }
      store.bw = store.bw.filter(x => x.d !== todayISO);
      store.bw.push({ d: todayISO, v });
      store.bw.sort((a, b) => a.d < b.d ? -1 : 1);
      const saved = save();
      $('bwInput').value = ''; drawBW(); updateSideWeight();
      if (saved) toast('体重已记录');
    };
    $('liftAdd').onclick = () => {
      if (guard()) return;
      const id = $('liftSelect').value;
      const w = $('liftWeight').valueAsNumber, r = $('liftReps').valueAsNumber;
      if (!id) return toast('请先选择主项动作');
      if (!Number.isFinite(w) || w <= 0) { toast('重量需大于 0 kg'); $('liftWeight').focus(); return; }
      if (!Number.isSafeInteger(r) || r < 1) { toast('次数需为正整数'); $('liftReps').focus(); return; }
      store.lifts.unshift({ d: todayISO, id, w, r });
      const saved = save();
      $('liftWeight').value = ''; $('liftReps').value = ''; renderLifts();
      if (saved) toast('力量记录已保存');
    };
    renderTestsTable();
    renderLifts(); drawBW(); drawVolume();
    if ($('page-track').classList.contains('active')) {
      renderTrainingHeatmap();
      renderExerciseHistory();
    }
  }
  function renderTestsTable() {
    const items = PL && PL !== PLAN ? PL.meta.testItems : ME_TESTS;
    const tbl = $('testTbl');
    tbl.innerHTML = '<tr><th>项目</th><th>基线（第1周）</th><th>第12周</th><th>变化</th></tr>' +
      items.map(it => `<tr><td>${escapeHtml(it.label)}</td><td><input class="t-in" data-k="${escapeHtml(it.k)}0"></td><td><input class="t-in" data-k="${escapeHtml(it.k)}1"></td><td class="t-delta" data-k="${escapeHtml(it.k)}"></td></tr>`).join('');
    tbl.querySelectorAll('.t-in').forEach(inp => {
      inp.value = store.tests[inp.dataset.k] || '';
      inp.onchange = () => { if (guard()) return; store.tests[inp.dataset.k] = inp.value; save(); renderTests(); };
    });
    renderTests();
  }
  function updateSideWeight() {
    const el = $('sideWeight');
    if (!el) return;
    const last = store.bw[store.bw.length - 1];
    const base = PL && PL.meta ? PL.meta.q.weight : null;
    el.textContent = last ? Number(last.v).toFixed(1) : base ? Number(base).toFixed(1) : '—';
  }
  function drawBW() {
    const c = $('bwChart'), ctx = c.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const W = c.clientWidth, H = 180;
    c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const data = store.bw.slice(-30);
    const goalTxt = PL && PL.meta ? PL.meta.diet.bwGoal : '目标 +0.25~0.5/周';
    if (data.length < 2) {
      ctx.fillStyle = '#5c6673'; ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('记录至少 2 天体重后显示趋势曲线', W / 2, H / 2);
      $('bwStats').innerHTML = data.length ? `最新：<b>${Number(data[0].v).toFixed(1)}kg</b>（${escapeHtml(data[0].d)}）` : '还没有记录，从今天开始吧';
      return;
    }
    const vs = data.map(x => x.v);
    const lo = Math.min(...vs) - 0.5, hi = Math.max(...vs) + 0.5;
    const px = i => 34 + i / (data.length - 1) * (W - 50);
    const py = v => H - 24 - (v - lo) / (hi - lo) * (H - 44);
    ctx.strokeStyle = '#232a34'; ctx.lineWidth = 1;
    for (let g = 0; g < 3; g++) {
      const y = 20 + g * (H - 44) / 2;
      ctx.beginPath(); ctx.moveTo(34, y); ctx.lineTo(W - 16, y); ctx.stroke();
      ctx.fillStyle = '#5c6673'; ctx.font = '10px sans-serif'; ctx.textAlign = 'right';
      ctx.fillText((hi - g * (hi - lo) / 2).toFixed(1), 30, y + 3);
    }
    ctx.strokeStyle = '#3ddc84'; ctx.lineWidth = 2; ctx.beginPath();
    data.forEach((x, i) => i ? ctx.lineTo(px(i), py(x.v)) : ctx.moveTo(px(i), py(x.v)));
    ctx.stroke();
    const area = ctx.createLinearGradient(0, 20, 0, H);
    area.addColorStop(0, 'rgba(61,220,132,.22)'); area.addColorStop(1, 'rgba(61,220,132,0)');
    ctx.lineTo(px(data.length - 1), H - 24); ctx.lineTo(px(0), H - 24); ctx.closePath();
    ctx.fillStyle = area; ctx.fill();
    data.forEach((x, i) => {
      ctx.fillStyle = '#3ddc84'; ctx.beginPath(); ctx.arc(px(i), py(x.v), 3, 0, 7); ctx.fill();
    });
    const last = data[data.length - 1];
    ctx.fillStyle = '#e7ebf0'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(Number(last.v).toFixed(1) + 'kg', px(data.length - 1), py(last.v) - 8);
    const wk = data.length >= 8 ? (vs[vs.length - 1] - vs[vs.length - 8]) : null;
    $('bwStats').innerHTML = `最新 <b>${Number(last.v).toFixed(1)}kg</b>` +
      (wk != null ? ` · 近7次变化 <b>${wk >= 0 ? '+' : ''}${wk.toFixed(1)}kg</b>（${escapeHtml(goalTxt)}）` : `（${escapeHtml(goalTxt)}）`) +
      ` · 共 ${store.bw.length} 条记录`;
  }
  function renderLifts() {
    const box = $('liftLog');
    const best = TrainingTools.liftRecords(store.lifts);
    box.innerHTML = store.lifts.slice(0, 30).map((x, i) =>
      `<div class="lift-row"><span>${escapeHtml(x.d)}</span><b>${escapeHtml(EX[x.id] ? EX[x.id].name : x.id)}</b><span>${escapeHtml(x.w)}kg × ${escapeHtml(x.r)}${best.has(x) ? ' <strong class="lift-pr" title="同动作、同次数的最高重量">PR</strong>' : ''}</span><button class="del" data-i="${i}">删除</button></div>`).join('') || '<div class="lift-row"><span>暂无记录</span></div>';
    box.querySelectorAll('.del').forEach(b => b.onclick = () => {
      if (guard()) return;
      const i = +b.dataset.i;
      const removed = store.lifts[i];
      if (!removed) return;
      store.lifts.splice(i, 1); save(); renderLifts();
      toast(`已删除 ${removed.d} 的记录`, '撤销', () => {
        if (guard()) return;
        store.lifts.splice(Math.min(i, store.lifts.length), 0, removed);
        save(); renderLifts(); toast('已恢复该条记录');
      });
    });
  }
  function renderTests() {
    document.querySelectorAll('.t-delta').forEach(td => {
      const k = td.dataset.k;
      const a = parseFloat(store.tests[k + '0']), b = parseFloat(store.tests[k + '1']);
      td.textContent = (!isNaN(a) && !isNaN(b)) ? `${b - a >= 0 ? '+' : ''}${(b - a).toFixed(1)}` : '—';
    });
  }

  /* ---------- 自定义档案：计划页 / 饮食页 ---------- */
  function renderPlanPage() {
    const summary = $('recurringPlanSummary');
    summary.replaceChildren();
    summary.hidden = !PL || !Object.keys(store.advisorWeek).length;
    if (!summary.hidden) {
      const title = document.createElement('h3'), list = document.createElement('ul');
      title.textContent = '长期课表调整';
      for (const weekday of [1, 2, 3, 4, 5, 6, 0]) {
        const change = store.advisorWeek[weekday];
        if (!change || !PL.SESSIONS[change.session]) continue;
        const item = document.createElement('li');
        item.textContent = PlanAdvisor.labels[weekday] + ' · ' + (change.title || PL.SESSIONS[change.session].title) + ' · ' + change.from + ' 起';
        list.append(item);
      }
      summary.append(title, list);
    }
    const isMe = !PL || PL === PLAN;
    $('planMe').style.display = isMe ? '' : 'none';
    $('planCustom').style.display = isMe ? 'none' : '';
    if (isMe) return;
    const pd = PL.meta;
    const order = [1, 2, 3, 4, 5, 6, 0];
    const weekRow = order.map(d => {
      const k = pd.weekMap[d];
      const s = pd.sessions[k];
      return `<td>${s.gym ? `<b class="g">${escapeHtml(pd.dayLabel[k])}</b><br>${escapeHtml(s.title.split(' · ')[1] || '')}` : escapeHtml(pd.dayLabel[k])}</td>`;
    }).join('');
    $('planCustom').innerHTML = `
      <div class="page-head"><h2>${escapeHtml(pd.splitName)} · 12周周期</h2>
        <p>${escapeHtml(pd.q.name || '自定义档案')} · 每周${escapeHtml(pd.q.days)}练 · 每次${escapeHtml(pd.q.minutes)}分钟 · ${{ strength: '力量导向', hypertrophy: '增肌导向', fatloss: '减脂保肌', sport: '运动表现导向' }[pd.track]} · 训练年限 ${{ '<1': '<1年', '1-3': '1–3年', '3-5': '3–5年', '5+': '5年+' }[pd.q.years]}</p></div>
      <div class="phase-grid">
        ${[1, 2, 3].map(p => `<div class="phase-card" data-phase="${p}">
          <div class="phase-tag">${escapeHtml(pd.phases[p].weeks)}</div><h3>${escapeHtml(pd.phases[p].name.replace(/^第\d阶段 · /, ''))}</h3>
          <ul>${pd.phases[p].desc.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
          <div class="phase-goal">${escapeHtml(pd.phases[p].goal)}</div></div>`).join('')}
      </div>
      <div class="content-card">
        <h3>每周模板（已避开不可用日与专项日）</h3>
        <table class="tbl"><tr>${order.map(d => `<th>${Coach.WD[d]}</th>`).join('')}</tr><tr>${weekRow}</tr></table>
        <p class="note">这只是默认模板——在「本周训练」页可随时取消、改期或换日；两次下肢课间隔不足48小时会自动警告。</p>
      </div>
      <div class="content-card">
        <h3>12周目标（供参考，可在数据记录页验收）</h3>
        ${pd.goals.map(g => `<div class="goal-row"><span class="goal-label">${escapeHtml(g.label)}</span><span class="goal-target">${escapeHtml(g.target)}</span><span class="goal-note">${escapeHtml(g.note)}</span></div>`).join('')}
      </div>
      <div class="content-card">
        <h3>加重规则：RPE 驱动的双重渐进</h3>
        <ol class="rules">
          <li>主项重量按 1RM 百分比给出起始值，<b>实际以 RPE 为准</b>：目标次数做完还能再做 2 次就对了。</li>
          <li>连续两次按目标组数在同一重量完成，每组达到次数上限且 RPE ≤7，才提示考虑加重，回到次数下限重新爬。</li>
          <li>RPE ≥9.5 或次数倒退 → 重量回调 5%，检查睡眠和热量。</li>
          <li>第 4、8 周自动减量（组数−1、RPE−2）；第 12 周测试主项 1RM/5RM。</li>
          <li>练后点动作行「记录」录入重量/次数/RPE，<b>教练建议卡会自动给出加重/减量/换动作方案</b>，一键采纳。</li>
        </ol>
      </div>
      ${pd.notes.length ? `<div class="content-card"><h3>注意事项（来自你的问卷）</h3><ul class="rules">${pd.notes.filter(n => !/疼痛红绿灯/.test(n)).map(n => `<li>${escapeHtml(n)}</li>`).join('')}</ul></div>` : ''}
      <div class="session-foot"><button class="btn ghost" id="btnEditQuiz">✎ 修改问卷重新生成</button><span class="flex-hint">训练记录会保留</span></div>`;
    $('btnEditQuiz').onclick = () => goPage('quiz');
    document.querySelectorAll('#planCustom .phase-card').forEach(c => c.classList.toggle('current', +c.dataset.phase === PL.phaseOfWeek(weekIndex())));
  }

  function renderDietPage() {
    const isMe = !PL || PL === PLAN;
    $('dietMe').style.display = isMe ? '' : 'none';
    $('dietCustom').style.display = isMe ? 'none' : '';
    if (isMe) return;
    const d = PL.meta.diet, q = PL.meta.q;
    $('dietCustom').innerHTML = `
      <div class="page-head"><h2>饮食方案（按你的问卷计算）</h2><p>${escapeHtml(q.height)}cm / ${escapeHtml(q.weight)}kg / ${escapeHtml(q.age)}岁 · 估算维持热量 ${escapeHtml(d.tdee)} kcal · 体重目标：${escapeHtml(d.bwGoal)}</p></div>
      <div class="macro-grid">
        <div class="macro-card"><div class="macro-num">${escapeHtml(d.kcal[0])}–${escapeHtml(d.kcal[1])}</div><div class="macro-label">每日热量 kcal</div><div class="macro-sub">${d.track === 'fatloss' ? '缺口 350–500，保肌减脂' : d.track === 'hypertrophy' ? '盈余 200–350，慢增少长脂' : '接近维持，力量优先'}</div></div>
        <div class="macro-card"><div class="macro-num">${escapeHtml(d.p)}g</div><div class="macro-label">蛋白质 (${escapeHtml(d.pPerKg)}g/kg)</div><div class="macro-sub">每餐 30–45g，分 3–5 次</div></div>
        <div class="macro-card"><div class="macro-num">${escapeHtml(d.c)}g</div><div class="macro-label">碳水</div><div class="macro-sub">训练日取上限，休息日取下限</div></div>
        <div class="macro-card"><div class="macro-num">${escapeHtml(d.f)}g</div><div class="macro-label">脂肪 (0.9g/kg)</div><div class="macro-sub">正常烹饪+坚果即可</div></div>
      </div>
      <div class="content-card"><h3>怎么吃（${{ canteen: '食堂版', takeout: '外卖版', cook: '自炊版', mix: '混合版' }[q.eat]}）</h3>
        <p class="note" style="margin-top:0">${escapeHtml(d.eatTips)}</p>
        <ul class="rules">
          <li>每天喝水 2–3L，训练日再加 500ml–1L。</li>
          <li>每周固定时间称重（早起空腹），取平均值记录到「数据记录」页。</li>
          <li>连续 2 周体重没向目标方向走 → 每天调整 150–200 kcal。</li>
          <li>睡眠 ${q.sleep == null ? '建议每天规律睡眠，保证充分恢复' : q.sleep < 7 ? '<b>目前不足7小时——这是增肌/恢复最大的敌人，优先补觉</b>' : '保持 ' + escapeHtml(q.sleep) + ' 小时，恢复就是训练的一部分'}。</li>
        </ul>
      </div>
      <div class="content-card"><h3>补剂建议</h3><ul class="rules">${d.supp.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ul></div>`;
  }

  /* ---------- 侧边栏档案信息 ---------- */
  function renderSideProfile() {
    const box = $('sideProfileBox');
    if (!PL) {
      box.textContent = '填写健身问卷后，在此查看个人计划。';
      return;
    }
    if (PL === PLAN) {
      box.innerHTML = `
        <div class="profile-row"><span>最近体重</span><b><span id="sideWeight">—</span>kg</b></div>
        <div class="profile-row"><span>示例计划</span><b>篮球 · 12 周</b></div>
        <div class="profile-row"><span>个人计划</span><b>训练页创建</b></div>`;
    } else {
      const q = PL.meta.q;
      box.innerHTML = `
        <div class="profile-row"><span>档案</span><b>${escapeHtml(q.name || activeProfile().name)}</b></div>
        <div class="profile-row"><span>身高 / 体重</span><b>${escapeHtml(q.height)}cm · <span id="sideWeight">${escapeHtml(q.weight)}</span>kg</b></div>
        <div class="profile-row"><span>目标</span><b>${q.goals.map(g => Coach.GOAL_LABEL[g]).join(' + ')}</b></div>
        <div class="profile-row"><span>分化</span><b>${escapeHtml(PL.meta.splitName.split(' (')[0])}</b></div>`;
    }
  }

  /* ---------- 问卷 ---------- */
  const quizForm = $('quizForm');
  const quizDrafts = new Map();
  let quizOwner = null;
  const quizFields = [...quizForm.querySelectorAll('input,select')];
  const quizDetails = [...quizForm.querySelectorAll('details')];
  function newQuiz() {
    return { ...Coach.defaultQ(), sex: '', age: null, height: null, weight: null, primary: '', goals: [],
      years: '', pullups: null, days: '', minutes: '', gym: '', homeEquip: [], inj: [], sleep: null, supp: [] };
  }
  function chipEls(g) { return document.querySelectorAll(`.qchips[data-group="${g}"] input`); }
  function setChips(g, vals) { chipEls(g).forEach(i => i.checked = (vals || []).map(String).includes(i.value)); }
  function getChips(g) { return [...chipEls(g)].filter(i => i.checked).map(i => i.value); }
  function fillQuiz(q) {
    $('qName').value = q.name || ''; $('qSex').value = q.sex; $('qAge').value = q.age;
    $('qHeight').value = q.height; $('qWeight').value = q.weight;
    setChips('goals', q.goals); $('qPrimary').value = q.primary;
    $('qYears').value = q.years;
    $('qSquat').value = q.lifts.squat || ''; $('qBench').value = q.lifts.bench || '';
    $('qDeadlift').value = q.lifts.deadlift || ''; $('qOhp').value = q.lifts.ohp || '';
    $('qPullups').value = q.pullups ?? '';
    $('qDays').value = q.days; $('qMinutes').value = q.minutes; setChips('blocked', q.blocked);
    $('qGym').value = q.gym; setChips('homeEquip', q.homeEquip);
    setChips('inj', q.inj); $('qInjNote').value = q.injNote || '';
    $('qEat').value = q.eat; $('qSleep').value = q.sleep; setChips('supp', q.supp);
    $('qSport').value = q.sport; $('qSportLevel').value = q.sportLevel; setChips('sportDays', q.sportDays);
  }
  function readQuiz() {
    const num = (id, d = null) => $(id).value === '' ? d : $(id).valueAsNumber;
    const goals = getChips('goals');
    const primary = $('qPrimary').value; if (!goals.includes(primary)) goals.push(primary);
    let inj = getChips('inj'); if (inj.includes('none') && inj.length > 1) inj = inj.filter(x => x !== 'none');
    let supp = getChips('supp'); if (supp.includes('none') && supp.length > 1) supp = supp.filter(x => x !== 'none');
    const sport = $('qSport').value;
    return {
      name: $('qName').value.trim(), sex: $('qSex').value, age: num('qAge'), height: num('qHeight'), weight: num('qWeight'),
      goals, primary, years: $('qYears').value,
      lifts: { squat: num('qSquat', 0), bench: num('qBench', 0), deadlift: num('qDeadlift', 0), ohp: num('qOhp', 0) },
      pullups: num('qPullups'),
      days: parseInt($('qDays').value), minutes: parseInt($('qMinutes').value), blocked: getChips('blocked').map(Number),
      gym: $('qGym').value, homeEquip: getChips('homeEquip'),
      inj, injNote: $('qInjNote').value.trim(),
      eat: $('qEat').value, sleep: num('qSleep'), supp,
      sport, sportDays: sport === 'none' ? [] : getChips('sportDays').map(Number), sportLevel: $('qSportLevel').value
    };
  }
  function clearQuizErrors() {
    quizForm.querySelectorAll('.qfield .qerror').forEach(node => node.remove());
    quizForm.querySelectorAll('[aria-invalid]').forEach(field => {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    });
    $('qInjError').hidden = true;
    $('quizSaveError').hidden = true;
  }
  function updateQuizDraftStatus() {
    quizForm.dataset.dirty = String(quizDrafts.size > 0);
    $('btnDiscardQuiz').hidden = !quizDrafts.has(quizOwner);
  }
  function rememberQuizDraft() {
    if (quizOwner === null) return;
    quizDrafts.set(quizOwner, {
      values: quizFields.map(field => field.type === 'checkbox' ? field.checked : field.value),
      open: quizDetails.map(detail => detail.open)
    });
    updateQuizDraftStatus();
  }
  function updateSport() {
    const off = $('qSport').value === 'none';
    $('qSportLevel').disabled = off;
    $('qSportLevel').parentElement.hidden = off;
    document.querySelector('[data-group="sportDays"]').hidden = off;
    chipEls('sportDays').forEach(input => { input.disabled = off; });
    $('sportHint').textContent = off ? '无其他运动，强度和固定运动日不参与排期。' : '固定在周几（可多选，这些天不排力量课）';
  }
  function openQuiz() {
    quizOwner = profiles.active;
    clearQuizErrors();
    const draft = quizDrafts.get(quizOwner);
    $('quizSource').textContent = draft ? '已恢复本页未保存的草稿，请核对。' : store.planData?.q
      ? '来自当前档案上次保存的问卷，请核对后再生成。' : '新问卷。预选项为系统默认值，请按实际情况核对。';
    if (draft) {
      quizFields.forEach((field, i) => {
        if (field.type === 'checkbox') field.checked = draft.values[i];
        else field.value = draft.values[i];
      });
      quizDetails.forEach((detail, i) => detail.open = draft.open[i]);
    } else {
      fillQuiz(store.planData?.q || newQuiz());
      quizDetails.forEach(detail => detail.open = false);
    }
    updateSport();
    updateQuizDraftStatus();
  }
  quizForm.addEventListener('input', e => {
    const field = e.target;
    if (field.id === 'qSport') updateSport();
    if (field.type === 'checkbox' && field.checked && field.closest('.qchips[data-group="inj"]')) {
      chipEls('inj').forEach(chip => {
        if (chip !== field && (chip.value === 'none' || field.value === 'none')) chip.checked = false;
      });
      $('qInjError').hidden = true;
      chipEls('inj')[0].removeAttribute('aria-invalid');
      chipEls('inj')[0].removeAttribute('aria-describedby');
    }
    if (field.validity?.valid && field.hasAttribute('aria-invalid')) {
      $(field.id + 'Error')?.remove();
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    }
    rememberQuizDraft();
  });
  $('btnDiscardQuiz').onclick = () => {
    quizDrafts.delete(quizOwner);
    openQuiz();
  };
  function validateQuiz() {
    clearQuizErrors();
    let first = null;
    for (const field of quizFields) {
      let message = '';
      if (!field.validity.valid) {
        if (field.validity.valueMissing) message = field.tagName === 'SELECT' ? '请选择一项' : '请填写此项';
        else if (field.validity.rangeUnderflow || field.validity.rangeOverflow) {
          message = field.max ? `请输入 ${field.min}–${field.max} 范围内的数值` : `请输入不小于 ${field.min} 的数值`;
        } else message = field.validity.stepMismatch ? '请输入整数' : '请输入有效数值';
      }
      if (!message) continue;
      const error = document.createElement('span');
      error.className = 'qerror';
      error.id = field.id + 'Error';
      error.textContent = message;
      field.after(error);
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', error.id);
      const detail = field.closest('details');
      if (detail) detail.open = true;
      first ||= field;
    }
    if (!getChips('inj').length) {
      const field = chipEls('inj')[0];
      $('qInjError').textContent = '请选择无伤病或相关身体限制';
      $('qInjError').hidden = false;
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', 'qInjError');
      first ||= field;
    }
    if (first) {
      first.focus();
      (first.closest('label') || first).scrollIntoView({ block: 'center' });
    }
    return !first;
  }
  quizForm.onsubmit = e => {
    e.preventDefault();
    if (guard()) return;
    if (activeProfile().kind !== 'custom' || quizOwner !== profiles.active) { goPage('train'); return; }
    if (!validateQuiz()) return;
    const q = readQuiz();
    const choice = id => $(id).selectedOptions[0]?.textContent || '未选';
    const checked = group => [...chipEls(group)].filter(el => el.checked).map(el => el.parentElement.textContent.trim()).join('、') || '无';
    const review = [choice('qSex') + ' · ' + q.age + ' 岁 · ' + q.height + ' cm · ' + q.weight + ' kg',
      choice('qPrimary') + ' · 训练年限 ' + choice('qYears') + ' · 每周 ' + q.days + ' 次，每次 ' + q.minutes + ' 分钟',
      '场地 ' + choice('qGym') + ' · 器材 ' + checked('homeEquip'),
      '其他运动 ' + choice('qSport') + (q.sport === 'none' ? '' : ' · ' + choice('qSportLevel') + ' · ' + checked('sportDays')),
      '伤病 ' + checked('inj') + ' · 补剂 ' + checked('supp')];
    if (!confirm('请核对以下信息，确认后生成并保存计划。\n\n' + review.join('\n'))) return;
    const planData = Coach.generate(q);
    const next = Coach.buildPlan(planData);
    if ((readRaw(PKEY) !== JSON.stringify(profiles) && !saveProfiles()) || !save({ ...store, planData })) {
      rememberQuizDraft();
      $('quizSaveError').textContent = '保存失败。请清理浏览器存储空间后重试，已填写的内容仍在。';
      $('quizSaveError').hidden = false;
      return;
    }
    PL = next;
    quizDrafts.delete(quizOwner);
    updateQuizDraftStatus();
    renderAll();
    goPage('train');
    toast('专属计划已生成！');
  };

  /* ---------- 档案切换 ---------- */
  function profileLabel(p) {
    const name = String(p.name || '');
    const label = p.kind === 'me' && !name.includes('示例') ? name + '（篮球示例）' : name;
    return p.cloud ? '☁ ' + label + ' · ' + (p.owner || '云') : label;
  }
  function renderProfileSel() {
    $('profileSel').replaceChildren(...profiles.list.map(p => new Option(
      profileLabel(p), p.id, false, p.id === profiles.active
    )));
    $('profileAv').textContent = (activeProfile().name || '档')[0];
  }
  $('profileSel').onchange = e => switchProfile(e.target.value);
  const personalProfiles = () => profiles.list.filter(p => p.kind === 'custom' && !p.cloud);
  function createPersonalPlan() {
    const own = personalProfiles();
    if (own.length === 1 && own[0].id === 'friend') { switchProfile('friend'); return; }
    if (!own.length) { $('btnAddProfile').click(); return; }
    if (window.matchMedia('(max-width:640px)').matches) openSheet();
    else {
      $('profileSel').focus();
      try { $('profileSel').showPicker?.(); } catch (e) { /* 仍可用原档案选择框 */ }
      toast('请选择自己的档案，或新建档案');
    }
  }
  $('btnCreatePersonalPlan').onclick = createPersonalPlan;
  $('btnAddProfile').onclick = () => { $('pmName').value = ''; showOverlay('profileModal','pmName'); };
  $('pmClose').onclick = () => hideOverlay('profileModal');
  $('profileModal').onclick = e => { if (e.target === $('profileModal')) hideOverlay('profileModal'); };
  $('pmCreate').onclick = () => {
    const name = $('pmName').value.trim();
    if (!name) { toast('请输入档案名称'); $('pmName').focus(); return; }
    const id = 'p' + Date.now().toString(36);
    profiles.list.push({ id, name, kind: 'custom' });
    saveProfiles();
    hideOverlay('profileModal');
    switchProfile(id);
    toast('档案已创建，请填写问卷');
  };
  function switchProfile(id) {
    if (logContext) closeLog();
    workClocks.clear();
    saveSetClocks();
    if (timerProfile && timerProfile !== id) stopTimer();
    profiles.active = id; saveProfiles();
    store = loadStore(id);
    const p = activeProfile();
    PL = p.kind === 'me' ? PLAN : (store.planData ? Coach.buildPlan(store.planData) : null);
    selDate = todayISO; curExId = null;
    renderAll();
    goPage(p.kind === 'custom' && !PL ? 'quiz' : 'train');
  }
  function renderNav() {
    const isMe = PL === PLAN;
    $('exampleEntry').hidden = !isMe || isRo();
    if (isMe && !isRo()) {
      const own = personalProfiles();
      const defaultOnly = own.length === 1 && own[0].id === 'friend';
      const key = dataKey('friend');
      const friend = defaultOnly && (pendingStores.get('friend') || parseObj(readRaw(key)) || parseObj(readRaw(BAK(key))));
      let label = '创建我的计划', hint = '准备好开始自己的训练了吗？';
      if (friend?.planData) { label = '回到我的计划'; hint = '继续记录自己的训练。'; }
      else if (own.length && !defaultOnly) { label = '选择个人档案'; hint = '切换到你自己的训练档案。'; }
      $('btnCreatePersonalPlan').textContent = label;
      $('exampleEntryHint').textContent = hint;
    }
    $('navDorm').style.display = isMe ? '' : 'none';
    $('navKnee').style.display = isMe ? '' : 'none';
    $('navQuiz').style.display = isMe ? 'none' : '';
  }
  function renderExtraTimes(page) {
    const host = $(page+'Timers');
    host.replaceChildren();
    if (!PL) return;
    const rows = page === 'dorm'
      ? [['泡沫轴放松','每部位60–90秒'],['靠墙静蹲','3×30–45秒'],['髋屈肌拉伸','每侧30秒×2'],['腘绳肌拉伸','每侧30秒×2'],['小腿拉伸','每侧30秒×2']]
      : [['靠墙静蹲','3–5×30–45秒'],['踝弹跳','2×15–20秒'],['动态热身','8–10分钟']];
    const label = document.createElement('p');
    label.textContent = '记录日期 · '+selDate+'（跟随训练页所选日期）';
    host.append(label);
    rows.forEach(([t,d],index) => {
      const heading = document.createElement('b');
      heading.textContent = t+' · '+d;
      host.append(heading);
      mountStepClock(heading,{t,d},index,page);
    });
  }
  function renderAll() {
    for (const page of ['dorm','knee']) if ($('page-'+page).classList.contains('active')) renderExtraTimes(page);
    renderProfileSel();
    renderNav();
    renderSideProfile();
    renderWeek();
    renderSession();
    renderPlanPage();
    renderDietPage();
    initTrack();
    renderRM();
    renderBackupCard();
    updateSideWeight();
    renderSyncPage();
    renderAccount();
    renderAdvisor();
  }

  /* ---------- 个人账号与计划助手 ---------- */
  const accountStatus = $('accountStatus');
  let showAccountForm = false;
  function renderAccount() {
    if (Account.features.staticSite) {
      $('legacySync').hidden = true;
      $('page-sync').querySelector('.account-card').hidden = true;
      $('page-sync').querySelector('.page-head p').textContent = '网页版仅在本机保存。账号、伙伴同步和联网 AI 需要自托管服务。';
      $('localBackup').hidden = false;
      return;
    }
    const signedIn = !!Account.user;
    $('legacySync').hidden = signedIn;
    $('accountForm').hidden = signedIn && !showAccountForm;
    $('accountActions').hidden = !signedIn;
    $('accountSecurity').hidden = !signedIn;
    $('syncRecovery').hidden = !Account.hasRecovery;
    for (const id of ['preferLocal','preferCloud','undoConflict','clearConflict']) {
      $(id).disabled = Account.syncing;
    }
    const conflicts = Account.conflicts;
    $('syncConflict').hidden = !signedIn || !conflicts;
    if (signedIn && conflicts) {
      const label = { fitstudio_v1: '主档案', fitstudio_profiles: '档案列表', logs: '正式组', bw: '体重',
        v: '数值', w: '重量', r: '完成量', sessionNotes: '当日备注', exerciseNotes: '动作备注', planData: '计划' };
      const value = x => x === undefined ? '已删除' : typeof x === 'string' ? x : JSON.stringify(x);
      $('conflictRows').replaceChildren(...conflicts.map(({ path, local, remote }) => {
        const li = document.createElement('li');
        li.textContent = path.map(k => Object.hasOwn(label, k) ? label[k] : k.replace(/#0$/, '')).join(' › ');
        for (const [name, data] of [['本机', local], ['云端', remote]]) {
          const line = document.createElement('p');
          line.textContent = name + ' · ' + value(data);
          li.append(line);
        }
        return li;
      }));
    } else $('conflictRows').replaceChildren();
    $('accountResetPanel').hidden = (signedIn && !showAccountForm) || !Account.features.accounts;
    if ($('accountForm').dataset.working) return;
    accountStatus.textContent = signedIn ? [Account.user.email, Account.status].filter(Boolean).join(' · ') :
      Account.features.accounts ? '注册一次，在另一台设备直接登录。' :
        Account.features.ok ? '当前站点尚未配置个人账号服务。' : '正在检查账号服务…';
    $('accountLogin').disabled = $('accountRegister').disabled = !Account.features.accounts;
    $('accountRelogin').hidden = showAccountForm;
  }
  $('accountForm').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (form.dataset.working) return;
    form.dataset.working = 'true';
    $('accountLogin').disabled = $('accountRegister').disabled = true;
    accountStatus.textContent = '正在连接…';
    try {
      await Account.signIn(event.submitter?.value || 'login', $('accountEmail').value, $('accountPassword').value, $('accountImport').checked);
    } catch (error) {
      accountStatus.textContent = error.message;
    } finally {
      delete form.dataset.working;
      $('accountLogin').disabled = $('accountRegister').disabled = false;
    }
  };
  $('accountRelogin').onclick = () => {
    showAccountForm = true;
    renderAccount();
    $('accountEmail').value = Account.user.email;
    $('accountPassword').focus();
  };
  $('accountSync').onclick = () => Account.sync().catch(() => {});
  for (const [id, action] of [['preferLocal','local'], ['preferCloud','cloud'], ['undoConflict','undo']]) {
    $(id).onclick = async () => {
      if (pendingStores.size) { quotaToast(); return; }
      if (action === 'undo' && !confirm('改用备用合并结果并同步到其他设备？')) return;
      $(id).disabled = true;
      try { await Account.sync(action); }
      catch (error) { toast(error.message); }
      finally { $(id).disabled = false; }
    };
  }
  $('exportConflict').onclick = () => {
    try { download('fitstudio-conflict-backup.json', Account.recoveryBackup()); }
    catch (error) { toast(error.message); }
  };
  $('clearConflict').onclick = () => {
    if (confirm('清除此浏览器中的备用合并结果？当前训练数据不变。')) Account.clearRecovery();
  };
  $('accountLogout').onclick = () => Account.logout().catch(error => {
    accountStatus.textContent = '退出前同步失败。请先重新登录同步，或导出本机备份。' + error.message;
  });

  const advisorMessages = [];
  let advisorProposal = null, advisorVersion = 0, advisorProfile = null;
  $('advisorDate').value = todayISO;
  function advisorContext() {
    const reference = $('advisorDate').value || todayISO;
    const scope = $('advisorScope').value;
    const start = mondayOf(fromISO(reference));
    const catalog = Object.fromEntries(EX_IDS.map(id => [id, [EX[id].name, EX[id].equip].join(' · ')]));
    const sessions = Object.fromEntries(Object.entries(PL.SESSIONS).filter(([key]) => key !== 'BB').map(([key, session]) => [key, session.title]));
    const days = Array.from({ length: 7 }, (_, offset) => {
      const day = addDays(start, offset), date = iso(day), weekday = day.getDay();
      const recurring = store.advisorWeek[weekday];
      const advice = scope === 'week' ? scheduledAdvice(date) : recurring && date >= recurring.from && Object.hasOwn(PL.SESSIONS, recurring.session) ? recurring : null;
      const session = advice?.session || (scope === 'week' ? keyOf(date) : PL.WEEK_MAP[weekday]);
      const planned = PL.SESSIONS[session];
      const entries = scope === 'week' ? sessionPlan(date).items.map(item => ({ id: item.id, sets: item.sets, reps: item.rx.r })) :
        advice?.exercises || planned.ex.map(id => { const rx = getRx(id, date); return { id, sets: rx.s, reps: rx.r }; });
      const exercises = entries.map(item => ({ ...item, sets: Math.min(6, Math.max(1, item.sets || 3)),
        reps: String(item.reps).match(/\d{1,3}(?:[–\-~]\d{1,3})?(?:\/侧|\s?(?:秒|米|步|次|分钟))?/)?.[0] || '8–12' }));
      return { date, weekday, target: scope === 'week' ? date : String(weekday),
        label: scope === 'week' ? date.slice(5) + ' ' + PlanAdvisor.labels[weekday] : PlanAdvisor.labels[weekday],
        session, title: advice?.title || '', home: !!advice?.home, exercises,
        locked: session === 'BB' || /队训|专项日|比赛/.test(planned.title) ||
          (scope === 'week' && (date < todayISO || doneOn(date) || store.courtByDay[date]?.game || store.courtByDay[date]?.practice)) };
    });
    return { reference, scope, days, sessions, catalog, lowerKeys: PL.lowerKeys || ['A', 'C'] };
  }
  function resetAdvisor() {
    advisorVersion++;
    advisorMessages.length = 0;
    advisorProposal = null;
    renderAdvisor();
  }
  function advisorTiming(change, date, limit = 0) {
    const warmup = warmupMinutes(change.home ? {} : PL.SESSIONS[change.session]);
    const actions = change.exercises.map(({ id, reps, sets }) => ({
      original: id, main: true, rx: { r: reps, s: sets, rest: getRx(id, date).rest }
    }));
    const items = TrainingTools.shorten(actions, warmup, limit);
    return { items, minutes: TrainingTools.minutesFor(items, warmup) };
  }
  function localAdvice(messages, context) {
    const result = PlanAdvisor.suggest(messages, context, todayISO);
    if (!result.minutes) return result;
    const change = result.changes[0];
    const day = context.days.find(entry => entry.target === change.target);
    const { items, minutes } = advisorTiming(change, day.date, result.minutes);
    if (minutes > result.minutes) {
      return { reply: '计入热身和休息后，连第一组也需要约 ' + minutes + ' 分钟。请增加时间或选择改期。', changes: [] };
    }
    change.exercises = items.map(item => ({ id: item.original, sets: item.sets, reps: item.rx.r }));
    return result;
  }
  function renderAdvisor() {
    if (advisorProfile !== profiles.active) {
      advisorProfile = profiles.active;
      $('advisorConsent').checked = false;
      advisorVersion++;
      advisorMessages.length = 0;
      advisorProposal = null;
    }
    const model = Account.features.ai && Account.user;
    $('advisorOptIn').hidden = !model || isRo() || !PL;
    $('advisorMode').textContent = !PL ? '先填写健身问卷并生成计划。' : isRo() ? '当前档案只读。请切换到自己的档案。' :
      model ? '默认使用应用内建议。切换模式会清空本次对话。' :
        '当前使用应用内建议。联网 AI 需要站点配置模型并登录个人账号。';
    if (!PL || isRo()) $('advisorSend').disabled = true;
    else if (!$('advisorForm').dataset.working) $('advisorSend').disabled = false;
    const messages = $('advisorMessages');
    messages.replaceChildren();
    for (const message of advisorMessages) {
      const bubble = document.createElement('p');
      bubble.className = message.role === 'user' ? 'advisor-user' : 'advisor-reply';
      bubble.textContent = message.content;
      messages.append(bubble);
    }
    messages.scrollTop = messages.scrollHeight;
    const panel = $('advisorProposal');
    panel.replaceChildren();
    panel.hidden = !advisorProposal;
    if (advisorProposal) {
      const { context, changes } = advisorProposal;
      const heading = document.createElement('h3');
      heading.textContent = context.scope === 'long' ? '预览 · 未来每周调整' : '预览 · 仅所列日期';
      panel.append(heading);
      const lines = document.createElement('ul');
      for (const change of changes) {
        const before = context.days.find(day => day.target === change.target);
        const li = document.createElement('li');
        li.textContent = before.label + ' · ' + (before.title || context.sessions[before.session]) + ' → ' +
          (change.title || context.sessions[change.session]) + (change.exercises.length ?
            ' · ' + change.exercises.map(item => `${EX[item.id].name} ${item.sets}×${item.reps}`).join('、') : '');
        if (change.exercises.length) {
          const { minutes: estimate } = advisorTiming(change, before.date);
          const site = change.home ? '宿舍 / 居家' : '按原场地';
          const budget = advisorProposal.minutes || Number(advisorMessages.findLast(m => m.role === 'user')?.content.match(/(\d+)\s*分钟/)?.[1]);
          const duration = site + ' · 约 ' + estimate + ' 分钟（含热身与休息）' + (budget && estimate > budget ? '，可能超时' : '');
          li.append(' · ' + duration);
          const names = change.exercises.map(item => EX[item.id].name).join('、');
          messages.lastElementChild?.append(' ' + before.label + ' · ' + duration + ' · ' + change.exercises.length + ' 个动作，' + names);
          messages.scrollTop = messages.scrollHeight;
        }
        lines.append(li);
      }
      const apply = document.createElement('button');
      apply.type = 'button'; apply.className = 'btn primary'; apply.textContent = '确认应用到训练计划';
      apply.onclick = applyAdvisor;
      panel.append(lines, apply);
    }
    const activeList = $('advisorActiveList');
    activeList.replaceChildren();
    for (const [weekly, entries] of [[false, store.advisorDates], [true, store.advisorWeek]]) {
      for (const [key, change] of Object.entries(entries).sort()) {
        const row = document.createElement('div'), label = document.createElement('span'), remove = document.createElement('button');
        row.className = 'advisor-applied-row';
        label.textContent = (weekly ? '每' + PlanAdvisor.labels[key] + ' · ' + change.from : key) + ' · ' +
          (change.title || PL?.SESSIONS[change.session]?.title || '计划调整');
        remove.type = 'button'; remove.className = 'btn ghost'; remove.textContent = '撤销调整';
        remove.disabled = isRo();
        remove.onclick = () => {
          if (guard()) return;
          delete entries[key];
          save();
          renderWeek(); renderSession(); renderPlanPage(); renderAdvisor();
        };
        row.append(label, remove);
        activeList.append(row);
      }
    }
    $('advisorActive').hidden = !activeList.children.length;
  }
  function applyAdvisor() {
    if (guard() || !advisorProposal) return;
    const { context, changes } = advisorProposal;
    if (JSON.stringify(advisorContext()) !== JSON.stringify(context)) {
      advisorProposal = null;
      renderAdvisor();
      toast('课表已有新变化，请重新生成建议。');
      return;
    }
    for (const change of changes) {
      if (context.scope === 'week') {
        store.advisorDates[change.target] = change;
        delete store.exSwap[change.target];
        delete store.durationByDay[change.target];
      } else {
        const effective = context.reference < todayISO ? todayISO : context.reference;
        store.advisorWeek[change.target] = { ...change, from: effective };
      }
    }
    advisorProposal = null;
    const saved = save();
    curExId = null;
    renderWeek(); renderSession(); renderPlanPage(); renderAdvisor();
    if (saved) toast('调整已应用到训练计划', '查看课表', () => {
      if (context.scope === 'week') selectTrainingDate(changes[0].target);
      goPage('train');
    });
  }
  $('btnPlanAdvisor').onclick = () => {
    if ($('advisorDate').value !== selDate) { $('advisorDate').value = selDate; resetAdvisor(); }
    goPage('advisor');
    $('advisorInput').focus();
  };
  $('advisorConsent').onchange = resetAdvisor;
  $('advisorReset').onclick = () => { $('advisorConsent').checked = false; resetAdvisor(); };
  $('advisorScope').onchange = $('advisorDate').onchange = resetAdvisor;
  $('advisorForm').onsubmit = async event => {
    event.preventDefault();
    if ($('advisorForm').dataset.working || guard() || !PL) return;
    const value = $('advisorInput').value.trim();
    if (!value) return;
    const context = advisorContext();
    const version = ++advisorVersion;
    advisorProposal = null;
    advisorMessages.push({ role: 'user', content: value });
    $('advisorInput').value = '';
    $('advisorForm').dataset.working = 'true';
    $('advisorSend').disabled = true;
    $('advisorSend').textContent = '生成中…';
    renderAdvisor();
    const messages = advisorMessages.slice(-9);
    const restOnly = advisorMessages.some(message => message.role === 'user' && PlanAdvisor.injury(message.content));
    try {
      const result = Account.features.ai && Account.user && $('advisorConsent').checked && !restOnly ?
        await Account.api('plan-advisor', 'POST', { messages, context, consent: true }) : localAdvice(messages, context);
      if (version !== advisorVersion) return;
      const changes = PlanAdvisor.validate(result.changes, context, restOnly);
      advisorMessages.push({ role: 'assistant', content: changes ? result.reply :
        '这份建议存在课表冲突或格式问题。请换个目标日期，或补充你希望怎么调整。' });
      if (changes?.length) advisorProposal = { context, changes, minutes: result.minutes };
    } catch (error) {
      if (version !== advisorVersion) return;
      const fallback = localAdvice(messages, context);
      const changes = PlanAdvisor.validate(fallback.changes, context, restOnly);
      advisorMessages.push({ role: 'assistant', content: error.message + (changes ? '\n应用内建议：' + fallback.reply : '') });
      if (changes?.length) advisorProposal = { context, changes, minutes: fallback.minutes };
    } finally {
      delete $('advisorForm').dataset.working;
      $('advisorSend').textContent = '生成建议';
      renderAdvisor();
    }
  };

  /* ---------- 云同步页 ---------- */
  function reloadFromStorage() {
    try { profiles = JSON.parse(localStorage.getItem(PKEY)) || profiles; } catch (e) { /* 保持内存版 */ }
    store = loadStore(profiles.active);
    const p = activeProfile();
    PL = p.kind === 'me' ? PLAN : (store.planData ? Coach.buildPlan(store.planData) : null);
    if ($('page-quiz').classList.contains('active')) {
      if (p.kind === 'me') goPage('train');
      else if (quizOwner !== profiles.active || !quizDrafts.has(quizOwner)) openQuiz();
    }
    if (logContext && logContext.profile !== profiles.active) closeLog();
    updateWorkClocks();
    if (timerProfile && timerProfile !== profiles.active) stopTimer();
  }
  function leaveSpace() {
    if (confirm('退出同步空间？本机只读伙伴缓存将移除，个人训练记录和云端数据保留。')) Sync.leave();
  }
  function renderSyncPage() {
    const banner = $('roBanner');
    if (isRo()) {
      banner.style.display = '';
      banner.innerHTML = `☁ 云档案 · 正在查看 <b>${escapeHtml(activeProfile().owner || '对方')}</b> 的数据（只读，修改请在对方设备上进行）`;
    } else banner.style.display = 'none';
    const hint = $('syncHint');
    if (hint) {
      if (!Account.user && !Sync.cfg && !isRo() && (Account.features.accounts || Sync.available())) {
        hint.style.display = '';
        hint.innerHTML = '☁ 用同一个个人账号同步手机与电脑。<button class="coach-act" id="btnGoSync">前往账号与同步 →</button>';
        $('btnGoSync').onclick = () => goPage('sync');
      } else hint.style.display = 'none';
    }
    const box = $('syncStatus');
    if (Sync.cfg && !Sync.available()) {
      box.innerHTML = '<p role="status">伙伴同步暂停，本机仍可记录。恢复联网后会重新连接。</p>' +
        '<button class="btn ghost" id="btnLeaveSpace">退出空间</button>';
      $('btnLeaveSpace').onclick = leaveSpace;
      return;
    }
    if (!Sync.available()) {
      const msg = Sync.probe === 'pending' ? '正在检测云同步服务…'
        : Sync.probe === 'nocloud' ? '云同步服务未就绪，请稍后重试或联系管理员。'
        : '当前为离线/静态版，不支持云同步。云同步版部署后，在这里创建或加入同步空间即可实时共享。';
      box.innerHTML = `<div class="coach-empty">${msg}</div>`;
      return;
    }
    const cfg = Sync.cfg;
    if (!cfg) {
      const tip = Sync.notice
        ? `<div class="coach-empty">${escapeHtml(Sync.notice)}</div>`
        : '<div class="coach-empty">尚未加入同步空间。创建一个空间，把同步码发给训练伙伴；或输入对方给你的同步码加入。</div>';
      box.innerHTML = tip;
      return;
    }
    const t = Sync.lastSync ? new Date(Sync.lastSync).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '–';
    const cloudCount = profiles.list.filter(p => p.cloud).length;
    box.innerHTML = `<div class="sync-live"><span class="sync-dot"></span>已连接同步空间 · 每30秒自动同步</div>
      <div class="goal-row"><span class="goal-label">同步码</span><span class="goal-target sync-code">${escapeHtml(cfg.code)}</span><button class="coach-act" id="btnCopyCode">复制</button></div>
      <div class="goal-row"><span class="goal-label">我的昵称</span><span class="goal-note">${escapeHtml(cfg.nickname)} · ${cfg.role === 'owner' ? '空间创建者' : '成员'}</span></div>
      <div class="goal-row"><span class="goal-label">本机设备</span><span class="goal-note">${escapeHtml(cfg.deviceId)}（档案按设备隔离，昵称相同也不会互相覆盖）</span></div>
      <div class="goal-row"><span class="goal-label">上次通信</span><span class="goal-note">${t}</span></div>
      <div class="goal-row"><span class="goal-label">云端伙伴档案</span><span class="goal-note">${cloudCount} 个（左上角切换查看）</span></div>
      <div class="session-foot"><button class="btn primary" id="btnSyncNow">⟳ 立即同步</button><button class="btn ghost" id="btnLeaveSpace">退出空间</button></div>`;
    $('btnCopyCode').onclick = () => {
      if (navigator.clipboard) navigator.clipboard.writeText(cfg.code).then(() => toast('同步码已复制')).catch(() => toast('同步码：' + cfg.code));
      else toast('同步码：' + cfg.code);
    };
    $('btnSyncNow').onclick = async () => {
      toast('同步中…');
      try { await Sync.pull(true); await Sync.pushOwn(); reloadFromStorage(); renderAll(); toast(Sync.capacity || '同步完成'); }
      catch (e) { toast('同步失败：' + e.message); }
    };
    $('btnLeaveSpace').onclick = leaveSpace;
  }
  $('btnCreateSpace').onclick = async () => {
    const nick = $('syncNick').value.trim();
    if (!nick) { toast('先填你的昵称'); return; }
    if (!confirm('空间成员可查看本机所有访客档案，包括问卷、伤病、笔记与体重。请确认已获档案本人同意。退出不会删除云端数据。继续？')) return;
    try { const code = await Sync.create(nick); $('syncNick').value = ''; reloadFromStorage(); renderAll(); toast('空间已创建，同步码：' + code); }
    catch (e) { toast('创建失败：' + e.message); }
  };
  $('btnJoinSpace').onclick = async () => {
    const nick = $('syncNick2').value.trim(), code = $('syncCode').value.trim();
    if (!nick || !code) { toast('请填写昵称和同步码'); return; }
    if (!confirm('空间成员可查看本机所有访客档案，包括问卷、伤病、笔记与体重。请确认已获档案本人同意。退出不会删除云端数据。继续？')) return;
    try {
      await Sync.join(code, nick);
      $('syncCode').value = $('syncNick2').value = '';
      reloadFromStorage(); renderAll(); toast('已加入同步空间');
    }
    catch (e) { toast(e.status === 404 ? '同步码不存在，请检查' : '加入失败：' + e.message); }
  };

  /* ---------- 导航 ---------- */
  $('skipNav').onclick = () => {
    $('mainContent').focus({preventScroll:true});
    window.scrollTo({top:0});
  };
  function markNavigation(button, active) {
    button.classList.toggle('active',active);
    if (active) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  function goPage(name) {
    if (name === 'quiz' && activeProfile().kind === 'me') name = 'train';
    if (PL === null && !['quiz', 'library', 'equipment', 'advisor', 'guide', 'sync'].includes(name)) name = 'quiz';
    if (!/^[a-z]+$/.test(name)) return;
    const b = document.querySelector(`.nav-item[data-page="${name}"]`);
    if (!b || !$('page-' + name)) return;
    document.querySelectorAll('.nav-item').forEach(x => markNavigation(x, x === b));
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    $('page-' + name).classList.add('active');
    syncBottomNav(name);
    try { localStorage.setItem('fitstudio_page_v1', name); } catch (e) { /* 忽略 */ }
    if (name !== 'sync') $('accountSecurity').open = false;
    if (name === 'track') { drawBW(); renderTrainingHeatmap(); renderExerciseHistory(); renderBackupCard(); }
    if (name === 'train') mainP.resize();
    if (name === 'dorm' || name === 'knee') renderExtraTimes(name);
    if (name === 'advisor') renderAdvisor();
    if (name === 'equipment') renderEquipment();
    if (name === 'library') renderLib();
    if (name === 'quiz') openQuiz();
    if (Account.capacity || Sync.capacity) renderStatus();
    window.scrollTo({ top: 0 });
  }
  document.querySelectorAll('.nav-item').forEach(b => b.onclick = () => goPage(b.dataset.page));

  /* ---------- 手机端底部导航 ---------- */
  const BN_FIXED = ['train', 'plan', 'library', 'track'];
  function syncBottomNav(name) {
    const inFixed = BN_FIXED.includes(name);
    document.querySelectorAll('.bn-item[data-page]').forEach(x => markNavigation(x, x.dataset.page === name));
    $('bnMore').classList.toggle('active', !inFixed);
    closeSheet();
  }
  function buildSheet() {
    const ps = $('bnProfileSel');
    ps.innerHTML = $('profileSel').innerHTML;
    ps.value = profiles.active;
    ps.onchange = e => { closeSheet(); switchProfile(e.target.value); };
    const g = $('bnSheetGrid'); g.innerHTML = '';
    document.querySelectorAll('.nav-item').forEach(nb => {
      const page = nb.dataset.page;
      if (BN_FIXED.includes(page)) return;
      if (nb.style.display === 'none') return; /* 与侧边栏同一套可见性规则 */
      const b = document.createElement('button');
      b.className = 'bn-sheet-item';
      if (nb.classList.contains('active')) b.setAttribute('aria-current','page');
      b.innerHTML = `<span class="bn-ico">${nb.querySelector('.nav-ico').textContent}</span><span>${nb.textContent.replace(nb.querySelector('.nav-ico').textContent, '').trim()}</span>`;
      b.onclick = () => goPage(page);
      g.appendChild(b);
    });
  }
  function openSheet() {
    buildSheet();
    $('bnMore').setAttribute('aria-expanded','true');
    $('bnSheetMask').classList.add('open');
    showOverlay('bnSheet','bnSheetClose');
  }
  function closeSheet() {
    $('bnMore').setAttribute('aria-expanded','false');
    $('bnSheetMask').classList.remove('open');
    hideOverlay('bnSheet');
  }
  window.matchMedia('(max-width:640px)').addEventListener('change', e => { if (!e.matches) closeSheet(); });
  document.querySelectorAll('.bn-item[data-page]').forEach(b => b.onclick = () => goPage(b.dataset.page));
  $('bnNewProfile').onclick = () => { closeSheet(); $('btnAddProfile').click(); };
  $('bnMore').onclick = () => { $('bnSheet').classList.contains('open') ? closeSheet() : openSheet(); };
  $('btnTrainingProfile').onclick = openSheet;
  const sidebar = document.querySelector('.sidebar');
  sidebar.onscroll = () => { $('navTop').hidden = sidebar.scrollTop < 36; };
  $('navTop').onclick = () => {
    sidebar.scrollTop = 0;
    $('profileSel').focus({ preventScroll:true });
  };
  sidebar.addEventListener('keydown', event => {
    if (event.key === 'Home' && !event.target.matches('input,select,textarea')) {
      event.preventDefault();
      $('navTop').click();
    }
  });
  $('bnSheetClose').onclick = closeSheet;
  $('bnSheetMask').onclick = closeSheet;

  /* ---------- 数据备份：全量导出 / 导入 ---------- */
  const PREIMPORT = 'fitstudio_preimport_v1';
  function collectBackup() {
    return Backup.collect(profiles, id => id === profiles.active ? store :
      pendingStores.get(id) || parseObj(readRaw(dataKey(id))), readRaw);
  }
  function openExport() {
    const bak = collectBackup();
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    download(`fitstudio-backup-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`, bak);
    const nLogs = Object.values(bak.data).reduce((n, s) => n + (s.logs || []).length, 0);
    try { localStorage.setItem('fitstudio_lastexport_v1', d.toLocaleString('zh-CN', { hour12: false })); } catch (e) { /* 忽略 */ }
    toast(`备份已导出：${Object.keys(bak.data).length} 个档案 · ${nLogs} 条训练记录`);
    renderBackupCard();
  }
  function renderBackupCard() {
    const box = $('backupInfo'); if (!box) return;
    let bytes = 0;
    try {
      const disk = window.localStorage;
      for (let i = 0; i < disk.length; i++) {
        const key = disk.key(i);
        if (key && /^(fitstudio_|fit-account:|fit_pilot_)/.test(key)) {
          bytes += (key.length + (disk.getItem(key) || '').length) * 2;
        }
      }
    } catch { bytes = null; }
    const last = readRaw('fitstudio_lastexport_v1');
    const size = bytes === null ? '暂时无法估算' : '约 ' + (bytes / 1e6).toFixed(2) + ' MB';
    box.innerHTML = `本机应用数据 <b>${size}</b>（含各档案与缓存副本，浏览器配额因设备而异）· 当前档案 <b>${(store.logs || []).length}</b> 条训练记录` +
      (last ? ` · 上次导出 ${escapeHtml(last)}` : ' · 尚未导出过备份') +
      (bytes >= 4_000_000 ? ' · <b class="warn">本机数据较多，请定期备份。</b>' : '') +
      (storageProblem ? ' · <b class="warn">写入曾失败，请立即导出</b>' : '');
  }
  $('btnExport').onclick = $('pagesExport').onclick = openExport;
  $('btnImport').onclick = () => $('importFile').click();
  $('importFile').onchange = async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    let bak;
    try { bak = JSON.parse(await f.text()); } catch (err) { toast('文件不是有效 JSON，未导入'); return; }
    /* 兼容旧版 {app:'fitstudio', entries:[{profile,data}]}：转成合并导入 */
    bak = Backup.normalizeBackup(bak);
    if (!bak || bak.app !== 'fit-studio' || !bak.profiles || !Array.isArray(bak.profiles.list) || !bak.data || typeof bak.data !== 'object') {
      toast('不是 Fit Studio 备份文件，未导入'); return;
    }
    const issue = Backup.backupIssue(bak);
    if (issue) { toast(issue + ' 格式有误，未导入'); return; }
    bak.profiles.list = bak.profiles.list.filter(Backup.validProfile);
    const merge = bak.scope === 'profile' || bak.scope === 'merge';
    const ids = Object.keys(bak.data).filter(id => bak.profiles.list.find(p => p.id === id));
    if (!ids.length) { toast('备份里没有可导入的本机档案'); return; }
    const nLogs = ids.reduce((n, id) => n + (((bak.data[id] || {}).logs) || []).length, 0);
    if (pendingStores.size) { quotaToast(); return; }
    const msg = merge
      ? `合并导入：${ids.length} 个档案 · ${nLogs} 条训练记录。\n只覆盖同 ID 档案的数据，其余档案保留；导入前自动留快照，可一键撤销。继续？`
      : `导入备份：${ids.length} 个档案 · ${nLogs} 条训练记录。\n将覆盖本机档案列表与同名档案数据；导入前自动留快照，可一键撤销。继续？`;
    if (!confirm(msg)) return;
    const snapshot = collectBackup();
    const problem = Backup.backupIssue(snapshot);
    if (problem) { toast('无法建立可还原快照 · ' + problem + '，请先导出检查'); return; }
    try { localStorage.setItem(PREIMPORT, JSON.stringify(snapshot)); }
    catch { toast('没有足够空间保存还原快照，已取消导入'); return; }
    const next = merge ? { ...profiles, list: [...profiles.list] } : bak.profiles;
    if (merge) {
      for (const id of ids) {
        if (!next.list.some(p => p.id === id)) next.list.push(bak.profiles.list.find(p => p.id === id));
      }
    }
    if (!next.list.some(p => p.id === next.active)) next.active = next.list[0].id;
    const entries = ids.map(id => [dataKey(id), JSON.stringify(normalize(bak.data[id]))]);
    entries.push([PKEY, JSON.stringify(next)]);
    try { Backup.commit(localStorage, entries); }
    catch { toast('导入写入失败，请检查剩余空间。原数据快照已保留。'); return; }
    pruneDataKeys(profiles.list.map(p => p.id), next.list.map(p => p.id));
    for (const id of ids) pendingStores.delete(id);
    profiles = next;
    for (const k of Backup.preferences) if (typeof bak.settings?.[k] === 'string') { try { localStorage.setItem(k, String(bak.settings[k])); } catch (err) { /* 忽略 */ } }
    reloadFromStorage(); renderAll(); goPage('track'); renderBackupCard();
    toast('导入完成，原数据已留快照', '撤销导入', () => {
      const snap = parseObj(readRaw(PREIMPORT));
      if (!Backup.valid(snap)) { toast('快照缺失或损坏，未覆盖当前档案'); return; }
      const curIds = profiles.list.map(p => p.id);
      const restore = Object.entries(snap.data).map(([id, value]) => [dataKey(id), JSON.stringify(value)]);
      restore.push([PKEY, JSON.stringify(snap.profiles)]);
      try { Backup.commit(localStorage, restore); }
      catch { toast('撤销失败，请检查存储空间。还原快照已保留。'); return; }
      profiles = snap.profiles;
      pruneDataKeys(curIds, Object.keys(snap.data).concat(profiles.list.map(p => p.id)));
      try { localStorage.removeItem(PREIMPORT); } catch (err) { /* 忽略 */ }
      reloadFromStorage(); renderAll(); renderBackupCard(); toast('已撤销导入，恢复导入前数据');
    });
  };

  /* ---------- 状态条：离线 / 存储异常 / 备份恢复 ---------- */
  let dismissedStatus = '';
  function renderStatus() {
    const bar = $('statusBar');
    const msgs = [];
    const capacity = Account.user ? Account.capacity : Sync.capacity;
    const backup = $('backupCapacity'), sync = $('syncCapacity');
    backup.hidden = sync.hidden = !capacity;
    backup.textContent = capacity ? capacity + '。请先导出全量 JSON，核对文件后再精简过长的备注。' : '';
    sync.textContent = capacity ? capacity + '。请在「数据记录」备份，精简后重试同步。' : '';
    const showCapacity = capacity && !$('page-track').classList.contains('active');
    if (showCapacity) msgs.push(capacity);
    if (!navigator.onLine && !storageProblem) msgs.push('离线中 · 记录保存在本机' + (Account.user || Sync.available() ? '，联网后自动同步' : ''));
    if (storageProblem) msgs.push('⚠ 存储写入失败：请导出备份或清理旧记录');
    if (Account.conflicts) msgs.push('同步暂停 · 请到「账号与同步」核对两端记录');
    if (recoverNotice) msgs.push('🛟 ' + recoverNotice);
    const status = msgs.join(' / ');
    if (status !== dismissedStatus) dismissedStatus = '';
    if (!status || dismissedStatus) { bar.classList.remove('show'); bar.replaceChildren(); return; }
    bar.classList.toggle('important', !!(storageProblem || capacity || Account.conflicts || recoverNotice));
    bar.innerHTML = msgs.map(m => `<span>${escapeHtml(m)}</span>`).join('') + '<button class="status-close" id="statusClose" aria-label="收起状态提示">✕</button>';
    if (showCapacity) {
      const action = document.createElement('button');
      action.className = 'coach-act';
      action.textContent = PL ? '前往备份' : '导出全量 JSON';
      action.onclick = () => {
        if (!PL) { openExport(); return; }
        goPage('track');
        $('btnExport').focus({preventScroll:true});
        $('btnExport').scrollIntoView({block:'center'});
      };
      bar.firstElementChild.append(' ',action);
    }
    bar.classList.add('show');
    $('statusClose').onclick = () => { dismissedStatus = status; recoverNotice = ''; bar.classList.remove('show'); };
  }
  window.addEventListener('online', () => { renderStatus(); if (!logContext) toast('已恢复联网'); });
  window.addEventListener('offline', renderStatus);

  /* ---------- 跨标签页：别的标签改了数据，本页跟随，避免旧内存覆盖新数据 ---------- */
  window.addEventListener('storage', e => {
    if (!e.key) return;
    const registry = localStorage.matches(e.key, PKEY);
    if (registry || (localStorage.matches(e.key, dataKey(profiles.active)) && e.newValue && e.newValue !== JSON.stringify(store))) {
      reloadFromStorage(); renderAll(); renderBackupCard();
      if (!registry) toast('其他标签页更新了数据，本页已同步');
    }
  });

  /* ---------- iOS：引导添加到主屏幕 ---------- */
  function maybeIOSHint() {
    const ua = navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (!isIOS || standalone || !isSafari || readRaw('fitstudio_ioshint_v1')) return;
    $('iosHint').classList.add('show');
    $('iosHintClose').onclick = () => {
      $('iosHint').classList.remove('show');
      try { localStorage.setItem('fitstudio_ioshint_v1', '1'); } catch (e) { /* 忽略 */ }
    };
  }

  /* ---------- 仅最上层弹窗接管 Tab 和 Escape ---------- */
  window.addEventListener('keydown', e => {
    const top = overlays.at(-1);
    if (!top || e.defaultPrevented || document.querySelector('dialog[open]')) return;
    const panel = top.panel;
    if (e.key === 'Tab') {
      const controls = [...panel.querySelectorAll('button, input, select, textarea, summary, a[href], [tabindex]')]
        .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]') &&
          el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
      const current = controls.indexOf(document.activeElement);
      if (current < 0 || current === (e.shiftKey ? 0 : controls.length - 1)) {
        e.preventDefault();
        controls.at(e.shiftKey ? -1 : 0)?.focus();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (panel.id === 'libModal') closeDemo();
      else if (panel.id === 'logModal') closeLog();
      else if (panel.id === 'guideModal') closeGuide();
      else if (panel.id === 'bnSheet') closeSheet();
      else hideOverlay(panel.id);
    }
  });

  // 跨日时仅让空闲的「今天」跟随时钟。进行中的训练、手选日期和草稿保留各自的日期。
  function trainingClockActive() {
    return timerId !== null || [...workClocks.values()].some(c => c.from !== null || (!c.done && c.elapsed > 0));
  }
  let midnightTimer;
  function refreshToday() {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    clearTimeout(midnightTimer);
    midnightTimer = setTimeout(refreshToday, midnight - now + 100);
    const previous = todayISO;
    todayISO = iso(now);
    if (todayISO === previous) return;
    if (selDate === previous && !logContext && !trainingClockActive() &&
        !document.querySelector('#scheduleModal.open, #swapModal.open, #libModal.open, dialog[open]')) {
      selDate = todayISO;
      curExId = null;
      $('trainingDemo').open = false;
    }
    if (heatmapDate === previous || !heatmapDate) {
      heatmapDate = todayISO;
      heatmapMonthStart = monthStart(todayISO);
    }
    if ($('advisorDate').value === previous && !advisorMessages.length && !$('advisorInput').value.trim()) {
      $('advisorDate').value = todayISO;
    }
    renderWeek();
    renderSession();
    if ($('guideModal').classList.contains('open') && welcomeGuide) renderGuide();
    if ($('page-track').classList.contains('active')) {
      renderTrainingHeatmap();
      renderExerciseHistory();
      drawVolume();
    }
  }
  /* ---------- 回到前台：刷新数据与画面（锁屏/切 App 回来不错位） ---------- */
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    refreshToday();
    tickTimer();
    mainP.dirty = true;
    if (!overlays.length && !document.querySelector('dialog[open]')) {
      reloadFromStorage(); renderAll(); renderStatus(); renderBackupCard();
    }
  });

  /* ---------- 初始化 ---------- */
  let libraryResize;
  window.addEventListener('resize', () => {
    mainP.resize(); modalP.resize(); drawBW(); drawVolume();
    if ($('page-library').classList.contains('active')) {
      clearTimeout(libraryResize);
      libraryResize = setTimeout(renderLib, 120);
    }
  });
  store = loadStore(profiles.active);
  {
    const p = activeProfile();
    PL = p.kind === 'me' ? PLAN : (store.planData ? Coach.buildPlan(store.planData) : null);
  }
  restoreSetClocks();
  renderAll();
  restoreRest();
  refreshToday();
  window.addEventListener('pageshow', refreshToday);
  const savedPage = readRaw('fitstudio_page_v1');
  if (location.hash) goPage(location.hash.slice(1));
  else if (PL === null) goPage('quiz');
  else if (savedPage && $('page-' + savedPage)) goPage(savedPage);
  if (!readRaw('fitstudio_guide_v1') && !migratedInfo) {
    showGuide(!location.hash && !savedPage && PL === PLAN && !isRo());
  }
  if (migratedInfo) { try { localStorage.setItem('fitstudio_guide_v1', '1'); } catch (e) { /* 忽略 */ } }
  renderStatus();
  renderBackupCard();
  maybeIOSHint();
  if (recoverNotice) toast(recoverNotice);
  if (migratedInfo) {
    if (migratedInfo.error) toast('迁移数据解析失败：请在旧站用「导出备份」，再到数据记录页手动导入');
    else {
      toast(`✅ 迁移完成：${migratedInfo.data} 份训练数据已合并到本机`);
      if (!Sync.cfg) goPage('sync');
    }
  }
  if (!Account.features.staticSite && !Account.user) Sync.init(type => {
    if (type === 'capacity' || type === 'left' || type === 'upgrade') renderStatus();
    if (type === 'capacity') { renderSyncPage(); return; }
    if (type === 'probe') { renderSyncPage(); return; }
    reloadFromStorage();
    renderAll();
    if (type === 'update' && isRo()) toast('☁ ' + (activeProfile().owner || '对方') + ' 的记录已更新');
    if (type === 'left') toast('已退出同步空间');
  });
  let hadConflicts = false, lastCapacity = '';
  Account.init(type => {
    if (hadConflicts !== !!Account.conflicts || lastCapacity !== Account.capacity) {
      hadConflicts = !!Account.conflicts;
      lastCapacity = Account.capacity;
      renderStatus();
    }
    if (type === 'data') { reloadFromStorage(); renderAll(); }
    else { renderAccount(); renderAdvisor(); renderSyncPage(); }
  });
  requestAnimationFrame(() => { mainP.resize(); requestAnimationFrame(loop); });

  /* ---------- PWA：下载更新并由当前标签页确认刷新 ---------- */
  const appVersion = new URL(document.currentScript.src).searchParams.get('v');
  $('appVersion').textContent = $('moreAppVersion').textContent = '离线资源 v' + appVersion;
  $('bnAppUpdate').onclick = () => {
    goPage('guide');
    $('appUpdate').focus({ preventScroll: true });
    $('appUpdate').scrollIntoView({ block: 'start' });
  };
  if (!('serviceWorker' in navigator)) {
    $('updateStatus').textContent = '当前浏览器不支持应用内更新，请使用浏览器刷新。';
    $('checkUpdate').disabled = true;
    return;
  }
  const sw = navigator.serviceWorker;
  let registration, watchedWorker, controller = sw.controller;
  let controllerChanged = false, dismissedWorker, requestedWorker, reloadTimeout;
  let checking = false, lastUpdateCheck = 0, updateMessage = '正在检查更新…', activationError = '';
  const updateTarget = () => controller && (registration?.waiting || (controllerChanged ? controller : null));
  function updateBlocked() {
    if (document.visibilityState !== 'visible') return '请先回到应用前台';
    if (storageProblem || pendingStores.size) return '请先处理存储异常或导出备份';
    if (logContext || document.querySelector('.modal.open, .bn-sheet.open, dialog[open]')) return '请先完成并关闭当前弹层';
    if (trainingClockActive())
      return '请先结束或重置训练计时';
    if ($('quizForm')?.dataset.dirty === 'true') return '请先保存或放弃问卷草稿';
    if (advisorProposal || document.querySelector('form[data-working]')) return '请先完成当前操作';
    const drafts = document.querySelectorAll('#bwInput, #liftWeight, #liftReps, #advisorInput, ' +
      '#accountForm input, #accountResetForm input, #accountManage input, #syncNick, #syncCode, #syncNick2');
    if ([...drafts].some(input => !input.closest('[hidden]') && !input.disabled && !input.readOnly &&
      input.type !== 'checkbox' && (input.value.trim() || input.validity.badInput))) return '请先保存或清空未提交的表单';
    if (document.activeElement?.matches('input, textarea, select')) return '请先结束填写';
    return '';
  }
  function renderUpdate() {
    const target = updateTarget();
    const blocked = target && updateBlocked();
    const applyDisabled = !!blocked || !!requestedWorker;
    const checkDisabled = checking || !!requestedWorker;
    const bannerHidden = !target || target === dismissedWorker || !!blocked || !!requestedWorker ||
      $('page-guide').classList.contains('active');
    if ($('updateApply').hidden !== !target) $('updateApply').hidden = !target;
    if ($('updateApply').disabled !== applyDisabled) $('updateApply').disabled = applyDisabled;
    if ($('checkUpdate').disabled !== checkDisabled) $('checkUpdate').disabled = checkDisabled;
    if ($('updateBanner').hidden !== bannerHidden) $('updateBanner').hidden = bannerHidden;
    const message = requestedWorker ? '正在应用更新…' : target ?
      (blocked ? '新版本已就绪，' + blocked + '。' : activationError || '新版本已就绪，确认后将重新加载应用。') :
      registration?.installing ? (controller ? '正在下载更新，可继续训练。' : '正在准备离线资源…') :
      checking ? '正在检查更新…' : !navigator.onLine ? '当前离线，联网后可检查更新。' : updateMessage;
    if ($('updateStatus').textContent !== message) $('updateStatus').textContent = message;
  }
  function watchWorker() {
    const worker = registration?.installing;
    if (!worker || worker === watchedWorker) return;
    watchedWorker = worker;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !registration.waiting)
        updateMessage = '更新下载失败，可继续使用当前版本，稍后重试。';
      if (worker.state === 'installed' || worker.state === 'activated') updateMessage = '当前已是最新版本。';
      renderUpdate();
    });
    renderUpdate();
  }
  async function checkForUpdate(force = false) {
    if (checking || requestedWorker || (!force && (updateTarget() || Date.now() - lastUpdateCheck < 900000))) return;
    checking = true;
    activationError = '';
    lastUpdateCheck = Date.now();
    renderUpdate();
    try {
      if (!registration) {
        registration = navigator.onLine ? await sw.register('sw.js', { updateViaCache: 'none' }) : await sw.getRegistration();
        registration?.addEventListener('updatefound', watchWorker);
        watchWorker();
      }
      if (navigator.onLine && registration?.active && !registration.installing) {
        updateMessage = '当前已是最新版本。';
        await registration.update();
        watchWorker();
      }
    } catch (error) { updateMessage = '检查更新失败，可继续使用当前版本，稍后重试。'; }
    finally { checking = false; renderUpdate(); }
  }
  function reloadForUpdate() {
    if (!updateBlocked()) location.reload();
    else renderUpdate();
  }
  function applyUpdate() {
    const target = updateTarget();
    if (!target || requestedWorker || updateBlocked()) { renderUpdate(); return; }
    if (target === controller) { reloadForUpdate(); return; }
    activationError = '';
    requestedWorker = target;
    renderUpdate();
    function activationFailed() {
      requestedWorker = null;
      activationError = '更新未完成，可继续使用当前页面，稍后重试。';
      renderUpdate();
    }
    reloadTimeout = setTimeout(activationFailed, 15000);
    try { target.postMessage({ type: 'SKIP_WAITING' }); }
    catch (error) { clearTimeout(reloadTimeout); activationFailed(); }
  }
  sw.addEventListener('controllerchange', () => {
    if (controller && controller !== sw.controller) controllerChanged = true;
    controller = sw.controller;
    activationError = '';
    if (requestedWorker && controller === requestedWorker) {
      requestedWorker = null;
      clearTimeout(reloadTimeout);
      reloadForUpdate();
    } else renderUpdate();
  });
  $('checkUpdate').onclick = () => checkForUpdate(true);
  $('updateApply').onclick = $('updateBannerApply').onclick = applyUpdate;
  $('updateLater').onclick = () => { dismissedWorker = updateTarget(); renderUpdate(); };
  window.addEventListener('online', () => checkForUpdate(true));
  window.addEventListener('offline', renderUpdate);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
  setInterval(() => { if (updateTarget() || requestedWorker || !$('updateApply').hidden) renderUpdate(); }, 500);
  checkForUpdate();
})();
