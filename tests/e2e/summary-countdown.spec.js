/*
 * Browser-level tests: the end-of-round countdown to the next round and the
 * lighter ending for the missed-facts review round.
 */
'use strict';

const { test, expect } = require('./fixtures');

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
  });
  await page.reload();
  await expect(page.locator('#round-progress-text')).toContainText('Last question');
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

/** Finishes a whole round of ten questions using misses (fast, no auto-advance). */
async function playWholeRoundWithMisses(page) {
  for (let i = 0; i < 10; i++) {
    await page.keyboard.type('999');
    await page.keyboard.press('Enter');
    await expect(page.locator('#feedback-banner')).toContainText('999');
    await page.keyboard.press('Enter');
    if (await page.locator('#round-summary').isVisible()) return;
    await expect(page.locator('#math-prompt')).toBeVisible();
  }
  await expect(page.locator('#round-summary')).toBeVisible();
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
  await expect(page.locator('#btn-retry-missed')).toBeHidden();
  await expect(page.locator('#summary-countdown')).toBeHidden();
  await expect(page.locator('#btn-new-round')).toContainText('Back to Practice');

  // "Back to Practice" returns to a normal round
  await page.locator('#btn-new-round').click();
  await expect(page.locator('#practice-card')).toBeVisible();
  await expect(page.locator('#round-progress-text')).toContainText('Question');
});

test('after a practice set the app celebrates "I am done for this time"', async ({ page }) => {
  // Two rounds already done in this sitting, one short round to finish the set
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('times_table_hero_v1') || '{}');
    state.settings = { ...(state.settings || {}), roundLength: 10 };
    state.practice = { rounds: 2, lastPlayedAt: Date.now() };
    state.round = {
      total: 1, answered: 0, correct: 0, totalScore: 0,
      missed: [], corrected: [], queue: null, warmup: [], praise: null, done: false
    };
    delete state.reviewQueue;
    localStorage.setItem('times_table_hero_v1', JSON.stringify(state));
  });
  await page.reload();
  await expect(page.locator('#round-progress-text')).toContainText('Last question');
  await expect(page.locator('#math-prompt')).toBeVisible();

  await finishRoundCorrectly(page);

  // The done moment: no auto-advance timer, a big celebration and an opt-in button
  await expect(page.locator('#summary-done')).toBeVisible();
  await expect(page.locator('#summary-done')).toContainText('done for this time');
  await expect(page.locator('#summary-countdown')).toBeHidden();
  await expect(page.locator('#btn-new-round')).toContainText('Keep practicing');

  // Opting in continues practicing
  await page.locator('#btn-new-round').click();
  await expect(page.locator('#practice-card')).toBeVisible();
  await expect(page.locator('#round-progress-count')).toHaveText('0%');
});

test('the done moment keeps appearing after opting in', async ({ page }) => {
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('times_table_hero_v1') || '{}');
    state.settings = { ...(state.settings || {}), roundLength: 10 };
    state.practice = { rounds: 2, lastPlayedAt: Date.now() };
    state.round = {
      total: 1, answered: 0, correct: 0, totalScore: 0,
      missed: [], corrected: [], queue: null, warmup: [], praise: null, done: false
    };
    delete state.reviewQueue;
    localStorage.setItem('times_table_hero_v1', JSON.stringify(state));
  });
  await page.reload();
  await expect(page.locator('#round-progress-text')).toContainText('Last question');
  await expect(page.locator('#math-prompt')).toBeVisible();
  await finishRoundCorrectly(page);
  await expect(page.locator('#summary-done')).toBeVisible();
  await page.locator('#btn-new-round').click(); // "Keep practicing"

  // The next round ends with the same celebration - until the sitting resets
  await playWholeRoundWithMisses(page);
  await expect(page.locator('#round-summary')).toBeVisible();
  await expect(page.locator('#summary-done')).toBeVisible();
  await expect(page.locator('#summary-countdown')).toBeHidden();
  await expect(page.locator('#btn-new-round')).toContainText('Keep practicing');
});

test('the practice set length is configurable in Setup', async ({ page }) => {
  await seedOneQuestionRound(page);

  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('.practice-set-btn[data-sessions="1"]').click();
  await page.locator('.nav-btn[data-view="practice"]').click();

  await finishRoundCorrectly(page);

  // With a set length of one, the done moment arrives after a single round
  await expect(page.locator('#summary-done')).toBeVisible();
  await expect(page.locator('#summary-countdown')).toBeHidden();
  await expect(page.locator('#btn-new-round')).toContainText('Keep practicing');
});

test('after a long break the done moment re-arms within one set', async ({ page }) => {
  // Sitting one: one short round finishes the set and the done moment fires
  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { roundLength: 10, sessionsPerSitting: 3 },
      practice: { rounds: 2, lastPlayedAt: Date.now() },
      round: { total: 1, answered: 0, correct: 0, totalScore: 0, missed: [], corrected: [], queue: null, warmup: [], praise: null, done: false },
      lastRound: { accuracy: 50, score: 50 }
    }));
  });
  await page.reload();
  await expect(page.locator('#round-progress-text')).toContainText('Last question');
  await finishRoundCorrectly(page);
  await expect(page.locator('#summary-done')).toBeVisible();
  await page.locator('#btn-new-round').click(); // "Keep practicing"

  // Eight hours pass while the app stays open (no reload to reset the set)
  await page.clock.install();
  await page.clock.fastForward(8 * 60 * 60 * 1000);

  // Three fresh rounds later the done moment returns - not one round later
  await playWholeRoundWithMisses(page);
  await page.locator('#btn-new-round').click();
  await playWholeRoundWithMisses(page);
  await page.locator('#btn-new-round').click();
  await playWholeRoundWithMisses(page);
  await expect(page.locator('#summary-done')).toBeVisible();
});

