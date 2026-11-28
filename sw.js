/* Offline support: cache the app shell + data, serve from cache, refresh in the background.
   Bump CACHE when you change any file so phones pick up the new version. */
var CACHE = 'oot100-v1';
var ASSETS = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'data.json',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(ASSETS); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// Stale-while-revalidate for same-origin GETs: instant from cache, update cache from network when possible.
self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // let source links etc. go straight to the network

  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(req, { ignoreSearch: true }).then(function (cached) {
        var network = fetch(req).then(function (res) {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(function () {
          // Offline navigation fallback
          if (req.mode === 'navigate') return cache.match('index.html');
          return cached;
        });
        return cached || network;
      });
    })
  );
});
