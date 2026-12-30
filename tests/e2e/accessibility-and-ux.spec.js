/*
 * Browser-level tests: accessibility, keyboard navigation, CSP/console hygiene,
 * RTL/i18n, numpad & phone-keyboard switching, mid-round settings edge cases,
 * and mobile viewport layout.
 */
'use strict';

const { test, expect } = require('./fixtures');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.locator('#math-prompt')).toBeVisible();
});

test('zero CSP violations, console errors, or page errors across all views', async ({ page }) => {
  const cspViolations = [];
  const consoleErrors = [];
  const pageErrors = [];

  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__cspViolations.push(`${e.violatedDirective}: ${e.blockedURI}`);
    });
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.reload();
  await expect(page.locator('#math-prompt')).toBeVisible();

  await page.getByRole('button', { name: /Mastery|📊/ }).click();
  await expect(page.locator('#view-grid')).toBeVisible();

  await page.getByRole('button', { name: /Setup|⚙️/ }).click();
  await expect(page.locator('#view-settings')).toBeVisible();

  await page.locator('.app-footer a[href="./privacy.html"]').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeVisible();

  const mainViolations = cspViolations.concat(await page.evaluate(() => window.__cspViolations || []));
  expect(mainViolations).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('viewport meta allows pinch-zoom and main landmark stays visible across views', async ({ page }) => {
  const viewport = await page.locator('meta[name="viewport"]').getAttribute('content');
  expect(viewport).not.toContain('user-scalable=no');
  expect(viewport).not.toContain('maximum-scale=1');

  const practiceBtn = page.locator('.nav-btn[data-view="practice"]');
  const gridBtn = page.locator('.nav-btn[data-view="grid"]');
  const settingsBtn = page.locator('.nav-btn[data-view="settings"]');

  await expect(page.locator('main')).toBeVisible();
  await expect(practiceBtn).toHaveAttribute('aria-current', 'page');

  await gridBtn.click();
  await expect(page.locator('main')).toBeVisible();
  await expect(gridBtn).toHaveAttribute('aria-current', 'page');
  await expect(practiceBtn).not.toHaveAttribute('aria-current', 'page');

  await settingsBtn.click();
  await expect(page.locator('main')).toBeVisible();
  await expect(settingsBtn).toHaveAttribute('aria-current', 'page');
});

test('keyboard Enter activates nav buttons, privacy link, and summary actions without hijacking', async ({ page }) => {
  // Tab/focus Setup nav button and press Enter
  const settingsBtn = page.locator('.nav-btn[data-view="settings"]');
  await settingsBtn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#view-settings')).toBeVisible();

  // Focus Mastery nav button and press Enter
  const gridBtn = page.locator('.nav-btn[data-view="grid"]');
  await gridBtn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#view-grid')).toBeVisible();

  // Return to Practice, focus Privacy Policy link and press Enter
  const practiceBtn = page.locator('.nav-btn[data-view="practice"]');
  await practiceBtn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#view-practice')).toBeVisible();

  const privacyLink = page.locator('.app-footer a[href="./privacy.html"]');
  await privacyLink.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/privacy\.html$/);
});

test('global Enter works on round summary button when focused', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { roundLength: 10 },
      round: { total: 1, answered: 0, correct: 0, totalScore: 0, missed: [], corrected: [], queue: null, warmup: [], praise: null }
    }));
  });
  await page.reload();
  await expect(page.locator('#round-progress-text')).toContainText('Last question');
  await expect(page.locator('#math-prompt')).toBeVisible();

  await page.keyboard.type('999');
  await page.keyboard.press('Enter');
  await expect(page.locator('#feedback-banner')).toContainText('999');
  await page.keyboard.press('Enter');
  await expect(page.locator('#round-summary')).toBeVisible();

  const newRoundBtn = page.locator('#btn-new-round');
  await newRoundBtn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#practice-card')).toBeVisible();
});

