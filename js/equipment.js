'use strict';

const Equipment = (() => {
  const mayo = 'https://www.mayoclinic.org/healthy-lifestyle/fitness/multimedia/';
  const items = [
    ['pulldown', '高位下拉机', 'Lat Pulldown', '上肢', '背阔肌、肱二头肌', '头顶有横杆，座位上方有压腿垫。',
      '先插轻配重，再把压腿垫降到贴住大腿的位置。坐直，双脚踩稳，握距略宽于肩。',
      '手肘向下拉，把横杆拉向上胸，再控制横杆回升。',
      '避免往颈后拉，也别用后仰和甩动借力。', ['lat-pulldown'], mayo + 'lat-pull-down/vid-20084683'],
    ['legpress', '坐姿腿举机', 'Seated Leg Press', '下肢', '股四头肌、臀部', '面前是一块大踏板，后面有座椅和靠背。',
      '先确认是插销配重还是挂片滑轨。坐稳后调座椅，使开始时膝盖能屈曲、臀部能贴住靠背。第一次用挂片式请工作人员演示安全挡。',
      '脚掌踩实，膝盖跟着脚尖方向推开踏板，再缓慢屈膝回程。下放到臀部仍贴住、膝盖舒适的位置。',
      '避免膝盖内扣、猛锁膝或下放到骨盆卷起。', [], mayo + 'leg-press/vid-20084684'],
    ['chestpress', '坐姿推胸机', 'Chest Press', '上肢', '胸肌、肱三头肌', '有靠背，两个把手从胸前向外推。',
      '调座高，让把手大致对齐胸部中间。脚踩地、背靠稳，插入轻配重。',
      '缓慢把把手向前推，再按原路回到胸前，手腕保持自然。',
      '肘部留一点弯，不用耸肩或凸腰抢行程。', [], mayo + 'chest-press/vid-20084687'],
    ['row', '坐姿划船器', 'Seated Row / Low Row', '上肢', '背部、肱二头肌', '低位拉索两侧有脚踏板，也可能带胸垫。',
      '脚踏稳、膝微屈。带胸垫的款式调到胸部能贴垫，伸手能轻松够到把手。',
      '以手肘向后带动把手到腰或下胸附近，慢慢放回。',
      '躯干保持稳，避免用身体前后甩动。', ['cable-row'], mayo + 'seated-row/vid-20084688'],
    ['legcurl', '坐姿腿弯举机', 'Seated Leg Curl', '下肢', '大腿后侧', '小腿后面有滚垫，大腿上方通常还有固定垫。',
      '调靠背，让膝关节和器械转轴大致对齐。小腿滚垫放在踝上方，大腿固定垫贴稳。',
      '脚跟向下、向椅子下方收，缓慢回到起点。',
      '臀部留在座椅上，避免砸回配重片。', []],
    ['legextension', '坐姿腿屈伸机', 'Leg Extension', '下肢', '大腿前侧', '小腿前面有一条滚垫。',
      '调靠背，让膝关节与转轴大致对齐，把滚垫放在脚踝上方的小腿前侧。',
      '大腿贴座，缓慢抬起小腿，再缓慢放下。动作幅度以能轻松控制为准。',
      '避免借力弹起或猛伸直膝盖。', []],
    ['cable', '龙门架 / 绳索机', 'Cable Crossover / Functional Trainer', '上肢', '视动作而定', '两侧有可上下移动的滑轮，旁边挂着握把和绳索。',
      '配重落稳后插好销，锁住滑轮高度，检查握把卡扣完全闭合。',
      '初学可以选择高滑轮绳索下压，肘部贴近身体，从屈肘位置平稳下压。',
      '调整滑轮时把手放回，别让配重悬着。', ['cable-pushdown', 'cable-row']],
    ['assisted', '辅助引体机', 'Assisted Pull-up / Gravitron', '上肢', '背阔肌、肱二头肌', '上方有引体握把，下方有可移动的跪垫或脚踏板。',
      '选较多辅助开始。配重越大，通常辅助越多。先踩固定踏板、握稳，再按铭牌说明上活动垫。',
      '手肘向下发力拉起身体，再缓慢下降。结束时扶稳、回到固定踏板。',
      '留意活动垫的回弹，避免松手跳下。', ['pull-up']],
    ['rack', '深蹲架 / 卧推架', 'Power Rack / Squat Rack', '自由重量', '视动作而定', '有带孔立柱、挂钩和可调安全杆。',
      '两侧挂钩调成同高。深蹲时挂钩略低于肩，安全杆略低于最低点。卧推前用空杆测试安全杆能接住杠铃。',
      '先用空杆确认能顺畅取杠、回架，熟悉动作后再加重量。两端上片后锁紧卡扣。',
      '大重量卧推前确认保护措施，有需要请同伴保护。', ['bb-squat', 'bb-bench']],
    ['smith', '史密斯机', 'Smith Machine', '自由重量', '视动作而定', '杠铃固定在两条导轨上，通过转动杠杆挂回。',
      '空杆练习解锁和重新挂稳，先调好两侧安全挡。不同机器的导轨角度和起始重量会变。',
      '确认身体位置和导轨方向适合要做的动作，再慢速试做。',
      '每组结束确认两侧挂钩都卡住。', []],
    ['bike', '固定单车', 'Stationary Bike', '有氧', '下肢、有氧耐力', '有座椅、脚踏板与阻力旋钮或面板。',
      '调座位，腿踩到最低点时膝盖仍略弯。扣好脚带，先把阻力调低。',
      '坐稳，双脚连续转动，逐步加阻力。',
      '避免座位太高导致骨盆左右摆动。', ['cardio-bike']],
    ['erg', '划船机', 'Rowing Ergometer / Rower', '有氧', '下肢、背部、有氧耐力', '有长滑轨、滑动座椅和带绳的拉柄。',
      '绑带跨在前脚掌上方，阻力从容易控制的档位试起。',
      '发力依次是蹬腿、打开髋、拉手。回程先伸手，再折髋，最后屈膝滑回。',
      '避免一开始就用手猛拉，回程别让握柄绕过膝盖。', ['cardio-row']],
    ['treadmill', '跑步机', 'Treadmill', '有氧', '有氧耐力', '有传送带、两边扶手，以及紧急停止按钮。',
      '先认出停止按钮和安全夹。按机器提示夹好安全夹，以低速启动。',
      '先以走路适应节奏，再逐步调速度或坡度。结束先减速到传送带停稳。',
      '避免在高速时跳下，鞋带要绑牢。', []]
  ].map(([id, name, en, group, muscles, look, setup, motion, caution, exercises, video]) =>
    ({ id, name, en, group, muscles, look, setup, motion, caution, exercises, video }));
  const byExercise = id => items.find(item => item.exercises[0] === id) || items.find(item => item.exercises.includes(id));
  const matching = (query, group) => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter(item => (!group || item.group === group) &&
      words.every(word => (item.name + ' ' + item.en + ' ' + item.look + ' ' + item.muscles).toLowerCase().includes(word)));
  };
  return { items, byExercise, matching, basics: 'https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/weight-training/art-20045842' };
})();
