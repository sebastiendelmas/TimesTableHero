/*
 * Browser-level tests: the core learner journeys through the real UI.
 * Assertions are on what a learner sees (labels, feedback, summary), never on
 * implementation details. Randomness is handled by reading the question the
 * app actually shows; time is handled by polling instead of fixed sleeps.
 */
'use strict';

const { test, expect } = require('@playwright/test');

const PROMPT = /(\d+)\s*×\s*(\d+)/;

async function promptText(page) {
  return (await page.locator('#math-prompt').innerText()).trim();
}

async function promptMath(page) {
  const text = await promptText(page);
  const m = text.match(PROMPT);
  expect(m, `expected a multiplication prompt, got "${text}"`).toBeTruthy();
  return { a: Number(m[1]), b: Number(m[2]), text };
}

/** Answers the current question by typing on the physical-keyboard path. */
async function answerCurrent(page, value) {
  const before = await promptText(page);
  await page.keyboard.type(String(value));
  await page.keyboard.press('Enter');
  return before;
}

/** Answers the current question correctly and waits for the next card. */
async function answerCorrectly(page) {
  const { a, b, text } = await promptMath(page);
  await answerCorrectlyValue(page, a * b, text);
}

async function answerCorrectlyValue(page, value, previousPrompt) {
  await page.keyboard.type(String(value));
  await page.keyboard.press('Enter');
  // Correct answers auto-advance; poll until the next question shows or the round ends
  await expect
    .poll(async () => {
      if (await page.locator('#round-summary').isVisible()) return 'done';
      return (await promptText(page)) !== previousPrompt ? 'done' : 'waiting';
    }, { timeout: 15_000 })
    .toBe('done');
}

/** Misses the current question on purpose and advances past the feedback. */
async function answerWrong(page) {
  const { text } = await promptMath(page);
  await page.keyboard.type('999');
  await page.keyboard.press('Enter');
  await expect(page.locator('#feedback-banner')).toContainText('999');
  return text;
}

async function advanceAfterWrong(page) {
  await page.keyboard.press('Enter'); // "Next" after a wrong answer
}

/** Seeds a short round and plays it out; returns each question that appeared. */
async function playRound(page, { correct = true, missesAt = [] } = {}) {
  const asked = [];
  for (let i = 0; ; i++) {
    if (await page.locator('#round-summary').isVisible()) break;
    const { text } = await promptMath(page);
    asked.push(text);
    if (missesAt.includes(i)) {
      await answerWrong(page);
      await advanceAfterWrong(page);
    } else if (correct) {
      await answerCorrectly(page);
    } else {
      await answerCorrectly(page);
    }
  }
  return asked;
}

test.beforeEach(async ({ page }) => {
  // Fresh learner state for every test (cleared once — later reloads are part of the test)
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.locator('#math-prompt')).toBeVisible();
});

test('a full practice round: progress, feedback, summary and a new round', async ({ page }) => {
  // Choose a 10-question round in Setup
  await page.getByRole('button', { name: /Setup|⚙️/ }).click();
  await page.locator('.round-len-btn[data-round="10"]').click();
  await page.getByRole('button', { name: /Practice|🎯/ }).click();

  await expect(page.locator('#round-progress-text')).toHaveText('Question 1 / 10');
  await expect(page.locator('#round-progress-count')).toHaveText('0%');

  // Miss question 3 on purpose: the learner gets accurate, supportive feedback
  const asked = await playRound(page, { missesAt: [2] });
  expect(asked.length).toBe(10);

  // The summary reports score, accuracy, missed facts and next actions
  await expect(page.locator('#round-summary')).toBeVisible();
  await expect(page.locator('.summary-hero .section-title')).toContainText('Round Complete');
  await expect(page.locator('#summary-nudge')).toContainText('tomorrow');
  await expect(page.locator('#summary-accuracy-sub')).toHaveText('9 / 10');
  await expect(page.locator('#summary-missed')).toHaveText('1');
  await expect(page.locator('.missed-chip')).toHaveCount(1);
  await expect(page.locator('#summary-praise')).not.toBeEmpty();
  await expect(page.locator('#btn-retry-missed')).toContainText('1');
  await expect(page.locator('#btn-new-round')).toBeVisible();

  // Retry-missed replays exactly the missed facts
  await page.locator('#btn-retry-missed').click();
  await expect(page.locator('#practice-card')).toBeVisible();
  await expect(page.locator('#round-progress-count')).toHaveText('0%');
  await answerCorrectly(page);

  // The review round ends with a lighter screen, not the usual celebration
  await expect(page.locator('#round-summary')).toBeVisible();
  await expect(page.locator('#summary-title')).toContainText('Reviewed');
  await expect(page.locator('#summary-stats')).toBeHidden();
  await expect(page.locator('#btn-retry-missed')).toBeHidden();
  await expect(page.locator('#btn-new-round')).toContainText('Back to Practice');

  // A new round starts fresh
  await page.locator('#btn-new-round').click();
  await expect(page.locator('#practice-card')).toBeVisible();
  await expect(page.locator('#round-progress-text')).toHaveText('Question 1 / 10');
});

