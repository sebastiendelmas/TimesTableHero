/*
 * Browser-level tests: privacy policy, production-only analytics loading, and
 * DNT/GPC opt-out. The shared fixture blocks all Cloudflare requests; simulated
 * production origins are routed to the local static server without real DNS.
 */
'use strict';

const { test, expect, routeProductionToLocal } = require('./fixtures');

test.use({ ignoreHTTPSErrors: true });

async function gotoProductionApp({ context, page, baseURL }, hostname = 'multiplications.pro') {
  await routeProductionToLocal(context, baseURL, hostname);
  await page.goto(`https://${hostname}/`);
}

async function waitForDeferredAnalytics(page) {
  await page.evaluate(() => new Promise((resolve) => {
    const afterLoad = () => {
      // Match index.html's load -> setTimeout(scheduleBeacon, 0) -> requestIdleCallback hop.
      window.setTimeout(() => {
        const finish = () => window.setTimeout(resolve, 0);
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(finish, { timeout: 2500 });
        } else {
          window.setTimeout(resolve, 0);
        }
      }, 0);
    };
    if (document.readyState === 'complete') {
      afterLoad();
    } else {
      window.addEventListener('load', afterLoad, { once: true });
    }
  }));
}

function watchBeaconRequests(page) {
  const state = { requested: false };
  page.on('request', (request) => {
    if (request.url().includes('cloudflareinsights.com')) {
      state.requested = true;
    }
  });
  return state;
}

test('privacy policy opens from footer and describes connection data accurately', async ({ page }) => {
  await page.goto('/');

  const privacyLink = page.locator('.app-footer a[href="./privacy.html"]');
  await expect(privacyLink).toBeVisible();
  await privacyLink.click();

  await expect(page).toHaveURL(/\/privacy\.html$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeVisible();
  await expect(page.locator('main')).toContainText('see section 9');
  await expect(page.locator('main')).toContainText('Setup → Reset All Progress');
  await expect(page.locator('main')).not.toContainText('we collect no personal information from children');
  await expect(page.locator('main')).toContainText('An IP address can be personal data even when it is processed transiently.');
  await expect(page.locator('main')).toContainText('uses the IP address transiently to derive country-level location');
  await expect(page.locator('main a[href="https://github.com/sebastiendelmas/TimesTableHero"]')).toBeVisible();
  await expect(page.locator('main')).toContainText('privacy-theme.js');
  await expect(page.locator('main')).toContainText('It stores nothing, transmits nothing, and sets no cookies');
  await expect(page.locator('.back')).toHaveAttribute('href', './');
});

test('local app does not load Cloudflare Web Analytics', async ({ page }) => {
  const beacon = watchBeaconRequests(page);

  await page.goto('/');
  await expect(page.locator('#math-prompt')).toBeVisible();
  await waitForDeferredAnalytics(page);

  await expect(page.locator('script[data-cf-beacon]')).toHaveCount(0);
  expect(beacon.requested).toBe(false);
});

const BEACON_TOKEN = '1e6a2398321b404696a5cbbe3b816a96';
const BEACON_CONFIG = `{"token": "${BEACON_TOKEN}"}`;
const BEACON_STUB = `
  (function (globalScope) {
    var current = document.currentScript;
    var raw = current && current.getAttribute('data-cf-beacon');
    var config = raw ? JSON.parse(raw) : null;
    window.__cfBeacon = {
      token: config && config.token,
      hasCurrentScript: Boolean(current),
      classicTopLevel: globalScope === window
    };
    if (config && config.token && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon('https://cloudflareinsights.com/cdn-cgi/rum', raw);
    }
  })(this);
`;

async function expectProductionBeaconExecutes({ context, page, baseURL }, hostname) {
  let requestedBeacon = false;
  let rumRequest = null;
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  // Fulfill without CORS headers so classic non-CORS loading is verified alongside execution.
  await context.route('**://static.cloudflareinsights.com/beacon.min.js', (route) => {
    requestedBeacon = true;
    return route.fulfill({
      status: 200,
      contentType: 'application/javascript; charset=utf-8',
      body: BEACON_STUB
    });
  });
  await context.route('**://cloudflareinsights.com/cdn-cgi/rum', (route) => {
    rumRequest = {
      method: route.request().method(),
      body: route.request().postData()
    };
    return route.fulfill({ status: 204 });
  });

  await gotoProductionApp({ context, page, baseURL }, hostname);

  await expect(page.locator('#math-prompt')).toBeVisible();
  await expect(page.locator('script[data-cf-beacon]')).toHaveCount(1);
  await expect(page.locator('script[data-cf-beacon]')).not.toHaveAttribute('type', 'module');
  await expect.poll(() => requestedBeacon).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__cfBeacon || null)).toEqual({
    token: BEACON_TOKEN,
    hasCurrentScript: true,
    classicTopLevel: true
  });
  await expect.poll(() => rumRequest).toEqual({
    method: 'POST',
    body: BEACON_CONFIG
  });
  expect(pageErrors).toEqual([]);
}

test('production app loads Cloudflare Web Analytics by default when DNT and GPC are off', async ({ context, page, baseURL }) => {
  await expectProductionBeaconExecutes({ context, page, baseURL }, 'multiplications.pro');
});

test('www production host loads Cloudflare Web Analytics by default when DNT and GPC are off', async ({ context, page, baseURL }) => {
  await expectProductionBeaconExecutes({ context, page, baseURL }, 'www.multiplications.pro');
});

test('offline startup skips loading Cloudflare Web Analytics on production', async ({ context, page, baseURL }) => {
  const beacon = watchBeaconRequests(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'onLine', {
      get: () => false,
      configurable: true
    });
  });

  await gotoProductionApp({ context, page, baseURL });
  await expect(page.locator('#math-prompt')).toBeVisible();
  await waitForDeferredAnalytics(page);

  await expect(page.locator('script[data-cf-beacon]')).toHaveCount(0);
  expect(beacon.requested).toBe(false);
});

