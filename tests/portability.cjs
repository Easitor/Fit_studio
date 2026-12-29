'use strict';

// Check that a browser-produced backup is usable in a different engine and by the CLI.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const { firefox, webkit } = require('playwright');
const convert = require('../tools/export-sets.cjs');

for (const key of Object.keys(process.env)) {
  if (/^(FIT_|OPENAI_|SUPABASE_|SYNC_SECRET|WEBSITE_|HOST$|PORT$)/i.test(key)) delete process.env[key];
}
const server = require('../server');
async function download(page, button) {
  const [file] = await Promise.all([page.waitForEvent('download'),page.click(button)]);
  return fs.readFileSync(await file.path(),'utf8');
}

async function check(engine, origin, input) {
  const browser = await engine.launch({headless:true});
  const context = await browser.newContext({viewport:{width:390,height:844}});
  try {
    const errors = [];
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(15000);
    await page.goto(origin);
    await page.click('#guideSkip');
    if (input) {
      page.once('dialog', dialog => dialog.accept());
      await page.setInputFiles('#importFile', {name:'sample.json',mimeType:'application/json',buffer:Buffer.from(input)});
      await page.waitForSelector('#page-track.active');
    } else {
      await page.locator('#weekStrip > *').first().click();
      await page.click('#btnStartWorkout');
      await page.context().setOffline(true);
      await page.click('#logQuickSave');
      await page.click('#logClose');
      await page.click('.bn-item[data-page="track"]');
    }
    const backup = await download(page,'#btnExportCur');
    const csv = await download(page,'#btnExportSets');
    assert.equal(csv,convert(JSON.parse(backup)));
    assert.equal(csv.trim().split('\n').length,2);
    if (input) assert.equal(csv,convert(JSON.parse(input)));
    await page.context().setOffline(false);
    await page.reload();
    await page.click('.bn-item[data-page="track"]');
    assert.equal(await download(page,'#btnExportSets'),csv);
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),browser.version(),input ? 'cross-engine JSON import' : 'offline set',
      'and matching CSV before and after reload');
    return backup;
  } finally {
    try { await context.close(); }
    finally { await browser.close(); }
  }
}

(async () => {
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  try {
    const sample = await check(firefox,origin);
    await check(webkit,origin,sample);
  } finally {
    server.close();
    server.closeAllConnections();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
