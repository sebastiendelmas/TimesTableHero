/*
 * Browser-level tests: the service worker caches the app shell so the app
 * starts offline and picks up new deployments without stale browser caches.
 * Runs against local HTTP servers — no external services.
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('./fixtures');

const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8'
};

/**
 * Starts a local HTTP server that mirrors GitHub Pages response headers
 * (Cache-Control: max-age=600, ETag, Last-Modified) so tests reproduce real
 * browser HTTP-cache and service-worker update behaviour.
 */
async function startDeployServer() {
  const state = {
    htmlRelease: 'v1',
    coreRelease: 'v1',
    swRelease: 'v1'
  };

  const server = http.createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch (_) {
      res.writeHead(400);
      res.end('bad request');
      return;
    }

    const sendWithCaching = (body, contentType, etag) => {
      const headers = {
        'Content-Type': contentType,
        'Cache-Control': 'max-age=600',
        'ETag': `"${etag}"`,
        'Last-Modified': 'Mon, 21 Dec 2026 10:14:03 GMT'
      };
      if (req.headers['if-none-match'] === `"${etag}"`) {
        res.writeHead(304, headers);
        res.end();
        return;
      }
      res.writeHead(200, headers);
      res.end(body);
    };

    if (pathname === '/' || pathname === '/index.html') {
      let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
      html = html.replace('</body>', `<div id="release-marker" hidden>${state.htmlRelease}</div></body>`);
      sendWithCaching(html, TYPES['.html'], `html-${state.htmlRelease}`);
      return;
    }

    if (pathname === '/tth-core.js') {
      let js = fs.readFileSync(path.join(ROOT, 'tth-core.js'), 'utf8');
      js += `\nwindow.__TTH_TEST_RELEASE = ${JSON.stringify(state.coreRelease)};\n`;
      sendWithCaching(js, TYPES['.js'], `core-${state.coreRelease}`);
      return;
    }

    if (pathname === '/sw.js') {
      let sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
      const suffix = state.swRelease === 'v1' ? '12' : '13';
      const replaced = sw.replace(/(\$\{CACHE_PREFIX\})v\d+/, `$1v${suffix}`);
      if (replaced === sw) {
        res.writeHead(500);
        res.end('failed to rewrite CACHE_NAME in sw.js');
        return;
      }
      sw = replaced;
      sendWithCaching(sw, TYPES['.js'], `sw-${state.swRelease}`);
      return;
    }

    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.resolve(ROOT, relative);
    if ((filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) || !fs.existsSync(filePath)) {
      res.writeHead(404);
      res.end('not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    sendWithCaching(fs.readFileSync(filePath), TYPES[ext] || 'application/octet-stream', `${relative}-static`);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    setDeployment(next) {
      Object.assign(state, next);
    },
    close() {
      return new Promise((resolve) => server.close(resolve));
    }
  };
}

async function waitForServiceWorkerReady(page) {
  await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) throw new Error('service workers unsupported');
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
      });
    }
  });
}

async function readReleases(page) {
  return page.evaluate(() => ({
    html: document.getElementById('release-marker')?.textContent || null,
    core: window.__TTH_TEST_RELEASE || null
  }));
}