test('the done banner shows the return timer and allows text selection', async ({ page }) => {
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('times_table_hero_v1') || '{}');
    state.settings = { ...(state.settings || {}), roundLength: 10, sessionsPerSitting: 3 };
    state.practice = { rounds: 2, lastPlayedAt: Date.now() };
    state.round = {
      total: 1, answered: 0, correct: 0, totalScore: 0,
      missed: [], corrected: [], queue: null, warmup: [], praise: null, done: false
    };
    delete state.reviewQueue;
    localStorage.setItem('times_table_hero_v1', JSON.stringify(state));
  });
  await page.reload();
  await finishRoundWrongly(page);

  await expect(page.locator('#summary-done')).toBeVisible();
  await expect(page.locator('#summary-done-timer')).toBeVisible();
  await expect(page.locator('#summary-done-timer')).toHaveText('Come back in 8h');

  const selectability = await page.evaluate(() => {
    const done = document.getElementById('summary-done');
    const chip = document.querySelector('.missed-chip');
    return {
      done: getComputedStyle(done).userSelect,
      chip: chip ? getComputedStyle(chip).userSelect : null
    };
  });
  expect(selectability.done).not.toBe('none');
  expect(selectability.chip).not.toBe('none');

  // Seed a completed sitting 2h30m ago and verify the timer reflects remaining time
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('times_table_hero_v1') || '{}');
    state.practice = { rounds: 3, lastPlayedAt: Date.now() - (2 * 60 + 30) * 60 * 1000 };
    state.round.done = true;
    state.round.finalized = true;
    localStorage.setItem('times_table_hero_v1', JSON.stringify(state));
  });
  await page.reload();

  await expect(page.locator('#summary-done-timer')).toHaveText('Come back in 5h 30m');
});

test('reloading mid-cooldown does not reset the 8-hour timer', async ({ page }) => {
  const fixedNow = Date.parse('2026-12-30T15:00:00Z');
  await page.clock.install({ time: fixedNow });
  const threeHoursAgo = fixedNow - 3 * 60 * 60 * 1000;

  await page.evaluate((lastPlayedAt) => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { roundLength: 10, sessionsPerSitting: 3 },
      practice: { rounds: 3, lastPlayedAt },
      round: {
        total: 10, answered: 10, correct: 10, totalScore: 1000,
        missed: [], corrected: [], queue: null, warmup: [],
        praise: { key: 'praiseFirst', vars: {} }, done: true, counted: true, finalized: true
      }
    }));
  }, threeHoursAgo);
  await page.reload();

  await expect(page.locator('#summary-done-timer')).toHaveText('Come back in 5h');

  // Reload again: lastPlayedAt must not have been pushed forward
  await page.reload();
  await expect(page.locator('#summary-done-timer')).toHaveText('Come back in 5h');
  const storedLastPlayed = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('times_table_hero_v1') || '{}');
    return state.practice && state.practice.lastPlayedAt;
  });
  expect(storedLastPlayed).toBe(threeHoursAgo);
});

test('the cooldown timer automatically clears the done banner when it expires', async ({ page }) => {
  const fixedNow = Date.parse('2026-12-30T18:00:00Z');
  await page.clock.install({ time: fixedNow });
  const almostExpired = fixedNow - (8 * 60 - 1) * 60 * 1000; // 1 minute left

  await page.evaluate((lastPlayedAt) => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { roundLength: 10, sessionsPerSitting: 3 },
      practice: { rounds: 3, lastPlayedAt },
      round: {
        total: 10, answered: 10, correct: 10, totalScore: 1000,
        missed: [], corrected: [], queue: null, warmup: [],
        praise: { key: 'praiseFirst', vars: {} }, done: true, counted: true, finalized: true
      }
    }));
  }, almostExpired);
  await page.reload();

  await expect(page.locator('#summary-done')).toBeVisible();
  await expect(page.locator('#summary-done-timer')).toHaveText('Come back in 1m');
  await expect(page.locator('#btn-new-round')).toContainText('Keep practicing');

  await page.clock.fastForward(65_000);

  await expect(page.locator('#summary-done')).toBeHidden();
  await expect(page.locator('#btn-new-round')).toContainText('New Round');
  await expect(page.locator('#summary-daily-dots')).toContainText('0 / 3 rounds today');
});

test('changing rounds per sitting in Setup resyncs the finalized summary', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { roundLength: 10, sessionsPerSitting: 3 },
      practice: { rounds: 2, lastPlayedAt: Date.now() },
      round: {
        total: 10, answered: 10, correct: 10, totalScore: 1000,
        missed: [], corrected: [], queue: null, warmup: [],
        praise: { key: 'praiseFirst', vars: {} }, done: false, counted: true, finalized: true
      }
    }));
  });
  await page.reload();
  await expect(page.locator('#round-summary')).toBeVisible();
  await expect(page.locator('#summary-done')).toBeHidden();
  await expect(page.locator('#btn-new-round')).toContainText('New Round');

  // Lower target to 2 -> summary now shows done banner and Keep practicing
  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('.practice-set-btn[data-sessions="2"]').click();
  await page.locator('.nav-btn[data-view="practice"]').click();
  await expect(page.locator('#summary-done')).toBeVisible();
  await expect(page.locator('#summary-done-timer')).toBeVisible();
  await expect(page.locator('#btn-new-round')).toContainText('Keep practicing');

  // Raise target to 5 -> done banner clears and button returns to New Round
  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('.practice-set-btn[data-sessions="5"]').click();
  await page.locator('.nav-btn[data-view="practice"]').click();
  await expect(page.locator('#summary-done')).toBeHidden();
  await expect(page.locator('#btn-new-round')).toContainText('New Round');
});
