/*
 * Unit tests: the "you're done for this time" practice set.
 * A sitting is a few normal rounds; the done state resets after a long break.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../tth-core.js');
const { makeCard } = require('./helpers.js');

const settings = () => ({ targetTime: 5, minSlowScore: 50 });

/** Plays a whole round through answers so practice-set bookkeeping runs. */
function playRound(state, rng = () => 0.5, now = Date.now()) {
  let last = null;
  while (!core.isRoundComplete(state)) {
    const card = core.pickNextCard(state, last, rng);
    core.recordAnswer(state, card, card.a * card.b, 400, settings(), now);
    last = card.key;
  }
}

test('a round completed right after a long break starts the new sitting', () => {
  const s = core.createDefaultState('en');
  const t0 = 1_700_000_000_000;

  // Sitting one fills the set
  for (let i = 0; i < 3; i++) {
    core.startRound(s);
    playRound(s, () => 0.5, t0 + i * 60_000);
  }
  assert.equal(core.isPracticeDone(s), true);

  // The break happens while the app stays open (no visit to reset the set)
  const t1 = t0 + 9 * 60 * 60 * 1000;

  // The very first round after the break counts as the first of the new sitting
  core.startRound(s);
  playRound(s, () => 0.5, t1);
  assert.equal(s.practice.rounds, 1);

  // ...and the done moment returns after one full fresh set
  core.startRound(s);
  playRound(s, () => 0.5, t1 + 60_000);
  core.startRound(s);
  playRound(s, () => 0.5, t1 + 120_000);
  assert.equal(core.isPracticeDone(s), true);
});

test('the done banner from a previous sitting does not linger after a break', () => {
  const s = core.createDefaultState('en');
  const t0 = 1_700_000_000_000;

  s.round.done = true;
  s.practice.rounds = 3;
  core.touchPractice(s, t0); // stamps the visit

  core.touchPractice(s, t0 + 9 * 60 * 60 * 1000); // long break
  assert.equal(s.practice.rounds, 0);
  assert.equal(s.round.done, false);
});

test('practice-set state starts empty and is part of the defaults', () => {
  const s = core.createDefaultState('en');
  assert.deepEqual(s.practice, { rounds: 0, lastPlayedAt: 0 });
  assert.equal(s.round.done, false);
});

test('completed normal rounds count toward the practice set', () => {
  const s = core.createDefaultState('en');
  s.settings.roundLength = 2;
  const rng = () => 0.5;

  core.startRound(s);
  playRound(s, rng);
  assert.equal(s.practice.rounds, 1);
  assert.equal(core.isPracticeDone(s), false);

  core.startRound(s);
  playRound(s, rng);
  assert.equal(s.practice.rounds, 2);

  core.startRound(s);
  playRound(s, rng);
  assert.equal(s.practice.rounds, 3);
  assert.equal(core.isPracticeDone(s), true); // the "I'm done" moment
});

test('review rounds are detours and do not count toward the set', () => {
  const s = core.createDefaultState('en');
  const rng = () => 0.5;

  core.startRound(s, [makeCard(4, 6), makeCard(2, 3)]);
  playRound(s, rng);

  assert.equal(s.practice.rounds, 0);
  assert.equal(core.isPracticeDone(s), false);
});

test('the done state resets after a long break and holds within a sitting', () => {
  const s = core.createDefaultState('en');
  const t0 = 1_700_000_000_000;

  core.touchPractice(s, t0);
  assert.equal(s.practice.lastPlayedAt, t0);
  assert.equal(s.practice.rounds, 0);

  // Same sitting (5h later): progress is kept
  s.practice.rounds = 3;
  core.touchPractice(s, t0 + 5 * 60 * 60 * 1000);
  assert.equal(s.practice.rounds, 3);

  // A long gap since the last visit (9h after the previous one): a fresh set
  const t1 = t0 + 14 * 60 * 60 * 1000;
  core.touchPractice(s, t1);
  assert.equal(s.practice.rounds, 0);
  assert.equal(s.practice.lastPlayedAt, t1);
});

test('the done moment honours the configured practice set length', () => {
  const s = core.createDefaultState('en');
  s.settings.sessionsPerSitting = 1;
  const rng = () => 0.5;

  core.startRound(s);
  playRound(s, rng);
  assert.equal(core.isPracticeDone(s), true); // one round is a full set when set to 1

  s.settings.sessionsPerSitting = 5;
  assert.equal(core.isPracticeDone(s), false); // needs four more
});

test('touching practice for the first time never resets anything', () => {
  const s = core.createDefaultState('en');
  s.practice.rounds = 2;
  core.touchPractice(s, 123456789);
  assert.equal(s.practice.rounds, 2);
});

test('practice-set state survives a save/load round trip', () => {
  const storage = new Map();
  const fakeStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v))
  };
  const s = core.createDefaultState('en');
  s.practice = { rounds: 3, lastPlayedAt: 1700000000000 };
  core.saveState(fakeStorage, s);

  const loaded = core.loadState(fakeStorage, 'en');
  assert.deepEqual(loaded.practice, { rounds: 3, lastPlayedAt: 1700000000000 });
  assert.equal(core.isPracticeDone(loaded), true);
});

