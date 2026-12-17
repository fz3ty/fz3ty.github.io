const CACHE = 'cargame-v12';
const FILES = [
  './', 'index.html', 'styles.css', 'game.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png',
  'assets/engine_idle.mp3', 'assets/engine_drive.mp3', 'assets/engine_start.mp3',
  'assets/engine_stop.mp3', 'assets/tyres.mp3', 'assets/tyres_gravel.mp3',
  'assets/brake.mp3', 'assets/city_day.mp3', 'assets/city_night.mp3',
  'assets/night_quiet.mp3', 'assets/highway.mp3', 'assets/birds.mp3',
  'assets/crickets.mp3', 'assets/tunnel.mp3', 'assets/passby1.mp3',
  'assets/passby2.mp3', 'assets/passby3.mp3', 'assets/passby4.mp3',
  'assets/horn1.mp3', 'assets/horn2.mp3', 'assets/truck.mp3', 'assets/bus.mp3', 'assets/moto.mp3', 'assets/engine_microbus.mp3', 'assets/engine_tuk.mp3', 'assets/engine_truck.mp3', 'assets/engine_bus.mp3', 'assets/engine_moto.mp3', 'assets/microbus.mp3', 'assets/tuk.mp3'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match('index.html')))
  );
});