test('the app and privacy policy start from cache when offline', async ({ page, context }) => {
  await page.goto('/');

  // Wait until the service worker has installed and cached the app shell
  await waitForServiceWorkerReady(page);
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

  // Cut the network: the cached shell and privacy page must remain usable
  try {
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#math-prompt')).toBeVisible();
    await expect(page.locator('#round-progress-text')).toContainText('Question');

    await page.locator('.app-footer a[href="./privacy.html"]').click();
    await expect(page).toHaveURL(/\/privacy\.html$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeVisible();

    await page.locator('.back').click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('#math-prompt')).toBeVisible();

    // Printable 12×12 chart linked from Learn tab also works offline
    await page.locator('.nav-btn[data-view="learn"]').click();
    await page.locator('#learn-chart-link').click();
    await expect(page).toHaveURL(/\/chart\.html$/);
    await expect(page.locator('.chart-table')).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});

test('new deployments replace stale max-age=600 HTTP caches on navigation and reload', async ({ page, context }) => {
  const server = await startDeployServer();
  try {
    await page.goto(server.baseUrl + '/');
    await waitForServiceWorkerReady(page);
    // Let the initial SW registration finish recording its baseline
    await page.waitForTimeout(200);
    expect(await readReleases(page)).toEqual({ html: 'v1', core: 'v1' });

    // Deploy v2 (HTML, JS and SW all updated) — normal navigation must not serve v1 from max-age=600
    server.setDeployment({ htmlRelease: 'v2', coreRelease: 'v2', swRelease: 'v2' });
    await page.goto(server.baseUrl + '/');
    await expect.poll(() => readReleases(page)).toEqual({ html: 'v2', core: 'v2' });

    // Deploy v3 (ONLY tth-core.js changed; index.html and sw.js unchanged) — reload must get v3 JS
    server.setDeployment({ coreRelease: 'v3' });
    await page.reload();
    await expect.poll(() => readReleases(page)).toEqual({ html: 'v2', core: 'v3' });

    // Deploy v4 (ONLY index.html changed; sw.js unchanged) — reload must get v4 HTML
    server.setDeployment({ htmlRelease: 'v4' });
    await page.reload();
    await expect.poll(() => readReleases(page)).toEqual({ html: 'v4', core: 'v3' });

    // Offline reload still serves the latest cached shell
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#math-prompt')).toBeVisible();
    expect(await readReleases(page)).toEqual({ html: 'v4', core: 'v3' });
  } finally {
    await context.setOffline(false);
    await server.close();
  }
});

test('an open tab reloads automatically when returning after an asset deployment', async ({ page, context }) => {
  const server = await startDeployServer();
  try {
    await page.goto(server.baseUrl + '/');
    await waitForServiceWorkerReady(page);
    // Wait briefly for the initial HEAD baseline check to complete
    await page.waitForTimeout(200);
    expect(await readReleases(page)).toEqual({ html: 'v1', core: 'v1' });

    // Deploy new HTML & JS WITHOUT touching sw.js
    server.setDeployment({ htmlRelease: 'v2', coreRelease: 'v2' });

    // Returning to the already-open tab/PWA triggers an automatic refresh
    await page.evaluate(() => {
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });

    await expect.poll(() => readReleases(page), { timeout: 10_000 }).toEqual({ html: 'v2', core: 'v2' });

    // The offline cache is refreshed too, so offline startup still runs v2
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#math-prompt')).toBeVisible();
    expect(await readReleases(page)).toEqual({ html: 'v2', core: 'v2' });
  } finally {
    await context.setOffline(false);
    await server.close();
  }
});

test('an open tab activates a new service worker and reloads automatically', async ({ page }) => {
  const server = await startDeployServer();
  try {
    await page.goto(server.baseUrl + '/');
    await waitForServiceWorkerReady(page);
    await page.waitForTimeout(200);
    expect(await readReleases(page)).toEqual({ html: 'v1', core: 'v1' });
    await expect
      .poll(async () => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('times-table-hero-'))))
      .toEqual([expect.stringMatching(/-v12$/)]);

    // Deploy ONLY a bumped sw.js so reload must happen via controllerchange, not asset fingerprint
    const reloaded = page.waitForEvent('load');
    server.setDeployment({ swRelease: 'v2' });

    await page.evaluate(() => {
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });

    await reloaded;

    // Old v12 cache is replaced by v13 after activating the new service worker
    await expect
      .poll(async () => page.evaluate(async () => {
        const keys = await caches.keys();
        return keys.filter((k) => k.startsWith('times-table-hero-'));
      }), { timeout: 10_000 })
      .toEqual([expect.stringMatching(/-v13$/)]);
  } finally {
    await server.close();
  }
});

test('a service worker update defers reload while mid-answer and reloads automatically when idle', async ({ page }) => {
  const server = await startDeployServer();
  try {
    await page.goto(server.baseUrl + '/');
    await waitForServiceWorkerReady(page);
    await page.waitForTimeout(200);
    await expect
      .poll(async () => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('times-table-hero-'))))
      .toEqual([expect.stringMatching(/-v12$/)]);

    // Learner starts typing an answer
    await page.keyboard.type('4');
    await expect(page.locator('#answerDisplay')).toContainText('4');

    // Deploy a new service worker ONLY (triggers controllerchange with null token)
    server.setDeployment({ swRelease: 'v2' });
    await page.evaluate(() => {
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });

    // Update banner appears while keeping the partial answer intact
    await expect(page.locator('#update-banner')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('#answerDisplay')).toContainText('4');

    // Clearing the answer emits tth:idle, which triggers the deferred controllerchange reload automatically
    const reloaded = page.waitForEvent('load');
    await page.keyboard.press('Backspace');
    await reloaded;
    await expect(page.locator('#update-banner')).toBeHidden({ timeout: 10_000 });
    await expect
      .poll(async () => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('times-table-hero-'))), { timeout: 10_000 })
      .toEqual([expect.stringMatching(/-v13$/)]);
  } finally {
    await server.close();
  }
});

test('an open tab defers reload while a learner has typed a partial answer', async ({ page }) => {
  const server = await startDeployServer();
  try {
    await page.goto(server.baseUrl + '/');
    await waitForServiceWorkerReady(page);
    await page.waitForTimeout(200);
    expect(await readReleases(page)).toEqual({ html: 'v1', core: 'v1' });

    // Learner starts typing an answer
    await page.keyboard.type('4');
    await expect(page.locator('#answerDisplay')).toContainText('4');

    // Deploy new HTML & JS WITHOUT touching sw.js
    server.setDeployment({ htmlRelease: 'v2', coreRelease: 'v2' });

    await page.evaluate(() => {
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });

    // Should show update banner instead of abruptly wiping the typed answer
    await expect(page.locator('#update-banner')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('#answerDisplay')).toContainText('4');
    expect(await readReleases(page)).toEqual({ html: 'v1', core: 'v1' });

    // Clicking Refresh applies the update
    await page.locator('#btn-refresh-app').click();
    await expect.poll(() => readReleases(page), { timeout: 10_000 }).toEqual({ html: 'v2', core: 'v2' });
  } finally {
    await server.close();
  }
});
