/* ============================================================
 * coach.js — 自定义档案：问卷 → 计划生成 / 饮食计算 / 动态建议
 * 纯前端规则引擎：分化选择、强度处方、伤病替换、器械适配、
 * 运动兼容排期、12周目标、记录驱动的加重/减量建议
 * ============================================================ */
const Coach = (() => {
  const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  /* ---------- 问卷默认值 ---------- */
  function defaultQ() {
    return {
      name: '', sex: 'm', age: 22, height: 178, weight: 75,
      goals: ['hypertrophy'], primary: 'hypertrophy',
      years: '3-5',
      lifts: { squat: 0, bench: 0, deadlift: 0, ohp: 0 }, pullups: 8,
      days: 4, minutes: 75, blocked: [],
      gym: 'full', homeEquip: ['dumbbell', 'band', 'roller'],
      inj: ['none'], injNote: '',
      eat: 'mix', sleep: 7, supp: ['whey'],
      sport: 'none', sportDays: [], sportLevel: 'regular'
    };
  }

  const GOAL_LABEL = { hypertrophy: '增肌', strength: '力量', fatloss: '减脂', shape: '塑形', sport: '运动表现' };
  const TRACK_OF = { hypertrophy: 'hypertrophy', strength: 'strength', fatloss: 'fatloss', shape: 'hypertrophy', sport: 'sport' };
  const EXP_IDX = { '<1': 0, '1-3': 1, '3-5': 2, '5+': 3 };

  /* ---------- 伤病 / 器械替换表 ----------
   * key = 疼痛部位（knee/shoulder/back/elbow）或器械降级（home/basic）
   * 只有「该部位确实有对应替代」时才给动作替换，否则退到更低负荷版本 + 部位保护建议
   */
  const SUB = {
    'bb-squat':          { knee: 'goblet-squat', back: 'goblet-squat', elbow: 'goblet-squat', home: 'goblet-squat', basic: 'goblet-squat' },
    'bb-bench':          { shoulder: 'db-bench', elbow: 'db-bench', home: 'db-bench', basic: 'db-bench' },
    'bb-deadlift':       { back: 'hip-thrust', knee: 'bb-rdl', elbow: 'db-rdl', home: 'db-rdl', basic: 'db-rdl' },
    'bb-rdl':            { back: 'hip-thrust', elbow: 'db-rdl', home: 'db-rdl', basic: 'db-rdl' },
    'bb-row':            { back: 'cable-row', shoulder: 'cable-row', elbow: 'db-row', home: 'db-row', basic: 'db-row' },
    'bb-ohp':            { shoulder: 'db-shoulder-press', elbow: 'db-shoulder-press', home: 'db-shoulder-press', basic: 'db-shoulder-press' },
    'pull-up':           { shoulder: 'lat-pulldown', elbow: 'lat-pulldown', home: 'db-row', basic: 'lat-pulldown' },
    'dip':               { shoulder: 'cable-pushdown', elbow: 'cable-pushdown', home: 'push-up', basic: 'push-up' },
    'hip-thrust':        { back: 'glute-bridge', knee: 'glute-bridge', home: 'glute-bridge', basic: 'glute-bridge' },
    'cable-row':         { back: 'db-row', elbow: 'db-row', home: 'db-row' },
    'cable-pushdown':    { home: 'push-up' },
    'lat-pulldown':      { shoulder: 'db-row', elbow: 'db-row', home: 'db-row' },
    'hanging-leg-raise': { home: 'dead-bug', knee: 'dead-bug', back: 'dead-bug' },
    'kb-swing':          { back: 'glute-bridge', knee: 'glute-bridge', home: 'glute-bridge' },
    'split-squat':       { knee: 'wall-sit', back: 'wall-sit' },
    'db-bench':          { shoulder: 'push-up', elbow: 'push-up', home: 'push-up', basic: 'push-up' },
    'db-shoulder-press': { shoulder: 'db-bench', home: 'db-bench', basic: 'db-bench' },
    'db-row':            { back: 'cable-row', home: 'cable-row' },
    'step-up':           { knee: 'glute-bridge' },
    'lateral-lunge':     { knee: 'wall-sit' },
    'pogo-jump':         { knee: 'calf-raise' },
    /* 已经是「友好版」的动作也要有再降一档的出路，否则疼痛时只能跳过 */
    'goblet-squat':      { knee: 'wall-sit', back: 'glute-bridge' },
    'db-rdl':            { back: 'glute-bridge', knee: 'glute-bridge' },
    'glute-bridge':      { knee: 'dead-bug', back: 'dead-bug' },
    'wall-sit':          { knee: 'dead-bug' }
  };
  const PAIN_SITES = { knee: '膝', shoulder: '肩', back: '腰背', elbow: '肘/腕', other: '其他部位' };
  const PAIN_ORDER = ['knee', 'shoulder', 'back', 'elbow'];
  const PAIN_ADVICE = {
    knee: '本次避开深屈膝与跳跃，改小幅度或等长（靠墙静蹲）',
    shoulder: '本次避开过顶与大幅度外展，改中立握或水平面推/拉',
    back: '本次避开脊柱负重与屈伸末端，改有支撑或髋主导动作',
    elbow: '本次避开大重量伸肘与反握，改中立握或闭链（俯卧撑）',
    other: '本次减重30%、减小动作幅度'
  };
  /* 按真实疼痛部位选替代；该部位无专门替代时退到更低负荷版本 */
  function subFor(id, site) {
    const s = SUB[id] || {};
    if (site && s[site]) return { alt: s[site], matched: true };
    const fb = s.home || s.basic;
    return fb ? { alt: fb, matched: false } : { alt: null, matched: false };
  }
  function pick(id, q) {
    const s = SUB[id] || {};
    const inj = q.inj || [];
    for (const site of PAIN_ORDER) if (inj.includes(site) && s[site]) return s[site];
    if (q.gym === 'home' && s.home) return s.home;
    if (q.gym === 'basic' && s.basic) return s.basic;
    return id;
  }

  /* ---------- 分化模板 ---------- */
  const TEMPLATES = {
    PUSH: { label: '推', focus: 'upper', desc: '胸 · 肩 · 三头', ex: ['bb-bench', 'bb-ohp', 'dip', 'cable-pushdown', 'hanging-leg-raise'] },
    PULL: { label: '拉', focus: 'upper', desc: '背 · 二头 · 后链', ex: ['bb-deadlift', 'pull-up', 'bb-row', 'db-curl', 'band-face-pull'] },
    LEGS: { label: '腿', focus: 'legs', desc: '股四头 · 臀 · 腘绳', ex: ['bb-squat', 'bb-rdl', 'hip-thrust', 'split-squat', 'calf-raise'] },
    U1:   { label: '上A', focus: 'upper', desc: '上肢 · 力量为主', ex: ['bb-bench', 'bb-row', 'bb-ohp', 'pull-up', 'cable-pushdown', 'db-curl'] },
    L1:   { label: '下A', focus: 'legs', desc: '下肢 · 蹲为主', ex: ['bb-squat', 'bb-rdl', 'split-squat', 'calf-raise', 'hanging-leg-raise'] },
    U2:   { label: '上B', focus: 'upper', desc: '上肢 · 容量为主', ex: ['db-bench', 'lat-pulldown', 'db-shoulder-press', 'cable-row', 'band-face-pull', 'db-curl'] },
    L2:   { label: '下B', focus: 'legs', desc: '下肢 · 髋铰链为主', ex: ['bb-deadlift', 'hip-thrust', 'goblet-squat', 'calf-raise', 'plank'] },
    UP:   { label: '上肢', focus: 'upper', desc: '上肢 · 推拉平衡', ex: ['db-bench', 'cable-row', 'db-shoulder-press', 'db-curl', 'band-face-pull'] },
    LOW:  { label: '下肢', focus: 'legs', desc: '下肢 · 蹲+髋', ex: ['bb-squat', 'bb-rdl', 'hip-thrust', 'calf-raise', 'hanging-leg-raise'] },
    A:    { label: '全身A', focus: 'full', desc: '全身 · 蹲+推', ex: ['bb-squat', 'bb-bench', 'bb-row', 'calf-raise', 'plank'] },
    B:    { label: '全身B', focus: 'full', desc: '全身 · 髋+拉', ex: ['bb-deadlift', 'bb-ohp', 'pull-up', 'hip-thrust', 'hanging-leg-raise'] }
  };
  function splitFor(n) {
    if (n <= 2) return { name: '全身训练 (Full Body)', keys: ['A', 'B'] };
    if (n === 3) return { name: '推拉腿 (PPL)', keys: ['PUSH', 'PULL', 'LEGS'] };
    if (n === 4) return { name: '上下肢分化 (Upper/Lower)', keys: ['U1', 'L1', 'U2', 'L2'] };
    if (n === 5) return { name: '推拉腿 + 上下肢 (5天)', keys: ['PUSH', 'PULL', 'LEGS', 'UP', 'LOW'] };
    return { name: '推拉腿 ×2 (6天)', keys: ['PUSH', 'PULL', 'LEGS', 'PUSH', 'PULL', 'LEGS'] };
  }

  /* ---------- 处方角色 ---------- */
  const MAINS = ['bb-squat', 'bb-bench', 'bb-deadlift', 'bb-ohp'];
  const ISOLATION = ['db-curl', 'cable-pushdown', 'band-face-pull', 'calf-raise', 'band-pull-apart'];
  const CORE = ['plank', 'hanging-leg-raise', 'dead-bug', 'wall-sit'];
  const POWER = ['kb-swing', 'pogo-jump'];
  function roleOf(id) {
    if (MAINS.includes(id)) return 'main';
    if (ISOLATION.includes(id)) return 'iso';
    if (CORE.includes(id)) return 'core';
    if (POWER.includes(id)) return 'power';
    return 'sec';
  }
  function rxForRole(role, track, expIdx) {
    const heavy = track === 'strength' || track === 'sport';
    let rx;
    if (role === 'main') {
      rx = heavy
        ? { 1: { s: 4, r: '6–8', rpe: 7, rest: 180 }, 2: { s: 5, r: '4–6', rpe: 8, rest: 210 }, 3: { s: 5, r: '3–5', rpe: 8.5, rest: 240 } }
        : { 1: { s: 4, r: '8–12', rpe: 7, rest: 120 }, 2: { s: 4, r: '6–10', rpe: 8, rest: 150 }, 3: { s: 4, r: '8–12', rpe: 8, rest: 120 } };
    } else if (role === 'sec') {
      rx = { 1: { s: 3, r: '8–12', rpe: 7, rest: 90 }, 2: { s: 3, r: '8–10', rpe: 7.5, rest: 120 }, 3: { s: 3, r: '10–12', rpe: 8, rest: 90 } };
    } else if (role === 'iso') {
      rx = { 1: { s: 3, r: '12–15', rpe: 7, rest: 60 }, 2: { s: 3, r: '12–15', rpe: 8, rest: 60 }, 3: { s: 3, r: '15–20', rpe: 8, rest: 45 } };
    } else if (role === 'core') {
      rx = { 1: { s: 3, r: '10–15', rpe: 7, rest: 60 }, 2: { s: 3, r: '12–15', rpe: 7.5, rest: 60 }, 3: { s: 3, r: '15–20', rpe: 8, rest: 60 } };
    } else {
      rx = { 1: { s: 3, r: '10', rpe: 6, rest: 90 }, 2: { s: 4, r: '8', rpe: 7, rest: 90 }, 3: { s: 5, r: '6(爆发)', rpe: 8, rest: 120 } };
    }
    const adj = expIdx === 0 ? 1 : expIdx === 1 ? 0.5 : 0;
    for (const p of [1, 2, 3]) rx[p] = Object.assign({}, rx[p], { rpe: Math.max(5, rx[p].rpe - adj) });
    return rx;
  }

  /* ---------- 1RM 估算 ---------- */
  function estRM(id, q, expIdx) {
    const w = q.weight;
    const f = { 'bb-squat': 1.0 + 0.25 * expIdx, 'bb-bench': 0.7 + 0.2 * expIdx, 'bb-deadlift': 1.2 + 0.3 * expIdx, 'bb-ohp': 0.45 + 0.12 * expIdx }[id] || 1;
    return Math.round(w * f / 2.5) * 2.5;
  }
  const PCT = {
    strength: { 1: 0.72, 2: 0.80, 3: 0.87 },
    sport: { 1: 0.70, 2: 0.78, 3: 0.85 },
    hypertrophy: { 1: 0.67, 2: 0.73, 3: 0.76 },
    fatloss: { 1: 0.65, 2: 0.72, 3: 0.75 }
  };
  const round25 = v => Math.round(v / 2.5) * 2.5;

  /* ---------- 排期：腿日优先、间隔最大化、禁排日硬约束、避免三连练 ---------- */
  const dist = (a, b) => { const d = Math.abs(a - b); return Math.min(d, 7 - d); };
  /* 候选日 d 是否会与已排日构成「三连练」（含跨周首尾相接） */
  function makesTriple(d, used) {
    const has = x => used.includes((x + 7) % 7);
    return (has(d - 1) && has(d - 2)) || (has(d + 1) && has(d + 2)) || (has(d - 1) && has(d + 1));
  }
  function schedule(keys, q) {
    const sportDays = q.sport !== 'none' ? q.sportDays : [];
    const blocked = q.blocked || [];
    /* 硬约束：禁排日与专项日绝不排力量课。可用天数不足时宁可减少课次，也不塞进禁排日。 */
    const avail = [0, 1, 2, 3, 4, 5, 6].filter(d => !blocked.includes(d) && !sportDays.includes(d));
    let conflict = false;
    let useKeys = keys;
    if (avail.length < keys.length) { useKeys = keys.slice(0, avail.length); conflict = true; }
    const uniq = [...new Set(useKeys)];
    const legKeys = uniq.filter(k => TEMPLATES[k].focus === 'legs' || TEMPLATES[k].focus === 'full');
    const otherKeys = uniq.filter(k => !legKeys.includes(k));
    const placed = {};
    const used = [];
    const place = (k, peers) => {
      let best = null, bestScore = -Infinity;
      for (const d of avail) {
        if (used.includes(d)) continue;
        let score = peers.length ? Math.min(...peers.map(p => dist(d, placed[p]))) : 7;
        if (makesTriple(d, used)) score -= 10; /* 强烈避免三连练 */
        if (score > bestScore) { bestScore = score; best = d; }
      }
      if (best == null) best = avail.find(d => !used.includes(d));
      if (best == null) return; /* 无可用日：放弃该课次 */
      placed[k] = best; used.push(best);
    };
    legKeys.forEach(k => place(k, legKeys.filter(x => x !== k && placed[x] != null)));
    otherKeys.forEach(k => place(k, Object.keys(placed)));
    const weekMap = {};
    for (let d = 0; d < 7; d++) {
      const k = Object.keys(placed).find(k => placed[k] === d);
      weekMap[d] = k || (sportDays.includes(d) ? 'SP' : 'R');
    }
    /* 6天分化复用key时，把第二次出现排到剩余空位（同样避开禁排日/专项日） */
    if (useKeys.length > uniq.length) {
      const extra = useKeys.slice(uniq.length);
      const free = [0, 1, 2, 3, 4, 5, 6].filter(d => weekMap[d] === 'R' && !blocked.includes(d) && !sportDays.includes(d));
      extra.forEach((k, i) => { if (free[i] != null) weekMap[free[i]] = k; });
    }
    return { weekMap, conflict };
  }

  /* ---------- 伤病周：自定义计划的免握力转换 ----------
   * 患处免负重/免抓握：需抓握或上肢承重的动作撤下，下肢/核心动作保留并强制徒手。
   * GRIP_FREE = 无需抓握即可完成的动作；GRIP_SUB = 需抓握动作的下肢/核心替代。
   */
  const GRIP_FREE = new Set(['split-squat', 'glute-bridge', 'calf-raise', 'lateral-lunge', 'step-up',
    'pogo-jump', 'plank', 'dead-bug', 'wall-sit', 'foam-roll-quad']);
  const GRIP_SUB = {
    'bb-squat': 'wall-sit', 'goblet-squat': 'wall-sit', 'bb-rdl': 'glute-bridge', 'db-rdl': 'glute-bridge',
    'bb-deadlift': 'glute-bridge', 'hip-thrust': 'glute-bridge', 'kb-swing': 'glute-bridge',
    'farmer-carry': 'plank', 'hanging-leg-raise': 'dead-bug',
    'bb-bench': null, 'db-bench': null, 'bb-ohp': null, 'db-shoulder-press': null, 'push-up': null,
    'pull-up': null, 'bb-row': null, 'cable-row': null, 'db-row': null, 'lat-pulldown': null,
    'db-curl': null, 'cable-pushdown': null, 'dip': null, 'band-face-pull': null, 'band-pull-apart': null
  };
  const INJURY_BW = ['split-squat', 'calf-raise', 'step-up', 'lateral-lunge', 'glute-bridge', 'goblet-squat'];
  function injurySession(sess) {
    if (!sess || !sess.gym) return sess;
    const out = [];
    for (const id of sess.ex) {
      if (GRIP_FREE.has(id)) { out.push(id); continue; }
      const sub = GRIP_SUB[id];
      if (sub) out.push(sub);
    }
    for (const filler of ['dead-bug', 'plank', 'glute-bridge']) if (!out.includes(filler)) out.push(filler);
    const ex = [...new Set(out)].slice(0, 7);
    return Object.assign({}, sess, {
      ex,
      title: sess.title + ' · 伤病周',
      extraGear: ['瑜伽垫', '短环形弹力带'],
      note: '热身6分钟：原地踏步3分钟 → 动态拉伸 → 徒手深蹲2×10（不持重物）',
      cooldown: [
        { t: '补营养', d: '练后30–60分钟内 · 蛋白质+碳水' },
        { t: '泡沫轴放松', d: '今天练到的肌群各60–90秒 · 肘撑滚动，避免牵动患处', ex: 'foam-roll-quad' },
        { t: '静态拉伸', d: '今天练到的肌群各30秒×2 · 患处不发力' },
        { t: '患处休息', d: '避免刺激患处，不确定时暂停训练并咨询专业人员' },
        { t: '记录 + 睡眠', d: '勾选完成并逐组记录 · 今晚睡够7–9小时' }
      ],
      tips: '<b>伤病周 · 减少抓握负荷</b>。此模板以徒手下肢和核心为主，不能根据伤情判断适用性。跳过会牵动患处的动作，必要时改为休息。'
    });
  }

  /* ---------- 饮食计算 ---------- */
  function dietFor(q) {
    const bmr = q.sex === 'f' ? 10 * q.weight + 6.25 * q.height - 5 * q.age - 161 : 10 * q.weight + 6.25 * q.height - 5 * q.age + 5;
    const act = Math.min(1.9, 1.35 + q.days * 0.06 + (q.sport !== 'none' ? q.sportDays.length * 0.06 : 0));
    const tdee = Math.round(bmr * act);
    const track = TRACK_OF[q.primary] || 'hypertrophy';
    let lo, hi, bwGoal, pPerKg;
    if (track === 'fatloss') { lo = tdee - 500; hi = tdee - 350; bwGoal = '每周 −0.3~0.5kg'; pPerKg = 2.2; }
    else if (track === 'hypertrophy') { lo = tdee + 200; hi = tdee + 350; bwGoal = '每周 +0.15~0.3kg'; pPerKg = 2.0; }
    else { lo = tdee - 50; hi = tdee + 150; bwGoal = '基本持平（±0.2kg/周）'; pPerKg = 1.9; }
    const p = Math.round(q.weight * pPerKg);
    const f = Math.round(q.weight * 0.9);
    const c = Math.round(((lo + hi) / 2 - p * 4 - f * 9) / 4);
    const eatTips = {
      canteen: '食堂口诀：每餐先找肉（大荤一份），再找蛋和豆，主食按训练量加减，蔬菜占半盘。',
      takeout: '外卖优先选轻食/烤肉饭/麻辣烫（多菜多蛋白少油），避开油炸和重酱；蛋白质不够用蛋白粉补。',
      cook: '自己做饭最可控：每餐一掌心蛋白质（鸡胸/牛肉/鱼/蛋/豆腐）+ 一拳头主食 + 两拳头蔬菜。',
      mix: '混合饮食：外食日盯住蛋白质总量，回家日补蔬菜和优质脂肪；蛋白粉用来补差额。'
    }[q.eat] || '';
    const supp = [];
    if (q.supp.includes('whey')) supp.push('蛋白粉：练后一勺补差额，每天蛋白质吃够了可以不喝。');
    else supp.push('可选乳清蛋白：每100g蛋白质≥70g才合格，用来补每日蛋白差额。');
    if (q.supp.includes('creatine')) supp.push('肌酸一水合物每天3–5g，力量与爆发有实打实帮助，体重先+1kg水分属正常。');
    else supp.push('可选肌酸一水合物每天3–5g，学生/上班族性价比最高的力量补剂。');
    return { kcal: [lo, hi], tdee, p, c: Math.max(100, c), f, pPerKg, bwGoal, eatTips, supp, track };
  }

  /* ---------- 主生成器 ---------- */
  function generate(q) {
    const expIdx = EXP_IDX[q.years] != null ? EXP_IDX[q.years] : 2;
    const track = TRACK_OF[q.primary] || 'hypertrophy';
    const n = Math.max(2, Math.min(6, q.days));
    const split = splitFor(n);
    const maxEx = q.minutes <= 45 ? 5 : q.minutes <= 60 ? 6 : 7;

    /* 组装课程 */
    const sessions = {};
    const rx = {};
    const loads = {};
    const usedIds = new Set();
    const uniqKeys = [...new Set(split.keys)];
    for (const k of uniqKeys) {
      const t = TEMPLATES[k];
      let ex = t.ex.map(id => pick(id, q));
      if (track === 'sport' && (t.focus === 'legs' || t.focus === 'full')) ex = ['pogo-jump', 'kb-swing', ...ex];
      ex = [...new Set(ex)].slice(0, maxEx);
      ex.forEach(id => {
        usedIds.add(id);
        if (!rx[id]) rx[id] = rxForRole(roleOf(id), track, expIdx);
        if (id === 'plank' || id === 'wall-sit') for (const p of [1, 2, 3]) rx[id][p].r = p === 1 ? '30–45秒' : p === 2 ? '45–60秒' : '60秒';
      });
      const injTip = q.inj.includes('knee') ? ' 膝盖信号优先：任何动作出现≥3/10疼痛即减幅度/减重30%，改等长（靠墙静蹲）。'
        : q.inj.includes('shoulder') ? ' 肩部信号优先：推举/卧推出现刺痛立即停，改中立握哑铃或器械，面拉每次必做。'
        : q.inj.includes('back') ? ' 腰背信号优先：硬拉/划船保持腹内压，疲劳时改胸部支撑动作，任何放射痛立即停并就医。' : '';
      sessions[k] = {
        title: `${t.label} · ${t.desc}`, badge: `${t.label} · 动作示范`, gym: true, focus: t.focus,
        note: '热身5–8分钟：有氧3分钟 → 动态拉伸 → 目标肌群轻重量2组递增',
        ex, extraGear: ['有氧器械(热身)', '弹力带(热身激活)'],
        tips: `<b>今日重点：</b>${t.focus === 'legs' || t.focus === 'full' ? '下肢日：主项放最前、神经最新鲜时做；组间休息给足，动作质量>重量。' : t.focus === 'upper' ? '上肢日：推拉配对做省时间且肩更舒服；主项按RPE留余量，副项追求泵感与控制。' : '全身日：复合动作优先，每个动作模式都练到。'}${track === 'fatloss' ? ' 减脂期：力量训练保持强度保住肌肉，课后可加10分钟低强度有氧。' : ''}${injTip}`
      };
    }
    /* 主项负荷 */
    const mainInPlan = MAINS.filter(id => usedIds.has(id));
    for (const id of mainInPlan) {
      const key = { 'bb-squat': 'squat', 'bb-bench': 'bench', 'bb-deadlift': 'deadlift', 'bb-ohp': 'ohp' }[id];
      const input = q.lifts[key];
      const rm = input > 0 ? input : estRM(id, q, expIdx);
      loads[id] = { rm, est: !(input > 0), pct: PCT[track] };
    }
    /* 排期 */
    const { weekMap, conflict } = schedule(split.keys, q);
    sessions.R = { title: '休息日', gym: false, ex: [], tips: '<b>休息也是训练的一部分：</b>肌肉在休息时生长。睡够、吃够蛋白质、散散步。可以记录体重和主项重量看趋势。' };
    const sportName = { basketball: '篮球', football: '足球', running: '跑步', cycling: '骑行', other: '专项运动' }[q.sport] || '专项';
    sessions.SP = {
      title: `${sportName}训练日`, gym: false, ex: [],
      tips: `<b>${sportName}日建议：</b>① 训练前8–10分钟动态热身，冷启动直接上强度是伤病最大来源。② 力量训练日为专项让路：${sportName}强度大的次日，下肢课减量或顺延。③ 训练后正常吃饭，主食别省。④ 关节出现肿胀/持续疼痛→先休息评估，必要时就医。`
    };
    const dayLabel = {};
    uniqKeys.forEach(k => dayLabel[k] = TEMPLATES[k].label);
    dayLabel.R = 'Rest'; dayLabel.SP = sportName;
    const lowerKeys = uniqKeys.filter(k => ['legs', 'full'].includes(TEMPLATES[k].focus));

    /* 阶段 */
    const phaseDesc = {
      strength: [
        ['主项 4×6–8 · RPE 7', '副项 3×8–12', '组间休息 2–3 分钟', '打磨动作模式、积累容量', '第4周减量（组数−1，RPE−2）'],
        ['主项 5×4–6 · RPE 8', '副项保持 8–10 次', '组间休息 3–4 分钟', '每周主项争取 +2.5kg', '第8周减量'],
        ['主项 5×3–5 · RPE 8.5（不磨次）', '副项降量保强度', '第12周测 1RM / 5RM', '测试后回到第1阶段加重循环']
      ],
      hypertrophy: [
        ['主项 4×8–12 · RPE 7', '副项/孤立 3×12–15', '组间休息 60–120 秒', '控制离心、追求目标肌发力', '第4周减量'],
        ['主项 4×6–10 · RPE 8', '孤立动作 12–15 次', '渐进超负荷：次数或重量每周+1', '第8周减量'],
        ['主项 4×8–12 · RPE 8', '可加递减组/暂停组', '第12周测主项力量+围度/体重', '之后换动作变体继续循环']
      ],
      fatloss: [
        ['保持力量强度保住肌肉', '主项 4×8–12 · RPE 7', '热量缺口 350–500 kcal', '蛋白质 2.2g/kg', '第4周减量'],
        ['主项 4×6–10 · RPE 8', '课后可加10分钟低强度有氧', '每周体重 −0.3~0.5kg', '第8周减量'],
        ['力量不降就是成功', '第12周对比力量/体重/围度', '缺口过大掉力量→回调热量']
      ],
      sport: [
        ['主项 4×6–8 · RPE 7', '爆发动作放训练开头', '力量是爆发的地基', '第4周减量'],
        ['主项 5×4–6 · RPE 8', '摆荡/跳跃类提速', '专项日前一天不做下肢大重量', '第8周减量'],
        ['主项 5×3–5 · RPE 8.5', '力量→爆发转化', '第12周测主项+专项指标', '赛季中降量保强度']
      ]
    }[track];
    const phases = {
      1: { name: '第1阶段 · 容量积累', weeks: '1–4周', desc: phaseDesc[0], goal: track === 'fatloss' ? '目标：建立缺口节奏，力量不掉' : '目标：动作质量+容量基础，主项重量稳定爬升' },
      2: { name: '第2阶段 · 强度提升', weeks: '5–8周', desc: phaseDesc[1], goal: track === 'hypertrophy' ? '目标：主项重量 +5–10%，围度上涨' : '目标：主项 1RM +5–10%' },
      3: { name: '第3阶段 · 峰值/转化', weeks: '9–12周', desc: phaseDesc[2], goal: '目标：第12周测试，验收12周成果' }
    };

    /* 目标 */
    const goals = [];
    const gain = track === 'strength' || track === 'sport' ? 0.08 : 0.05;
    for (const id of mainInPlan) {
      const L = loads[id];
      goals.push({ label: EX[id].name + (L.est ? '（估算1RM）' : ' 1RM'), target: `${L.rm} → ${round25(L.rm * (1 + gain))}kg`, note: `12周 +${Math.round(gain * 100)}%` });
    }
    if (track === 'hypertrophy') goals.push({ label: '体重', target: `${q.weight} → ${(q.weight + 2).toFixed(1)}kg`, note: '12周 +1.5~2.5kg，慢增少长脂' });
    if (track === 'fatloss') goals.push({ label: '体重', target: `${q.weight} → ${(q.weight - 4.5).toFixed(1)}kg`, note: '12周 −3~5kg，力量保持' });
    if (usedIds.has('pull-up')) goals.push({
      label: '引体向上',
      target: q.pullups == null ? '先记录当前次数' : `${q.pullups} → ${q.pullups + 4}个`,
      note: '自重次数 +3~5'
    });
    if (!mainInPlan.length) {
      goals.push({ label: '主项力量（替代动作）', target: '每周渐进超负荷', note: '次数或重量每周+1，RPE留2次余量' });
      if (track === 'hypertrophy') goals.push({ label: '体重', target: `${q.weight} → ${(q.weight + 2).toFixed(1)}kg`, note: '12周 +1.5~2.5kg' });
      if (track === 'fatloss') goals.push({ label: '体重', target: `${q.weight} → ${(q.weight - 4.5).toFixed(1)}kg`, note: '12周 −3~5kg，力量保持' });
    }
    if (q.sport !== 'none') goals.push({ label: sportName + '表现', target: '力量转化到场上', note: '启动/对抗/弹跳随力量提升，专项日保持技术训练' });

    /* 注意事项 */
    const notes = [];
    if (conflict) notes.push('⚠ 可用天数不足：为避开禁排日与专项日，已自动减少力量课天数（绝不排进禁排日）。建议在问卷中下调每周训练天数，或调整不可用日。');
    if (q.inj.includes('knee')) notes.push('膝盖限制：深蹲类已替换为膝友好动作，跳跃类谨慎；疼痛红绿灯规则高于一切计划。');
    if (q.inj.includes('shoulder')) notes.push('肩部限制：杠铃推举/双杠已替换为哑铃/绳索动作，每次训练保留面拉保养肩后侧。');
    if (q.inj.includes('back')) notes.push('腰背限制：硬拉/俯身划船已替换为支撑类动作，核心抗伸展训练每次必做。');
    if (q.gym === 'home') notes.push('家庭器械模式：全部动作已适配哑铃/自重/弹力带，无需杠铃。');
    if (q.gym === 'basic') notes.push('基础健身房模式：以哑铃+固定器械为主，不依赖深蹲架/卧推架。');
    if (q.sport !== 'none') notes.push(`${sportName}日不排力量课；下肢课与高强度专项日之间尽量隔48小时，系统会在换日时自动检查。`);
    notes.push('所有主项重量为按1RM百分比的起始建议，实际以RPE为准：留2次余量就对了。');

    const testItems = mainInPlan.map(id => ({ k: id, label: EX[id].name + ' 1RM (kg)' }));
    if (!testItems.length) testItems.push({ k: 'topset', label: '主项工作组最大重量 (kg)' });
    testItems.push({ k: 'bw', label: '体重 (kg)' });
    if (usedIds.has('pull-up')) testItems.push({ k: 'pullups', label: '引体向上最大次数' });

    return {
      v: 1, q, splitName: split.name, weeks: 12,
      sessions, weekMap, dayLabel, lowerKeys,
      mainLifts: mainInPlan.length ? mainInPlan : [...usedIds].slice(0, 4),
      testItems, loads, rx, phases,
      deload: [4, 8], testWeek: 12,
      goals, notes, diet: dietFor(q),
      track, expIdx
    };
  }

  /* ---------- 运行时计划对象（与 PLAN 同接口） ---------- */
  function buildPlan(pd) {
    const phaseOfWeek = w => w <= 4 ? 1 : w <= 8 ? 2 : 3;
    const isDeload = w => pd.deload.includes(w);
    function rxFor(id, week) {
      const w = Math.min(pd.weeks, Math.max(1, week));
      const ph = phaseOfWeek(w);
      const table = pd.rx[id];
      const base = table ? table[ph] : { s: 3, r: '8–12', rpe: 7, rest: 90 };
      const rx = Object.assign({}, base);
      if (isDeload(w)) { rx.s = Math.max(2, rx.s - 1); rx.rpe = Math.max(4, rx.rpe - 2); rx.deload = true; }
      if (w === pd.testWeek && pd.mainLifts.includes(id)) rx.test = true;
      const L = pd.loads[id];
      if (L) rx.w = round25(L.rm * L.pct[ph]);
      rx.phase = ph;
      return rx;
    }
    return {
      PHASES: pd.phases, SESSIONS: pd.sessions, WEEK_MAP: pd.weekMap, DAY_LABEL: pd.dayLabel,
      DOW, lowerKeys: pd.lowerKeys, mainLifts: pd.mainLifts, meta: pd,
      phaseOfWeek, isDeload, rxFor,
      rxText(rx) { let t = `${rx.s}组 × ${rx.r}`; if (rx.rpe) t += ` · RPE ${rx.rpe}`; if (rx.rest) t += ` · 歇${rx.rest >= 60 ? (rx.rest / 60) + 'min' : rx.rest + 's'}`; return t; }
    };
  }

  /* ---------- 1RM 自动校准 ----------
   * Epley: 1RM = w × (1 + r/30)，其中 r 取「实际能完成的次数」= 记录次数 + RPE 余量。
   * RPE→RIR: rir = 10 − rpe（RPE8 = 还能做2次）。缺 RPE 时保守按 1 次余量。
   * 可靠性护栏：只对外部负重为主的动作取样；次数>12 或 RPE<7 的组太轻/太远，不取样。
   * 平滑：新值 = 旧值×0.7 + 本次估算×0.3，且单次变动夹在 ±10%，防止一组异常把计划带偏。
   */
  const RM_OK = new Set([
    'bb-squat', 'bb-bench', 'bb-deadlift', 'bb-rdl', 'bb-row', 'bb-ohp',
    'goblet-squat', 'db-rdl', 'db-bench', 'db-shoulder-press', 'lat-pulldown',
    'cable-row', 'cable-pushdown', 'db-curl', 'db-row', 'hip-thrust',
    'glute-bridge', 'split-squat', 'calf-raise'
  ]);
  const RIR_OF = rpe => (rpe ? Math.max(0, Math.min(5, 10 - rpe)) : 1);
  function estimate1RM(w, r, rpe) {
    if (!(w > 0) || !(r >= 1) || r > 12) return null;
    if (rpe && rpe < 7) return null;
    const rEff = Math.min(12, r + RIR_OF(rpe));
    return w * (1 + rEff / 30);
  }
  /* 返回本次校准发生的变动，供 UI 提示 */
  function calibrate(store) {
    if (!store) return [];
    if (!store.rm) store.rm = {};
    if (!store.rmLock) store.rmLock = {};
    const logs = store.logs || [];
    const out = [], seen = new Set();
    for (const l of logs) { /* logs 为新→旧 */
      const id = l.id;
      if (seen.has(id)) continue;
      seen.add(id); /* 每个动作只看最近一次训练，避免用陈旧数据反推 */
      if (!RM_OK.has(id) || l.pain || store.rmLock[id]) continue;
      const sets = (l.sets && l.sets.length) ? l.sets : [{ w: l.w, r: l.r, rpe: l.rpe }];
      let best = null;
      for (const s of sets) {
        const e = estimate1RM(s.w, s.r, s.rpe);
        if (e && (!best || e > best.e)) best = { e, w: s.w, r: s.r, rpe: s.rpe };
      }
      if (!best) continue;
      const sig = `${l.d}|${best.w}|${best.r}|${best.rpe}`;
      const prev = store.rm[id];
      if (prev && prev.sig === sig) continue; /* 同一条记录不重复平滑 */
      const est = round25(best.e);
      let v;
      if (!prev || !(prev.v > 0)) v = est;
      else v = round25(Math.max(prev.v * 0.9, Math.min(prev.v * 1.1, prev.v * 0.7 + est * 0.3)));
      if (!(v > 0)) continue;
      store.rm[id] = {
        v, n: (prev && prev.n ? prev.n : 0) + 1, at: l.d, sig,
        w: best.w, r: best.r, rpe: best.rpe, est
      };
      out.push({ id, v, prev: prev && prev.v ? prev.v : null, est });
    }
    return out;
  }
  /* 校准值 → 当前阶段工作重量；自定义计划用自己的百分比表，内置计划按增肌表 */
  function rmWeight(PL, id, rm, phase) {
    const L = PL && PL.meta && PL.meta.loads && PL.meta.loads[id];
    const pct = (L && L.pct) || PCT.hypertrophy;
    const p = pct[phase] || pct[1];
    return p ? round25(rm * p) : 0;
  }

  /* ---------- 记录驱动的动态建议 ---------- */
  /* 日期一律按「本地零点」解析：new Date('YYYY-MM-DD') 会被当成 UTC，
   * 在东八区以外的时区会让 daysAgo / 近7天统计整体偏一天。 */
  const dLocal = s => { const a = String(s).split('-').map(Number); return new Date(a[0], (a[1] || 1) - 1, a[2] || 1); };
  const isoOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dayDiff = (a, b) => Math.round((dLocal(a) - dLocal(b)) / 86400000);

  function parseReps(r) {
    const m = String(r).match(/(\d+)[–\-~](\d+)/);
    if (m) return [+m[1], +m[2]];
    const s = String(r).match(/(\d+)/);
    return s ? [+s[1], +s[1]] : null;
  }
  function stepOf(id) { return id.startsWith('bb-') ? 2.5 : (id.startsWith('cable-') || id === 'lat-pulldown') ? 5 : 2; }

  // days 已按日期降序、同日合并。只比较同负重、同组数、同单位的完整训练。
  function progression(days, rx, unit, paused = false) {
    const note = (kind, text) => ({ kind, text });
    const last = days[0];
    if (!last) return note('empty', '尚无可分析的正式组。');
    if (last.pain) return note('pain', '最近一次标记了不适，暂停进阶提示。');
    if (paused || rx?.deload) return note('paused', '伤病周或减量期暂停进阶提示。');
    const range = rx && parseReps(rx.r);
    if (!range || !unit.startsWith('次') || !(rx.s > 0)) return note('other', '按记录单位追踪成绩，不推算加重。');
    const [lo, hi] = range;
    const weight = last.sets[0]?.w ?? 0;
    const comparable = [];
    for (const day of days.slice(0, 4)) {
      if (day.pain || dayDiff(last.date, day.date) > 42 || day.sets.length !== rx.s ||
          !day.sets.every(s => (s.unit || unit) === unit && (s.w ?? 0) === weight)) break;
      const reps = day.sets.map(s => s.r);
      const rated = day.sets.every(s => s.rpe > 0 && s.rpe <= 10);
      comparable.push({ date: day.date, total: reps.reduce((a,b) => a+b, 0),
        min: Math.min(...reps), best: Math.max(...reps), effort: rated ? Math.max(...day.sets.map(s => s.rpe)) : null });
    }
    if (!comparable.length) return note('partial', '当前目标为 ' + rx.s + ' 组。组数或负重不同，暂不建议加重。');
    const [current, prior] = comparable;
    if (current.min < lo || last.sets.some(s => s.rpe >= 9.5)) return note('down', '有组未达到目标下限或 RPE ≥ 9.5，先复核负重和完成质量。');
    if (prior && dayDiff(current.date, prior.date) <= 21 && comparable.slice(0, 2).every(d =>
        d.min >= hi && d.effort !== null && d.effort <= 7)) {
      return note(weight > 0 ? 'up' : 'goal', '连续两次每次 ' + rx.s + ' 组均达到 ' + hi + ' ' + unit +
        '，最高 RPE ≤ 7。' + (weight > 0 ? '可考虑下一档重量，仍需手动确认。' : '已达到徒手目标。'));
    }
    if (comparable.length === 4 && dayDiff(current.date, comparable[3].date) >= 14 &&
        comparable.every(d => d.effort !== null && d.total === current.total &&
          d.best === current.best && d.effort >= comparable[3].effort)) {
      return note('plateau', '疑似平台期 · ' + comparable[3].date + ' 至 ' + current.date +
        '，连续 4 次同重量 ' + weight + ' kg、每次 ' + rx.s + ' 组共 ' + current.total + ' ' + unit +
        '，最高 RPE 未低于首次。检查动作标准和休息间隔，暂不加重。');
    }
    if (current.effort === null) return note('missing', '补齐各组 RPE 后再判断是否适合加重。');
    const change = prior ? '同重量总量较前次' + (current.total === prior.total ? '持平' :
      (current.total > prior.total ? '增加 ' : '减少 ') + Math.abs(current.total - prior.total) + ' ' + unit) + '。' : '';
    return note('hold', change + (current.min < hi ? '先保持重量，逐组向 ' + hi + ' ' + unit + ' 靠近。'
      : '保持当前重量，等待两次完整达标的记录。'));
  }

  function suggestions(PL, store, week, selDate, items) {
    const out = [];
    const logs = (store.logs || []).filter(l => l.d <= selDate);
    /* 兼容逐组日志(sets)与旧版单组日志，取最大重量组为顶组 */
    const topOf = l => (l.sets && l.sets.length)
      ? l.sets.reduce((a, b) => (b.w > a.w || (b.w === a.w && b.r > a.r)) ? b : a)
      : { w: l.w, r: l.r, rpe: l.rpe };
    const sess = PL.SESSIONS[store.ov[selDate] || PL.WEEK_MAP[dLocal(selDate).getDay()]];
    const history = TrainingTools.exerciseHistory(logs, rec => rec.sets || [rec]);
    for (const item of items || (sess?.ex || []).map(id => ({ id }))) {
      const id = item.id;
      const days = history.get(id);
      if (!days?.length || dayDiff(selDate, days[0].date) > 21) continue;
      const last = days[0];
      const rx = item.rx ? { ...item.rx, s: item.sets } : PL.rxFor(id, week);
      if (last.pain) {
        const painful = logs.find(l => l.id === id && l.d === last.date && l.pain);
        const site = PAIN_SITES[painful?.painAt] ? painful.painAt : null;
        const { alt, matched } = subFor(id, site);
        const siteTxt = site ? PAIN_SITES[site] : '不适';
        const altTxt = alt
          ? (matched ? `建议换成${EX[alt].name}` : `该部位没有专门替代，可退到更低负荷的${EX[alt].name}`)
          : '暂无合适的替代动作，建议本次跳过';
        out.push({
          kind: 'swap', id, site, alt,
          text: `${EX[id].name}：上次记录${siteTxt}疼痛。${PAIN_ADVICE[site || 'other']}，${altTxt}；疼痛超过 3/10 或持续不退先停练评估。`
        });
        continue;
      }
      if (/秒|分钟|米/.test(rx.r) || rx.bw || last.date === selDate) continue;
      const unit = String(rx.r).includes('/侧') ? '次/侧' : '次';
      const result = progression(days, rx, unit, store.forceDeload === week);
      const weight = last.sets[0]?.w;
      const override = store.wov?.[id];
      if (['up', 'down'].includes(result.kind) && weight > 0 && (!override || override === weight)) {
        const w = result.kind === 'up' ? weight + stepOf(id) : round25(weight * 0.95);
        if (w > 0 && (result.kind === 'up' || w < weight)) {
          out.push({ kind: result.kind, id, w, text: EX[id].name + ' · ' + result.text + ' 参考 ' + w + ' kg。' });
        }
      } else if (result.kind === 'plateau') out.push({ kind: 'hint', id, text: EX[id].name + ' · ' + result.text });
    }
    /* 完成率与平均RPE → 减量建议 */
    const today = dLocal(selDate);
    let gymTotal = 0, gymDone = 0;
    for (let i = 1; i <= 14; i++) {
      const d = new Date(today); d.setDate(d.getDate() - i);
      const ds = isoOf(d);
      const k = store.ov[ds] || PL.WEEK_MAP[d.getDay()];
      if (PL.SESSIONS[k] && PL.SESSIONS[k].gym) { gymTotal++; if (store.done[ds]) gymDone++; }
    }
    if (gymTotal >= 3 && gymDone / gymTotal < 0.5 && (gymDone > 0 || logs.length > 0)) {
      out.push({ kind: 'deload', text: `近两周力量课完成率 ${gymDone}/${gymTotal}（<50%）。恢复可能不足：建议本周按减量周执行（组数−1、RPE−2），或把频率降一档。` });
    }
    const recentLogs = logs.filter(l => dayDiff(selDate, l.d) <= 7).map(topOf).filter(t => t.rpe);
    if (recentLogs.length >= 4) {
      const avg = recentLogs.reduce((s, t) => s + t.rpe, 0) / recentLogs.length;
      if (avg >= 9) out.push({ kind: 'deload', text: `近7天平均RPE ${avg.toFixed(1)}（≥9），疲劳累积明显：建议提前插入减量周，睡眠和热量先补上。` });
    }
    if (!logs.length) out.push({ kind: 'hint', text: '训练后点动作行的「记录」录入重量/次数/RPE，教练建议会据此自动加重、减量或换动作。' });
    return out;
  }

  return {
    defaultQ, generate, buildPlan, dietFor, progression, suggestions, GOAL_LABEL, WD, SUB, splitFor, TEMPLATES,
    PAIN_SITES, PAIN_ADVICE, subFor, dLocal, isoOf, dayDiff,
    RM_OK, estimate1RM, calibrate, rmWeight, PCT, round25,
    injurySession, INJURY_BW
  };
})();