test('Setup controls have accessible names and native reset dialog manages focus', async ({ page }) => {
  await page.locator('.nav-btn[data-view="settings"]').click();

  // Collapsed accordions show localized descriptive subtitles instead of partial values
  await expect(page.locator('#details-scoring .accordion-subtitle')).toHaveText(/Target time/i);
  await expect(page.locator('#details-comfort .accordion-subtitle')).toHaveText(/Theme/i);
  await expect(page.locator('#details-privacy .accordion-subtitle')).toHaveText(/Anonymous analytics/i);

  await page.locator('#language-select').selectOption('fr');
  await expect(page.locator('#details-scoring .accordion-subtitle')).toHaveText(/Temps cible/i);
  await expect(page.locator('#details-comfort .accordion-subtitle')).toHaveText(/Thème/i);
  await expect(page.locator('#details-privacy .accordion-subtitle')).toHaveText(/Statistiques anonymes/i);
  await page.locator('#language-select').selectOption('en');

  await page.locator('#details-scoring > summary').click();
  await page.locator('#details-comfort > summary').click();
  await page.locator('#details-privacy > summary').click();

  await expect(page.getByRole('slider', { name: /Target Time/i })).toBeVisible();
  await expect(page.getByRole('slider', { name: /Min Score/i })).toBeVisible();

  const checkboxes = page.locator('#view-settings input[type="checkbox"]');
  await expect(checkboxes).toHaveCount(7);
  await expect(page.getByRole('checkbox', { name: /Auto-Start Next Round/i })).toBeAttached();
  await expect(page.getByRole('checkbox', { name: /Allow Phone Keyboard/i })).toBeAttached();
  await expect(page.getByRole('checkbox', { name: /Show Built-in Numpad/i })).toBeAttached();
  await expect(page.getByRole('checkbox', { name: /Show Live Timer Bar/i })).toBeAttached();
  await expect(page.getByRole('checkbox', { name: /Sound Effects/i })).toBeAttached();
  await expect(page.getByRole('checkbox', { name: /Show Strategy Hints/i })).toBeAttached();
  await expect(page.getByRole('checkbox', { name: /Anonymous Analytics/i })).toBeAttached();

  // Reset dialog opens, Escape closes, and focus returns to trigger button
  const trigger = page.locator('#btn-open-reset');
  await trigger.focus();
  await trigger.click();
  await expect(page.locator('#reset-modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#reset-modal')).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('Mastery heatmap cells are keyboard-focusable buttons and filter toggles aria-pressed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('.nav-btn[data-view="grid"]').click();

  const table = page.locator('#heatmap-table');
  const yIdle = (await table.boundingBox()).y;

  // Focusing an active cell (2×2) and then an inactive cell (12×7) causes 0px vertical shift
  const activeCell = page.locator('#heatmap-table tbody tr').nth(1).locator('button.heatmap-cell-btn').nth(1);
  await activeCell.focus();
  await expect(page.locator('#cell-inspector')).toContainText('2 × 2 = 4');
  await expect(page.locator('#cell-inspector')).toContainText('Mastery:');
  const yActive = (await table.boundingBox()).y;

  const inactiveCell = page.locator('#heatmap-table tbody tr').nth(11).locator('button.heatmap-cell-btn').nth(6);
  await inactiveCell.focus();
  await expect(page.locator('#cell-inspector')).toContainText('12 × 7 = 84');
  await expect(page.locator('#cell-inspector .inspector-inactive-pill')).toBeVisible();
  const yInactive = (await table.boundingBox()).y;

  expect(yActive).toBe(yIdle);
  expect(yInactive).toBe(yIdle);

  const filterBtn = page.locator('#btn-heatmap-filter');
  await expect(filterBtn).toHaveAttribute('aria-pressed', 'false');
  await filterBtn.click();
  await expect(filterBtn).toHaveAttribute('aria-pressed', 'true');

  const cellBtn = page.locator('#heatmap-table button.heatmap-cell-btn').first();
  await cellBtn.focus();
  await expect(page.locator('#cell-inspector')).toContainText('×');
  await expect(page.locator('#cell-inspector')).toContainText('Mastery:');
});

test('built-in numpad enters digits and Phone Keyboard toggle switches input control', async ({ page }) => {
  await page.locator('.num-key[data-key="4"]').click();
  await page.locator('.num-key[data-key="2"]').click();
  await expect(page.locator('#answerDisplay')).toContainText('42');

  await page.locator('.num-key[data-key="del"]').click();
  await expect(page.locator('#answerDisplay')).toContainText('4');

  // Phone Keyboard toggle lives in Setup -> Input & Comfort
  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('#details-comfort > summary').click();
  await page.locator('label.switch:has(#toggle-phone-keyboard)').click();
  await expect(page.locator('#toggle-phone-keyboard')).toBeChecked();
  await page.locator('.nav-btn[data-view="practice"]').click();
  await expect(page.locator('#answer-input')).toBeVisible();
  await expect(page.locator('#submit-btn')).toBeVisible();

  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('label.switch:has(#toggle-phone-keyboard)').click();
  await expect(page.locator('#toggle-phone-keyboard')).not.toBeChecked();
  await page.locator('.nav-btn[data-view="practice"]').click();
  await expect(page.locator('#answerDisplay')).toBeVisible();
});

test('language switching handles Arabic RTL with LTR math and fixes Dutch typo', async ({ page }) => {
  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('#details-comfort > summary').click();

  await page.locator('#language-select').selectOption('nl');
  await expect(page.locator('#label-phone-keyboard')).toHaveText('Telefoortoetsenbord toestaan');

  await page.locator('#language-select').selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#math-prompt')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('#hud-mastery')).toHaveAttribute('dir', 'ltr');
});

test('theme selector switches Auto / Light / Dark and persists across reload', async ({ page }) => {
  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('#details-comfort > summary').click();

  const autoBtn = page.locator('.theme-btn[data-theme-opt="auto"]');
  const darkBtn = page.locator('.theme-btn[data-theme-opt="dark"]');
  const lightBtn = page.locator('.theme-btn[data-theme-opt="light"]');

  await expect(autoBtn).toHaveAttribute('aria-pressed', 'true');
  await darkBtn.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(darkBtn).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('#details-comfort > summary').click();
  await lightBtn.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('empty state hides practice card and links directly to Setup', async ({ page }) => {
  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('#btn-select-clear').click();
  await page.locator('.nav-btn[data-view="practice"]').click();

  await expect(page.locator('#empty-tables-state')).toBeVisible();
  await expect(page.locator('#practice-card')).toBeHidden();

  await page.locator('#btn-empty-open-setup').click();
  await expect(page.locator('#view-settings')).toBeVisible();
  await expect(page.locator('#view-practice')).toBeHidden();
});

test('switching to Mastery or Setup from Round Summary hides Practice completely on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { selectedTables: [2], roundLength: 10, autoNextRound: false },
      round: { total: 1, answered: 0, correct: 0, totalScore: 0, missed: [], corrected: [], queue: null, warmup: [], praise: null }
    }));
  });
  await page.reload();
  await expect(page.locator('#math-prompt')).toBeVisible();
  await page.keyboard.type('999');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.locator('#round-summary')).toBeVisible();

  await page.locator('.nav-btn[data-view="grid"]').click();
  await expect(page.locator('#view-grid')).toBeVisible();
  await expect(page.locator('#view-practice')).toBeHidden();
  await expect(page.locator('#round-summary')).toBeHidden();

  await page.locator('.nav-btn[data-view="settings"]').click();
  await expect(page.locator('#view-settings')).toBeVisible();
  await expect(page.locator('#view-practice')).toBeHidden();
  await expect(page.locator('#round-summary')).toBeHidden();

  await page.locator('#btn-select-clear').click();
  await page.locator('.nav-btn[data-view="practice"]').click();
  await page.locator('#btn-new-round').click();
  await expect(page.locator('#empty-tables-state')).toBeVisible();

  await page.locator('.nav-btn[data-view="grid"]').click();
  await expect(page.locator('#view-grid')).toBeVisible();
  await expect(page.locator('#view-practice')).toBeHidden();
  await expect(page.locator('#empty-tables-state')).toBeHidden();
});

