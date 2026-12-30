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

  await page.locator('.nav-btn[data-view="learn"]').click();
  await expect(page.locator('#view-learn')).toBeVisible();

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

test('crawlability: homepage, about.html, robots.txt, sitemap.xml return 200 and footer links to guide', async ({ page, request }) => {
  const homeRes = await request.get('/');
  expect(homeRes.status()).toBe(200);
  const homeHtml = await homeRes.text();
  expect(homeHtml.toLowerCase()).not.toContain('noindex');

  const aboutRes = await request.get('/about.html');
  expect(aboutRes.status()).toBe(200);
  const aboutHtml = await aboutRes.text();
  expect(aboutHtml.toLowerCase()).not.toContain('noindex');

  const aboutFrRes = await request.get('/about-fr.html');
  expect(aboutFrRes.status()).toBe(200);
  const aboutFrHtml = await aboutFrRes.text();
  expect(aboutFrHtml.toLowerCase()).not.toContain('noindex');

  const robotsRes = await request.get('/robots.txt');
  expect(robotsRes.status()).toBe(200);
  const robotsText = await robotsRes.text();
  expect(robotsText).toMatch(/^Allow:\s*\/$/m);
  expect(robotsText).not.toMatch(/^Disallow:\s*\/$/m);
  expect(robotsText).toContain('Sitemap: https://multiplications.pro/sitemap.xml');

  const sitemapRes = await request.get('/sitemap.xml');
  expect(sitemapRes.status()).toBe(200);
  expect(sitemapRes.headers()['content-type'] || '').toContain('xml');
  const sitemapText = await sitemapRes.text();
  expect(sitemapText).toContain('<loc>https://multiplications.pro/</loc>');
  expect(sitemapText).toContain('<loc>https://multiplications.pro/about.html</loc>');
  expect(sitemapText).toContain('<loc>https://multiplications.pro/about-fr.html</loc>');
  expect(sitemapText).toContain('<loc>https://multiplications.pro/privacy.html</loc>');

  await expect(page.locator('#about-guide')).toHaveCount(0);

  const aboutLink = page.locator('.app-footer a#about-link');
  await expect(aboutLink).toBeVisible();
  await expect(aboutLink).toHaveAttribute('href', './about.html');
  await aboutLink.click();

  await expect(page).toHaveURL(/\/about\.html$/);
  await expect(page.getByRole('heading', { level: 1, name: 'About Times Table Hero' })).toBeVisible();
  await expect(page.locator('main')).toContainText('spaced repetition');
  await expect(page.locator('main')).toContainText('6–9');
  await expect(page.locator('main')).toContainText('parents and teachers');
  await expect(page.locator('.back')).toHaveAttribute('href', './');

  await page.locator('.back').click();
  await expect(page.locator('#math-prompt')).toBeVisible();
  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('#language-select').selectOption('fr');
  await expect(aboutLink).toHaveAttribute('href', './about-fr.html');
  await aboutLink.click();
  await expect(page).toHaveURL(/\/about-fr\.html$/);
  await expect(page.getByRole('heading', { level: 1, name: 'À propos de Héros des tables' })).toBeVisible();
});

test('URL deep-link ?tables=7&lang=fr launches French practice on table 7 and cleans URL', async ({ page }) => {
  await page.goto('/?tables=7&lang=fr');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('#math-prompt')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  const prompt = (await page.locator('#math-prompt').innerText()).trim();
  const m = prompt.match(/(\d+)\s*×\s*(\d+)/);
  expect(m).toBeTruthy();
  expect(Number(m[1]) === 7 || Number(m[2]) === 7).toBe(true);
});

