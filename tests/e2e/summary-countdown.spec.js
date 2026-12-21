/*
 * Browser-level tests: the end-of-round countdown to the next round and the
 * lighter ending for the missed-facts review round.
 */
'use strict';

const { test, expect } = require('@playwright/test');

async function seedOneQuestionRound(page) {
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('times_table_hero_v1') || '{}');
    state.settings = { ...(state.settings || {}), roundLength: 10 };
    state.round = {
      total: 1, answered: 0, correct: 0, totalScore: 0,
      missed: [], corrected: [], queue: null, warmup: [], praise: null
    };
    delete state.reviewQueue;
    localStorage.setItem('times_table_hero_v1', JSON.stringify(state));
    location.reload();
  });
  await expect(page.locator('#math-prompt')).toBeVisible();
}

async function typeAnswer(page, value) {
  await page.keyboard.type(String(value));
  await page.keyboard.press('Enter');
}

/** Answers the one seeded question correctly; the summary follows automatically. */
async function finishRoundCorrectly(page) {
  const text = ((await page.locator('#math-prompt').innerText()) || '').trim();
  const m = text.match(/(\d+)\s*×\s*(\d+)/);
  expect(m).toBeTruthy();
  await typeAnswer(page, Number(m[1]) * Number(m[2]));
  await expect(page.locator('#round-summary')).toBeVisible({ timeout: 15_000 });
}

/** Misses the one seeded question and presses Next to reach the summary. */
async function finishRoundWrongly(page) {
  await typeAnswer(page, 999);
  await expect(page.locator('#feedback-banner')).toContainText('999');
  await page.keyboard.press('Enter'); // "Next" — wrong answers wait for it
  await expect(page.locator('#round-summary')).toBeVisible({ timeout: 15_000 });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.locator('#math-prompt')).toBeVisible();
});

test('the summary counts down to the next round', async ({ page }) => {
  await seedOneQuestionRound(page);
  await finishRoundWrongly(page);

  await expect(page.locator('#summary-countdown')).toBeVisible();
  await expect(page.locator('#summary-countdown-text')).toContainText('Next round in');

  // The countdown automatically starts the next round
  await expect(page.locator('#practice-card')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#round-progress-count')).toHaveText('0%');
});

test('"Stay here" stops the countdown', async ({ page }) => {
  await seedOneQuestionRound(page);
  await finishRoundWrongly(page);

  await expect(page.locator('#summary-countdown')).toBeVisible();
  await page.locator('#btn-stay-here').click();
  await expect(page.locator('#summary-countdown')).toBeHidden();

  // The summary stays up instead of auto-advancing
  await page.waitForTimeout(3000);
  await expect(page.locator('#round-summary')).toBeVisible();
});

test('a missed-facts review ends with a lighter screen', async ({ page }) => {
  await seedOneQuestionRound(page);
  await finishRoundWrongly(page);

  // Review the missed fact through "Practice Missed"
  await expect(page.locator('#btn-retry-missed')).toBeVisible();
  await page.locator('#btn-retry-missed').click();

  // The review round replays exactly the missed fact
  await expect(page.locator('#practice-card')).toBeVisible();
  await expect(page.locator('#round-progress-count')).toHaveText('0%');
  await finishRoundCorrectly(page);

  // Lighter ending: no usual round celebration
  await expect(page.locator('#summary-title')).toContainText('Reviewed');
  await expect(page.locator('#summary-stats')).toBeHidden();
  await expect(page.locator('#summary-praise')).toBeHidden();
  await expect(page.locator('#summary-nudge')).toBeHidden();
  await expect(page.locator('#btn-retry-missed')).toBeHidden();
  await expect(page.locator('#summary-countdown')).toBeHidden();
  await expect(page.locator('#btn-new-round')).toContainText('Back to Practice');

  // "Back to Practice" returns to a normal round
  await page.locator('#btn-new-round').click();
  await expect(page.locator('#practice-card')).toBeVisible();
  await expect(page.locator('#round-progress-text')).toContainText('Question');
});