test('reducing roundLength mid-round cleanly ends the round on return to Practice', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { roundLength: 15 },
      round: { total: 15, answered: 10, correct: 10, totalScore: 1000, missed: [], corrected: [], queue: null, warmup: [], praise: null }
    }));
    location.reload();
  });
  await expect(page.locator('#round-progress-text')).toHaveText('Question 11 / 15');

  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('.round-len-btn[data-round="10"]').click();
  await page.locator('.nav-btn[data-view="practice"]').click();

  await expect(page.locator('#round-summary')).toBeVisible();
  await expect(page.locator('#summary-accuracy-sub')).toHaveText('10 / 10');
});

test('mobile viewport renders without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.locator('#math-prompt')).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});

test('brand icon mark is centered inside its container on desktop and mobile', async ({ page }) => {
  const assertCentered = async () => {
    const outer = await page.locator('.brand-icon').boundingBox();
    const inner = await page.locator('.brand-icon-svg').boundingBox();
    expect(outer && inner).toBeTruthy();
    const cxOuter = outer.x + outer.width / 2;
    const cyOuter = outer.y + outer.height / 2;
    const cxInner = inner.x + inner.width / 2;
    const cyInner = inner.y + inner.height / 2;
    expect(Math.abs(cxOuter - cxInner)).toBeLessThanOrEqual(1);
    expect(Math.abs(cyOuter - cyInner)).toBeLessThanOrEqual(1);
  };

  await page.setViewportSize({ width: 1280, height: 800 });
  await assertCentered();

  await page.setViewportSize({ width: 390, height: 844 });
  await assertCentered();
});

test('desktop practice header stays on one single line with compact table ranges', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('#active-tables-label')).toHaveText('Tables: 2–9');

  const checkSingleLine = async () => {
    const labelBox = await page.locator('#active-tables-label').boundingBox();
    const badgeBox = await page.locator('#fact-status-badge').boundingBox();
    expect(labelBox && badgeBox).toBeTruthy();

    expect(labelBox.height).toBeLessThanOrEqual(36);
    expect(badgeBox.height).toBeLessThanOrEqual(36);

    const centerY = (b) => b.y + b.height / 2;
    expect(Math.abs(centerY(labelBox) - centerY(badgeBox))).toBeLessThanOrEqual(6);
    expect(labelBox.x + labelBox.width).toBeLessThanOrEqual(badgeBox.x + 1);
  };

  await checkSingleLine();

  // Stress case: non-contiguous tables + long mastered status badge
  await page.evaluate(() => {
    const facts = {};
    for (let b = 1; b <= 12; b++) {
      for (const a of [1, 3, 5, 7, 9, 11]) {
        facts[`${a}_${b}`] = { mastery: 100, attempts: 5, fastHits: 5, slowHits: 0, misses: 0, weight: 2, totalTime: 5, avgTimeMs: 1000, lastSeenStep: 1, interval: 10, dueStep: 999 };
      }
    }
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { selectedTables: [1, 3, 5, 7, 9, 11] },
      facts
    }));
  });
  await page.reload();
  await expect(page.locator('#active-tables-label')).toHaveText('Tables: 1, 3, 5, 7, 9, 11');
  await expect(page.locator('#fact-status-badge')).toContainText('100%');
  await checkSingleLine();
});

