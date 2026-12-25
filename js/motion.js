'use strict';

// Side-view rig. Coordinates are in body units, positive y is up.
// Keyframe angles are absolute, measured forward from the downward vertical.
const Motion = (() => {
  const rad = Math.PI / 180;
  const add = ([x,y], dx, dy) => [x + dx, y + dy];
  const limb = (base, length, angle) => add(base, length * Math.sin(angle * rad), -length * Math.cos(angle * rad));
  const mid = (a,b) => [(a[0]+b[0])/2, (a[1]+b[1])/2];
  const smooth = t => t*t*(3 - 2*t);
  const hold = id => ['wall-sit', 'plank'].includes(id);
  const fixedFeet = new Set(['goblet-squat','bb-squat','bw-squat','db-rdl','bb-rdl','bb-deadlift',
    'kb-swing','split-squat','bb-row','db-shoulder-press','db-curl','bb-ohp','cable-pushdown','band-face-pull']);

  // Two equal rigid segments meeting at a joint, with an explicit bending side.
  function joint(a,b,length,side) {
    const dx = b[0]-a[0], dy = b[1]-a[1], d = Math.hypot(dx,dy);
    const k = side * Math.sqrt(Math.max(0,length*length - d*d/4)) / Math.max(d,0.01);
    return add(mid(a,b), -dy*k, dx*k);
  }

  // Cyclic monotone Hermite interpolation preserves holds without angular overshoot.
  function sample(frames, t) {
    const n = frames.length;
    let i = n - 1;
    while (i > 0 && t < frames[i].t) i--;
    const at = j => frames[(j+n)%n];
    const span = j => (at(j+1).t - at(j).t + 1) % 1 || 1;
    const a = at(i), b = at(i+1), dt = span(i);
    const u = (t - a.t)/dt;
    const p = {};
    for (const key of new Set([...Object.keys(a.p), ...Object.keys(b.p)])) {
      const value = j => at(j).p[key] ?? 0;
      const slope = j => (value(j+1)-value(j))/span(j);
      const tangent = j => {
        const l = slope(j-1), r = slope(j);
        return l*r <= 0 ? 0 : 2*l*r/(l+r);
      };
      p[key] = value(i) + smooth(u)*(value(i+1)-value(i)) +
        dt*u*(1-u)*((1-u)*tangent(i)-u*tangent(i+1));
    }
    return p;
  }

  function pose(id, ex, t) {
    const p = sample(ex.frames,t);
    const rot = p.rot || 0;
    const phase = 2*Math.PI*t;
    // Keep the constrained limbs on the same hold and return as the torso.
    const depth = verbs[id] ? smooth(Math.min(1, t/ex.frames[1].t, (1-t)/(1-ex.frames[2].t))) :
      (1-Math.cos(phase))/2;
    const bend = (p.lean || 0)+rot;
    const squat = ['goblet-squat','bw-squat','bb-squat'].includes(id);
    const bench = id.endsWith('-bench');
    const lateral = id === 'band-lateral-walk' || id === 'lateral-lunge';
    let hip = [p.px || 0,p.py];
    if (squat) hip = [-3 - 27*(82-p.py)/37, p.py];
    if (id.endsWith('-rdl')) hip = [-3 - (p.lean-6)*0.34, 81 - (p.lean-6)*0.1];
    if (id === 'bb-deadlift') hip = [-3 - (82-p.py)*0.65, p.py];
    if (id === 'kb-swing') hip = [-4 - p.lean*0.34, 81-p.lean*0.21];
    if (id === 'step-up') hip = [p.px, p.py];
    if (id === 'lateral-lunge') hip = [33*depth,78-24*depth];
    if (id === 'band-lateral-walk') hip = [p.px,73];
    if (id === 'split-squat') hip = [0,p.py];
    if (id === 'pull-up') hip = [0,47 + (p.py-47)*0.87];
    if (id === 'dip') hip = [0,79+(p.py-65)*0.63];
    const bridge = ['glute-bridge','hip-thrust'].includes(id);
    let shoulder = limb(hip,51,180-bend);
    if (bridge) {
      shoulder = [-48,id === 'hip-thrust' ? 46 : 10];
      const rise = p.py-shoulder[1];
      hip = add(shoulder,Math.sqrt(51*51-rise*rise),rise);
    }
    if (bench) { hip = [0,45]; shoulder = [-51,45]; }
    if (id === 'push-up' || id === 'plank') {
      const height = id === 'plank' ? p.py+5 : 14 + (p.py-12)*3.9;
      const angle = Math.asin((height-7)/133);
      hip = [-82+82*Math.cos(angle), 7+82*Math.sin(angle)];
      shoulder = [-82+133*Math.cos(angle), height];
    }
    if (lateral) shoulder = add(hip,0,49);
    const head = bridge || bench ? add(shoulder,-18,1) :
      limb(shoulder,19,180-bend-(p.head || 0));
    const parts = { hip, shoulder, head };
    for (const side of ['L','R']) {
      const right = side === 'R', sign = right ? 1 : -1;
      const root = add(hip,sign*(lateral ? 9 : 2),0);
      const top = add(shoulder,sign*(lateral ? 16 : 2),0);
      const angle = key => (p[key+side] || 0)-rot;
      let knee = limb(root,41,angle('thigh')), ankle = limb(knee,41,angle('shin'));
      let elbow = limb(top,26,angle('arm')), hand = limb(elbow,25,angle('fore'));
      if (fixedFeet.has(id)) {
        ankle = id === 'split-squat' ? [right ? 33 : -39,right ? 4 : 11] : [sign*3,4];
        knee = joint(root,ankle,41,1);
        if (id === 'split-squat' && !right) {
          ankle = [-43,15];
          knee = joint(root,ankle,41,1);
        }
      }
      if (id === 'step-up') {
        ankle = right ? [29,39] : [-7 + p.px*0.9,4 + Math.max(0,p.py-82)];
        knee = joint(root,ankle,41,1);
      }
      if (bridge || bench) {
        ankle = [46+sign*2,4];
        knee = joint(root,ankle,41,1);
        if (bench) {
          const progress = (p.armR + (id === 'db-bench' ? 25 : 14))/(id === 'db-bench' ? 115 : 74);
          hand = add(top,9*(1-progress),13+37*progress);
          elbow = joint(top,hand,25, -1);
        } else {
          elbow = add(top,24,-1);
          hand = add(hip,6, id === 'hip-thrust' ? 8 : 0);
          if (id === 'glute-bridge') { elbow = add(top,24,-4); hand = add(top,49,-4); }
        }
      }
      if (id === 'push-up' || id === 'plank') {
        ankle = [-82,7];
        knee = mid(root, ankle);
        hand = [id === 'plank' ? 75 : 43,3];
        elbow = id === 'plank' ? [50,3] : joint(top,hand,26,-1);
      }
      if (id === 'shoulder-circles') {
        elbow = limb(top,26,360*t);
        hand = limb(elbow,25,360*t+5);
      }
      if (lateral) {
        const step = right ? smooth(Math.min(1,depth*2)) : smooth(Math.max(0,depth*2-1));
        ankle = id === 'lateral-lunge' ? [sign*47,4] : [sign*18-10+16*step,4+5*Math.sin(step*Math.PI)];
        knee = mid(root,ankle);
        if (id !== 'lateral-lunge' || right) knee[0] += sign*(id === 'lateral-lunge' ? 6 : 4);
        elbow = add(top,sign*5,-23);
        hand = add(shoulder,sign*3,-10);
      }
      if (id === 'band-pull-apart') {
        const spread = 15+48*depth;
        elbow = add(shoulder,sign*(13+spread)/2,-4);
        hand = add(shoulder,sign*spread,0);
      }
      if (id === 'pull-up' || id === 'hanging-leg-raise') {
        hand = [13+sign*2,147];
        elbow = joint(top,hand,26,1);
      }
      if (id === 'dip') {
        hand = [sign*2,104];
        elbow = joint(top,hand,26,-1);
      }
      if (id === 'goblet-squat') {
        hand = add(shoulder,14,-5);
        elbow = joint(top,hand,25,-1);
      }
      if (id === 'bb-squat') {
        hand = add(shoulder,-3,4);
        elbow = add(top,-15,-19);
      }
      if (id === 'band-face-pull') {
        hand = add(top,49-43*depth,6+7*depth);
        elbow = joint(top,hand,26,-1);
      }
      if (id === 'bb-row' || (id === 'db-row' && right)) {
        hand = add(top,-21*depth,-50+32*depth);
        elbow = joint(top,hand,25,-1);
      }
      if (id === 'bb-deadlift') {
        hand = [6,top[1]-49];
        elbow = mid(top,hand);
      }
      if (id === 'lat-pulldown') {
        hand = [12,144-47*depth];
        elbow = joint(top,hand,26,1);
      }
      if (id === 'cardio-bike') {
        ankle = [11+sign*18*Math.sin(phase),25+sign*18*Math.cos(phase)];
        knee = joint(root,ankle,41,1);
        hand = [47,92]; elbow = joint(top,hand,26,-1);
      }
      if (id === 'cardio-row') {
        ankle = [47,15]; knee = joint(root,ankle,41,1);
      }
      parts[side] = { root, top, elbow, hand, knee, ankle };
    }
    return parts;
  }

  const tracks = new Map();
  function track(id,ex) {
    if (tracks.has(id)) return tracks.get(id);
    const poses = Array.from({length:60}, (_,i) => pose(id,ex,i/60));
    const points = poses.flatMap(p => [p.head, ...Object.values(p.L), ...Object.values(p.R)]);
    const xs = points.map(p=>p[0]), ys = points.map(p=>p[1]);
    const minX = Math.min(...xs)-16, maxX = Math.max(...xs)+16;
    const minY = Math.min(...ys)-9, maxY = Math.max(...ys)+15;
    const path = poses.map(p => {
      if (/squat|lunge|hip-thrust|bridge|calf|jump|carry|pull-up|dip|walk/.test(id)) return p.hip;
      if (/cardio-bike|dead-bug|march|jog|leg-|step-up/.test(id)) return p.R.ankle;
      if (/plank|foam-roll|push-up|wall-sit/.test(id)) return p.shoulder;
      return p.R.hand;
    });
    const result = { minX,maxX,minY,maxY,path,steps: lesson(id,ex) };
    tracks.set(id,result);
    return result;
  }

  const verbs = {
    'goblet-squat':'屈髋下蹲', 'bb-squat':'屈髋下蹲', 'bw-squat':'屈髋下蹲', 'split-squat':'垂直下蹲',
    'db-rdl':'屈髋后移', 'bb-rdl':'屈髋后移', 'bb-deadlift':'伸髋起身', 'calf-raise':'提起脚跟',
    'db-bench':'向上推起', 'bb-bench':'向上推起', 'bb-ohp':'向上推举', 'db-shoulder-press':'向上推举',
    'dip':'屈肘下降', 'push-up':'屈肘下降', 'pull-up':'屈肘上拉', 'hip-thrust':'伸髋上抬',
    'glute-bridge':'抬起髋部', 'lat-pulldown':'屈肘下拉', 'step-up':'登阶起身', 'db-curl':'屈肘弯举',
    'bb-row':'向躯干拉', 'db-row':'向躯干拉', 'cable-row':'向躯干拉', 'cable-pushdown':'伸肘下压',
    'lateral-lunge':'侧移下蹲', 'band-face-pull':'拉向面部', 'band-pull-apart':'向两侧拉开',
    'hanging-leg-raise':'向前抬腿', 'hip-flexor-stretch':'重心前移'
  };

  // Named landmarks for cyclic movements, shared by both players and the canvas.
  const landmarks = {
    'kb-swing': ['起始','后摆','前摆','回落'],
    'pogo-jump': ['起跳','腾空','落地'],
    'farmer-carry': ['迈步','移重心','换脚','移重心'],
    'dead-bug': ['起始','一侧伸展','收回','换侧伸展'],
    'foam-roll-quad': ['起点','另一端'],
    'jog-in-place': ['抬腿','腾空','换腿','腾空'],
    'march-in-place': ['抬腿','落脚','换腿','落脚'],
    'band-lateral-walk': ['起始','侧跨','跟步','反向'],
    'shoulder-circles': ['下方','前方','上方','后方'],
    'leg-swing': ['后摆','前摆']
  };
  function lesson(id,ex) {
    const frames = ex.frames;
    if (hold(id)) return [{ t: 0, label: '保持姿势' }];
    if (verbs[id]) return [
      { t: 0, label: '起始' }, { t: frames[1].t/2, start: 0.04, label: verbs[id] },
      { t: frames[1].t, label: '关键位' }, { t: (1+frames[2].t)/2, start: frames[2].t, label: '还原' }
    ];
    if (id === 'cardio-bike') return ['上方','前方','下方','后方'].map((label,i) => ({ t: i/4, label }));
    if (id === 'cardio-row') return ['起始','蹬腿','收桨','回桨'].map((label,i) =>
      ({ t: frames[[0,1,4,6][i]].t, label }));
    return frames.map(({t},i) => ({ t, label: landmarks[id]?.[i] || '阶段 ' + (i+1) }));
  }

  // A pause lands inside a movement. The highlight starts when the movement begins.
  const stepAt = (steps,t) => steps.findLastIndex(step => (step.start ?? step.t) <= t);

  function render(ctx,w,h,ex,t,id,glow) {
    if (!w || !h) return;
    const { minX,maxX,minY,maxY,path,steps } = track(id,ex);
    const scale = Math.min((w-18)/(maxX-minX),(h-46)/(maxY-minY));
    if (scale <= 0) return;
    const { hip, shoulder, head, L, R } = pose(id,ex,t);
    const light = '#66f3ca', deep = '#387382', ink = '#102731', gold = '#ffc873';
    const [x,y] = R.hand;
    ctx.save();
    ctx.clearRect(0,0,w,h);
    const bg = ctx.createLinearGradient(0,0,0,h);
    bg.addColorStop(0,'#101d29'); bg.addColorStop(1,'#071014');
    ctx.fillStyle = bg; ctx.fillRect(0,0,w,h);
    ctx.translate(w/2 - scale*(minX+maxX)/2, h/2 + 9 + scale*(minY+maxY)/2);
    ctx.scale(scale,-scale);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    function stroke(points,width,color) {
      ctx.beginPath();
      points.forEach(([a,b],i) => i ? ctx.lineTo(a,b) : ctx.moveTo(a,b));
      ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
    }
    function dot([a,b],r,color) {
      ctx.beginPath(); ctx.arc(a,b,r,0,Math.PI*2); ctx.fillStyle=color; ctx.fill();
    }
    for (let i = minY; i <= maxY; i+=20) stroke([[minX,i],[maxX,i]],.5,'#19303a');
    const metal = '#547284';
    const floor = minY+4;
    stroke([[minX,floor],[maxX,floor]],1.2,metal);
    if (id === 'wall-sit') stroke([[-11,floor],[-11,head[1]+10]],4,metal);
    if (id.endsWith('-bench') || id === 'hip-thrust') {
      const end = id === 'hip-thrust' ? -41 : 10;
      stroke([[-74,33],[end,33]],8,metal);
      for (const x of [-65,end-5]) stroke([[x,32],[x,floor]],4,metal);
    }
    if (id === 'step-up') stroke([[15,0],[15,33],[50,33],[50,0]],3,metal);
    if (id === 'lat-pulldown' || id === 'cardio-bike') stroke([[-13,hip[1]-11],[8,hip[1]-11]],5,metal);
    if (id === 'cardio-row') stroke([[minX,19],[38,19]],3,metal);
    if (id === 'foam-roll-quad') dot([-20,10],10,metal);
    if (id === 'pull-up' || id === 'hanging-leg-raise') stroke([[-7,149],[23,149]],4,metal);
    if (id === 'dip') stroke([[0,floor],[0,104],[15,104]],4,metal);
    if (id === 'cardio-bike') {
      stroke([L.ankle,R.ankle],3,metal);
      stroke([[0,50], [11,25],[47,92]],3,metal);
      dot([11,25],6,metal);
    }
    if (/^cable|lat-pull|band-face|cardio-row/.test(id)) {
      stroke([R.hand,[id === 'lat-pulldown' ? x : maxX, /row/.test(id) ? 29 : maxY]],1.6,gold);
    }
    if (glow && !hold(id)) {
      ctx.setLineDash([1,3]);
      stroke([...path,path[0]],1.4,'#e8b86899');
      ctx.setLineDash([]);
    }
    function legs({root,knee,ankle},color) {
      stroke([root,knee],13,color);
      stroke([knee,ankle],9,color);
      stroke([ankle, add(ankle,11,-1)],6,color);
    }
    function arms({top,elbow,hand},color) {
      stroke([top,elbow],10,color); stroke([elbow,hand],7,color); dot(hand,4,color);
    }
    if (id === 'db-row') stroke([L.knee,L.hand],6,metal);
    if (['lateral-lunge','band-lateral-walk','band-pull-apart'].includes(id)) stroke([L.top,R.top],13,deep);
    legs(L,deep); arms(L,deep);
    stroke([hip,shoulder],20,'#257b78');
    stroke([hip,mid(hip,shoulder),shoulder],13,'#39b799');
    stroke([shoulder,head],8,deep); dot(head,11,'#a5c8ce');
    dot(limb(head,9,90-(ex.frames[0].p.rot || 0)),3,ink);
    legs(R,light);
    stroke([R.top,R.elbow,R.hand],13,ink);
    arms(R,light);
    for (const j of [hip,shoulder,R.knee,R.elbow]) { dot(j,4,ink); dot(j,2.3,glow ? gold : light); }
    if (id === 'band-lateral-walk') stroke([L.knee,R.knee],3,gold);
    if (id === 'band-pull-apart') stroke([L.hand,R.hand],2,gold);
    if (id === 'kb-swing') {
      const bell = add(R.hand,(x-R.elbow[0])*0.45,(y-R.elbow[1])*0.45);
      stroke([R.hand,bell],3,gold); dot(bell,8,gold);
    }
    if (id === 'hip-thrust') dot(add(hip,0,11),8,gold);
    if (ex.props.some(prop=>/barbell|dumbbell|goblet/.test(prop.type))) {
      dot(R.hand,8,gold); dot(R.hand,4,ink); dot(R.hand,1.8,gold);
    }
    ctx.restore();
    const phase = steps[stepAt(steps,t)].label;
    ctx.fillStyle = light; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(phase,12,20);
    if (glow && w>180) {
      ctx.fillStyle=gold; ctx.textAlign='right';
      ctx.fillText(ex.muscles.slice(0,2).map(m=>Fig.MUSCLE_LABEL[m] || m).join(' · '),w-12,20);
    }
    ctx.fillStyle = light; ctx.fillRect(0,h-3,w*t,3);
  }
  // 随阶段切换的短提示。未单独标注的动作保留目录中的准备要点。
  const prompts = {
    起跳:'保持小幅度，用脚踝完成轻弹。', 腾空:'保持身体平稳，不追求跳高。', 落地:'轻落地，膝盖不要锁死。',
    屈髋下蹲:'脚跟踩实，膝盖沿脚尖方向移动，避免内扣。', 垂直下蹲:'控制重心，保持前脚稳定。',
    屈髋后移:'臀部向后，保持背部稳定，不用弓背换取幅度。', 伸髋起身:'让重量靠近身体，双脚踩实。',
    提起脚跟:'缓慢抬起脚跟，不借弹力。', 向上推起:'手腕保持稳定，不用反弹推起重量。',
    向上推举:'躯干保持稳定，避免过度挺腰。', 屈肘下降:'缓慢屈肘，保持肩部稳定。',
    屈肘上拉:'避免摆动借力。', 伸髋上抬:'用臀部发力，避免腰部过伸。', 抬起髋部:'用臀部发力，避免腰部过伸。',
    屈肘下拉:'肘部向下走，不后仰借力。', 登阶起身:'前脚踩稳，避免后脚猛蹬。', 屈肘弯举:'保持上臂稳定，不甩动。',
    向躯干拉:'肘部向后，避免耸肩。', 伸肘下压:'保持上臂稳定，前臂向下。', 侧移下蹲:'臀部后移，脚掌踩实。',
    拉向面部:'控制阻力，避免耸肩。', 向两侧拉开:'稳定躯干，不向后仰。', 向前抬腿:'收紧腹部，不靠摇摆抬腿。',
    重心前移:'缓慢前移，避免腰部过伸。', 关键位:'在舒适范围内控制住姿势，不强求图示幅度。',
    还原:'控制速度回到起始姿势，不借惯性。', 收回:'控制回程，保持躯干稳定。', 换侧伸展:'缓慢换侧，不让腰部拱起。',
    一侧伸展:'对侧手脚缓慢伸展，保持腰背稳定。', 侧跨:'向侧面迈小步，保持弹力带张力。', 跟步:'缓慢跟步，不让双膝内扣。',
    蹬腿:'先蹬腿，手臂暂时伸直。', 收桨:'肘部向后，避免耸肩。', 回桨:'先伸臂再屈膝。', 另一端:'缓慢滚动，避开膝关节，疼痛请停止。'
  };
  function cue(id, label) {
    if (id === 'jog-in-place' && label === '腾空') return '保持小步幅，为轻落地做准备。';
    if (id.endsWith('squat') && label === '还原') return '脚掌踩实，髋膝一起伸展，避免顶腰。';
    return prompts[label];
  }
  return { render, pose, lesson, stepAt, cue };
})();
