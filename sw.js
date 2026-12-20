/* Fit Studio service worker — 离线缓存（网络优先导航，缓存优先静态资源） */
const CACHE = 'fitstudio-v30';
/* 页面脚本、样式与动作图集共用 CACHE 的版本号，见 tests/verify.cjs。 */
const ASSETS = [
  './', './index.html', './css/style.css?v=30', './css/workout-update.css?v=30',
  './js/figure.js?v=30', './js/motion.js?v=30', './js/exercises.js?v=30', './js/plan.js?v=30', './js/coach.js?v=30', './js/sync.js?v=30',
  './js/training-tools.js?v=30', './js/account.js?v=30', './js/plan-advisor.js?v=30', './js/equipment.js?v=30', './js/backup.js?v=30', './js/app.js?v=30',
  './icons/goblet-squat.jpg?v=30',
  './icons/db-rdl.jpg?v=30',
  './icons/split-squat.jpg?v=30',
  './icons/glute-bridge.jpg?v=30',
  './icons/calf-raise.jpg?v=30',
  './icons/lateral-lunge.jpg?v=30',
  './icons/db-bench.jpg?v=30',
  './icons/lat-pulldown.jpg?v=30',
  './icons/db-shoulder-press.jpg?v=30',
  './icons/band-face-pull.jpg?v=30',
  './icons/kb-swing.jpg?v=30',
  './icons/step-up.jpg?v=30',
  './icons/pogo-jump.jpg?v=30',
  './icons/farmer-carry.jpg?v=30',
  './icons/plank.jpg?v=30',
  './icons/dead-bug.jpg?v=30',
  './icons/wall-sit.jpg?v=30',
  './icons/band-pull-apart.jpg?v=30',
  './icons/foam-roll-quad.jpg?v=30',
  './icons/bb-squat.jpg?v=30',
  './icons/bb-bench.jpg?v=30',
  './icons/bb-deadlift.jpg?v=30',
  './icons/bb-rdl.jpg?v=30',
  './icons/bb-row.jpg?v=30',
  './icons/bb-ohp.jpg?v=30',
  './icons/pull-up.jpg?v=30',
  './icons/dip.jpg?v=30',
  './icons/hip-thrust.jpg?v=30',
  './icons/cable-row.jpg?v=30',
  './icons/cable-pushdown.jpg?v=30',
  './icons/db-curl.jpg?v=30',
  './icons/db-row.jpg?v=30',
  './icons/hanging-leg-raise.jpg?v=30',
  './icons/push-up.jpg?v=30',
  './icons/cardio-bike.jpg?v=30',
  './icons/cardio-row.jpg?v=30',
  './icons/jog-in-place.jpg?v=30',
  './icons/march-in-place.jpg?v=30',
  './icons/hip-flexor-stretch.jpg?v=30',
  './icons/bw-squat.jpg?v=30',
  './icons/band-lateral-walk.jpg?v=30',
  './icons/shoulder-circles.jpg?v=30',
  './icons/leg-swing.jpg?v=30',
  './manifest.json', './icons/icon-192.png', './icons/icon-512.png'
];
self.addEventListener('install', e => {
  /* cache:'reload' 绕过 HTTP 缓存，避免新版本 SW 把旧资源装进新缓存 */
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('fitstudio-v') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return; /* 同步接口不缓存，始终走网络 */
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});
