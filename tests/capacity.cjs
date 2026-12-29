'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');

module.exports = async function capacity(open) {
  const page = await open(390,844,true);
  let writes = 0;
  await page.route('**/api/account/data', route => {
    if (route.request().method() === 'PUT') writes++;
    return route.fulfill({json:{id:'size',revision:0,document:{}}});
  });
  const length = 1_333_334;
  await page.evaluate(count => {
    localStorage.setItem('fitstudio_account_v1', JSON.stringify({id:'size',email:'size@example.invalid'}));
    localStorage.setItem('fit-account:size:fitstudio_v1', JSON.stringify({
      sessionNotes:{'2025-01-01':{plank:'测'.repeat(count)}}
    }));
  },length);
  await page.reload();
  await page.waitForSelector('#statusBar span:text("未上传")');
  await page.click('#statusBar .coach-act');
  assert.ok(await page.isHidden('#statusBar'));
  assert.ok(await page.isVisible('#btnExport:focus'));
  await page.waitForSelector('#backupCapacity:text("全量 JSON")');
  assert.match(await page.textContent('#backupInfo'),/本机数据较多/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  for (const width of [390,1440]) {
    await page.setViewportSize({width,height:844});
    await page.locator('.backup-card').evaluate(el => el.scrollIntoView({block:'center'}));
    if (process.env.CAPACITY_SCREENSHOTS) {
      await page.screenshot({animations:'disabled',path:process.env.CAPACITY_SCREENSHOTS + '/capacity-' + width + '.png'});
    }
  }
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#btnExport')]);
  const saved = JSON.parse(fs.readFileSync(await download.path(),'utf8'));
  assert.equal(saved.data.me.sessionNotes['2025-01-01'].plank.length,length);
  assert.equal(writes,0);
  await page.context().close();
  console.log('PASS visible mobile size warning and full local backup without an oversized PUT');
};
