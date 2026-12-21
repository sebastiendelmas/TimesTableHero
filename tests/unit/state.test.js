/*
 * Unit tests: state defaults, persistence and migration.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../tth-core.js');
const { fakeStorage } = require('./helpers.js');

test('createDefaultState has the expected learner-safe defaults', () => {
  const s = core.createDefaultState('fr');
  assert.equal(s.settings.locale, 'fr');
  assert.equal(s.settings.roundLength, 15);
  assert.equal(s.settings.showHints, true);
  assert.equal(s.settings.allowPhoneKeyboard, false);
  assert.equal(s.settings.showNumpad, true);
  assert.deepEqual(s.settings.selectedTables, [2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(s.round.total, 0);
  assert.deepEqual(s.round.missed, []);
  assert.equal(s.round.queue, null);
  assert.deepEqual(s.reviewQueue, []);
  assert.equal(s.lastRound, null);
  assert.deepEqual(s.facts, {});
});

test('empty storage loads as fresh defaults', () => {
  const s = core.loadState(fakeStorage(), 'de');
  assert.equal(s.settings.locale, 'de');
  assert.equal(s.stepCount, 0);
});

test('state survives a save/load round trip', () => {
  const storage = fakeStorage();
  const s = core.createDefaultState('en');
  s.stepCount = 7;
  s.settings.roundLength = 20;
  s.settings.selectedTables = [3, 7];
  core.getFact(s, 4, 5).mastery = 64;
  core.saveState(storage, s);

  const loaded = core.loadState(storage, 'en', ['en']);
  assert.equal(loaded.stepCount, 7);
  assert.equal(loaded.settings.roundLength, 20);
  assert.deepEqual(loaded.settings.selectedTables, [3, 7]);
  assert.equal(loaded.facts['4_5'].mastery, 64);
});

test('corrupted storage falls back to defaults without throwing', () => {
  const s = core.loadState(fakeStorage('{not json'), 'en');
  assert.deepEqual(s, core.createDefaultState('en'));
});

test('v1 settings migrate to safe phone-keyboard defaults', () => {
  // v1 had no allowPhoneKeyboard field at all
  const raw = JSON.stringify({ settings: { targetTime: 4 }, facts: {}, session: {} });
  const s = core.loadState(fakeStorage(raw), 'en');
  assert.equal(s.settings.allowPhoneKeyboard, false);
  assert.equal(s.settings.showNumpad, true);
  assert.equal(s.settings.targetTime, 4);
});

test('the practice set length is configurable with safe defaults', () => {
  assert.equal(core.createDefaultState('en').settings.sessionsPerSitting, 3);

  const kept = core.loadState(fakeStorage(JSON.stringify({ settings: { sessionsPerSitting: 5 } })), 'en');
  assert.equal(kept.settings.sessionsPerSitting, 5);

  const rejected = core.loadState(fakeStorage(JSON.stringify({ settings: { sessionsPerSitting: 4 } })), 'en');
  assert.equal(rejected.settings.sessionsPerSitting, 3); // not one of the picker options
});

test('auto-starting the next round defaults to on and can be turned off', () => {
  assert.equal(core.createDefaultState('en').settings.autoNextRound, true);

  const raw = JSON.stringify({ settings: { autoNextRound: false } });
  const s = core.loadState(fakeStorage(raw), 'en');
  assert.equal(s.settings.autoNextRound, false);

  const absent = core.loadState(fakeStorage(JSON.stringify({ settings: {} })), 'en');
  assert.equal(absent.settings.autoNextRound, true);
});

test('settings values are clamped to safe ranges', () => {
  const raw = JSON.stringify({
    settings: {
      targetTime: 99,
      minSlowScore: 3,
      roundLength: 7,
      selectedTables: [0, 5, 13, 'x', 2.5, 9]
    }
  });
  const s = core.loadState(fakeStorage(raw), 'en');
  assert.equal(s.settings.targetTime, 15);
  assert.equal(s.settings.minSlowScore, 10);
  assert.equal(s.settings.roundLength, 15); // 7 is not a valid picker option
  assert.deepEqual(s.settings.selectedTables, [5, 9]);
});

test('valid round lengths are kept and unknown locales fall back', () => {
  const raw = JSON.stringify({ settings: { roundLength: 30, locale: 'xx' } });
  const s = core.loadState(fakeStorage(raw), 'en', ['en', 'fr']);
  assert.equal(s.settings.roundLength, 30);
  assert.equal(s.settings.locale, 'en');

  const s2 = core.loadState(fakeStorage(raw), 'en', ['en', 'fr', 'xx']);
  assert.equal(s2.settings.locale, 'xx');
});

test('round and review queue entries are validated and clamped', () => {
  const raw = JSON.stringify({
    round: {
      total: -4,
      answered: 2.7,
      correct: 2,
      totalScore: 150,
      missed: [{ a: 4, b: 7 }, { a: 99, b: 1 }, null, { a: 'x', b: 2 }],
      corrected: [{ a: 4, b: 7 }],
      queue: [{ a: 2, b: 3 }],
      warmup: [{ a: 2, b: 2 }],
      praise: { key: 'praiseUp', vars: { accuracy: 80 } }
    },
    lastRound: { accuracy: 250, score: -5 },
    reviewQueue: [{ a: 3, b: 3, wait: -2 }, { a: 12, b: 12, wait: 1 }, { a: 0, b: 5 }]
  });
  const s = core.loadState(fakeStorage(raw), 'en');

  assert.equal(s.round.total, 0);
  assert.equal(s.round.answered, 3);
  assert.deepEqual(s.round.missed, [{ a: 4, b: 7 }]);
  assert.deepEqual(s.round.corrected, [{ a: 4, b: 7 }]);
  assert.deepEqual(s.round.queue, [{ a: 2, b: 3 }]);
  assert.deepEqual(s.round.warmup, [{ a: 2, b: 2 }]);
  assert.equal(s.round.praise.key, 'praiseUp');
  assert.deepEqual(s.lastRound, { accuracy: 100, score: 0 });
  assert.deepEqual(s.reviewQueue, [
    { a: 3, b: 3, wait: 0 },
    { a: 12, b: 12, wait: 1 }
  ]);
});

test('normalizeDigits converts Arabic-Indic and Devanagari digits', () => {
  assert.equal(core.normalizeDigits('٤٢'), '42');  // Arabic-Indic
  assert.equal(core.normalizeDigits('۴۲'), '42');  // Extended Arabic-Indic
  assert.equal(core.normalizeDigits('४२'), '42');  // Devanagari
  assert.equal(core.normalizeDigits('٧x٨'), '7x8'); // mixed text is kept, digits are mapped
});