test('SEO companion pages (table guides, printable charts, 404) load cleanly with zero CSP or console errors', async ({ page, request }) => {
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

  for (const url of ['/table-7.html', '/table-de-7.html', '/chart.html', '/tableau-de-multiplication.html', '/404.html']) {
    const res = await request.get(url);
    expect(res.status(), `${url} status`).toBe(200);
    await page.goto(url);
    await expect(page.locator('main')).toBeVisible();
    const pageViolations = await page.evaluate(() => window.__cspViolations || []);
    cspViolations.push(...pageViolations);
  }

  // All 12 diagonal square cells share the exact same highlight background (even and odd rows)
  await page.goto('/chart.html');
  const squareBgs = await page.locator('.chart-table tbody td.chart-square').evaluateAll(
    (cells) => cells.map((el) => getComputedStyle(el).backgroundColor)
  );
  expect(squareBgs).toHaveLength(12);
  expect(new Set(squareBgs).size).toBe(1);

  // Clicking the table-7 CTA deep-links straight into Table 7 practice
  await page.goto('/table-7.html');
  await page.locator('.btn-practice-cta').click();
  await expect(page.locator('#math-prompt')).toBeVisible();
  const prompt = (await page.locator('#math-prompt').innerText()).trim();
  const m = prompt.match(/(\d+)\s*×\s*(\d+)/);
  expect(m).toBeTruthy();
  expect(Number(m[1]) === 7 || Number(m[2]) === 7).toBe(true);
  await expect(page).toHaveURL(/\/$/);

  expect(cspViolations).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('Learn view sits between Practice and Mastery, explores tables in-app, and fits mobile viewports', async ({ page }) => {
  const navOrder = await page.locator('.main-nav > *').evaluateAll((els) =>
    els.map((el) => el.getAttribute('data-view'))
  );
  expect(navOrder).toEqual(['practice', 'learn', 'grid', 'settings']);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('.nav-btn[data-view="learn"]').click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('#view-learn')).toBeVisible();
  await expect(page.locator('.nav-btn[data-view="learn"]')).toHaveAttribute('aria-current', 'page');

  // Switch to table 8, keep keyboard focus on table 8 button, verify facts and hint update
  const table8Btn = page.locator('#learn-table-picker .table-toggle', { hasText: /^8$/ });
  await table8Btn.focus();
  await page.keyboard.press('Enter');
  await expect(table8Btn).toBeFocused();
  await expect(page.locator('#btn-learn-practice-table')).toHaveText('Practice ×8');
  await expect(page.locator('#learn-hint-box')).toContainText('8 × 7 = 56');
  await page.locator('#learn-facts-grid .learn-fact-btn').nth(8).click(); // 8 × 9
  await expect(page.locator('#learn-hint-box')).toContainText('8 × 9 = 72');

  await page.locator('#btn-learn-practice-table').click();
  await expect(page.locator('#view-practice')).toBeVisible();
  await expect(page.locator('#aside-return-row')).toBeVisible();
  await expect(page.locator('#btn-aside-return-tables')).toHaveText('Back to 2–9');
  const prompt = (await page.locator('#math-prompt').innerText()).trim();
  const m = prompt.match(/(\d+)\s*×\s*(\d+)/);
  expect(Number(m[1])).toBe(8);

  // Mobile overflow check in EN and FR on the Learn tab
  for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    await page.setViewportSize(vp);
    for (const lang of ['en', 'fr']) {
      await page.evaluate((locale) => {
        localStorage.setItem('times_table_hero_v1', JSON.stringify({ settings: { locale } }));
      }, lang);
      await page.reload();
      await page.locator('.nav-btn[data-view="learn"]').click();
      await expect(page.locator('#view-learn')).toBeVisible();
      await expect(page.locator('#learn-guide-link')).toHaveAttribute('href', lang === 'fr' ? './about-fr.html' : './about.html');
      await expect(page.locator('#learn-chart-link')).toHaveAttribute('href', lang === 'fr' ? './tableau-de-multiplication.html' : './chart.html');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflow, `overflow at ${vp.width}x${vp.height} (${lang})`).toBe(false);
    }
  }
});

