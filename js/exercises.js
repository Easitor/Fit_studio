/* ============================================================
 * exercises.js — 动作库：关键帧姿态 + 教学要点
 * 角度单位：度。0=垂直向下，正值向前(+x)。lean=躯干前倾。
 * rot: 整体旋转(-90=仰卧头朝左, 90=俯卧头朝右)
 * L=远侧肢体, R=近侧肢体
 * ============================================================ */
const F = (t, p) => ({ t, p });

const EX = {
  /* ---------- 下肢 ---------- */
  'goblet-squat': {
    name: '高脚杯深蹲', en: 'Goblet Squat', cat: '下肢', equip: '健身房',
    muscles: ['quad', 'glute', 'core'], props: [{ type: 'goblet' }], duration: 3.2, thumbT: 0.5,
    cues: [
      '哑铃竖抱在胸前，肘尖朝下，全程贴住胸口',
      '脚尖外展约15–30°，下蹲时膝盖始终对准第二脚趾，不内扣',
      '蹲到无痛的最大深度（新手先到大腿接近平行即可），脚跟全程踩实',
      '起身想着"把地板推开"，臀和腿同时发力，顶端不顶腰'
    ],
    frames: [
      F(0, { py: 82, lean: 8, armR: 32, foreR: 122, armL: 32, foreL: 122 }),
      F(0.5, { py: 45, px: -8, lean: 34, thighR: 70, shinR: -55, thighL: 66, shinL: -52, armR: 38, foreR: 126, armL: 36, foreL: 124 }),
      F(0.62, { py: 45, px: -8, lean: 34, thighR: 70, shinR: -55, thighL: 66, shinL: -52, armR: 38, foreR: 126, armL: 36, foreL: 124 })
    ]
  },
  'db-rdl': {
    name: '哑铃罗马尼亚硬拉', en: 'Dumbbell RDL', cat: '下肢', equip: '健身房',
    muscles: ['ham', 'glute', 'back'], props: [{ type: 'dumbbells' }], duration: 3.4, thumbT: 0.5,
    cues: [
      '这是"髋铰链"不是蹲：膝盖微屈固定，屁股向后推，哑铃贴着大腿滑下',
      '背部全程绷直成一块板，哑铃降到小腿中段、腘绳肌拉满即可',
      '起身用臀把髋"顶"回来，顶端夹紧臀，不要腰往后仰',
      '腘绳肌是膝盖的后侧保险丝，这个动作对你护膝+弹跳都关键'
    ],
    frames: [
      F(0, { py: 82, lean: 6, armR: 2, foreR: 4, armL: 2, foreL: 4 }),
      F(0.5, { py: 80, px: -10, lean: 55, head: -12, thighR: 12, shinR: -8, thighL: 10, shinL: -6, armR: 0, foreR: 2, armL: 0, foreL: 2 }),
      F(0.6, { py: 80, px: -10, lean: 55, head: -12, thighR: 12, shinR: -8, thighL: 10, shinL: -6, armR: 0, foreR: 2, armL: 0, foreL: 2 })
    ]
  },
  'split-squat': {
    name: '原地分腿蹲', en: 'Split Squat', cat: '下肢', equip: '健身房',
    muscles: ['quad', 'glute'], props: [{ type: 'dumbbells' }], duration: 3.2, thumbT: 0.5,
    cues: [
      '前后脚分开约一条腿长，后脚脚跟抬起、前脚踩实，躯干直立微前倾',
      '垂直下蹲，后膝轻触地面方向即可，前膝对准脚尖不内扣',
      '前腿臀部+大腿发力站起，重心70%在前腿；做完一侧换另一侧',
      '单腿动作直接对应上篮/起跳腿，膝盖不适时减小幅度、先徒手'
    ],
    frames: [
      F(0, { py: 74, lean: 8, thighR: 25, shinR: -25, thighL: -15, shinL: -60, footL: 45, armR: 2, foreR: 4, armL: 2, foreL: 4 }),
      F(0.5, { py: 47, lean: 12, thighR: 60, shinR: -50, thighL: -35, shinL: -90, footL: 60, armR: 2, foreR: 4, armL: 2, foreL: 4 }),
      F(0.6, { py: 47, lean: 12, thighR: 60, shinR: -50, thighL: -35, shinL: -90, footL: 60, armR: 2, foreR: 4, armL: 2, foreL: 4 })
    ]
  },
  'glute-bridge': {
    name: '臀桥', en: 'Glute Bridge', cat: '下肢', equip: '健身房/宿舍',
    muscles: ['glute', 'ham', 'core'], props: [{ type: 'mat' }], duration: 3, thumbT: 0.5, phase: 0,
    cues: [
      '仰卧屈膝，脚跟距臀约一掌，脚尖微勾；上背和头贴地',
      '脚跟蹬地把髋顶到肩-髋-膝一条直线，顶端夹臀停1秒',
      '用臀不用腰：顶端肋骨不外翻、腰不反弓；下放慢3秒',
      '进阶：哑铃放髋部，或单腿臀桥。膝盖零压力的臀部王牌'
    ],
    frames: [
      F(0, { rot: -90, py: 11, lean: -5, thighR: 44, shinR: -90, thighL: 42, shinL: -88, footR: 0, footL: 0, armR: 0, foreR: 2, armL: 0, foreL: 2 }),
      F(0.45, { rot: -90, py: 33, lean: -35, thighR: 10, shinR: -90, thighL: 8, shinL: -88, footR: 0, footL: 0, armR: 0, foreR: 2, armL: 0, foreL: 2 }),
      F(0.62, { rot: -90, py: 33, lean: -35, thighR: 10, shinR: -90, thighL: 8, shinL: -88, footR: 0, footL: 0, armR: 0, foreR: 2, armL: 0, foreL: 2 })
    ]
  },
  'calf-raise': {
    name: '站姿提踵', en: 'Calf Raise', cat: '下肢', equip: '健身房',
    muscles: ['calf'], props: [{ type: 'dumbbells' }], duration: 2.4, thumbT: 0.5,
    cues: [
      '前脚掌踩台阶沿或平地，慢2秒提到最高，顶峰停1秒，慢3秒落下',
      '膝盖伸直练腓肠肌；另做屈膝20°版本练比目鱼肌（篮球耐力关键）',
      '小腿是膝盖的第一道减震器，后卫每次下肢课必练',
      '全程不弹震，跟腱不适立即减量'
    ],
    frames: [
      F(0, { py: 82, lean: 3, armR: 2, foreR: 4, armL: 2, foreL: 4 }),
      F(0.45, { py: 91, lean: 2, footR: -38, footL: -38, armR: 2, foreR: 4, armL: 2, foreL: 4 }),
      F(0.6, { py: 91, lean: 2, footR: -38, footL: -38, armR: 2, foreR: 4, armL: 2, foreL: 4 })
    ]
  },
  'lateral-lunge': {
    name: '侧弓步', en: 'Lateral Lunge', cat: '下肢', equip: '健身房',
    muscles: ['quad', 'glute', 'adductor'], props: [], duration: 3.2, thumbT: 0.5,
    cues: [
      '向侧方跨一大步，重心压向跨出腿：屈髋屈膝下坐，另一腿伸直',
      '跨出腿脚跟踩实、膝盖对脚尖；躯干前倾但背挺直',
      '用跨出腿内侧+臀把身体"推"回站立位，这正是防守横移的发力',
      '后卫变向/滑步的专项力量，先徒手做顺再加哑铃'
    ],
    frames: [
      F(0, { py: 82, lean: 4, armR: 8, foreR: 12, armL: 8, foreL: 12 }),
      F(0.5, { py: 45, px: 18, lean: 28, thighR: 62, shinR: -52, thighL: -58, shinL: -56, footL: 56, armR: 55, foreR: 75, armL: 50, foreL: 70 }),
      F(0.6, { py: 45, px: 18, lean: 28, thighR: 62, shinR: -52, thighL: -58, shinL: -56, footL: 56, armR: 55, foreR: 75, armL: 50, foreL: 70 })
    ]
  },

  /* ---------- 上肢 ---------- */
  'db-bench': {
    name: '哑铃卧推', en: 'Dumbbell Bench Press', cat: '上肢', equip: '健身房',
    muscles: ['chest', 'shoulder', 'triceps'], props: [{ type: 'bench', h: 45, w: 120, x: -25 }, { type: 'dumbbells' }], duration: 3, thumbT: 0.5, phase: 0,
    cues: [
      '仰卧凳上，双脚踩实地面，肩胛骨后收下沉"夹住一支笔"',
      '哑铃下放到胸侧，肘与躯干约45–60°，不要张成90°',
      '推起时想着"把二头肌挤向胸"，顶端哑铃不相撞、肘不锁死',
      '手腕保持中立叠在肘正上方；新手先轻重量找胸发力'
    ],
    frames: [
      F(0, { rot: -90, py: 59, lean: 0, thighR: -27, shinR: -90, thighL: -25, shinL: -88, footR: 0, footL: 0, armR: -25, foreR: 90, armL: -23, foreL: 88 }),
      F(0.45, { rot: -90, py: 59, lean: 0, thighR: -27, shinR: -90, thighL: -25, shinL: -88, footR: 0, footL: 0, armR: 90, foreR: 90, armL: 88, foreL: 88 }),
      F(0.6, { rot: -90, py: 59, lean: 0, thighR: -27, shinR: -90, thighL: -25, shinL: -88, footR: 0, footL: 0, armR: 90, foreR: 90, armL: 88, foreL: 88 })
    ]
  },
  'lat-pulldown': {
    name: '高位下拉', en: 'Lat Pulldown', cat: '上肢', equip: '健身房',
    muscles: ['back', 'biceps'], props: [{ type: 'cable' }, { type: 'bench', h: 32, w: 70, x: 5 }], duration: 3, thumbT: 0.5,
    cues: [
      '宽握横杆，坐稳大腿垫下，躯干微后倾10–15°并固定',
      '想着"把肘拉向裤兜"，把杆拉到锁骨高度，肩胛先下沉再拉',
      '回放慢2–3秒到手臂伸直、背阔肌拉满，不耸肩不甩腰',
      '引体向上做不了几个？先用它堆背部力量，之后转引体'
    ],
    frames: [
      F(0, { py: 45, lean: 6, thighR: 85, shinR: 5, thighL: 83, shinL: 3, armR: 172, foreR: 176, armL: 170, foreL: 174 }),
      F(0.45, { py: 45, lean: -8, thighR: 85, shinR: 5, thighL: 83, shinL: 3, armR: 22, foreR: 148, armL: 20, foreL: 146 }),
      F(0.6, { py: 45, lean: -8, thighR: 85, shinR: 5, thighL: 83, shinL: 3, armR: 22, foreR: 148, armL: 20, foreL: 146 })
    ]
  },
  'db-shoulder-press': {
    name: '哑铃站姿推举', en: 'Dumbbell Shoulder Press', cat: '上肢', equip: '健身房',
    muscles: ['shoulder', 'triceps', 'core'], props: [{ type: 'dumbbells' }], duration: 3, thumbT: 0.5,
    cues: [
      '站姿核心收紧、臀夹紧，哑铃起始在肩前上方，掌心朝前',
      '垂直向上推过头顶，顶端手臂接近伸直、哑铃在耳后上方',
      '全程不塌腰不后仰——腰一仰说明太重了，减重量',
      '投篮肩的力量基础；肩前侧不适就改坐姿有靠背版'
    ],
    frames: [
      F(0, { py: 82, lean: 4, armR: 90, foreR: 175, armL: 88, foreL: 173 }),
      F(0.45, { py: 82, lean: 2, armR: 168, foreR: 172, armL: 166, foreL: 170 }),
      F(0.6, { py: 82, lean: 2, armR: 168, foreR: 172, armL: 166, foreL: 170 })
    ]
  },
  'band-face-pull': {
    name: '弹力带面拉', en: 'Band Face Pull', cat: '上肢', equip: '健身房/宿舍',
    muscles: ['shoulder', 'back', 'traps'], props: [{ type: 'band', ax: 150, ay: 145 }], duration: 2.8, thumbT: 0.5,
    cues: [
      '弹力带固定在面部高度，双手握带，手臂先伸直',
      '把带拉向眉心/鼻梁，肘抬高外展，末端肩胛骨夹紧停1秒',
      '练肩后侧+肩袖，抵消卧推和投篮带来的前侧紧张',
      '轻阻力高次数(15–20)，是保养动作不是力量动作'
    ],
    frames: [
      F(0, { py: 82, lean: 4, armR: 95, foreR: 92, armL: 93, foreL: 90 }),
      F(0.5, { py: 82, lean: 0, armR: 95, foreR: 225, armL: 93, foreL: 223 }),
      F(0.65, { py: 82, lean: 0, armR: 95, foreR: 225, armL: 93, foreL: 223 })
    ]
  },

  /* ---------- 爆发/专项 ---------- */
  'kb-swing': {
    name: '壶铃摆荡', en: 'Kettlebell Swing', cat: '爆发/专项', equip: '健身房',
    muscles: ['glute', 'ham', 'core', 'back'], props: [{ type: 'kettlebell' }], duration: 2, thumbT: 0.55,
    effort: t => (t < 0.3 ? 0.35 : t < 0.62 ? 1 : 0.4),
    cues: [
      '髋铰链动作的爆发版：壶铃从两腿间向后摆，臀猛地向前"弹"直',
      '壶铃荡到胸/肩高即可，手臂只是绳子，力量100%来自臀腿',
      '顶端身体成一条直线：夹臀、收腹、不后仰；下落让铃"自由落体"再承接',
      '这是把力量翻译成弹跳的核心动作，第5周起加入，先轻铃学节奏'
    ],
    frames: [
      F(0, { py: 82, lean: 6, armR: 8, foreR: 10, armL: 8, foreL: 10 }),
      F(0.3, { py: 78, px: -8, lean: 52, head: -15, thighR: 14, shinR: -10, thighL: 12, shinL: -8, armR: -18, foreR: -16, armL: -16, foreL: -14 }),
      F(0.55, { py: 84, lean: 2, thighR: 0, shinR: 0, armR: 92, foreR: 90, armL: 90, foreL: 88 }),
      F(0.78, { py: 82, lean: 8, armR: 30, foreR: 32, armL: 28, foreL: 30 })
    ]
  },
  'step-up': {
    name: '登阶发力', en: 'Step-Up', cat: '爆发/专项', equip: '健身房',
    muscles: ['quad', 'glute', 'calf'], props: [{ type: 'box', h: 35, w: 50, x: 25 }], duration: 3, thumbT: 0.45,
    cues: [
      '箱高15–35cm：整只脚踩上箱面，躯干微前倾',
      '全靠前腿把身体"顶"上箱，后腿不蹬地借力；顶端站直锁髋',
      '下放慢2秒控制，膝盖全程对准脚尖——落地质量比高度重要',
      '第9周起进阶为登阶跳（顶端快速蹬伸），膝盖无痛才升级'
    ],
    frames: [
      F(0, { py: 82, px: 0, lean: 6, thighR: 75, shinR: -30, thighL: 0, shinL: 0, armR: 4, foreR: 8, armL: 4, foreL: 8 }),
      F(0.45, { py: 117, px: 22, lean: 4, thighR: 5, shinR: 0, thighL: -15, shinL: -20, footL: -40, armR: 15, foreR: 20, armL: 10, foreL: 14 }),
      F(0.6, { py: 117, px: 22, lean: 4, thighR: 5, shinR: 0, thighL: -15, shinL: -20, footL: -40, armR: 15, foreR: 20, armL: 10, foreL: 14 })
    ]
  },
  'pogo-jump': {
    name: '踝弹跳 Pogo', en: 'Pogo Jump', cat: '爆发/专项', equip: '健身房',
    muscles: ['calf', 'quad'], props: [], duration: 1, thumbT: 0.35,
    effort: t => (t < 0.35 ? 0.9 : 0.4),
    cues: [
      '膝盖微屈并"锁住"幅度，只靠踝关节小幅快速弹跳，像跳绳',
      '触地要快、要轻、要静：前脚掌着地即弹起，想象地面烫脚',
      '每组15–20秒，练跟腱刚度——弹跳和启动速度的隐藏引擎',
      '膝盖友好跳跃第2级：全程无痛、落地无声才进阶到连续纵跳'
    ],
    frames: [
      F(0, { py: 82, thighR: 4, shinR: -2, thighL: 4, shinL: -2, armR: 10, foreR: 20, armL: 10, foreL: 20 }),
      F(0.35, { py: 95, thighR: 6, shinR: -4, thighL: 6, shinL: -4, footR: -30, footL: -30, armR: 14, foreR: 24, armL: 14, foreL: 24 }),
      F(0.7, { py: 80, thighR: 8, shinR: -6, thighL: 8, shinL: -6, footR: -8, footL: -8, armR: 6, foreR: 14, armL: 6, foreL: 14 })
    ]
  },
  'farmer-carry': {
    name: '农夫行走', en: 'Farmer Carry', cat: '爆发/专项', equip: '健身房',
    muscles: ['core', 'traps', 'forearm', 'calf'], props: [{ type: 'dumbbells' }], duration: 1.8, thumbT: 0.25,
    effort: () => 0.55,
    cues: [
      '双手各提一只重哑铃，肩下沉后收、躯干成刚性圆柱，正常步幅走',
      '走20–30米或30–40秒，身体不左右晃、不耸肩、不塌腰',
      '练握力+躯干刚性：对抗中"顶得住人"的底层能力',
      '重量选能标准走完全程的，最后10米开始吃力就对了'
    ],
    frames: [
      F(0, { py: 81, lean: 6, thighR: 22, shinR: -8, thighL: -18, shinL: -25, footL: -35, armR: 2, foreR: 4, armL: 2, foreL: 4 }),
      F(0.25, { py: 83, lean: 6, thighR: 5, shinR: -2, thighL: 0, shinL: 2, armR: 2, foreR: 4, armL: 2, foreL: 4 }),
      F(0.5, { py: 81, lean: 6, thighR: -18, shinR: -25, footR: -35, thighL: 22, shinL: -8, armR: 2, foreR: 4, armL: 2, foreL: 4 }),
      F(0.75, { py: 83, lean: 6, thighR: 0, shinR: 2, thighL: 5, shinL: -2, armR: 2, foreR: 4, armL: 2, foreL: 4 })
    ]
  },

  /* ---------- 核心/养护 ---------- */
  'plank': {
    name: '平板支撑', en: 'Plank', cat: '核心/养护', equip: '健身房/宿舍',
    muscles: ['core', 'shoulder', 'quad'], props: [{ type: 'mat' }], duration: 4, thumbT: 0.3, phase: 0,
    effort: () => 0.55,
    cues: [
      '肘在肩正下方，头-背-髋-脚跟一条直线，臀夹紧、腹收紧',
      '不塌腰不撅臀；想象"把肚脐拉向脊柱"，正常呼吸不憋气',
      '30–45秒×3组，能轻松做到60秒就换死虫式/负重进阶',
      '躯干刚性=突破对抗时力量不漏，后卫必练'
    ],
    frames: [
      F(0, { rot: 90, py: 22, lean: -8, thighR: 6, shinR: 6, thighL: 4, shinL: 4, armR: 90, foreR: 180, armL: 88, foreL: 178 }),
      F(0.5, { rot: 90, py: 23.5, lean: -7, thighR: 6, shinR: 6, thighL: 4, shinL: 4, armR: 90, foreR: 180, armL: 88, foreL: 178 })
    ]
  },
  'dead-bug': {
    name: '死虫式', en: 'Dead Bug', cat: '核心/养护', equip: '健身房/宿舍',
    muscles: ['core'], props: [{ type: 'mat' }], duration: 4.5, thumbT: 0.25, phase: 0,
    effort: () => 0.5,
    cues: [
      '仰卧，手臂指天花板，髋膝各屈90°成"桌面"，下腰全程压实地面',
      '对侧手脚缓慢伸出（呼气伸、吸气收），腰一离地就缩小幅度',
      '每侧8次×2–3组，慢比多重要；这是膝盖零压力的核心王牌',
      '练的是"四肢动、躯干稳"——正是空中对抗后稳稳落地的能力'
    ],
    frames: [
      F(0, { rot: -90, py: 13, lean: 0, armR: 90, foreR: 90, armL: 90, foreL: 90, thighR: 90, shinR: 0, thighL: 90, shinL: 0, footR: 0, footL: 0 }),
      F(0.25, { rot: -90, py: 13, lean: 0, armR: 135, foreR: 135, armL: 90, foreL: 90, thighR: 90, shinR: 0, thighL: 8, shinL: 3, footR: 0, footL: 0 }),
      F(0.5, { rot: -90, py: 13, lean: 0, armR: 90, foreR: 90, armL: 90, foreL: 90, thighR: 90, shinR: 0, thighL: 90, shinL: 0, footR: 0, footL: 0 }),
      F(0.75, { rot: -90, py: 13, lean: 0, armR: 90, foreR: 90, armL: 135, foreL: 135, thighR: 8, shinR: 3, thighL: 90, shinL: 0, footR: 0, footL: 0 })
    ]
  },
  'wall-sit': {
    name: '靠墙静蹲', en: 'Wall Sit', cat: '核心/养护', equip: '健身房/宿舍',
    muscles: ['quad', 'glute'], props: [{ type: 'wall', x: -20 }], duration: 4, thumbT: 0.3,
    effort: () => 0.6,
    cues: [
      '背贴墙下滑至膝角60–90°（选无痛角度），小腿垂直地面、膝不过度前移',
      '保持30–45秒×3–5组，正常呼吸；大腿酸抖是正常信号',
      '等长收缩对髌腱疼痛有即时镇痛+长期强化作用，每天或隔天做',
      '膝盖黄灯日的替代训练：静蹲+臀桥+提踵，照样练腿不伤膝'
    ],
    frames: [
      F(0, { py: 44, lean: 0, thighR: 85, shinR: 5, thighL: 83, shinL: 3, armR: 40, foreR: 70, armL: 38, foreL: 68 }),
      F(0.5, { py: 43.2, lean: 1, thighR: 85, shinR: 5, thighL: 83, shinL: 3, armR: 40, foreR: 70, armL: 38, foreL: 68 })
    ]
  },
  'band-pull-apart': {
    name: '弹力带扩胸', en: 'Band Pull-Apart', cat: '核心/养护', equip: '宿舍',
    muscles: ['shoulder', 'back', 'traps'], props: [{ type: 'band2' }], duration: 2.8, thumbT: 0.5,
    cues: [
      '双手与肩同宽握带，手臂前平举，掌心相对',
      '肩胛骨先收拢，把带向两侧拉开至胸口，末端夹背停1秒',
      '2×15–20次，轻阻力；宿舍看书间隙来一组，抵消圆肩',
      '回放慢一点，别让带"弹"回去'
    ],
    frames: [
      F(0, { py: 82, lean: 4, armR: 92, foreR: 90, armL: 90, foreL: 88 }),
      F(0.5, { py: 82, lean: 2, armR: 80, foreR: 85, armL: -60, foreL: -65 }),
      F(0.65, { py: 82, lean: 2, armR: 80, foreR: 85, armL: -60, foreL: -65 })
    ]
  },
  'foam-roll-quad': {
    name: '泡沫轴滚股四头', en: 'Foam Roll Quads', cat: '核心/养护', equip: '宿舍',
    muscles: ['quad'], props: [{ type: 'roller', x: -21 }, { type: 'mat' }], duration: 5.5, thumbT: 0.3, phase: 0,
    effort: () => 0.3,
    cues: [
      '俯卧肘撑地，泡沫轴垫在大腿前侧下方，身体成平板',
      '用肘和脚尖带动身体，让轴从髋下滚到膝上，来回60–90秒',
      '遇到酸痛点停留20–30秒深呼吸，疼痛≤5/10；不滚髌骨和关节',
      '训练后或睡前做，缓解一周下肢疲劳；滚完更痛就停'
    ],
    frames: [
      F(0, { rot: 90, px: -8, py: 24, lean: -6, thighR: 4, shinR: 4, thighL: 2, shinL: 2, armR: 90, foreR: 180, armL: 88, foreL: 178 }),
      F(0.5, { rot: 90, px: 8, py: 24, lean: -6, thighR: 4, shinR: 4, thighL: 2, shinL: 2, armR: 90, foreR: 180, armL: 88, foreL: 178 })
    ]
  }
};

