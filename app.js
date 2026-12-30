/* =========================================================
   TIMES TABLE HERO: CORE APPLICATION LOGIC (ZERO CDN)
   Copyright (C) 2026 Sebastien Delmas
   SPDX-License-Identifier: GPL-3.0-or-later (see LICENSE)
   UI SVG icons in createSvgIcon() include paths from Feather Icons (MIT)
   and Lucide Icons (ISC); see THIRD_PARTY_NOTICES.md.
   ========================================================= */
(() => {
  'use strict';

  // Pure game logic and translations live in tth-core.js and locales.js
  const core = window.TTHCore;
  const LOCALES = window.TTHLocales;
  const reducedMotionQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  /** Creates a clean default state structure. */
  function createDefaultState() {
    return core.createDefaultState(detectBrowserLocale());
  }

  let activeLocale = 'en';

  function hasLocale(code) {
    return typeof code === 'string' && Object.prototype.hasOwnProperty.call(LOCALES, code);
  }

  function detectBrowserLocale() {
    const preferred = (navigator.languages && navigator.languages.length
      ? navigator.languages
      : [navigator.language || 'en']);
    for (const language of preferred) {
      const code = String(language).toLowerCase().split('-')[0];
      if (hasLocale(code)) return code;
    }
    return 'en';
  }

  function t(key, vars = {}) {
    const activeTable = hasLocale(activeLocale) ? LOCALES[activeLocale] : null;
    let text = (activeTable && Object.prototype.hasOwnProperty.call(activeTable, key) && activeTable[key])
      || (Object.prototype.hasOwnProperty.call(LOCALES.en, key) && LOCALES.en[key])
      || key;
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
    return text;
  }

  function makeSkipCountEl(className, n, skip) {
    const el = document.createElement('div');
    el.className = className;
    el.setAttribute('dir', 'auto');
    const activeTable = hasLocale(activeLocale) ? LOCALES[activeLocale] : null;
    const rawTemplate = (activeTable && Object.prototype.hasOwnProperty.call(activeTable, 'hintSkip') && activeTable.hintSkip)
      || LOCALES.en.hintSkip
      || 'Count by {n}s: {skip}';
    const withStep = rawTemplate.replaceAll('{n}', String(n));
    const idx = withStep.indexOf('{skip}');
    if (idx === -1) {
      el.textContent = withStep;
      return el;
    }
    const before = withStep.slice(0, idx);
    const after = withStep.slice(idx + '{skip}'.length);
    if (before) el.append(document.createTextNode(before));
    el.append(makeFormulaSpan(skip));
    if (after) el.append(document.createTextNode(after));
    return el;
  }

  function normalizeDigits(value) {
    return core.normalizeDigits(value);
  }

  function makeFormulaSpan(text) {
    const span = document.createElement('span');
    span.className = 'math-formula';
    span.dir = 'ltr';
    span.textContent = text;
    return span;
  }

  function applyTranslations() {
    document.documentElement.lang = activeLocale;
    document.documentElement.dir = activeLocale === 'ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach(el => {
      el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(el => {
      el.setAttribute('aria-label', t(el.dataset.i18nAria));
    });
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
      el.title = t(el.dataset.i18nTitle);
    });
    const languageSelect = document.getElementById('language-select');
    if (languageSelect) {
      languageSelect.value = activeLocale;
      languageSelect.setAttribute('aria-label', t('language'));
    }
    document.title = t('pageTitle');
    if (milestonesDetailsSummary) {
      milestonesDetailsSummary.textContent = t('viewAllMilestones', { total: core.MILESTONE_IDS.length });
    }
    updateFooterLinks();
    renderReturnTablesUI();
  }

  function loadState() {
    return core.loadState(localStorage, detectBrowserLocale(), Object.keys(LOCALES));
  }

  function saveState() {
    core.saveState(localStorage, state);
  }

  // Runtime State
  let state = loadState();
  activeLocale = state.settings.locale || detectBrowserLocale();

  function setFocusedTables(parsed) {
    if (!Array.isArray(parsed) || parsed.length === 0) return false;
    const currentSorted = [...new Set(state.settings.selectedTables)].sort((a, b) => a - b);
    const sameAsCurrent = currentSorted.length === parsed.length
      && currentSorted.every((v, i) => v === parsed[i]);
    if (!sameAsCurrent) {
      const returnSorted = Array.isArray(state.returnTables) ? state.returnTables : null;
      const matchesReturn = returnSorted && returnSorted.length === parsed.length
        && returnSorted.every((v, i) => v === parsed[i]);
      if (matchesReturn) {
        state.returnTables = null;
      } else if (!returnSorted && currentSorted.length > 0) {
        state.returnTables = currentSorted;
      }
    }
    const isNormalInProgress = Boolean(
      state.round
      && state.round.mode === 'normal'
      && state.round.total > 0
      && !core.isRoundComplete(state)
    );
    const shouldStartNew = !sameAsCurrent || !isNormalInProgress;
    state.settings.selectedTables = [...parsed];
    if (shouldStartNew) {
      state.round.total = 0;
    }
    return shouldStartNew;
  }

  function applyUrlLaunchParams() {
    let params;
    try {
      params = new URLSearchParams(window.location.search);
    } catch (_) {
      return;
    }
    let changed = false;

    const rawLang = params.get('lang');
    if (rawLang) {
      const code = rawLang.trim().toLowerCase();
      if (hasLocale(code)) {
        state.settings.locale = code;
        activeLocale = code;
        changed = true;
      }
    }

    const rawTables = params.get('tables');
    if (rawTables) {
      const seen = new Set();
      rawTables.split(',').forEach(part => {
        const n = Number.parseInt(part.trim(), 10);
        if (Number.isInteger(n) && n >= 1 && n <= 12) {
          seen.add(n);
        }
      });
      const parsed = [...seen].sort((a, b) => a - b);
      if (parsed.length > 0) {
        setFocusedTables(parsed);
        changed = true;
      }
    }

    if (changed) {
      saveState();
      try {
        window.history.replaceState(null, '', window.location.pathname + window.location.hash);
      } catch (_) {}
    }
  }

  let currentCard = null;       // { a, b, key }
  let lastCardKey = null;       // Avoid immediate repeat unless pool has 1 card
  let currentAnswer = '';       // Source of truth for typed digits (max 3 chars)
  let cardStartTime = 0;        // performance.now()
  let awaitingNext = false;     // Waiting for user Next/Enter after a wrong answer
  let isPausedFeedback = false; // Brief auto-advance feedback after correct answer
  let autoAdvanceTimer = null;  // Timeout handle for auto-advancing correct answers
  let timerRafId = null;        // requestAnimationFrame handle for live timer bar
  let timerIntervalId = null;   // Fallback discrete timer handle for reduced motion
  let audioCtx = null;          // Lazy-initialized Web Audio API context
  let lastFeedback = null;      // { result, userAnswer } of the last answer, for language re-renders

  // Dynamic Answer Controls (only one exists in DOM at a time)
  let answerDisplayEl = null;   // Non-focusable <div> when Phone Keyboard is OFF
  let clearInlineBtnEl = null;  // Small clear button inside answer display
  let answerInputEl = null;     // Real <input> ONLY when Phone Keyboard is ON

  // Expose interaction state so sw-register.js never reloads mid-answer or mid-hint
  window.TTHApp = {
    isMidInteraction: () => Boolean(currentAnswer !== '' || awaitingNext || isPausedFeedback)
  };

  function emitIdleIfReady() {
    if (!window.TTHApp.isMidInteraction()) {
      window.dispatchEvent(new CustomEvent('tth:idle'));
    }
  }

  // Static DOM References
  const navBtns = document.querySelectorAll('.nav-btn[data-view]');
  const views = {
    practice: document.getElementById('view-practice'),
    learn: document.getElementById('view-learn'),
    grid: document.getElementById('view-grid'),
    settings: document.getElementById('view-settings')
  };

  const learnTablePicker = document.getElementById('learn-table-picker');
  const learnHintBox = document.getElementById('learn-hint-box');
  const learnFactsGrid = document.getElementById('learn-facts-grid');
  const btnLearnPracticeTable = document.getElementById('btn-learn-practice-table');
  const learnChartLink = document.getElementById('learn-chart-link');
  const learnGuideLink = document.getElementById('learn-guide-link');
  let learnTable = 7;
  let learnFactor = 8;

  const hudStreak = document.getElementById('hud-streak');
  const hudScore = document.getElementById('hud-score');
  const hudTime = document.getElementById('hud-time');
  const hudMastery = document.getElementById('hud-mastery');
  const asideTables = document.getElementById('aside-tables');
  const btnAsideTables = document.getElementById('btn-aside-tables');
  const asideProgress = document.getElementById('aside-progress');
  const asideMissed = document.getElementById('aside-missed');
  const asideReturnRow = document.getElementById('aside-return-row');
  const btnAsideReturnTables = document.getElementById('btn-aside-return-tables');
  const emptyTablesState = document.getElementById('empty-tables-state');
  const btnEmptyOpenSetup = document.getElementById('btn-empty-open-setup');

  const timerTrack = document.getElementById('timer-track');
  const timerFill = document.getElementById('timer-fill');
  const activeTablesLabel = document.getElementById('active-tables-label');
  const factStatusBadge = document.getElementById('fact-status-badge');
  const mathPrompt = document.getElementById('math-prompt');
  const answerForm = document.getElementById('answer-form');
  const answerSlot = document.getElementById('answer-slot');
  const submitBtn = document.getElementById('submit-btn');
  const feedbackBanner = document.getElementById('feedback-banner');
  const feedbackTipSlot = document.getElementById('feedback-tip-slot');
  const answerLive = document.getElementById('answer-live');
  const numpad = document.getElementById('numpad');
  const numpadSubmitKey = document.getElementById('numpad-submit-key');

  const practiceCard = document.getElementById('practice-card');
  const roundProgressText = document.getElementById('round-progress-text');
  const roundProgressCount = document.getElementById('round-progress-count');
  const roundProgressTrack = document.getElementById('round-progress-track');
  const roundProgressFill = document.getElementById('round-progress-fill');
  const roundSummary = document.getElementById('round-summary');
  const summaryPraise = document.getElementById('summary-praise');
  const summaryTrophy = document.getElementById('summary-trophy');
  const summaryTitle = document.getElementById('summary-title');
  const summarySub = document.getElementById('summary-sub');
  const summaryStats = document.getElementById('summary-stats');
  const summaryMissedBlock = document.getElementById('summary-missed-block');
  const summaryDone = document.getElementById('summary-done');
  const summaryDoneTimer = document.getElementById('summary-done-timer');
  const milestoneToastRegion = document.getElementById('milestone-toast-region');
  const summaryDailyDots = document.getElementById('summary-daily-dots');
  const summaryReturnPrompt = document.getElementById('summary-return-prompt');
  const summaryCheckPrompt = document.getElementById('summary-check-prompt');
  const roundCountdownRow = document.getElementById('summary-countdown');
  const roundCountdownText = document.getElementById('summary-countdown-text');
  const roundCountdownFill = document.getElementById('summary-countdown-fill');
  const btnStayHere = document.getElementById('btn-stay-here');
  const summaryScore = document.getElementById('summary-score');
  const summaryAccuracy = document.getElementById('summary-accuracy');
  const summaryAccuracySub = document.getElementById('summary-accuracy-sub');
  const summaryMissed = document.getElementById('summary-missed');
  const summaryMissedList = document.getElementById('summary-missed-list');
  const btnRetryMissed = document.getElementById('btn-retry-missed');
  const btnNewRound = document.getElementById('btn-new-round');
  const roundLengthBtns = document.getElementById('round-length-btns');
  const practiceSetBtns = document.getElementById('practice-set-btns');

  const heatmapTable = document.getElementById('heatmap-table');
  const cellInspector = document.getElementById('cell-inspector');
  const btnHeatmapFilter = document.getElementById('btn-heatmap-filter');

  const rhythmStreak = document.getElementById('rhythm-streak');
  const rhythmBest = document.getElementById('rhythm-best');
  const rhythmTotal = document.getElementById('rhythm-total');
  const rhythmWeek = document.getElementById('rhythm-week');
  const rhythmGraceNote = document.getElementById('rhythm-grace-note');
  const tablesCertifiedCount = document.getElementById('tables-certified-count');
  const tablesMasteryGrid = document.getElementById('tables-mastery-grid');
  const tablesMasteryNote = document.getElementById('tables-mastery-note');
  const milestonesCount = document.getElementById('milestones-count');
  const milestonesGrid = document.getElementById('milestones-grid');
  const milestonesSummaryText = document.getElementById('milestones-summary-text');
  const milestonesDetailsSummary = document.getElementById('milestones-details-summary');
  const btnMilestonesFilter = document.getElementById('btn-milestones-filter');
  let milestonesUnlockedOnly = false;

  const metaThemeColor = document.getElementById('meta-theme-color');
  const aboutLink = document.getElementById('about-link');
  const privacyLink = document.getElementById('privacy-link');
  const themeBtns = document.getElementById('theme-btns');
  const detailsComfort = document.getElementById('details-comfort');
  const colorSchemeQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

  const tableGrid = document.getElementById('table-grid');
  const targetTimeSlider = document.getElementById('target-time-slider');
  const targetTimeValue = document.getElementById('target-time-value');
  const minSlowScoreSlider = document.getElementById('min-slow-score-slider');
  const minSlowScoreValue = document.getElementById('min-slow-score-value');
  const togglePhoneKeyboard = document.getElementById('toggle-phone-keyboard');
  const toggleNumpad = document.getElementById('toggle-numpad');
  const toggleTimerBar = document.getElementById('toggle-timer-bar');
  const toggleSound = document.getElementById('toggle-sound');
  const toggleShowHints = document.getElementById('toggle-show-hints');
  const toggleAutoNextRound = document.getElementById('toggle-auto-next-round');
  const toggleAnalytics = document.getElementById('toggle-analytics');
  const languageSelect = document.getElementById('language-select');

  const resetModal = document.getElementById('reset-modal');
  const checkConfirmModal = document.getElementById('check-confirm-modal');
  const checkModalTitle = document.getElementById('check-modal-title');
  const checkModalDesc = document.getElementById('check-modal-desc');
  const btnCancelCheck = document.getElementById('btn-cancel-check');
  const btnConfirmCheck = document.getElementById('btn-confirm-check');
  let pendingCheckTable = null;

  /* =========================================================
     WEB AUDIO SYNTHESIZER (Zero External Audio Files)
     ========================================================= */
  function playSound(type, step = 0) {
    if (!state.settings.soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      const playTone = (freq, startOffset, duration, wave, peakGain) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      };

      if (type === 'fast') {
        playTone(523.25, 0.0, 0.14, 'triangle', 0.14);
        playTone(659.25, 0.07, 0.16, 'triangle', 0.14);
        playTone(783.99, 0.14, 0.24, 'sine', 0.15);
      } else if (type === 'slow') {
        playTone(440.0, 0.0, 0.15, 'sine', 0.12);
        playTone(523.25, 0.09, 0.20, 'sine', 0.11);
      } else if (type === 'wrong') {
        playTone(260.0, 0.0, 0.16, 'triangle', 0.12);
        playTone(207.65, 0.11, 0.24, 'triangle', 0.12);
      } else if (type === 'complete') {
        playTone(523.25, 0.0, 0.16, 'triangle', 0.13);
        playTone(659.25, 0.12, 0.16, 'triangle', 0.13);
        playTone(783.99, 0.24, 0.16, 'triangle', 0.13);
        playTone(1046.5, 0.36, 0.34, 'sine', 0.15);
      } else if (type === 'milestone') {
        const mult = Math.pow(2, Math.min(Math.max(0, step), 4) / 12);
        playTone(783.99 * mult, 0.0, 0.16, 'sine', 0.11);
        playTone(1567.98 * mult, 0.0, 0.10, 'sine', 0.04);
        playTone(987.77 * mult, 0.09, 0.18, 'sine', 0.11);
        playTone(1174.66 * mult, 0.18, 0.24, 'sine', 0.12);
        playTone(1567.98 * mult, 0.22, 0.24, 'sine', 0.05);
      }
    } catch (_) {
      // Silently ignore audio errors
    }
  }

  /* =========================================================
     SPACED REPETITION ENGINE & STRATEGY HINTS
     ========================================================= */
  const getStrategyHint = core.getStrategyHint;
  const getSkipCount = core.getSkipCount;

  function getFact(a, b) {
    return core.getFact(state, a, b);
  }

  function getActivePool() {
    return core.getActivePool(state);
  }

  function pickNextCard() {
    return core.pickNextCard(state, lastCardKey, Math.random);
  }

  /* =========================================================
     DUAL INPUT MODE: NON-FOCUSABLE DIV vs OPTIONAL INPUT
     ========================================================= */
  function renderAnswerControl(shouldFocusInput = false) {
    const usePhoneKb = state.settings.allowPhoneKeyboard;
    const prevAnswerInput = answerInputEl;
    if (!usePhoneKb && prevAnswerInput && document.activeElement === prevAnswerInput && typeof prevAnswerInput.blur === 'function') {
      prevAnswerInput.blur();
    }
    answerSlot.replaceChildren();
    answerDisplayEl = null;
    clearInlineBtnEl = null;
    answerInputEl = null;

    if (usePhoneKb) {
      const input = document.createElement('input');
      input.type = 'text';
      input.id = 'answer-input';
      input.className = 'answer-input' + ((awaitingNext || isPausedFeedback) ? ' paused' : '');
      input.setAttribute('inputmode', 'numeric');
      input.setAttribute('pattern', '[0-9]*');
      input.setAttribute('enterkeyhint', 'done');
      input.setAttribute('autocomplete', 'off');
      input.setAttribute('autocorrect', 'off');
      input.setAttribute('autocapitalize', 'off');
      input.setAttribute('spellcheck', 'false');
      input.maxLength = 3;
      input.placeholder = '?';
      input.setAttribute('aria-label', t('feedbackKeyboard'));
      input.value = currentAnswer;

      input.addEventListener('input', () => {
        if (awaitingNext || isPausedFeedback) {
          input.value = currentAnswer;
          return;
        }
        const clean = normalizeDigits(input.value).replace(/\D/g, '').slice(0, 3);
        input.value = clean;
        currentAnswer = clean;
        emitIdleIfReady();
      });

      input.addEventListener('focus', () => {
        if (window.scrollY > 0 && views.practice.classList.contains('active')) {
          window.scrollTo(0, 0);
        }
      });

      answerSlot.appendChild(input);
      answerInputEl = input;

      if (shouldFocusInput) {
        focusPhoneInput();
      }
    } else {
      const div = document.createElement('div');
      div.id = 'answerDisplay';
      div.className = 'answer-display';
      div.setAttribute('role', 'img');
      div.setAttribute('aria-label', `${t('yourAnswer')}: ${t('emptyAnswer')}`);

      div.addEventListener('pointerdown', (e) => {
        e.preventDefault();
      });

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'clear-inline-btn hidden';
      clearBtn.setAttribute('aria-label', t('clear'));
      clearBtn.textContent = '✕';
      clearBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!awaitingNext && !isPausedFeedback) {
          setCurrentAnswer('', true);
        }
      });
      clearBtn.addEventListener('click', (e) => {
        if (e.detail === 0 && !awaitingNext && !isPausedFeedback) {
          setCurrentAnswer('', true);
        }
      });

      answerSlot.appendChild(div);
      answerSlot.appendChild(clearBtn);
      answerDisplayEl = div;
      clearInlineBtnEl = clearBtn;
      updateAnswerDisplayUI();
    }
  }

  function focusElementQuietly(el) {
    if (!el || typeof el.focus !== 'function') return;
    try {
      el.focus({ preventScroll: true });
    } catch (_) {
      el.focus();
    }
  }

  function focusPhoneInput() {
    if (!state.settings.allowPhoneKeyboard || !answerInputEl) return;
    if (!views.practice.classList.contains('active')) return;
    if (!currentCard) return;
    try {
      answerInputEl.focus({ preventScroll: true });
    } catch (_) {
      answerInputEl.focus();
    }
    if (window.scrollY > 0) {
      window.scrollTo(0, 0);
    }
  }

  function setCurrentAnswer(val, announce = false) {
    currentAnswer = normalizeDigits(val).replace(/\D/g, '').slice(0, 3);
    if (answerInputEl) {
      answerInputEl.value = currentAnswer;
    }
    if (answerDisplayEl) {
      updateAnswerDisplayUI();
    }
    if (announce && answerLive) {
      answerLive.textContent = `${t('yourAnswer')}: ${currentAnswer === '' ? t('emptyAnswer') : currentAnswer}`;
    } else if (!announce && currentAnswer === '' && answerLive && answerLive.textContent !== '') {
      answerLive.textContent = '';
    }
    emitIdleIfReady();
  }

  function updateAnswerDisplayUI() {
    if (!answerDisplayEl) return;
    const paused = awaitingNext || isPausedFeedback || !currentCard;
    answerDisplayEl.classList.toggle('paused', paused);
    answerDisplayEl.classList.toggle('empty-val', currentAnswer === '');

    const valSpan = document.createElement('span');
    valSpan.textContent = currentAnswer === '' ? '?' : currentAnswer;

    if (paused) {
      answerDisplayEl.replaceChildren(valSpan);
    } else {
      const caret = document.createElement('span');
      caret.className = 'cursor-bar';
      caret.setAttribute('aria-hidden', 'true');
      answerDisplayEl.replaceChildren(valSpan, caret);
    }

    if (clearInlineBtnEl) {
      clearInlineBtnEl.classList.toggle('hidden', paused || currentAnswer === '');
    }
    answerDisplayEl.setAttribute(
      'aria-label',
      `${t('yourAnswer')}: ${currentAnswer === '' ? t('emptyAnswer') : currentAnswer}`
    );
  }

  function updateFooterLinks() {
    const mode = state.settings.theme || 'auto';
    const suffix = mode === 'dark' ? '#theme-dark' : (mode === 'light' ? '#theme-light' : '');
    const guideHref = (activeLocale === 'fr' ? './about-fr.html' : './about.html') + suffix;
    const chartHref = (activeLocale === 'fr' ? './tableau-de-multiplication.html' : './chart.html') + suffix;
    if (learnChartLink) {
      learnChartLink.setAttribute('href', chartHref);
    }
    if (learnGuideLink) {
      learnGuideLink.setAttribute('href', guideHref);
    }
    if (aboutLink) {
      aboutLink.setAttribute('href', guideHref);
    }
    if (privacyLink) {
      privacyLink.setAttribute('href', './privacy.html' + suffix);
    }
  }

  function hasReturnTables() {
    return Array.isArray(state.returnTables) && state.returnTables.length > 0;
  }

  function renderReturnTablesUI() {
    if (!asideReturnRow || !btnAsideReturnTables) return;
    if (hasReturnTables()) {
      const prevLabel = core.formatTableRanges(state.returnTables);
      btnAsideReturnTables.textContent = t('returnTablesBtn', { tables: prevLabel });
      asideReturnRow.classList.remove('hidden');
    } else {
      asideReturnRow.classList.add('hidden');
      btnAsideReturnTables.textContent = '';
    }
  }

  function returnToPreviousTables() {
    if (!hasReturnTables()) return;
    state.settings.selectedTables = [...state.returnTables];
    state.returnTables = null;
    core.pruneWarmup(state);
    renderSettings();
    startNewRound();
  }

  function applyTheme() {
    const mode = state.settings.theme || 'auto';
    if (mode === 'light' || mode === 'dark') {
      document.documentElement.dataset.theme = mode;
    } else {
      delete document.documentElement.dataset.theme;
    }
    const isDark = mode === 'dark' || (mode === 'auto' && Boolean(colorSchemeQuery && colorSchemeQuery.matches));
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', isDark ? '#0b1120' : '#4338ca');
    }
    updateFooterLinks();
  }

  function syncInputModeUI(shouldFocusInput = false) {
    const phoneOn = state.settings.allowPhoneKeyboard;
    const numpadOn = state.settings.showNumpad;

    updateInputModeLabels();
    numpad.classList.toggle('hidden', !numpadOn);
    document.body.classList.toggle('has-numpad', numpadOn);

    togglePhoneKeyboard.checked = phoneOn;
    toggleNumpad.checked = numpadOn;

    renderAnswerControl(shouldFocusInput);
  }

  function updateInputModeLabels() {
    if (answerInputEl) answerInputEl.setAttribute('aria-label', t('feedbackKeyboard'));
    if (clearInlineBtnEl) clearInlineBtnEl.setAttribute('aria-label', t('clear'));
    if (answerDisplayEl) {
      answerDisplayEl.setAttribute(
        'aria-label',
        `${t('yourAnswer')}: ${currentAnswer === '' ? t('emptyAnswer') : currentAnswer}`
      );
    }
  }

  function setSubmitButtonsState(isNext) {
    numpad.classList.toggle('is-paused', Boolean(isNext));
    if (isNext) {
      submitBtn.textContent = t('next');
      submitBtn.classList.remove('btn-primary');
      submitBtn.classList.add('btn-next');
      numpadSubmitKey.textContent = t('next');
      numpadSubmitKey.dir = document.documentElement.dir || 'ltr';
      numpadSubmitKey.classList.add('next-state');
      numpadSubmitKey.setAttribute('aria-label', t('next'));
    } else {
      submitBtn.textContent = t('check');
      submitBtn.classList.add('btn-primary');
      submitBtn.classList.remove('btn-next');
      numpadSubmitKey.replaceChildren(createSvgIcon('check'));
      numpadSubmitKey.removeAttribute('dir');
      numpadSubmitKey.classList.remove('next-state');
      numpadSubmitKey.setAttribute('aria-label', t('submitAnswer'));
    }
  }

  /* =========================================================
     PRACTICE FLOW & TIMER BAR
     ========================================================= */
  function stopTimerBar() {
    if (timerRafId !== null) {
      cancelAnimationFrame(timerRafId);
      timerRafId = null;
    }
    if (timerIntervalId !== null) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
  }

  function renderMathPrompt(a, b) {
    const opMul = document.createElement('span');
    opMul.className = 'op';
    opMul.textContent = '×';

    const opEq = document.createElement('span');
    opEq.className = 'op';
    opEq.textContent = '=';

    mathPrompt.replaceChildren(
      document.createTextNode(`${a} `),
      opMul,
      document.createTextNode(` ${b} `),
      opEq,
      document.createTextNode(' ?')
    );
  }

  function renderFactStatus() {
    if (!currentCard) {
      factStatusBadge.textContent = t('noTables');
      return;
    }
    const fact = getFact(currentCard.a, currentCard.b);
    if (fact.attempts === 0) {
      factStatusBadge.textContent = t('newFact');
    } else if (fact.mastery >= 80) {
      factStatusBadge.textContent = `${t('masteredFact')} (${fact.mastery}%)`;
    } else if (fact.mastery >= 40) {
      factStatusBadge.textContent = `${t('learning')} (${fact.mastery}%)`;
    } else {
      factStatusBadge.textContent = `${t('needsPractice')} (${fact.mastery}%)`;
    }
  }

  function clearFeedbackTip() {
    if (!feedbackTipSlot) return;
    feedbackTipSlot.replaceChildren();
    feedbackTipSlot.classList.add('hidden');
  }

  function startNextCard() {
    clearTimeout(autoAdvanceTimer);
    stopTimerBar();
    clearFeedbackTip();
    awaitingNext = false;
    isPausedFeedback = false;
    lastFeedback = null;

    updateRoundProgress();

    if (isRoundComplete()) {
      showRoundSummary();
      return;
    }

    currentCard = pickNextCard();
    setCurrentAnswer('');
    setSubmitButtonsState(false);

    if (!currentCard) {
      clearFeedbackTip();
      views.practice.classList.add('empty-active');
      views.practice.classList.remove('summary-active');
      practiceCard.classList.add('hidden');
      roundSummary.classList.add('hidden');
      if (emptyTablesState) emptyTablesState.classList.remove('hidden');
      mathPrompt.textContent = t('selectSetup');
      factStatusBadge.textContent = t('noTables');
      submitBtn.disabled = true;
      updateAnswerDisplayUI();
      feedbackBanner.className = 'feedback-banner empty';
      feedbackBanner.textContent = t('openSetup');
      updateHUD();
      emitIdleIfReady();
      return;
    }

    views.practice.classList.remove('empty-active', 'summary-active');
    if (emptyTablesState) emptyTablesState.classList.add('hidden');
    roundSummary.classList.add('hidden');
    practiceCard.classList.remove('hidden');

    lastCardKey = currentCard.key;
    submitBtn.disabled = false;

    renderMathPrompt(currentCard.a, currentCard.b);
    renderFactStatus();

    if (answerInputEl) {
      answerInputEl.classList.remove('paused');
    }
    updateAnswerDisplayUI();

    feedbackBanner.className = 'feedback-banner empty';
    feedbackBanner.textContent = state.settings.showNumpad
      ? t('feedbackPromptNumpad')
      : (state.settings.allowPhoneKeyboard
        ? t('feedbackKeyboard')
        : t('feedbackDesktop'));

    cardStartTime = performance.now();
    if (views.practice.classList.contains('active')) {
      updateTimerBar();
    }

    if (state.settings.allowPhoneKeyboard) {
      focusPhoneInput();
    }

    emitIdleIfReady();
  }

  function paintTimerBar(elapsed, targetMs) {
    const remainingRatio = Math.max(0, 1 - elapsed / targetMs);
    timerFill.style.transform = `scaleX(${remainingRatio})`;
    if (remainingRatio > 0.35) {
      timerFill.style.backgroundColor = 'var(--green)';
    } else if (remainingRatio > 0) {
      timerFill.style.backgroundColor = 'var(--amber)';
    } else {
      timerFill.style.backgroundColor = 'var(--coral)';
    }
  }

  function updateTimerBar() {
    stopTimerBar();
    if (!state.settings.showTimerBar) {
      timerTrack.classList.add('hidden');
      return;
    }
    timerTrack.classList.remove('hidden');

    const targetMs = state.settings.targetTime * 1000;
    const isReduced = Boolean(reducedMotionQuery && reducedMotionQuery.matches);

    if (isReduced) {
      paintTimerBar(performance.now() - cardStartTime, targetMs);
      timerIntervalId = setInterval(() => {
        if (awaitingNext || isPausedFeedback || !currentCard || !views.practice.classList.contains('active')) {
          stopTimerBar();
          return;
        }
        const elapsed = performance.now() - cardStartTime;
        paintTimerBar(elapsed, targetMs);
        if (elapsed >= targetMs * 1.25) {
          stopTimerBar();
        }
      }, 250);
      return;
    }

    const tick = () => {
      if (awaitingNext || isPausedFeedback || !currentCard || !views.practice.classList.contains('active')) {
        timerRafId = null;
        return;
      }
      const elapsed = performance.now() - cardStartTime;
      paintTimerBar(elapsed, targetMs);
      if (elapsed < targetMs * 1.25) {
        timerRafId = requestAnimationFrame(tick);
      } else {
        timerRafId = null;
      }
    };

    timerRafId = requestAnimationFrame(tick);
  }

  function renderAnswerFeedback(result, userAnswer) {
    clearFeedbackTip();
    const correctAnswer = result.correctAnswer;
    const nodes = [];

    if (result.kind === 'fast') {
      feedbackBanner.className = 'feedback-banner fast';
      const title = document.createElement('div');
      title.textContent = t('fastAnswer');
      const sub = document.createElement('div');
      sub.className = 'feedback-sub';
      sub.append(
        makeFormulaSpan(`${currentCard.a} × ${currentCard.b} = ${correctAnswer}`),
        document.createTextNode(` • ${result.elapsedSec.toFixed(1)}s`)
      );
      nodes.push(title, sub);
    } else if (result.kind === 'slow') {
      feedbackBanner.className = 'feedback-banner slow';
      const title = document.createElement('div');
      title.textContent = `${t('slowAnswer')} (${result.score}%)`;
      const sub = document.createElement('div');
      sub.className = 'feedback-sub';
      sub.textContent = t('slowAnswerHelp', {
        time: result.elapsedSec.toFixed(1),
        target: state.settings.targetTime
      });
      nodes.push(title, sub);
    } else {
      feedbackBanner.className = 'feedback-banner wrong';
      const answerLine = document.createElement('div');
      answerLine.className = 'feedback-answer';
      answerLine.appendChild(makeFormulaSpan(`${currentCard.a} × ${currentCard.b} = ${correctAnswer}`));

      const sub = document.createElement('div');
      sub.className = 'feedback-sub';
      sub.textContent = `${t('wrongAnswer')} ${t('wrongHelp', { answer: userAnswer })}`;
      nodes.push(answerLine, sub);

      if (state.settings.showHints && feedbackTipSlot) {
        const tipBox = document.createElement('div');
        tipBox.className = 'feedback-tip-box';

        const hint = getStrategyHint(currentCard.a, currentCard.b);
        const hintEl = document.createElement('div');
        hintEl.className = 'feedback-hint';
        hintEl.setAttribute('dir', 'auto');
        const hintIcon = createSvgIcon('bulb', 'feedback-hint-icon');
        const hintText = document.createElement('span');
        hintText.textContent = t(hint.key, hint.vars);
        hintEl.append(hintIcon, hintText);

        const skipEl = makeSkipCountEl(
          'feedback-skip',
          Math.min(currentCard.a, currentCard.b),
          getSkipCount(currentCard.a, currentCard.b)
        );

        tipBox.append(hintEl, skipEl);
        feedbackTipSlot.replaceChildren(tipBox);
        feedbackTipSlot.classList.remove('hidden');
      }
    }

    feedbackBanner.replaceChildren(...nodes);
  }

  function handleSubmit(e) {
    if (e) e.preventDefault();

    if (awaitingNext || isPausedFeedback) {
      startNextCard();
      return;
    }

    if (!currentCard) return;

    const raw = currentAnswer.trim();
    if (raw === '') {
      if (state.settings.allowPhoneKeyboard) focusPhoneInput();
      return;
    }

    const userAnswer = parseInt(raw, 10);
    if (Number.isNaN(userAnswer)) return;

    stopTimerBar();
    const result = core.recordAnswer(state, currentCard, userAnswer, performance.now() - cardStartTime, state.settings);

    if (answerInputEl) {
      answerInputEl.classList.add('paused');
    }

    if (result.kind === 'fast') {
      isPausedFeedback = true;
      playSound('fast');
      autoAdvanceTimer = setTimeout(startNextCard, 950);
    } else if (result.kind === 'slow') {
      isPausedFeedback = true;
      playSound('slow');
      autoAdvanceTimer = setTimeout(startNextCard, 1550);
    } else {
      playSound('wrong');
      awaitingNext = true;
      setSubmitButtonsState(true);
    }

    lastFeedback = { result, userAnswer };
    renderAnswerFeedback(result, userAnswer);

    updateAnswerDisplayUI();
    updateRoundProgress();
    saveState();
    updateHUD();

    if (state.settings.allowPhoneKeyboard) {
      focusPhoneInput();
    }
  }

  /* =========================================================
     FIXED-LENGTH ROUNDS: PROGRESS, SUMMARY & RETRY
     ========================================================= */
  function isRoundComplete() {
    return core.isRoundComplete(state);
  }

  function updateRoundProgress() {
    const p = core.roundProgress(state);
    const label = p.isClosing ? t('roundLastOne') : t('roundProgress', { current: p.current, total: p.total });

    roundProgressText.textContent = label;
    roundProgressCount.textContent = `${p.pct}%`;
    roundProgressFill.style.width = `${p.pct}%`;
    roundProgressTrack.setAttribute('aria-valuemin', '0');
    roundProgressTrack.setAttribute('aria-valuemax', String(p.total));
    roundProgressTrack.setAttribute('aria-valuenow', String(p.answered));
    roundProgressTrack.setAttribute('aria-label', label);
    if (asideProgress) asideProgress.textContent = `${p.answered} / ${p.total}`;
    if (asideMissed) asideMissed.textContent = String((state.round.missed || []).length);
  }

  const ROUND_COUNTDOWN_SECONDS = 8;
  let roundCountdownTimer = null;

  function clearRoundCountdown() {
    if (roundCountdownTimer) {
      clearInterval(roundCountdownTimer);
      roundCountdownTimer = null;
    }
    roundCountdownRow.classList.add('hidden');
  }

  function startRoundCountdown() {
    clearRoundCountdown();
    if (!state.settings.autoNextRound) return;
    if (!views.practice.classList.contains('active')) return;

    roundCountdownRow.classList.remove('hidden');
    let remaining = ROUND_COUNTDOWN_SECONDS;
    const paint = () => {
      roundCountdownText.textContent = t('roundCountdown', { seconds: remaining });
      roundCountdownFill.style.width = `${((ROUND_COUNTDOWN_SECONDS - remaining) / ROUND_COUNTDOWN_SECONDS) * 100}%`;
    };
    paint();

    roundCountdownTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearRoundCountdown();
        startNewRound();
        return;
      }
      paint();
    }, 1000);
  }

  let practiceResetTimer = null;

  function clearPracticeResetTimer() {
    if (practiceResetTimer) {
      clearTimeout(practiceResetTimer);
      practiceResetTimer = null;
    }
  }

  function formatPracticeReturnTimer(remainingMs) {
    const { hours, minutes } = core.getPracticeResetParts(remainingMs);
    if (hours > 0 && minutes > 0) {
      return t('practiceReturnInHoursMinutes', { hours, minutes });
    }
    if (hours > 0) {
      return t('practiceReturnInHours', { hours });
    }
    if (minutes > 0) {
      return t('practiceReturnInMinutes', { minutes });
    }
    return '';
  }

  function syncPracticeDoneTimer(scheduleNext = false) {
    if (!summaryDoneTimer) return;
    clearPracticeResetTimer();
    const now = Date.now();
    if (core.resetPracticeIfExpired(state, now)) {
      saveState();
      if (!roundSummary.classList.contains('hidden')) {
        renderRoundSummary();
      }
      return;
    }
    if (!state.round.done || isCheckRound() || isReviewRound()) {
      summaryDoneTimer.textContent = '';
      summaryDoneTimer.classList.add('hidden');
      return;
    }
    const remainingMs = core.getPracticeResetRemainingMs(state, now);
    const text = formatPracticeReturnTimer(remainingMs);
    if (text) {
      summaryDoneTimer.textContent = text;
      summaryDoneTimer.classList.remove('hidden');
    } else {
      summaryDoneTimer.textContent = '';
      summaryDoneTimer.classList.add('hidden');
    }
    if (
      scheduleNext
      && remainingMs > 0
      && !roundSummary.classList.contains('hidden')
      && views.practice.classList.contains('active')
    ) {
      const delay = ((remainingMs - 1) % 60_000) + 50;
      practiceResetTimer = setTimeout(() => syncPracticeDoneTimer(true), delay);
    }
  }

  function isCheckRound() {
    return state.round.mode === 'check' && Number.isInteger(state.round.checkTable);
  }

  function isReviewRound() {
    if (isCheckRound()) return false;
    return state.round.mode === 'retry' || Array.isArray(state.round.queue);
  }

  // Includes icon paths from Feather Icons (MIT) and Lucide Icons (ISC); see THIRD_PARTY_NOTICES.md.
  function createSvgIcon(kind, extraClass = '') {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    if (extraClass) svg.setAttribute('class', extraClass);

    const add = (tag, attrs) => {
      const el = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      svg.appendChild(el);
    };

    if (kind === 'seal') {
      add('circle', { cx: 12, cy: 12, r: 9 });
      add('path', { d: 'm8.5 12.5 2.4 2.4 4.8-5.2' });
    } else if (kind === 'target') {
      add('circle', { cx: 12, cy: 12, r: 9 });
      add('circle', { cx: 12, cy: 12, r: 5 });
      add('circle', { cx: 12, cy: 12, r: 1.5 });
    } else if (kind === 'star') {
      add('polygon', { points: '12 3 14.8 8.6 21 9.5 16.5 13.8 17.6 20 12 17 6.4 20 7.5 13.8 3 9.5 9.2 8.6 12 3' });
    } else if (kind === 'calendar') {
      add('rect', { x: 3, y: 5, width: 18, height: 16, rx: 2 });
      add('path', { d: 'M16 3v4M8 3v4M3 10h18' });
    } else if (kind === 'grid') {
      add('rect', { x: 3, y: 3, width: 7, height: 7, rx: 1 });
      add('rect', { x: 14, y: 3, width: 7, height: 7, rx: 1 });
      add('rect', { x: 3, y: 14, width: 7, height: 7, rx: 1 });
      add('rect', { x: 14, y: 14, width: 7, height: 7, rx: 1 });
    } else if (kind === 'flame') {
      add('path', { d: 'M12 3c.5 3.5-2 5.5-2 8.5a3 3 0 0 0 6 0c0-1.5-.5-2.5-1.2-3.5 2.5 1.5 4.2 4.3 4.2 7A7 7 0 0 1 5 15c0-4.5 3.5-8 7-12z' });
    } else if (kind === 'award') {
      add('circle', { cx: 12, cy: 8, r: 6 });
      add('path', { d: 'M15.477 12.89 17 22l-5-3-5 3 1.523-9.11' });
    } else if (kind === 'bulb') {
      add('path', { d: 'M9 18h6' });
      add('path', { d: 'M10 22h4' });
      add('path', { d: 'M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2V17h6v-.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z' });
    } else if (kind === 'check') {
      svg.setAttribute('stroke-width', '2.6');
      add('polyline', { points: '20 6 9 17 4 12' });
    } else {
      add('path', { d: 'm5 12 5 5L20 7' });
    }
    return svg;
  }

  function milestoneIconKind(id) {
    if (['steadyStart', 'weeklyRhythm', 'fullWeek', 'consistentLearner', 'thirtyDays', 'sixtyDays'].includes(id)) {
      return 'calendar';
    }
    if (['threeTables', 'halfGrid', 'foundations', 'trickyTables', 'upperTables', 'completeGrid', 'firstTwentyFive', 'halfFacts', 'allFactsSeen', 'squaresMaster'].includes(id)) {
      return 'grid';
    }
    if (['firstTable', 'fluentCheck', 'sittingGoal'].includes(id)) {
      return 'seal';
    }
    if (['cleanSweep', 'threePerfect', 'quickRecall', 'streakTen', 'streakTwentyFive', 'bounceBack'].includes(id)) {
      return 'star';
    }
    return 'check';
  }

  const MAX_VISIBLE_TOASTS = 3;
  const TOAST_STAGGER_MS = 500;
  const TOAST_LIFETIME_MS = 5500;
  const TOAST_LEAVE_MS = 240;
  const milestoneToastTimers = new Set();
  const pendingToastQueue = [];
  let activeToastCount = 0;
  let toastDrainTimer = null;
  let nextToastReadyAt = 0;
  let toastBurstIndex = 0;

  function scheduleToastTimer(fn, delay) {
    const id = setTimeout(() => {
      milestoneToastTimers.delete(id);
      fn();
    }, delay);
    milestoneToastTimers.add(id);
    return id;
  }

  function clearMilestoneToasts() {
    for (const id of milestoneToastTimers) {
      clearTimeout(id);
    }
    milestoneToastTimers.clear();
    pendingToastQueue.length = 0;
    activeToastCount = 0;
    toastDrainTimer = null;
    nextToastReadyAt = 0;
    toastBurstIndex = 0;
    if (milestoneToastRegion) {
      milestoneToastRegion.replaceChildren();
    }
  }

  function mountMilestoneToast(id, burstStep = 0) {
    activeToastCount += 1;
    playSound('milestone', burstStep);
    const titleText = t(`ms_${id}_title`);
    const descText = t(`ms_${id}_desc`);

    const toast = document.createElement('div');
    toast.className = 'milestone-toast-item';
    toast.setAttribute('role', 'status');
    toast.dataset.milestone = id;
    toast.setAttribute('aria-label', t('milestoneUnlocked', { title: titleText }));

    const iconWrap = document.createElement('div');
    iconWrap.className = 'milestone-toast-icon';
    iconWrap.appendChild(createSvgIcon(milestoneIconKind(id)));

    const body = document.createElement('div');
    body.className = 'milestone-toast-body';

    const eyebrow = document.createElement('div');
    eyebrow.className = 'milestone-toast-eyebrow';
    eyebrow.textContent = t('milestonesTitle');

    const title = document.createElement('div');
    title.className = 'milestone-toast-title';
    title.textContent = titleText;

    const desc = document.createElement('div');
    desc.className = 'milestone-toast-desc';
    desc.textContent = descText;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close-btn';
    closeBtn.setAttribute('aria-label', t('dismissNotification'));
    closeBtn.textContent = '×';

    body.append(eyebrow, title, desc);
    toast.append(iconWrap, body, closeBtn);
    milestoneToastRegion.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add('visible');
    });

    let dismissed = false;
    let autoTimer = null;
    const clearAutoTimer = () => {
      if (autoTimer !== null) {
        clearTimeout(autoTimer);
        milestoneToastTimers.delete(autoTimer);
        autoTimer = null;
      }
    };
    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      clearAutoTimer();
      toast.classList.remove('visible');
      toast.classList.add('leaving');
      scheduleToastTimer(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
        activeToastCount = Math.max(0, activeToastCount - 1);
        if (activeToastCount === 0 && pendingToastQueue.length === 0) {
          toastBurstIndex = 0;
        }
        drainMilestoneToastQueue();
      }, TOAST_LEAVE_MS);
    };
    const armAutoTimer = () => {
      if (dismissed) return;
      clearAutoTimer();
      autoTimer = scheduleToastTimer(dismiss, TOAST_LIFETIME_MS);
    };

    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dismiss();
    });
    toast.addEventListener('click', dismiss);
    toast.addEventListener('mouseenter', clearAutoTimer);
    toast.addEventListener('mouseleave', armAutoTimer);
    toast.addEventListener('focusin', clearAutoTimer);
    toast.addEventListener('focusout', armAutoTimer);
    armAutoTimer();
  }

  function drainMilestoneToastQueue() {
    if (!milestoneToastRegion || toastDrainTimer !== null) return;
    if (activeToastCount >= MAX_VISIBLE_TOASTS || pendingToastQueue.length === 0) return;

    const waitMs = Math.max(0, nextToastReadyAt - Date.now());
    if (waitMs > 0) {
      toastDrainTimer = scheduleToastTimer(() => {
        toastDrainTimer = null;
        drainMilestoneToastQueue();
      }, waitMs);
      return;
    }

    const nextId = pendingToastQueue.shift();
    const step = toastBurstIndex;
    toastBurstIndex += 1;
    nextToastReadyAt = Date.now() + TOAST_STAGGER_MS;
    mountMilestoneToast(nextId, step);

    if (activeToastCount < MAX_VISIBLE_TOASTS && pendingToastQueue.length > 0) {
      toastDrainTimer = scheduleToastTimer(() => {
        toastDrainTimer = null;
        drainMilestoneToastQueue();
      }, TOAST_STAGGER_MS);
    }
  }

  function showMilestoneToasts(ids, initialDelayMs = 0) {
    if (!milestoneToastRegion || !Array.isArray(ids) || ids.length === 0) return;
    if (activeToastCount === 0 && pendingToastQueue.length === 0 && toastDrainTimer === null) {
      toastBurstIndex = 0;
      nextToastReadyAt = initialDelayMs > 0 ? Date.now() + initialDelayMs : 0;
    }
    for (const id of ids) {
      pendingToastQueue.push(id);
    }
    drainMilestoneToastQueue();
  }

  function showRoundSummary() {
    const alreadyShowing = !roundSummary.classList.contains('hidden');
    clearTimeout(autoAdvanceTimer);
    stopTimerBar();
    clearFeedbackTip();
    awaitingNext = false;
    isPausedFeedback = false;
    currentCard = null;
    lastCardKey = null;
    setCurrentAnswer('');
    setSubmitButtonsState(false);

    if (!alreadyShowing && !state.round.finalized) {
      const now = Date.now();
      core.recordActiveDay(state, core.toLocalDateKey(now));
      const stats = core.roundSummaryStats(state);

      if (isCheckRound()) {
        const res = state.round.checkResult || core.evaluateTableCheck(state, now);
        state.round.praise = null;
        const newly = core.evaluateMilestones(state, {
          mode: 'check',
          answered: stats.answered,
          missedCount: stats.missedCount,
          avgScore: stats.avgScore,
          checkResult: res
        }, now);
        state.round.newMilestones = [...new Set([...(state.round.newMilestones || []), ...newly])];
        if (res && res.passed) {
          playSound('complete');
          if (newly.length > 0) {
            showMilestoneToasts(newly, TOAST_STAGGER_MS);
          }
        } else if (newly.length > 0) {
          showMilestoneToasts(newly, 0);
        }
      } else if (isReviewRound()) {
        state.round.praise = null;
        const newly = core.evaluateMilestones(state, {
          mode: 'retry',
          answered: stats.answered,
          missedCount: stats.missedCount,
          avgScore: stats.avgScore
        }, now);
        state.round.newMilestones = [...new Set([...(state.round.newMilestones || []), ...newly])];
        if (newly.length > 0) {
          showMilestoneToasts(newly, 0);
        }
      } else {
        state.round.done = core.isPracticeDone(state);
        state.round.praise = core.buildPraise(state.lastRound, stats.accuracy);
        state.lastRound = { accuracy: stats.accuracy, score: stats.avgScore };
        const newly = core.evaluateMilestones(state, {
          mode: 'normal',
          answered: stats.answered,
          missedCount: stats.missedCount,
          avgScore: stats.avgScore,
          done: state.round.done
        }, now);
        state.round.newMilestones = [...new Set([...(state.round.newMilestones || []), ...newly])];
        playSound('complete');
        if (newly.length > 0) {
          showMilestoneToasts(newly, TOAST_STAGGER_MS);
        }
      }
      state.round.finalized = true;
    }

    if (!alreadyShowing && !isCheckRound() && !isReviewRound() && !state.round.done && !hasReturnTables()) {
      startRoundCountdown();
    } else if (!alreadyShowing) {
      clearRoundCountdown();
    }

    views.practice.classList.remove('empty-active');
    views.practice.classList.add('summary-active');
    if (emptyTablesState) emptyTablesState.classList.add('hidden');
    practiceCard.classList.add('hidden');
    roundSummary.classList.remove('hidden');
    renderRoundSummary();
    saveState();

    if (window.scrollY > 0) window.scrollTo(0, 0);
    focusElementQuietly(roundSummary);
    emitIdleIfReady();
  }

  function renderSummaryMissedChips(missed) {
    summaryMissedList.replaceChildren();
    if (missed.length === 0) {
      const note = document.createElement('div');
      note.className = 'summary-missed-empty';
      note.textContent = t('noMissed');
      summaryMissedList.appendChild(note);
      btnRetryMissed.classList.add('hidden');
    } else {
      btnRetryMissed.classList.remove('hidden');
      btnRetryMissed.textContent = t('retryMissed', { count: missed.length });
      for (const item of missed) {
        const chip = document.createElement('div');
        chip.className = 'missed-chip math-formula';
        chip.dir = 'ltr';
        chip.textContent = `${item.a} × ${item.b} = ${item.a * item.b}`;
        summaryMissedList.appendChild(chip);
      }
    }
  }

  function renderSummaryDailyDots() {
    const limit = state.settings.sessionsPerSitting || core.SESSIONS_PER_SITTING;
    const done = Math.min(state.practice.rounds, limit);
    const group = document.createElement('div');
    group.className = 'daily-dots-group';
    group.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < limit; i++) {
      const dot = document.createElement('span');
      dot.className = 'daily-dot' + (i < done ? ' filled' : '');
      group.appendChild(dot);
    }
    const label = document.createElement('span');
    label.textContent = t('todayGoalProgress', { done, total: limit });
    summaryDailyDots.replaceChildren(group, label);
    summaryDailyDots.classList.remove('hidden');
  }

  function renderSummaryReturnPrompt() {
    if (!summaryReturnPrompt) return;
    summaryReturnPrompt.replaceChildren();
    if (!hasReturnTables()) {
      summaryReturnPrompt.classList.add('hidden');
      return;
    }
    const current = core.formatTableRanges(state.settings.selectedTables);
    const previous = core.formatTableRanges(state.returnTables);
    const text = document.createElement('span');
    text.textContent = t('returnTablesPrompt', { current, previous });
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-secondary';
    btn.id = 'btn-summary-return-tables';
    btn.textContent = t('returnTablesBtn', { tables: previous });
    btn.addEventListener('click', returnToPreviousTables);
    summaryReturnPrompt.append(text, btn);
    summaryReturnPrompt.classList.remove('hidden');
  }

  function renderSummaryCheckPrompt() {
    const ready = core.getReadyCheckTables(state, true);
    summaryCheckPrompt.replaceChildren();
    if (ready.length === 0) {
      summaryCheckPrompt.classList.add('hidden');
      return;
    }
    const table = ready[0];
    const text = document.createElement('span');
    text.textContent = t('checkReadyPrompt', { table });
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-secondary';
    btn.id = 'btn-summary-start-check';
    btn.textContent = t('checkStartBtn');
    btn.addEventListener('click', () => startTableCheckRound(table));
    summaryCheckPrompt.append(text, btn);
    summaryCheckPrompt.classList.remove('hidden');
  }

  function renderRoundSummary() {
    const round = state.round;
    const stats = core.roundSummaryStats(state);

    if (isCheckRound()) {
      const res = round.checkResult || {
        table: round.checkTable,
        passed: false,
        fluent: false,
        newlyCertified: false
      };
      summaryTrophy.className = `summary-hero-icon ${res.passed ? 'passed' : 'pending'}`;
      summaryTrophy.replaceChildren(
        createSvgIcon(res.passed ? 'seal' : 'target', 'summary-seal-svg')
      );
      if (res.passed) {
        summaryTitle.textContent = t(res.fluent ? 'checkPassedFluent' : 'checkPassedTitle', { table: res.table });
        summarySub.textContent = t('checkPassedSub', { correct: stats.correct, score: stats.avgScore });
      } else {
        summaryTitle.textContent = t('checkNotYetTitle', { table: res.table });
        summarySub.textContent = t('checkNotYetSub', { correct: stats.correct, score: stats.avgScore });
      }
      summarySub.classList.remove('hidden');
      summaryStats.classList.remove('hidden');
      summaryMissedBlock.classList.remove('hidden');
      summaryPraise.classList.add('hidden');
      clearPracticeResetTimer();
      summaryDone.classList.add('hidden');
      if (summaryDoneTimer) {
        summaryDoneTimer.textContent = '';
        summaryDoneTimer.classList.add('hidden');
      }
      summaryDailyDots.classList.add('hidden');
      if (summaryReturnPrompt) summaryReturnPrompt.classList.add('hidden');
      summaryCheckPrompt.classList.add('hidden');
      summaryScore.textContent = `${stats.avgScore}%`;
      summaryAccuracy.textContent = `${stats.accuracy}%`;
      summaryAccuracySub.textContent = `${stats.correct} / ${stats.answered}`;
      summaryMissed.textContent = String(stats.missedCount);
      renderSummaryMissedChips(round.missed);
      btnNewRound.textContent = t('backToPractice');
      return;
    }

    if (isReviewRound()) {
      summaryTrophy.className = 'summary-hero-icon passed';
      summaryTrophy.replaceChildren(createSvgIcon('check', 'summary-seal-svg'));
      summaryTitle.textContent = t('reviewDone');
      summarySub.classList.remove('hidden');
      summarySub.textContent = round.missed.length === 0
        ? t('reviewAllFixed')
        : t('reviewStillMissed', { count: round.missed.length });
      summaryStats.classList.add('hidden');
      summaryMissedBlock.classList.add('hidden');
      summaryPraise.classList.add('hidden');
      clearPracticeResetTimer();
      summaryDone.classList.add('hidden');
      if (summaryDoneTimer) {
        summaryDoneTimer.textContent = '';
        summaryDoneTimer.classList.add('hidden');
      }
      summaryDailyDots.classList.add('hidden');
      if (summaryReturnPrompt) summaryReturnPrompt.classList.add('hidden');
      summaryCheckPrompt.classList.add('hidden');
      btnRetryMissed.classList.add('hidden');
      btnNewRound.textContent = t('backToPractice');
      return;
    }

    summaryTrophy.className = 'summary-hero-icon';
    summaryTrophy.replaceChildren(createSvgIcon('award', 'summary-seal-svg'));
    summaryTitle.textContent = t('roundComplete');
    summarySub.classList.add('hidden');
    summaryStats.classList.remove('hidden');
    summaryMissedBlock.classList.remove('hidden');
    renderSummaryDailyDots();
    renderSummaryReturnPrompt();
    renderSummaryCheckPrompt();
    const currentTablesLabel = core.formatTableRanges(state.settings.selectedTables);
    if (round.done) {
      summaryDone.classList.remove('hidden');
      btnNewRound.textContent = hasReturnTables()
        ? t('keepPracticingTables', { tables: currentTablesLabel })
        : t('keepPracticing');
      syncPracticeDoneTimer(true);
    } else {
      clearPracticeResetTimer();
      summaryDone.classList.add('hidden');
      if (summaryDoneTimer) {
        summaryDoneTimer.textContent = '';
        summaryDoneTimer.classList.add('hidden');
      }
      btnNewRound.textContent = hasReturnTables()
        ? t('keepPracticingTables', { tables: currentTablesLabel })
        : t('newRound');
    }

    summaryScore.textContent = `${stats.avgScore}%`;
    summaryAccuracy.textContent = `${stats.accuracy}%`;
    summaryAccuracySub.textContent = `${stats.correct} / ${stats.answered}`;
    summaryMissed.textContent = String(stats.missedCount);

    if (round.praise && round.praise.key) {
      summaryPraise.textContent = t(round.praise.key, round.praise.vars);
      summaryPraise.classList.remove('hidden');
    } else {
      summaryPraise.textContent = '';
      summaryPraise.classList.add('hidden');
    }

    renderSummaryMissedChips(round.missed);
  }

  function switchView(targetView) {
    navBtns.forEach(b => {
      const isActive = b.dataset.view === targetView;
      b.classList.toggle('active', isActive);
      if (isActive) {
        b.setAttribute('aria-current', 'page');
      } else {
        b.removeAttribute('aria-current');
      }
    });
    Object.entries(views).forEach(([key, el]) => {
      el.classList.toggle('active', key === targetView);
    });
  }

  function hasInProgressRound() {
    return Boolean(
      state.round
      && state.round.total > 0
      && state.round.answered > 0
      && !core.isRoundComplete(state)
    );
  }

  function startTableCheckRound(table) {
    clearTimeout(autoAdvanceTimer);
    stopTimerBar();
    clearRoundCountdown();
    clearPracticeResetTimer();
    if (!core.startTableCheck(state, table, Math.random)) return;
    lastCardKey = null;

    switchView('practice');
    views.practice.classList.remove('summary-active', 'empty-active');
    if (emptyTablesState) emptyTablesState.classList.add('hidden');
    roundSummary.classList.add('hidden');
    practiceCard.classList.remove('hidden');
    saveState();
    updateHUD();
    startNextCard();
    if (!state.settings.allowPhoneKeyboard && !practiceCard.classList.contains('hidden')) {
      focusElementQuietly(practiceCard);
    }
  }

  function startNewRound(retryFacts = null) {
    clearRoundCountdown();
    clearPracticeResetTimer();
    core.startRound(state, retryFacts);
    lastCardKey = null;

    views.practice.classList.remove('summary-active', 'empty-active');
    if (emptyTablesState) emptyTablesState.classList.add('hidden');
    roundSummary.classList.add('hidden');
    practiceCard.classList.remove('hidden');
    saveState();
    updateHUD();
    startNextCard();
    if (!state.settings.allowPhoneKeyboard && views.practice.classList.contains('active') && !practiceCard.classList.contains('hidden')) {
      focusElementQuietly(practiceCard);
    }
  }

  /* =========================================================
     HUD & LABELS
     ========================================================= */
  function updateHUD() {
    const streakWrap = document.createElement('span');
    streakWrap.className = 'streak-inline';
    streakWrap.append(document.createTextNode(String(state.session.streak)), createSvgIcon('flame'));
    hudStreak.replaceChildren(streakWrap);

    if (state.session.answered > 0) {
      const avgScore = Math.round(state.session.totalScore / state.session.answered);
      const avgTime = (state.session.totalTime / state.session.answered).toFixed(1);
      hudScore.textContent = `${avgScore}%`;
      hudTime.textContent = `${avgTime}s`;
    } else {
      hudScore.textContent = '—';
      hudTime.textContent = '—';
    }

    const pool = getActivePool();
    const isCheck = isCheckRound();
    const isEmpty = pool.length === 0 && !isCheck;
    activeTablesLabel.classList.toggle('is-prominent', isCheck || isEmpty);

    if (pool.length === 0) {
      hudMastery.textContent = '0 / 0';
      activeTablesLabel.textContent = isCheck
        ? t('checkHeader', { table: state.round.checkTable })
        : t('noTablesSelected');
    } else {
      let masteredCount = 0;
      for (const item of pool) {
        if (getFact(item.a, item.b).mastery >= 80) {
          masteredCount += 1;
        }
      }
      hudMastery.textContent = `${masteredCount} / ${pool.length}`;

      if (isCheck) {
        activeTablesLabel.textContent = t('checkHeader', { table: state.round.checkTable });
      } else {
        const uniqueTables = [...new Set(state.settings.selectedTables)];
        if (uniqueTables.length === 12) {
          activeTablesLabel.textContent = `${t('tables')}: ${t('allTablesRange')}`;
        } else {
          activeTablesLabel.textContent = t('tablesRange', {
            tables: core.formatTableRanges(uniqueTables)
          });
        }
      }
    }
    activeTablesLabel.title = activeTablesLabel.textContent;
    if (asideTables) {
      if (isCheck) {
        asideTables.textContent = `×${state.round.checkTable}`;
      } else if (pool.length === 0) {
        asideTables.textContent = '—';
      } else {
        const uniqueTables = [...new Set(state.settings.selectedTables)];
        asideTables.textContent = uniqueTables.length === 12
          ? '1–12'
          : core.formatTableRanges(uniqueTables);
      }
    }
    if (asideProgress) {
      const p = core.roundProgress(state);
      asideProgress.textContent = `${p.answered} / ${p.total}`;
    }
    if (asideMissed) {
      asideMissed.textContent = String((state.round.missed || []).length);
    }
    renderReturnTablesUI();
  }

  function formatWeekdayNarrow(day) {
    try {
      return new Intl.DateTimeFormat(activeLocale, { weekday: 'narrow', timeZone: 'UTC' })
        .format(new Date(`${day.dateKey}T00:00:00Z`));
    } catch (_) {
      return ['S', 'M', 'T', 'W', 'T', 'F', 'S'][day.weekday] || '';
    }
  }

  function renderMasteryOverview() {
    const rhythm = core.getPracticeRhythm(state, core.toLocalDateKey());
    rhythmStreak.textContent = String(rhythm.currentStreak);
    rhythmBest.textContent = String(rhythm.bestStreak);
    rhythmTotal.textContent = String(rhythm.totalDays);
    rhythmGraceNote.classList.toggle('hidden', !rhythm.graceActive);

    rhythmWeek.replaceChildren();
    for (const day of rhythm.last7Days) {
      const col = document.createElement('div');
      col.className = 'rhythm-day';
      col.setAttribute('role', 'listitem');
      col.setAttribute('aria-label', day.dateKey);

      const dot = document.createElement('span');
      dot.className = 'rhythm-dot'
        + (day.active ? ' active' : '')
        + (day.isToday ? ' today' : '');
      dot.setAttribute('aria-hidden', 'true');

      const label = document.createElement('span');
      label.className = 'rhythm-day-label';
      label.textContent = formatWeekdayNarrow(day);
      label.setAttribute('aria-hidden', 'true');

      col.append(dot, label);
      rhythmWeek.appendChild(col);
    }

    const tables = core.getAllTablesProgress(state);
    const certCount = tables.filter(p => p.certified).length;
    tablesCertifiedCount.textContent = t('tablesCertifiedCount', { count: certCount });

    tablesMasteryGrid.replaceChildren();
    for (const p of tables) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'table-mastery-btn'
        + (p.certified ? ' is-certified' : (p.checkUnlocked ? ' is-ready' : ''));
      btn.dataset.table = String(p.table);

      const num = document.createElement('span');
      num.className = 'table-num';
      num.textContent = `×${p.table}`;

      const stars = document.createElement('span');
      stars.className = 'table-stars';
      stars.textContent = '★'.repeat(p.stars) + '☆'.repeat(3 - p.stars);
      stars.setAttribute('aria-hidden', 'true');

      const statusText = p.certified
        ? t('tableStatusMastered')
        : (p.checkUnlocked ? t('tableStatusCheck') : `${p.seenCount}/12`);
      const tag = document.createElement('span');
      tag.className = 'table-status-tag';
      tag.textContent = statusText;

      btn.setAttribute('aria-label', t('tableCheckAria', {
        table: p.table,
        stars: p.stars,
        status: statusText
      }));

      btn.addEventListener('click', () => {
        if (p.checkUnlocked) {
          tablesMasteryNote.classList.add('hidden');
          if (hasInProgressRound() && checkConfirmModal) {
            pendingCheckTable = p.table;
            if (checkModalTitle) {
              checkModalTitle.textContent = t('checkConfirmTitle', { table: p.table });
            }
            if (checkModalDesc) {
              checkModalDesc.textContent = t('checkConfirmDesc', {
                answered: state.round.answered,
                total: state.round.total
              });
            }
            checkConfirmModal.showModal();
          } else {
            startTableCheckRound(p.table);
          }
        } else {
          tablesMasteryNote.textContent = t('tableLockedHint', {
            table: p.table,
            strong: p.strongCount,
            needed: core.TABLE_CHECK_UNLOCK_MIN_FACTS
          });
          tablesMasteryNote.classList.remove('hidden');
        }
      });

      btn.append(num, stars, tag);
      tablesMasteryGrid.appendChild(btn);
    }
  }

  function renderMilestones() {
    const unlockedMap = (state.rewards && state.rewards.milestones) || {};
    const isUnlocked = (id) => Object.prototype.hasOwnProperty.call(unlockedMap, id);
    const unlockedIds = core.MILESTONE_IDS.filter(isUnlocked);
    const unlockedCount = unlockedIds.length;
    milestonesCount.textContent = t('milestonesCount', {
      count: unlockedCount,
      total: core.MILESTONE_IDS.length
    });

    if (milestonesSummaryText) {
      if (unlockedCount === 0) {
        milestonesSummaryText.textContent = t('milestonesEmptyUnlocked');
      } else {
        const names = unlockedIds.slice(0, 4).map(id => t(`ms_${id}_title`));
        milestonesSummaryText.textContent = names.join(', ') + (unlockedCount > 4 ? ` (+${unlockedCount - 4})` : '');
      }
    }
    if (milestonesDetailsSummary) {
      milestonesDetailsSummary.textContent = t('viewAllMilestones', { total: core.MILESTONE_IDS.length });
    }

    if (btnMilestonesFilter) {
      btnMilestonesFilter.textContent = milestonesUnlockedOnly
        ? t('milestonesFilterUnlocked')
        : t('milestonesFilterAll');
      btnMilestonesFilter.setAttribute('aria-pressed', String(milestonesUnlockedOnly));
    }

    const visibleIds = milestonesUnlockedOnly
      ? unlockedIds
      : [...unlockedIds, ...core.MILESTONE_IDS.filter(id => !isUnlocked(id))];

    milestonesGrid.replaceChildren();
    if (visibleIds.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'milestones-empty';
      empty.textContent = t('milestonesEmptyUnlocked');
      milestonesGrid.appendChild(empty);
      return;
    }

    for (const id of visibleIds) {
      const unlocked = isUnlocked(id);
      const card = document.createElement('div');
      card.className = 'milestone-card' + (unlocked ? ' unlocked' : ' locked');
      card.dataset.milestone = id;

      const iconWrap = document.createElement('div');
      iconWrap.className = 'milestone-icon';
      iconWrap.appendChild(createSvgIcon(milestoneIconKind(id)));

      const body = document.createElement('div');
      body.className = 'milestone-body';
      const titleRow = document.createElement('div');
      titleRow.className = 'milestone-title-row';
      const title = document.createElement('div');
      title.className = 'milestone-title';
      title.textContent = t(`ms_${id}_title`);
      const status = document.createElement('span');
      status.className = 'milestone-status';
      status.textContent = unlocked ? t('statusUnlocked') : t('statusLocked');
      titleRow.append(title, status);
      const desc = document.createElement('div');
      desc.className = 'milestone-desc';
      desc.textContent = t(`ms_${id}_desc`);

      body.append(titleRow, desc);
      card.append(iconWrap, body);
      milestonesGrid.appendChild(card);
    }
  }

  /* =========================================================
     MASTERY HEATMAP (12x12 GRID)
     ========================================================= */
  function getCellStatusText(fact, isSelectedRow) {
    if (!isSelectedRow) return t('unselected');
    if (fact.attempts === 0) return t('unseen');
    if (fact.mastery >= 80) return `${t('masteredFact')} (${fact.mastery}%)`;
    if (fact.mastery >= 40) return `${t('slowLearning')} (${fact.mastery}%)`;
    return `${t('needsPractice')} (${fact.mastery}%)`;
  }

  function renderHeatmap() {
    const selectedSet = new Set(state.settings.selectedTables);
    const rows = state.settings.heatmapSelectedOnly
      ? [...state.settings.selectedTables].sort((a, b) => a - b)
      : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

    btnHeatmapFilter.textContent = state.settings.heatmapSelectedOnly
      ? t('showingSelected')
      : t('showingAll');
    btnHeatmapFilter.setAttribute('aria-pressed', String(state.settings.heatmapSelectedOnly));

    heatmapTable.replaceChildren();

    const caption = document.createElement('caption');
    caption.className = 'sr-only';
    caption.textContent = t('heatmapCaption');
    heatmapTable.appendChild(caption);

    if (rows.length === 0) {
      const tbody = document.createElement('tbody');
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.className = 'heatmap-empty-cell';
      td.textContent = t('heatmapEmpty');
      tr.appendChild(td);
      tbody.appendChild(tr);
      heatmapTable.appendChild(tbody);
      return;
    }

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    const corner = document.createElement('th');
    corner.scope = 'col';
    corner.textContent = '×';
    headRow.appendChild(corner);
    for (let b = 1; b <= 12; b++) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = String(b);
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    heatmapTable.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const a of rows) {
      const isSelectedRow = selectedSet.has(a);
      const tr = document.createElement('tr');
      const rowHead = document.createElement('th');
      rowHead.scope = 'row';
      rowHead.textContent = String(a);
      if (!isSelectedRow) rowHead.className = 'row-head-inactive';
      tr.appendChild(rowHead);

      for (let b = 1; b <= 12; b++) {
        const fact = getFact(a, b);
        const product = a * b;
        const td = document.createElement('td');
        td.className = 'heatmap-cell';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'heatmap-cell-btn ' + getCellClass(fact) + (isSelectedRow ? '' : ' cell-inactive');
        btn.textContent = String(product);
        btn.setAttribute('aria-label', t('heatmapCellLabel', {
          a,
          b,
          product,
          status: getCellStatusText(fact, isSelectedRow)
        }));

        const inspect = () => {
          const avg = fact.attempts > 0 ? `${(fact.avgTimeMs / 1000).toFixed(1)}s` : '—';

          const head = document.createElement('div');
          head.className = 'inspector-head';

          const factSpan = document.createElement('span');
          factSpan.className = 'inspector-fact';
          factSpan.appendChild(makeFormulaSpan(`${a} × ${b} = ${product}`));
          head.appendChild(factSpan);

          if (!isSelectedRow) {
            const pill = document.createElement('span');
            pill.className = 'inspector-inactive-pill';
            pill.textContent = t('inactive').replace(/^\s*\(|\)\s*$/g, '').trim();
            head.appendChild(pill);
          }

          const makeMetric = (labelKey, valueText) => {
            const wrap = document.createElement('span');
            const strong = document.createElement('strong');
            strong.textContent = t(labelKey);
            wrap.append(strong, document.createTextNode(` ${valueText}`));
            return wrap;
          };

          const metrics = document.createElement('div');
          metrics.className = 'inspector-metrics';
          metrics.append(
            makeMetric('masteryLabel', `${fact.mastery}%`),
            makeMetric('avgTimeLabel', avg),
            makeMetric('countsLabel', `${fact.fastHits} / ${fact.slowHits} / ${fact.misses}`)
          );

          cellInspector.replaceChildren(head, metrics);
        };

        btn.addEventListener('mouseenter', inspect);
        btn.addEventListener('focus', inspect);
        btn.addEventListener('click', inspect);
        td.appendChild(btn);
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    heatmapTable.appendChild(tbody);
  }

  function getCellClass(fact) {
    if (fact.attempts === 0) return 'cell-unseen';
    if (fact.mastery >= 80) return 'cell-mastered';
    if (fact.mastery >= 40) return 'cell-slow';
    return 'cell-weak';
  }

  /* =========================================================
     SETTINGS UI
     ========================================================= */
  function defaultLearnFactor(table) {
    if (table === 7) return 8;
    if (table === 6 || table === 8 || table === 9 || table === 12) return 7;
    return 6;
  }

  function renderLearnHint() {
    if (!learnHintBox) return;
    const product = learnTable * learnFactor;
    const hint = core.getStrategyHint(learnTable, learnFactor);
    const skip = core.getSkipCount(learnTable, learnFactor);

    const factEl = document.createElement('div');
    factEl.className = 'learn-hint-fact math-formula';
    factEl.dir = 'ltr';
    factEl.textContent = `${learnTable} × ${learnFactor} = ${product}`;

    const strategyEl = document.createElement('div');
    strategyEl.className = 'learn-hint-strategy';
    strategyEl.setAttribute('dir', 'auto');
    strategyEl.textContent = t(hint.key, hint.vars);

    const skipEl = makeSkipCountEl('learn-hint-skip', Math.min(learnTable, learnFactor), skip);

    learnHintBox.replaceChildren(factEl, strategyEl, skipEl);
  }

  function renderLearnView() {
    if (!learnTablePicker || !learnFactsGrid) return;

    if (learnTablePicker.childElementCount === 0) {
      for (let n = 1; n <= 12; n++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'table-toggle';
        btn.dataset.table = String(n);
        btn.textContent = String(n);
        btn.addEventListener('click', () => {
          learnTable = n;
          learnFactor = defaultLearnFactor(n);
          renderLearnView();
        });
        learnTablePicker.appendChild(btn);
      }
    }
    learnTablePicker.querySelectorAll('.table-toggle').forEach((btn) => {
      const selected = Number(btn.dataset.table) === learnTable;
      btn.classList.toggle('selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    if (btnLearnPracticeTable) {
      btnLearnPracticeTable.textContent = t('learnPracticeTableBtn', { table: learnTable });
    }

    learnFactsGrid.replaceChildren();
    for (let b = 1; b <= 12; b++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const selected = b === learnFactor;
      btn.className = 'learn-fact-btn' + (selected ? ' selected' : '');
      btn.setAttribute('aria-pressed', String(selected));
      btn.dir = 'ltr';

      const expr = document.createElement('span');
      const op1 = document.createElement('span');
      op1.className = 'learn-fact-op';
      op1.textContent = '×';
      const op2 = document.createElement('span');
      op2.className = 'learn-fact-op';
      op2.textContent = '=';
      expr.append(
        document.createTextNode(`${learnTable} `),
        op1,
        document.createTextNode(` ${b} `),
        op2
      );

      const res = document.createElement('span');
      res.className = 'learn-fact-res';
      res.textContent = String(learnTable * b);

      btn.append(expr, res);
      const selectFact = () => {
        learnFactor = b;
        learnFactsGrid.querySelectorAll('.learn-fact-btn').forEach((el, idx) => {
          const isCurrent = idx + 1 === b;
          el.classList.toggle('selected', isCurrent);
          el.setAttribute('aria-pressed', String(isCurrent));
        });
        renderLearnHint();
      };
      btn.addEventListener('click', selectFact);
      btn.addEventListener('focus', selectFact);
      learnFactsGrid.appendChild(btn);
    }

    renderLearnHint();
  }

  function renderSettings() {
    tableGrid.replaceChildren();
    for (let n = 1; n <= 12; n++) {
      const selected = state.settings.selectedTables.includes(n);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'table-toggle' + (selected ? ' selected' : '');
      btn.setAttribute('aria-pressed', String(selected));
      btn.textContent = String(n);
      btn.addEventListener('click', () => {
        const idx = state.settings.selectedTables.indexOf(n);
        if (idx >= 0) {
          state.settings.selectedTables.splice(idx, 1);
        } else {
          state.settings.selectedTables.push(n);
        }
        state.returnTables = null;
        core.pruneWarmup(state);
        saveState();
        renderSettings();
        updateHUD();
      });
      tableGrid.appendChild(btn);
    }

    targetTimeSlider.value = String(state.settings.targetTime);
    targetTimeSlider.setAttribute('aria-valuetext', `${state.settings.targetTime}s`);
    targetTimeValue.textContent = `${state.settings.targetTime}s`;
    minSlowScoreSlider.value = String(state.settings.minSlowScore);
    minSlowScoreSlider.setAttribute('aria-valuetext', `${state.settings.minSlowScore}%`);
    minSlowScoreValue.textContent = `${state.settings.minSlowScore}%`;
    togglePhoneKeyboard.checked = state.settings.allowPhoneKeyboard;
    toggleNumpad.checked = state.settings.showNumpad;
    toggleTimerBar.checked = state.settings.showTimerBar;
    toggleSound.checked = state.settings.soundEnabled;
    toggleShowHints.checked = state.settings.showHints;
    toggleAutoNextRound.checked = state.settings.autoNextRound;
    if (toggleAnalytics) toggleAnalytics.checked = state.settings.analyticsEnabled;

    roundLengthBtns.querySelectorAll('.round-len-btn').forEach(btn => {
      const isSelected = Number(btn.dataset.round) === state.settings.roundLength;
      btn.classList.toggle('selected', isSelected);
      btn.setAttribute('aria-pressed', String(isSelected));
    });
    practiceSetBtns.querySelectorAll('.practice-set-btn').forEach(btn => {
      const isSelected = Number(btn.dataset.sessions) === state.settings.sessionsPerSitting;
      btn.classList.toggle('selected', isSelected);
      btn.setAttribute('aria-pressed', String(isSelected));
    });
    if (themeBtns) {
      themeBtns.querySelectorAll('.theme-btn').forEach(btn => {
        const isSelected = btn.dataset.themeOpt === (state.settings.theme || 'auto');
        btn.classList.toggle('selected', isSelected);
        btn.setAttribute('aria-pressed', String(isSelected));
      });
    }
  }

  function setAllowPhoneKeyboard(enabled, triggeredInPractice = false) {
    state.settings.allowPhoneKeyboard = enabled;
    if (enabled) {
      state.settings.showNumpad = false;
    } else {
      if (answerInputEl && document.activeElement === answerInputEl && typeof answerInputEl.blur === 'function') {
        answerInputEl.blur();
      }
      state.settings.showNumpad = true;
      if (window.scrollY > 0) window.scrollTo(0, 0);
    }
    saveState();
    syncInputModeUI(enabled && triggeredInPractice);
  }

  /* =========================================================
     EVENT LISTENERS
     ========================================================= */
  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetView = btn.dataset.view;
      switchView(targetView);

      clearRoundCountdown();
      clearPracticeResetTimer();
      stopTimerBar();

      if (targetView === 'learn') {
        renderLearnView();
      } else if (targetView === 'grid') {
        tablesMasteryNote.classList.add('hidden');
        renderMasteryOverview();
        renderHeatmap();
        renderMilestones();
      } else if (targetView === 'settings') {
        renderSettings();
      } else if (targetView === 'practice') {
        if (isRoundComplete() || !currentCard || (!isCheckRound() && !isReviewRound() && !state.settings.selectedTables.includes(currentCard.a))) {
          startNextCard();
        } else {
          cardStartTime = performance.now();
          updateTimerBar();
          if (state.settings.allowPhoneKeyboard) {
            focusPhoneInput();
          }
        }
        if (!state.settings.allowPhoneKeyboard) {
          focusElementQuietly(roundSummary.classList.contains('hidden') ? practiceCard : roundSummary);
        }
      }
    });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (currentCard && !awaitingNext && !isPausedFeedback
        && views.practice.classList.contains('active')) {
        cardStartTime = performance.now();
        updateTimerBar();
      } else if (views.practice.classList.contains('active')
        && !roundSummary.classList.contains('hidden')) {
        syncPracticeDoneTimer(true);
      }
    } else if (document.visibilityState === 'hidden') {
      stopTimerBar();
      clearPracticeResetTimer();
    }
  });

  if (btnAsideTables) {
    btnAsideTables.addEventListener('click', () => {
      switchView('settings');
      clearRoundCountdown();
      clearPracticeResetTimer();
      stopTimerBar();
      renderSettings();
      focusElementQuietly(tableGrid.querySelector('button') || tableGrid);
    });
  }

  if (btnAsideReturnTables) {
    btnAsideReturnTables.addEventListener('click', returnToPreviousTables);
  }

  if (btnLearnPracticeTable) {
    btnLearnPracticeTable.addEventListener('click', () => {
      const shouldStartNew = setFocusedTables([learnTable]);
      switchView('practice');
      renderSettings();
      if (shouldStartNew) {
        startNewRound();
      } else {
        views.practice.classList.remove('summary-active', 'empty-active');
        if (emptyTablesState) emptyTablesState.classList.add('hidden');
        roundSummary.classList.add('hidden');
        practiceCard.classList.remove('hidden');
        updateHUD();
        if (!currentCard) {
          startNextCard();
        } else {
          cardStartTime = performance.now();
          updateTimerBar();
        }
      }
    });
  }

  if (btnEmptyOpenSetup) {
    btnEmptyOpenSetup.addEventListener('click', () => {
      switchView('settings');
      clearRoundCountdown();
      clearPracticeResetTimer();
      stopTimerBar();
      renderSettings();
      const firstTableBtn = tableGrid.querySelector('button');
      focusElementQuietly(firstTableBtn || tableGrid);
    });
  }

  if (themeBtns) {
    themeBtns.addEventListener('click', (e) => {
      const btn = e.target.closest('.theme-btn');
      if (!btn) return;
      const mode = btn.dataset.themeOpt;
      if (mode !== 'auto' && mode !== 'light' && mode !== 'dark') return;
      state.settings.theme = mode;
      saveState();
      applyTheme();
      renderSettings();
    });
  }

  if (colorSchemeQuery) {
    const onSchemeChange = () => {
      if ((state.settings.theme || 'auto') === 'auto') applyTheme();
    };
    if (typeof colorSchemeQuery.addEventListener === 'function') {
      colorSchemeQuery.addEventListener('change', onSchemeChange);
    } else if (typeof colorSchemeQuery.addListener === 'function') {
      colorSchemeQuery.addListener(onSchemeChange);
    }
  }

  submitBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handleSubmit();
  });

  submitBtn.addEventListener('click', (e) => {
    if (e.detail === 0) {
      handleSubmit(e);
    } else {
      e.preventDefault();
    }
  });

  answerForm.addEventListener('submit', handleSubmit);

  function triggerNumpadKey(keyBtn) {
    if (!keyBtn) return;
    const key = keyBtn.dataset.key;

    keyBtn.classList.add('pressed');
    setTimeout(() => keyBtn.classList.remove('pressed'), 90);

    if (key === 'enter') {
      handleSubmit();
      return;
    }
    if (awaitingNext || isPausedFeedback || !currentCard) return;

    if (key === 'del') {
      setCurrentAnswer(currentAnswer.slice(0, -1), true);
    } else if (currentAnswer.length < 3) {
      setCurrentAnswer(currentAnswer + key, true);
    }
  }

  numpad.addEventListener('pointerdown', (e) => {
    const keyBtn = e.target.closest('.num-key');
    if (!keyBtn) return;
    e.preventDefault();
    triggerNumpadKey(keyBtn);
  });

  numpad.addEventListener('click', (e) => {
    if (e.detail !== 0) return;
    const keyBtn = e.target.closest('.num-key');
    if (keyBtn) triggerNumpadKey(keyBtn);
  });

  // Global Physical Keyboard Listener (never hijacks buttons, links, or the summary screen)
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (resetModal.open || (checkConfirmModal && checkConfirmModal.open)) return;
    if (!views.practice.classList.contains('active')) return;
    if (practiceCard.classList.contains('hidden')) return;

    const active = document.activeElement;
    const isAnswerInputFocused = answerInputEl && active === answerInputEl;
    const isInteractiveElement = active && !isAnswerInputFocused && (
      active.tagName === 'INPUT' ||
      active.tagName === 'TEXTAREA' ||
      active.tagName === 'SELECT' ||
      active.tagName === 'BUTTON' ||
      active.tagName === 'A' ||
      (typeof active.closest === 'function' && active.closest('button, a, [role="button"], [contenteditable="true"]'))
    );
    if (isInteractiveElement) return;

    if (isAnswerInputFocused) {
      if (e.key === 'Enter' && (awaitingNext || isPausedFeedback)) {
        e.preventDefault();
        startNextCard();
      } else if (e.key === 'Escape' && !awaitingNext && !isPausedFeedback) {
        e.preventDefault();
        setCurrentAnswer('');
      }
      return;
    }

    const key = normalizeDigits(e.key);
    if (key >= '0' && key <= '9' && key.length === 1) {
      e.preventDefault();
      if (awaitingNext || isPausedFeedback || !currentCard) return;
      if (currentAnswer.length < 3) {
        setCurrentAnswer(currentAnswer + key, true);
      }
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      if (awaitingNext || isPausedFeedback || !currentCard) return;
      setCurrentAnswer(currentAnswer.slice(0, -1), true);
    } else if (e.key === 'Escape' || e.key === 'Delete') {
      e.preventDefault();
      if (awaitingNext || isPausedFeedback || !currentCard) return;
      setCurrentAnswer('', true);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  });

  btnHeatmapFilter.addEventListener('click', () => {
    state.settings.heatmapSelectedOnly = !state.settings.heatmapSelectedOnly;
    saveState();
    renderHeatmap();
  });

  if (btnMilestonesFilter) {
    btnMilestonesFilter.addEventListener('click', () => {
      milestonesUnlockedOnly = !milestonesUnlockedOnly;
      renderMilestones();
    });
  }

  document.getElementById('btn-select-all').addEventListener('click', () => {
    state.settings.selectedTables = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    state.returnTables = null;
    core.pruneWarmup(state);
    saveState();
    renderSettings();
    updateHUD();
  });

  document.getElementById('btn-select-tricky').addEventListener('click', () => {
    state.settings.selectedTables = [6, 7, 8, 9];
    state.returnTables = null;
    core.pruneWarmup(state);
    saveState();
    renderSettings();
    updateHUD();
  });

  document.getElementById('btn-select-clear').addEventListener('click', () => {
    state.settings.selectedTables = [];
    state.returnTables = null;
    core.pruneWarmup(state);
    saveState();
    renderSettings();
    updateHUD();
  });

  targetTimeSlider.addEventListener('input', () => {
    state.settings.targetTime = parseInt(targetTimeSlider.value, 10);
    targetTimeSlider.setAttribute('aria-valuetext', `${state.settings.targetTime}s`);
    targetTimeValue.textContent = `${state.settings.targetTime}s`;
    saveState();
  });

  minSlowScoreSlider.addEventListener('input', () => {
    state.settings.minSlowScore = parseInt(minSlowScoreSlider.value, 10);
    minSlowScoreSlider.setAttribute('aria-valuetext', `${state.settings.minSlowScore}%`);
    minSlowScoreValue.textContent = `${state.settings.minSlowScore}%`;
    saveState();
  });

  togglePhoneKeyboard.addEventListener('change', () => {
    setAllowPhoneKeyboard(togglePhoneKeyboard.checked, false);
  });

  toggleNumpad.addEventListener('change', () => {
    state.settings.showNumpad = toggleNumpad.checked;
    saveState();
    syncInputModeUI(false);
  });

  toggleTimerBar.addEventListener('change', () => {
    state.settings.showTimerBar = toggleTimerBar.checked;
    timerTrack.classList.toggle('hidden', !state.settings.showTimerBar);
    saveState();
  });

  toggleSound.addEventListener('change', () => {
    state.settings.soundEnabled = toggleSound.checked;
    saveState();
  });

  toggleShowHints.addEventListener('change', () => {
    state.settings.showHints = toggleShowHints.checked;
    saveState();
  });

  if (toggleAnalytics) {
    toggleAnalytics.addEventListener('change', () => {
      state.settings.analyticsEnabled = toggleAnalytics.checked;
      saveState();
    });
  }

  btnStayHere.addEventListener('click', () => {
    clearRoundCountdown();
  });

  toggleAutoNextRound.addEventListener('change', () => {
    state.settings.autoNextRound = toggleAutoNextRound.checked;
    saveState();
    if (!toggleAutoNextRound.checked) clearRoundCountdown();
  });

  roundLengthBtns.addEventListener('click', (e) => {
    const btn = e.target.closest('.round-len-btn');
    if (!btn) return;
    const length = Number(btn.dataset.round);
    if (![10, 15, 20, 30].includes(length)) return;
    state.settings.roundLength = length;
    if (!state.round.queue) {
      state.round.total = Math.max(length, state.round.answered);
      if (core.isRoundComplete(state)) {
        core.countCompletedRound(state, Date.now());
      } else {
        state.round.finalized = false;
      }
    }
    saveState();
    renderSettings();
    updateRoundProgress();
  });

  practiceSetBtns.addEventListener('click', (e) => {
    const btn = e.target.closest('.practice-set-btn');
    if (!btn) return;
    const sessions = Number(btn.dataset.sessions);
    if (![1, 2, 3, 5, 10].includes(sessions)) return;
    state.settings.sessionsPerSitting = sessions;
    if (!isCheckRound() && !isReviewRound() && core.isRoundComplete(state) && state.round.finalized) {
      core.resetPracticeIfExpired(state, Date.now());
      state.round.done = core.isPracticeDone(state);
    }
    saveState();
    renderSettings();
  });

  btnNewRound.addEventListener('click', () => {
    startNewRound();
  });

  btnRetryMissed.addEventListener('click', () => {
    startNewRound(state.round.missed);
  });

  languageSelect.addEventListener('change', () => {
    if (!hasLocale(languageSelect.value)) return;
    activeLocale = languageSelect.value;
    state.settings.locale = activeLocale;
    saveState();
    applyTranslations();
    updateInputModeLabels();
    updateHUD();
    updateRoundProgress();
    if (views.learn && views.learn.classList.contains('active')) {
      renderLearnView();
    }
    if (views.grid.classList.contains('active')) {
      renderMasteryOverview();
      renderHeatmap();
      renderMilestones();
    }
    if (currentCard) {
      renderFactStatus();
      setSubmitButtonsState(awaitingNext);
      if (lastFeedback && (isPausedFeedback || awaitingNext)) {
        renderAnswerFeedback(lastFeedback.result, lastFeedback.userAnswer);
      } else if (feedbackBanner.classList.contains('empty')) {
        clearFeedbackTip();
        feedbackBanner.textContent = state.settings.showNumpad
          ? t('feedbackPromptNumpad')
          : (state.settings.allowPhoneKeyboard ? t('feedbackKeyboard') : t('feedbackDesktop'));
      }
    } else if (practiceCard.classList.contains('hidden')) {
      renderRoundSummary();
    } else {
      mathPrompt.textContent = t('selectSetup');
      renderFactStatus();
      feedbackBanner.className = 'feedback-banner empty';
      feedbackBanner.textContent = t('openSetup');
    }
  });

  // Reset Progress Native Dialog
  document.getElementById('btn-open-reset').addEventListener('click', () => {
    resetModal.showModal();
  });

  document.getElementById('btn-cancel-reset').addEventListener('click', () => {
    resetModal.close();
  });

  document.getElementById('btn-confirm-reset').addEventListener('click', () => {
    const keepSettings = { ...state.settings };
    state = createDefaultState();
    state.settings = keepSettings;
    saveState();
    resetModal.close();
    clearTimeout(autoAdvanceTimer);
    stopTimerBar();
    clearRoundCountdown();
    clearPracticeResetTimer();
    clearMilestoneToasts();
    clearFeedbackTip();
    awaitingNext = false;
    isPausedFeedback = false;
    lastFeedback = null;
    currentCard = null;
    lastCardKey = null;
    setCurrentAnswer('');
    setSubmitButtonsState(false);
    core.startRound(state);
    views.practice.classList.remove('summary-active', 'empty-active');
    if (emptyTablesState) emptyTablesState.classList.add('hidden');
    roundSummary.classList.add('hidden');
    practiceCard.classList.remove('hidden');
    updateHUD();
    updateRoundProgress();
    if (views.learn && views.learn.classList.contains('active')) {
      renderLearnView();
    }
    if (views.grid.classList.contains('active')) {
      renderMasteryOverview();
      renderHeatmap();
      renderMilestones();
    }
    if (views.practice.classList.contains('active')) {
      startNextCard();
    }
  });

  resetModal.addEventListener('click', (e) => {
    if (e.target === resetModal) resetModal.close();
  });

  if (checkConfirmModal) {
    btnCancelCheck.addEventListener('click', () => {
      pendingCheckTable = null;
      checkConfirmModal.close();
    });

    btnConfirmCheck.addEventListener('click', () => {
      const table = pendingCheckTable;
      pendingCheckTable = null;
      checkConfirmModal.close();
      if (table !== null) {
        startTableCheckRound(table);
      }
    });

    checkConfirmModal.addEventListener('click', (e) => {
      if (e.target === checkConfirmModal) {
        pendingCheckTable = null;
        checkConfirmModal.close();
      }
    });

    checkConfirmModal.addEventListener('close', () => {
      pendingCheckTable = null;
    });
  }

  /* =========================================================
     INITIALIZE APP
     ========================================================= */
  applyUrlLaunchParams();
  applyTheme();
  applyTranslations();
  renderSettings();
  syncInputModeUI(false);
  updateHUD();
  if (core.resetPracticeIfExpired(state, Date.now())) {
    saveState();
  }
  if (state.round.total > 0) {
    startNextCard();
  } else {
    startNewRound();
  }
})();
