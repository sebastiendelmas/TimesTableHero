/*
 * Unit tests: strategy-hint selection and skip-count aids.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../tth-core.js');

test('each fact family gets its matching strategy', () => {
  const cases = [
    [[1, 1], 'hint1'], [[1, 7], 'hint1'], [[9, 1], 'hint1'],
    [[4, 9], 'hint9'], [[9, 4], 'hint9'], [[9, 9], 'hint9'],
    [[5, 8], 'hint5'], [[8, 5], 'hint5'],
    [[2, 6], 'hint2'], [[6, 2], 'hint2'],
    [[10, 7], 'hint10'], [[7, 10], 'hint10'],
    [[11, 7], 'hint11'], [[7, 11], 'hint11'],
    [[4, 12], 'hint4'], [[12, 4], 'hint4'],
    [[3, 12], 'hint3'], [[12, 3], 'hint3'],
    [[7, 8], 'hint78'], [[8, 7], 'hint78'],
    [[6, 7], 'hint6'], [[7, 6], 'hint6'],
    [[8, 12], 'hint8'], [[12, 8], 'hint8'],
    [[7, 12], 'hint7'], [[12, 7], 'hint7'],
    [[12, 12], 'hintArray'], [[11, 11], 'hintArray']
  ];
  for (const [[a, b], key] of cases) {
    assert.equal(core.getStrategyHint(a, b).key, key, `${a}×${b} should use ${key}`);
  }
});

test('the 9s trick beats other strategies for 9-facts and passes the right numbers', () => {
  const hint = core.getStrategyHint(4, 9);
  assert.equal(hint.key, 'hint9');
  assert.deepEqual(hint.vars, { n: 4, answer: 36, ten: 40, two: 8, five: 20 });
});

test('decomposition hints carry the numbers they need', () => {
  assert.deepEqual(core.getStrategyHint(8, 12).vars, { n: 12, answer: 96, ten: 120, two: 24, five: 60 });
  assert.deepEqual(core.getStrategyHint(7, 12).vars, { n: 12, answer: 84, ten: 120, two: 24, five: 60 });
  assert.deepEqual(core.getStrategyHint(12, 12).vars, { rows: 12, cols: 12, answer: 144 });
});

test('skip counts list every step up to the product', () => {
  assert.equal(core.getSkipCount(3, 4), '3, 6, 9, 12');
  assert.equal(core.getSkipCount(4, 3), '3, 6, 9, 12'); // counting goes by the smaller factor
  assert.equal(core.getSkipCount(2, 1), '1, 2');
  const twelve = core.getSkipCount(12, 12).split(', ');
  assert.equal(twelve.length, 12);
  assert.equal(twelve[11], '144');
});
