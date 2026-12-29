'use strict';

const assert = require('node:assert/strict');
const snapshot = require('../tools/maintenance.cjs');

module.exports = async function () {
  const now = new Date('2026-12-30T01:00:00Z');
  const start = '2026-11-30T01:00:00.000Z';
  const old = '2026-11-30T00:59:59Z';
  const pull = (login,merged_at,type='User') => ({merged_at,user:{login,type}});
  const sample = { joined:8, started:7, firstSets:6, eligible:5, revisited:2 };
  async function mock(url) {
    const route = new URL(url);
    if (route.pathname.endsWith('/commits')) {
      assert.equal(route.searchParams.get('since'),start);
      const total = route.searchParams.get('page') === '1' ? 100 : 1;
      return Array.from({length:total},(_,i) => ({ sha:total + '-' + i, commit:{committer:{date:start}} }));
    }
    if (route.pathname.endsWith('/pulls')) return [
      pull('easitor',start),pull('other',start),pull('robot',start,'Bot'),pull('past',old),pull('closed',null)
    ];
    if (route.pathname.endsWith('/issues')) return [
      {pull_request:{},created_at:start}, {created_at:start,closed_at:null}, {created_at:old,closed_at:start}
    ];
    if (route.pathname.endsWith('/releases')) return [
      {draft:true}, {prerelease:true}, {published_at:start, assets:[
        {name:'demo.zip', download_count:3}, {name:'demo.zip.sha256',download_count:10}
      ]}
    ];
    if (route.pathname.endsWith('/pilot')) return sample;
    return {stargazers_count:1,forks_count:0};
  }
  const report = await snapshot(mock,now);
  assert.deepEqual(report.missing,[]);
  assert.match(report.markdown,/101 个提交，覆盖 1 个/);
  assert.match(report.markdown,/合并 3 个.*账号提交 1 个/);
  assert.match(report.markdown,/新建 1 个.*期内关闭 1 个/);
  assert.match(report.markdown,/累计 1 版.*累计下载 3 次/);
  assert.match(report.markdown,/2\/5（40.0%）/);
  assert.doesNotMatch(report.markdown,/other|robot/);
  sample.eligible = 4;
  sample.revisited = null;
  const partial = await snapshot(async url => {
    if (url.includes('page=2')) throw new Error('private network details');
    return mock(url);
  },now);
  assert.deepEqual(partial.missing,['默认分支提交']);
  assert.match(partial.markdown,/数据不可用/);
  assert.match(partial.markdown,/样本不足/);
  assert.doesNotMatch(partial.markdown,/100 个提交|private network|0\.0%/);
  sample.started = 0;
  assert.deepEqual((await snapshot(mock,now)).missing,['首组试点']);
  console.log('PASS public metrics, pagination, date boundaries, contribution sources and unknown results');
};
