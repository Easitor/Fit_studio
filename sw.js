/* Fit Studio service worker — 离线缓存（网络优先导航，缓存优先静态资源） */
const CACHE = 'fitstudio-v27';
/* 页面脚本、样式与动作图集共用 CACHE 的版本号，见 tests/verify.cjs。 */
const ASSETS = [
  './', './index.html', './css/style.css?v=27', './css/workout-update.css?v=27',
  './js/figure.js?v=27', './js/motion.js?v=27', './js/exercises.js?v=27', './js/plan.js?v=27', './js/coach.js?v=27', './js/sync.js?v=27',
  './js/training-tools.js?v=27', './js/account.js?v=27', './js/plan-advisor.js?v=27', './js/equipment.js?v=27', './js/backup.js?v=27', './js/app.js?v=27',
  './icons/goblet-squat.jpg?v=27',
  './icons/db-rdl.jpg?v=27',
  './icons/split-squat.jpg?v=27',
  './icons/glute-bridge.jpg?v=27',
  './icons/calf-raise.jpg?v=27',
  './icons/lateral-lunge.jpg?v=27',
  './icons/db-bench.jpg?v=27',
  './icons/lat-pulldown.jpg?v=27',
  './icons/db-shoulder-press.jpg?v=27',
  './icons/band-face-pull.jpg?v=27',
  './icons/kb-swing.jpg?v=27',
  './icons/step-up.jpg?v=27',
  './icons/pogo-jump.jpg?v=27',
  './icons/farmer-carry.jpg?v=27',
  './icons/plank.jpg?v=27',
  './icons/dead-bug.jpg?v=27',
  './icons/wall-sit.jpg?v=27',
  './icons/band-pull-apart.jpg?v=27',
  './icons/foam-roll-quad.jpg?v=27',
  './icons/bb-squat.jpg?v=27',
  './icons/bb-bench.jpg?v=27',
  './icons/bb-deadlift.jpg?v=27',
  './icons/bb-rdl.jpg?v=27',
  './icons/bb-row.jpg?v=27',
  './icons/bb-ohp.jpg?v=27',
  './icons/pull-up.jpg?v=27',
  './icons/dip.jpg?v=27',
  './icons/hip-thrust.jpg?v=27',
  './icons/cable-row.jpg?v=27',
  './icons/cable-pushdown.jpg?v=27',
  './icons/db-curl.jpg?v=27',
  './icons/db-row.jpg?v=27',
  './icons/hanging-leg-raise.jpg?v=27',
  './icons/push-up.jpg?v=27',
  './icons/cardio-bike.jpg?v=27',
  './icons/cardio-row.jpg?v=27',
  './icons/jog-in-place.jpg?v=27',
  './icons/march-in-place.jpg?v=27',
  './icons/hip-flexor-stretch.jpg?v=27',
  './icons/bw-squat.jpg?v=27',
  './icons/band-lateral-walk.jpg?v=27',
  './icons/shoulder-circles.jpg?v=27',
  './icons/leg-swing.jpg?v=27',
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
