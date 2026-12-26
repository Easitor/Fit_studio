'use strict';

const PlanAdvisor = (() => {
  const labels = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const weekday = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
  const injury = text => /受伤|扭伤|拉伤|挫伤|疼痛|手疼|手痛|脚疼|脚痛|关节疼|关节痛|膝盖疼|膝盖痛|腰疼|腰痛|拇指歪|肿胀|骨折|脱臼|麻木|变形|发蓝|训练.*痛|[痛疼][了得]|\binjur(?:y|ed)\b|\bpain\b/i.test(text);
  const urgent = text => /变形|歪了|拇指歪|发蓝|麻木|露骨/.test(text);
  const homeOptions = {
    'goblet-squat': 'bw-squat', 'bb-squat': 'bw-squat', 'db-rdl': 'glute-bridge',
    'bb-rdl': 'glute-bridge', 'bb-deadlift': 'glute-bridge', 'kb-swing': 'glute-bridge',
    'hip-thrust': 'glute-bridge', 'db-bench': 'push-up', 'bb-bench': 'push-up',
    'dip': 'push-up', 'step-up': 'split-squat',
    'band-face-pull': 'band-pull-apart', 'lat-pulldown': 'band-pull-apart',
    'db-row': 'band-pull-apart', 'bb-row': 'band-pull-apart', 'cable-row': 'band-pull-apart'
  };
  const bodyweight = new Set(['bw-squat', 'glute-bridge', 'split-squat', 'calf-raise', 'lateral-lunge', 'pogo-jump',
    'plank', 'dead-bug', 'wall-sit', 'push-up', 'march-in-place', 'hip-flexor-stretch', 'shoulder-circles']);
  const say = (reply, changes = []) => ({ reply, changes });

  function suggest(messages, context, today = context.reference) {
    const user = messages.filter(message => message.role === 'user').slice(-3).map(message => message.content);
    const current = user.at(-1);
    const text = user.join('。');
    const { days, scope, reference } = context;
    const edited = days.filter(day => !day.locked);
    const moving = /换日|调换|改期|挪|移到|改到|推迟|提前/.test(current);
    const dates = user.map(line => line.match(/\d{4}-\d{2}-\d{2}|[这本下]?(?:周|星期)[日天一二三四五六]|今天|明天|后天/g) || []);
    const targets = dates.findLast(list => list.length) || [];
    if (moving && dates.at(-1).length === 1) {
      const previous = dates.slice(0, -1).findLast(list => list.length);
      if (previous) targets.unshift(previous.at(-1));
    }
    const named = targets.map(token => {
      const index = weekday[token.at(-1)];
      if (token.length === 10) return days.find(day => day.date === token);
      const relative = { 今天: 0, 明天: 1, 后天: 2 }[token];
      if (relative === undefined && (scope === 'long' || !/^[这本下]/.test(token))) {
        return days.find(day => day.weekday === index);
      }
      const date = new Date(today + 'T12:00:00Z');
      const offset = relative ?? (index + 6) % 7 - (date.getUTCDay() + 6) % 7 + (token.startsWith('下') ? 7 : 0);
      date.setUTCDate(date.getUTCDate() + offset);
      return days.find(day => day.date === date.toISOString().slice(0, 10));
    });
    const outside = named.some(day => !day);
    const rest = day => ({ target: day.target, session: 'R', exercises: [], title: '', home: false });
    const candidate = named.length ? named.at(-1) : edited.find(day => day.date === reference && day.exercises.length) ||
      edited.find(day => day.date >= reference && day.exercises.length) || edited.find(day => day.exercises.length);
    if (injury(text)) {
      const advice = urgent(text) ? '受伤后出现明显变形、发蓝或麻木，应尽快去急诊评估。先暂停训练。' :
        '先暂停会引发疼痛或负担伤处的训练。若疼痛、肿胀或活动受限持续，请就医评估。';
      if (scope === 'long') return say(advice + ' 可以把范围切到「所选日期所在周」，先安排暂时休息。');
      if (outside || candidate?.locked || !candidate?.exercises.length) return say(advice);
      return say(advice + ' 可以先暂停 ' + candidate.label + ' 的这节训练。', [rest(candidate)]);
    }
    if (outside) return say('目标日期不在所选周内，请先把参考日期调整到目标周。');
    if (moving) {
      const [a, b] = [...new Set(named)];
      if (!a || !b) return say('请告诉我原来是哪天、想改到哪天，例如「把周五训练挪到周日」。');
      if (a.locked || b.locked) return say('其中一天已经过去、有训练记录或安排了球队活动。请选可以调整的日期。');
      if (!a.exercises.length && !b.exercises.length) return say('这两天都没有训练，换日后课表相同。');
      const copy = (from, to) => ({ target: to.target, session: from.session, title: from.title, exercises: from.exercises, home: from.home });
      return say('建议互换 ' + a.label + ' 和 ' + b.label + ' 的安排。', [copy(a, b), copy(b, a)]);
    }
    const home = /没约到|约不到|去不了健身房|宿舍|无器械|没器械|徒手|居家|在家/;
    const place = user.findLast(line => home.test(line) || /健身房/.test(line)) || '';
    const atHome = home.test(place);
    const minutes = Number([...text.matchAll(/(\d{1,3})\s*分钟/g)].at(-1)?.[1] || 0);
    const cancel = /取消|暂停|休息|没时间/.test(current);
    if (!atHome && !minutes && !cancel) return say('你想调整哪天？可以告诉我可用器械、能练多少分钟，或希望把训练换到哪天。');
    if (candidate?.locked || !candidate?.exercises.length) return say('这天没有可调整的训练。请换一个有训练且尚未记录的日期。');
    if (cancel || (minutes && minutes < 10)) return say('建议把 ' + candidate.label + ' 改成休息日。', [rest(candidate)]);
    const equipment = user.findLast(line => /弹力带|无器械|没器械|徒手/.test(line)) || '';
    const band = /(?:有|能用|只有|使用|带了).{0,5}弹力带/.test(equipment) &&
      !/无器械|没器械|(?:没有|不用|没带|无).{0,3}弹力带/.test(equipment);
    const options = minutes && minutes <= 20 ? 2 : minutes && minutes <= 35 ? 3 : 5;
    const used = new Set();
    const exercises = [];
    for (const item of candidate.exercises) {
      const available = bodyweight.has(item.id) || (band && item.id === 'band-pull-apart');
      const id = atHome && !available ? homeOptions[item.id] : item.id;
      if (!id || used.has(id) || (atHome && id === 'band-pull-apart' && !band)) continue;
      used.add(id);
      const replaced = id !== item.id;
      exercises.push({ id, sets: Math.min(item.sets, minutes && minutes <= 25 ? 2 : 3), reps: replaced ? '8–12' : item.reps });
      if (exercises.length >= options) break;
    }
    if (!exercises.length) return say('以你提供的器械条件，我还找不到合适替代。可以告诉我有没有弹力带、哑铃或引体架，或者把当天改成休息。');
    const pulling = atHome && candidate.exercises.some(item => /pulldown|row|pull-up/.test(item.id));
    const reply = '建议精简 ' + candidate.label + ' 的训练。' +
      (pulling ? ' 原有的主要拉类负荷会减少，方便回健身房时再恢复。' : '') +
      (minutes ? ' 时间紧时先完成前面的动作，动作之间留出休息。' : '');
    return { reply, minutes, changes: [{ target: candidate.target, session: candidate.session,
      title: atHome ? '宿舍训练' : '精简训练', exercises, home: atHome || candidate.home }] };
  }

  function validate(changes, context, restOnly) {
    if (!Array.isArray(changes) || changes.length > 7 || (restOnly && context.scope === 'long' && changes.length)) return null;
    const targets = new Set();
    const accepted = [];
    for (const change of changes) {
      if (!change || typeof change.target !== 'string' || typeof change.session !== 'string') return null;
      const day = context.days.find(entry => entry.target === change.target);
      if (!day || day.locked || targets.has(day.target) || !Object.hasOwn(context.sessions, change.session) ||
          !Array.isArray(change.exercises) || change.exercises.length > 12 ||
          ((restOnly || change.session === 'R') && (change.session !== 'R' || change.exercises.length))) return null;
      if (change.session !== 'R' && !change.exercises.length) return null;
      const ids = new Set();
      const exercises = [];
      for (const exercise of change.exercises) {
        if (!exercise || typeof exercise.id !== 'string' || !Object.hasOwn(context.catalog, exercise.id) || ids.has(exercise.id) ||
            !Number.isInteger(exercise.sets) || exercise.sets < 1 || exercise.sets > 6 ||
            typeof exercise.reps !== 'string' || !/^\d{1,3}(?:[–\-~]\d{1,3})?(?:(?:\/侧)|(?:\s?(?:秒|米|步|次|分钟)))?$/.test(exercise.reps)) return null;
        ids.add(exercise.id);
        exercises.push({ id: exercise.id, sets: exercise.sets, reps: exercise.reps });
      }
      targets.add(day.target);
      accepted.push({ target: day.target, session: change.session,
        title: typeof change.title === 'string' ? change.title.trim().slice(0, 35) : '',
        exercises, home: change.home === true });
    }
    const lower = new Set(context.lowerKeys);
    const revised = new Map(accepted.map(change => [change.target, change]));
    const sequence = context.scope === 'long' ? [...context.days, context.days[0]] : context.days;
    const trainsLower = entry => !entry.home && lower.has(entry.session) && entry.exercises.length > 0;
    for (let i = 1; i < sequence.length; i++) {
      const [a, b] = [sequence[i - 1], sequence[i]];
      if (trainsLower(revised.get(a.target) || a) && trainsLower(revised.get(b.target) || b) &&
          !(trainsLower(a) && trainsLower(b))) return null;
    }
    return accepted;
  }
  return { labels, injury, suggest, validate, isBodyweight: id => bodyweight.has(id) };
})();
