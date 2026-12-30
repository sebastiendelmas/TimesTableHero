/*
 * Unit tests: calm mastery rewards — 3-star table progression, Table Mastery
 * Checks, non-punitive Practice Rhythm, 30 milestones, state sanitization,
 * and 14-language localization parity.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../tth-core.js');
const locales = require('../../locales.js');
const { seededRng, fakeStorage, masterFact } = require('./helpers.js');

const settings = () => ({ targetTime: 5, minSlowScore: 50 });

function seedStrongTable(state, table, count = 9, mastery = 70) {
  for (let b = 1; b <= count; b++) {
    masterFact(state, core, table, b, mastery);
  }
}

function playCheck(state, { missesAt = [], elapsedMs = 400, rng = seededRng(7) } = {}) {
  for (let i = 0; i < 12; i++) {
    const card = core.pickNextCard(state, null, rng);
    assert.ok(card, `expected card ${i + 1} in table check`);
    const answer = missesAt.includes(i) ? 999 : card.a * card.b;
    core.recordAnswer(state, card, answer, elapsedMs, settings(), 1_700_000_000_000);
  }
  assert.equal(core.isRoundComplete(state), true);
}

test('getTableProgress reports 0 -> 1 -> 2 -> 3 stars without mutating facts', () => {
  const s = core.createDefaultState('en');
  const p0 = core.getTableProgress(s, 7);
  assert.deepEqual(p0, {
    table: 7,
    seenCount: 0,
    strongCount: 0,
    masteredCount: 0,
    stars: 0,
    checkUnlocked: false,
    certified: false,
    fluent: false
  });
  assert.deepEqual(s.facts, {}, 'must not mutate state.facts');

  // All 12 seen at low mastery -> 1 star, check still locked
  seedStrongTable(s, 7, 12, 30);
  const p1 = core.getTableProgress(s, 7);
  assert.equal(p1.seenCount, 12);
  assert.equal(p1.strongCount, 0);
  assert.equal(p1.stars, 1);
  assert.equal(p1.checkUnlocked, false);

  // 8 strong facts -> still locked
  for (let b = 1; b <= 8; b++) s.facts[core.getFactKey(7, b)].mastery = 65;
  assert.equal(core.getTableProgress(s, 7).checkUnlocked, false);

  // 9th strong fact -> 2 stars, check unlocked
  s.facts[core.getFactKey(7, 9)].mastery = 65;
  const p2 = core.getTableProgress(s, 7);
  assert.equal(p2.strongCount, 9);
  assert.equal(p2.stars, 2);
  assert.equal(p2.checkUnlocked, true);
  assert.deepEqual(core.getReadyCheckTables(s, true), [7]);

  // Certified -> 3 stars, no longer in ready list
  s.rewards.tablesCertified['7'] = { passedAt: 1000, bestAccuracy: 100, bestAvgScore: 95, fluent: false };
  const p3 = core.getTableProgress(s, 7);
  assert.equal(p3.stars, 3);
  assert.equal(p3.certified, true);
  assert.deepEqual(core.getReadyCheckTables(s, true), []);
});

test('startTableCheck serves all 12 facts even when table is unselected', () => {
  const s = core.createDefaultState('en');
  s.settings.selectedTables = []; // empty normal pool

  assert.equal(core.startTableCheck(s, 0), null);
  assert.equal(core.startTableCheck(s, 13), null);

  const round = core.startTableCheck(s, 12, seededRng(42));
  assert.equal(round.mode, 'check');
  assert.equal(round.checkTable, 12);
  assert.equal(round.total, 12);
  assert.equal(round.queue.length, 12);

  const seen = [];
  for (let i = 0; i < 12; i++) {
    const card = core.pickNextCard(s, null, seededRng(99));
    assert.ok(card);
    assert.equal(card.a, 12);
    seen.push(card.b);
  }
  seen.sort((x, y) => x - y);
  assert.deepEqual(seen, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test('evaluateTableCheck handles pass, fail, score threshold, fluent, and retakes', () => {
  // Pass at 11/12 with >= 80 avg score
  const s1 = core.createDefaultState('en');
  core.startTableCheck(s1, 6, seededRng(1));
  playCheck(s1, { missesAt: [3], elapsedMs: 400 });
  const r1 = core.evaluateTableCheck(s1, 1000);
  assert.deepEqual(r1, { table: 6, passed: true, fluent: false, newlyCertified: true });
  assert.equal(s1.practice.rounds, 0, 'table checks do not count as normal sitting rounds');
  assert.deepEqual(s1.rewards.tablesCertified['6'], {
    passedAt: 1000,
    bestAccuracy: 92,
    bestAvgScore: 92,
    fluent: false
  });

  // Retake with 12/12 fast -> preserves passedAt, upgrades fluent and best scores
  core.startTableCheck(s1, 6, seededRng(2));
  playCheck(s1, { missesAt: [], elapsedMs: 400 });
  const r2 = core.evaluateTableCheck(s1, 5000);
  assert.deepEqual(r2, { table: 6, passed: true, fluent: true, newlyCertified: false });
  assert.deepEqual(s1.rewards.tablesCertified['6'], {
    passedAt: 1000,
    bestAccuracy: 100,
    bestAvgScore: 100,
    fluent: true
  });

  // Fail at 10/12
  const s2 = core.createDefaultState('en');
  core.startTableCheck(s2, 8, seededRng(3));
  playCheck(s2, { missesAt: [0, 5], elapsedMs: 400 });
  const rFailMisses = core.evaluateTableCheck(s2, 2000);
  assert.equal(rFailMisses.passed, false);
  assert.equal(rFailMisses.newlyCertified, false);
  assert.equal(s2.rewards.tablesCertified['8'], undefined);

  // Fail at 12/12 when avg score < 80 (very slow answers decay to floor 50)
  const s3 = core.createDefaultState('en');
  core.startTableCheck(s3, 9, seededRng(4));
  playCheck(s3, { missesAt: [], elapsedMs: 20_000 });
  const rFailSlow = core.evaluateTableCheck(s3, 3000);
  assert.equal(rFailSlow.passed, false);
  assert.equal(s3.rewards.tablesCertified['9'], undefined);
});

test('recordActiveDay and getPracticeRhythm implement 1-day grace and preserve history', () => {
  const s = core.createDefaultState('en');
  assert.equal(core.parseDateKey('2026-02-30'), null);
  assert.equal(core.parseDateKey('bad'), null);

  core.recordActiveDay(s, '2026-12-01');
  core.recordActiveDay(s, '2026-12-02');
  core.recordActiveDay(s, '2026-12-04'); // 1 missed day (Dec 3) — grace keeps streak alive
  core.recordActiveDay(s, 'invalid-date');

  const rGrace = core.getPracticeRhythm(s, '2026-12-04');
  assert.equal(rGrace.currentStreak, 3);
  assert.equal(rGrace.bestStreak, 3);
  assert.equal(rGrace.totalDays, 3);
  assert.equal(rGrace.graceActive, false);
  assert.equal(rGrace.activeLast7Count, 3);
  assert.equal(rGrace.last7Days.length, 7);
  assert.equal(rGrace.last7Days[6].isToday, true);
  assert.equal(rGrace.last7Days[6].active, true);

  // Looking at Dec 6 (missed Dec 5): grace window is active today
  const rPendingGrace = core.getPracticeRhythm(s, '2026-12-06');
  assert.equal(rPendingGrace.currentStreak, 3);
  assert.equal(rPendingGrace.graceActive, true);

  // Looking at Dec 7 (missed Dec 5 & Dec 6): streak resets calmly, best & total preserved
  const rReset = core.getPracticeRhythm(s, '2026-12-07');
  assert.equal(rReset.currentStreak, 0);
  assert.equal(rReset.bestStreak, 3);
  assert.equal(rReset.totalDays, 3);
  assert.equal(rReset.graceActive, false);

  // Future dates (e.g. after westward travel across time zones) are excluded from totalDays consistently
  core.recordActiveDay(s, '2026-12-08');
  const rBeforeFuture = core.getPracticeRhythm(s, '2026-12-07');
  assert.equal(rBeforeFuture.totalDays, 3);
  assert.equal(rBeforeFuture.activeLast7Count, 3);
  const rOnFuture = core.getPracticeRhythm(s, '2026-12-08');
  assert.equal(rOnFuture.totalDays, 4);
});

test('evaluateMilestones unlocks all 30 milestones idempotently', () => {
  assert.equal(core.MILESTONE_IDS.length, 30);
  const s = core.createDefaultState('en');

  // First normal round with 0 misses, 30 answered, 100 avgScore -> firstRound, longRound, cleanSweep, quickRecall
  const m1 = core.evaluateMilestones(
    s,
    { mode: 'normal', answered: 30, missedCount: 0, avgScore: 100 },
    100,
    '2026-12-10'
  );
  assert.deepEqual(m1, ['firstRound', 'longRound', 'cleanSweep', 'quickRecall']);
  assert.deepEqual(
    core.evaluateMilestones(s, { mode: 'normal', answered: 30, missedCount: 0, avgScore: 100 }, 200, '2026-12-10'),
    []
  );

  // Retry round with 0 misses -> bounceBack
  assert.deepEqual(
    core.evaluateMilestones(s, { mode: 'retry', answered: 2, missedCount: 0 }, 300, '2026-12-10'),
    ['bounceBack']
  );

  // Lifetime round / sitting / streak counters
  s.rewards.roundsCompleted = 5;
  s.rewards.perfectRounds = 3;
  s.rewards.bestAnswerStreak = 10;
  s.practice.rounds = 3; // reaches default sessionsPerSitting (3)
  assert.deepEqual(core.evaluateMilestones(s, {}, 310, '2026-12-10'), [
    'fiveRounds',
    'sittingGoal',
    'threePerfect',
    'streakTen'
  ]);

  s.rewards.roundsCompleted = 50;
  s.rewards.bestAnswerStreak = 25;
  assert.deepEqual(core.evaluateMilestones(s, {}, 320, '2026-12-10'), [
    'twentyRounds',
    'fiftyRounds',
    'streakTwentyFive'
  ]);

  // Consistency days: 3 -> steadyStart, 5 -> weeklyRhythm, 7 -> fullWeek, 14 -> consistentLearner, 30 -> thirtyDays, 60 -> sixtyDays
  for (let d = 1; d <= 3; d++) core.recordActiveDay(s, `2026-11-${String(d).padStart(2, '0')}`);
  assert.deepEqual(core.evaluateMilestones(s, {}, 400, '2026-11-03'), ['steadyStart']);

  core.recordActiveDay(s, '2026-11-04');
  core.recordActiveDay(s, '2026-11-05');
  assert.deepEqual(core.evaluateMilestones(s, {}, 500, '2026-11-05'), ['weeklyRhythm']);

  core.recordActiveDay(s, '2026-11-06');
  core.recordActiveDay(s, '2026-11-07');
  assert.deepEqual(core.evaluateMilestones(s, {}, 550, '2026-11-07'), ['fullWeek']);

  for (let d = 8; d <= 14; d++) core.recordActiveDay(s, `2026-11-${String(d).padStart(2, '0')}`);
  assert.deepEqual(core.evaluateMilestones(s, {}, 600, '2026-11-14'), ['consistentLearner']);

  for (let d = 15; d <= 30; d++) core.recordActiveDay(s, `2026-11-${String(d).padStart(2, '0')}`);
  assert.deepEqual(core.evaluateMilestones(s, {}, 650, '2026-11-30'), ['thirtyDays']);

  for (let d = 1; d <= 30; d++) core.recordActiveDay(s, `2026-12-${String(d).padStart(2, '0')}`);
  assert.deepEqual(core.evaluateMilestones(s, {}, 680, '2026-12-30'), ['sixtyDays']);

  // Tables certified: firstTable + fluentCheck -> threeTables -> foundations -> halfGrid -> trickyTables -> upperTables + completeGrid
  s.rewards.tablesCertified['2'] = { passedAt: 1, bestAccuracy: 100, bestAvgScore: 100, fluent: true };
  assert.deepEqual(core.evaluateMilestones(s, {}, 700, '2026-12-30'), ['firstTable', 'fluentCheck']);

  s.rewards.tablesCertified['3'] = { passedAt: 1, bestAccuracy: 100, bestAvgScore: 100, fluent: false };
  s.rewards.tablesCertified['4'] = { passedAt: 1, bestAccuracy: 100, bestAvgScore: 100, fluent: false };
  assert.deepEqual(core.evaluateMilestones(s, {}, 750, '2026-12-30'), ['threeTables']);

  s.rewards.tablesCertified['5'] = { passedAt: 1, bestAccuracy: 100, bestAvgScore: 100, fluent: false };
  assert.deepEqual(core.evaluateMilestones(s, {}, 800, '2026-12-30'), ['foundations']);

  s.rewards.tablesCertified['6'] = { passedAt: 1, bestAccuracy: 100, bestAvgScore: 100, fluent: false };
  s.rewards.tablesCertified['7'] = { passedAt: 1, bestAccuracy: 100, bestAvgScore: 100, fluent: false };
  assert.deepEqual(core.evaluateMilestones(s, {}, 850, '2026-12-30'), ['halfGrid']);

  s.rewards.tablesCertified['8'] = { passedAt: 1, bestAccuracy: 100, bestAvgScore: 100, fluent: false };
  s.rewards.tablesCertified['9'] = { passedAt: 1, bestAccuracy: 100, bestAvgScore: 100, fluent: false };
  assert.deepEqual(core.evaluateMilestones(s, {}, 900, '2026-12-30'), ['trickyTables']);

  for (const t of [1, 10, 11, 12]) {
    s.rewards.tablesCertified[String(t)] = { passedAt: 1, bestAccuracy: 100, bestAvgScore: 100, fluent: false };
  }
  assert.deepEqual(core.evaluateMilestones(s, {}, 1000, '2026-12-30'), ['upperTables', 'completeGrid']);

  // Grid milestones: squaresMaster -> firstTwentyFive -> halfFacts -> allFactsSeen
  for (let n = 1; n <= 12; n++) masterFact(s, core, n, n, 85);
  assert.deepEqual(core.evaluateMilestones(s, {}, 1100, '2026-12-30'), ['squaresMaster']);

  let count = 12;
  for (let a = 1; a <= 12 && count < 25; a++) {
    for (let b = 1; b <= 12 && count < 25; b++) {
      if (a === b) continue;
      masterFact(s, core, a, b, 85);
      count += 1;
    }
  }
  assert.deepEqual(core.evaluateMilestones(s, {}, 1150, '2026-12-30'), ['firstTwentyFive']);

  for (let a = 1; a <= 12; a++) {
    for (let b = 1; b <= 12; b++) {
      if (s.facts[core.getFactKey(a, b)]) continue;
      masterFact(s, core, a, b, count < 72 ? 85 : 20);
      count += 1;
    }
  }
  assert.deepEqual(core.evaluateMilestones(s, {}, 1200, '2026-12-30'), ['halfFacts', 'allFactsSeen']);
  assert.equal(Object.keys(s.rewards.milestones).length, core.MILESTONE_IDS.length);
});

test('loadState sanitizes rewards and rejects prototype-pollution keys', () => {
  const raw = '{"round":{"mode":"check","checkTable":99,"queue":[{"a":2,"b":3}],"newMilestones":["firstRound","fake","firstRound"],"checkResult":{"table":7,"passed":true,"fluent":1,"newlyCertified":0}},"rewards":{"tablesCertified":{"__proto__":{"fluent":true},"constructor":{"fluent":true},"0":{"fluent":true},"13":{"fluent":true},"7":{"passedAt":-5,"bestAccuracy":150,"bestAvgScore":-10,"fluent":true}},"milestones":{"firstRound":1234,"__proto__":99,"unknown":55},"activeDays":["2026-12-03","bad","2026-12-01","2026-12-03","2026-02-30"],"bestDayStreak":-4,"roundsCompleted":7.6,"perfectRounds":-2,"checksPassed":3,"bestAnswerStreak":"bad"}}';
  const s = core.loadState(fakeStorage(raw), 'en');

  assert.equal(({}).fluent, undefined);
  assert.equal(s.round.mode, 'retry', 'invalid checkTable falls back cleanly');
  assert.equal(s.round.checkTable, null);
  assert.deepEqual(s.round.newMilestones, ['firstRound']);
  assert.deepEqual(s.round.checkResult, { table: 7, passed: true, fluent: true, newlyCertified: false });
  assert.deepEqual(Object.keys(s.rewards.tablesCertified), ['7']);
  assert.deepEqual(s.rewards.tablesCertified['7'], {
    passedAt: 0,
    bestAccuracy: 100,
    bestAvgScore: 0,
    fluent: true
  });
  assert.deepEqual(s.rewards.milestones, { firstRound: 1234 });
  assert.deepEqual(s.rewards.activeDays, ['2026-12-01', '2026-12-03']);
  assert.equal(s.rewards.bestDayStreak, 0);
  assert.equal(s.rewards.roundsCompleted, 8);
  assert.equal(s.rewards.perfectRounds, 0);
  assert.equal(s.rewards.checksPassed, 3);
  assert.equal(s.rewards.bestAnswerStreak, 0);
});

test('all 14 languages contain every English localization key with non-empty text and no prose em-dashes', () => {
  const langs = Object.keys(locales);
  assert.equal(langs.length, 14);
  const enKeys = Object.keys(locales.en);
  for (const lang of langs) {
    for (const key of enKeys) {
      const value = locales[lang][key];
      assert.equal(typeof value, 'string', `missing ${lang}.${key}`);
      assert.ok(value.trim().length > 0, `empty ${lang}.${key}`);
      assert.ok(!/—/.test(value), `unexpected em-dash in ${lang}.${key}: ${value}`);
    }
  }
});
