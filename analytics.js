/*
 * Cloudflare Web Analytics (production only; deferred until after app and
 * service-worker startup; respects DNT, GPC, offline mode, and in-app opt-out).
 * Copyright (C) 2026 Sebastien Delmas
 * SPDX-License-Identifier: GPL-3.0-or-later (see LICENSE)
 */
(() => {
  'use strict';

  const productionHosts = ['multiplications.pro', 'www.multiplications.pro'];
  if (!productionHosts.includes(window.location.hostname)) return;

  let optedOut = navigator.onLine === false;
  try {
    const dntValues = [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack];
    const dntEnabled = dntValues.some(v => v === '1' || (typeof v === 'string' && v.toLowerCase() === 'yes'));
    const gpcEnabled = navigator.globalPrivacyControl === true || navigator.globalPrivacyControl === '1';
    const storageKey = (window.TTHCore && window.TTHCore.STORAGE_KEY) || 'times_table_hero_v1';
    const rawState = window.localStorage && window.localStorage.getItem(storageKey);
    const parsedState = rawState ? JSON.parse(rawState) : null;
    const userDisabled = Boolean(parsedState && parsedState.settings && parsedState.settings.analyticsEnabled === false);
    optedOut = optedOut || dntEnabled || gpcEnabled || userDisabled;
  } catch (_) {
    optedOut = true;
  }
  if (optedOut) return;

  const appendBeacon = () => {
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    script.setAttribute('data-cf-beacon', '{"token": "1e6a2398321b404696a5cbbe3b816a96"}');
    document.body.appendChild(script);
  };

  const scheduleBeacon = () => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(appendBeacon, { timeout: 2000 });
    } else {
      window.setTimeout(appendBeacon, 0);
    }
  };

  if (document.readyState === 'complete') {
    window.setTimeout(scheduleBeacon, 0);
  } else {
    window.addEventListener('load', () => window.setTimeout(scheduleBeacon, 0), { once: true });
  }
})();
