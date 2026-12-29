(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const dialog = $('pilotDialog');
  const key = 'fit_pilot_v1';
  const enabled = ['easitor-fit-studio.azurewebsites.net', '127.0.0.1', 'localhost'].includes(location.hostname);
  const day = () => Math.floor((Date.now() + 28800000) / 86400000);
  function read() {
    if (!enabled) return null;
    try {
      const state = JSON.parse(localStorage.getItem(key));
      if (state?.token && day() >= state.joined + 45) localStorage.removeItem(key);
      else if (state?.token) return state;
    } catch { /* storage unavailable */ }
    return null;
  }
  function write(state) {
    if (state) localStorage.setItem(key, JSON.stringify(state));
    else localStorage.removeItem(key);
  }
  function render(message) {
    const state = read();
    const joined = state && !state.pending;
    $('pilotOptions').hidden = !enabled;
    $('pilotCloud').hidden = enabled;
    $('pilotConsent').hidden = $('pilotJoin').hidden = !!state;
    $('pilotLeave').hidden = !state;
    $('pilotClose').textContent = state || !enabled ? '关闭' : '跳过统计';
    $('pilotStatus').textContent = message || (state?.pending ? '已停止统计，请联网重试删除。' :
      joined ? '已加入。可在本周训练或使用指南中退出。' : '不加入也可以使用全部训练功能。');
    if (joined && state.first !== undefined && !state.returned && day() < state.first + 14) {
      const date = offset => new Date((state.first + offset) * 86400000).toISOString().slice(5,10);
      $('pilotStatus').textContent = '首组已计入。欢迎在 ' + date(7) + ' 至 ' + date(13) + ' 用此浏览器回访。';
    }
    document.querySelectorAll('[data-pilot]').forEach(button => {
      button.textContent = state ? '首组试用 · 管理与退出' : '参加 3 分钟首组试用';
    });
  }
  async function send(token, event) {
    const res = await fetch('/api/pilot', {
      method:'POST', credentials:'omit', referrerPolicy:'no-referrer', redirect:'error',
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({token,event}),
      signal:AbortSignal.timeout(8000)
    });
    if (!res.ok && res.status !== 410) throw new Error();
    return res.status;
  }
  const adult = $('pilotAdult');
  adult.onchange = () => { $('pilotJoin').disabled = !adult.checked; };
  async function change(join) {
    if (!enabled || (join && (!adult.checked || read()))) return;
    $('pilotLeave').disabled = $('pilotJoin').disabled = true;
    try {
      const state = join ? { token:crypto.randomUUID(), joined:day() } : read();
      if (!state) return render();
      write({ ...state, pending:true });
      render(join ? '正在加入…' : '正在删除…');
      await send(state.token, join ? 'join' : 'leave');
      if (read()?.token !== state.token) return render();
      write(join ? state : null);
      render(join ? '已加入。关闭后选择篮球示例，试记一组。' : '试点记录已删除，训练记录不受影响。');
    } catch {
      render(read() ? '统计已暂停，请联网重试删除后再加入。' : '未能完成，请检查网络和浏览器存储权限。');
    } finally {
      adult.checked = false;
      $('pilotLeave').disabled = false;
      $('pilotJoin').disabled = true;
    }
  }
  $('pilotJoin').onclick = () => change(true);
  $('pilotLeave').onclick = () => change(false);

  async function track(event) {
    const state = read();
    if (!state || state.pending || !navigator.onLine) return;
    const now = day();
    if (state.first !== undefined) {
      if (state.returned || now < state.first + 7 || now >= state.first + 14) return;
      event = 'visit';
    } else if (now >= state.joined + 7 || event === 'visit' || (state.started && event === 'start')) return;
    try {
      const status = await send(state.token, event);
      const current = read();
      if (current?.token !== state.token || current.pending) return;
      if (status === 410) { write(null); render(); return; }
      current.started = true;
      if (event === 'set') current.first ??= now;
      if (event === 'visit') current.returned = true;
      write(current);
      render();
    } catch { /* do not queue or replay offline actions */ }
  }
  function open() {
    adult.checked = false;
    $('pilotJoin').disabled = true;
    render();
    dialog.showModal();
  }
  const report = $('pilotReport');
  report.ontoggle = async () => {
    if (!enabled || !report.open) return;
    const counts = $('pilotCounts');
    counts.textContent = '正在读取汇总…';
    try {
      const res = await fetch('/api/pilot', { credentials:'omit', cache:'no-store', referrerPolicy:'no-referrer', signal:AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error();
      const s = await res.json();
      const rate = s.retention === null ? '样本不足，暂不显示' : s.revisited + '/' + s.eligible + '（' + (100*s.retention).toFixed(1) + '%）';
      counts.textContent = '加入 ' + s.joined + ' · 开始 ' + s.started + ' · 首组 ' + s.firstSets +
        ' · 已满观察期 ' + s.eligible + '。次周回访率 · ' + rate;
    } catch { counts.textContent = '暂时无法读取，请联网后重新展开。'; }
  };
  dialog.addEventListener('close', () => { report.open = false; });
  window.Pilot = { track };
  document.querySelectorAll('[data-pilot]').forEach(button => { button.onclick = open; });
  window.addEventListener('storage', e => { if (!e.key || e.key === key) render(); });
  function visit() { if (!document.hidden) track('visit'); }
  window.addEventListener('pageshow', visit);
  document.addEventListener('visibilitychange', visit);
  render();
  const entry = new URLSearchParams(location.search).get('pilot');
  if (['1', 'stats'].includes(entry)) {
    window.addEventListener('DOMContentLoaded', () => {
      const url = new URL(location.href);
      url.searchParams.delete('pilot');
      history.replaceState(history.state, '', url);
      open();
      if (entry === 'stats' && enabled) {
        report.open = true;
        report.scrollIntoView({block:'center'});
      }
    });
  }
})();
