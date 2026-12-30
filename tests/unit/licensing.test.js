/*
 * Unit tests: verifies repository licensing, third-party notices, source
 * headers, Pages artifact notices, and LICENSING.md inventory completeness.
 * Copyright (C) 2026 Sebastien Delmas
 * SPDX-License-Identifier: GPL-3.0-or-later (see LICENSE)
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');

const TABLE_PAGES = Array.from({ length: 11 }, (_, i) => i + 2).flatMap((n) => [
  `table-${n}.html`,
  `table-de-${n}.html`
]);

const CHART_PAGES = ['chart.html', 'tableau-de-multiplication.html'];

const SHIPPED_FIRST_PARTY_FILES = [
  'index.html',
  'about.html',
  'about-fr.html',
  'privacy.html',
  '404.html',
  ...CHART_PAGES,
  ...TABLE_PAGES,
  'app.js',
  'tth-core.js',
  'locales.js',
  'styles.css',
  'privacy.css',
  'sw.js',
  'sw-register.js',
  'analytics.js',
  'privacy-theme.js',
  'chart-print.js'
];

const FILES_WITH_THIRD_PARTY_SVGS = [
  'index.html',
  'about.html',
  'about-fr.html',
  'privacy.html',
  '404.html',
  ...CHART_PAGES,
  ...TABLE_PAGES,
  'app.js'
];

function readInventoryPaths() {
  const md = fs.readFileSync(path.join(ROOT, 'LICENSING.md'), 'utf8');
  const start = md.indexOf('## Tracked-File Inventory');
  assert.ok(start !== -1, 'Could not find "## Tracked-File Inventory" section in LICENSING.md');
  const afterStart = md.slice(start + '## Tracked-File Inventory'.length);
  const nextHeadingOffset = afterStart.search(/^##\s+/m);
  const section = nextHeadingOffset === -1 ? afterStart : afterStart.slice(0, nextHeadingOffset);

  const paths = [];
  for (const line of section.split(/\r?\n/)) {
    const match = line.match(/^\|\s*`([^`]+)`\s*\|/);
    if (match) paths.push(match[1]);
  }
  return paths;
}

test('LICENSE contains verbatim GPLv3 text and matches package.json', () => {
  const license = fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8');
  assert.match(license, /GNU GENERAL PUBLIC LICENSE/);
  assert.match(license, /Version 3, 29 June 2007/);

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.license, 'GPL-3.0-or-later');
});

test('THIRD_PARTY_NOTICES.md preserves Feather MIT and Lucide ISC notices intact', () => {
  const notices = fs.readFileSync(path.join(ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8');
  assert.match(notices, /Copyright \(c\) 2013-2023 Cole Bemis/);
  assert.match(notices, /The above copyright notice and this permission notice shall be included/);
  assert.match(notices, /Copyright \(c\) 2026 Lucide Icons and Contributors/);
  assert.match(
    notices.replace(/\s+/g, ' '),
    /provided that the above copyright notice and this permission notice appear in all copies/
  );
  assert.match(notices, /Copyright \(c\) 2013-present Cole Bemis/);
});

test('pages.yml deploys LICENSE and THIRD_PARTY_NOTICES.md', () => {
  const yml = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'pages.yml'), 'utf8');
  const match = yml.match(/^\s*cp\s+(.+?)\s+_site\/$/m);
  assert.ok(match, 'Could not find cp command in .github/workflows/pages.yml');
  const deployed = new Set(match[1].trim().split(/\s+/));
  assert.ok(deployed.has('LICENSE'), 'LICENSE must be deployed by pages.yml');
  assert.ok(deployed.has('THIRD_PARTY_NOTICES.md'), 'THIRD_PARTY_NOTICES.md must be deployed by pages.yml');
});

test('shipped first-party source files carry SPDX license headers and SVG notice refs', () => {
  for (const rel of SHIPPED_FIRST_PARTY_FILES) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(
      content.includes('SPDX-License-Identifier: GPL-3.0-or-later'),
      `${rel} is missing SPDX-License-Identifier: GPL-3.0-or-later`
    );
  }
  for (const rel of FILES_WITH_THIRD_PARTY_SVGS) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(
      content.includes('THIRD_PARTY_NOTICES.md'),
      `${rel} contains third-party SVG paths and must reference THIRD_PARTY_NOTICES.md`
    );
  }
});

test('LICENSING.md inventory covers every tracked file and contains no stale paths', () => {
  const inventoryPaths = readInventoryPaths();
  assert.ok(inventoryPaths.length > 0, 'LICENSING.md inventory should not be empty');

  const inventorySet = new Set(inventoryPaths);
  assert.equal(inventorySet.size, inventoryPaths.length, 'LICENSING.md inventory contains duplicate entries');

  for (const rel of inventoryPaths) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `LICENSING.md entry missing on disk: ${rel}`);
  }

  for (const required of ['about.html', 'about-fr.html', 'LICENSING.md', 'THIRD_PARTY_NOTICES.md', 'sitemap.xml', 'tests/unit/licensing.test.js', 'tests/unit/seo.test.js']) {
    assert.ok(inventorySet.has(required), `LICENSING.md inventory missing ${required}`);
  }

  if (fs.existsSync(path.join(ROOT, '.git'))) {
    const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
      .trim()
      .split(/\r?\n/)
      .filter(Boolean);
    for (const rel of tracked) {
      assert.ok(inventorySet.has(rel), `Tracked file missing from LICENSING.md inventory: ${rel}`);
    }
  }
});
