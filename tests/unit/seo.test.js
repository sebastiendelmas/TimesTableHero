/*
 * Unit tests: verifies robots.txt, sitemap.xml, metadata, OG card, hreflang,
 * JSON-LD structured data, deep-links, 404.html, and crawlable static copy.
 * Copyright (C) 2026 Sebastien Delmas
 * SPDX-License-Identifier: GPL-3.0-or-later (see LICENSE)
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function readPagesAssets() {
  const yml = read('.github/workflows/pages.yml');
  const match = yml.match(/^\s*cp\s+(.+?)\s+_site\/$/m);
  assert.ok(match, 'Could not find cp command in .github/workflows/pages.yml');
  return new Set(match[1].trim().split(/\s+/));
}

const TABLE_NUMBERS = Array.from({ length: 11 }, (_, i) => i + 2);
const BILINGUAL_PAIRS = [
  { en: 'about.html', fr: 'about-fr.html' },
  { en: 'chart.html', fr: 'tableau-de-multiplication.html' },
  ...TABLE_NUMBERS.map((n) => ({ en: `table-${n}.html`, fr: `table-de-${n}.html` }))
];

test('robots.txt allows crawling and points to canonical sitemap.xml', () => {
  const robots = read('robots.txt');
  assert.match(robots, /^User-agent:\s*\*/m);
  assert.match(robots, /^Allow:\s*\/$/m);
  assert.doesNotMatch(robots, /^Disallow:\s*\/$/m);
  assert.match(robots, /^Sitemap:\s*https:\/\/multiplications\.pro\/sitemap\.xml$/m);
});

