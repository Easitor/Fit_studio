'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const { chromium } = require('playwright');

process.chdir(path.join(__dirname, '..'));
const sw = fs.readFileSync('sw.js', 'utf8');
const version = Number(sw.match(/fitstudio-v(\d+)/)[1]);
const prefix = '/Fit_studio/';
let release = version, broken = false;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const file = url.pathname.slice(prefix.length) || 'index.html';
  if (url.pathname === '/api/ping') {
    response.writeHead(200, { 'Content-Type': 'application/json' });
    return response.end('{"ok":true,"cloud":false}');
  }
  if (!url.pathname.startsWith(prefix) || !/^(index\.html|sw\.js|manifest\.json|(js|css|icons)\/[\w.-]+)$/.test(file)) {
    response.writeHead(404); return response.end();
  }
  if (broken && file === 'js/motion.js' && url.searchParams.get('v') === String(release)) {
    response.writeHead(503); return response.end();
  }
  let body = fs.readFileSync(file);
  if (['index.html', 'sw.js', 'js/figure.js'].includes(file)) {
    body = body.toString().replaceAll('?v=' + version, '?v=' + release)
      .replaceAll('fitstudio-v' + version, 'fitstudio-v' + release);
  }
  response.writeHead(200, { 'Content-Type': mime[path.extname(file)], 'Cache-Control': 'no-cache' });
  response.end(body);
});

async function main() {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}${prefix}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    async function open() {
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin);
      if (await page.isVisible('#guideSkip')) await page.click('#guideSkip');
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      return page;
    }
    const visible = (page, selector) => page.waitForSelector(selector, { state: 'visible' });
    const hidden = (page, selector) => page.waitForSelector(selector, { state: 'hidden' });
    const updatePage = async page => { await page.click('#bnMore'); await page.click('#bnAppUpdate'); };
    const status = (page, word) => page.waitForFunction(text => document.querySelector('#updateStatus').textContent.includes(text), word);
    const check = page => page.click('#checkUpdate');
    const assertVersion = async (page, number) => assert.equal(await page.textContent('#appVersion'), `离线资源 v${number}`);
    const assertAssets = async (page, number) => {
      const urls = await page.locator('script[src], link[rel=stylesheet]').evaluateAll(nodes => nodes.map(node => node.src || node.href));
      assert.ok(urls.every(url => new URL(url).searchParams.get('v') === String(number)));
    };

    const first = await open(), other = await open();
    await first.bringToFront();
    await assertVersion(first, version);
    await first.locator('#weekStrip > *').nth(4).click();
    await first.click('#btnManualRest');
    await visible(first, '#restTimer');
    release++;
    broken = true;
    await updatePage(first);
    assert.equal(await first.textContent('#moreAppVersion'), `离线资源 v${version}`);
    await check(first);
    await status(first, '更新下载失败');
    assert.equal(await first.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting), false);
    await assertVersion(first, version);
    broken = false;
    await check(first);
    await first.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
    await status(first, '计时');
    assert.ok(await first.isDisabled('#updateApply'));
    await first.click('#btnTimerPause');
    await status(first, '计时');
    assert.ok(await first.isDisabled('#updateApply'));
    await first.click('#btnTimer');
    await status(first, '确认后');
    console.log('PASS failed update preserves current app; downloaded update waits through running and paused rest timer');

    await other.reload();
    await assertVersion(other, version);
    await assertAssets(other, version);
    await context.setOffline(true);
    await other.reload();
    await assertVersion(other, version);
    await assertAssets(other, version);
    await context.setOffline(false);

    await first.bringToFront();
    await first.click('.bn-item[data-page=train]');
    await first.locator('#weekStrip > *').nth(4).click();
    await visible(first, '#updateBanner');
    await first.getByRole('button', { name: '记录靠墙静蹲' }).click();
    await hidden(first, '#updateBanner');
    await first.click('#workClock .run');
    await first.waitForTimeout(1100);
    await first.click('#workClock .run');
    await first.click('#logClose');
    await updatePage(first);
    await status(first, '计时');
    assert.ok(await first.isDisabled('#updateApply'));
    await first.click('.bn-item[data-page=train]');
    await first.getByRole('button', { name: '记录靠墙静蹲' }).click();
    await first.click('#logQuickSave');
    await first.click('#btnTimer');
    await first.click('#logClose');
    await visible(first, '#updateBanner');
    await first.click('#updateLater');
    await hidden(first, '#updateBanner');
    console.log('PASS active recording and paused action timer block updates; saved timed set releases the guard');

    await first.click('.bn-item[data-page=track]');
    await first.fill('#bwInput', '75');
    await updatePage(first);
    await status(first, '未提交');
    assert.ok(await first.isDisabled('#updateApply'));
    await first.click('.bn-item[data-page=track]');
    await first.evaluate(() => {
      window.originalSetItem = Account.storage.setItem;
      Account.storage.setItem = (key, value) => {
        if (key === 'fitstudio_v1') throw Error('test quota');
        return window.originalSetItem(key, value);
      };
    });
    await first.click('#bwAdd');
    await updatePage(first);
    await status(first, '存储异常');
    assert.ok(await first.isDisabled('#updateApply'));
    await first.click('.bn-item[data-page=track]');
    await first.evaluate(() => { Account.storage.setItem = window.originalSetItem; });
    await first.fill('#bwInput', '75');
    await first.click('#bwAdd');

    await first.click('#bnMore');
    await first.click('#bnNewProfile');
    await first.fill('#pmName', '测试计划');
    await first.click('#pmCreate');
    await first.fill('#qName', '未完成草稿');
    await updatePage(first);
    await status(first, '问卷草稿');
    assert.ok(await first.isDisabled('#updateApply'));
    await first.click('#bnMore');
    await first.getByRole('button', { name: '健身问卷' }).click();
    assert.equal(await first.inputValue('#qName'), '未完成草稿');
    await first.click('#btnDiscardQuiz');
    await updatePage(first);
    await status(first, '确认后');
    console.log('PASS unfinished records, storage problems and cross-page questionnaire drafts block refresh');

    let firstReloads = 0, otherReloads = 0;
    first.on('framenavigated', frame => { if (frame === first.mainFrame()) firstReloads++; });
    other.on('framenavigated', frame => { if (frame === other.mainFrame()) otherReloads++; });
    await context.setOffline(true);
    await first.click('#updateApply');
    await first.waitForFunction(next => document.querySelector('#appVersion')?.textContent === `离线资源 v${next}`, release);
    await assertAssets(first, release);
    await other.bringToFront();
    await assertVersion(other, version);
    await updatePage(other);
    await status(other, '新版本已就绪');
    assert.equal(otherReloads, 0);
    assert.equal(firstReloads, 1);
    await other.click('#updateApply');
    await other.waitForFunction(next => document.querySelector('#appVersion')?.textContent === `离线资源 v${next}`, release);
    assert.equal(otherReloads, 1);
    assert.equal(await other.evaluate(async key => await caches.has(key), `fitstudio-v${version}`), false);
    assert.equal(await first.evaluate(() => JSON.parse(localStorage.getItem('fitstudio_v1')).bw.at(-1).v), 75);
    assert.deepEqual(errors, []);
    console.log('PASS project-subpath offline upgrade, isolated cache versions and one refresh in each confirming tab');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
