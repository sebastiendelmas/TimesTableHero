/*
 * Browser-level tests: calm mastery rewards — Practice Rhythm, 12-table
 * mastery strip, Table Mastery Checks (pass & non-punitive retry), quiet
 * milestones, reset clearing rewards, RTL layout, and mobile overflow.
 */
'use strict';

const { test, expect } = require('./fixtures');

const PROMPT = /(\d+)\s*×\s*(\d+)/;

async function promptMath(page) {
  const text = (await page.locator('#math-prompt').innerText()).trim();
  const m = text.match(PROMPT);
  expect(m, `expected a multiplication prompt, got "${text}"`).toBeTruthy();
  return { a: Number(m[1]), b: Number(m[2]), text };
}

async function answerCorrectly(page) {
  const { a, b, text } = await promptMath(page);
  await page.keyboard.type(String(a * b));
  await page.keyboard.press('Enter');
  await expect
    .poll(async () => {
      if (await page.locator('#round-summary').isVisible()) return 'done';
      const next = (await page.locator('#math-prompt').innerText()).trim();
      return next !== text ? 'done' : 'waiting';
    }, { timeout: 15_000 })
    .toBe('done');
}

async function answerWrong(page) {
  await page.keyboard.type('999');
  await page.keyboard.press('Enter');
  await expect(page.locator('#feedback-banner')).toContainText('999');
  await page.keyboard.press('Enter');
}

async function seedReadyTable(page, table = 7) {
  await page.evaluate((tbl) => {
    const facts = {};
    for (let b = 1; b <= 9; b++) {
      facts[`${tbl}_${b}`] = { mastery: 75, attempts: 3, fastHits: 3, slowHits: 0, misses: 0, weight: 5, totalTime: 3, avgTimeMs: 1000, lastSeenStep: b, interval: 4, dueStep: 100 };
    }
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { selectedTables: [tbl], roundLength: 10, autoNextRound: false },
      facts,
      practice: { rounds: 0, lastPlayedAt: 0 },
      rewards: { tablesCertified: {}, milestones: {}, activeDays: [], bestDayStreak: 0 }
    }));
  }, table);
  await page.reload();
  await expect(page.locator('#math-prompt')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.locator('#math-prompt')).toBeVisible();
});

test('Mastery tab shows rhythm, 12 tables, and 30 milestones with filter and no mobile overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.nav-btn[data-view="grid"]').click();

  await expect(page.locator('#mastery-overview-card')).toBeVisible();
  await expect(page.locator('#rhythm-week .rhythm-day')).toHaveCount(7);
  await expect(page.locator('#tables-mastery-grid .table-mastery-btn')).toHaveCount(12);
  await expect(page.locator('#tables-certified-count')).toContainText('0 / 12');
  await expect(page.locator('#milestones-card')).toBeVisible();
  await expect(page.locator('#milestones-count')).toHaveText('0 / 30');
  await page.locator('#milestones-details > summary').click();
  await expect(page.locator('#milestones-grid .milestone-card')).toHaveCount(30);

  // Filter pill toggles between All (30) and Unlocked only (empty state when 0 unlocked)
  const filterBtn = page.locator('#btn-milestones-filter');
  await expect(filterBtn).toHaveAttribute('aria-pressed', 'false');
  await filterBtn.click();
  await expect(filterBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#milestones-grid .milestone-card')).toHaveCount(0);
  await expect(page.locator('.milestones-empty')).toBeVisible();
  await filterBtn.click();
  await expect(page.locator('#milestones-grid .milestone-card')).toHaveCount(30);

  // Locked table displays calm unlock hint instead of launching check
  await page.locator('.table-mastery-btn[data-table="7"]').click();
  await expect(page.locator('#tables-mastery-note')).toBeVisible();
  await expect(page.locator('#tables-mastery-note')).toContainText('0 of 9');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});