test('wrong answers get a strategy hint and the fact is re-asked soon', async ({ page }) => {
  const missed = await answerWrong(page);
  await expect(page.locator('.feedback-hint')).toContainText('💡');
  await expect(page.locator('.feedback-skip')).toContainText(/\d/);
  await advanceAfterWrong(page);

  // The missed fact reappears within the next few questions
  const reaskedWithin = 4;
  let reaskedAt = -1;
  for (let i = 0; i < reaskedWithin; i++) {
    const { text } = await promptMath(page);
    if (text === missed) {
      reaskedAt = i;
      break;
    }
    await answerCorrectly(page);
    if (await page.locator('#round-summary').isVisible()) break;
  }
  expect(reaskedAt, `"${missed}" should come back within ${reaskedWithin} cards`).toBeGreaterThanOrEqual(0);
});

test('hints can be turned off in settings and the setting persists', async ({ page }) => {
  await page.getByRole('button', { name: /Setup|⚙️/ }).click();
  await page.locator('label.switch:has(#toggle-show-hints)').click();
  await expect(page.locator('#toggle-show-hints')).not.toBeChecked();

  await page.getByRole('button', { name: /Practice|🎯/ }).click();
  await answerWrong(page);
  await expect(page.locator('.feedback-hint')).toHaveCount(0);
  await advanceAfterWrong(page);

  await page.reload();
  await page.getByRole('button', { name: /Setup|⚙️/ }).click();
  await expect(page.locator('#toggle-show-hints')).not.toBeChecked();
});

test('an unfinished round survives a reload', async ({ page }) => {
  await page.getByRole('button', { name: /Setup|⚙️/ }).click();
  await page.locator('.round-len-btn[data-round="10"]').click();
  await page.getByRole('button', { name: /Practice|🎯/ }).click();

  await answerCorrectly(page);
  await answerCorrectly(page);
  await expect(page.locator('#round-progress-text')).toHaveText('Question 3 / 10');

  await page.reload();
  await expect(page.locator('#round-progress-text')).toHaveText('Question 3 / 10');
  await expect(page.locator('#round-progress-count')).toHaveText('20%');
});

test('warm-up opens the round and the closing question is a known fact', async ({ page }) => {
  // Give the learner a few known facts, as after some practice
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('times_table_hero_v1') || '{}');
    state.settings = { ...(state.settings || {}), roundLength: 10 };
    state.facts = {
      '2_2': { mastery: 90, attempts: 5, fastHits: 5 },
      '3_3': { mastery: 85, attempts: 5, fastHits: 5 },
      '4_4': { mastery: 82, attempts: 5, fastHits: 5 }
    };
    // Start the seeded setup with a brand-new round
    delete state.round;
    delete state.reviewQueue;
    localStorage.setItem('times_table_hero_v1', JSON.stringify(state));
    location.reload();
  });
  await expect(page.locator('#math-prompt')).toBeVisible();

  // Warm-up: the known facts come first for a confident start
  const knownPairs = [[2, 2], [3, 3], [4, 4]];
  for (let i = 0; i < 3; i++) {
    const warmup = await promptMath(page);
    expect(knownPairs).toContainEqual([warmup.a, warmup.b]);
    await answerCorrectly(page);
  }

  // Middle questions run through the normal adaptive scheduler
  for (let i = 0; i < 6; i++) await answerCorrectly(page);

  // The closing question is flagged as the finish and drawn from known facts
  await expect(page.locator('#round-progress-text')).toContainText('finish');
  const closing = await promptMath(page);
  expect(knownPairs).toContainEqual([closing.a, closing.b]);
  await answerCorrectly(page);
  await expect(page.locator('#round-summary')).toBeVisible();
});