/* ============================================================
 * 高手动作库（杠铃/自重/绳索）—— 供自定义档案的计划生成器使用
 * ============================================================ */
Object.assign(EX, {
  'bb-squat': {
    name: '杠铃深蹲', en: 'Barbell Back Squat', cat: '下肢', equip: '健身房',
    muscles: ['quad', 'glute', 'core', 'back'], props: [{ type: 'barbell-back' }], duration: 3.4, thumbT: 0.5,
    cues: [
      '杠铃置于上背斜方肌上（高杠位），双手握紧、肘朝下，出杠后退两步站稳',
      '腹内压撑满（瓦式呼吸），屈髋屈膝同时下蹲，膝对准脚尖，蹲到大腿低于平行',
      '全程脚跟踩实、腰背绷直；起身臀腿同时发力，顶端不顶腰',
      '大重量务必在有保护杠的深蹲架内做，或请人保护'
    ],
    frames: [
      F(0, { py: 82, lean: 12, armR: -115, foreR: -75, armL: -113, foreL: -73 }),
      F(0.5, { py: 45, px: -8, lean: 40, thighR: 70, shinR: -55, thighL: 66, shinL: -52, armR: -115, foreR: -75, armL: -113, foreL: -73 }),
      F(0.62, { py: 45, px: -8, lean: 40, thighR: 70, shinR: -55, thighL: 66, shinL: -52, armR: -115, foreR: -75, armL: -113, foreL: -73 })
    ]
  },
  'bb-bench': {
    name: '杠铃卧推', en: 'Barbell Bench Press', cat: '上肢', equip: '健身房',
    muscles: ['chest', 'shoulder', 'triceps'], props: [{ type: 'bench', h: 45, w: 120, x: -25 }, { type: 'barbell' }], duration: 3.2, thumbT: 0.5, phase: 0,
    cues: [
      '肩胛后收下沉、上背微弓、双脚踩实；握距约1.5倍肩宽',
      '杠铃下放到乳头连线，肘与躯干约45–75°，触胸轻停不弹胸',
      '推起轨迹略向头侧斜线，顶端不锁死肘；手腕中立叠在肘上',
      '冲击大重量必须有保护人或保护杠'
    ],
    frames: [
      F(0, { rot: -90, py: 59, lean: 0, thighR: -27, shinR: -90, thighL: -25, shinL: -88, footR: 0, footL: 0, armR: -14, foreR: 82, armL: -12, foreL: 80 }),
      F(0.45, { rot: -90, py: 59, lean: 0, thighR: -27, shinR: -90, thighL: -25, shinL: -88, footR: 0, footL: 0, armR: 60, foreR: 70, armL: 58, foreL: 68 }),
      F(0.6, { rot: -90, py: 59, lean: 0, thighR: -27, shinR: -90, thighL: -25, shinL: -88, footR: 0, footL: 0, armR: 60, foreR: 70, armL: 58, foreL: 68 })
    ]
  },
  'bb-deadlift': {
    name: '杠铃硬拉', en: 'Barbell Deadlift', cat: '下肢', equip: '健身房',
    muscles: ['ham', 'glute', 'back', 'core', 'traps'], props: [{ type: 'barbell' }], duration: 3.6, thumbT: 0.5,
    cues: [
      '杠铃贴小腿（距胫骨约2cm），屈髋屈膝握杠，肩在杠正上方略前',
      '拉起前先把杠"拉紧"（消除松弛），背绷直、腹内压撑满',
      '杠贴腿垂直上升，髋膝同时伸展；顶端夹臀站直，不后仰',
      '下放先屈髋再屈膝，杠过膝后顺势落地；腰背任何疼痛立即停'
    ],
    frames: [
      F(0, { py: 46, lean: 58, head: -10, thighR: 50, shinR: -40, thighL: 48, shinL: -38, armR: 0, foreR: 0, armL: 0, foreL: 0 }),
      F(0.5, { py: 82, lean: 4, thighR: 0, shinR: 0, thighL: 0, shinL: 0, armR: 2, foreR: 4, armL: 2, foreL: 4 }),
      F(0.62, { py: 82, lean: 4, thighR: 0, shinR: 0, thighL: 0, shinL: 0, armR: 2, foreR: 4, armL: 2, foreL: 4 })
    ]
  },
  'bb-rdl': {
    name: '杠铃罗马尼亚硬拉', en: 'Barbell RDL', cat: '下肢', equip: '健身房',
    muscles: ['ham', 'glute', 'back'], props: [{ type: 'barbell' }], duration: 3.4, thumbT: 0.5,
    cues: [
      '从站姿开始，膝微屈固定，屁股向后推，杠贴大腿滑下',
      '背全程绷直，降到腘绳肌拉满（约小腿中段）即可',
      '用臀把髋顶回来，顶端夹臀不顶腰',
      '重量比传统硬拉轻，控制离心3秒'
    ],
    frames: [
      F(0, { py: 82, lean: 6, armR: 2, foreR: 4, armL: 2, foreL: 4 }),
      F(0.5, { py: 80, px: -10, lean: 55, head: -12, thighR: 12, shinR: -8, thighL: 10, shinL: -6, armR: 0, foreR: 2, armL: 0, foreL: 2 }),
      F(0.6, { py: 80, px: -10, lean: 55, head: -12, thighR: 12, shinR: -8, thighL: 10, shinL: -6, armR: 0, foreR: 2, armL: 0, foreL: 2 })
    ]
  },
  'bb-row': {
    name: '杠铃划船', en: 'Barbell Row', cat: '上肢', equip: '健身房',
    muscles: ['back', 'biceps', 'core', 'ham'], props: [{ type: 'barbell' }], duration: 3, thumbT: 0.5,
    cues: [
      '髋铰链俯身约45–60°，膝微屈，背绷直如桌面',
      '杠从肩正下方拉向下腹/肋弓，肘贴身向后顶，肩胛先收再拉',
      '顶端停1秒夹背，下放慢2秒；躯干全程不上下甩动',
      '腰背疲劳时改胸部支撑划船或坐姿绳索划船'
    ],
    frames: [
      F(0, { py: 72, lean: 50, head: -8, thighR: 25, shinR: -25, thighL: 23, shinL: -23, armR: 0, foreR: 0, armL: 0, foreL: 0 }),
      F(0.5, { py: 72, lean: 50, head: -8, thighR: 25, shinR: -25, thighL: 23, shinL: -23, armR: -114, foreR: 26, armL: -112, foreL: 24 }),
      F(0.62, { py: 72, lean: 50, head: -8, thighR: 25, shinR: -25, thighL: 23, shinL: -23, armR: -114, foreR: 26, armL: -112, foreL: 24 })
    ]
  },
  'bb-ohp': {
    name: '杠铃站姿推举', en: 'Overhead Press', cat: '上肢', equip: '健身房',
    muscles: ['shoulder', 'triceps', 'core'], props: [{ type: 'barbell' }], duration: 3, thumbT: 0.5,
    cues: [
      '杠在锁骨前上方，握距略宽于肩，核心收紧臀夹紧',
      '头微后让位，杠贴脸垂直上推，过顶后头回正',
      '顶端杠在耳后上方、手臂接近伸直，身体成一条直线',
      '腰一后仰说明太重——减重量或改坐姿哑铃推举'
    ],
    frames: [
      F(0, { py: 82, lean: 4, armR: 90, foreR: 175, armL: 88, foreL: 173 }),
      F(0.45, { py: 82, lean: 2, armR: 168, foreR: 172, armL: 166, foreL: 170 }),
      F(0.6, { py: 82, lean: 2, armR: 168, foreR: 172, armL: 166, foreL: 170 })
    ]
  },
  'pull-up': {
    name: '引体向上', en: 'Pull-Up', cat: '上肢', equip: '健身房',
    muscles: ['back', 'biceps', 'core', 'forearm'], props: [{ type: 'pullbar' }], duration: 3.2, thumbT: 0.5,
    cues: [
      '正握略宽于肩，悬垂时肩胛下沉启动（先沉肩再屈臂）',
      '想着"把肘拉向裤兜"，拉到下巴过杠，顶端停1秒',
      '下放慢2–3秒到手臂伸直，不耸肩不甩腿借力',
      '能做12+个就负重进阶；做不满6个用高位下拉+离心引体补量'
    ],
    frames: [
      F(0, { py: 47, lean: 2, thighR: 45, shinR: -85, thighL: 43, shinL: -83, armR: 172, foreR: 176, armL: 170, foreL: 174 }),
      F(0.45, { py: 112, lean: 4, thighR: 35, shinR: -75, thighL: 33, shinL: -73, armR: -45, foreR: 120, armL: -43, foreL: 118 }),
      F(0.6, { py: 112, lean: 4, thighR: 35, shinR: -75, thighL: 33, shinL: -73, armR: -45, foreR: 120, armL: -43, foreL: 118 })
    ]
  },
  'dip': {
    name: '双杠臂屈伸', en: 'Dip', cat: '上肢', equip: '健身房',
    muscles: ['chest', 'triceps', 'shoulder'], props: [{ type: 'pbars' }], duration: 3, thumbT: 0.5,
    cues: [
      '支撑在双杠上，肩下沉稳定，腿屈膝向后交叉',
      '躯干微前倾练胸更多，直立练三头更多；屈肘下放到上臂接近平行',
      '推起顶端不锁死肘，全程肩不耸起',
      '肩前侧不适立即停，改绳索下压或窄距俯卧撑'
    ],
    frames: [
      F(0, { py: 103, lean: 4, thighR: 12, shinR: 8, thighL: 10, shinL: 6, armR: 2, foreR: 2, armL: 2, foreL: 2 }),
      F(0.5, { py: 65, lean: 15, thighR: 30, shinR: -50, thighL: 28, shinL: -48, armR: -75, foreR: 66, armL: -73, foreL: 64 }),
      F(0.62, { py: 65, lean: 15, thighR: 30, shinR: -50, thighL: 28, shinL: -48, armR: -75, foreR: 66, armL: -73, foreL: 64 })
    ]
  },
  'hip-thrust': {
    name: '杠铃臀推', en: 'Barbell Hip Thrust', cat: '下肢', equip: '健身房',
    muscles: ['glute', 'ham', 'core'], props: [{ type: 'bench', h: 40, w: 80, x: -55 }, { type: 'hip-plate' }], duration: 3, thumbT: 0.5, phase: 0,
    cues: [
      '上背靠凳沿（肩胛下角高度），杠铃垫护垫置于髋部，双脚踩实与髋同宽',
      '脚跟蹬地把髋顶到肩-髋-膝一条直线，顶端夹臀停1–2秒',
      '下巴微收、肋骨不外翻，用臀不用腰',
      '臀部激活王牌，膝盖压力小；顶端小腿应接近垂直'
    ],
    frames: [
      F(0, { rot: -90, py: 15, lean: 30, thighR: 32, shinR: -84, thighL: 30, shinL: -82, footR: 0, footL: 0, armR: 0, foreR: 2, armL: 0, foreL: 2 }),
      F(0.45, { rot: -90, py: 45, lean: -5, thighR: 0, shinR: -90, thighL: -2, shinL: -88, footR: 0, footL: 0, armR: 0, foreR: 2, armL: 0, foreL: 2 }),
      F(0.62, { rot: -90, py: 45, lean: -5, thighR: 0, shinR: -90, thighL: -2, shinL: -88, footR: 0, footL: 0, armR: 0, foreR: 2, armL: 0, foreL: 2 })
    ]
  },
  'cable-row': {
    name: '坐姿绳索划船', en: 'Seated Cable Row', cat: '上肢', equip: '健身房',
    muscles: ['back', 'biceps', 'core'], props: [{ type: 'cable-low' }, { type: 'mat' }], duration: 3, thumbT: 0.5,
    cues: [
      '坐稳踩实踏板，膝微屈，躯干直立微前倾启动',
      '肩胛先收，把柄拉向下腹，肘贴身向后，顶端夹背停1秒',
      '回放慢2秒到背阔肌拉满，躯干前后摆动不超过10°',
      '腰背不适者的划船首选：负荷可控、躯干有支撑'
    ],
    frames: [
      F(0, { py: 12, lean: 10, thighR: 85, shinR: 85, thighL: 83, shinL: 83, armR: 95, foreR: 92, armL: 93, foreL: 90 }),
      F(0.5, { py: 12, lean: -10, thighR: 85, shinR: 85, thighL: 83, shinL: 83, armR: -64, foreR: 64, armL: -62, foreL: 62 }),
      F(0.62, { py: 12, lean: -10, thighR: 85, shinR: 85, thighL: 83, shinL: 83, armR: -64, foreR: 64, armL: -62, foreL: 62 })
    ]
  },
  'cable-pushdown': {
    name: '绳索下压', en: 'Cable Pushdown', cat: '上肢', equip: '健身房',
    muscles: ['triceps'], props: [{ type: 'cable-handle' }], duration: 2.6, thumbT: 0.5,
    cues: [
      '高位绳索，肘贴身体两侧固定不动，只动前臂',
      '下压到手臂伸直、三头收紧停1秒，回放慢2秒到前臂略高于平行',
      '躯干不前后晃，肩不耸起',
      '肘关节不适改轻重量高次数，或颈后臂屈伸'
    ],
    frames: [
      F(0, { py: 82, lean: 4, armR: 20, foreR: 110, armL: 18, foreL: 108 }),
      F(0.5, { py: 82, lean: 2, armR: 5, foreR: 8, armL: 4, foreL: 7 }),
      F(0.62, { py: 82, lean: 2, armR: 5, foreR: 8, armL: 4, foreL: 7 })
    ]
  },
  'db-curl': {
    name: '哑铃弯举', en: 'Dumbbell Curl', cat: '上肢', equip: '健身房',
    muscles: ['biceps', 'forearm'], props: [{ type: 'dumbbells' }], duration: 2.8, thumbT: 0.5,
    cues: [
      '站姿或坐姿，肘贴身体两侧，掌心朝前起手',
      '弯举到顶端二头收紧停1秒，下放慢2–3秒到底',
      '不甩腰不抬肘借力；重量选能全程控制的',
      '可交替做或锤式（掌心相对）兼顾肱肌与前臂'
    ],
    frames: [
      F(0, { py: 82, lean: 3, armR: 3, foreR: 6, armL: 3, foreL: 6 }),
      F(0.5, { py: 82, lean: 2, armR: 8, foreR: 145, armL: 7, foreL: 143 }),
      F(0.62, { py: 82, lean: 2, armR: 8, foreR: 145, armL: 7, foreL: 143 })
    ]
  },
  'db-row': {
    name: '单臂哑铃划船', en: 'One-Arm DB Row', cat: '上肢', equip: '健身房/家庭',
    muscles: ['back', 'biceps', 'core'], props: [{ type: 'bench', h: 42, w: 120, x: 10 }, { type: 'dumbbell-r' }], duration: 3, thumbT: 0.5,
    cues: [
      '一手一膝撑凳，躯干俯身接近平行地面，背绷直',
      '哑铃从肩正下方拉向髋侧，肘贴身向后顶，顶端夹背停1秒',
      '下放慢2秒到背阔肌拉满，躯干不旋转借力',
      '家庭训练背部主力动作，一对哑铃即可'
    ],
    frames: [
      F(0, { py: 69, lean: 48, head: -6, thighR: 35, shinR: -35, thighL: 57, shinL: -90, footL: 0, armL: 8, foreL: 8, armR: 5, foreR: 5 }),
      F(0.5, { py: 69, lean: 48, head: -6, thighR: 35, shinR: -35, thighL: 57, shinL: -90, footL: 0, armL: 8, foreL: 8, armR: -70, foreR: 60 }),
      F(0.62, { py: 69, lean: 48, head: -6, thighR: 35, shinR: -35, thighL: 57, shinL: -90, footL: 0, armL: 8, foreL: 8, armR: -70, foreR: 60 })
    ]
  },
  'hanging-leg-raise': {
    name: '悬垂举腿', en: 'Hanging Leg Raise', cat: '核心/养护', equip: '健身房',
    muscles: ['core', 'forearm'], props: [{ type: 'pullbar' }], duration: 3.4, thumbT: 0.5,
    cues: [
      '悬垂稳定、肩胛下沉，腿伸直或微屈',
      '用下腹把腿抬到与地面平行（进阶抬到触杠），骨盆后倾卷起',
      '下放慢3秒控制，不甩腿不摆荡',
      '太难先做屈膝举腿；握力不够用助力带'
    ],
    frames: [
      F(0, { py: 47, lean: 2, thighR: 45, shinR: -85, thighL: 43, shinL: -83, armR: 172, foreR: 176, armL: 170, foreL: 174 }),
      F(0.5, { py: 47, lean: -6, thighR: 90, shinR: 88, thighL: 88, shinL: 86, armR: 172, foreR: 176, armL: 170, foreL: 174 }),
      F(0.62, { py: 47, lean: -6, thighR: 90, shinR: 88, thighL: 88, shinL: 86, armR: 172, foreR: 176, armL: 170, foreL: 174 })
    ]
  },
  'push-up': {
    name: '俯卧撑', en: 'Push-Up', cat: '上肢', equip: '健身房/家庭',
    muscles: ['chest', 'triceps', 'core', 'shoulder'], props: [{ type: 'mat' }], duration: 2.8, thumbT: 0.5, phase: 0,
    cues: [
      '手略宽于肩，头-背-髋-脚跟一条直线，核心夹紧',
      '屈肘下放到胸接近地面，肘与躯干约45°，不塌腰不撅臀',
      '推起顶端不锁死肘；全程控制节奏',
      '进阶：脚垫高/负重背心/窄距练三头；家庭推力主力'
    ],
    frames: [
      F(0, { rot: 90, py: 22, lean: -8, thighR: 6, shinR: 6, thighL: 4, shinL: 4, armR: 90, foreR: 180, armL: 88, foreL: 178 }),
      F(0.5, { rot: 90, py: 12, lean: -4, thighR: 6, shinR: 6, thighL: 4, shinL: 4, armR: 100, foreR: 200, armL: 98, foreL: 198 }),
      F(0.62, { rot: 90, py: 12, lean: -4, thighR: 6, shinR: 6, thighL: 4, shinL: 4, armR: 100, foreR: 200, armL: 98, foreL: 198 })
    ]
  }
});