test('sitemap.xml lists canonical URLs with xhtml hreflang alternates and pages.yml deploys all assets', () => {
  const sitemap = read('sitemap.xml');
  assert.match(sitemap, /<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(sitemap, /xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/);
  assert.match(sitemap, /<loc>https:\/\/multiplications\.pro\/<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/multiplications\.pro\/privacy\.html<\/loc>/);
  assert.doesNotMatch(sitemap, /404\.html/, '404.html must not appear in sitemap.xml');

  const deployed = readPagesAssets();
  assert.ok(deployed.has('robots.txt'), 'robots.txt must be deployed by pages.yml');
  assert.ok(deployed.has('sitemap.xml'), 'sitemap.xml must be deployed by pages.yml');
  assert.ok(deployed.has('og-card.png'), 'og-card.png must be deployed by pages.yml');
  assert.ok(deployed.has('404.html'), '404.html must be deployed by pages.yml');
  assert.ok(deployed.has('chart-print.js'), 'chart-print.js must be deployed by pages.yml');
  assert.ok(fs.existsSync(path.join(ROOT, 'og-card.png')), 'og-card.png must exist on disk');

  for (const { en, fr } of BILINGUAL_PAIRS) {
    assert.ok(sitemap.includes(`<loc>https://multiplications.pro/${en}</loc>`), `sitemap missing ${en}`);
    assert.ok(sitemap.includes(`<loc>https://multiplications.pro/${fr}</loc>`), `sitemap missing ${fr}`);
    assert.ok(sitemap.includes(`<xhtml:link rel="alternate" hreflang="en" href="https://multiplications.pro/${en}" />`), `sitemap missing hreflang en for ${en}`);
    assert.ok(sitemap.includes(`<xhtml:link rel="alternate" hreflang="fr" href="https://multiplications.pro/${fr}" />`), `sitemap missing hreflang fr for ${fr}`);
    assert.ok(deployed.has(en), `${en} must be deployed by pages.yml`);
    assert.ok(deployed.has(fr), `${fr} must be deployed by pages.yml`);
  }
});

test('all indexable pages have core SEO metadata, OG card, and no noindex tag', () => {
  const pages = [
    { file: 'index.html', url: 'https://multiplications.pro/', ogCard: true },
    { file: 'privacy.html', url: 'https://multiplications.pro/privacy.html', ogCard: false },
    ...BILINGUAL_PAIRS.flatMap(({ en, fr }) => [
      { file: en, url: `https://multiplications.pro/${en}`, ogCard: true },
      { file: fr, url: `https://multiplications.pro/${fr}`, ogCard: true }
    ])
  ];

  for (const { file, url, ogCard } of pages) {
    const html = read(file);
    assert.doesNotMatch(html, /<meta[^>]+name=["']robots["'][^>]+noindex/i, `${file} must not contain noindex`);
    assert.match(html, /<title[^>]*>[^<]+<\/title>/i, `${file} must have a non-empty <title>`);
    assert.match(html, /<meta\s+name="description"\s+content="[^"]+"/i, `${file} must have a meta description`);
    assert.ok(
      html.includes(`<link rel="canonical" href="${url}" />`),
      `${file} must have canonical link to ${url}`
    );
    assert.match(html, /<meta\s+property="og:title"\s+content="[^"]+"/i, `${file} must have og:title`);
    assert.match(html, /<meta\s+property="og:description"\s+content="[^"]+"/i, `${file} must have og:description`);
    assert.ok(
      html.includes(`<meta property="og:url" content="${url}" />`),
      `${file} must have og:url ${url}`
    );
    if (ogCard) {
      assert.ok(html.includes('content="https://multiplications.pro/og-card.png"'), `${file} must reference og-card.png`);
      assert.ok(html.includes('name="twitter:card" content="summary_large_image"'), `${file} must use summary_large_image`);
    }
  }
});

test('index.html, guides, charts, and table pages have valid JSON-LD, hreflang, deep-links, and no em-dashes', () => {
  const indexHtml = read('index.html');
  assert.doesNotMatch(indexHtml, /id="about-guide"/, 'inline #about-guide should not clutter index.html');
  assert.match(indexHtml, /href="\.\/about\.html"/, 'index.html footer must link to ./about.html');

  const ldMatch = indexHtml.match(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/i);
  assert.ok(ldMatch, 'index.html must include a JSON-LD script block');
  const ld = JSON.parse(ldMatch[1]);
  assert.equal(ld['@context'], 'https://schema.org');
  assert.equal(ld['@type'], 'WebApplication');
  assert.equal(ld.url, 'https://multiplications.pro/');
  assert.equal(ld.isAccessibleForFree, true);
  assert.equal(ld.image, 'https://multiplications.pro/og-card.png');

  for (const { en, fr } of BILINGUAL_PAIRS) {
    for (const file of [en, fr]) {
      const html = read(file);
      assert.ok(!html.includes('—'), `${file} should not contain em-dashes`);
      assert.ok(html.includes(`<link rel="alternate" hreflang="en" href="https://multiplications.pro/${en}" />`), `${file} missing hreflang="en"`);
      assert.ok(html.includes(`<link rel="alternate" hreflang="fr" href="https://multiplications.pro/${fr}" />`), `${file} missing hreflang="fr"`);
      assert.ok(html.includes(`<link rel="alternate" hreflang="x-default" href="https://multiplications.pro/${en}" />`), `${file} missing hreflang="x-default"`);

      const match = html.match(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/i);
      assert.ok(match, `${file} must include a JSON-LD script block`);
      const data = JSON.parse(match[1]);
      assert.equal(data['@context'], 'https://schema.org');
      assert.ok(Array.isArray(data['@graph']) && data['@graph'].length >= 2, `${file} JSON-LD @graph missing entries`);
    }
  }

  for (const n of TABLE_NUMBERS) {
    const enHtml = read(`table-${n}.html`);
    const frHtml = read(`table-de-${n}.html`);
    assert.ok(enHtml.includes(`href="./?tables=${n}"`), `table-${n}.html must deep-link to ./?tables=${n}`);
    assert.ok(frHtml.includes(`href="./?tables=${n}&amp;lang=fr"`) || frHtml.includes(`href="./?tables=${n}&lang=fr"`), `table-de-${n}.html must deep-link to ./?tables=${n}&lang=fr`);
  }

  const aboutHtml = read('about.html');
  const mainMatch = aboutHtml.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  assert.ok(mainMatch, 'about.html must include a <main> landmark');
  const aboutText = mainMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.ok(aboutText.length >= 300, 'about.html should contain substantive crawlable copy');
  assert.match(aboutText, /spaced repetition/i);
  assert.match(aboutText, /6–9|6-9/);
  assert.match(aboutText, /parents and teachers/i);

  const aboutFrHtml = read('about-fr.html');
  const mainFrMatch = aboutFrHtml.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  assert.ok(mainFrMatch, 'about-fr.html must include a <main> landmark');
  const aboutFrText = mainFrMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.ok(aboutFrText.length >= 300, 'about-fr.html should contain substantive crawlable copy');
  assert.match(aboutFrText, /répétition espacée/i);
  assert.match(aboutFrText, /6–9|6-9/);
  assert.match(aboutFrText, /parents et enseignants/i);
});

test('404.html exists, uses noindex, and avoids em-dashes', () => {
  const html = read('404.html');
  assert.match(html, /<meta\s+name="robots"\s+content="noindex,\s*follow"/i);
  assert.ok(!html.includes('—'), '404.html should not contain em-dashes');
  assert.ok(html.includes('href="./"'), '404.html must link back to ./');
});
