/*
 * Shared Playwright fixtures. Every browser context aborts Cloudflare requests
 * so the suite is hermetic, including service-worker and production-host tests.
 */
'use strict';

const base = require('@playwright/test');

const test = base.test.extend({
  context: async ({ context }, use) => {
    await context.route('**://static.cloudflareinsights.com/**', route => route.abort());
    await context.route('**://cloudflareinsights.com/**', route => route.abort());
    await use(context);
  }
});

async function routeProductionToLocal(context, baseURL, hostname = 'multiplications.pro') {
  await context.route(`https://${hostname}/**`, async route => {
    try {
      const requestedUrl = new URL(route.request().url());
      const localUrl = new URL(requestedUrl.pathname + requestedUrl.search, baseURL);
      const method = route.request().method();
      const response = await fetch(localUrl.href, { method });
      const headers = Object.fromEntries(response.headers.entries());
      const body = method === 'HEAD' ? undefined : Buffer.from(await response.arrayBuffer());
      await route.fulfill({ status: response.status, headers, body });
    } catch (error) {
      const failure = route.request().failure();
      const message = String(error && error.message || '');
      const aborted = Boolean(failure && failure.errorText.includes('ERR_ABORTED'));
      const closed = /has been closed|Route is already handled/i.test(message);
      if (!aborted && !closed) throw error;
    }
  });
}

module.exports = {
  test,
  expect: base.expect,
  routeProductionToLocal
};
