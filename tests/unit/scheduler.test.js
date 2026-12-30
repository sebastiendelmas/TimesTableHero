/*
 * Unit tests: fact selection and spaced-repetition scheduling.
 * Randomness is injected (seeded), so every run behaves identically.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../tth-core.js');
const { seededRng, makeCard, masterFact } = require('./helpers.js');

const settings = () => ({ targetTime: 5, minSlowScore: 50 });

/** Plays a card end-to-end (pick -> answer) and returns the picked card. */
function playNext(state, lastCardKey, rng, userAnswer = null) {
  const card = core.pickNextCard(state, lastCardKey, rng);
  const answer = userAnswer === null ? card.a * card.b : userAnswer;
  core.recordAnswer(state, card, answer, 500, settings());
  return card;
}

test('warm-up opens the round with known facts, best first', () => {
  const s = core.createDefaultState('en');
  masterFact(s, core, 2, 2, 90);
  masterFact(s, core, 3, 3, 85);
  masterFact(s, core, 4, 4, 82);
  masterFact(s, core, 5, 5, 50); // learning, not warm-up material

  core.startRound(s);
  assert.deepEqual(s.round.warmup, [{ a: 2, b: 2 }, { a: 3, b: 3 }, { a: 4, b: 4 }]);

  const rng = seededRng(7);
  const picked = [];
  let last = null;
  for (let i = 0; i < 3; i++) {
    const card = playNext(s, last, rng);
    picked.push(card.key);
    last = card.key;
  }
  assert.deepEqual(picked, ['2_2', '3_3', '4_4']);
});

test('a brand-new learner gets the gentlest unseen facts as warm-up', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  const keys = s.round.warmup.map(m => core.getFactKey(m.a, m.b));
  assert.deepEqual(keys, ['2_1', '3_1', '2_2']); // smallest products first
});

test('warm-up cards are only consumed when answered, never by re-renders', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  const rng = seededRng(1);

  const first = core.pickNextCard(s, null, rng);
  const again = core.pickNextCard(s, null, rng); // e.g. UI re-render
  assert.deepEqual(first, again);
  assert.equal(s.round.warmup.length, core.WARMUP_COUNT);
});

test('a missed fact is re-asked exactly a few cards later', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  s.round.warmup = [];
  s.settings.selectedTables = [7, 8];

  core.recordAnswer(s, makeCard(7, 4), 999, 500, settings());
  assert.equal(s.reviewQueue.length, 1);
  assert.equal(s.reviewQueue[0].wait, core.REVIEW_DELAY);

  const rng = seededRng(11);
  const picks = [];
  let last = null;
  for (let i = 0; i < core.REVIEW_DELAY; i++) {
    const card = core.pickNextCard(s, last, rng);
    picks.push(card.key);
    last = card.key;
  }
  assert.equal(picks[core.REVIEW_DELAY - 1], '7_4', 'missed fact comes back on the last countdown card');
  assert.ok(!picks.slice(0, -1).includes('7_4'), 'not re-asked before the countdown ends');
  assert.equal(s.reviewQueue.length, 0, 'review entry is consumed when served');
});

test('the re-ask countdown ticks even during warm-up cards', () => {
  const s = core.createDefaultState('en');
  core.startRound(s); // 3 warm-up cards
  s.settings.selectedTables = [7, 8];

  core.recordAnswer(s, makeCard(7, 4), 999, 500, settings());
  const warmupKeys = s.round.warmup.map(m => core.getFactKey(m.a, m.b));

  const rng = seededRng(13);
  const picks = [];
  let last = null;
  for (let i = 0; i < core.WARMUP_COUNT + 1; i++) {
    const card = playNext(s, last, rng);
    picks.push(card.key);
    last = card.key;
  }
  // Warm-up still comes first, then the re-ask as soon as the countdown is up
  assert.deepEqual(picks.slice(0, core.WARMUP_COUNT), warmupKeys);
  assert.equal(picks[core.WARMUP_COUNT], '7_4');
});

test('a pending re-ask carried into a new round is served after warm-up', () => {
  const s = core.createDefaultState('en');
  s.reviewQueue = [{ a: 7, b: 6, wait: 0 }];
  core.startRound(s); // 3 warm-up cards
  s.settings.selectedTables = [7, 8];
  const warmupKeys = s.round.warmup.map(m => core.getFactKey(m.a, m.b));

  const rng = seededRng(17);
  const picks = [];
  let last = null;
  for (let i = 0; i < core.WARMUP_COUNT + 1; i++) {
    const card = playNext(s, last, rng);
    picks.push(card.key);
    last = card.key;
  }
  assert.deepEqual(picks.slice(0, core.WARMUP_COUNT), warmupKeys);
  assert.equal(picks[core.WARMUP_COUNT], '7_6', 'carried re-ask is served right after warm-up');
});

test('a missed fact outside selectedTables pauses and never leaks into focused practice', () => {
  const s = core.createDefaultState('en');
  s.settings.selectedTables = [7];
  s.reviewQueue = [{ a: 6, b: 4, wait: 0 }];
  core.startRound(s);
  s.round.warmup = [];

  const rng = seededRng(61);
  let last = null;
  for (let i = 0; i < 30; i++) {
    const card = core.pickNextCard(s, last, rng);
    assert.equal(card.a, 7, `expected only table 7 during focused practice, got ${card.key}`);
    last = card.key;
  }
  assert.deepEqual(s.reviewQueue, [{ a: 6, b: 4, wait: 0 }], 'out-of-pool review entry remains paused');

  // Once table 6 is selected again, the paused fact is served on the next pick
  s.settings.selectedTables = [6, 7];
  const resumed = core.pickNextCard(s, last, rng);
  assert.equal(resumed.key, '6_4');
  assert.equal(s.reviewQueue.length, 0);
});