/* ============================================================
 * 热身/灵活性动作库 —— 训练清单热身区块的示范动画
 * prepRx = 热身处方（独立于力量课阶段处方，两套档案通用）
 * ============================================================ */
Object.assign(EX, {
  'cardio-bike': {
    name: '单车热身', en: 'Easy Bike', cat: '热身/灵活性', equip: '健身房',
    muscles: ['quad', 'glute', 'calf'], props: [{ type: 'bike' }], duration: 1.6, thumbT: 0.25,
    effort: () => 0.4,
    prepRx: { s: 1, r: '3分钟', rpe: 3, rest: 0 },
    cues: [
      '座椅高度：踏板踩到最低点时膝盖仍微屈（约25–30°），不锁死',
      '低阻力快踏频（80–90转/分），3分钟让心率微微上来、身体发热',
      '上身放松不摇晃，手轻扶把，核心微收；能正常说话的强度就对了',
      '椭圆机同理：低阻力、全脚掌踩实、节奏均匀'
    ],
    frames: [
      F(0, { py: 60, lean: 10, thighR: 92.2, shinR: -44.4, footR: 44.4, thighL: 61.3, shinL: -34.8, footL: 34.8, armR: 2, foreR: 95, armL: 2, foreL: 95 }),
      F(0.125, { py: 60, lean: 10, thighR: 96.3, shinR: -27.6, footR: 27.6, thighL: 56.7, shinL: -49.2, footL: 49.2, armR: 2, foreR: 95, armL: 2, foreL: 95 }),
      F(0.25, { py: 60, lean: 10, thighR: 86.1, shinR: -21.9, footR: 21.9, thighL: 59.8, shinL: -61.9, footL: 61.9, armR: 2, foreR: 95, armL: 2, foreL: 95 }),
      F(0.375, { py: 60, lean: 10, thighR: 72.1, shinR: -24.8, footR: 24.8, thighL: 73.2, shinL: -62.2, footL: 62.2, armR: 2, foreR: 95, armL: 2, foreL: 95 }),
      F(0.5, { py: 60, lean: 10, thighR: 61.3, shinR: -34.8, footR: 34.8, thighL: 92.2, shinL: -44.4, footL: 44.4, armR: 2, foreR: 95, armL: 2, foreL: 95 }),
      F(0.625, { py: 60, lean: 10, thighR: 56.7, shinR: -49.2, footR: 49.2, thighL: 96.3, shinL: -27.6, footL: 27.6, armR: 2, foreR: 95, armL: 2, foreL: 95 }),
      F(0.75, { py: 60, lean: 10, thighR: 59.8, shinR: -61.9, footR: 61.9, thighL: 86.1, shinL: -21.9, footL: 21.9, armR: 2, foreR: 95, armL: 2, foreL: 95 }),
      F(0.875, { py: 60, lean: 10, thighR: 73.2, shinR: -62.2, footR: 62.2, thighL: 72.1, shinL: -24.8, footL: 24.8, armR: 2, foreR: 95, armL: 2, foreL: 95 })
    ]
  },
  'cardio-row': {
    name: '划船机热身', en: 'Easy Row', cat: '热身/灵活性', equip: '健身房',
    muscles: ['back', 'quad', 'glute', 'core'], props: [{ type: 'rower' }], duration: 2.6, thumbT: 0.4, phase: 0,
    effort: t => (t < 0.4 ? 0.65 : 0.35),
    prepRx: { s: 1, r: '3分钟', rpe: 3, rest: 0 },
    cues: [
      '顺序口诀：蹬腿 → 后倒 → 拉手；回桨反过来：伸手 → 前倾 → 收腿',
      '低阻力拉3分钟，桨频20–24/分，发力顺滑不猛拽',
      '背全程挺直，前倾从髋部折叠而不是弯腰；脚绑带踩实',
      '上肢课前的最佳全身热身：背、腿、核心一次唤醒'
    ],
    frames: [
      F(0, { py: 32, px: 8, lean: 20, thighR: 116.7, shinR: -22.8, footR: 22.8, thighL: 116.7, shinL: -22.8, footL: 22.8, armR: 14, foreR: 57, armL: 14, foreL: 57 }),
      F(0.16, { py: 32, px: -6, lean: 10, thighR: 121.6, shinR: 0.3, footR: -0.3, thighL: 121.6, shinL: 0.3, footL: -0.3, armR: 0, foreR: 60, armL: 0, foreL: 60 }),
      F(0.3, { py: 32, px: -20, lean: 2, thighR: 118.2, shinR: 18.9, footR: -18.9, thighL: 118.2, shinL: 18.9, footL: -18.9, armR: -10, foreR: 65, armL: -10, foreL: 65 }),
      F(0.4, { py: 32, px: -34, lean: -7, thighR: 109.1, shinR: 37.4, footR: -37.4, thighL: 109.1, shinL: 37.4, footL: -37.4, armR: -25, foreR: 73, armL: -25, foreL: 73 }),
      F(0.5, { py: 32, px: -48, lean: -16, thighR: 89.2, shinR: 64.2, footR: -60, thighL: 89.2, shinL: 64.2, footL: -60, armR: -40, foreR: 81, armL: -40, foreL: 81 }),
      F(0.58, { py: 32, px: -48, lean: -16, thighR: 89.2, shinR: 64.2, footR: -60, thighL: 89.2, shinL: 64.2, footL: -60, armR: -40, foreR: 81, armL: -40, foreL: 81 }),
      F(0.7, { py: 32, px: -34, lean: -7, thighR: 109.1, shinR: 37.4, footR: -37.4, thighL: 109.1, shinL: 37.4, footL: -37.4, armR: -20, foreR: 70, armL: -20, foreL: 70 }),
      F(0.82, { py: 32, px: -18, lean: 4, thighR: 119, shinR: 16.4, footR: -16.4, thighL: 119, shinL: 16.4, footL: -16.4, armR: 0, foreR: 62, armL: 0, foreL: 62 }),
      F(0.92, { py: 32, px: -4, lean: 13, thighR: 121.5, shinR: -2.6, footR: 2.6, thighL: 121.5, shinL: -2.6, footL: 2.6, armR: 10, foreR: 58, armL: 10, foreL: 58 })
    ]
  },
  'jog-in-place': {
    name: '慢跑热身', en: 'Easy Jog', cat: '热身/灵活性', equip: '健身房/场地',
    muscles: ['quad', 'calf', 'core'], props: [], duration: 0.9, thumbT: 0.5, phase: 0,
    effort: () => 0.5,
    prepRx: { s: 1, r: '3分钟', rpe: 3, rest: 0 },
    cues: [
      '跑步机或场地轻松跑3分钟，配速以能完整说话为准',
      '步频轻快、落地轻：前脚掌先着地，膝盖微屈缓冲',
      '手臂屈肘约90°前后自然摆动，肩放松不耸',
      '爆发性训练日前慢跑别超5分钟，留住神经兴奋度'
    ],
    frames: [
      F(0, { py: 81, lean: 6, thighR: 30, shinR: -10, thighL: -20, shinL: -45, footL: -35, armR: -18, foreR: 62, armL: 24, foreL: 104 }),
      F(0.25, { py: 86, lean: 6, thighR: 5, shinR: -5, thighL: 5, shinL: -5, armR: 2, foreR: 82, armL: -2, foreL: 78 }),
      F(0.5, { py: 81, lean: 6, thighR: -20, shinR: -45, footR: -35, thighL: 30, shinL: -10, armR: 24, foreR: 104, armL: -18, foreL: 62 }),
      F(0.75, { py: 86, lean: 6, thighR: 5, shinR: -5, thighL: 5, shinL: -5, armR: 2, foreR: 82, armL: -2, foreL: 78 })
    ]
  },
  'march-in-place': {
    name: '原地踏步 / 高抬腿', en: 'March / High Knees', cat: '热身/灵活性', equip: '健身房/宿舍',
    muscles: ['quad', 'core', 'calf'], props: [], duration: 1.4, thumbT: 0, phase: 0,
    effort: () => 0.35,
    prepRx: { s: 1, r: '2–3分钟', rpe: 2, rest: 0 },
    cues: [
      '原地踏步唤醒身体，膝抬到髋高即成高抬腿，落地轻',
      '躯干直立不后仰，核心微收，手臂配合自然摆动',
      '如有不适，请暂停动作',
      '可加肩/髋绕环各10圈，把全身关节活动开'
    ],
    frames: [
      F(0, { py: 82, lean: 3, thighR: 75, shinR: -15, thighL: 0, shinL: 0, armR: -15, foreR: 50, armL: 20, foreL: 70 }),
      F(0.25, { py: 83, lean: 3, thighR: 20, shinR: -5, thighL: 20, shinL: -5, armR: 0, foreR: 60, armL: 0, foreL: 60 }),
      F(0.5, { py: 82, lean: 3, thighR: 0, shinR: 0, thighL: 75, shinL: -15, armR: 20, foreR: 70, armL: -15, foreL: 50 }),
      F(0.75, { py: 83, lean: 3, thighR: 20, shinR: -5, thighL: 20, shinL: -5, armR: 0, foreR: 60, armL: 0, foreL: 60 })
    ]
  },
  'hip-flexor-stretch': {
    name: '髋屈肌拉伸', en: 'Half-Kneeling Hip Flexor Stretch', cat: '热身/灵活性', equip: '健身房/宿舍',
    muscles: ['core', 'quad'], props: [{ type: 'mat' }], duration: 3.5, thumbT: 0.5, phase: 0,
    effort: () => 0.25,
    prepRx: { s: 1, r: '30秒/侧', rpe: 2, rest: 0 },
    cues: [
      '半跪姿：前腿大腿接近平行地面、小腿垂直，后膝跪在髋正下方',
      '先收尾骨（骨盆后倾）再重心前移，髋前侧有拉伸感即可，不追求幅度',
      '躯干直立不塌腰，手扶前膝保持平衡；每侧30秒，深呼吸',
      '久坐+打球后髋屈肌紧张，拉开它深蹲和步幅都更顺'
    ],
    frames: [
      F(0, { py: 40, lean: 12, thighR: 89, shinR: -10, footR: 10, thighL: -18, shinL: -100, footL: -50, armR: 13, foreR: 58, armL: 13, foreL: 58 }),
      F(0.5, { py: 40, lean: 18, thighR: 89, shinR: -10, footR: 10, thighL: -18, shinL: -100, footL: -50, armR: 16, foreR: 62, armL: 16, foreL: 62 }),
      F(0.65, { py: 40, lean: 18, thighR: 89, shinR: -10, footR: 10, thighL: -18, shinL: -100, footL: -50, armR: 16, foreR: 62, armL: 16, foreL: 62 })
    ]
  },
  'bw-squat': {
    name: '徒手深蹲', en: 'Bodyweight Squat', cat: '热身/灵活性', equip: '健身房/宿舍',
    muscles: ['quad', 'glute', 'core'], props: [], duration: 3, thumbT: 0.5,
    prepRx: { s: 2, r: '10', rpe: 4, rest: 30 },
    cues: [
      '手臂前平举帮助平衡，脚尖外展15–30°，膝对准第二脚趾',
      '慢下慢上找动作模式：髋膝同时屈，蹲到无痛深度',
      '脚跟全程踩实，起身想着"把地板推开"',
      '热身后两组即可，不追求深度和速度，为正式组铺垫'
    ],
    frames: [
      F(0, { py: 82, lean: 4, armR: 75, foreR: 80, armL: 73, foreL: 78 }),
      F(0.5, { py: 45, px: -6, lean: 30, thighR: 68, shinR: -54, thighL: 64, shinL: -50, armR: 80, foreR: 85, armL: 78, foreL: 83 }),
      F(0.62, { py: 45, px: -6, lean: 30, thighR: 68, shinR: -54, thighL: 64, shinL: -50, armR: 80, foreR: 85, armL: 78, foreL: 83 })
    ]
  },
  'band-lateral-walk': {
    name: '弹力带侧走', en: 'Band Lateral Walk', cat: '热身/灵活性', equip: '健身房/宿舍',
    muscles: ['glute', 'quad'], props: [{ type: 'knee-band' }], duration: 2.4, thumbT: 0.25, phase: 0,
    effort: () => 0.45,
    prepRx: { s: 2, r: '10步/侧', rpe: 4, rest: 30 },
    cues: [
      '短环形带套在膝上方，四分之一蹲位（膝屈约30–40°）保持住',
      '向侧方横移：一步一撑，带始终有张力，膝不内扣',
      '臀中肌发力感在髋外侧——这是防守滑步和落地稳定的关键肌肉',
      '每侧10步×2组，做完臀部微酸就对了'
    ],
    frames: [
      F(0, { py: 60, px: -10, lean: 12, thighR: 26, shinR: -22, thighL: 20, shinL: -18, armR: 55, foreR: 70, armL: 53, foreL: 68 }),
      F(0.25, { py: 60, px: -3, lean: 12, thighR: 48, shinR: -30, thighL: 14, shinL: -14, armR: 55, foreR: 70, armL: 53, foreL: 68 }),
      F(0.5, { py: 60, px: 6, lean: 12, thighR: 26, shinR: -22, thighL: 20, shinL: -18, armR: 55, foreR: 70, armL: 53, foreL: 68 }),
      F(0.75, { py: 60, px: 0, lean: 12, thighR: 16, shinR: -14, thighL: 46, shinL: -28, armR: 55, foreR: 70, armL: 53, foreL: 68 })
    ]
  },
  'shoulder-circles': {
    name: '肩绕环', en: 'Shoulder Circles', cat: '热身/灵活性', equip: '健身房/宿舍',
    muscles: ['shoulder', 'traps'], props: [], duration: 2.5, thumbT: 0.25, phase: 0,
    effort: () => 0.3,
    prepRx: { s: 1, r: '前后各10圈', rpe: 2, rest: 0 },
    cues: [
      '手臂伸直或微屈，以肩为轴画圆：前→上→后→下',
      '幅度由小到大，速度放慢，感受肩胛骨跟着活动',
      '前后各10圈；肩前侧不适就缩小幅度',
      '上肢课前把肩袖和肩胛唤醒，卧推推举更稳'
    ],
    frames: [
      F(0, { py: 82, lean: 3, armR: 20, foreR: 35, armL: 20, foreL: 35 }),
      F(0.25, { py: 82, lean: 3, armR: 90, foreR: 100, armL: 90, foreL: 100 }),
      F(0.5, { py: 82, lean: 3, armR: 160, foreR: 175, armL: 160, foreL: 175 }),
      F(0.75, { py: 82, lean: 3, armR: 90, foreR: 175, armL: 90, foreL: 175 })
    ]
  },
  'leg-swing': {
    name: '腿摆 / 动态拉伸', en: 'Leg Swings', cat: '热身/灵活性', equip: '健身房/宿舍',
    muscles: ['ham', 'glute', 'core'], props: [], duration: 2.2, thumbT: 0.5, phase: 0,
    effort: () => 0.3,
    prepRx: { s: 1, r: '10次/侧', rpe: 2, rest: 0 },
    cues: [
      '单腿站稳（可扶墙），另一腿前后摆动：后摆伸髋、前摆屈髋',
      '幅度渐增、控制摆动不甩腰，躯干保持直立',
      '每侧10次；也可做侧向摆腿激活内收肌',
      '动态拉伸放在训练前，静态长拉伸留到训练后'
    ],
    frames: [
      F(0, { py: 82, lean: 3, thighR: -28, shinR: -35, thighL: 2, shinL: 0, armR: 55, foreR: 60, armL: -45, foreL: -40 }),
      F(0.5, { py: 82, lean: 2, thighR: 55, shinR: 20, thighL: 2, shinL: 0, armR: 55, foreR: 60, armL: -45, foreL: -40 })
    ]
  }
});