test('URL-launched Table 7 drill isolates reviewQueue and offers return to previous tables', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { selectedTables: [2, 3, 4, 5, 6, 7, 8, 9], roundLength: 10 },
      reviewQueue: [{ a: 6, b: 4, wait: 0 }]
    }));
  });

  await page.goto('/?tables=7');
  await expect(page.locator('#aside-return-row')).toBeVisible();
  await expect(page.locator('#btn-aside-return-tables')).toHaveText('Back to 2–9');

  // Verify out-of-pool reviewQueue fact (6x4) never leaks into table 7 drill
  const prompt = (await page.locator('#math-prompt').innerText()).trim();
  const m = prompt.match(/(\d+)\s*×\s*(\d+)/);
  expect(m).toBeTruthy();
  expect(Number(m[1])).toBe(7);

  // Set round to last question while keeping returnTables and verify summary prompt
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('times_table_hero_v1'));
    s.round.total = 1;
    s.round.answered = 0;
    s.round.warmup = [];
    localStorage.setItem('times_table_hero_v1', JSON.stringify(s));
  });
  await page.reload();
  const lastPrompt = (await page.locator('#math-prompt').innerText()).trim();
  const lm = lastPrompt.match(/(\d+)\s*×\s*(\d+)/);
  expect(Number(lm[1])).toBe(7);
  await page.keyboard.type(String(Number(lm[1]) * Number(lm[2])));
  await page.keyboard.press('Enter');

  await expect(page.locator('#round-summary')).toBeVisible();
  await expect(page.locator('#summary-return-prompt')).toBeVisible();
  await expect(page.locator('#btn-summary-return-tables')).toHaveText('Back to 2–9');
  await expect(page.locator('#btn-new-round')).toHaveText('Keep practicing 7');

  await page.locator('#btn-summary-return-tables').click();
  await expect(page.locator('#practice-card')).toBeVisible();
  await expect(page.locator('#aside-return-row')).toBeHidden();
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('times_table_hero_v1')));
  expect(restored.settings.selectedTables).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
  expect(restored.returnTables).toBeNull();
});

test('sidebar Tables button opens Setup directly on the 1-12 table selector and Input row is removed', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('#btn-aside-setup')).toHaveCount(0);
  const asideTablesBtn = page.locator('#btn-aside-tables');
  await expect(asideTablesBtn).toBeVisible();
  await expect(asideTablesBtn).toContainText('2–9');
  await expect(asideTablesBtn).not.toHaveAttribute('aria-label', /.+/);
  await expect(asideTablesBtn).toHaveAttribute('aria-describedby', 'aside-tables-label');
  await asideTablesBtn.click();
  await expect(page.locator('#view-settings')).toBeVisible();
  await expect(page.locator('#table-grid button').first()).toBeFocused();
});

test('deep-link guards prototype keys, preserves same-table in-progress round, and wraps Arabic skip-count LTR', async ({ page }) => {
  // ?lang=constructor must be ignored rather than matching Object.prototype
  await page.goto('/?lang=constructor');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.locator('.nav-btn[data-view="settings"]').click();
  await expect(page.locator('#language-select')).toHaveValue('en');
  const storedLocale = await page.evaluate(() => {
    const raw = localStorage.getItem('times_table_hero_v1');
    return raw ? JSON.parse(raw).settings.locale : null;
  });
  expect(storedLocale).not.toBe('constructor');

  // Revisiting /?tables=4 while mid-round on table 4 preserves progress
  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { selectedTables: [4], roundLength: 15 },
      round: { mode: 'normal', total: 15, answered: 5, correct: 5, totalScore: 500, missed: [], corrected: [], queue: null, warmup: [], praise: null }
    }));
  });
  await page.goto('/?tables=4');
  await expect(page.locator('#round-progress-text')).toHaveText('Question 6 / 15');

  // Arabic Learn hint wraps ascending skip-count sequence inside an explicit LTR span
  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({ settings: { locale: 'ar' } }));
  });
  await page.reload();
  await page.locator('.nav-btn[data-view="learn"]').click();
  const skipLtr = page.locator('#learn-hint-box .learn-hint-skip span[dir="ltr"]');
  await expect(skipLtr).toBeVisible();
  await expect(skipLtr).toHaveText('7, 14, 21, 28, 35, 42, 49, 56');
  await expect(page.locator('#learn-hint-box .learn-hint-strategy')).toHaveAttribute('dir', 'auto');
});
