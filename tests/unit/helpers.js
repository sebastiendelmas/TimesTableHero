/*
 * Shared helpers for the unit tests: deterministic randomness and
 * simple fakes so no test ever touches real storage or timers.
 * Copyright (C) 2026 Sebastien Delmas
 * SPDX-License-Identifier: GPL-3.0-or-later (see LICENSE)
 */
'use strict';

/**
 * Deterministic pseudo-random generator (mulberry32).
 * Based on the public-domain (CC0-1.0) algorithm by Tommy Ettinger (2017);
 * see THIRD_PARTY_NOTICES.md.
 */
function seededRng(seed) {
  let t = seed >>> 0;
  return function rng() {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** In-memory stand-in for localStorage. */
function fakeStorage(initialRaw = null) {
  const data = new Map();
  if (initialRaw != null) data.set('times_table_hero_v1', String(initialRaw));
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    dump: () => Object.fromEntries(data)
  };
}

/** Builds the card shape the scheduler returns. */
function makeCard(a, b) {
  return { a, b, key: `${a}_${b}` };
}

/** Shorthand for marking a fact as already known (mastered). */
function masterFact(state, core, a, b, mastery = 90) {
  const f = core.getFact(state, a, b);
  f.attempts = 5;
  f.mastery = mastery;
  f.fastHits = 5;
  f.dueStep = 10_000; // not due
  return f;
}

module.exports = { seededRng, fakeStorage, makeCard, masterFact };