test('passing a Table Mastery Check certifies the table and persists across reload', async ({ page }) => {
  await seedReadyTable(page, 7);

  await page.locator('.nav-btn[data-view="grid"]').click();
  const table7Btn = page.locator('.table-mastery-btn[data-table="7"]');
  await expect(table7Btn).toHaveClass(/is-ready/);
  await table7Btn.click();

  await expect(page.locator('#view-practice')).toBeVisible();
  await expect(page.locator('#active-tables-label')).toContainText('Table ×7 Mastery Check');
  await expect(page.locator('#round-progress-text')).toHaveText('Question 1 / 12');

  for (let i = 0; i < 12; i++) {
    const { a } = await promptMath(page);
    expect(a).toBe(7);
    await answerCorrectly(page);
  }

  await expect(page.locator('#round-summary')).toBeVisible();
  await expect(page.locator('#summary-title')).toContainText('Table ×7 Certified');
  const firstTableToast = page.locator('#milestone-toast-region .milestone-toast-item[data-milestone="firstTable"]');
  await expect(firstTableToast).toBeVisible();
  await expect(firstTableToast).toContainText('First Table Certified');
  await expect(page.locator('#summary-countdown')).toBeHidden();

  await page.reload();
  await page.locator('.nav-btn[data-view="grid"]').click();
  await expect(page.locator('.table-mastery-btn[data-table="7"]')).toHaveClass(/is-certified/);
  await expect(page.locator('#tables-certified-count')).toContainText('1 / 12');
  await page.locator('#milestones-details > summary').click();
  await expect(page.locator('.milestone-card[data-milestone="firstTable"]')).toHaveClass(/unlocked/);
  await expect(page.locator('#rhythm-total')).toHaveText('1');
});

test('missing 2 questions in a Table Mastery Check stays supportive and does not certify', async ({ page }) => {
  await seedReadyTable(page, 6);

  await page.locator('.nav-btn[data-view="grid"]').click();
  await page.locator('.table-mastery-btn[data-table="6"]').click();
  await expect(page.locator('#active-tables-label')).toContainText('Table ×6 Mastery Check');

  for (let i = 0; i < 12; i++) {
    if (i === 1 || i === 4) {
      await answerWrong(page);
    } else {
      await answerCorrectly(page);
    }
  }

  await expect(page.locator('#round-summary')).toBeVisible();
  await expect(page.locator('#summary-title')).toContainText('Getting closer on ×6');
  await expect(page.locator('#btn-retry-missed')).toContainText('2');
  await expect(page.locator('#btn-new-round')).toContainText('Back to Practice');

  await page.locator('.nav-btn[data-view="grid"]').click();
  await expect(page.locator('.table-mastery-btn[data-table="6"]')).not.toHaveClass(/is-certified/);
});

test('perfect normal round unlocks milestones and Reset Progress clears rewards', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { selectedTables: [2], roundLength: 10, autoNextRound: false },
      round: { mode: 'normal', total: 1, answered: 0, correct: 0, totalScore: 0, missed: [], corrected: [], queue: null, warmup: [], praise: null },
      rewards: { tablesCertified: {}, milestones: {}, activeDays: [], bestDayStreak: 0 }
    }));
  });
  await page.reload();
  await expect(page.locator('#math-prompt')).toBeVisible();
  await answerCorrectly(page);

  await expect(page.locator('#round-summary')).toBeVisible();
  const firstRoundToast = page.locator('#milestone-toast-region .milestone-toast-item[data-milestone="firstRound"]');
  const cleanSweepToast = page.locator('#milestone-toast-region .milestone-toast-item[data-milestone="cleanSweep"]');
  await expect(firstRoundToast).toBeVisible();
  await expect(firstRoundToast).toContainText('First Round');
  await expect(cleanSweepToast).toBeVisible();
  await expect(cleanSweepToast).toContainText('Clean Sweep');
  await expect(page.locator('#summary-daily-dots')).toContainText('1 / 3');

  // On desktop, milestone toasts appear in the lower-right quadrant
  const viewport = page.viewportSize();
  const box = await firstRoundToast.boundingBox();
  expect(box).toBeTruthy();
  expect(box.x + box.width).toBeGreaterThan(viewport.width / 2);
  expect(box.y + box.height).toBeGreaterThan(viewport.height / 2);

  // Clicking a toast dismisses it cleanly
  await firstRoundToast.click();
  await expect(firstRoundToast).toBeHidden();

  // Reset Progress clears milestones and rhythm while keeping language/settings
  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('#details-privacy > summary').click();
  await page.locator('#btn-open-reset').click();
  await page.locator('#btn-confirm-reset').click();
  await expect(page.locator('#milestone-toast-region .milestone-toast-item')).toHaveCount(0);

  await page.locator('.nav-btn[data-view="grid"]').click();
  await expect(page.locator('#milestones-count')).toHaveText('0 / 30');
  await expect(page.locator('#rhythm-total')).toHaveText('0');
});

