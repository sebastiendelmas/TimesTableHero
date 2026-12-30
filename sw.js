/*
 * Times Table Hero: service worker for offline caching.
 * Copyright (C) 2026 Sebastien Delmas
 * SPDX-License-Identifier: GPL-3.0-or-later (see LICENSE)
 */
const CACHE_PREFIX = `times-table-hero-${encodeURIComponent(self.registration.scope)}-`;
const CACHE_NAME = `${CACHE_PREFIX}v23`;
const NETWORK_TIMEOUT_MS = 4000;
const CORE_ASSETS = new Set([
  './index.html',
  './tth-core.js',
  './locales.js',
  './app.js',
  './styles.css'
]);
const ASSETS = [
  './index.html',
  './about.html',
  './about-fr.html',
  './chart.html',
  './tableau-de-multiplication.html',
  './privacy.html',
  './tth-core.js',
  './locales.js',
  './app.js',
  './sw-register.js',
  './analytics.js',
  './privacy-theme.js',
  './chart-print.js',
  './styles.css',
  './privacy.css',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

const scopeUrl = new URL(self.registration.scope);
const indexUrl = new URL('./index.html', self.registration.scope);
const ASSET_PATHS = new Map(
  ASSETS.map((asset) => [new URL(asset, self.registration.scope).pathname, asset])
);

function createFreshResponse(response) {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-cache, must-revalidate');
  headers.delete('Expires');
  const body = (response.status === 204 || response.status === 205) ? null : response.body;
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

async function fetchFresh(url) {
  const response = await fetch(new Request(url, { cache: 'no-cache' }));
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }
  return createFreshResponse(response);
}

async function refreshCache() {
  const cache = await caches.open(CACHE_NAME);
  const results = await Promise.allSettled(
    ASSETS.map(async (asset) => {
      const url = new URL(asset, self.registration.scope).href;
      const response = await fetchFresh(url);
      await cache.put(asset, response);
    })
  );
  const coreFailures = [];
  results.forEach((result, idx) => {
    if (result.status !== 'rejected') return;
    const asset = ASSETS[idx];
    if (CORE_ASSETS.has(asset)) {
      coreFailures.push(`${asset}: ${result.reason}`);
    } else {
      console.warn(`Failed to cache secondary asset ${asset}:`, result.reason);
    }
  });
  if (coreFailures.length > 0) {
    throw new Error(`Failed to cache core assets: ${coreFailures.join('; ')}`);
  }
}

async function fetchWithTimeout(request, timeoutMs = NETWORK_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function getRequestTarget(request, url) {
  const isNavigate = request.mode === 'navigate' &&
    (url.pathname === scopeUrl.pathname || url.pathname === indexUrl.pathname);
  if (isNavigate) {
    return {
      cacheKey: './index.html',
      createNetworkRequest: (cacheMode) => new Request(url.href, { cache: cacheMode })
    };
  }
  const asset = ASSET_PATHS.get(url.pathname);
  if (asset) {
    return {
      cacheKey: asset,
      createNetworkRequest: (cacheMode) => new Request(new URL(asset, self.registration.scope).href, { cache: cacheMode })
    };
  }
  return null;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    refreshCache().then(() => self.skipWaiting())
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

self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'REFRESH_CACHE') return;
  event.waitUntil((async () => {
    let ok = true;
    try {
      await refreshCache();
    } catch (error) {
      ok = false;
      console.error('Failed to refresh the offline cache:', error);
    }
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage({ ok });
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const target = getRequestTarget(request, url);
  if (!target) return;

  const { cacheKey, createNetworkRequest } = target;
  const cacheMode = request.cache === 'reload' ? 'reload' : 'no-cache';

  event.respondWith((async () => {
    let response;
    try {
      response = await fetchWithTimeout(createNetworkRequest(cacheMode));
    } catch (error) {
      const cache = await caches.open(CACHE_NAME);
      const cachedResponse = await cache.match(cacheKey);
      if (cachedResponse) return cachedResponse;
      throw error;
    }

    if (response.ok) {
      const freshResponse = createFreshResponse(response);
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(cacheKey, freshResponse.clone());
      } catch (error) {
        console.error('Failed to update the offline cache:', error);
      }
      return freshResponse;
    }

    const cache = await caches.open(CACHE_NAME);
    const cachedResponse = await cache.match(cacheKey);
    if (cachedResponse) return cachedResponse;
    return response;
  })());
});
