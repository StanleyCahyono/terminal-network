// Offline cache: the app shell and the live data module are kept so the app opens without a connection.
// Code is fetched from the network first (fresh when online) and falls back to the cache; fonts and icons are cache-first.
const CACHE = 'tn-app-v55';
const SHELL = [
  '../optics.js','../tank-paint.js','../marine-water.js',
  '../site-roads.js','../site-feeds.js','../site-lighting.js','../site-terrain.js','../assets/pbr/yard-grain.png',
  '../assets/terrain/BIK.jpg',
  '../assets/terrain/BJM.jpg',
  '../assets/terrain/BLG.jpg',
  '../assets/terrain/BOY.jpg',
  '../assets/terrain/BPN.jpg',
  '../assets/terrain/BTJ.jpg',
  '../assets/terrain/CGK.jpg',
  '../assets/terrain/CLP.jpg',
  '../assets/terrain/DPS.jpg',
  '../assets/terrain/DUM.jpg',
  '../assets/terrain/HLP.jpg',
  '../assets/terrain/HND.jpg',
  '../assets/terrain/JUA.jpg',
  '../assets/terrain/KNO.jpg',
  '../assets/terrain/LBJ.jpg',
  '../assets/terrain/LHW.jpg',
  '../assets/terrain/LOP.jpg',
  '../assets/terrain/MDC.jpg',
  '../assets/terrain/MDN.jpg',
  '../assets/terrain/MEU.jpg',
  '../assets/terrain/MLG.jpg',
  '../assets/terrain/NBX.jpg',
  '../assets/terrain/PDG.jpg',
  '../assets/terrain/PLJ.jpg',
  '../assets/terrain/PLM.jpg',
  '../assets/terrain/PLW.jpg',
  '../assets/terrain/PNJ.jpg',
  '../assets/terrain/PNK.jpg',
  '../assets/terrain/SBY.jpg',
  '../assets/terrain/SMB.jpg',
  '../assets/terrain/SMG.jpg',
  '../assets/terrain/SMH.jpg',
  '../assets/terrain/SOQ.jpg',
  '../assets/terrain/TGR.jpg',
  '../assets/terrain/TJW.jpg',
  '../assets/terrain/TRK.jpg',
  '../assets/terrain/UJB.jpg',
  '../assets/terrain/UPG.jpg',
  '../assets/terrain/VPK.jpg',
  '../assets/terrain/WGP.jpg',
  '../assets/terrain/YIA.jpg',
  '../photo-materials.js','../vendor/RGBELoader.js',
  '../assets/pbr/concrete_floor_worn_001_albedo.jpg','../assets/pbr/concrete_floor_worn_001_normal.jpg','../assets/pbr/concrete_floor_worn_001_roughness.jpg',
  '../assets/pbr/aerial_asphalt_01_albedo.jpg','../assets/pbr/aerial_asphalt_01_normal.jpg','../assets/pbr/aerial_asphalt_01_roughness.jpg','../assets/pbr/outdoor-sky.hdr',
  '../sim/facilities.js','../site-expansion.js','../network-models.js','../model-parts.js','../hardware3d.js','../fluid3d.js',
  '../command.js?v=2','../command-data.js?v=2','../stock-risk.js?v=1','../demand-input.js?v=1','../flow-planner.js?v=1','../site-replay.js?v=1','../site-layers.js?v=1',
  '../site-equipment.js?v=2','../site-camera.js?v=1','../site-storage.js?v=2','../site-surface.js?v=1','../site-surroundings.js?v=1','../site-waterfront.js?v=1',
  '../site-atlas.js?v=2','../site-footprints.js?v=1','../atlas-plan.js?v=2','../atlas-links.js?v=1','../site-sources-coast.js?v=1','../site-sources-other.js?v=2',
  '../sim/fx.js?v=1','../sim/berth.js?v=42','../sim/books.js?v=42','../sim/commercial.js?v=47','../sim/dispatch.js?v=42','../sim/weather.js?v=42','../sim/settlements.js?v=42',
  '../blend-science.js?v=2','../blend-research.js?v=3','../industrial3d.js?v=2','../real3d.js?v=1','../site-scene.js?v=48','../site3d.js?v=48',
  '../ship3d.js?v=42','../bay3d.js?v=47','../hub3d.js?v=43','../vendor/OrbitControls.js','../vendor/RoomEnvironment.js','../vendor/RoundedBoxGeometry.js','../vendor/three.module.min.js',
  '../shift-desk.js?v=4','../dispatch-plan.js?v=1','./', 'index.html', 'app.css', 'main.js', 'kit.js', 'shell.js', 'screens.js', 'hub.js', 'netmap.js', 'ops.js', 'whatif.js', 'stations.js', 'perf.js?v=47', 'login.js', '../geo/indonesia.json', '../auth.js', '../accounts.js', 'manifest.webmanifest', 'vendor/react.production.min.js', 'vendor/react-dom.production.min.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-64.png', 'icons/maskable-192.png', 'icons/maskable-512.png', '../data.js', '../gfx.js', '../sds.js', '../favicon.ico', '../sync.js', '../sync-config.js', '../sim/actions.js?v=42', '../sim/scenario.js?v=42', '../sim/clock.js?v=42', '../sim/catalog.js?v=42', '../sim/state.js?v=42', '../sim/records.js?v=42', '../sim/summary.js?v=42', '../sim/engine.js?v=42', '../sim/ui.js?v=42', '../sim/bays.js?v=42', '../sim/forecast.js?v=42', '../sim/airports.js?v=42', '../sim/history.js?v=42', '../sim/world.js?v=42', '../sim/world-geo.js?v=42', '../insights.js', '../schematic.js?v=46', '../sch-base.js', '../sch-layout.js?v=45', '../sch-tanks.js', '../sites.js', '../site-fit.js', '../site-photo.js', '../reports.js', '../superhub.js', '../superhub-ui.js', '../sim/perf.js?v=47', '../perf-ui.js?v=47', '../tank3d.js?v=46', '../wall.html', '../wall.js?v=10', '../insights.js?v=44'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url), fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname), staticAsset = fonts || /\/icons\/|\/vendor\//.test(url.pathname);
  if (url.origin !== location.origin && !fonts) return;
  if (staticAsset) { e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; }))); return; }
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