test('milestone toast causes no horizontal overflow on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { selectedTables: [2], roundLength: 10, autoNextRound: false },
      round: { mode: 'normal', total: 1, answered: 0, correct: 0, totalScore: 0, missed: [], corrected: [], queue: null, warmup: [], praise: null },
      rewards: { tablesCertified: {}, milestones: {}, activeDays: [], bestDayStreak: 0 }
    }));
  });
  await page.reload();
  await expect(page.locator('#math-prompt')).toBeVisible();
  await answerCorrectly(page);

  await expect(page.locator('#milestone-toast-region .milestone-toast-item[data-milestone="firstRound"]')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});

test('Mastery overview renders cleanly in Arabic RTL', async ({ page }) => {
  await page.locator('.nav-btn[data-view="settings"]').click();
  await page.locator('#language-select').selectOption('ar');
  await page.locator('.nav-btn[data-view="grid"]').click();

  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#mastery-overview-card')).toBeVisible();
  await expect(page.locator('#milestones-card')).toBeVisible();
  await expect(page.locator('#tables-mastery-grid .table-mastery-btn')).toHaveCount(12);
});

test('starting a Mastery Check mid-round asks for confirmation before replacing progress', async ({ page }) => {
  await page.evaluate(() => {
    const facts = {};
    for (let b = 1; b <= 9; b++) {
      facts[`2_${b}`] = { mastery: 75, attempts: 3, fastHits: 3, slowHits: 0, misses: 0, weight: 5, totalTime: 3, avgTimeMs: 1000, lastSeenStep: b, interval: 4, dueStep: 100 };
    }
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { selectedTables: [2], roundLength: 15 },
      round: { mode: 'normal', total: 15, answered: 3, correct: 3, totalScore: 300, missed: [], corrected: [], queue: null, warmup: [], praise: null },
      facts
    }));
  });
  await page.reload();
  await expect(page.locator('#round-progress-text')).toContainText('4 / 15');

  await page.locator('.nav-btn[data-view="grid"]').click();
  await page.locator('.table-mastery-btn[data-table="2"]').click();

  const dialog = page.locator('#check-confirm-modal');
  await expect(dialog).toBeVisible();
  await expect(page.locator('#check-modal-title')).toContainText('×2');
  await expect(page.locator('#check-modal-desc')).toContainText('3 / 15');

  // Cancel preserves in-progress round
  await page.locator('#btn-cancel-check').click();
  await expect(dialog).toBeHidden();
  await page.locator('.nav-btn[data-view="practice"]').click();
  await expect(page.locator('#round-progress-text')).toContainText('4 / 15');

  // Confirm replaces with Table Mastery Check
  await page.locator('.nav-btn[data-view="grid"]').click();
  await page.locator('.table-mastery-btn[data-table="2"]').click();
  await expect(dialog).toBeVisible();
  await page.locator('#btn-confirm-check').click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#active-tables-label')).toContainText('Table ×2 Mastery Check');
  await expect(page.locator('#round-progress-text')).toContainText('1 / 12');
});

