const fs=require('fs'),assert=require('node:assert/strict'),read=f=>fs.readFileSync(f,'utf8')
const src=read('js/app.js')
function part(a,b){let i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i,a);return src.slice(i,j)}
function verifyAssets(cache, assets) {
  assert.match(cache, /^fitstudio-v\d+$/);
  const version = cache.slice('fitstudio-v'.length);
  const local = /<(?:link|script)\b[^>]*?\s(?:href|src)\s*=\s*["'](?:\.?\/)?((?:css|js)\/[^"']+)["']/gi;
  const refs = Array.from(read('index.html').matchAll(local), match => './' + match[1]);
  assert.ok(refs.some(u => u.startsWith('./js/')) && refs.some(u => u.startsWith('./css/')));
  const cached = assets.filter(u => /^\.\/(css|js)\//.test(u));
  assert.deepEqual(cached.sort(), refs.sort(), 'HTML and SW must include the same scripts and styles');
  for (const ref of [...refs, ...assets.filter(u => u.includes('.jpg'))]) {
    assert.equal(ref.slice(ref.indexOf('?')), '?v=' + version, ref);
  }
  assert.ok(read('js/figure.js').includes('.jpg?v=' + version + "'"));
  console.log('PASS matching SW, script, CSS and atlas versions', version);
}
const code=[
read('js/exercises.js'),read('js/figure.js'),read('js/motion.js'),read('js/training-tools.js'),
part('  function makePlayer','  const mainP'),part('  function bindControls','  bindControls(mainP'),part('  function normalize(', '  function loadStore('),
part('  const workClocks','  function previousLog'),
part('  function quickRecord','  function presetWeight'),
part('  function readSet','  function refreshAfterLog'),
part("  $('logQuickSave').onclick","  $('logUndoSet').onclick"),
part('  let timerInt','  /* iOS Safari'),
part('  function endRest','  /* ---------- 播放器控件'),
read('sw.js').split("self.addEventListener")[0]
].join('\n')
class NodeMock {
 constructor(){this.isConnected=true;this.children={};this.validity={valid:true};this.classList={toggle(){}}}
 get valueAsNumber(){return Number(this.value)}
 querySelector(s){return this.children[s]??=new NodeMock()}
 querySelectorAll(){return [this.querySelector('r'),this.querySelector('u')]}
 replaceChildren(){this.children={}} appendChild(x){this.line=x} after(x){this.box=x} click(){this.onclick()}
}
let now=10000,beeps=0,alerts=[],saved,logContext={id:'plank',date:'2026-12-13'},selDate=logContext.date,todayISO=selDate,profiles={active:'me'},PL={},lastQuickSaveAt=0
let els=new NodeMock(),$=id=>els.querySelector(id),document={createElement:()=>new NodeMock(),addEventListener(){}},isRo=()=>false,guard=()=>false,beep=()=>beeps++,vibrate=()=>{},unlockAudio=()=>{},toast=x=>alerts.push(x),setInterval=()=>1,clearInterval=()=>{},canWriteLog=()=>true,recordId=()=>'u',save=()=>saved=JSON.stringify(store),refreshAfterLog=()=>{},dayRx=()=>({rest:60}),renderQuickLog=()=>{},store
const Date = { now: () => now }
const Account = {user:null}
const session = new Map()
const sessionStorage = {
  setItem:(k,v)=>session.set(k,v), getItem:k=>session.get(k), removeItem:k=>session.delete(k)
}
let imageCalls=[],Image=class{complete=true;naturalHeight=302}
module.exports = eval(code+`
const old={d:'2026-11-12',id:'plank',w:0,r:38}
store=normalize({logs:[old]})
assert.deepEqual(setsOfRecord(old),[{w:0,r:38,rpe:0}])
for(let [r,n] of Object.entries({'2×10秒':10,'3分钟':180,'30–45秒':30,'每侧30秒×2':30,'60–90秒':60,'2–3分钟':120,'10次/侧':0,'25米':0,'20秒(快)':20,'8–12':0}))assert.equal(timeTarget(r),n,r)
const box=$('workClock'), q=x=>box.querySelector(x)
attachClock(box,['set','plank',0],30,'平板',true)
assert.equal($('quickReps').value,30)
q('.run').click();now+=200;q('.run').click()
assert.equal($('quickReps').value,'')
q('.reset').click()
assert.equal($('quickReps').value,30)
q('input').value=4;q('input').onchange()
const expectedEnd=now+60000
startTimer('wall-sit',60)
q('.run').click();now+=1400;updateWorkClocks();q('.run').click()
assert.equal($('quickReps').value,1);now+=4000;updateWorkClocks();assert.equal(q('[role=timer]').textContent,'0:03')
q('.run').click();now+=2700;updateWorkClocks();updateWorkClocks()
assert.equal(beeps,1);assert.equal($('quickReps').value,4);assert.equal(timerEnd,expectedEnd);assert.equal(timerId,'wall-sit')
q('.reset').click();assert.equal(q('[role=timer]').textContent,'0:04');assert.equal(timerId,'wall-sit')
stopTimer();q('.run').click();now+=2150;q('.run').click();$('quickWeight').value=0;$('logQuickSave').click()
assert.equal(JSON.parse(saved).logs[0].sets[0].r,2);assert.deepEqual(JSON.parse(saved).logs[1],old);assert.equal(timerId,'plank')
startTimer('plank',60)
now+=1250
$('btnTimerPause').click()
assert.equal(pausedMs,58750)
now+=60000
tickTimer()
assert.equal($('timerText').textContent,'0:59')
$('btnTimerPlus').click()
assert.equal($('timerText').textContent,'1:14')
const pausedSnapshot=session.get(restKey)
stopTimer()
session.set(restKey,pausedSnapshot)
restoreRest()
assert.equal(pausedMs,73750)
$('btnTimerMinus').click()
$('btnTimerPause').click()
assert.equal(timerEnd,now+58750)
const runningSnapshot=session.get(restKey)
stopTimer()
now+=5000
session.set(restKey,runningSnapshot)
restoreRest()
assert.equal(restLeft(),53750)
stopTimer()
for (const invalid of ['not-json',JSON.stringify({...JSON.parse(pausedSnapshot),profile:'other'}),
                       JSON.stringify({...JSON.parse(pausedSnapshot),account:'other'}),
                       JSON.stringify({...JSON.parse(pausedSnapshot),id:'constructor'}),runningSnapshot]) {
  now+=90000
  session.set(restKey,invalid)
  restoreRest()
  assert.equal(timerId,null)
  assert.equal(session.has(restKey),false)
}
startTimer('plank',10)
$('btnTimerPause').click()
$('btnTimerMinus').click()
assert.equal(timerId,null)
assert.equal(session.size,0)
console.log('PASS rest pause, adjust, resume, refresh, expiry and profile isolation')
const sessionPlan=()=>({items:[{id:'plank',rx:{r:'30秒'}}]})
const iso=d=>d,fromISO=d=>d
attachClock(box,['set','plank',1],30,'平板',true)
q('.run').click();now+=7000;q('.run').click()
const snapshot=JSON.parse(session.get(setClockKey))
assert.equal(snapshot.clocks.length,1)
const savedSet=snapshot.clocks[0]
workClocks.clear();restoreSetClocks()
assert.equal([...workClocks.values()][0].elapsed,7000)
for (const invalid of ['not-json', JSON.stringify({...snapshot,profile:'other'}), JSON.stringify({...snapshot,account:'other'}),
                       ...[{index:2},{id:'unknown'},{date:'invalid'},{elapsed:-1},{target:45},{limit:0},{from:now+1},
                           {changed:now-86400001}].map(change=>JSON.stringify({...snapshot,clocks:[{...savedSet,...change}]}))]) {
  workClocks.clear()
  session.set(setClockKey,invalid)
  restoreSetClocks()
  assert.equal(workClocks.size,0)
  assert.equal(session.has(setClockKey),false)
}
console.log('PASS set clock rejects mismatched account, profile, step, target, stale and invalid data')
const row=new NodeMock();mountStepClock(row,{t:'单车',d:'3分钟'},0,'prep')
assert.equal(row.box.clock.limit,180);row.box.querySelector('.run').click();now+=61000;tickTimer();updateWorkClocks()
assert.equal(timerId,null);assert.equal(row.box.querySelector('[role=timer]').textContent,'1:59')
row.box.querySelector('.run').click();row.box.line.querySelector('r').click()
assert.deepEqual(Object.values(store.stepSeconds[selDate]),[[61]])
store=normalize(JSON.parse(saved));assert.equal(TrainingTools.summarizeTrainingDays([selDate],store,setsOfRecord).get(selDate).timedRounds,true)
row.box.line.querySelector('u').click();assert.deepEqual(Object.values(store.stepSeconds[selDate]),[[]])
console.log('PASS clocks, pause/continue, reset, end once, overlapping rest, quick save, prior log, round save/undo, heatmap')
for (const id of EX_IDS) {
 let ctx={canvas:{},drawImage(img,x,y,w,h,l,top,width,height){assert(img.src.includes(id+'.jpg'));assert(ASSETS.includes('./'+img.src));assert(l>=0&&top>=0&&width<=this.w&&height<=this.h);imageCalls.push(x/302)},fillRect(){},clearRect(){},fillText(){},measureText(){return {width:120}}}
 for(const [w,h] of [[292,230],[350,320],[760,440],[156,132]]) {
  ctx.w=w;ctx.h=h
  for(let view of ['side','front','angle'])for(let t of [0,.5])Fig.render(ctx,w,h,EX[id],t,{id,view,glow:true})
  assert.deepEqual(imageCalls.slice(-6),[0,1,2,3,4,5])
 }
}
console.log('PASS',EX_IDS.length,'exercises',imageCalls.length,'frame calls')
const canvas={clientWidth:340,clientHeight:250,getContext:()=>({canvas:{},save(){},restore(){},createLinearGradient(){return {addColorStop(){}}},scale(){},translate(){},setLineDash(){},beginPath(){},lineTo(){},moveTo(){},stroke(){},arc(){},fill(){},setTransform(){},measureText(){return {width:155}},fillRect(){},clearRect(){},fillText(){},drawImage(){}})}
const player=makePlayer(canvas,$('scrub'));bindControls(player,$('play'),$('speed'),$('glow'));player.load('plank')
player.tick(100);player.tick(200);assert(player.t>0);$('play').click();const paused=player.t;player.tick(300);assert.equal(player.t,paused)
$('speed').click();assert.equal(player.speed,.5);$('speed').click();assert.equal(player.speed,2);$('play').click();player.tick(400);assert(player.t>paused)
console.log('PASS playback, pause, speed and resume')
verifyAssets(CACHE, ASSETS)
Promise.all(ASSETS.map(async u=>{let res=await fetch(new URL(u,process.env.TEST_ORIGIN));assert.equal(res.status,200,u);assert((await res.arrayBuffer()).byteLength>0)})).then(()=>console.log('PASS HTTP',ASSETS.length))
`)