test('the done moment stays armed for the rest of the sitting', () => {
  const s = core.createDefaultState('en');
  s.settings.sessionsPerSitting = 2;
  const rng = () => 0.5;

  for (let i = 1; i <= 4; i++) {
    core.startRound(s);
    playRound(s, rng);
    assert.equal(core.isPracticeDone(s), i >= 2); // armed from the set length onward
  }
});

test('shrinking then growing a round does not double-count the sitting', () => {
  const s = core.createDefaultState('en');
  s.settings.roundLength = 15;
  core.startRound(s);

  // Answer 10 questions, shrink roundLength to 10 -> counted once
  for (let i = 0; i < 10; i++) {
    const card = core.pickNextCard(s, null, () => 0.5);
    core.recordAnswer(s, card, card.a * card.b, 400, settings(), 1_700_000_000_000);
  }
  s.round.total = 10;
  assert.equal(core.countCompletedRound(s, 1_700_000_000_000), true);
  assert.equal(s.practice.rounds, 1);
  assert.equal(s.round.counted, true);

  // Grow roundLength back to 15 and finish the remaining 5 questions -> still counted only once
  s.round.total = 15;
  playRound(s, () => 0.5, 1_700_000_000_000);
  assert.equal(s.practice.rounds, 1);
});

test('resetPracticeIfExpired preserves lastPlayedAt before expiry and is idempotent after', () => {
  const s = core.createDefaultState('en');
  const t0 = 1_700_000_000_000;
  s.practice = { rounds: 3, lastPlayedAt: t0 };
  s.round.done = true;

  // Before 8 hours: nothing changes, lastPlayedAt must NOT slide forward
  assert.equal(core.resetPracticeIfExpired(s, t0 + core.PRACTICE_RESET_MS - 1), false);
  assert.deepEqual(s.practice, { rounds: 3, lastPlayedAt: t0 });
  assert.equal(s.round.done, true);

  // Exactly at 8 hours: resets and clears lastPlayedAt to 0
  assert.equal(core.resetPracticeIfExpired(s, t0 + core.PRACTICE_RESET_MS), true);
  assert.deepEqual(s.practice, { rounds: 0, lastPlayedAt: 0 });
  assert.equal(s.round.done, false);

  // Second call is a no-op (idempotent)
  assert.equal(core.resetPracticeIfExpired(s, t0 + core.PRACTICE_RESET_MS + 60_000), false);
  assert.deepEqual(s.practice, { rounds: 0, lastPlayedAt: 0 });
});

test('getPracticeResetRemainingMs returns remaining cooldown and handles edge cases', () => {
  const s = core.createDefaultState('en');
  const t0 = 1_700_000_000_000;

  // Not done yet -> 0
  s.practice = { rounds: 2, lastPlayedAt: t0 };
  assert.equal(core.getPracticeResetRemainingMs(s, t0), 0);

  // Done, but no timestamp -> 0
  s.practice = { rounds: 3, lastPlayedAt: 0 };
  assert.equal(core.getPracticeResetRemainingMs(s, t0), 0);

  // Done with timestamp -> exact remaining ms
  s.practice = { rounds: 3, lastPlayedAt: t0 };
  assert.equal(core.getPracticeResetRemainingMs(s, t0), core.PRACTICE_RESET_MS);
  assert.equal(
    core.getPracticeResetRemainingMs(s, t0 + 2 * 60 * 60 * 1000 + 30 * 60 * 1000),
    5 * 60 * 60 * 1000 + 30 * 60 * 1000
  );

  // Backward clock skew clamps to full cooldown
  assert.equal(core.getPracticeResetRemainingMs(s, t0 - 5000), core.PRACTICE_RESET_MS);

  // At or past expiry -> 0
  assert.equal(core.getPracticeResetRemainingMs(s, t0 + core.PRACTICE_RESET_MS), 0);
  assert.equal(core.getPracticeResetRemainingMs(s, t0 + core.PRACTICE_RESET_MS + 1000), 0);
});

test('getPracticeResetParts rounds up minutes cleanly at boundaries', () => {
  const H = 60 * 60 * 1000;
  const M = 60 * 1000;
  const S = 1000;

  assert.deepEqual(core.getPracticeResetParts(8 * H), { hours: 8, minutes: 0 });
  assert.deepEqual(core.getPracticeResetParts(7 * H + 59 * M + 30 * S), { hours: 8, minutes: 0 });
  assert.deepEqual(core.getPracticeResetParts(7 * H + 58 * M + 30 * S), { hours: 7, minutes: 59 });
  assert.deepEqual(core.getPracticeResetParts(59 * M + 1 * S), { hours: 1, minutes: 0 });
  assert.deepEqual(core.getPracticeResetParts(45 * M), { hours: 0, minutes: 45 });
  assert.deepEqual(core.getPracticeResetParts(1 * S), { hours: 0, minutes: 1 });
  assert.deepEqual(core.getPracticeResetParts(0), { hours: 0, minutes: 0 });
  assert.deepEqual(core.getPracticeResetParts(-1000), { hours: 0, minutes: 0 });
  assert.deepEqual(core.getPracticeResetParts(Number.NaN), { hours: 0, minutes: 0 });
});
