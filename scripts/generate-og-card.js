/*
 * Generates the 1200x630 Open Graph social preview card (og-card.png)
 * for Times Table Hero (https://multiplications.pro/).
 * Copyright (C) 2026 Sebastien Delmas
 * SPDX-License-Identifier: GPL-3.0-or-later (see LICENSE)
 */
'use strict';

const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(ROOT, 'og-card.png');

const HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1200px;
      height: 630px;
      overflow: hidden;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: #f6f8fc;
      color: #0f172a;
    }
    .canvas {
      width: 1200px;
      height: 630px;
      padding: 56px 64px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 48px;
      background:
        radial-gradient(circle at 88% 18%, rgba(67, 56, 202, 0.10) 0%, rgba(67, 56, 202, 0) 46%),
        radial-gradient(circle at 12% 88%, rgba(79, 70, 229, 0.08) 0%, rgba(79, 70, 229, 0) 44%),
        #f6f8fc;
      border: 1px solid #d8e1ee;
    }
    .left {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 24px;
      min-width: 0;
    }
    .brand-row {
      display: flex;
      align-items: center;
      gap: 18px;
    }
    .brand-badge {
      width: 72px;
      height: 72px;
      border-radius: 18px;
      background: #4338ca;
      color: #ffffff;
      display: grid;
      place-items: center;
      box-shadow: 0 10px 24px rgba(67, 56, 202, 0.24);
      flex-shrink: 0;
    }
    .brand-badge svg {
      width: 38px;
      height: 38px;
      display: block;
    }
    .brand-domain {
      font-size: 20px;
      font-weight: 700;
      color: #4338ca;
      letter-spacing: -0.01em;
    }
    h1 {
      font-size: 58px;
      line-height: 1.08;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: #0f172a;
    }
    .subtitle {
      font-size: 26px;
      line-height: 1.38;
      font-weight: 500;
      color: #475569;
      max-width: 580px;
    }
    .pills {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 6px;
    }
    .pill {
      font-size: 18px;
      font-weight: 700;
      color: #1e293b;
      background: #ffffff;
      border: 1.5px solid #d8e1ee;
      padding: 10px 18px;
      border-radius: 999px;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
    }
    .pill.accent {
      background: #eef2ff;
      border-color: #c7d2fe;
      color: #3730a3;
    }
    .card {
      width: 380px;
      flex-shrink: 0;
      background: #ffffff;
      border: 1.5px solid #d8e1ee;
      border-radius: 26px;
      padding: 32px 30px;
      box-shadow: 0 18px 44px rgba(15, 23, 42, 0.09);
      display: flex;
      flex-direction: column;
      gap: 22px;
    }
    .card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 16px;
      font-weight: 700;
      color: #475569;
    }
    .status-badge {
      background: #dcfce7;
      color: #166534;
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 14px;
      font-weight: 800;
    }
    .progress-track {
      height: 10px;
      border-radius: 999px;
      background: #eff3f8;
      overflow: hidden;
    }
    .progress-fill {
      width: 68%;
      height: 100%;
      border-radius: 999px;
      background: #4338ca;
    }
    .equation {
      text-align: center;
      padding: 20px 0 8px;
      font-size: 62px;
      font-weight: 800;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
      color: #0f172a;
    }
    .equation .op {
      color: #4338ca;
      font-weight: 700;
    }
    .answer-box {
      background: #eef2ff;
      border: 2px solid #4338ca;
      border-radius: 16px;
      padding: 14px;
      text-align: center;
      font-size: 46px;
      font-weight: 800;
      color: #3730a3;
      font-variant-numeric: tabular-nums;
    }
    .card-hint {
      background: #eff3f8;
      border: 1px solid #d8e1ee;
      border-radius: 12px;
      padding: 12px 14px;
      font-size: 16px;
      font-weight: 600;
      color: #334155;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
    .card-footer {
      text-align: center;
      font-size: 16px;
      font-weight: 700;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="canvas">
    <div class="left">
      <div class="brand-row">
        <div class="brand-badge" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round">
            <path d="M7 7l10 10M17 7L7 17" />
          </svg>
        </div>
        <span class="brand-domain">multiplications.pro</span>
      </div>
      <h1>Times Table Hero</h1>
      <p class="subtitle">Free Adaptive Multiplication Practice (1–12)</p>
      <div class="pills">
        <span class="pill accent">Spaced Repetition</span>
        <span class="pill">Strategy Hints</span>
        <span class="pill">Offline Ready</span>
        <span class="pill">No Ads · 14 Languages</span>
      </div>
    </div>
    <div class="card">
      <div class="card-top">
        <span>Tables: 2–9</span>
        <span class="status-badge">Mastered</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill"></div>
      </div>
      <div class="equation">7 <span class="op">×</span> 8 <span class="op">=</span></div>
      <div class="answer-box">56</div>
      <div class="card-hint">7 × 8 = 40 + 16 = 56</div>
      <div class="card-footer">multiplications.pro</div>
    </div>
  </div>
</body>
</html>`;

async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    await page.setContent(HTML, { waitUntil: 'load' });
    await page.screenshot({ path: OUT_PATH, type: 'png' });
    console.log(`Generated ${OUT_PATH} (1200x630)`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
