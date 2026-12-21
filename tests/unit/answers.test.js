/*
 * Unit tests: answer correctness, mastery/stat updates and round bookkeeping.
 * Time is injected as elapsedMs, so every assertion is deterministic.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../tth-core.js');
const { makeCard } = require('./helpers.js');

const settings = (over = {}) => ({ targetTime: 5, minSlowScore: 50, showHints: true, ...over });

test('a fast correct answer scores 100 and grows mastery', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  const card = makeCard(4, 6);

  const r = core.recordAnswer(s, card, 24, 800, settings());

  assert.equal(r.kind, 'fast');
  assert.equal(r.score, 100);
  assert.equal(r.correctAnswer, 24);
  assert.equal(r.elapsedSec, 0.8);

  const f = core.getFact(s, 4, 6);
  assert.equal(f.mastery, 28);
  assert.equal(f.fastHits, 1);
  assert.equal(f.attempts, 1);
  assert.equal(f.avgTimeMs, 800);
  assert.equal(f.lastSeenStep, s.stepCount);
  // Anki interval expands on fast mastery
  assert.equal(f.interval, 4);
  assert.equal(f.dueStep, s.stepCount + f.interval);

  assert.equal(s.session.streak, 1);
  assert.equal(s.session.answered, 1);
  assert.equal(s.session.totalScore, 100);
  assert.equal(s.round.answered, 1);
  assert.equal(s.round.correct, 1);
  assert.equal(s.round.totalScore, 100);
});

test('mastery never exceeds 100 on repeated fast answers', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  const card = makeCard(4, 6);
  for (let i = 0; i < 10; i++) core.recordAnswer(s, card, 24, 500, settings());
  assert.equal(core.getFact(s, 4, 6).mastery, 100);
});

test('a slow but correct answer decays the score between floor and 99', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  const card = makeCard(4, 6);

  // 7s with a 5s target: decayRatio 0.2 -> score 100 - 0.2 * (100 - 50) = 90
  const r = core.recordAnswer(s, card, 24, 7000, settings());

  assert.equal(r.kind, 'slow');
  assert.equal(r.score, 90);
  const f = core.getFact(s, 4, 6);
  assert.equal(f.slowHits, 1);
  assert.equal(f.mastery, 12);   // partial gain while still learning
  assert.ok(f.interval >= 2 && f.interval <= 5); // short interval for fluency
  assert.equal(s.session.streak, 1); // slow answers still count as correct
  assert.equal(s.round.correct, 1);
});

test('very slow correct answers fall back to the score floor', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  const r = core.recordAnswer(s, makeCard(4, 6), 24, 60_000, settings({ minSlowScore: 35 }));
  assert.equal(r.kind, 'slow');
  assert.equal(r.score, 35);
});

test('a wrong answer is recorded once per fact and queues a re-ask', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  core.getFact(s, 4, 6).mastery = 40;
  const card = makeCard(4, 6);

  const r = core.recordAnswer(s, card, 999, 800, settings());

  assert.equal(r.kind, 'wrong');
  assert.equal(r.score, 0);
  const f = core.getFact(s, 4, 6);
  assert.equal(f.mastery, 10); // 40 - 30
  assert.equal(f.misses, 1);
  assert.equal(f.interval, 2);
  assert.equal(f.dueStep, s.stepCount + 2);
  assert.equal(s.session.streak, 0);
  assert.deepEqual(s.round.missed, [{ a: 4, b: 6 }]);
  assert.equal(s.round.correct, 0);
  assert.equal(s.round.answered, 1);

  // Retrieval after feedback: re-asked REVIEW_DELAY cards later
  assert.equal(s.reviewQueue.length, 1);
  assert.deepEqual(s.reviewQueue[0], { a: 4, b: 6, wait: core.REVIEW_DELAY });

  // A second miss on the same fact keeps one entry and resets its countdown
  s.reviewQueue[0].wait = 1;
  core.recordAnswer(s, card, 999, 800, settings());
  assert.equal(s.reviewQueue.length, 1);
  assert.equal(s.reviewQueue[0].wait, core.REVIEW_DELAY);
  assert.deepEqual(s.round.missed, [{ a: 4, b: 6 }]); // still unique
});

test('mastery never drops below zero', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  core.getFact(s, 4, 6).mastery = 10;
  core.recordAnswer(s, makeCard(4, 6), 999, 800, settings());
  assert.equal(core.getFact(s, 4, 6).mastery, 0);
});

test('a fact missed then corrected counts as "just corrected" exactly once', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  const card = makeCard(4, 6);

  core.recordAnswer(s, card, 999, 800, settings());
  assert.deepEqual(s.round.corrected, []);

  core.recordAnswer(s, card, 24, 800, settings());
  assert.deepEqual(s.round.corrected, [{ a: 4, b: 6 }]);

  // Missed again and corrected again: still one entry
  core.recordAnswer(s, card, 999, 800, settings());
  core.recordAnswer(s, card, 24, 800, settings());
  assert.deepEqual(s.round.corrected, [{ a: 4, b: 6 }]);
});

test('answering consumes the warm-up entry for that fact', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  assert.equal(s.round.warmup.length, core.WARMUP_COUNT);

  const warmupCard = { ...s.round.warmup[0], key: core.getFactKey(s.round.warmup[0].a, s.round.warmup[0].b) };
  core.recordAnswer(s, warmupCard, warmupCard.a * warmupCard.b, 500, settings());

  assert.equal(s.round.warmup.length, core.WARMUP_COUNT - 1);
  assert.ok(!s.round.warmup.some(m => m.a === warmupCard.a && m.b === warmupCard.b));
});

test('a wrong answer on a warm-up fact still consumes it', () => {
  const s = core.createDefaultState('en');
  core.startRound(s);
  const w = s.round.warmup[0];
  core.recordAnswer(s, makeCard(w.a, w.b), 999, 500, settings());
  assert.equal(s.round.warmup.length, core.WARMUP_COUNT - 1);
});