const EX_IDS = Object.keys(EX);
const CATS = ['全部', '下肢', '上肢', '爆发/专项', '核心/养护', '热身/灵活性'];

/* ============================================================
 * 新手起始重量参考（首次试重示例）
 * 原则：能标准完成12次且还剩2–3次余量；轻松超过15次→加一档
 * gear = 该动作所需器械（用于每日器械清单自动汇总）
 * ============================================================ */
const START_GEAR = {
  'goblet-squat':      { start: '8–12kg（单只哑铃竖抱）', gear: ['哑铃'] },
  'db-rdl':            { start: '每手 6–8kg', gear: ['哑铃'] },
  'split-squat':       { start: '先徒手；稳了每手 4–6kg', gear: ['哑铃'] },
  'glute-bridge':      { start: '徒手；进阶髋部放 8–10kg', gear: ['瑜伽垫'] },
  'calf-raise':        { start: '每手 6–8kg（或徒手慢速）', gear: ['哑铃'] },
  'lateral-lunge':     { start: '徒手；顺了每手 4–6kg', gear: [] },
  'db-bench':          { start: '每手 5–7.5kg', gear: ['哑铃', '平板凳'] },
  'lat-pulldown':      { start: '20–25kg（配重片）', gear: ['高位下拉器'] },
  'db-shoulder-press': { start: '每手 4–6kg', gear: ['哑铃'] },
  'band-face-pull':    { start: '轻阻力带（能标准做20次）', gear: ['弹力带'] },
  'kb-swing':          { start: '8–12kg 壶铃（先学动作）', gear: ['壶铃'] },
  'step-up':           { start: '徒手，箱高 15–20cm', gear: ['跳箱(15–35cm)'] },
  'pogo-jump':         { start: '自重，小幅快弹', gear: [] },
  'farmer-carry':      { start: '每手 10–12kg', gear: ['哑铃'] },
  'plank':             { start: '自重 30–40秒', gear: ['瑜伽垫'] },
  'dead-bug':          { start: '自重慢速', gear: ['瑜伽垫'] },
  'wall-sit':          { start: '自重 30–45秒', gear: ['墙面'] },
  'band-pull-apart':   { start: '轻阻力带', gear: ['弹力带'] },
  'foam-roll-quad':    { start: '泡沫轴 + 自重', gear: ['泡沫轴', '瑜伽垫'] },
  /* 高手动作：主项重量按问卷1RM百分比计算，此处为无数据时的兜底参考 */
  'bb-squat':          { start: '按1RM%计算（无数据先空杆×10试重）', gear: ['杠铃', '深蹲架'] },
  'bb-bench':          { start: '按1RM%计算（无数据先空杆×10试重）', gear: ['杠铃', '卧推架', '平板凳'] },
  'bb-deadlift':       { start: '按1RM%计算（无数据先40–60kg试重）', gear: ['杠铃'] },
  'bb-rdl':            { start: '硬拉重量的60–70%', gear: ['杠铃'] },
  'bb-row':            { start: '卧推重量的60–70%', gear: ['杠铃'] },
  'bb-ohp':            { start: '按1RM%计算（无数据先空杆×8试重）', gear: ['杠铃'] },
  'pull-up':           { start: '自重；12+个后负重', gear: ['引体向上杆'] },
  'dip':               { start: '自重；15+个后负重', gear: ['双杠'] },
  'hip-thrust':        { start: '40–60kg起（含杆）', gear: ['杠铃', '平板凳', '杠铃护垫'] },
  'cable-row':         { start: '配重片 30–45kg', gear: ['低位划船器'] },
  'cable-pushdown':    { start: '配重片 15–25kg', gear: ['高位绳索器'] },
  'db-curl':           { start: '每手 8–12kg', gear: ['哑铃'] },
  'db-row':            { start: '每手 16–24kg', gear: ['哑铃', '平板凳'] },
  'hanging-leg-raise': { start: '自重慢速', gear: ['引体向上杆'] },
  'push-up':           { start: '自重；进阶脚垫高', gear: ['瑜伽垫'] },
  /* 热身/灵活性：无负重，参考"强度"而非重量 */
  'cardio-bike':       { start: '低阻力 · 能说话的强度', gear: ['单车/椭圆机'] },
  'cardio-row':        { start: '低阻力 · 轻松拉桨', gear: ['划船机'] },
  'jog-in-place':      { start: '轻松配速 · 微微出汗', gear: [] },
  'march-in-place':    { start: '自重 · 膝抬到髋高', gear: [] },
  'hip-flexor-stretch':{ start: '自重 · 拉伸感不疼痛', gear: ['瑜伽垫'] },
  'bw-squat':          { start: '自重慢速', gear: [] },
  'band-lateral-walk': { start: '轻阻力短带', gear: ['弹力带'] },
  'shoulder-circles':  { start: '自重 · 幅度由小到大', gear: [] },
  'leg-swing':         { start: '自重 · 控制摆动', gear: [] }
};
for (const id in START_GEAR) Object.assign(EX[id], START_GEAR[id]);