test('the closing card is a just-corrected fact when one exists', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  s.round.warmup = [];
  s.round.answered = s.round.total - 1; // next pick is the final card
  s.round.corrected = [{ a: 4, b: 7 }];

  const card = core.pickNextCard(s, '9_9', seededRng(19));
  assert.deepEqual(card, makeCard(4, 7));
});

test('the closing card falls back to a known fact', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  s.round.warmup = [];
  s.round.answered = s.round.total - 1;
  masterFact(s, core, 6, 7, 95);

  const card = core.pickNextCard(s, '9_9', seededRng(23));
  assert.deepEqual(card, makeCard(6, 7));
  assert.ok(core.getFact(s, card.a, card.b).mastery >= 80, 'closes on a success');
});

test('retry rounds replay only the missed facts', () => {
  const s = core.createDefaultState('en');
  core.startRound(s, [{ a: 2, b: 3 }, { a: 5, b: 6 }]);

  assert.equal(s.round.total, 2);
  assert.deepEqual(s.round.queue, [{ a: 2, b: 3 }, { a: 5, b: 6 }]);
  assert.deepEqual(s.round.warmup, []);

  const rng = seededRng(29);
  const picks = new Set();
  let last = null;
  for (let i = 0; i < 2; i++) {
    const card = playNext(s, last, rng, 999); // even wrong answers are replayed exactly
    picks.add(card.key);
    last = card.key;
  }
  assert.deepEqual([...picks].sort(), ['2_3', '5_6']);
});

test('an empty retry list starts a normal round', () => {
  const s = core.createDefaultState('en');
  core.startRound(s, []);
  assert.equal(s.round.queue, null);
  assert.equal(s.round.total, s.settings.roundLength);
  assert.equal(s.round.warmup.length, core.WARMUP_COUNT);
});

test('the same card is never dealt twice in a row (except single-card pools)', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  s.round.warmup = [];
  const rng = seededRng(31);

  let last = null;
  for (let i = 0; i < 100; i++) {
    const card = core.pickNextCard(s, last, rng);
    assert.notEqual(card.key, last);
    last = card.key;
  }
});

test('unseen facts are introduced far more often than mastered, not-due facts', () => {
  const s = core.createDefaultState('en');
  s.settings.selectedTables = [2, 3];
  masterFact(s, core, 2, 2, 95); // one known fact among unseen ones

  const rng = seededRng(42);
  let masteredPicks = 0;
  let last = null;
  for (let i = 0; i < 200; i++) {
    const card = core.pickNextCard(s, last, rng);
    if (card.key === '2_2') masteredPicks++;
    last = card.key;
  }
  assert.ok(masteredPicks < 20, `expected mostly unseen picks, got ${masteredPicks} mastered picks`);
});

test('an overdue, low-mastery fact dominates mastered, not-due facts', () => {
  const s = core.createDefaultState('en');
  s.settings.selectedTables = [2, 3];
  s.stepCount = 20;
  for (const item of core.getActivePool(s)) {
    if (item.key !== '2_3') masterFact(s, core, item.a, item.b, 90);
  }
  const due = core.getFact(s, 2, 3);
  due.attempts = 3;
  due.mastery = 20;   // struggling
  due.weight = 30;
  due.dueStep = 0;    // overdue

  const rng = seededRng(43);
  let duePicks = 0;
  let last = null;
  for (let i = 0; i < 200; i++) {
    const card = core.pickNextCard(s, last, rng);
    if (card.key === '2_3') duePicks++;
    last = card.key;
  }
  // The no-immediate-repeat rule alternates it with other facts, so ~50% is the
  // ceiling here — still far above the ~4% share the mastered facts get.
  assert.ok(duePicks > 70, `expected the due fact to dominate, got ${duePicks}/200`);
});

test('a just-seen fact is held back compared with unseen facts', () => {
  const s = core.createDefaultState('en');
  s.settings.selectedTables = [2, 3];
  const seen = core.getFact(s, 2, 2);
  seen.attempts = 2;
  seen.mastery = 60;
  seen.lastSeenStep = s.stepCount; // seen this very step
  seen.dueStep = 10_000;           // not due

  const rng = seededRng(44);
  let seenPicks = 0;
  let last = null;
  for (let i = 0; i < 200; i++) {
    const card = core.pickNextCard(s, last, rng);
    if (card.key === '2_2') seenPicks++;
    last = card.key;
  }
  assert.ok(seenPicks < 30, `expected recently-seen fact to be suppressed, got ${seenPicks}/200`);
});

test('picking returns null when no tables are selected', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  s.round.warmup = [];
  s.settings.selectedTables = [];
  assert.equal(core.pickNextCard(s, null, seededRng(47)), null);
});

test('deselecting a table mid-round drops its warm-up entries', () => {
  const s = core.createDefaultState('en');
  s.settings.selectedTables = [2, 3, 7];
  core.startRound(s);
  s.round.warmup = [{ a: 2, b: 1 }, { a: 7, b: 2 }];

  // Learner deselects table 2 mid-round
  s.settings.selectedTables = [3, 7];
  core.pruneWarmup(s);
  const card = core.pickNextCard(s, null, seededRng(53));
  assert.equal(card.a, 7);
  assert.equal(card.b, 2);
  assert.ok(s.round.warmup.every(item => item.a !== 2));
});
