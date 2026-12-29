'use strict';

// Optional developer smoke test. Playwright and a local browser are not runtime dependencies.
const { chromium } = require('playwright');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const fs = require('node:fs');

for (const key of Object.keys(process.env)) {
  if (/^(FIT_|OPENAI_|SUPABASE_|SYNC_SECRET|HOST$|PORT$)/i.test(key)) delete process.env[key];
}
process.env.FIT_ACCOUNT_FILE = ':memory:';
process.env.FIT_PILOT_FILE = ':memory:';
process.env.FIT_AUTH_SECRET = randomUUID();
const server = require('../server');

async function main() {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
  const errors = [];
  try {
    console.log('Browser', browser.version());
    async function open(width, height, touch = false, skipGuide = true) {
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
      const page = await context.newPage();
      page.setDefaultTimeout(7000);
      page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
      page.on('console', m => {
        if (m.type() === 'error' && m.text().includes('Content Security Policy')) errors.push(m.text());
      });
      await page.goto(origin);
      if (skipGuide && await page.isVisible('#guideSkip')) await page.click('#guideSkip');
      await page.waitForFunction(() => navigator.serviceWorker.controller);
      await page.waitForSelector('#weekStrip > *');
      return page;
    }
    async function fillPlan(page) {
      await page.selectOption('#qSex', 'f');
      await page.fill('#qAge', '24');
      await page.fill('#qHeight', '166');
      await page.fill('#qWeight', '62.3');
      await page.selectOption('#qPrimary', 'strength');
      await page.selectOption('#qYears', '<1');
      await page.selectOption('#qDays', '3');
      await page.selectOption('#qMinutes', '45');
      await page.selectOption('#qGym', 'full');
      await page.locator('.qchips[data-group=inj] label').first().click();
    }
    // Route the entire project subpath to the test server. No external network.
    const pages = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1440, height: 960 } });
    const unexpected = [];
    const prefix = 'https://easitor.github.io/Fit_studio/';
    await pages.route('**/*', async route => {
      const url = route.request().url();
      if (!url.startsWith(prefix)) {
        unexpected.push(url);
        return route.abort();
      }
      const response = await fetch(origin + '/' + url.slice(prefix.length));
      return route.fulfill({ status: response.status, contentType: response.headers.get('content-type'),
        body: Buffer.from(await response.arrayBuffer()) });
    });
    await pages.goto(prefix);
    await pages.click('#guideSkip');
    await pages.click('[data-pilot]:visible');
    assert.ok(await pages.isHidden('#pilotOptions') && await pages.isVisible('#pilotCloud'));
    await pages.click('#pilotClose');
    await pages.click('.nav-item[data-page="sync"]');
    assert.ok(await pages.isHidden('#accountLogin') && await pages.isHidden('#legacySync'));
    assert.ok(await pages.isVisible('#pagesExport'));
    await pages.waitForLoadState('networkidle');
    assert.deepEqual(unexpected, []);
    await pages.close();
    console.log('PASS GitHub Pages project path, local backup and no API probes');
    await require('./pilot.cjs')(browser);
    await require('./keyboard.cjs')(open);
    await require('./capacity.cjs')(open);

    const trial = await browser.newPage({viewport:{width:320,height:568}});
    trial.setDefaultTimeout(7000);
    const events = [];
    trial.on('request', request => {
      if (request.url() === origin + '/api/pilot') events.push(request.method() === 'POST' ? request.postDataJSON() : null);
    });
    await trial.goto(origin + '/?pilot=1');
    assert.ok(await trial.isVisible('#pilotDialog') && await trial.isDisabled('#pilotJoin'));
    assert.ok(await trial.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(events, []);
    await trial.check('#pilotAdult');
    await trial.click('#pilotJoin');
    await trial.waitForSelector('#pilotStatus:text("已加入")');
    await trial.click('#pilotClose');
    await trial.click('#guideSkip');
    await trial.locator('#weekStrip > *').first().click();
    await trial.click('#btnStartWorkout');
    await trial.click('#logQuickSave');
    await trial.waitForFunction(() => JSON.parse(localStorage.getItem('fit_pilot_v1')).first > 0);
    await trial.reload();
    await trial.click('[data-pilot]:visible');
    assert.match(await trial.textContent('#pilotStatus'), /首组已计入/);
    await trial.click('#pilotLeave');
    await trial.waitForSelector('#pilotStatus:text("已删除")');
    assert.deepEqual(events.map(e => e.event), ['join','start','set','leave']);
    for (const e of events) assert.deepEqual(Object.keys(e).sort(), ['event','token']);
    assert.equal((await (await fetch(origin + '/api/pilot')).json()).joined,0);
    await trial.goto(origin + '/?pilot=stats');
    await trial.waitForSelector('#pilotCounts:text("样本不足")');
    assert.match(await trial.textContent('#pilotCounts'), /加入 0/);
    assert.equal(events.at(-1), null);
    await trial.close();
    console.log('PASS trial entry, consent, minimal payload and deletion');

    const gym = await open(1024, 576);
    await gym.locator('#weekStrip > *').first().click();
    await gym.click('#btnStartWorkout');
    await gym.click('#logHistory summary');
    await gym.waitForSelector('#logMore');
    const initial = await gym.locator('#logQuickSave').boundingBox();
    await gym.click('#logMore');
    assert.ok(await gym.locator('#logScroll').evaluate(box => box.scrollTop > 0));
    assert.equal((await gym.locator('#logQuickSave').boundingBox()).y, initial.y);
    await gym.click('#logShowDemo');
    const name = await gym.textContent('#mTitle');
    assert.equal(name, await gym.textContent('#logTitle'));
    assert.ok(await gym.textContent('#mBadge'));
    await gym.locator('.demo-box').evaluate(box => { box.scrollTop = box.scrollHeight; });
    assert.ok((await gym.locator('#mTitle').boundingBox()).y >= 0);
    await gym.click('#mNext');
    assert.notEqual(await gym.textContent('#mTitle'), name);
    assert.ok(await gym.textContent('#modalPhasesTip'));
    await gym.click('#mClose');
    await gym.click('#logClose');
    await gym.locator('.sidebar').evaluate(box => { box.scrollTop = box.scrollHeight; });
    await gym.waitForSelector('#navTop');
    await gym.press('#navTop', 'Home');
    assert.equal(await gym.locator('.sidebar').evaluate(box => box.scrollTop), 0);
    await gym.click('.sidebar [data-page="diet"]');
    const macros = await gym.locator('#dietMe .macro-num').allTextContents();
    const ranges = macros.slice(0,4).map(value => value.match(/\d+/g).map(Number));
    for (const i of [0,1]) assert.equal(ranges[0][i], (ranges[1][i]+ranges[2][i])*4 + ranges[3][i]*9);
    await gym.click('.sidebar [data-page="knee"]');
    assert.doesNotMatch(await gym.textContent('#page-knee'), /正常练|减重量|必做/);
    assert.match(await gym.textContent('#page-knee'), /无法承重.*就医/);
    await gym.click('.sidebar [data-page="advisor"]');
    await gym.selectOption('#advisorScope', 'long');
    await gym.fill('#advisorInput', '周五只能在宿舍练25分钟');
    await gym.click('#advisorSend');
    await gym.waitForSelector('#advisorProposal:not([hidden])');
    for (const id of ['advisorMessages','advisorProposal']) assert.match(await gym.textContent('#'+id), /宿舍.*约 \d+ 分钟/);
    await gym.fill('#advisorInput', '改成周六，只能练 15 分钟');
    await gym.click('#advisorSend');
    const revised = await gym.textContent('#advisorProposal');
    assert.match(revised, /周六.*宿舍/);
    assert.ok(Number(revised.match(/约 (\d+) 分钟/)[1]) <= 15);
    assert.ok(await gym.isHidden('#advisorActive'));
    await gym.clock.setFixedTime(new Date(2026, 11, 24, 9).getTime());
    await gym.reload();
    await gym.selectOption('#advisorScope', 'week');
    await gym.fill('#advisorDate', '2026-12-24');
    await gym.fill('#advisorInput', '明天只能在宿舍练 12 分钟');
    await gym.click('#advisorSend');
    const proposal = await gym.textContent('#advisorProposal');
    const estimate = Number(proposal.match(/约 (\d+) 分钟/)[1]);
    assert.match(proposal, /12-25 周五/);
    assert.ok(estimate <= 12);
    await gym.click('#advisorProposal button');
    await gym.click('.nav-item[data-page="train"]');
    await gym.locator('#weekStrip > *').nth(4).click();
    assert.equal(await gym.textContent('#sessionTitle'), '宿舍训练');
    assert.match(await gym.textContent('#sessionDurationStatus'), new RegExp('预计 ' + estimate + ' 分钟'));
    await gym.click('.nav-item[data-page="advisor"]');
    await gym.click('#advisorActive summary');
    await gym.click('#advisorActiveList button');
    await gym.click('.nav-item[data-page="train"]');
    assert.match(await gym.textContent('#sessionTitle'), /下肢力量/);
    await gym.context().close();
    console.log('PASS short viewport log dock, sticky demo name, sidebar Home and local advisor estimate');

    const focus = await open(390, 844, true);
    await focus.locator('#weekStrip > *').first().tap();
    await focus.context().setOffline(true);
    await focus.tap('#btnFocus');
    assert.ok(await focus.isVisible('.immersive #focusNext'));
    assert.match(await focus.textContent('#logTarget'), /0 kg/);
    const first = await focus.textContent('#logTitle');
    const planned = Number((await focus.textContent('#logSetProgress')).match(/\/ (\d+)/)[1]);
    for (let n=0; n<planned; n++) {
      if (n) await focus.waitForTimeout(470);
      await focus.tap('#logQuickSave');
      if (n+1<planned) await focus.tap('#btnTimer');
    }
    assert.match(await focus.textContent('#focusNext'), /休息结束自动/);
    assert.ok(await focus.isHidden('#logSetInputs'));
    assert.equal(await focus.textContent('#logSetTitle'), '计划组已完成');
    await focus.tap('#logUndoSet');
    assert.ok(await focus.isVisible('#logSetInputs'));
    assert.ok(await focus.isHidden('#restTimer'));
    assert.equal(await focus.textContent('#logTitle'), first);
    await focus.waitForTimeout(470);
    await focus.tap('#logQuickSave');
    // 只拨动该临时页面的时钟，触发与后台返回相同的到期逻辑。
    await focus.evaluate(() => {
      const now = Date.now;
      Date.now = () => now() + 3600000;
      document.dispatchEvent(new Event('visibilitychange'));
      Date.now = now;
    });
    assert.notEqual(await focus.textContent('#logTitle'), first);
    await focus.tap('#logClose');
    assert.match(await focus.textContent('#dayTotals'), new RegExp('1 个动作 · ' + planned + ' 组'));
    await focus.tap('#shareDay');
    assert.deepEqual(await focus.locator('#scoreCard').evaluate(canvas => [canvas.width,canvas.height]), [1080,1440]);
    const card = focus.waitForEvent('download');
    await focus.tap('#saveCard');
    const portrait = await card;
    assert.equal(portrait.suggestedFilename(), 'Fit-Studio.png');
    const pngSize = async download => {
      const png = fs.readFileSync(await download.path());
      return [png.readUInt32BE(16), png.readUInt32BE(20)];
    };
    assert.deepEqual(await pngSize(portrait), [1080, 1440]);
    await focus.setViewportSize({ width: 320, height: 568 });
    const square = focus.locator('#cardFormats button[value="1080"]');
    await square.tap();
    assert.equal(await square.getAttribute('aria-pressed'), 'true');
    assert.ok(await focus.locator('#shareDialog').evaluate(el => el.scrollWidth <= el.clientWidth));
    const squareDownload = focus.waitForEvent('download');
    await focus.tap('#saveCard');
    assert.deepEqual(await pngSize(await squareDownload), [1080, 1080]);
    await focus.tap('#shareClose');
    await focus.tap('#shareDay');
    assert.equal(await focus.getAttribute('#scoreCard', 'height'), '1440');
    await focus.tap('#shareClose');
    await focus.context().close();
    console.log('PASS offline immersive set, undo, rest transition and 3:4 / 1:1 PNG downloads');

    const dorm = await open(390, 844, true, false);
    const thursday = new Date(2026, 11, 24, 12).getTime();
    await dorm.clock.setFixedTime(thursday);
    await dorm.reload();
    await dorm.waitForSelector('#btnFocus');
    assert.match(await dorm.textContent('#todayPlan'), /分钟.*泡沫轴.*瑜伽垫/);
    await dorm.tap('#guideStart');
    assert.equal(await dorm.textContent('#logTitle'), '泡沫轴滚股四头');
    await dorm.tap('#workClock .run');
    await dorm.clock.setFixedTime(thursday + 60000);
    await dorm.waitForSelector('#workClock.time-up');
    assert.equal(await dorm.locator('#toast.show').count(), 0);
    assert.ok(await dorm.isHidden('#quickWeight') && await dorm.isHidden('#weightStep'));
    await dorm.tap('#addLoad');
    assert.equal(await dorm.inputValue('#quickWeight'), '0');
    assert.ok(await dorm.isVisible('#weightStep'));
    await dorm.tap('#logQuickSave');
    assert.match(await dorm.textContent('#timerExercise'), /切换倒计时/);
    assert.equal(await dorm.textContent('#timerText'), '0:05');
    assert.ok(await dorm.isHidden('#workClock'));
    assert.match(await dorm.textContent('#logLastSet'), /60 秒/);
    await dorm.tap('#logExtraSet');
    assert.ok(await dorm.isVisible('#workClock') && await dorm.isHidden('#restTimer'));
    assert.equal(await dorm.textContent('#logSetTitle'), '第 2 组');
    assert.equal(await dorm.evaluate(() => document.activeElement.id), 'quickReps');
    await dorm.tap('#logUndoSet');
    assert.ok(await dorm.isHidden('#restTimer'));
    await dorm.clock.setFixedTime(thursday + 66000);
    await dorm.tap('#logQuickSave');
    await dorm.clock.setFixedTime(thursday + 71000);
    await dorm.waitForFunction(() => document.getElementById('logTitle').textContent === '弹力带扩胸');
    assert.match(await dorm.textContent('#logQuickStatus'), /已完成 泡沫轴滚股四头/);
    assert.equal(await dorm.locator('#toast.show').count(), 0);
    assert.ok(await dorm.isVisible('#logSetInputs'));
    await dorm.tap('#addLoad');
    await dorm.fill('#quickWeight', '1.5');
    await dorm.tap('#logQuickSave');
    assert.ok(await dorm.isVisible('#quickWeight'));
    assert.equal(await dorm.inputValue('#quickWeight'), '1.5');
    assert.ok(await dorm.isVisible('#restTimer'));
    await dorm.tap('#logFinishExercise');
    assert.equal(await dorm.textContent('#logTitle'), '弹力带面拉');
    assert.ok(await dorm.isHidden('#restTimer') && await dorm.isEnabled('#logQuickSave'));
    assert.ok(await dorm.isHidden('#quickWeight'));
    assert.equal(await dorm.inputValue('#quickWeight'), '0');
    await dorm.tap('#logClose');
    assert.match(await dorm.textContent('#dayTotals'), /2 个动作 · 2 组/);
    await dorm.tap('#todayPlan');
    assert.ok(await dorm.locator('#equipCard').evaluate(el => el.open));
    await dorm.context().close();
    console.log('PASS guided first set, no-rest countdown, optional loads, manual advance and equipment');

    const resume = await open(320, 568, true);
    const setClock = async seconds => resume.clock.setFixedTime(thursday + seconds * 1000);
    const draft = () => resume.evaluate(() => JSON.parse(sessionStorage.getItem('fitstudio_set_clocks_v1')));
    await setClock(0);
    await resume.context().setOffline(true);
    await resume.reload();
    await resume.tap('#btnFocus');
    await resume.tap('#workClock .run');
    await setClock(19);
    await resume.tap('#workClock .run');
    assert.equal((await draft()).clocks[0].elapsed, 19000);
    await resume.reload();
    assert.match(await resume.textContent('#pendingClocks'), /已暂停/);
    await resume.tap('#pendingClocks button');
    assert.equal(await resume.inputValue('#quickReps'), '19');
    assert.ok(await resume.locator('#logTitle').evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + 4, r.y + 4));
    }));
    await resume.tap('#workClock .run');
    await setClock(29);
    await resume.reload();
    await resume.tap('#pendingClocks button');
    assert.equal(await resume.textContent('#workClock [role=timer]'), '0:31');
    await resume.tap('#workClock .run');
    await resume.tap('#logQuickSave');
    assert.equal(await draft(), null);
    await resume.tap('#logClose');
    assert.equal(await resume.textContent('#dailyStreak'), '1 天');
    assert.match(await resume.textContent('#volStats'), /1连续训练/);
    await resume.reload();
    for (const button of ['#btnStartWorkout', '#btnFocus']) {
      await resume.tap(button);
      assert.equal(await resume.textContent('#logSetTitle'), '计划组已完成');
      assert.ok(await resume.isHidden('#logQuickSave') && await resume.isVisible('#logFinishExercise'));
      assert.match(await resume.textContent('#logLastSet'), /29 秒/);
      if (button === '#btnStartWorkout') await resume.tap('#logClose');
    }
    await resume.tap('#logFinishExercise');
    assert.equal(await resume.textContent('#logTitle'), '弹力带扩胸');
    await resume.tap('#logClose');
    assert.match(await resume.textContent('#dayTotals'), /1 个动作 · 1 组/);
    await resume.context().close();
    console.log('PASS offline set clocks, unobstructed title, consistent streak and completion without duplicate sets');

    const timed = await open(390, 844, true);
    const midnight = new Date(2026, 11, 31, 23, 59, 45).getTime();
    await timed.clock.setFixedTime(midnight);
    await timed.reload();
    await timed.tap('#btnFocus');
    await timed.tap('#workClock .run');
    await timed.clock.setFixedTime(midnight + 65000);
    await timed.reload();
    await timed.tap('#pendingClocks button');
    assert.match(await timed.textContent('#logSessionDate'), /12月31日/);
    assert.equal(await timed.inputValue('#quickReps'), '60');
    await timed.tap('#workClock .reset');
    await timed.tap('#logClose');
    assert.ok(await timed.isHidden('#pendingClocks'));
    await timed.context().close();
    console.log('PASS elapsed set clock reopens on original date across year boundary without automatic logging');

    const completed = await open(320, 568, true);
    const monday = new Date(2026, 11, 28, 12).getTime();
    await completed.clock.setFixedTime(monday);
    await completed.reload();
    await completed.context().setOffline(true);
    await completed.tap('#prevTrainingWeek');
    assert.equal(await completed.textContent('#weekHeading'), '上周安排');
    await completed.locator('#weekStrip > *').nth(3).tap();
    assert.match(await completed.textContent('#sessionDate'), /12月24日/);
    assert.ok(await completed.locator('.training-week').evaluate(x => x.scrollWidth <= x.clientWidth));
    await completed.tap('#btnFocus');
    let count = 0;
    while (await completed.isVisible('#logModal') && count < 15) {
      await completed.clock.setFixedTime(monday + (++count) * 1000);
      await completed.tap('#logQuickSave');
      if (await completed.isVisible('#btnTimer')) await completed.tap('#btnTimer');
    }
    assert.equal(count, 10);
    assert.match(await completed.textContent('#sessionProgress'), /5 \/ 5/);
    assert.equal(await completed.getAttribute('#dayCard', 'data-counts'), '3,2,2,2,1');
    assert.ok(await completed.isVisible('#dayCard') && await completed.isHidden('#shareDialog'));
    assert.ok(await completed.locator('#shareDay').evaluate(x => x.scrollWidth <= x.clientWidth));
    await completed.tap('#shareDay');
    assert.ok(await completed.evaluate(() =>
      document.getElementById('scoreCard').toDataURL() === document.getElementById('dayCard').toDataURL()));
    await completed.waitForSelector('#saveCard:enabled');
    await completed.evaluate(() => {
      const score = document.getElementById('scoreCard');
      score.toBlob = callback => { window.finishOldCard = () => callback(null); };
      document.querySelector('#cardFormats button[value="1080"]').click();
      delete score.toBlob;
      document.getElementById('shareClose').click();
      document.getElementById('shareDay').click();
    });
    await completed.waitForSelector('#saveCard:enabled');
    await completed.evaluate(() => window.finishOldCard());
    assert.match(await completed.textContent('#shareInfo'), /本机生成/);
    await completed.tap('#shareClose');
    await completed.tap('#nextTrainingWeek');
    assert.ok(await completed.isHidden('#shareDay'));
    assert.equal(await completed.getAttribute('#dayCard','data-counts'), null);
    await completed.tap('#btnTrainingToday');
    assert.match(await completed.textContent('#sessionDate'), /今天.*12月28日/);
    await completed.context().close();
    console.log('PASS offline previous week, full five-exercise session, automatic local card and clearing on date change');

    const overnight = await open(390, 844, true);
    async function resumeOn(date) {
      await overnight.clock.setFixedTime(date.getTime());
      await overnight.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    }
    await resumeOn(new Date(2026, 11, 31, 23, 59));
    await overnight.tap('#btnFocus');
    await overnight.fill('#quickReps', '48');
    await resumeOn(new Date(2027, 0, 1, 0, 1));
    assert.equal(await overnight.inputValue('#quickReps'), '48');
    await overnight.tap('#logQuickSave');
    await overnight.tap('#logClose');
    assert.equal(await overnight.evaluate(() => JSON.parse(localStorage.getItem('fitstudio_v1')).logs[0].d), '2026-12-31');
    await overnight.tap('#btnTrainingToday');
    assert.match(await overnight.textContent('#sessionDate'), /今天.*1月1日/);
    await resumeOn(new Date(2027, 0, 2, 0, 1));
    assert.match(await overnight.textContent('#sessionDate'), /今天.*1月2日/);
    assert.equal(await overnight.inputValue('#advisorDate'), '2027-01-02');
    await overnight.tap('#openStreak');
    assert.match(await overnight.textContent('#heatmapMonth'), /2027 年 1 月/);
    assert.equal(await overnight.getAttribute('#heatmapGrid [aria-current=date]', 'data-date'), '2027-01-02');
    await overnight.context().close();
    console.log('PASS midnight keeps an active workout on its date and rolls idle calendar, month and planner forward');

    const personal = await open(390, 844, true, false);
    assert.equal(await personal.textContent('#guideNext'), '创建我的计划');
    assert.equal(await personal.textContent('#guideSkip'), '先看篮球示例');
    const exampleBefore = await personal.evaluate(() => localStorage.getItem('fitstudio_v1') || localStorage.getItem('fitstudio_v1:bak'));
    await personal.click('#guideNext');
    await personal.waitForSelector('#page-quiz.active');
    assert.equal(await personal.inputValue('#profileSel'), 'friend');
    assert.equal(await personal.locator('#profileSel option').count(), 2);
    for (const field of ['qSex', 'qAge', 'qHeight', 'qWeight', 'qYears', 'qPullups', 'qSleep']) {
      assert.equal(await personal.inputValue('#' + field), '');
    }
    for (const width of [320, 390]) {
      await personal.setViewportSize({ width, height: 844 });
      assert.ok(await personal.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(await personal.locator('#quizForm .qfield :is(input,select)').evaluateAll(fields =>
        fields.filter(field => field.offsetWidth).flatMap(field => {
          const box = field.getBoundingClientRect(), label = field.parentElement.getBoundingClientRect();
          return box.width <= label.width + 1 && box.height >= 43.5 && box.left >= 0 && box.right <= innerWidth + 1 ?
            [] : [{ id: field.id, width: box.width, label: label.width, height: box.height, right: box.right, viewport: innerWidth }];
        })), []);
      assert.ok((await personal.locator('#btnSaveQuiz').boundingBox()).height >= 44);
    }
    await personal.click('#btnSaveQuiz');
    assert.equal(await personal.locator(':focus').getAttribute('id'), 'qSex');
    assert.ok(await personal.isVisible('#qAgeError') && await personal.isVisible('#qInjError'));
    assert.equal(await personal.evaluate(() => JSON.parse(localStorage.getItem('fitstudio_data_friend'))?.planData ?? null), null);
    assert.match(await personal.textContent('#quizSource'), /默认/);
    assert.ok(await personal.isDisabled('#qSportLevel'));
    await personal.getByText('项目、强度与专项日').click();
    await personal.selectOption('#qSport', 'running');
    assert.ok(await personal.isEnabled('#qSportLevel'));
    await personal.selectOption('#qSport', 'none');
    assert.ok(await personal.isHidden('[data-group="sportDays"]'));
    await fillPlan(personal);
    await personal.fill('#qAge', '17.5');
    await personal.click('#btnSaveQuiz');
    assert.equal(await personal.locator(':focus').getAttribute('id'), 'qAge');
    assert.match(await personal.textContent('#qAgeError'), /整数/);
    await personal.fill('#qAge', '24');
    await personal.fill('#qName', '我的训练');
    await personal.getByText('当前力量水平（选填）').click();
    await personal.fill('#qPullups', '0');
    await personal.click('#bnMore');
    await personal.selectOption('#bnProfileSel', 'me');
    await personal.waitForSelector('#page-train.active');
    assert.ok(await personal.isVisible('#btnCreatePersonalPlan'));
    await personal.click('#btnCreatePersonalPlan');
    await personal.waitForSelector('#page-quiz.active');
    assert.equal(await personal.inputValue('#qName'), '我的训练');
    assert.equal(await personal.inputValue('#qPullups'), '0');
    await personal.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key === 'fitstudio_data_friend') throw new DOMException('simulated quota', 'QuotaExceededError');
        return original.call(this, key, value);
      };
      window.restoreQuizStorage = () => { Storage.prototype.setItem = original; };
    });
    let reviewed = '';
    personal.once('dialog', dialog => { reviewed = dialog.message(); return dialog.dismiss(); });
    await personal.click('#btnSaveQuiz');
    assert.match(reviewed, /62.3 kg/);
    assert.ok(await personal.isVisible('#page-quiz.active'));
    personal.once('dialog', dialog => dialog.accept());
    await personal.click('#btnSaveQuiz');
    assert.ok(await personal.isVisible('#page-quiz.active') && await personal.isVisible('#quizSaveError'));
    assert.ok(await personal.isVisible('#statusBar'));
    assert.equal(await personal.inputValue('#qWeight'), '62.3');
    assert.equal(await personal.evaluate(() => JSON.parse(localStorage.getItem('fitstudio_data_friend'))?.planData ?? null), null);
    await personal.evaluate(() => window.restoreQuizStorage());
    personal.once("dialog", dialog => dialog.accept());
    await personal.click('#btnSaveQuiz');
    await personal.waitForSelector('#page-train.active');
    assert.ok(await personal.isHidden('#exampleEntry'));
    const plan = await personal.evaluate(() => JSON.parse(localStorage.getItem('fitstudio_data_friend')).planData);
    assert.equal(plan.q.pullups, 0);
    assert.equal(plan.q.sleep, null);
    assert.equal(plan.q.weight, 62.3);
    assert.equal(plan.goals.find(goal => goal.label === '引体向上').target, '0 → 4个');
    await personal.locator('#weekStrip .day-card.gym').first().click();
    await personal.locator('#sessionList .s-log').first().click();
    await personal.fill('#quickWeight', '20');
    await personal.fill('#quickReps', '8');
    await personal.click('#logQuickSave');
    assert.match(await personal.textContent('#logQuickStatus'), /组已保存/);
    await personal.reload();
    await personal.waitForSelector('#page-train.active');
    assert.equal(await personal.inputValue('#profileSel'), 'friend');
    const saved = await personal.evaluate(() => JSON.parse(localStorage.getItem('fitstudio_data_friend')));
    assert.ok(saved.logs.some(row => row.sets?.some(set => set.w === 20 && set.r === 8)));
    assert.equal(await personal.evaluate(() => localStorage.getItem('fitstudio_v1') || localStorage.getItem('fitstudio_v1:bak')), exampleBefore);
    await personal.click('#bnMore');
    await personal.selectOption('#bnProfileSel', 'me');
    assert.equal(await personal.textContent('#btnCreatePersonalPlan'), '回到我的计划');
    await personal.click('#btnCreatePersonalPlan');
    await personal.waitForSelector('#page-train.active');
    assert.deepEqual(await personal.evaluate(() => JSON.parse(localStorage.getItem('fitstudio_data_friend')).planData), plan);
    await personal.click('#bnMore');
    await personal.getByRole('button', { name: /健身问卷/ }).click();
    assert.equal(await personal.inputValue('#qWeight'), '62.3');
    assert.equal(await personal.inputValue('#qPullups'), '0');
    await personal.fill('#qWeight', '63');
    await personal.click('#btnDiscardQuiz');
    assert.equal(await personal.inputValue('#qWeight'), '62.3');
    assert.equal(await personal.getAttribute('#quizForm', 'data-dirty'), 'false');
    await personal.context().close();
    console.log('PASS personal onboarding, required fields, mobile layout, draft retention, quota retry, first set and isolation');

    const sample = await open(390, 844, true);
    assert.equal(await sample.inputValue('#profileSel'), 'me');
    assert.ok(await sample.isVisible('#btnCreatePersonalPlan'));
    assert.equal(await sample.textContent('#btnCreatePersonalPlan'), '创建我的计划');
    await sample.click('#bnMore');
    await sample.getByRole('button', { name: /使用指南/ }).click();
    await sample.click('#btnReplayGuide');
    assert.equal(await sample.textContent('#guideNext'), '下一步 →');
    await sample.click('#guideNext');
    await sample.click('#guideNext');
    await sample.click('#guideNext');
    assert.ok(await sample.isHidden('#guideModal'));
    await sample.evaluate(() => history.replaceState(null, '', '#quiz'));
    await sample.reload();
    await sample.waitForSelector('#page-train.active');
    assert.equal(await sample.inputValue('#profileSel'), 'me');
    assert.ok(await sample.isVisible('#btnCreatePersonalPlan'));
    await sample.evaluate(() => {
      history.replaceState(null, '', location.pathname);
      localStorage.setItem('fitstudio_page_v1', 'quiz');
    });
    await sample.reload();
    await sample.waitForSelector('#page-train.active');
    assert.equal(await sample.inputValue('#profileSel'), 'me');
    await sample.click('#btnCreatePersonalPlan');
    await sample.waitForSelector('#page-quiz.active');
    assert.equal(await sample.inputValue('#profileSel'), 'friend');
    await fillPlan(sample);
    await sample.fill('#qName', '隔离草稿');
    const quizPeer = await sample.context().newPage();
    await quizPeer.goto(origin + '#quiz');
    await quizPeer.waitForSelector('#page-quiz.active');
    assert.equal(await quizPeer.inputValue('#profileSel'), 'friend');
    assert.equal(await quizPeer.inputValue('#qName'), '');
    await quizPeer.click('#bnMore');
    await quizPeer.selectOption('#bnProfileSel', 'me');
    await sample.waitForSelector('#page-train.active');
    assert.equal(await sample.inputValue('#profileSel'), 'me');
    await sample.locator('#quizForm').dispatchEvent('submit');
    assert.equal(await sample.evaluate(() => JSON.parse(localStorage.getItem('fitstudio_v1'))?.planData ?? null), null);
    assert.ok(await sample.isVisible('#btnCreatePersonalPlan'));
    await quizPeer.close();
    await sample.click('#btnCreatePersonalPlan');
    await sample.waitForSelector('#page-quiz.active');
    assert.equal(await sample.inputValue('#qName'), '隔离草稿');
    await sample.click('#bnMore');
    await sample.selectOption('#bnProfileSel', 'me');
    await sample.evaluate(() => {
      const reg = JSON.parse(localStorage.getItem('fitstudio_profiles'));
      reg.list.push({ id: 'other', name: '另一档案', kind: 'custom' });
      localStorage.setItem('fitstudio_profiles', JSON.stringify(reg));
    });
    await sample.reload();
    assert.equal(await sample.textContent('#btnCreatePersonalPlan'), '选择个人档案');
    await sample.click('#btnCreatePersonalPlan');
    assert.ok(await sample.isVisible('#bnSheet.open'));
    assert.equal(await sample.inputValue('#profileSel'), 'me');
    await sample.context().close();
    console.log('PASS basketball example onboarding, replay, quiz deep links and cross-tab draft isolation');

    const page = await open(1440, 960);
    const nav = name => page.click('.nav-item[data-page="' + name + '"]');
    const screenshot = async (p, name) => {
      if (!process.env.SCREENSHOTS) return;
      fs.mkdirSync('docs/images', { recursive: true });
      await p.screenshot({ animations: 'disabled', path: 'docs/images/' + name + '.png' });
    };
    await page.locator('#weekStrip > *').nth(4).click();
    await page.waitForSelector('.s-log');
    await screenshot(page, 'training');
    assert.match(await page.locator('#profileSel option:checked').textContent(), /示例/);
    await page.click('#trainingDemo summary');
    await page.waitForSelector('#mainPhases button');
    await page.locator('#mainPhases button').first().click();
    await page.click('#mainModes [data-view=side]');
    await page.click('#mainModes [data-view=motion]');
    await page.click('#trainingDemo summary');
    await page.click('#btnManualRest');
    await page.click('#btnTimer');
    for (const name of ['plan','library','equipment','diet','dorm','knee','guide','advisor','track']) {
      await nav(name);
      await page.waitForSelector('#page-' + name + '.active');
    }
    await page.fill('#liftWeight', '-1');
    await page.fill('#liftReps', '5');
    await page.click('#liftAdd');
    assert.match(await page.textContent('#toast'), /大于 0/);
    await page.fill('#liftWeight', '12.5');
    await page.fill('#liftReps', '5.5');
    await page.click('#liftAdd');
    assert.match(await page.textContent('#toast'), /正整数/);
    await page.fill('#liftReps', '5');
    await page.click('#liftAdd');
    await page.fill('#bwInput', '75.5');
    await page.click('#bwAdd');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#btnExport')]);
    const backup = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    assert.equal(backup.data.me.bw.at(-1).v, 75.5);
    assert.deepEqual(backup.data.me.lifts.map(row => [row.w, row.r]), [[12.5, 5]]);
    assert.equal(await page.textContent('#liftLog .lift-pr'), 'PR');
    console.log('PASS lift entry rejects negative weight and fractional repetitions');
    assert.ok(!('sync' in backup));
    const invalid = structuredClone(backup);
    invalid.data.me.logs = [null];
    await page.setInputFiles('#importFile', { name: 'invalid.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(invalid)) });
    await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('logs 第 1 条'));
    assert.equal(await page.textContent('#sideWeight'), '75.5');
    console.log('PASS invalid import identifies record before changing profile');
    backup.data.me.bw.at(-1).v = 74;
    page.once('dialog', dialog => dialog.accept());
    await page.setInputFiles('#importFile', { name: 'backup.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup)) });
    await page.waitForFunction(() => document.querySelector('#sideWeight').textContent === '74.0');
    await page.click('#toast .toast-act');
    assert.equal(await page.textContent('#sideWeight'), '75.5');
    const legacy = { app: 'fitstudio', entries: [{
      profile: { id: 'me', name: '示例', kind: 'me' },
      data: { bw: [{ d: '2026-01-01', v: 73 }], logs: [{ d: '2026-01-01', id: 'plank',
        sets: [{ w:0, r:25, unit:'秒' }], pain:true }] }
    }] };
    page.once('dialog', dialog => dialog.accept());
    await page.setInputFiles('#importFile', { name: 'legacy.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(legacy)) });
    await page.waitForFunction(() => document.querySelector('#sideWeight').textContent === '73.0');
    assert.equal(await page.locator('#profileSel option[value=friend]').count(), 1);
    await page.click('#toast .toast-act');
    assert.equal(await page.textContent('#sideWeight'), '75.5');
    console.log('PASS JSON and legacy backup import and undo');
    const portable = await open(390, 844, true);
    portable.once('dialog', dialog => dialog.accept());
    await portable.setInputFiles('#importFile', { name: 'legacy.json', mimeType:'application/json',
      buffer: Buffer.from(JSON.stringify(legacy)) });
    await portable.waitForSelector('#page-track.active');
    await portable.context().setOffline(true);
    const backupCard = portable.locator('.backup-card');
    assert.ok(await backupCard.evaluate(el => el.scrollWidth <= el.clientWidth));
    const [csv] = await Promise.all([portable.waitForEvent('download'), portable.click('#btnExportSets')]);
    assert.equal(fs.readFileSync(await csv.path(), 'utf8'),
      'date,exercise_id,set_index,weight_kg,amount,unit,rpe\r\n2026-01-01,plank,1,0,25,seconds,\r\n');
    await portable.context().close();
    console.log('PASS mobile offline CSV download after legacy import');
    await page.evaluate(() => {
      const profiles = JSON.parse(localStorage.getItem('fitstudio_profiles'));
      profiles.list.find(p => p.id === 'me').name = '我';
      localStorage.setItem('fitstudio_profiles', JSON.stringify(profiles));
    });
    await page.reload();
    await nav('train');
    assert.equal(await page.textContent('#btnTrainingProfile'), '我（篮球示例）');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fitstudio_profiles')).list[0].name), '我');
    await page.click('#btnAddProfile');
    await page.fill('#pmName', '力量计划');
    await page.click('#pmCreate');
    await page.waitForSelector('#page-quiz.active');
    const profileId = await page.inputValue('#profileSel');
    assert.match(profileId, /^p/);
    await page.fill('#qName', 'Test');
    await fillPlan(page);
    page.once('dialog', dialog => dialog.accept());
    await page.click('#btnSaveQuiz');
    await page.waitForSelector('#page-train.active');
    for (const enabled of [true, false]) {
      await page.click('#btnInjuryWeek');
      assert.equal(await page.getAttribute('#btnInjuryWeek', 'aria-pressed'), String(enabled));
      assert.match(await page.textContent('#toast'), enabled ? /伤病周已开启/ : /伤病周已关闭/);
      for (const id of ['toast', 'coachList', 'dayTips', 'sessionList']) {
        assert.doesNotMatch(await page.textContent('#' + id), /右手|伤手/);
      }
    }
    console.log('PASS new profile, questionnaire and injury mode on and off');
    const cleanProfile = await page.evaluate(id => localStorage.getItem('fitstudio_data_' + id), profileId);
    // Synthetic labels must remain plain text, even outside the backup importer.
    await page.evaluate(id => {
      const key = 'fitstudio_data_' + id;
      const doc = JSON.parse(localStorage.getItem(key));
      doc.planData.q.age = '<em data-test-label>age</em>';
      doc.planData.diet.eatTips = '<em data-test-label>sample</em>';
      doc.planData.diet.supp = ['<em data-test-label>sample</em>'];
      doc.lifts = [{ d: '2026-01-01', id: '<em data-test-label>sample</em>', w: 25, r: 8 }];
      localStorage.setItem(key, JSON.stringify(doc));
    }, profileId);
    await page.reload();
    await nav('diet');
    assert.equal(await page.locator('#dietCustom [data-test-label]').count(), 0);
    assert.ok((await page.textContent('#dietCustom')).includes('<em data-test-label>'));
    assert.ok((await page.textContent('#dietCustom')).includes('<em data-test-label>age</em>'));
    await nav('track');
    assert.equal(await page.locator('#liftLog [data-test-label]').count(), 0);
    assert.ok((await page.textContent('#liftLog')).includes('<em data-test-label>'));
    await page.selectOption('#profileSel', 'me');
    await page.evaluate(([id, raw]) => localStorage.setItem('fitstudio_data_' + id, raw), [profileId, cleanProfile]);
    console.log('PASS sample profile, in-workout motion controls and plain-text diet and lift rendering');
    console.log('PASS desktop navigation, rest timer, weight export and custom plan');

    const password = randomUUID();
    const manage = page.locator('#accountManage');
    const submissions = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (request.method() === 'POST' && /^\/api\/account\/(reset|password|recovery)$/.test(path)) {
        submissions.push({ path, fields: Object.keys(request.postDataJSON()).sort() });
      }
    });
    await manage.dispatchEvent('submit');
    assert.equal(await manage.locator('output').textContent(), '请先登录个人账号。');
    assert.ok(await manage.locator('button').isEnabled() && await manage.locator('select').isEnabled());
    assert.equal(submissions.length, 0);
    async function checkMismatch(form, value) {
      const count = submissions.length;
      const confirm = form.locator('[name=confirmPassword]');
      await confirm.fill(randomUUID());
      await form.locator('button').click();
      assert.equal(await form.locator('output').textContent(), '两次输入的新密码不一致。');
      assert.equal(submissions.length, count);
      assert.ok(await form.locator('button').isEnabled());
      await confirm.fill(value);
    }
    async function login(p, register, value = password) {
      await p.click('.nav-item[data-page="sync"]');
      await p.fill('#accountEmail', 'test@example.invalid');
      await p.fill('#accountPassword', value);
      if (register) await p.check('#accountImport');
      await Promise.all([p.waitForEvent('load'), p.click(register ? '#accountRegister' : '#accountLogin')]);
      await p.click('.nav-item[data-page="sync"]');
      await p.waitForFunction(() => document.querySelector('#accountStatus').textContent.includes('已同步'));
    }
    await login(page, true);
    const second = await open(1440, 960);
    await login(second, false);
    await second.click('.nav-item[data-page="train"]');
    assert.equal(await second.textContent('#sideWeight'), '75.5');
    console.log('PASS independent browser contexts, registration, login and SQLite synchronization');

    const tabPeer = await page.context().newPage();
    await tabPeer.goto(origin);
    await tabPeer.waitForFunction(() => document.querySelector('#accountStatus').textContent.includes('已同步'));
    await tabPeer.click('.nav-item[data-page="track"]');
    await tabPeer.fill('#bwInput', '76.5');
    await tabPeer.click('#bwAdd');
    await page.waitForFunction(() => document.querySelector('#sideWeight').textContent === '76.5');
    await tabPeer.close();
    console.log('PASS account-scoped weight update in a second tab');

    await second.context().setOffline(true);
    await second.click('.nav-item[data-page="track"]');
    await second.fill('#bwInput', '78.5');
    await second.click('#bwAdd');
    await second.click('.nav-item[data-page="sync"]');
    await nav('track');
    await page.fill('#bwInput', '77.5');
    await page.click('#bwAdd');
    await nav('sync');
    const pushed = page.waitForResponse(r => r.url().endsWith('/api/account/data') &&
      r.request().method() === 'PUT' && r.request().postDataJSON().document.fitstudio_v1.bw.at(-1).v === 77.5);
    await page.click('#accountSync');
    await pushed;
    await second.context().setOffline(false);
    await second.waitForSelector('#syncConflict');
    assert.match(await second.textContent('#statusBar'), /同步暂停/);
    assert.match(await second.textContent('#conflictRows'), /本机 · 78.5.*云端 · 77.5/);
    // 强制轮询与冲突面板重叠，避免在后台读取时接受一次无效点击。
    let unblock;
    const held = new Promise(resolve => { unblock = resolve; });
    await second.route('**/api/account/data', async route => {
      await held;
      await route.continue();
    }, { times: 1 });
    await second.click('#accountSync');
    try {
      await second.waitForSelector('#preferCloud:disabled');
      assert.ok(await second.isDisabled('#preferLocal'));
    } finally { unblock(); }
    await second.click('#preferCloud');
    await second.waitForSelector('#syncConflict', { state: 'hidden' });
    assert.equal(await second.textContent('#sideWeight'), '77.5');
    await second.click('#syncRecovery summary');
    const [alternate] = await Promise.all([second.waitForEvent('download'), second.click('#exportConflict')]);
    assert.equal(JSON.parse(fs.readFileSync(await alternate.path(), 'utf8')).data.me.bw.at(-1).v, 78.5);
    second.once('dialog', dialog => dialog.accept());
    await second.click('#undoConflict');
    await second.waitForSelector('#syncRecovery', { state: 'hidden' });
    assert.equal(await second.textContent('#sideWeight'), '78.5');
    console.log('PASS browser offline conflict, cloud selection, recovery download and undo');

    await page.click('#accountSecurity summary');
    assert.ok(await manage.locator('[name=confirmPassword]').isDisabled());
    await manage.locator('[name=password]').fill(password);
    await manage.locator('button').click();
    await page.waitForSelector('#recoveryResult');
    const code = await page.inputValue('#recoveryResult');
    assert.ok(code.length >= 30);
    await manage.locator('select').selectOption('revoke');
    await manage.locator('[name=password]').fill(password);
    await Promise.all([page.waitForEvent('load'), manage.locator('button').click()]);
    await nav('sync');
    await page.click('#accountResetPanel summary');
    const reset = page.locator('#accountResetForm');
    await reset.locator('[name=email]').fill('test@example.invalid');
    await reset.locator('[name=recoveryCode]').fill(code);
    const newPassword = randomUUID();
    await reset.locator('[name=password]').fill(newPassword);
    await checkMismatch(reset, newPassword);
    await reset.locator('button').click();
    await page.waitForFunction(() => document.querySelector('#accountResetForm output').textContent.includes('重置成功'));
    assert.equal(await reset.locator('[name=confirmPassword]').inputValue(), '');
    await login(page, false, newPassword);
    await page.click('#accountSecurity summary');
    await manage.locator('select').selectOption('password');
    await manage.locator('[name=password]').fill(newPassword);
    const changed = randomUUID();
    await manage.locator('[name=newPassword]').fill(changed);
    await checkMismatch(manage, changed);
    page.once('dialog', dialog => dialog.accept());
    await Promise.all([page.waitForEvent('load'), manage.locator('button').click()]);
    assert.deepEqual(submissions, [
      { path: '/api/account/recovery', fields: ['accountId', 'password'] },
      { path: '/api/account/reset', fields: ['email', 'password', 'recoveryCode'] },
      { path: '/api/account/password', fields: ['accountId', 'newPassword', 'password'] }
    ]);
    await login(page, false, changed);
    console.log('PASS signed-out guard, both password confirmations and unchanged request fields');
    await page.click('#accountSecurity summary');
    await manage.locator('select').selectOption('password');
    await manage.locator('[name=confirmPassword]').fill(randomUUID());
    await manage.locator('select').selectOption('delete');
    const hidden = manage.locator('[name=confirmPassword]');
    assert.ok(await hidden.isDisabled() && await hidden.isHidden());
    assert.equal(await hidden.inputValue(), '');
    await manage.locator('[name=password]').fill(changed);
    await manage.locator('[name=confirm]').fill('DELETE');
    page.once('dialog', dialog => dialog.accept());
    await Promise.all([page.waitForEvent('load'), manage.locator('button').click()]);
    await page.waitForSelector('#accountLogin');
    console.log('PASS browser recovery code, revoke, reset, relogin and delete');

    const partner = await open(390, 844);
    await partner.waitForFunction(() => navigator.serviceWorker.controller);
    await partner.evaluate(() => {
      localStorage.setItem('fitstudio_sync_v1', JSON.stringify({ code: 'A', deviceId: 'a', token: 'test' }));
      const reg = JSON.parse(localStorage.getItem('fitstudio_profiles'));
      reg.list.push({ cloud: true, id: 'cloud:b~me', name: 'B', kind: 'me' });
      localStorage.setItem('fitstudio_profiles', JSON.stringify(reg));
      localStorage.setItem('fitstudio_data_cloud:b~me', '{}');
      localStorage.setItem('fitstudio_v1', JSON.stringify({ bw: [{ d: '2025-05-01', v: 71 }] }));
    });
    await partner.context().setOffline(true);
    await partner.reload();
    await partner.click('#bnMore');
    await partner.getByRole('button', { name: /账号与同步/ }).click();
    await partner.click('#legacySync summary');
    partner.once('dialog', dialog => dialog.accept());
    await partner.click('#btnLeaveSpace');
    await partner.waitForSelector('#btnLeaveSpace', { state: 'detached' });
    assert.deepEqual(await partner.evaluate(() => [localStorage.getItem('fitstudio_sync_v1'),
      localStorage.getItem('fitstudio_data_cloud:b~me'), JSON.parse(localStorage.getItem('fitstudio_v1')).bw[0].v]),
    [null, null, 71]);
    await partner.context().close();
    console.log('PASS mobile offline leave removes partner cache and keeps personal records');

    const mobile = await open(390, 844, true);
    await mobile.click('.bn-item[data-page="library"]');
    await mobile.waitForFunction(() => document.querySelectorAll('#libGrid canvas').length === 43);
    await mobile.waitForFunction(() => {
      const canvas = document.querySelector('#libGrid canvas');
      return canvas.width === canvas.clientWidth && canvas.getContext('2d').getImageData(0,0,1,1).data[3] > 0;
    });
    await mobile.waitForLoadState('networkidle');
    await screenshot(mobile, 'library');
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    // The regular Playwright contexts are incognito. Use an ephemeral, non-incognito
    // profile for installation checks, with no writes to the user's browser profile.
    const pwa = await chromium.launchPersistentContext('', { executablePath: process.env.CHROME_PATH, headless: true });
    try {
      const tab = await pwa.newPage();
      await tab.goto(origin);
      await tab.waitForFunction(() => navigator.serviceWorker.controller);
      const session = await pwa.newCDPSession(tab);
      const result = await session.send('Page.getInstallabilityErrors');
      assert.deepEqual(result.installabilityErrors, []);
      console.log('PASS Chromium installation eligibility checks');
    } finally {
      await pwa.close();
    }
    await mobile.context().setOffline(true);
    await mobile.reload();
    await mobile.waitForSelector('#page-library.active');
    await mobile.click('.bn-item[data-page="track"]');
    await mobile.waitForSelector('#historyEmpty');
    assert.match(await mobile.textContent('#fatigueSignal'), /记录不足/);
    await mobile.evaluate(() => {
      const day = offset => {
        const d = new Date();
        d.setDate(d.getDate() - offset);
        return [d.getFullYear(), String(d.getMonth()+1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
      };
      const logs = [0, 1, 12].map(i => ({ d: day(i), id: 'goblet-squat',
        sets: [1,2].map(() => ({ w: i ? 12 : 15, r: 10, rpe: 9 })) }));
      localStorage.setItem('fitstudio_v1', JSON.stringify({ logs }));
    });
    await mobile.reload();
    await mobile.waitForSelector('#historyPanel');
    await mobile.setViewportSize({ width: 320, height: 700 });
    assert.equal(await mobile.locator('#perfChart i').count(), 28);
    await mobile.selectOption('#performanceSpan', '7');
    assert.equal(await mobile.locator('#perfChart i').count(), 7);
    assert.match(await mobile.textContent('#fatigueSignal'), /高用力/);
    assert.deepEqual((await mobile.locator('#perfNumbers strong').allTextContents()).slice(0,3), ['2', '4', '540']);
    assert.match(await mobile.textContent('#muscleBars'), /股四头肌4 组/);
    await mobile.selectOption('#muscleMetric', 'volume');
    assert.match(await mobile.textContent('#muscleBars'), /180 kg·次/);
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await mobile.click('#recentRecordTitle');
    await mobile.locator('#recordLinks button').first().click();
    assert.ok(await mobile.locator('.pr-panel').evaluate(el => el.open));
    await mobile.locator('#effortDays button').first().click();
    assert.match(await mobile.textContent('#heatmapDetailList'), /高用力 2 组/);
    await mobile.click('#jumpCalendar');
    await mobile.click('#heatmapNext');
    await mobile.locator('#heatmapGrid button.planned').first().click();
    assert.match(await mobile.textContent('#heatmapDetailStatus'), /计划预览/);
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await mobile.click('#openCalendarDay');
    await mobile.waitForSelector('#page-train.active');
    await mobile.click('.bn-item[data-page="track"]');
    await mobile.click('#heatmapToday');
    assert.equal(await mobile.getAttribute('.heatmap-cell[aria-current=date]', 'aria-pressed'), 'true');
    assert.match(await mobile.textContent('#heatmapDetailStatus'), /2 组/);
    const openHome = () => mobile.click('.bn-item[data-page="train"]');
    await openHome();
    await mobile.tap('#openRecovery');
    assert.ok(await mobile.locator('#fatigueTitle').evaluate(el => el === document.activeElement));
    await openHome();
    await mobile.tap('#openBreakthrough');
    assert.equal(await mobile.inputValue('#historyExercise'), 'goblet-squat');
    assert.ok(await mobile.locator('#prSummary').evaluate(el => el === document.activeElement));
    await openHome();
    await mobile.tap('#openStreak');
    assert.match(await mobile.textContent('#streakDetail'), /连续 2 天/);
    assert.ok(await mobile.locator('#trainingHeatmapTitle').evaluate(el => el === document.activeElement));
    await mobile.setViewportSize({ width: 390, height: 844 });
    console.log('PASS offline dashboard, PR links, muscle metric toggle and mobile plan calendar');
    await mobile.evaluate(() => {
      const data = JSON.parse(localStorage.getItem('fitstudio_v1') || '{}');
      const id = 'goblet-squat';
      data.logs = Array.from({ length: 7 }, (_, i) => ({
        d: '2025-04-0' + (i + 1), id,
        sets: Array.from({ length: (i % 4) + 1 }, () => ({ w: 10 + i, r: 8, rpe: 7 }))
      }));
      data.logs.push({ d: '2025-04-07', id, pain: true, w: 12, r: 6 });
      data.logs.push({ d: '2025-04-02', id: 'plank', sets: [{ r: 42, unit: '秒' }] });
      data.sessionNotes = { '2025-04-06': { [id]: '<em>后两组放慢</em>' } };
      localStorage.setItem('fitstudio_v1', JSON.stringify(data));
    });
    await mobile.reload();
    await mobile.waitForSelector('#historyPanel');
    assert.equal(await mobile.locator('#historyBars button').count(), 6);
    assert.equal(await mobile.locator('#historyDays article:first-child li').count(), 4);
    assert.match(await mobile.textContent('#historyDays'), /当日标记不适/);
    assert.match(await mobile.textContent('#historyDays'), /12 kg · 6 次/);
    assert.match(await mobile.textContent('#historyDays'), /RPE 7/);
    assert.equal(await mobile.locator('#historyDays em').count(), 0);
    assert.ok((await mobile.textContent('#historyDays')).includes('<em>后两组放慢</em>'));
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await mobile.setViewportSize({ width: 320, height: 700 });
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await mobile.setViewportSize({ width: 390, height: 844 });
    assert.match(await mobile.textContent('#trendInsight'), /1 天标记不适/);
    assert.match(await mobile.textContent('#progressSignal'), /不适/);
    await mobile.click('#prSummary');
    assert.match(await mobile.textContent('#prList'), /16 kg/);
    assert.match(await mobile.textContent('#prEvents'), /15 → 16 kg/);
    await mobile.selectOption('#trendSpan', '28');
    assert.match(await mobile.textContent('#trendRange'), /2025-03-11 至 2025-04-07/);
    await mobile.locator('#historyBars button').first().click();
    assert.match(await mobile.textContent('#trendInsight'), /缺少可对比/);
    assert.match(await mobile.textContent('#trendRange'), /2025-03-06 至 2025-04-02/);
    assert.equal(await mobile.inputValue('#historyDate'), '2025-04-02');
    assert.doesNotMatch(await mobile.textContent('#prList'), /16 kg/);
    await mobile.selectOption('#historyDate', '2025-04-01');
    assert.equal(await mobile.locator('#historyDays article').count(), 1);
    await mobile.selectOption('#historyExercise', 'plank');
    assert.match(await mobile.textContent('#historyDays'), /42 秒/);
    assert.match(await mobile.textContent('#trendRows'), /总量 · 秒42/);
    assert.doesNotMatch(await mobile.textContent('#trendRows'), /容量/);
    assert.match(await mobile.textContent('#prList'), /42 秒/);
    console.log('PASS offline dated PR panel and progression flags');
    console.log('PASS offline trend range, pain, insufficient data and timed exercise');
    await mobile.click('.bn-item[data-page="train"]');
    await mobile.locator('#weekStrip > *').nth(4).click();
    await mobile.locator('.s-log').first().click();
    await mobile.setViewportSize({ width: 320, height: 700 });
    await mobile.click('#usePriorSet');
    assert.equal(await mobile.inputValue('#quickWeight'), '16');
    await mobile.fill('#quickWeight', '1');
    await mobile.click('#weightDown');
    assert.equal(await mobile.inputValue('#quickWeight'), '0');
    await mobile.fill('#quickWeight', '11.5');
    await mobile.click('#weightUp');
    assert.equal(await mobile.inputValue('#quickWeight'), '14');
    await mobile.selectOption('#weightStep', '0.5');
    await mobile.tap('#weightUp');
    assert.equal(await mobile.inputValue('#quickWeight'), '14.5');
    await mobile.tap('#weightDown');
    assert.equal(await mobile.inputValue('#quickWeight'), '14');
    await mobile.press('#quickWeight', 'Enter');
    assert.ok(await mobile.locator('#quickReps').evaluate(el => el === document.activeElement));
    await mobile.press('#quickReps', 'Enter');
    assert.ok(await mobile.isHidden('#restTimer'));
    await mobile.fill('#quickReps', '1');
    await mobile.click('#amountDown');
    assert.equal(await mobile.inputValue('#quickReps'), '1');
    await mobile.fill('#quickReps', '7');
    await mobile.click('#amountUp');
    assert.equal(await mobile.inputValue('#quickReps'), '8');
    const controls = mobile.locator('.quick-adjust:visible');
    assert.equal(await controls.count(), 2);
    assert.ok(await controls.evaluateAll(rows => rows.every(el => el.scrollWidth <= el.clientWidth)));
    await mobile.setViewportSize({ width: 390, height: 844 });
    console.log('PASS mobile quick adjustments, minimum values and matching prior set');
    await mobile.click('#logHistory summary');
    await mobile.waitForSelector('#logHistoryDays article');
    assert.equal(await mobile.locator('#logHistoryDays article').count(), 2);
    assert.equal(await mobile.inputValue('#quickWeight'), '14');
    await mobile.fill('#quickReps', '8');
    await mobile.setViewportSize({ width: 320, height: 568 });
    const dockY = (await mobile.locator('#logQuickSave').boundingBox()).y;
    await mobile.locator('#logScroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
    const dock = await mobile.locator('#logQuickSave').boundingBox();
    // 触摸滚动时浏览器可能将坐标取整到相邻的设备像素。
    assert.ok(Math.abs(dock.y - dockY) < 1);
    assert.ok(dock.y + dock.height <= 568 && dock.height >= 44);
    await mobile.tap('#logQuickSave');
    assert.match(await mobile.textContent('#logQuickStatus'), /组已保存/);
    assert.equal(await mobile.locator('#setMeter').evaluate(el => el.value), 1);
    assert.ok(await mobile.isDisabled('#logQuickSave'));
    assert.ok(await mobile.locator('.rest-actions').evaluate(el => el.scrollWidth <= el.clientWidth));
    await mobile.tap('#btnTimerPause');
    assert.equal(await mobile.textContent('#btnTimerPause'), '继续');
    await mobile.tap('#btnTimerPlus');
    const left = await mobile.textContent('#timerText');
    await mobile.tap('#logClose');
    const timerBox = await mobile.locator('#restTimer').boundingBox();
    assert.ok(timerBox.y + timerBox.height <= (await mobile.locator('.bottom-nav').boundingBox()).y);
    await mobile.reload();
    await mobile.waitForSelector('#restTimer');
    assert.equal(await mobile.textContent('#timerText'), left);
    assert.equal(await mobile.textContent('#btnTimerPause'), '继续');
    await mobile.locator('#weekStrip > *').nth(4).tap();
    await mobile.locator('.s-log').first().tap();
    assert.equal(await mobile.inputValue('#weightStep'), '0.5');
    await mobile.tap('#btnTimerPause');
    assert.equal(await mobile.textContent('#btnTimerPause'), '暂停');
    await mobile.tap('#btnTimer');
    await mobile.tap('#logQuickSave');
    assert.equal(await mobile.locator('#setMeter').evaluate(el => el.value), 2);
    await mobile.tap('#logUndoSet');
    assert.ok(await mobile.isHidden('#restTimer'));
    assert.equal(await mobile.locator('#setMeter').evaluate(el => el.value), 1);
    assert.equal(await mobile.evaluate(() => sessionStorage.getItem('fitstudio_rest_v1')), null);
    await mobile.tap('#logDetailsBtn');
    assert.ok(await mobile.isHidden('#logQuickSave'));
    await mobile.tap('#logQuickBack');
    assert.ok(await mobile.isVisible('#logQuickSave'));
    await mobile.setViewportSize({ width: 390, height: 844 });
    await mobile.reload();
    console.log('PASS mobile touch dock, offline rest recovery, weight step preference and undo');
    assert.ok(await mobile.evaluate(() => JSON.parse(localStorage.getItem('fitstudio_v1')).logs
      .some(log => log.sets?.some(set => set.w === 14 && set.r === 8))));
    console.log('PASS offline quick set persists after mobile reload');
    console.log('PASS offline exercise comparison, date selection and read-only log history');
    await mobile.click('.bn-item[data-page="library"]');
    await mobile.waitForSelector('#libGrid canvas');
    await mobile.locator('#libGrid canvas').first().click();
    await mobile.waitForSelector('#libModal.open');
    await mobile.locator('#modalPhases button').nth(2).click();
    await mobile.waitForSelector('#modalPhases button[aria-current=step]:nth-of-type(3)');
    assert.equal(await mobile.textContent('#modalPhases [aria-current=step]'), '关键位');
    assert.equal(await mobile.inputValue('#mScrub'), '50');
    assert.equal(await mobile.textContent('#mPlay'), '▶');
    await screenshot(mobile, 'motion');
    for (const view of ['side','front','angle','motion']) {
      await mobile.click('#demoViews [data-view=' + view + ']');
      assert.equal(await mobile.getAttribute('#demoViews [data-view=' + view + ']', 'aria-pressed'), 'true');
    }
    await mobile.click('#demoViews [data-view=side]');
    for (const [time, label] of [[30, '关键位'], [85, '起始']]) {
      await mobile.locator('#mScrub').evaluate((slider, value) => {
        slider.value = value;
        slider.dispatchEvent(new Event('input'));
      }, time);
      await mobile.waitForFunction(text => document.querySelector('#modalPhases [aria-current=step]')?.textContent === text, label);
    }
    await mobile.click('#demoViews [data-view=motion]');
    await mobile.locator('#modalPhases button').nth(2).click();
    await mobile.click('#mSpeed');
    await mobile.click('#mPlay');
    await mobile.waitForFunction(() => document.querySelector('#mScrub').value !== '50');
    assert.deepEqual(errors, []);
    console.log('PASS mobile viewport, real service worker offline reload, exercise modal');
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