test('Global Privacy Control (GPC) skips loading Cloudflare Web Analytics on production', async ({ context, page, baseURL }) => {
  const beacon = watchBeaconRequests(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'globalPrivacyControl', {
      get: () => true,
      configurable: true
    });
  });

  await gotoProductionApp({ context, page, baseURL });
  await expect(page.locator('#math-prompt')).toBeVisible();
  await waitForDeferredAnalytics(page);

  await expect(page.locator('script[data-cf-beacon]')).toHaveCount(0);
  expect(beacon.requested).toBe(false);
});

test('Do Not Track (DNT) skips loading Cloudflare Web Analytics on production', async ({ context, page, baseURL }) => {
  const beacon = watchBeaconRequests(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'doNotTrack', {
      get: () => '1',
      configurable: true
    });
  });

  await gotoProductionApp({ context, page, baseURL });
  await expect(page.locator('#math-prompt')).toBeVisible();
  await waitForDeferredAnalytics(page);

  await expect(page.locator('script[data-cf-beacon]')).toHaveCount(0);
  expect(beacon.requested).toBe(false);
});

test('in-app Anonymous Analytics toggle skips loading Cloudflare Web Analytics on production', async ({ context, page, baseURL }) => {
  const beacon = watchBeaconRequests(page);
  await gotoProductionApp({ context, page, baseURL });

  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('#details-privacy > summary').click();
  const toggle = page.locator('#toggle-analytics');
  await expect(toggle).toBeChecked();
  await page.locator('label.switch:has(#toggle-analytics)').click();
  await expect(toggle).not.toBeChecked();

  beacon.requested = false;
  await page.reload();
  await expect(page.locator('#math-prompt')).toBeVisible();
  await waitForDeferredAnalytics(page);

  await expect(page.locator('script[data-cf-beacon]')).toHaveCount(0);
  expect(beacon.requested).toBe(false);
});

test('delayed analytics does not block app load or service-worker startup', async ({ context, page, baseURL }) => {
  let requestedBeacon = false;
  let releaseBeacon;
  const beaconGate = new Promise((resolve) => {
    releaseBeacon = resolve;
  });
  let beaconDone;
  const beaconSettled = new Promise((resolve) => {
    beaconDone = resolve;
  });
  await context.route('**://static.cloudflareinsights.com/beacon.min.js', async (route) => {
    requestedBeacon = true;
    try {
      await beaconGate;
      await route.abort().catch(() => {});
    } finally {
      beaconDone();
    }
  });

  try {
    await gotoProductionApp({ context, page, baseURL });
    await expect(page.locator('#math-prompt')).toBeVisible();
    expect(await page.evaluate(() => document.readyState)).toBe('complete');

    // The beacon request is deliberately still pending throughout these checks.
    await expect.poll(() => requestedBeacon).toBe(true);
    await expect(page.locator('script[data-cf-beacon]')).toHaveCount(1);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((resolve) => {
          navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
        });
      }
    });
    expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  } finally {
    releaseBeacon();
    if (requestedBeacon) {
      await beaconSettled;
    }
  }
});

test('theme choice propagates to privacy.html and survives skip-link navigation', async ({ page }) => {
  // Light theme selected while OS prefers dark
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('#details-comfort > summary').click();
  await page.locator('#theme-btns .theme-btn[data-theme-opt="light"]').click();
  await expect(page.locator('#privacy-link')).toHaveAttribute('href', './privacy.html#theme-light');
  await page.locator('#privacy-link').click();
  await expect(page).toHaveURL(/privacy\.html#theme-light$/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 248, 252)');

  // Activating the skip link changes hash to #main-content; theme must stay light
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/privacy\.html#main-content$/);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 248, 252)');

  // Dark theme selected while OS prefers light
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('#details-comfort > summary').click();
  await page.locator('#theme-btns .theme-btn[data-theme-opt="dark"]').click();
  await expect(page.locator('#privacy-link')).toHaveAttribute('href', './privacy.html#theme-dark');
  await page.locator('#privacy-link').click();
  await expect(page).toHaveURL(/privacy\.html#theme-dark$/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(11, 17, 32)');

  // Activating the skip link changes hash to #main-content; theme must stay dark
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/privacy\.html#main-content$/);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(11, 17, 32)');

  // Reset section matches inventory
  await expect(page.locator('#main-content')).toContainText('practice days, and table milestones');
});

test('theme anchor sets theme-color and survives skip-link navigation without a saved preference', async ({ page }) => {
  // No saved preference: the #theme-… anchor alone decides the appearance.
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/privacy.html#theme-dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(11, 17, 32)');
  expect(await page.locator('#meta-theme-color').getAttribute('content')).toBe('#0b1120');

  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/privacy\.html#main-content$/);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(11, 17, 32)');
  expect(await page.locator('#meta-theme-color').getAttribute('content')).toBe('#0b1120');

  // Fresh document: a fragment-only change would not re-run the theme script.
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await page.goto('/privacy.html#theme-light');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 248, 252)');
  expect(await page.locator('#meta-theme-color').getAttribute('content')).toBe('#4338ca');

  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/privacy\.html#main-content$/);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 248, 252)');
  expect(await page.locator('#meta-theme-color').getAttribute('content')).toBe('#4338ca');

  // A stale anchor never overrides an explicit saved preference.
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({ settings: { theme: 'light' } }));
  });
  await page.goto('/privacy.html#theme-dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 248, 252)');
  expect(await page.locator('#meta-theme-color').getAttribute('content')).toBe('#4338ca');
});
