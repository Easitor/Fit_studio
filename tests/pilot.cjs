'use strict';

const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');

module.exports = async function checkPilot(browser) {
  const page = await browser.newPage({ viewport:{width:320, height:568}, isMobile:true, hasTouch:true });
  const network = [], errors = [];
  page.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()); });
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(require.resolve('../tools/pilot.html')).href);
  assert.ok(await page.isDisabled('#save'));
  await page.tap('summary');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.tap('summary');
  const groups = [[4,4,3,2,1,0],[3,2,2,2,1,1]];
  const inputs = page.locator('#fields input');
  for (let i = 0; i < groups[0].length; i++) {
    if (i === 4) assert.match(await page.textContent('#metrics'), /待反馈/);
    for (const [g, values] of groups.entries()) await inputs.nth(2*i + g).fill(String(values[i]));
  }
  assert.match(await page.textContent('#sample'), /7 人/);
  assert.match(await page.textContent('#followup'), /回访 2 人.*未回访 1 人.*未反馈 1 人/);
  assert.match(await page.textContent('#metrics'), /2 \/ 4 · 50%/);
  await inputs.nth(10).fill('2');
  assert.ok(await page.isDisabled('#export') && await page.isVisible('#invalid'));
  await inputs.nth(10).fill('0');
  const download = async selector => {
    const ready = page.waitForEvent('download');
    await page.tap(selector);
    return fs.readFileSync(await (await ready).path(),'utf8');
  };
  const saved = await download('#save');
  assert.deepEqual(JSON.parse(saved), {kind:'fit-studio-pilot-1', groups});
  assert.match(await download('#export'), /次周确认回访 \| 1 \| 1 \| 2 \| 2 \/ 4 · 50%/);
  page.on('dialog', dialog => dialog.accept());
  await page.tap('#clear');
  assert.ok(await page.isDisabled('#save'));
  const load = data => page.setInputFiles('#file', {
    name:'pilot.json', mimeType:'application/json', buffer:Buffer.from(data)
  });
  await load(saved);
  await page.waitForFunction(() => document.getElementById('notice').textContent.includes('已载入'));
  await load(JSON.stringify({kind:'fit-studio-pilot-1', groups:[[4,1,4,4,0,0],groups[1]]}));
  await page.waitForFunction(() => document.getElementById('notice').textContent.includes('无法载入'));
  assert.match(await page.textContent('#sample'), /7 人/);
  assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
  await page.context().close();
  console.log('PASS offline pilot counts, missing follow-ups, progress round trip and invalid import protection');
};
