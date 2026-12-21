/*
 * Unit tests: fixed-length round progress, summary maths and encouragement.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../tth-core.js');
const { makeCard } = require('./helpers.js');

const settings = () => ({ targetTime: 5, minSlowScore: 50 });

test('a round is complete exactly when all questions are answered', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  assert.equal(s.round.total, s.settings.roundLength);
  assert.equal(core.isRoundComplete(s), false);

  s.round.answered = s.round.total - 1;
  assert.equal(core.isRoundComplete(s), false);

  s.round.answered = s.round.total;
  assert.equal(core.isRoundComplete(s), true);
});

test('round progress reports question number, percentage and closing flag', () => {
  const s = core.createDefaultState('en');
  s.round.total = 10;

  s.round.answered = 3;
  assert.deepEqual(core.roundProgress(s), { total: 10, answered: 3, current: 4, pct: 30, isClosing: false });

  s.round.answered = 9;
  assert.deepEqual(core.roundProgress(s), { total: 10, answered: 9, current: 10, pct: 90, isClosing: true });

  s.round.answered = 10;
  const done = core.roundProgress(s);
  assert.equal(done.pct, 100);
  assert.equal(done.current, 10);
});

test('round summary stats average scores and accuracy', () => {
  const s = core.createDefaultState('en');
  s.round.answered = 10;
  s.round.correct = 8;
  s.round.totalScore = 720;
  s.round.missed = [makeCard(4, 6)];

  assert.deepEqual(core.roundSummaryStats(s), {
    answered: 10,
    correct: 8,
    missedCount: 1,
    avgScore: 72,
    accuracy: 80
  });
});

test('round summary stats are safe on an empty round', () => {
  const s = core.createDefaultState('en');
  assert.deepEqual(core.roundSummaryStats(s), {
    answered: 0,
    correct: 0,
    missedCount: 0,
    avgScore: 0,
    accuracy: 0
  });
});

test('encouragement compares accuracy against the previous round', () => {
  assert.deepEqual(core.buildPraise(null, 80), { key: 'praiseFirst', vars: {} });
  assert.deepEqual(core.buildPraise(undefined, 80), { key: 'praiseFirst', vars: {} });

  assert.deepEqual(core.buildPraise({ accuracy: 50, score: 40 }, 80), {
    key: 'praiseUp',
    vars: { accuracy: 80, prevAccuracy: 50 }
  });
  assert.deepEqual(core.buildPraise({ accuracy: 80, score: 40 }, 80), {
    key: 'praiseSame',
    vars: { accuracy: 80 }
  });
  assert.deepEqual(core.buildPraise({ accuracy: 90, score: 40 }, 80), {
    key: 'praiseDown',
    vars: { accuracy: 80, prevAccuracy: 90 }
  });
});

test('startRound resets counters and sizes the round from settings', () => {
  const s = core.createDefaultState('en');
  s.settings.roundLength = 20;
  s.lastRound = { accuracy: 80, score: 70 };

  const round = core.startRound(s);
  assert.equal(round.total, 20);
  assert.equal(round.answered, 0);
  assert.equal(round.correct, 0);
  assert.equal(round.totalScore, 0);
  assert.deepEqual(round.missed, []);
  assert.deepEqual(round.corrected, []);
  assert.equal(round.praise, null);
  assert.equal(round.warmup.length, core.WARMUP_COUNT);
  assert.equal(s.lastRound.accuracy, 80); // kept for the vs-last-round message
});

test('retry rounds size themselves to the missed facts and skip warm-up', () => {
  const s = core.createDefaultState('en');
  const round = core.startRound(s, [makeCard(2, 3), makeCard(4, 5), makeCard(6, 7)]);

  assert.equal(round.total, 3);
  assert.deepEqual(round.queue, [{ a: 2, b: 3 }, { a: 4, b: 5 }, { a: 6, b: 7 }]);
  assert.deepEqual(round.warmup, []);
});

test('a full round ends and starts cleanly (round trip through answers)', () => {
  const s = core.createDefaultState('en');
  s.settings.roundLength = 4;
  core.startRound(s);

  for (let i = 0; i < 4; i++) {
    assert.equal(core.isRoundComplete(s), false);
    const card = core.pickNextCard(s, null, () => 0);
    core.recordAnswer(s, card, card.a * card.b, 400, settings());
    s.round.warmup = s.round.warmup.filter(m => !(m.a === card.a && m.b === card.b));
  }
  assert.equal(core.isRoundComplete(s), true);

  core.startRound(s);
  assert.equal(core.isRoundComplete(s), false);
  assert.equal(s.round.answered, 0);
});