for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
  for (const locale of ['en', 'fr']) {
    test(`mobile practice header stays clean on one row (${vp.width}x${vp.height}, ${locale})`, async ({ page }) => {
      await page.setViewportSize(vp);
      await page.evaluate((lang) => {
        const facts = {};
        for (let b = 1; b <= 12; b++) {
          facts[`2_${b}`] = { mastery: 30, attempts: 2, fastHits: 0, slowHits: 0, misses: 2, weight: 20, totalTime: 4, avgTimeMs: 2000, lastSeenStep: 1, interval: 2, dueStep: 0 };
        }
        localStorage.setItem('times_table_hero_v1', JSON.stringify({
          settings: { locale: lang, selectedTables: [2] },
          facts
        }));
      }, locale);
      await page.reload();
      await expect(page.locator('#math-prompt')).toBeVisible();

      await expect(page.locator('#active-tables-label')).toBeHidden();

      const badgeBox = await page.locator('#fact-status-badge').boundingBox();
      expect(badgeBox).toBeTruthy();
      expect(badgeBox.height).toBeLessThanOrEqual(34);

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflow).toBe(false);
    });
  }
}

test('mobile Table Mastery Check keeps check label on its own line above status badge', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    const facts = {};
    for (let b = 1; b <= 9; b++) {
      facts[`7_${b}`] = { mastery: 75, attempts: 3, fastHits: 3, slowHits: 0, misses: 0, weight: 5, totalTime: 3, avgTimeMs: 1000, lastSeenStep: b, interval: 4, dueStep: 100 };
    }
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { selectedTables: [7] },
      facts
    }));
  });
  await page.reload();
  await page.locator('.nav-btn[data-view="grid"]').click();
  await page.locator('.table-mastery-btn[data-table="7"]').click();

  const label = page.locator('#active-tables-label');
  await expect(label).toBeVisible();
  await expect(label).toContainText('Table ×7 Mastery Check');

  const labelBox = await label.boundingBox();
  const badgeBox = await page.locator('#fact-status-badge').boundingBox();
  expect(labelBox && badgeBox).toBeTruthy();

  expect(labelBox.height).toBeLessThanOrEqual(28);
  expect(labelBox.y + labelBox.height).toBeLessThanOrEqual(badgeBox.y + 1);
  expect(badgeBox.height).toBeLessThanOrEqual(34);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});

