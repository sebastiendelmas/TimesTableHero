/*
 * Times Table Hero: print trigger for printable multiplication chart pages.
 * Copyright (C) 2026 Sebastien Delmas
 * SPDX-License-Identifier: GPL-3.0-or-later (see LICENSE)
 */
(() => {
  'use strict';

  function bindPrintButtons() {
    document.querySelectorAll('[data-print-page]').forEach((btn) => {
      btn.addEventListener('click', () => window.print());
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindPrintButtons, { once: true });
  } else {
    bindPrintButtons();
  }
})();
