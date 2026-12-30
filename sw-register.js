/*
 * Times Table Hero: service worker registration and non-disruptive updates.
 * Copyright (C) 2026 Sebastien Delmas
 * SPDX-License-Identifier: GPL-3.0-or-later (see LICENSE)
 */
(() => {
  'use strict';

  if (!('serviceWorker' in navigator)) return;

  let hadController = Boolean(navigator.serviceWorker.controller);
  let registration = null;
  let baselineReady = null;
  let baseline = null;
  let reloading = false;
  let checking = false;
  let lastCheckAt = 0;
  let pendingReload = false;
  let pendingReloadToken = null;
  const ASSET_RELOAD_KEY = 'tth_asset_reloaded_for';
  // Only the core interactive shell is fingerprinted on focus/return to keep HEAD checks light.
  // Secondary files (about.html, about-fr.html, chart.html, tableau-de-multiplication.html,
  // chart-print.js, privacy.html, privacy.css, analytics.js, manifest.webmanifest, sw-register.js)
  // update on navigation or when CACHE_NAME in sw.js is bumped (triggering controllerchange).
  const FINGERPRINT_ASSETS = [
    './index.html',
    './tth-core.js',
    './app.js',
    './styles.css',
    './locales.js'
  ];

  const updateBanner = document.getElementById('update-banner');
  const btnRefreshApp = document.getElementById('btn-refresh-app');

  const isMidInteraction = () => {
    return Boolean(window.TTHApp && typeof window.TTHApp.isMidInteraction === 'function' && window.TTHApp.isMidInteraction());
  };

  const showUpdateBanner = () => {
    if (updateBanner) updateBanner.classList.remove('hidden');
  };

  const hideUpdateBanner = () => {
    if (updateBanner) updateBanner.classList.add('hidden');
  };

  const triggerReload = (assetToken, force = false) => {
    if (reloading) return;
    if (!force && isMidInteraction()) {
      pendingReload = true;
      pendingReloadToken = assetToken;
      showUpdateBanner();
      return;
    }
    if (assetToken) {
      try {
        if (window.sessionStorage.getItem(ASSET_RELOAD_KEY) === assetToken) {
          pendingReload = false;
          pendingReloadToken = null;
          hideUpdateBanner();
          return;
        }
        window.sessionStorage.setItem(ASSET_RELOAD_KEY, assetToken);
      } catch (_) {}
    }
    pendingReload = false;
    pendingReloadToken = null;
    reloading = true;
    window.location.reload();
  };

  if (btnRefreshApp) {
    btnRefreshApp.addEventListener('click', () => {
      triggerReload(pendingReloadToken, true);
    });
  }

  window.addEventListener('tth:idle', () => {
    if (pendingReload) {
      triggerReload(pendingReloadToken, false);
    }
  });

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    triggerReload(null, false);
  });

  const assetFingerprint = async (path) => {
    const response = await fetch(path, { method: 'HEAD', cache: 'no-cache' });
    if (!response.ok) return null;
    return response.headers.get('etag') || response.headers.get('last-modified') || null;
  };

  const readCurrentFingerprint = async () => {
    try {
      const tags = await Promise.all(FINGERPRINT_ASSETS.map(assetFingerprint));
      const map = {};
      FINGERPRINT_ASSETS.forEach((asset, idx) => {
        map[asset] = tags[idx];
      });
      return map;
    } catch (_) {
      return {};
    }
  };

  const hasAnyTag = (fp) => Object.values(fp).some(Boolean);

  const changedAssetsToken = (prevFp, currFp) => {
    let changed = false;
    const parts = [];
    for (const asset of FINGERPRINT_ASSETS) {
      const prev = prevFp[asset] || null;
      const curr = currFp[asset] || null;
      parts.push(curr || '');
      if (prev && curr && prev !== curr) changed = true;
    }
    return changed ? parts.join('|') : null;
  };

  const refreshSwCache = () => new Promise((resolve) => {
    const controller = navigator.serviceWorker.controller;
    if (!controller) {
      resolve();
      return;
    }
    const channel = new MessageChannel();
    const timer = setTimeout(resolve, 2000);
    channel.port1.onmessage = () => {
      clearTimeout(timer);
      resolve();
    };
    try {
      controller.postMessage({ type: 'REFRESH_CACHE' }, [channel.port2]);
    } catch (_) {
      clearTimeout(timer);
      resolve();
    }
  });

  const checkForUpdates = async (force = false) => {
    if (reloading || checking || navigator.onLine === false) return;
    const now = Date.now();
    if (!force && now - lastCheckAt < 500) return;
    lastCheckAt = now;
    checking = true;
    try {
      if (registration) {
        try {
          await registration.update();
        } catch (_) {}
      }
      if (reloading) return;
      if (!baseline) return;
      const current = await readCurrentFingerprint();
      if (reloading) return;
      if (!hasAnyTag(baseline)) {
        baseline = current;
        return;
      }
      const token = changedAssetsToken(baseline, current);
      if (token) {
        await refreshSwCache();
        triggerReload(token, false);
      }
    } finally {
      checking = false;
    }
  };

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        registration = reg;
        baselineReady = readCurrentFingerprint().then((fp) => {
          baseline = fp;
          lastCheckAt = Date.now();
        });
      })
      .catch((error) => {
        if (navigator.onLine !== false) {
          console.error('Service worker registration failed:', error);
        }
      });
  });

  const onReturnToApp = () => {
    if (document.visibilityState === 'hidden') {
      lastCheckAt = 0;
      return;
    }
    if (document.visibilityState && document.visibilityState !== 'visible') return;
    if (!baseline && baselineReady) {
      baselineReady.then(() => checkForUpdates(true));
    } else {
      checkForUpdates(false);
    }
  };

  window.addEventListener('focus', onReturnToApp);
  document.addEventListener('visibilitychange', onReturnToApp);
  window.addEventListener('blur', () => { lastCheckAt = 0; });
  setInterval(() => {
    if (!document.visibilityState || document.visibilityState === 'visible') {
      checkForUpdates(false);
    }
  }, 5 * 60 * 1000);
})();
