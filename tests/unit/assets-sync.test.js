/*
 * Unit tests: keeps the service-worker asset list and GitHub Pages deploy list in sync.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

function readSwAssets() {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const match = sw.match(/const ASSETS = \[([\s\S]*?)\];/);
  assert.ok(match, 'Could not find ASSETS array in sw.js');
  return [...match[1].matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]);
}

function readPagesAssets() {
  const yml = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'pages.yml'), 'utf8');
  const match = yml.match(/^\s*cp\s+(.+?)\s+_site\/$/m);
  assert.ok(match, 'Could not find cp command in .github/workflows/pages.yml');
  return match[1].trim().split(/\s+/);
}

test('every sw.js asset exists on disk and is deployed by pages.yml', () => {
  const swAssets = readSwAssets();
  const pagesAssets = new Set(readPagesAssets());

  assert.ok(swAssets.length > 0, 'sw.js ASSETS should not be empty');
  for (const asset of swAssets) {
    assert.ok(fs.existsSync(path.join(ROOT, asset)), `sw.js asset missing on disk: ${asset}`);
    assert.ok(pagesAssets.has(asset), `sw.js asset missing from pages.yml deploy step: ${asset}`);
  }
});

test('every pages.yml asset exists on disk', () => {
  for (const asset of readPagesAssets()) {
    assert.ok(fs.existsSync(path.join(ROOT, asset)), `pages.yml asset missing on disk: ${asset}`);
  }
});
