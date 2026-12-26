/* Fit Studio service worker — 离线缓存（网络优先导航，缓存优先静态资源） */
const CACHE = 'fitstudio-v38';
/* 页面脚本、样式与动作图集共用 CACHE 的版本号，见 tests/verify.cjs。 */
const ASSETS = [
  './', './index.html', './css/style.css?v=38', './css/workout-update.css?v=38',
  './js/figure.js?v=38', './js/motion.js?v=38', './js/exercises.js?v=38', './js/plan.js?v=38', './js/coach.js?v=38', './js/sync.js?v=38',
  './js/training-tools.js?v=38', './js/account.js?v=38', './js/plan-advisor.js?v=38', './js/equipment.js?v=38', './js/backup.js?v=38', './js/experience.js?v=38', './js/app.js?v=38',
  './icons/goblet-squat.jpg?v=38',
  './icons/db-rdl.jpg?v=38',
  './icons/split-squat.jpg?v=38',
  './icons/glute-bridge.jpg?v=38',
  './icons/calf-raise.jpg?v=38',
  './icons/lateral-lunge.jpg?v=38',
  './icons/db-bench.jpg?v=38',
  './icons/lat-pulldown.jpg?v=38',
  './icons/db-shoulder-press.jpg?v=38',
  './icons/band-face-pull.jpg?v=38',
  './icons/kb-swing.jpg?v=38',
  './icons/step-up.jpg?v=38',
  './icons/pogo-jump.jpg?v=38',
  './icons/farmer-carry.jpg?v=38',
  './icons/plank.jpg?v=38',
  './icons/dead-bug.jpg?v=38',
  './icons/wall-sit.jpg?v=38',
  './icons/band-pull-apart.jpg?v=38',
  './icons/foam-roll-quad.jpg?v=38',
  './icons/bb-squat.jpg?v=38',
  './icons/bb-bench.jpg?v=38',
  './icons/bb-deadlift.jpg?v=38',
  './icons/bb-rdl.jpg?v=38',
  './icons/bb-row.jpg?v=38',
  './icons/bb-ohp.jpg?v=38',
  './icons/pull-up.jpg?v=38',
  './icons/dip.jpg?v=38',
  './icons/hip-thrust.jpg?v=38',
  './icons/cable-row.jpg?v=38',
  './icons/cable-pushdown.jpg?v=38',
  './icons/db-curl.jpg?v=38',
  './icons/db-row.jpg?v=38',
  './icons/hanging-leg-raise.jpg?v=38',
  './icons/push-up.jpg?v=38',
  './icons/cardio-bike.jpg?v=38',
  './icons/cardio-row.jpg?v=38',
  './icons/jog-in-place.jpg?v=38',
  './icons/march-in-place.jpg?v=38',
  './icons/hip-flexor-stretch.jpg?v=38',
  './icons/bw-squat.jpg?v=38',
  './icons/band-lateral-walk.jpg?v=38',
  './icons/shoulder-circles.jpg?v=38',
  './icons/leg-swing.jpg?v=38',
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