for (const vp of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
  test(`numpad stays strictly in place across empty, fast, slow, and wrong+hint feedback (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.evaluate(() => {
      localStorage.setItem('times_table_hero_v1', JSON.stringify({
        settings: { selectedTables: [7], targetTime: 2, roundLength: 10 },
        facts: {}
      }));
    });
    await page.reload();
    await expect(page.locator('#numpad')).toBeVisible();

    const numpadY = async () => (await page.locator('#numpad').boundingBox()).y;
    const yEmpty = await numpadY();

    // Fast correct answer
    const prompt1 = (await page.locator('#math-prompt').innerText()).trim();
    const m1 = prompt1.match(/(\d+)\s*×\s*(\d+)/);
    await page.keyboard.type(String(Number(m1[1]) * Number(m1[2])));
    await page.keyboard.press('Enter');
    await expect(page.locator('.feedback-banner.fast')).toBeVisible();
    expect(await numpadY()).toBe(yEmpty);
    await expect(page.locator('#feedback-banner.empty')).toBeVisible({ timeout: 5000 });

    // Slow correct answer (wait slightly past 2s targetTime)
    await page.waitForTimeout(2200);
    const prompt2 = (await page.locator('#math-prompt').innerText()).trim();
    const m2 = prompt2.match(/(\d+)\s*×\s*(\d+)/);
    await page.keyboard.type(String(Number(m2[1]) * Number(m2[2])));
    await page.keyboard.press('Enter');
    await expect(page.locator('.feedback-banner.slow')).toBeVisible();
    expect(await numpadY()).toBe(yEmpty);
    await expect(page.locator('#feedback-banner.empty')).toBeVisible({ timeout: 5000 });

    // Wrong answer with strategy hint (rendered below numpad)
    await page.keyboard.type('999');
    await page.keyboard.press('Enter');
    await expect(page.locator('.feedback-banner.wrong')).toBeVisible();
    await expect(page.locator('#feedback-tip-slot .feedback-tip-box')).toBeVisible();
    expect(await numpadY()).toBe(yEmpty);

    const npBox = await page.locator('#numpad').boundingBox();
    const tipBox = await page.locator('#feedback-tip-slot .feedback-tip-box').boundingBox();
    expect(tipBox.y).toBeGreaterThanOrEqual(npBox.y + npBox.height);

    if (vp.name === 'mobile') {
      const navBox = await page.locator('.main-nav').boundingBox();
      expect(tipBox.y + tipBox.height).toBeLessThanOrEqual(navBox.y + 1);
    }
  });
}

test('answer display does not double-announce; dedicated live region updates only on input and clears on advance', async ({ page }) => {
  const answerDisplay = page.locator('#answerDisplay');
  await expect(answerDisplay).toBeVisible();
  await expect(answerDisplay).not.toHaveAttribute('aria-live', /.+/);
  await expect(answerDisplay).toHaveAttribute('role', 'img');
  await expect(page.locator('#feedback-tip-slot')).not.toHaveAttribute('aria-live', /.+/);

  const answerLive = page.locator('#answer-live');
  await expect(answerLive).toHaveAttribute('aria-live', 'polite');
  await expect(answerLive).toHaveText('');

  await page.locator('.num-key[data-key="4"]').click();
  await expect(answerLive).toHaveText('Your answer: 4');
  await page.locator('.num-key[data-key="2"]').click();
  await expect(answerLive).toHaveText('Your answer: 42');
  await page.locator('.num-key[data-key="del"]').click();
  await expect(answerLive).toHaveText('Your answer: 4');
  await page.keyboard.press('Escape');
  await expect(answerLive).toHaveText('Your answer: empty');

  // Submitting a correct answer advances to the next card and clears stale #answer-live text
  const prompt = (await page.locator('#math-prompt').innerText()).trim();
  const m = prompt.match(/(\d+)\s*×\s*(\d+)/);
  const correct = String(Number(m[1]) * Number(m[2]));
  await page.keyboard.type(correct);
  await expect(answerLive).toHaveText(`Your answer: ${correct}`);
  await page.keyboard.press('Enter');
  await expect(page.locator('#feedback-banner.empty')).toBeVisible({ timeout: 5000 });
  await expect(answerLive).toHaveText('');
});

test('check-confirm dialog has no raw i18n placeholders after switching language', async ({ page }) => {
  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('#language-select').selectOption('fr');

  const titleText = await page.locator('#check-modal-title').textContent();
  const descText = await page.locator('#check-modal-desc').textContent();
  expect(titleText).not.toMatch(/\{[a-z]+\}/);
  expect(descText).not.toMatch(/\{[a-z]+\}/);
});

test('increasing roundLength from completed summary reopens Practice and clears finalized', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { selectedTables: [2], roundLength: 10, autoNextRound: false },
      round: { mode: 'normal', total: 10, answered: 9, correct: 9, totalScore: 900, missed: [], corrected: [], queue: null, warmup: [], praise: null }
    }));
  });
  await page.reload();
  const prompt = (await page.locator('#math-prompt').innerText()).trim();
  const m = prompt.match(/(\d+)\s*×\s*(\d+)/);
  await page.keyboard.type(String(Number(m[1]) * Number(m[2])));
  await page.keyboard.press('Enter');
  await expect(page.locator('#round-summary')).toBeVisible();

  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('.round-len-btn[data-round="15"]').click();
  await page.locator('.nav-btn[data-view="practice"]').click();

  await expect(page.locator('#round-summary')).toBeHidden();
  await expect(page.locator('#practice-card')).toBeVisible();
  await expect(page.locator('#round-progress-text')).toHaveText('Question 11 / 15');
  const finalized = await page.evaluate(() => JSON.parse(localStorage.getItem('times_table_hero_v1')).round.finalized);
  expect(finalized).toBe(false);
});

test('milestones accordion label stays accurate on load and after switching language from Setup', async ({ page }) => {
  const summary = page.locator('#milestones-details-summary');
  await expect(summary).toHaveText('Show all 30 milestones');

  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('#language-select').selectOption('fr');
  await expect(summary).toHaveText('Afficher les 30 étapes');
});

test('reloading on completed round summary preserves original praise', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { selectedTables: [2], roundLength: 10, autoNextRound: false },
      lastRound: { accuracy: 50, score: 50 },
      round: { mode: 'normal', total: 1, answered: 0, correct: 0, totalScore: 0, missed: [], corrected: [], queue: null, warmup: [], praise: null }
    }));
  });
  await page.reload();
  const prompt = (await page.locator('#math-prompt').innerText()).trim();
  const m = prompt.match(/(\d+)\s*×\s*(\d+)/);
  await page.keyboard.type(String(Number(m[1]) * Number(m[2])));
  await page.keyboard.press('Enter');

  await expect(page.locator('#round-summary')).toBeVisible();
  const praiseBefore = await page.locator('#summary-praise').innerText();
  expect(praiseBefore).toContain('Up from 50%');

  await page.reload();
  await expect(page.locator('#round-summary')).toBeVisible();
  await expect(page.locator('#summary-praise')).toHaveText(praiseBefore);
});
