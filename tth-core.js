/*
 * Times Table Hero — core game logic (pure, no DOM).
 *
 * This file is shared by the app (window.TTHCore) and the unit tests
 * (module.exports), so the tested code is exactly the code that runs.
 * Anything here must stay deterministic: randomness and time are injected
 * by the caller (rng, elapsedMs, storage).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.TTHCore = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'times_table_hero_v1';
  // A missed fact is re-queued this many cards later (retrieval after feedback)
  const REVIEW_DELAY = 3;
  // Warm-up: how many known/easy facts open each round for a confident start
  const WARMUP_COUNT = 3;
  // "I'm done" practice set: default rounds per sitting (configurable in Setup)
  const SESSIONS_PER_SITTING = 3;
  // The done state resets when the last visit was longer ago than this (spacing beats cramming)
  const PRACTICE_RESET_MS = 8 * 60 * 60 * 1000;
  // Valid fact keys in "a_b" format (1..12) to block prototype pollution and junk entries
  const FACT_KEY_RE = /^(?:[1-9]|1[0-2])_(?:[1-9]|1[0-2])$/;

  function finiteNonNeg(value, fallback = 0) {
    return (typeof value === 'number' && Number.isFinite(value) && value >= 0) ? value : fallback;
  }

  function toFiniteNonNeg(value, fallback = 0) {
    const n = Number(value);
    return (Number.isFinite(n) && n >= 0) ? n : fallback;
  }

  /* =========================================================
     STATE: DEFAULTS, MIGRATION & PERSISTENCE
     ========================================================= */

  /**
   * Creates a clean default state structure.
   * Phone keyboard is strictly OFF by default; Built-in Numpad is ON by default.
   */
  function createDefaultState(defaultLocale = 'en') {
    return {
      version: 2,
      stepCount: 0,
      settings: {
        locale: defaultLocale,
        selectedTables: [2, 3, 4, 5, 6, 7, 8, 9],
        targetTime: 5,
        minSlowScore: 50,
        roundLength: 15,
        sessionsPerSitting: SESSIONS_PER_SITTING,
        autoNextRound: true,
        showHints: true,
        allowPhoneKeyboard: false,
        showNumpad: true,
        showTimerBar: true,
        soundEnabled: true,
        heatmapSelectedOnly: false,
        analyticsEnabled: true
      },
      facts: {}, // "a_b" -> { mastery, weight, attempts, fastHits, slowHits, misses, totalTime, avgTimeMs, lastSeenStep, interval, dueStep }
      session: {
        streak: 0,
        answered: 0,
        totalScore: 0,
        totalTime: 0
      },
      // Fixed-length round state (persisted so an unfinished round survives a reload)
      round: {
        total: 0,        // 0 = not started yet (uses settings.roundLength)
        answered: 0,
        correct: 0,
        totalScore: 0,
        missed: [],      // [{ a, b }] unique missed facts, offered for "practice missed"
        corrected: [],   // [{ a, b }] missed then answered correctly ("just corrected")
        queue: null,     // [{ a, b }] retry queue (null = normal adaptive pick)
        warmup: [],      // [{ a, b }] known/easy facts opening the round
        praise: null,    // { key, vars } encouragement for the summary vs. last round
        done: false,     // this round's summary shows the "you're done for this time" banner
        counted: false   // prevents double-counting when round length shrinks then grows
      },
      // Daily practice set: after a few rounds the app celebrates "I'm done"
      practice: {
        rounds: 0,        // normal rounds completed in this sitting (review rounds don't count)
        lastPlayedAt: 0   // timestamp of the last visit, used to reset the sitting
      },
      // Missed facts waiting to reappear a few cards later (retrieval after feedback)
      reviewQueue: [],
      // Previous round summary stats, used for the "vs. last round" encouragement
      lastRound: null    // { accuracy, score }
    };
  }

  /**
   * Rebuilds a valid state from persisted JSON, migrating older shapes and
   * clamping anything corrupted. Unknown locales fall back to defaultLocale
   * when a list of known locales is provided.
   */
  function loadState(storage, defaultLocale = 'en', knownLocales = null) {
    const base = createDefaultState(defaultLocale);
    try {
      const raw = storage && storage.getItem ? storage.getItem(STORAGE_KEY) : null;
      if (!raw) return base;
      const parsed = JSON.parse(raw);

      if (parsed && typeof parsed === 'object') {
        base.stepCount = Math.max(0, Math.round(finiteNonNeg(parsed.stepCount, 0)));

        if (parsed.settings && typeof parsed.settings === 'object') {
          const s = parsed.settings;
          if (typeof s.locale === 'string' && (!knownLocales || knownLocales.indexOf(s.locale) >= 0)) {
            base.settings.locale = s.locale;
          }
          if (Array.isArray(s.selectedTables)) {
            base.settings.selectedTables = [...new Set(
              s.selectedTables
                .map(Number)
                .filter(n => Number.isInteger(n) && n >= 1 && n <= 12)
            )];
          }
          if (typeof s.targetTime === 'number' && Number.isFinite(s.targetTime)) {
            base.settings.targetTime = Math.min(15, Math.max(2, Math.round(s.targetTime)));
          }
          if (typeof s.minSlowScore === 'number' && Number.isFinite(s.minSlowScore)) {
            base.settings.minSlowScore = Math.min(95, Math.max(10, Math.round(s.minSlowScore)));
          }
          if ([10, 15, 20, 30].includes(Number(s.roundLength))) {
            base.settings.roundLength = Number(s.roundLength);
          }
          if ([1, 2, 3, 5, 10].includes(Number(s.sessionsPerSitting))) {
            base.settings.sessionsPerSitting = Number(s.sessionsPerSitting);
          }
          if (typeof s.autoNextRound === 'boolean') base.settings.autoNextRound = s.autoNextRound;
          if (typeof s.showHints === 'boolean') base.settings.showHints = s.showHints;
          if (typeof s.showTimerBar === 'boolean') base.settings.showTimerBar = s.showTimerBar;
          if (typeof s.soundEnabled === 'boolean') base.settings.soundEnabled = s.soundEnabled;
          if (typeof s.heatmapSelectedOnly === 'boolean') base.settings.heatmapSelectedOnly = s.heatmapSelectedOnly;
          if (typeof s.analyticsEnabled === 'boolean') base.settings.analyticsEnabled = s.analyticsEnabled;

          // Graceful migration: if upgrading from v1 without allowPhoneKeyboard, enforce safe default (OFF + Numpad ON)
          if (typeof s.allowPhoneKeyboard === 'boolean') {
            base.settings.allowPhoneKeyboard = s.allowPhoneKeyboard;
            if (typeof s.showNumpad === 'boolean') {
              base.settings.showNumpad = s.showNumpad;
            }
          } else {
            base.settings.allowPhoneKeyboard = false;
            base.settings.showNumpad = true;
          }
        }

        if (parsed.facts && typeof parsed.facts === 'object') {
          for (const key of Object.keys(parsed.facts)) {
            if (!FACT_KEY_RE.test(key)) continue;
            const f = parsed.facts[key];
            if (!f || typeof f !== 'object') continue;
            const attempts = Math.round(toFiniteNonNeg(f.attempts, 0));
            const totalTime = toFiniteNonNeg(f.totalTime, 0);
            const rawMastery = toFiniteNonNeg(f.mastery, 0);
            const rawWeight = toFiniteNonNeg(f.weight, 10);
            const rawLastSeen = (typeof f.lastSeenStep === 'number' && Number.isFinite(f.lastSeenStep))
              ? Math.round(f.lastSeenStep)
              : -1;
            base.facts[key] = {
              mastery: Math.min(100, Math.max(0, rawMastery)),
              weight: Math.min(100, Math.max(1, rawWeight || 10)),
              attempts,
              fastHits: Math.round(toFiniteNonNeg(f.fastHits, 0)),
              slowHits: Math.round(toFiniteNonNeg(f.slowHits, 0)),
              misses: Math.round(toFiniteNonNeg(f.misses, 0)),
              totalTime,
              avgTimeMs: (typeof f.avgTimeMs === 'number' && Number.isFinite(f.avgTimeMs) && f.avgTimeMs >= 0)
                ? f.avgTimeMs
                : (attempts > 0 ? Math.round((totalTime / attempts) * 1000) : 0),
              lastSeenStep: Math.max(-1, rawLastSeen),
              interval: Math.round(finiteNonNeg(f.interval, 0)),
              dueStep: Math.round(finiteNonNeg(f.dueStep, 0))
            };
          }
        }

        if (parsed.session && typeof parsed.session === 'object') {
          base.session.streak = Math.round(toFiniteNonNeg(parsed.session.streak, 0));
          base.session.answered = Math.round(toFiniteNonNeg(parsed.session.answered, 0));
          base.session.totalScore = toFiniteNonNeg(parsed.session.totalScore, 0);
          base.session.totalTime = toFiniteNonNeg(parsed.session.totalTime, 0);
        }

        if (parsed.round && typeof parsed.round === 'object') {
          const r = parsed.round;
          const PRAISE_KEYS = ['praiseFirst', 'praiseUp', 'praiseSame', 'praiseDown'];
          const PRAISE_VAR_KEYS = ['accuracy', 'prevAccuracy'];
          const toFact = (m) => (m && Number.isInteger(m.a) && Number.isInteger(m.b)
            && m.a >= 1 && m.a <= 12 && m.b >= 1 && m.b <= 12
            ? { a: m.a, b: m.b }
            : null);
          base.round.total = Math.round(toFiniteNonNeg(r.total, 0));
          base.round.answered = Math.round(toFiniteNonNeg(r.answered, 0));
          base.round.correct = Math.round(toFiniteNonNeg(r.correct, 0));
          base.round.totalScore = toFiniteNonNeg(r.totalScore, 0);
          if (Array.isArray(r.missed)) {
            base.round.missed = r.missed.map(toFact).filter(Boolean);
          }
          if (Array.isArray(r.queue)) {
            base.round.queue = r.queue.map(toFact).filter(Boolean);
          }
          if (Array.isArray(r.warmup)) {
            base.round.warmup = r.warmup.map(toFact).filter(Boolean);
          }
          if (Array.isArray(r.corrected)) {
            base.round.corrected = r.corrected.map(toFact).filter(Boolean);
          }
          if (r.praise && typeof r.praise === 'object' && PRAISE_KEYS.indexOf(r.praise.key) >= 0) {
            const praiseVars = {};
            if (r.praise.vars && typeof r.praise.vars === 'object') {
              for (const name of PRAISE_VAR_KEYS) {
                if (Object.prototype.hasOwnProperty.call(r.praise.vars, name)) {
                  praiseVars[name] = toFiniteNonNeg(r.praise.vars[name], 0);
                }
              }
            }
            base.round.praise = { key: r.praise.key, vars: praiseVars };
          }
          if (typeof r.done === 'boolean') base.round.done = r.done;
          if (typeof r.counted === 'boolean') base.round.counted = r.counted;
        }

        if (parsed.practice && typeof parsed.practice === 'object') {
          const p = parsed.practice;
          base.practice = {
            rounds: Math.round(toFiniteNonNeg(p.rounds, 0)),
            lastPlayedAt: Math.round(toFiniteNonNeg(p.lastPlayedAt, 0))
          };
        }

        if (parsed.lastRound && typeof parsed.lastRound === 'object') {
          base.lastRound = {
            accuracy: Math.min(100, Math.max(0, toFiniteNonNeg(parsed.lastRound.accuracy, 0))),
            score: Math.min(100, Math.max(0, toFiniteNonNeg(parsed.lastRound.score, 0)))
          };
        }

        if (Array.isArray(parsed.reviewQueue)) {
          base.reviewQueue = parsed.reviewQueue
            .map(item => (item && Number.isInteger(item.a) && Number.isInteger(item.b)
              && item.a >= 1 && item.a <= 12 && item.b >= 1 && item.b <= 12
              ? { a: item.a, b: item.b, wait: Math.round(toFiniteNonNeg(item.wait, 0)) }
              : null))
            .filter(Boolean);
        }
      }
    } catch (err) {
      // Ignore corrupted storage and fall back to fresh state
    }
    return base;
  }

  /**
   * Persists state to the given storage safely.
   */
  function saveState(storage, state) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Ignore private browsing quota errors
    }
  }

  /** Converts Arabic-Indic and Eastern Arabic-Indic digits to ASCII. */
  function normalizeDigits(value) {
    return String(value).replace(/[٠-٩۰-۹०-९]/g, digit => {
      const code = digit.codePointAt(0);
      const zero = code >= 0x0966 ? 0x0966 : code >= 0x06f0 ? 0x06f0 : 0x0660;
      return String(code - zero);
    });
  }

  /* =========================================================
     FACTS & SPACED REPETITION SCHEDULING
     ========================================================= */

  function getFactKey(a, b) {
    return `${a}_${b}`;
  }

  function getFact(state, a, b) {
    const key = getFactKey(a, b);
    if (!state.facts[key]) {
      state.facts[key] = {
        mastery: 0,
        weight: 10,
        attempts: 0,
        fastHits: 0,
        slowHits: 0,
        misses: 0,
        totalTime: 0,
        avgTimeMs: 0,
        lastSeenStep: -1,
        interval: 0,
        dueStep: 0
      };
    }
    return state.facts[key];
  }

  function getActivePool(state) {
    const pool = [];
    const tables = [...state.settings.selectedTables].sort((x, y) => x - y);
    for (const a of tables) {
      for (let b = 1; b <= 12; b++) {
        pool.push({ a, b, key: getFactKey(a, b) });
      }
    }
    return pool;
  }

  /**
   * Picks warm-up facts for an easy, confident round start:
   * known facts first, then the gentlest unseen facts for brand-new learners.
   */
  function pickWarmupFacts(state, count = WARMUP_COUNT) {
    const pool = getActivePool(state);
    const picked = [];
    const used = new Set();
    const take = (item) => {
      if (!item || used.has(item.key) || picked.length >= count) return;
      used.add(item.key);
      picked.push({ a: item.a, b: item.b });
    };

    const known = pool
      .filter(item => {
        const f = getFact(state, item.a, item.b);
        return f.attempts > 0 && f.mastery >= 80;
      })
      .sort((x, y) => (getFact(state, y.a, y.b).mastery - getFact(state, x.a, x.b).mastery) || (x.a * x.b - y.a * y.b));
    known.forEach(take);

    if (picked.length < count) {
      const easy = pool
        .filter(item => getFact(state, item.a, item.b).attempts === 0)
        .sort((x, y) => x.a * x.b - y.a * y.b);
      easy.forEach(take);
    }
    return picked;
  }

  /**
   * Picks the fact that closes the round: a "just corrected" one if any,
   * otherwise a known fact (with a gentle fallback), so the round ends on a success.
   */
  function pickClosingFact(state, lastCardKey) {
    const pool = getActivePool(state);
    if (pool.length === 0) return null;

    const best = (items) => {
      const ordered = [...items].sort((x, y) => {
        const fx = getFact(state, x.a, x.b);
        const fy = getFact(state, y.a, y.b);
        const lastX = getFactKey(x.a, x.b) === lastCardKey ? 1 : 0;
        const lastY = getFactKey(y.a, y.b) === lastCardKey ? 1 : 0;
        return (lastX - lastY) || (fy.mastery - fx.mastery) || (x.a * x.b - y.a * y.b);
      });
      return ordered[0] || null;
    };

    const corrected = pool.filter(item =>
      state.round.corrected.some(m => getFactKey(m.a, m.b) === item.key));
    const closing = best(corrected)
      || best(pool.filter(item => {
        const f = getFact(state, item.a, item.b);
        return f.attempts > 0 && f.mastery >= 80;
      }))
      || best(pool);
    return closing ? { a: closing.a, b: closing.b, key: closing.key } : null;
  }

  /**
   * Draws the next card from the "practice missed" queue (fixed retry round).
   */
  function pickFromRetryQueue(state, lastCardKey, rng) {
    const queue = state.round.queue;
    let idx = Math.floor(rng() * queue.length);
    if (queue.length > 1 && getFactKey(queue[idx].a, queue[idx].b) === lastCardKey) {
      idx = (idx + 1) % queue.length;
    }
    const [item] = queue.splice(idx, 1);
    return { a: item.a, b: item.b, key: getFactKey(item.a, item.b) };
  }

  /**
   * Drops warm-up entries whose table is no longer selected.
   */
  function pruneWarmup(state) {
    if (!state.round || !Array.isArray(state.round.warmup)) return;
    const selectedSet = new Set(state.settings.selectedTables);
    state.round.warmup = state.round.warmup.filter(item => selectedSet.has(item.a));
  }

  /**
   * Selects the next card: retry queue → warm-up → closing fact → due review
   * card → Anki-style due-step scheduling with mastery-weighted sampling.
   * `rng` is injected so tests can control randomness.
   */
  function pickNextCard(state, lastCardKey, rng = Math.random) {
    // No tables selected → no card at all (the UI shows its empty state),
    // even when warm-up or re-ask queues still hold commitments
    const pool = getActivePool(state);
    if (pool.length === 0) return null;

    // Retry round: serve only the queued missed facts
    if (state.round.queue && state.round.queue.length > 0) {
      return pickFromRetryQueue(state, lastCardKey, rng);
    }

    // Retrieval after feedback: the countdown ticks on every card, so a missed
    // fact is re-asked a few cards later no matter where the miss happened
    for (const item of state.reviewQueue) {
      item.wait = Math.max(0, item.wait - 1);
    }

    // Warm-up: known (or easy) facts open the round with a confident start.
    // The queue is only consumed when the fact is answered, so re-renders never skip one.
    if (state.round.warmup && state.round.warmup.length > 0) {
      const warmItem = state.round.warmup[0];
      return { a: warmItem.a, b: warmItem.b, key: getFactKey(warmItem.a, warmItem.b) };
    }

    // Positive cool-down: the closing card is a known or just-corrected fact,
    // so the round finishes on a success
    const remaining = state.round.total - state.round.answered;
    if (remaining === 1) {
      const closing = pickClosingFact(state, lastCardKey);
      if (closing) return closing;
    }

    // Serve the due review card once its countdown is up
    const reviewIdx = state.reviewQueue.findIndex(item =>
      item.wait <= 0 && getFactKey(item.a, item.b) !== lastCardKey);
    if (reviewIdx >= 0) {
      const [reviewItem] = state.reviewQueue.splice(reviewIdx, 1);
      return { a: reviewItem.a, b: reviewItem.b, key: getFactKey(reviewItem.a, reviewItem.b) };
    }

    if (pool.length === 1) return pool[0];

    const candidates = pool.filter(item => item.key !== lastCardKey);
    const step = state.stepCount;
    let totalPriority = 0;

    const weighted = candidates.map(item => {
      const f = getFact(state, item.a, item.b);
      const stepsSinceSeen = f.lastSeenStep < 0 ? 10 : Math.max(0, step - f.lastSeenStep);
      let priority = f.weight;

      if (f.attempts === 0) {
        // Unseen facts: steady introduction without drowning out missed cards
        priority = 11;
      } else {
        // Due-card boost (Anki-style)
        if (step >= f.dueStep) {
          const overdue = Math.min(20, step - f.dueStep);
          priority = Math.max(priority, 10) + overdue * 2.5;
          // Extra boost for missed or low-mastery due facts
          if (f.mastery < 40) priority += 22;
          else if (f.mastery < 75) priority += 8;
        } else {
          // Not due yet: heavily suppress mastered facts so they rarely interrupt learning
          if (f.mastery >= 80) {
            priority = 0.25;
          } else if (f.mastery >= 50) {
            priority = Math.max(0.8, priority * 0.2);
          } else {
            priority = Math.max(2, priority * 0.45);
          }
        }

        // Gentle recency cooldown for recently seen cards (unless very weak & due)
        if (stepsSinceSeen <= 1 && f.mastery >= 40) {
          priority *= 0.25;
        }
      }

      priority = Math.max(0.1, priority);
      totalPriority += priority;
      return { item, priority };
    });

    let r = rng() * totalPriority;
    for (const entry of weighted) {
      r -= entry.priority;
      if (r <= 0) return entry.item;
    }
    return weighted[weighted.length - 1].item;
  }

  /* =========================================================
     ANSWER SCORING, MASTERY & ROUND BOOKKEEPING
     ========================================================= */

  /**
   * Records an answer: updates fact stats (mastery, weight, Anki interval),
   * session and round counters, the warm-up queue, the "missed facts" list and
   * the retrieval queue for missed facts. Returns a UI-facing description of
   * the feedback to show. `elapsedMs` is raw response time in milliseconds.
   */
  function recordAnswer(state, card, userAnswer, elapsedMs, settings, now = Date.now()) {
    const key = card.key || getFactKey(card.a, card.b);
    const elapsedSec = Math.max(100, Math.round(elapsedMs)) / 1000;
    const correctAnswer = card.a * card.b;
    const fact = getFact(state, card.a, card.b);
    const target = settings.targetTime;

    state.stepCount += 1;
    fact.attempts += 1;
    fact.totalTime += elapsedSec;
    fact.avgTimeMs = Math.round((fact.totalTime / fact.attempts) * 1000);
    fact.lastSeenStep = state.stepCount;

    state.session.answered += 1;
    state.session.totalTime += elapsedSec;
    state.round.answered += 1;

    const result = { correctAnswer, userAnswer, elapsedSec, score: 0, kind: 'wrong' };

    if (userAnswer === correctAnswer) {
      state.session.streak += 1;
      if (elapsedSec <= target) {
        // 100% FAST SUCCESS
        result.kind = 'fast';
        result.score = 100;
        fact.fastHits += 1;
        fact.mastery = Math.min(100, fact.mastery + 28);
        fact.weight = Math.max(1, fact.weight * 0.45);
        // Expand Anki interval on fast mastery
        fact.interval = fact.interval <= 0 ? 4 : Math.min(60, Math.round(fact.interval * 2.1 + 2));
        fact.dueStep = state.stepCount + fact.interval;
      } else {
        // SEMI-FAIL (CORRECT BUT SLOW)
        // Linearly decay from 100% at targetTime down to minSlowScore% at 3 * targetTime
        result.kind = 'slow';
        const minScore = settings.minSlowScore;
        const decayRatio = Math.min(1, (elapsedSec - target) / (target * 2));
        const rawScore = 100 - decayRatio * (100 - minScore);
        const score = Math.max(minScore, Math.min(99, Math.round(rawScore)));
        result.score = score;

        fact.slowHits += 1;
        const ratioAboveMin = (score - minScore) / Math.max(1, 100 - minScore);
        const partialGain = Math.max(2, Math.round(2 + ratioAboveMin * 12));
        if (fact.mastery < 65) {
          fact.mastery = Math.min(65, fact.mastery + partialGain);
        } else {
          fact.mastery = Math.max(55, fact.mastery - Math.round((1 - score / 100) * 14));
        }
        fact.weight = Math.min(26, Math.max(9, fact.weight * 1.18));
        // Keep interval short so slow facts return soon for fluency
        fact.interval = Math.max(2, Math.min(5, Math.round(2 + ratioAboveMin * 3)));
        fact.dueStep = state.stepCount + fact.interval;
      }
      state.session.totalScore += result.score;
      state.round.correct += 1;
      state.round.totalScore += result.score;
    } else {
      // INCORRECT (0%)
      result.kind = 'wrong';
      fact.misses += 1;
      fact.mastery = Math.max(0, fact.mastery - 30);
      fact.weight = Math.min(45, Math.max(20, fact.weight * 1.8 + 10));
      fact.interval = 2;
      fact.dueStep = state.stepCount + 2;
      state.session.streak = 0;

      // Track the missed fact for the round summary and "practice missed" retry
      const alreadyMissed = state.round.missed.some(m => getFactKey(m.a, m.b) === key);
      if (!alreadyMissed) {
        state.round.missed.push({ a: card.a, b: card.b });
      }

      // Re-queue the missed fact a few cards later (retrieval after feedback)
      const pendingReview = state.reviewQueue.find(item => getFactKey(item.a, item.b) === key);
      if (pendingReview) {
        pendingReview.wait = REVIEW_DELAY;
      } else {
        state.reviewQueue.push({ a: card.a, b: card.b, wait: REVIEW_DELAY });
      }
    }

    // A served warm-up fact is done once answered
    if (state.round.warmup && state.round.warmup.length > 0) {
      state.round.warmup = state.round.warmup.filter(item => getFactKey(item.a, item.b) !== key);
    }

    // Track "just corrected" facts (missed earlier this round) for the round closer
    if (userAnswer === correctAnswer
      && state.round.missed.some(m => getFactKey(m.a, m.b) === key)
      && !state.round.corrected.some(m => getFactKey(m.a, m.b) === key)) {
      state.round.corrected.push({ a: card.a, b: card.b });
    }

    // Practice-set bookkeeping runs before counting so the very first round
    // after a long break starts a fresh sitting. Review rounds are short
    // detours and never count.
    countCompletedRound(state, now);

    return result;
  }

  /**
   * Counts a completed normal round toward the sitting exactly once, even if
   * the learner later increases roundLength and finishes the same round again.
   */
  function countCompletedRound(state, now = Date.now()) {
    if (state.round.queue || state.round.counted || !isRoundComplete(state)) return false;
    touchPractice(state, now);
    state.practice.rounds += 1;
    state.round.counted = true;
    return true;
  }

  /* =========================================================
     FIXED-LENGTH ROUNDS: PROGRESS, SUMMARY & ENCOURAGEMENT
     ========================================================= */

  function isRoundComplete(state) {
    return state.round.total > 0 && state.round.answered >= state.round.total;
  }

  /** Progress numbers for the round bar (label rendering is up to the UI). */
  function roundProgress(state) {
    const total = state.round.total || state.settings.roundLength;
    const answered = Math.min(state.round.answered, total);
    return {
      total,
      answered,
      current: Math.min(answered + 1, total),
      pct: total > 0 ? Math.round((answered / total) * 100) : 0,
      isClosing: state.round.total > 0 && answered >= state.round.total - 1
    };
  }

  /** Summary numbers shown on the end-of-round screen. */
  function roundSummaryStats(state) {
    const round = state.round;
    const answered = round.answered;
    return {
      answered,
      correct: round.correct,
      missedCount: round.missed.length,
      avgScore: answered > 0 ? Math.round(round.totalScore / answered) : 0,
      accuracy: answered > 0 ? Math.round((round.correct / answered) * 100) : 0
    };
  }

  /** Encouragement for the summary, comparing against the previous round. */
  function buildPraise(prevLastRound, accuracy) {    if (!prevLastRound || typeof prevLastRound.accuracy !== 'number') {
      return { key: 'praiseFirst', vars: {} };
    }
    if (accuracy > prevLastRound.accuracy) {
      return { key: 'praiseUp', vars: { accuracy, prevAccuracy: prevLastRound.accuracy } };
    }
    if (accuracy === prevLastRound.accuracy) {
      return { key: 'praiseSame', vars: { accuracy } };
    }
    return { key: 'praiseDown', vars: { accuracy, prevAccuracy: prevLastRound.accuracy } };
  }

  /**
   * Stamps a visit and resets the practice set when the last one was long ago,
   * so "you're done for this time" only ever covers a single sitting.
   */
  function touchPractice(state, now) {
    const p = state.practice;
    if (p.lastPlayedAt > 0 && now - p.lastPlayedAt > PRACTICE_RESET_MS) {
      p.rounds = 0;
      state.round.done = false; // a done screen from the previous sitting must not linger
    }
    p.lastPlayedAt = now;
    return p;
  }

  /** True once the learner has finished a full practice set for this sitting. */
  function isPracticeDone(state) {
    const limit = state.settings.sessionsPerSitting || SESSIONS_PER_SITTING;
    return limit > 0 && state.practice.rounds >= limit;
  }

  /**
   * Starts a fresh fixed-length round on `state`.
   * Pass missed facts to replay only those questions (retry round).
   */
  function startRound(state, retryFacts = null, warmupCount = WARMUP_COUNT) {
    const queue = (Array.isArray(retryFacts) && retryFacts.length > 0)
      ? retryFacts.map(item => ({ a: item.a, b: item.b }))
      : null;

    state.round = {
      total: queue ? queue.length : state.settings.roundLength,
      answered: 0,
      correct: 0,
      totalScore: 0,
      missed: [],
      corrected: [],
      queue,
      // Warm-up facts open normal rounds with an easy, confident start
      warmup: queue ? [] : pickWarmupFacts(state, warmupCount),
      praise: null,
      done: false,
      counted: false
    };
    return state.round;
  }

  /* =========================================================
     STRATEGY HINTS (shown after a wrong answer)
     ========================================================= */

  /**
   * Picks the friendliest mental-math strategy for a multiplication fact.
   * Returns a translation key plus the variables its template needs.
   */
  function getStrategyHint(a, b) {
    const answer = a * b;
    const other = (digit) => (a === digit ? b : a);
    const vars = (n) => ({ n, answer, ten: n * 10, two: n * 2, five: n * 5 });

    if (a === 1 || b === 1) return { key: 'hint1', vars: vars(other(1)) };
    if (a === 9 || b === 9) return { key: 'hint9', vars: vars(other(9)) };
    if (a === 5 || b === 5) return { key: 'hint5', vars: vars(other(5)) };
    if (a === 2 || b === 2) return { key: 'hint2', vars: vars(other(2)) };
    if (a === 10 || b === 10) return { key: 'hint10', vars: vars(other(10)) };
    if ((a === 11 || b === 11) && Math.min(a, b) <= 9) return { key: 'hint11', vars: vars(other(11)) };
    if (a === 4 || b === 4) return { key: 'hint4', vars: vars(other(4)) };
    if (a === 3 || b === 3) return { key: 'hint3', vars: vars(other(3)) };
    if (answer === 56) return { key: 'hint78', vars: vars(7) };
    if (a === 6 || b === 6) return { key: 'hint6', vars: vars(other(6)) };
    if (a === 8 || b === 8) return { key: 'hint8', vars: vars(other(8)) };
    if (a === 7 || b === 7) return { key: 'hint7', vars: vars(other(7)) };
    return { key: 'hintArray', vars: { rows: Math.max(a, b), cols: Math.min(a, b), answer } };
  }

  /**
   * Builds a skip-count list up to the product (visual array / counting aid).
   */
  function getSkipCount(a, b) {
    const step = Math.min(a, b);
    const count = Math.max(a, b);
    const parts = [];
    for (let i = 1; i <= count; i++) parts.push(step * i);
    return parts.join(', ');
  }

  return {
    STORAGE_KEY,
    REVIEW_DELAY,
    WARMUP_COUNT,
    SESSIONS_PER_SITTING,
    PRACTICE_RESET_MS,
    createDefaultState,
    loadState,
    saveState,
    normalizeDigits,
    getFactKey,
    getFact,
    getActivePool,
    pickWarmupFacts,
    pruneWarmup,
    pickClosingFact,
    pickNextCard,
    recordAnswer,
    isRoundComplete,
    countCompletedRound,
    roundProgress,
    roundSummaryStats,
    buildPraise,
    touchPractice,
    isPracticeDone,
    startRound,
    getStrategyHint,
    getSkipCount
  };
});
