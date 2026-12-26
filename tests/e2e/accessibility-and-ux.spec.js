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
  await page.locator('.nav-btn[data-view="grid"]').click();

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

  const quickKb = page.locator('#btn-quick-keyboard');
  await expect(quickKb).toHaveAttribute('aria-pressed', 'false');
  await quickKb.click();
  await expect(quickKb).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#answer-input')).toBeVisible();

  await quickKb.click();
  await expect(quickKb).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#answerDisplay')).toBeVisible();
});

test('language switching handles Arabic RTL with LTR math and fixes Dutch typo', async ({ page }) => {
  await page.locator('.nav-btn[data-view="settings"]').click();

  await page.locator('#language-select').selectOption('nl');
  await expect(page.locator('#label-phone-keyboard')).toHaveText('Telefoortoetsenbord toestaan');

  await page.locator('#language-select').selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#math-prompt')).toHaveAttribute('dir', 'ltr');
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
