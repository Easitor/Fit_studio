/* Fit Studio service worker — 离线缓存（网络优先导航，缓存优先静态资源） */
const CACHE = 'fitstudio-v43';
/* 页面脚本、样式与动作图集共用 CACHE 的版本号，见 tests/verify.cjs。 */
const ASSETS = [
  './', './index.html', './css/style.css?v=43', './css/workout-update.css?v=43',
  './js/figure.js?v=43', './js/motion.js?v=43', './js/exercises.js?v=43', './js/plan.js?v=43', './js/coach.js?v=43', './js/sync.js?v=43',
  './js/training-tools.js?v=43', './js/account.js?v=43', './js/plan-advisor.js?v=43', './js/equipment.js?v=43', './js/backup.js?v=43', './js/experience.js?v=43', './js/pilot.js?v=43', './js/app.js?v=43',
  './icons/goblet-squat.jpg?v=43',
  './icons/db-rdl.jpg?v=43',
  './icons/split-squat.jpg?v=43',
  './icons/glute-bridge.jpg?v=43',
  './icons/calf-raise.jpg?v=43',
  './icons/lateral-lunge.jpg?v=43',
  './icons/db-bench.jpg?v=43',
  './icons/lat-pulldown.jpg?v=43',
  './icons/db-shoulder-press.jpg?v=43',
  './icons/band-face-pull.jpg?v=43',
  './icons/kb-swing.jpg?v=43',
  './icons/step-up.jpg?v=43',
  './icons/pogo-jump.jpg?v=43',
  './icons/farmer-carry.jpg?v=43',
  './icons/plank.jpg?v=43',
  './icons/dead-bug.jpg?v=43',
  './icons/wall-sit.jpg?v=43',
  './icons/band-pull-apart.jpg?v=43',
  './icons/foam-roll-quad.jpg?v=43',
  './icons/bb-squat.jpg?v=43',
  './icons/bb-bench.jpg?v=43',
  './icons/bb-deadlift.jpg?v=43',
  './icons/bb-rdl.jpg?v=43',
  './icons/bb-row.jpg?v=43',
  './icons/bb-ohp.jpg?v=43',
  './icons/pull-up.jpg?v=43',
  './icons/dip.jpg?v=43',
  './icons/hip-thrust.jpg?v=43',
  './icons/cable-row.jpg?v=43',
  './icons/cable-pushdown.jpg?v=43',
  './icons/db-curl.jpg?v=43',
  './icons/db-row.jpg?v=43',
  './icons/hanging-leg-raise.jpg?v=43',
  './icons/push-up.jpg?v=43',
  './icons/cardio-bike.jpg?v=43',
  './icons/cardio-row.jpg?v=43',
  './icons/jog-in-place.jpg?v=43',
  './icons/march-in-place.jpg?v=43',
  './icons/hip-flexor-stretch.jpg?v=43',
  './icons/bw-squat.jpg?v=43',
  './icons/band-lateral-walk.jpg?v=43',
  './icons/shoulder-circles.jpg?v=43',
  './icons/leg-swing.jpg?v=43',
  './manifest.json', './icons/icon-192.png', './icons/icon-512.png'
];
self.addEventListener('install', e => {
  /* cache:'reload' 绕过 HTTP 缓存，避免新版本 SW 把旧资源装进新缓存 */
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('message', e => {
  if (e.data?.type === 'SKIP_WAITING') e.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('fitstudio-v') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const cached = request => caches.open(CACHE).then(c => c.match(request));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return; /* 同步接口不缓存，始终走网络 */
  if (e.request.mode === 'navigate') {
    const shell = () => cached('./index.html');
    // 下载或等待更新时重开应用，仍保持当前页面及资源版本一致。
    e.respondWith(self.registration.installing || self.registration.waiting ? shell() : fetch(e.request).catch(shell));
    return;
  }
  e.respondWith(cached(e.request).then(hit => hit || fetch(e.request).catch(async error => {
    // 其他标签页仍可能显示旧版本，图集路径兼容，脚本和样式必须保持原版本。
    const version = CACHE.slice('fitstudio-v'.length);
    if (url.pathname.startsWith(new URL('icons/', self.registration.scope).pathname) && url.pathname.endsWith('.jpg') &&
      /^\d+$/.test(url.searchParams.get('v')) && url.searchParams.get('v') !== version) {
      url.searchParams.set('v', version);
      const image = await cached(url.href);
      if (image) return image;
    }
    throw error;
  })));
});
