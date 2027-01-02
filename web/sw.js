const CACHE_NAME = 'shadow-step-pwa-v23';
const ASSETS = [
  './',
  './index.html',
  './styles.css?v=23',
  './manifest.webmanifest',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './vendor/three.module.min.js',
  './vendor/GLTFLoader.js',
  './vendor/SkeletonUtils.js',
  './vendor/BufferGeometryUtils.js',
  './vendor/meshopt_decoder.module.js',
  './js/assetLoader.js',
  './js/walkableGrid.js',
  './js/postFX.js',
  './js/vfxPool.js',
  './js/gameData.js',
  './js/soundEngine.js',
  './js/textures.js',
  './js/sculptedMeshes.js',
  './js/clayCharacters.js',
  './js/cameraController.js',
  './js/levelGenerator.js',
  './js/missionController.js',
  './js/gameEngine.js',
  './js/main.js?v=23'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then((c) => Promise.all(ASSETS.map((url) => fetch(url, { cache: 'no-cache' }).then((res) => res.ok ? c.put(url, res) : null).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