test('milestone toasts appear sequentially ~0.5s apart, pile up with regular spacing, and play a distinct sound', async ({ page }) => {
  await page.addInitScript(() => {
    window.__toneEvents = [];
    window.__toastArrivals = [];

    const FakeAudioContext = function () {
      this.currentTime = 0;
      this.state = 'running';
      this.destination = {};
      this.resume = () => Promise.resolve();
      this.createGain = () => ({
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}
      });
      this.createOscillator = () => {
        const entry = { freq: 0, startOffset: 0, startTime: 0 };
        return {
          type: 'sine',
          frequency: {
            setValueAtTime: (freq) => { entry.freq = freq; }
          },
          connect() {},
          start: (at = 0) => {
            entry.startOffset = at;
            entry.startTime = performance.now();
            window.__toneEvents.push(entry);
          },
          stop() {}
        };
      };
    };
    window.AudioContext = FakeAudioContext;
    window.webkitAudioContext = FakeAudioContext;

    document.addEventListener('DOMContentLoaded', () => {
      const region = document.getElementById('milestone-toast-region');
      if (!region) return;
      const observer = new MutationObserver((mutations) => {
        for (const m of mutations) {
          for (const node of m.addedNodes) {
            if (node.nodeType === 1 && node.classList.contains('milestone-toast-item')) {
              window.__toastArrivals.push({
                id: node.dataset.milestone,
                at: performance.now()
              });
            }
          }
        }
      });
      observer.observe(region, { childList: true });
    });
  });

  await page.evaluate(() => {
    localStorage.setItem('times_table_hero_v1', JSON.stringify({
      settings: { selectedTables: [2], roundLength: 10, sessionsPerSitting: 1, autoNextRound: false, soundEnabled: true },
      round: { mode: 'normal', total: 1, answered: 0, correct: 0, totalScore: 0, missed: [], corrected: [], queue: null, warmup: [], praise: null },
      rewards: { tablesCertified: {}, milestones: {}, activeDays: [], bestDayStreak: 0 }
    }));
  });
  await page.reload();
  await expect(page.locator('#math-prompt')).toBeVisible();
  await answerCorrectly(page);

  await expect(page.locator('#round-summary')).toBeVisible();
  const toasts = page.locator('#milestone-toast-region .milestone-toast-item.visible');
  await expect(toasts).toHaveCount(3, { timeout: 5000 });

  // Sequential ~0.5s stagger between appearances
  const arrivals = await page.evaluate(() => window.__toastArrivals);
  expect(arrivals.length).toBe(3);
  expect(arrivals[1].at - arrivals[0].at).toBeGreaterThanOrEqual(350);
  expect(arrivals[2].at - arrivals[1].at).toBeGreaterThanOrEqual(350);

  // Regular visual spacing and bottom-anchored pile-up order (first stays lowest)
  const boxes = await page.evaluate(() => {
    const items = [...document.querySelectorAll('#milestone-toast-region .milestone-toast-item')];
    return items.map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.milestone, top: r.top, bottom: r.bottom, height: r.height };
    });
  });
  expect(boxes.length).toBe(3);
  // First arrived toast is lowest, third arrived is highest
  expect(boxes[0].bottom).toBeGreaterThan(boxes[1].bottom);
  expect(boxes[1].bottom).toBeGreaterThan(boxes[2].bottom);

  const sortedTopToBottom = [...boxes].sort((a, b) => a.top - b.top);
  const gap1 = sortedTopToBottom[1].top - sortedTopToBottom[0].bottom;
  const gap2 = sortedTopToBottom[2].top - sortedTopToBottom[1].bottom;
  expect(gap1).toBeGreaterThanOrEqual(8);
  expect(gap1).toBeLessThanOrEqual(12);
  expect(gap2).toBeGreaterThanOrEqual(8);
  expect(gap2).toBeLessThanOrEqual(12);
  expect(Math.abs(gap1 - gap2)).toBeLessThanOrEqual(2);

  // Distinct high-register milestone chime played once per toast (> 1100 Hz)
  const tones = await page.evaluate(() => window.__toneEvents);
  const sparkleTones = tones.filter((t) => t.freq > 1100);
  // Each milestone chime plays 3 notes > 1100 Hz (D6 + two G6 shimmers) -> 9 total for 3 toasts
  expect(sparkleTones.length).toBeGreaterThanOrEqual(3);
});
