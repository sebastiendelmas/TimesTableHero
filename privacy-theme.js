/*
 * Applies the user's saved theme preference on privacy.html before first paint
 * so in-page anchors (such as the Skip to content link) never override it.
 * Copyright (C) 2026 Sebastien Delmas
 * SPDX-License-Identifier: GPL-3.0-or-later (see LICENSE)
 */
(() => {
  'use strict';

  let mode = null;
  try {
    const raw = localStorage.getItem('times_table_hero_v1');
    const parsed = raw ? JSON.parse(raw) : null;
    const saved = parsed && parsed.settings ? parsed.settings.theme : null;
    if (saved === 'light' || saved === 'dark') mode = saved;
  } catch (_) {
    // Storage unavailable (private mode or blocked): fall back to the anchor and media query
  }

  // Without a saved preference the CSS falls back to the link's #theme-… anchors.
  // Resolving them here as well keeps the applied theme stable once the Skip to
  // content link replaces the fragment, and keeps theme-color in step with it.
  const hash = window.location.hash;
  const hashMode = hash === '#theme-dark' ? 'dark' : (hash === '#theme-light' ? 'light' : null);
  const effective = mode || hashMode;
  if (effective) {
    document.documentElement.dataset.theme = effective;
  }

  const prefersDark = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = effective ? effective === 'dark' : prefersDark;
  const meta = document.getElementById('meta-theme-color');
  if (meta) {
    meta.setAttribute('content', isDark ? '#0b1120' : '#4338ca');
  }
})();
