'use strict';

const assert = require('node:assert/strict');

module.exports = async function keyboard(open) {
  const page = await open(1024,576);
  const key = text => page.keyboard.press(text);
  const active = () => page.evaluate(() => document.activeElement.id);
  const enter = async id => {
    await page.focus('#' + id);
    await key('Enter');
  };

  await enter('skipNav');
  assert.equal(await active(),'mainContent');
  await page.locator('.nav-item[data-page="library"]').press('Enter');
  assert.equal(await page.getAttribute('.nav-item[aria-current="page"]','data-page'),'library');
  await page.locator('.lib-card').first().press('Enter');
  await page.waitForSelector('#mClose:focus');
  await key('Escape');
  assert.ok(await page.locator('.lib-card').first().evaluate(el => el === document.activeElement));
  await page.locator('.nav-item[data-page="train"]').press('Enter');
  await enter('btnAddProfile');
  await key('Escape');
  assert.ok(await page.isHidden('#profileModal'), 'Escape must dismiss the new profile dialog');
  assert.equal(await active(), 'btnAddProfile');
  await enter('btnAddProfile');
  assert.equal(await active(), 'pmName');
  await key('Shift+Tab');
  assert.equal(await active(), 'pmClose');
  await key('Shift+Tab');
  assert.equal(await active(), 'pmCreate');
  await key('Tab');
  assert.equal(await active(), 'pmClose');
  await key('Escape');

  await enter('btnSchedule');
  assert.equal(await active(),'scheduleClose');
  assert.ok(await page.locator('.app').evaluate(el => el.inert));
  await key('Escape');
  assert.equal(await active(),'btnSchedule');
  await page.locator('#weekStrip > *').first().click();
  await page.locator('.s-swap').first().focus();
  await key('Enter');
  assert.equal(await active(), 'swapSearch');
  await key('Escape');
  assert.ok(await page.locator('.s-swap').first().evaluate(el => el === document.activeElement));

  await enter('btnStartWorkout');
  await enter('logShowDemo');
  await page.waitForSelector('#mClose:focus');
  await key('Escape');
  assert.equal(await active(), 'logShowDemo');
  assert.ok(await page.locator('.app').evaluate(el => el.inert));
  await key('Escape');
  assert.equal(await active(), 'btnStartWorkout');
  assert.ok(!await page.locator('.app').evaluate(el => el.inert));

  await page.setViewportSize({ width:390, height:844 });
  assert.ok(await page.locator('#bnSheet').evaluate(el => el.inert));
  await enter('bnMore');
  assert.equal(await active(),'bnSheetClose');
  await key('Shift+Tab');
  assert.equal(await active(),'bnAppUpdate');
  await key('Escape');
  assert.equal(await active(),'bnMore');
  await enter('bnMore');
  await enter('bnNewProfile');
  assert.equal(await active(), 'pmName');
  await key('Escape');
  assert.equal(await active(), 'bnMore');
  await enter('bnMore');
  await page.setViewportSize({ width:1024, height:576 });
  await page.waitForFunction(() => !document.querySelector('.app').inert);
  assert.equal(await page.getAttribute('#bnMore','aria-expanded'), 'false');
  await page.context().close();
  console.log('PASS keyboard focus, nested dialogs, mobile sheet and responsive dismissal');
};
