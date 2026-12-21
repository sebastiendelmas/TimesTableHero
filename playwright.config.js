// Playwright configuration for the browser-level tests.
// The static server is started automatically (no external services needed).
'use strict';

const { defineConfig } = require('@playwright/test');

const PORT = Number(process.env.PORT) || 4173;

module.exports = defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    browserName: 'chromium',
    viewport: { width: 900, height: 800 },
    trace: 'off'
  },
  webServer: {
    command: 'node tests/e2e/static-server.js',
    port: PORT,
    reuseExistingServer: true
  }
});
