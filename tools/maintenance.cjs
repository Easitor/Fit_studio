'use strict';

// Public aggregates only. Nothing in this tool reads local accounts, backups or Git credentials.
const slug = 'Easitor/Fit_studio';
const api = 'https://api.github.com/repos/' + slug;
const repo = 'https://github.com/' + slug;
const site = 'https://easitor-fit-studio.azurewebsites.net/';
const isCount = n => Number.isSafeInteger(n) && n >= 0;

async function read(url) {
  const res = await fetch(url, {
    headers: {'User-Agent':'Fit-Studio-maintenance'}, redirect:'error', signal:AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

async function snapshot(get = read, now = new Date()) {
  const start = new Date(now.getTime() - 30 * 86400000);
  const recent = date => Date.parse(date) >= start.getTime() && Date.parse(date) <= now.getTime();
  const output = ['# Fit Studio 维护快照', '', '统计时间 ' + now.toISOString(),
    '近 30 天从 ' + start.toISOString() + ' 起算。以下均为公开数据。', ''];
  const missing = [];
  async function section(name, url, summarize) {
    try {
      const value = await summarize();
      output.push('- [' + name + '](' + url + ')　' + value);
    } catch {
      missing.push(name);
      output.push('- [' + name + '](' + url + ')　数据不可用');
    }
  }
  // Fail closed on incomplete pagination instead of reporting a partial total.
  async function list(endpoint) {
    const items = [];
    const separator = endpoint.includes('?') ? '&' : '?';
    for (let page = 1; page <= 10; page++) {
      const batch = await get(api + endpoint + separator + 'per_page=100&page=' + page);
      if (!Array.isArray(batch)) throw new Error('Invalid array');
      items.push(...batch);
      if (batch.length < 100) return items;
    }
    throw new Error('Exceeded pagination limit');
  }
  await section('仓库', repo, async () => {
    const data = await get(api);
    if (![data.stargazers_count, data.forks_count].every(isCount)) throw new Error('Invalid repository');
    return '当前 ' + data.stargazers_count + ' 个 Star，' + data.forks_count + ' 个 Fork。';
  });
  await section('默认分支提交', repo + '/commits/main/', async () => {
    const commits = await list('/commits?sha=main&since=' + start.toISOString() + '&until=' + now.toISOString());
    const unique = new Set(commits.map(c => c.sha));
    if (commits.some(c => !c.sha || !c.commit?.committer?.date)) throw new Error('Invalid commit');
    const days = new Set(commits.map(c => new Date(c.commit.committer.date).toISOString().slice(0,10)));
    return '近 30 天 ' + unique.size + ' 个提交，覆盖 ' + days.size + ' 个 UTC 自然日，含合并。';
  });
  await section('PR', repo + '/pulls?q=is%3Apr+is%3Amerged', async () => {
    const pulls = await list('/pulls?state=closed&sort=updated&direction=desc');
    if (pulls.some(p => !Object.hasOwn(p,'merged_at'))) throw new Error('Invalid pull request');
    const merged = pulls.filter(p => recent(p.merged_at));
    const other = merged.filter(p => p.user?.type === 'User' && p.user.login &&
      p.user.login.toLowerCase() !== slug.split('/')[0].toLowerCase());
    return '近 30 天合并 ' + merged.length + ' 个，其中非仓库所有者的个人账号提交 ' + other.length + ' 个。';
  });
  await section('问题处理', repo + '/issues', async () => {
    const all = await list('/issues?state=all&since=' + start.toISOString());
    const issues = all.filter(i => !i.pull_request);
    if (issues.some(i => !i.created_at || !Object.hasOwn(i,'closed_at'))) throw new Error('Invalid issue');
    return '近 30 天新建 ' + issues.filter(i => recent(i.created_at)).length +
      ' 个，当前已关闭且在期内关闭 ' + issues.filter(i => recent(i.closed_at)).length + ' 个，排除 PR。';
  });
  await section('正式发布', repo + '/releases', async () => {
    const releases = (await list('/releases')).filter(r => !r.draft && !r.prerelease);
    const assets = releases.flatMap(r => r.assets).filter(a => /\.zip$/i.test(a.name));
    if (assets.some(a => !isCount(a.download_count))) throw new Error('Invalid asset');
    return '累计 ' + releases.length + ' 版，近 30 天 ' + releases.filter(r => recent(r.published_at)).length +
      ' 版。附加 ZIP 累计下载 ' + assets.reduce((n,a) => n + a.download_count,0) + ' 次，不含校验文件和自动源码包。';
  });
  await section('首组试点', site + '?pilot=stats', async () => {
    const {joined,started,firstSets,eligible,revisited} = await get(site + 'api/pilot');
    if (![joined,started,firstSets,eligible].every(isCount) || eligible > firstSets ||
        firstSets > started || started > joined) throw new Error('Invalid sample');
    let result = '样本不足，回访率未展示';
    if (eligible >= 5) {
      if (!isCount(revisited) || revisited > eligible) throw new Error('Invalid returns');
      result = '次周回访 ' + revisited + '/' + eligible + '（' + (100*revisited/eligible).toFixed(1) + '%）';
    }
    return '近 45 天未退出的浏览器中，加入 ' + joined + '，开始 ' + started + '，首组 ' + firstSets +
      '，满观察期 ' + eligible + '。' + result + '。';
  });
  output.push('', '提交与合并说明维护活动。下载可重复，浏览器可能共用或更换，两者均不能推算独立用户数。',
    '外部采用需要可核验的集成链接或获准引用的实际案例。回访仅代表首组后第 7–13 天再次访问。');
  return { markdown: output.join('\n'), missing };
}

if (require.main === module) {
  snapshot().then(({markdown,missing}) => {
    console.log(markdown);
    if (missing.length) process.exitCode = 1;
  });
}
module.exports = snapshot;
