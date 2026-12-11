const CACHE_NAME = 'installment-tracker-v43';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './css/tokens.css',
  './css/layout.css',
  './css/cards.css',
  './css/modals.css',
  './lang/i18n.js',
  './lang/ar.js',
  './lang/en.js',
  './js/config.js',
  './js/state.js',
  './js/finance.js',
  './js/ui-helpers.js',
  './js/storage.js',
  './js/render-deals.js',
  './js/render-hubs.js',
  './js/app.js'
];

const CDN_CACHE_HOSTS = new Set([
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'cdnjs.cloudflare.com'
]);

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isStaticCdn = CDN_CACHE_HOSTS.has(url.hostname);
  if (!isSameOrigin && !isStaticCdn) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);

    if (isSameOrigin) {
      try {
        const networkResponse = await fetch(event.request);
        if (networkResponse && networkResponse.ok) {
          cache.put(event.request, networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      } catch {
        const cached = await cache.match(event.request, { ignoreSearch: true });
        if (cached) return cached;
        if (event.request.mode === 'navigate') {
          const shell = await cache.match('./index.html') || await cache.match('./');
          if (shell) return shell;
        }
        return Response.error();
      }
    }

    const cached = await cache.match(event.request);
    const networkPromise = fetch(event.request).then(response => {
      if (response && (response.ok || response.type === 'opaque')) {
        cache.put(event.request, response.clone()).catch(() => {});
      }
      return response;
    }).catch(() => null);

    if (cached) {
      event.waitUntil(networkPromise);
      return cached;
    }

    const networkResponse = await networkPromise;
    if (networkResponse) return networkResponse;
    return Response.error();
  })());
});