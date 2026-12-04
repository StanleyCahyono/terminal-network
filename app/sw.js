// Offline cache: the app shell and the live data module are kept so the app opens without a connection.
// Code is fetched from the network first (fresh when online) and falls back to the cache; fonts and icons are cache-first.
const CACHE = 'tn-app-v36';
const SHELL = ['./', 'index.html', 'app.css', 'main.js', 'kit.js', 'shell.js', 'screens.js', 'hub.js', 'netmap.js', 'ops.js', 'whatif.js', 'stations.js', 'perf.js', 'login.js', '../geo/indonesia.json', '../auth.js', '../accounts.js', 'manifest.webmanifest', 'vendor/react.production.min.js', 'vendor/react-dom.production.min.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-64.png', 'icons/maskable-192.png', 'icons/maskable-512.png', '../data.js', '../gfx.js', '../sds.js', '../favicon.ico', '../sync.js', '../sync-config.js', '../sim/actions.js?v=2', '../sim/scenario.js?v=2', '../sim/clock.js?v=2', '../sim/catalog.js?v=2', '../sim/state.js?v=2', '../sim/records.js?v=2', '../sim/summary.js?v=2', '../sim/engine.js?v=2', '../sim/ui.js?v=2', '../sim/bays.js?v=2', '../sim/forecast.js?v=2', '../sim/airports.js?v=2', '../sim/history.js?v=2', '../sim/world.js?v=2', '../sim/world-geo.js?v=2', '../insights.js', '../schematic.js', '../sch-base.js', '../sch-layout.js', '../sch-tanks.js', '../sites.js', '../site-fit.js', '../reports.js', '../superhub.js', '../superhub-ui.js', '../sim/perf.js?v=3', '../perf-ui.js?v=3', '../tank3d.js?v=1', '../wall.html', '../wall.js?v=4', '../insights.js?v=1', '../voice.js?v=1', '../voice-nlu.js?v=1', '../voice-ui.js?v=2', '../voice-model.json'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url), fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname), staticAsset = fonts || /\/icons\/|\/vendor\//.test(url.pathname);
  if (url.origin !== location.origin && !fonts) return;
  if (staticAsset) { e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; }))); return; }
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
