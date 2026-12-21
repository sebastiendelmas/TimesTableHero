const CACHE_PREFIX = `times-table-hero-${encodeURIComponent(self.registration.scope)}-`;
const CACHE_NAME = `${CACHE_PREFIX}v11`;
const ASSETS = [
  './',
  './index.html',
  './tth-core.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];
const ASSET_URLS = new Set(ASSETS.map((asset) => new URL(asset, self.registration.scope).href));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      (!ASSET_URLS.has(url.href) &&
       !(request.mode === 'navigate' && url.pathname === new URL(self.registration.scope).pathname))) {
    return;
  }

  event.respondWith((async () => {
    let response;
    try {
      response = await fetch(request);
    } catch (error) {
      const cache = await caches.open(CACHE_NAME);
      const cachedResponse = await cache.match(request.mode === 'navigate' ? './index.html' : request);
      if (cachedResponse) return cachedResponse;
      throw error;
    }

    if (response.ok) {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request.mode === 'navigate' ? './index.html' : request, response.clone());
      } catch (error) {
        console.error('Failed to update the offline cache:', error);
      }
    } else {
      const cache = await caches.open(CACHE_NAME);
      const cachedResponse = await cache.match(request.mode === 'navigate' ? './index.html' : request);
      if (cachedResponse) return cachedResponse;
    }
    return response;
  })());
});
