/*
 * Browser-level test: the service worker caches the app shell so the app
 * starts offline. Runs against the local static server — no external services.
 */
'use strict';

const { test, expect } = require('@playwright/test');

test('the app starts from cache when offline', async ({ page, context }) => {
  await page.goto('/');

  // Wait until the service worker has installed and cached the app shell
  await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) throw new Error('service workers unsupported');
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(async () => page.evaluate(async () => {
      const keys = await caches.keys();
      for (const key of keys) {
        const cache = await caches.open(key);
        if (await cache.match('./index.html')) return true;
        if (await cache.match(new URL('index.html', location.href).href)) return true;
      }
      return false;
    }), { timeout: 15_000 })
    .toBe(true);

  // Cut the network and reload: the cached shell must still start the app
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#math-prompt')).toBeVisible();
  await expect(page.locator('#round-progress-text')).toContainText('Question');
  await context.setOffline(false);
});
