/* =========================================================
   TIMES TABLE HERO — CORE APPLICATION LOGIC (ZERO CDN)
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

  function detectBrowserLocale() {
    const preferred = (navigator.languages && navigator.languages.length
      ? navigator.languages
      : [navigator.language || 'en']);
    for (const language of preferred) {
      const code = String(language).toLowerCase().split('-')[0];
      if (LOCALES[code]) return code;
    }
    return 'en';
  }

  function t(key, vars = {}) {
    let text = (LOCALES[activeLocale] && LOCALES[activeLocale][key])
      || LOCALES.en[key]
      || key;
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
    return text;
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
  const navBtns = document.querySelectorAll('.nav-btn');
  const views = {
    practice: document.getElementById('view-practice'),
    grid: document.getElementById('view-grid'),
    settings: document.getElementById('view-settings')
  };

  const hudStreak = document.getElementById('hud-streak');
  const hudScore = document.getElementById('hud-score');
  const hudTime = document.getElementById('hud-time');
  const hudMastery = document.getElementById('hud-mastery');

  const timerTrack = document.getElementById('timer-track');
  const timerFill = document.getElementById('timer-fill');
  const activeTablesLabel = document.getElementById('active-tables-label');
  const btnQuickKeyboard = document.getElementById('btn-quick-keyboard');
  const factStatusBadge = document.getElementById('fact-status-badge');
  const mathPrompt = document.getElementById('math-prompt');
  const answerForm = document.getElementById('answer-form');
  const answerSlot = document.getElementById('answer-slot');
  const submitBtn = document.getElementById('submit-btn');
  const keyboardOnlyHint = document.getElementById('keyboard-only-hint');
  const feedbackBanner = document.getElementById('feedback-banner');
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

  /* =========================================================
     WEB AUDIO SYNTHESIZER (Zero External Audio Files)
     ========================================================= */
  function playSound(type) {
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
      div.setAttribute('aria-hidden', 'false');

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
          setCurrentAnswer('');
        }
      });
      clearBtn.addEventListener('click', (e) => {
        if (e.detail === 0 && !awaitingNext && !isPausedFeedback) {
          setCurrentAnswer('');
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

  function setCurrentAnswer(val) {
    currentAnswer = normalizeDigits(val).replace(/\D/g, '').slice(0, 3);
    if (answerInputEl) {
      answerInputEl.value = currentAnswer;
    }
    if (answerDisplayEl) {
      updateAnswerDisplayUI();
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
  }

  function syncInputModeUI(shouldFocusInput = false) {
    const phoneOn = state.settings.allowPhoneKeyboard;
    const numpadOn = state.settings.showNumpad;

    updateInputModeLabels();
    numpad.classList.toggle('hidden', !numpadOn);
    keyboardOnlyHint.classList.toggle('hidden', phoneOn || numpadOn);

    togglePhoneKeyboard.checked = phoneOn;
    toggleNumpad.checked = numpadOn;

    renderAnswerControl(shouldFocusInput);
  }

  function updateInputModeLabels() {
    const phoneOn = state.settings.allowPhoneKeyboard;
    btnQuickKeyboard.textContent = phoneOn ? `⌨️ ${t('phoneOn')}` : `📱 ${t('phoneOff')}`;
    btnQuickKeyboard.classList.toggle('kb-on', phoneOn);
    btnQuickKeyboard.setAttribute('aria-pressed', String(phoneOn));
    if (answerInputEl) answerInputEl.setAttribute('aria-label', t('feedbackKeyboard'));
    if (clearInlineBtnEl) clearInlineBtnEl.setAttribute('aria-label', t('clear'));
  }

  function setSubmitButtonsState(isNext) {
    if (isNext) {
      submitBtn.textContent = t('next');
      submitBtn.classList.remove('btn-primary');
      submitBtn.classList.add('btn-next');
      numpadSubmitKey.textContent = t('next');
      numpadSubmitKey.classList.add('next-state');
      numpadSubmitKey.setAttribute('aria-label', t('next'));
    } else {
      submitBtn.textContent = t('check');
      submitBtn.classList.add('btn-primary');
      submitBtn.classList.remove('btn-next');
      numpadSubmitKey.textContent = '✓';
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

  function startNextCard() {
    clearTimeout(autoAdvanceTimer);
    stopTimerBar();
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
      mathPrompt.textContent = t('selectSetup');
      factStatusBadge.textContent = t('noTables');
      submitBtn.disabled = true;
      updateAnswerDisplayUI();
      feedbackBanner.className = 'feedback-banner empty';
      feedbackBanner.textContent = t('openSetup');
      emitIdleIfReady();
      return;
    }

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
      title.textContent = `${t('slowAnswer')} ⏱️ ${result.score}%`;
      const sub = document.createElement('div');
      sub.className = 'feedback-sub';
      sub.textContent = t('slowAnswerHelp', {
        time: result.elapsedSec.toFixed(1),
        target: state.settings.targetTime
      });
      nodes.push(title, sub);
    } else {
      feedbackBanner.className = 'feedback-banner wrong';
      const title = document.createElement('div');
      title.append(
        document.createTextNode(`${t('wrongAnswer')} `),
        makeFormulaSpan(`${currentCard.a} × ${currentCard.b} = ${correctAnswer}`)
      );
      const sub = document.createElement('div');
      sub.className = 'feedback-sub';
      sub.textContent = t('wrongHelp', { answer: userAnswer });
      nodes.push(title, sub);

      if (state.settings.showHints) {
        const hint = getStrategyHint(currentCard.a, currentCard.b);
        const hintEl = document.createElement('div');
        hintEl.className = 'feedback-hint';
        hintEl.textContent = `💡 ${t(hint.key, hint.vars)}`;
        const skipEl = document.createElement('div');
        skipEl.className = 'feedback-skip';
        skipEl.textContent = t('hintSkip', {
          n: Math.min(currentCard.a, currentCard.b),
          skip: getSkipCount(currentCard.a, currentCard.b)
        });
        nodes.push(hintEl, skipEl);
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

  function isReviewRound() {
    return Array.isArray(state.round.queue);
  }

  function showRoundSummary() {
    const alreadyShowing = !roundSummary.classList.contains('hidden');
    clearTimeout(autoAdvanceTimer);
    stopTimerBar();
    awaitingNext = false;
    isPausedFeedback = false;
    currentCard = null;
    lastCardKey = null;
    setCurrentAnswer('');
    setSubmitButtonsState(false);

    if (!alreadyShowing) {
      if (!isReviewRound()) {
        state.round.done = core.isPracticeDone(state);
        const stats = core.roundSummaryStats(state);
        state.round.praise = core.buildPraise(state.lastRound, stats.accuracy);
        state.lastRound = { accuracy: stats.accuracy, score: stats.avgScore };
        playSound('complete');
        if (state.round.done) {
          clearRoundCountdown();
        } else {
          startRoundCountdown();
        }
      } else {
        state.round.praise = null;
        clearRoundCountdown();
      }
    }

    practiceCard.classList.add('hidden');
    roundSummary.classList.remove('hidden');
    renderRoundSummary();
    saveState();

    if (window.scrollY > 0) window.scrollTo(0, 0);
    focusElementQuietly(roundSummary);
    emitIdleIfReady();
  }

  function renderRoundSummary() {
    const round = state.round;
    const stats = core.roundSummaryStats(state);

    if (isReviewRound()) {
      summaryTrophy.textContent = '💪';
      summaryTitle.textContent = t('reviewDone');
      summarySub.classList.remove('hidden');
      summarySub.textContent = round.missed.length === 0
        ? t('reviewAllFixed')
        : t('reviewStillMissed', { count: round.missed.length });
      summaryStats.classList.add('hidden');
      summaryMissedBlock.classList.add('hidden');
      summaryPraise.classList.add('hidden');
      summaryDone.classList.add('hidden');
      btnRetryMissed.classList.add('hidden');
      btnNewRound.textContent = t('backToPractice');
      return;
    }

    summaryTrophy.textContent = '🏆';
    summaryTitle.textContent = t('roundComplete');
    summarySub.classList.add('hidden');
    summaryStats.classList.remove('hidden');
    summaryMissedBlock.classList.remove('hidden');
    if (round.done) {
      summaryDone.classList.remove('hidden');
      btnNewRound.textContent = t('keepPracticing');
    } else {
      summaryDone.classList.add('hidden');
      btnNewRound.textContent = t('newRound');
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

    summaryMissedList.replaceChildren();
    if (round.missed.length === 0) {
      const note = document.createElement('div');
      note.className = 'summary-missed-empty';
      note.textContent = t('noMissed');
      summaryMissedList.appendChild(note);
      btnRetryMissed.classList.add('hidden');
    } else {
      btnRetryMissed.classList.remove('hidden');
      btnRetryMissed.textContent = t('retryMissed', { count: round.missed.length });
      for (const item of round.missed) {
        const chip = document.createElement('div');
        chip.className = 'missed-chip math-formula';
        chip.dir = 'ltr';
        chip.textContent = `${item.a} × ${item.b} = ${item.a * item.b}`;
        summaryMissedList.appendChild(chip);
      }
    }
  }

  function startNewRound(retryFacts = null) {
    clearRoundCountdown();
    core.startRound(state, retryFacts);
    lastCardKey = null;

    roundSummary.classList.add('hidden');
    practiceCard.classList.remove('hidden');
    saveState();
    startNextCard();
    if (!state.settings.allowPhoneKeyboard && views.practice.classList.contains('active') && !practiceCard.classList.contains('hidden')) {
      focusElementQuietly(practiceCard);
    }
  }

  /* =========================================================
     HUD & LABELS
     ========================================================= */
  function updateHUD() {
    hudStreak.textContent = `${state.session.streak} 🔥`;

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
    if (pool.length === 0) {
      hudMastery.textContent = '0 / 0';
      activeTablesLabel.textContent = t('noTablesSelected');
    } else {
      let masteredCount = 0;
      for (const item of pool) {
        if (getFact(item.a, item.b).mastery >= 80) {
          masteredCount += 1;
        }
      }
      hudMastery.textContent = `${masteredCount} / ${pool.length}`;

      const sorted = [...state.settings.selectedTables].sort((a, b) => a - b);
      if (sorted.length === 12) {
        activeTablesLabel.textContent = `${t('tables')}: ${t('allTablesRange')}`;
      } else {
        activeTablesLabel.textContent = t('tablesRange', { tables: sorted.join(', ') });
      }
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

          const factSpan = document.createElement('span');
          factSpan.className = 'inspector-fact';
          factSpan.appendChild(makeFormulaSpan(`${a} × ${b} = ${product}`));
          if (!isSelectedRow) {
            const note = document.createElement('span');
            note.textContent = t('inactive');
            factSpan.appendChild(note);
          }

          const makeMetric = (labelKey, valueText) => {
            const wrap = document.createElement('span');
            const strong = document.createElement('strong');
            strong.textContent = t(labelKey);
            wrap.append(strong, document.createTextNode(` ${valueText}`));
            return wrap;
          };

          cellInspector.replaceChildren(
            factSpan,
            makeMetric('masteryLabel', `${fact.mastery}%`),
            makeMetric('avgTimeLabel', avg),
            makeMetric('countsLabel', `${fact.fastHits} / ${fact.slowHits} / ${fact.misses}`)
          );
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
      navBtns.forEach(b => {
        const isActive = b === btn;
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

      clearRoundCountdown();
      stopTimerBar();

      if (targetView === 'grid') {
        renderHeatmap();
      } else if (targetView === 'settings') {
        renderSettings();
      } else if (targetView === 'practice') {
        if (isRoundComplete() || !currentCard || !state.settings.selectedTables.includes(currentCard.a)) {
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
    if (document.visibilityState === 'visible'
      && currentCard && !awaitingNext && !isPausedFeedback
      && views.practice.classList.contains('active')) {
      cardStartTime = performance.now();
      updateTimerBar();
    } else if (document.visibilityState === 'hidden') {
      stopTimerBar();
    }
  });

  btnQuickKeyboard.addEventListener('click', () => {
    const nextVal = !state.settings.allowPhoneKeyboard;
    setAllowPhoneKeyboard(nextVal, true);
  });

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
      setCurrentAnswer(currentAnswer.slice(0, -1));
    } else if (currentAnswer.length < 3) {
      setCurrentAnswer(currentAnswer + key);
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
    if (resetModal.open) return;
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
        setCurrentAnswer(currentAnswer + key);
      }
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      if (awaitingNext || isPausedFeedback || !currentCard) return;
      setCurrentAnswer(currentAnswer.slice(0, -1));
    } else if (e.key === 'Escape' || e.key === 'Delete') {
      e.preventDefault();
      if (awaitingNext || isPausedFeedback || !currentCard) return;
      setCurrentAnswer('');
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

  document.getElementById('btn-select-all').addEventListener('click', () => {
    state.settings.selectedTables = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    core.pruneWarmup(state);
    saveState();
    renderSettings();
    updateHUD();
  });

  document.getElementById('btn-select-tricky').addEventListener('click', () => {
    state.settings.selectedTables = [6, 7, 8, 9];
    core.pruneWarmup(state);
    saveState();
    renderSettings();
    updateHUD();
  });

  document.getElementById('btn-select-clear').addEventListener('click', () => {
    state.settings.selectedTables = [];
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
      core.countCompletedRound(state, Date.now());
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
    if (!LOCALES[languageSelect.value]) return;
    activeLocale = languageSelect.value;
    state.settings.locale = activeLocale;
    saveState();
    applyTranslations();
    updateInputModeLabels();
    updateHUD();
    updateRoundProgress();
    if (currentCard) {
      renderFactStatus();
      setSubmitButtonsState(awaitingNext);
      if (lastFeedback && (isPausedFeedback || awaitingNext)) {
        renderAnswerFeedback(lastFeedback.result, lastFeedback.userAnswer);
      } else if (feedbackBanner.classList.contains('empty')) {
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
    awaitingNext = false;
    isPausedFeedback = false;
    lastFeedback = null;
    currentCard = null;
    lastCardKey = null;
    setCurrentAnswer('');
    setSubmitButtonsState(false);
    core.startRound(state);
    roundSummary.classList.add('hidden');
    practiceCard.classList.remove('hidden');
    updateHUD();
    updateRoundProgress();
    renderHeatmap();
    if (views.practice.classList.contains('active')) {
      startNextCard();
    }
  });

  resetModal.addEventListener('click', (e) => {
    if (e.target === resetModal) resetModal.close();
  });

  /* =========================================================
     INITIALIZE APP
     ========================================================= */
  applyTranslations();
  renderSettings();
  syncInputModeUI(false);
  updateHUD();
  core.touchPractice(state, Date.now());
  if (state.round.total > 0) {
    startNextCard();
  } else {
    startNewRound();
  }
})();
