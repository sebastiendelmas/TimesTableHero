/*
 * Generates static, crawlable SEO companion pages for Times Table Hero:
 * - table-2.html ... table-12.html (English)
 * - table-de-2.html ... table-de-12.html (French)
 * - chart.html & tableau-de-multiplication.html (Printable 12x12 charts)
 * - 404.html (Branded not-found page)
 * Copyright (C) 2026 Sebastien Delmas
 * SPDX-License-Identifier: GPL-3.0-or-later (see LICENSE)
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const BASE_URL = 'https://multiplications.pro';
const OG_IMAGE = `${BASE_URL}/og-card.png`;

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function jsonLdScript(data) {
  return `<script type="application/ld+json">\n${JSON.stringify(data, null, 2)}\n  </script>`;
}

function headerHtml({ lang, brandName, backHref, backLabel, switchHref, switchLang, switchLabel }) {
  const switchBtn = switchHref
    ? `\n        <a class="lang-switch-btn" href="${switchHref}" hreflang="${switchLang}" lang="${switchLang}">${escapeHtml(switchLabel)}</a>`
    : '';
  return `<header class="privacy-header">
      <div class="privacy-brand">
        <div class="privacy-brand-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" focusable="false">
            <path d="M7 7l10 10M17 7L7 17" />
          </svg>
        </div>
        <span class="privacy-brand-name">${escapeHtml(brandName)}</span>
      </div>
      <div class="header-actions">
        <a class="privacy-back-btn" href="${backHref}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <path d="M19 12H5" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          <span>${escapeHtml(backLabel)}</span>
        </a>${switchBtn}
      </div>
    </header>`;
}

const LICENSE_COMMENT = `<!--
  Times Table Hero (https://github.com/sebastiendelmas/TimesTableHero)
  Copyright (C) 2026 Sebastien Delmas
  SPDX-License-Identifier: GPL-3.0-or-later (see LICENSE)
  Inline UI SVG icons include paths from Feather Icons (MIT); see THIRD_PARTY_NOTICES.md.
-->`;

const TABLE_GUIDES = {
  2: {
    en: {
      intro: 'The 2 times table is pure doubling. Every answer is an even number ending in 0, 2, 4, 6, or 8.',
      tricks: [
        { badge: 'Double it', text: 'To multiply any number by 2, simply add the number to itself.', formula: '2 × 7 = 7 + 7 = 14' },
        { badge: 'Even pattern', text: 'Every product is even, so the ones digit repeats 2, 4, 6, 8, 0.', formula: '2, 4, 6, 8, 10, 12…' },
        { badge: 'Flip the order', text: 'Use doubles to unlock bigger tables like ×4 and ×8 later.', formula: '2 × 9 = 9 × 2 = 18' }
      ],
      spotlight: 'Warm up with 2 × 6 = 12, 2 × 7 = 14, 2 × 8 = 16, and 2 × 9 = 18 so doubling feels instant.'
    },
    fr: {
      intro: 'La table de 2 correspond simplement au double (CE1). Tous les résultats sont des nombres pairs qui finissent par 0, 2, 4, 6 ou 8.',
      tricks: [
        { badge: 'Prendre le double', text: 'Multiplier par 2 revient à additionner le nombre avec lui-même.', formula: '2 × 7 = 7 + 7 = 14' },
        { badge: 'Suite paire', text: 'Le chiffre des unités suit toujours la boucle 2, 4, 6, 8, 0.', formula: '2, 4, 6, 8, 10, 12…' },
        { badge: 'Base pour ×4 et ×8', text: 'Bien maîtriser les doubles accélère ensuite les tables de 4 et de 8.', formula: '2 × 9 = 9 × 2 = 18' }
      ],
      spotlight: 'Exercez surtout 2 × 6 = 12, 2 × 7 = 14, 2 × 8 = 16 et 2 × 9 = 18 pour automatiser les doubles.'
    }
  },
  3: {
    en: {
      intro: 'The 3 times table builds directly on doubling. A handy check: the digits of every answer add up to a multiple of 3.',
      tricks: [
        { badge: 'Double + one more', text: 'Double the number, then add one more group of the same number.', formula: '3 × 8 = (2 × 8) + 8 = 24' },
        { badge: 'Digit sum check', text: 'Add the digits of any result: the sum is always divisible by 3.', formula: '27 → 2 + 7 = 9' },
        { badge: 'Skip-count rhythm', text: 'Count up by threes in small chunks to build steady recall.', formula: '3, 6, 9, 12, 15, 18…' }
      ],
      spotlight: 'Learners most often hesitate on 3 × 7 = 21, 3 × 8 = 24, and 3 × 12 = 36.'
    },
    fr: {
      intro: 'La table de 3 (CE2) prolonge les doubles. Astuce de vérification : la somme des chiffres du résultat est toujours un multiple de 3.',
      tricks: [
        { badge: 'Double + le nombre', text: 'Calculez le double du nombre puis ajoutez-le une fois de plus.', formula: '3 × 8 = 16 + 8 = 24' },
        { badge: 'Preuve par 3', text: 'Additionnez les chiffres du résultat : on obtient un multiple de 3.', formula: '27 → 2 + 7 = 9' },
        { badge: 'Compter de 3 en 3', text: 'Répétez la comptine par petits paliers pour fixer la cadence.', formula: '3, 6, 9, 12, 15, 18…' }
      ],
      spotlight: 'Les calculs les plus souvent confondus sont 3 × 7 = 21, 3 × 8 = 24 et 3 × 9 = 27.'
    }
  },
  4: {
    en: {
      intro: 'The 4 times table is just doubling twice. If you know your 2s, you already know every 4s fact.',
      tricks: [
        { badge: 'Double, then double', text: 'Multiply by 2 to get halfway, then double that result again.', formula: '4 × 7 = (7 × 2) × 2 = 28' },
        { badge: 'Always even', text: 'Every answer in the 4 times table is an even number.', formula: '4, 8, 12, 16, 20, 24…' },
        { badge: '×5 minus one group', text: 'For larger facts, jump to ×5 and subtract one group.', formula: '4 × 9 = 45 − 9 = 36' }
      ],
      spotlight: 'Give extra reps to 4 × 6 = 24, 4 × 7 = 28, 4 × 8 = 32, and 4 × 9 = 36.'
    },
    fr: {
      intro: 'La table de 4 (CE2) consiste à doubler deux fois de suite. Si la table de 2 est acquise, celle de 4 devient très rapide.',
      tricks: [
        { badge: 'Double du double', text: 'Doublez une première fois, puis doublez le résultat obtenu.', formula: '4 × 7 = 14 × 2 = 28' },
        { badge: 'Toujours pair', text: 'Tous les résultats de la table de 4 sont des nombres pairs.', formula: '4, 8, 12, 16, 20, 24…' },
        { badge: '×5 moins une fois', text: 'Pour 4 × 8 ou 4 × 9, partez de ×5 et retirez une fois le nombre.', formula: '4 × 9 = 45 − 9 = 36' }
      ],
      spotlight: 'Insistez particulièrement sur 4 × 6 = 24, 4 × 7 = 28, 4 × 8 = 32 et 4 × 9 = 36.'
    }
  },
  5: {
    en: {
      intro: 'The 5 times table is one of the fastest to master because every result ends in either 0 or 5.',
      tricks: [
        { badge: 'Half of ×10', text: 'Add a zero (multiply by 10) and divide the answer in half.', formula: '5 × 8 = 80 ÷ 2 = 40' },
        { badge: '0 or 5 ending', text: 'Even numbers × 5 end in 0; odd numbers × 5 end in 5.', formula: '5 × 6 = 30 · 5 × 7 = 35' },
        { badge: 'Clock face trick', text: 'Each hour mark on an analog clock is 5 minutes.', formula: '5 × 9 = 45 minutes' }
      ],
      spotlight: 'Notice how ×5 serves as a stepping stone to solve ×6, ×7, and ×4 facts quickly.'
    },
    fr: {
      intro: 'La table de 5 (CE1–CE2) est très simple à retenir : chaque résultat se termine par 0 ou par 5.',
      tricks: [
        { badge: 'Moitié de ×10', text: 'Multipliez par 10 puis prenez la moitié du résultat.', formula: '5 × 8 = 80 ÷ 2 = 40' },
        { badge: 'Finit par 0 ou 5', text: 'Nombre pair : finit par 0. Nombre impair : finit par 5.', formula: '5 × 6 = 30 · 5 × 7 = 35' },
        { badge: 'Repère de l’horloge', text: 'Chaque chiffre d’une horloge représente 5 minutes.', formula: '5 × 9 = 45 minutes' }
      ],
      spotlight: 'La table de 5 sert de point d’appui fiable pour calculer rapidement ×6 et ×7.'
    }
  },
  6: {
    en: {
      intro: 'The 6 times table opens the tricky 6–9 zone. Split each fact into ×5 plus one group, or double the matching ×3 fact.',
      tricks: [
        { badge: '×5 + one more', text: 'Calculate ×5 first, then add one more group of the number.', formula: '6 × 7 = 35 + 7 = 42' },
        { badge: 'Double ×3', text: 'Multiply by 3 and double the answer for fast mental recall.', formula: '6 × 8 = (3 × 8) × 2 = 48' },
        { badge: 'Even-digit pattern', text: 'For 6 × an even digit (2, 4, 6, 8), the answer ends in that same digit.', formula: '6 × 4 = 24 · 6 × 8 = 48' }
      ],
      spotlight: 'Focus on the three classic sticking points: 6 × 7 = 42, 6 × 8 = 48, and 6 × 9 = 54.'
    },
    fr: {
      intro: 'La table de 6 (CE2–CM1) marque l’entrée dans les tables difficiles. Décomposez en ×5 plus une fois le nombre, ou doublez la table de 3.',
      tricks: [
        { badge: '×5 + le nombre', text: 'Calculez d’abord ×5 puis ajoutez une fois le nombre.', formula: '6 × 7 = 35 + 7 = 42' },
        { badge: 'Double de ×3', text: 'Multipliez par 3 puis prenez simplement le double.', formula: '6 × 8 = 24 × 2 = 48' },
        { badge: 'Même chiffre final', text: 'Avec un chiffre pair (2, 4, 6, 8), le résultat finit par ce même chiffre.', formula: '6 × 4 = 24 · 6 × 8 = 48' }
      ],
      spotlight: 'Concentrez vos révisions sur 6 × 7 = 42, 6 × 8 = 48 et 6 × 9 = 54.'
    }
  },
  7: {
    en: {
      intro: 'The 7 times table feels intimidating at first, yet most of its facts already live in earlier tables. Flip the order and only a few new facts remain.',
      tricks: [
        { badge: '×5 + ×2 split', text: 'Break 7 into 5 + 2, calculate both easy parts, and add them together.', formula: '7 × 8 = 40 + 16 = 56' },
        { badge: 'Flip the order', text: 'Swap the factors whenever the paired table feels easier to recall.', formula: '7 × 4 = 4 × 7 = 28' },
        { badge: '5-6-7-8 rhyme', text: 'Picture the sequence 5, 6, 7, 8 to lock in the trickiest fact.', formula: '56 = 7 × 8' }
      ],
      spotlight: 'Most hesitation happens on 7 × 6 = 42, 7 × 7 = 49, and 7 × 8 = 56. Drill those daily in short rounds.'
    },
    fr: {
      intro: 'La table de 7 (CE2–CM1) impressionne souvent, mais la plupart de ses résultats sont déjà connus via les autres tables. Il ne reste que quelques calculs clés à fixer.',
      tricks: [
        { badge: 'Décomposer en 5 + 2', text: 'Calculez ×5 et ×2 séparément, puis additionnez les deux résultats.', formula: '7 × 8 = 40 + 16 = 56' },
        { badge: 'Inverser les facteurs', text: 'Retournez la multiplication si l’autre table est plus familière.', formula: '7 × 4 = 4 × 7 = 28' },
        { badge: 'Suite 5-6-7-8', text: 'Mémorisez la suite consécutive 5, 6, 7, 8 pour ne plus oublier 7 × 8.', formula: '56 = 7 × 8' }
      ],
      spotlight: 'Les trois calculs à réviser en priorité sont 7 × 6 = 42, 7 × 7 = 49 et 7 × 8 = 56.'
    }
  },
  8: {
    en: {
      intro: 'The 8 times table is either doubling three times or subtracting two groups from ×10. Both shortcuts stay reliable under pressure.',
      tricks: [
        { badge: 'Double 3 times', text: 'Double, double again, and double a third time to reach ×8.', formula: '8 × 6 = 12 → 24 → 48' },
        { badge: '×10 minus ×2', text: 'Multiply by 10 and subtract the double for larger numbers.', formula: '8 × 9 = 90 − 18 = 72' },
        { badge: 'Ones digit countdown', text: 'The ones digit drops by 2 each step: 8, 6, 4, 2, 0.', formula: '8, 16, 24, 32, 40…' }
      ],
      spotlight: 'Keep a close eye on 8 × 6 = 48, 8 × 7 = 56, 8 × 8 = 64, and 8 × 9 = 72.'
    },
    fr: {
      intro: 'La table de 8 (CE2–CM2) se calcule en doublant trois fois de suite, ou en faisant ×10 moins ×2.',
      tricks: [
        { badge: 'Doubler 3 fois', text: 'Prenez le double, puis le double, puis encore le double.', formula: '8 × 6 = 12 → 24 → 48' },
        { badge: '×10 moins ×2', text: 'Multipliez par 10 puis retirez le double du nombre.', formula: '8 × 9 = 90 − 18 = 72' },
        { badge: 'Unités de 2 en 2', text: 'Le chiffre des unités diminue de 2 à chaque étape : 8, 6, 4, 2, 0.', formula: '8, 16, 24, 32, 40…' }
      ],
      spotlight: 'Automatisez surtout 8 × 6 = 48, 8 × 7 = 56, 8 × 8 = 64 et 8 × 9 = 72.'
    }
  },
  9: {
    en: {
      intro: 'The 9 times table has the clearest shortcuts in multiplication. Use ×10 minus one group, and double-check by adding the digits.',
      tricks: [
        { badge: '×10 minus one', text: 'Multiply by 10 and subtract one group of the number.', formula: '9 × 7 = 70 − 7 = 63' },
        { badge: 'Digits add to 9', text: 'From 9 × 1 to 9 × 10, the two digits always add up to 9.', formula: '63 → 6 + 3 = 9' },
        { badge: 'Tens minus 1', text: 'The tens digit is always one less than the multiplier.', formula: '9 × 8 → tens 7, ones 2 = 72' }
      ],
      spotlight: 'Verify 9 × 6 = 54, 9 × 7 = 63, and 9 × 8 = 72 with the tens-and-sum pattern until it becomes automatic.'
    },
    fr: {
      intro: 'La table de 9 (CE2–CM2) possède les astuces les plus efficaces : utilisez ×10 moins une fois le nombre, puis vérifiez la somme des chiffres.',
      tricks: [
        { badge: '×10 moins le nombre', text: 'Multipliez par 10 puis soustrayez une fois le nombre de départ.', formula: '9 × 7 = 70 − 7 = 63' },
        { badge: 'Somme égale à 9', text: 'De 9 × 1 à 9 × 10, la somme des deux chiffres vaut toujours 9.', formula: '63 → 6 + 3 = 9' },
        { badge: 'Dizaine − 1', text: 'Le chiffre des dizaines est toujours inférieur de 1 au multiplicateur.', formula: '9 × 8 → 7 et 2 = 72' }
      ],
      spotlight: 'Répétez 9 × 6 = 54, 9 × 7 = 63 et 9 × 8 = 72 jusqu’à répondre sans compter sur les doigts.'
    }
  },
  10: {
    en: {
      intro: 'The 10 times table shifts every digit one place to the left and adds a trailing zero.',
      tricks: [
        { badge: 'Add a zero', text: 'Write the number and place a 0 at the end.', formula: '10 × 8 = 80' },
        { badge: 'Anchor for ×9 & ×11', text: 'Use ×10 as your launchpad to solve ×9 (−n) and ×11 (+n).', formula: '9 × 6 = 60 − 6 · 11 × 6 = 60 + 6' },
        { badge: 'Anchor for ×5 & ×12', text: 'Take half of ×10 for ×5, or add ×2 for ×12.', formula: '12 × 7 = 70 + 14 = 84' }
      ],
      spotlight: 'A rock-solid 10 times table speeds up ×5, ×9, ×11, and ×12 immediately.'
    },
    fr: {
      intro: 'La table de 10 (CE1–CE2) décale chaque chiffre d’un rang vers la gauche en ajoutant un zéro à la fin.',
      tricks: [
        { badge: 'Ajouter un zéro', text: 'Écrivez le nombre suivi simplement d’un 0.', formula: '10 × 8 = 80' },
        { badge: 'Tremplin pour ×9 et ×11', text: 'Partez de ×10 puis retirez une fois pour ×9 ou ajoutez pour ×11.', formula: '9 × 6 = 60 − 6 · 11 × 6 = 60 + 6' },
        { badge: 'Base pour ×5 et ×12', text: 'Prenez la moitié pour ×5, ou ajoutez le double pour ×12.', formula: '12 × 7 = 70 + 14 = 84' }
      ],
      spotlight: 'Une table de 10 instantanée accélère aussitôt les tables de 5, 9, 11 et 12.'
    }
  },
  11: {
    en: {
      intro: 'The 11 times table repeats single digits up to 11 × 9, then splits into ×10 plus one group for larger numbers.',
      tricks: [
        { badge: 'Repeat the digit', text: 'For 1 through 9, write the same digit twice.', formula: '11 × 7 = 77' },
        { badge: '×10 + one more', text: 'For 10, 11, and 12, add one extra group to ×10.', formula: '11 × 12 = 120 + 12 = 132' },
        { badge: 'Split and add', text: 'For 2-digit numbers, place the sum of the digits in the middle.', formula: '11 × 12 → 1 (1+2) 2 = 132' }
      ],
      spotlight: 'Practice the transition past 11 × 9 = 99: 11 × 10 = 110, 11 × 11 = 121, and 11 × 12 = 132.'
    },
    fr: {
      intro: 'La table de 11 (CM1–CM2) répète le chiffre deux fois jusqu’à 11 × 9, puis se calcule facilement en ×10 plus une fois le nombre.',
      tricks: [
        { badge: 'Répéter le chiffre', text: 'De 1 à 9, écrivez simplement deux fois le même chiffre.', formula: '11 × 7 = 77' },
        { badge: '×10 + le nombre', text: 'Pour 10, 11 et 12, ajoutez une fois le nombre à ×10.', formula: '11 × 12 = 120 + 12 = 132' },
        { badge: 'Somme au milieu', text: 'Pour 11 × 12, insérez 1 + 2 = 3 entre les deux chiffres.', formula: '11 × 12 = 132' }
      ],
      spotlight: 'Révisez surtout la fin de la table : 11 × 10 = 110, 11 × 11 = 121 et 11 × 12 = 132.'
    }
  },
  12: {
    en: {
      intro: 'The 12 times table sounds big, yet splitting 12 into 10 + 2 turns every question into two easy mental steps.',
      tricks: [
        { badge: '×10 + ×2 split', text: 'Multiply by 10, double the number, and add the two pieces.', formula: '12 × 7 = 70 + 14 = 84' },
        { badge: 'Double ×6', text: 'If you already know the ×6 fact, simply double it.', formula: '12 × 8 = 48 × 2 = 96' },
        { badge: 'Dozen landmark', text: 'Twelve is a dozen, so 12 × 12 = 144 (a gross) is great to memorize.', formula: '12 × 12 = 144' }
      ],
      spotlight: 'Extra practice helps most on 12 × 7 = 84, 12 × 8 = 96, 12 × 9 = 108, and 12 × 12 = 144.'
    },
    fr: {
      intro: 'La table de 12 (CM2–collège) devient facile en décomposant 12 en 10 + 2, ce qui ramène chaque calcul à deux étapes simples.',
      tricks: [
        { badge: '×10 + ×2', text: 'Multipliez par 10, ajoutez le double du nombre.', formula: '12 × 7 = 70 + 14 = 84' },
        { badge: 'Double de ×6', text: 'Si le résultat de la table de 6 est connu, doublez-le.', formula: '12 × 8 = 48 × 2 = 96' },
        { badge: 'Repère de la douzaine', text: 'Retenez 12 × 12 = 144 (une grosse, soit douze douzaines).', formula: '12 × 12 = 144' }
      ],
      spotlight: 'Travaillez surtout 12 × 7 = 84, 12 × 8 = 96, 12 × 9 = 108 et 12 × 12 = 144.'
    }
  }
};

function buildTablePage(n, lang) {
  const isFr = lang === 'fr';
  const fileName = isFr ? `table-de-${n}.html` : `table-${n}.html`;
  const enFile = `table-${n}.html`;
  const frFile = `table-de-${n}.html`;
  const guideFile = isFr ? 'about-fr.html' : 'about.html';
  const chartFile = isFr ? 'tableau-de-multiplication.html' : 'chart.html';
  const practiceHref = isFr ? `./?tables=${n}&lang=fr` : `./?tables=${n}`;
  const homeHref = isFr ? './?lang=fr' : './';
  const data = TABLE_GUIDES[n][lang];

  const title = isFr
    ? `Table de ${n} : tableau, astuces et exercice gratuit | Héros des tables`
    : `${n} Times Table: Chart, Tricks & Free Practice | Times Table Hero`;
  const description = isFr
    ? `Apprenez la table de multiplication de ${n} (de ${n}×1 à ${n}×12) : tableau complet, astuces de calcul mental et entraînement gratuit hors ligne sans publicité.`
    : `Master the ${n} times table (${n}×1 to ${n}×12) with a clear reference chart, mental math tricks, and free offline practice with zero ads or accounts.`;
  const h1 = isFr ? `Table de ${n}` : `${n} Times Table`;
  const eyebrow = isFr ? `Multiplication de ${n}×1 à ${n}×12 · Hors ligne` : `${n}×1 to ${n}×12 · Free & Offline`;
  const brandName = isFr ? 'Héros des tables' : 'Times Table Hero';
  const siteName = isFr ? 'Héros des tables' : 'Times Table Hero';

  const factsHtml = Array.from({ length: 12 }, (_, idx) => {
    const b = idx + 1;
    const prod = n * b;
    return `            <div class="table-fact-card" dir="ltr"><span>${n} <span class="fact-op">×</span> ${b} <span class="fact-op">=</span></span><span class="fact-result">${prod}</span></div>`;
  }).join('\n');

  const tricksHtml = data.tricks.map((trick) => `            <article class="guide-trick-card">
              <span class="guide-trick-badge">${escapeHtml(trick.badge)}</span>
              <p>${escapeHtml(trick.text)}</p>
              <div class="guide-formula" dir="ltr">${escapeHtml(trick.formula)}</div>
            </article>`).join('\n');

  const chipLinks = Array.from({ length: 11 }, (_, idx) => {
    const t = idx + 2;
    const href = isFr ? `./table-de-${t}.html` : `./table-${t}.html`;
    const label = isFr ? `Table de ${t}` : `×${t}`;
    const cls = t === n ? 'table-link-chip is-current' : 'table-link-chip';
    const current = t === n ? ' aria-current="page"' : '';
    return `            <a class="${cls}" href="${href}"${current}>${label}</a>`;
  }).join('\n');

  const prevLink = n > 2
    ? `<a class="back" href="./${isFr ? `table-de-${n - 1}.html` : `table-${n - 1}.html`}"><span aria-hidden="true">←</span> ${isFr ? `Table de ${n - 1}` : `${n - 1} Times Table`}</a>`
    : `<a class="back" href="./${guideFile}"><span aria-hidden="true">←</span> ${isFr ? 'Guide des tables' : 'Guide'}</a>`;
  const nextLink = n < 12
    ? `<a class="back" href="./${isFr ? `table-de-${n + 1}.html` : `table-${n + 1}.html`}">${isFr ? `Table de ${n + 1}` : `${n + 1} Times Table`} <span aria-hidden="true">→</span></a>`
    : `<a class="back" href="./${chartFile}">${isFr ? 'Tableau 12×12' : 'Printable Chart'} <span aria-hidden="true">→</span></a>`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'LearningResource',
        name: h1,
        description,
        url: `${BASE_URL}/${fileName}`,
        inLanguage: lang,
        isAccessibleForFree: true,
        learningResourceType: 'Practice problem',
        educationalUse: 'Practice',
        isPartOf: {
          '@type': 'WebApplication',
          name: 'Times Table Hero',
          url: `${BASE_URL}/`
        }
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: brandName, item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: isFr ? 'À propos et guide' : 'Guide', item: `${BASE_URL}/${guideFile}` },
          { '@type': 'ListItem', position: 3, name: h1, item: `${BASE_URL}/${fileName}` }
        ]
      }
    ]
  };

  const html = `<!DOCTYPE html>
${LICENSE_COMMENT}
<html lang="${lang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#4338ca" id="meta-theme-color" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <meta name="description" content="${escapeHtml(description)}" />
  <meta property="og:locale" content="${isFr ? 'fr_FR' : 'en_US'}" />
  <meta property="og:locale:alternate" content="${isFr ? 'en_US' : 'fr_FR'}" />
  <meta property="og:site_name" content="${escapeHtml(siteName)}" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:type" content="article" />
  <meta property="og:url" content="${BASE_URL}/${fileName}" />
  <meta property="og:image" content="${OG_IMAGE}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${OG_IMAGE}" />
  <link rel="canonical" href="${BASE_URL}/${fileName}" />
  <link rel="alternate" hreflang="en" href="${BASE_URL}/${enFile}" />
  <link rel="alternate" hreflang="fr" href="${BASE_URL}/${frFile}" />
  <link rel="alternate" hreflang="x-default" href="${BASE_URL}/${enFile}" />
  <link rel="icon" type="image/png" sizes="192x192" href="./icon-192.png" />
  <link rel="apple-touch-icon" href="./icon-192.png" />
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="./privacy.css" />
  <script src="./privacy-theme.js"></script>
  ${jsonLdScript(jsonLd)}
</head>
<body>
  <span id="theme-light" class="theme-anchor" aria-hidden="true"></span>
  <span id="theme-dark" class="theme-anchor" aria-hidden="true"></span>
  <a class="skip-link" href="#main-content">${isFr ? 'Aller au contenu' : 'Skip to content'}</a>

  <div class="privacy-shell">
    ${headerHtml({
      lang,
      brandName,
      backHref: practiceHref,
      backLabel: isFr ? `S’entraîner sur ×${n}` : `Practice ×${n}`,
      switchHref: `./${isFr ? enFile : frFile}`,
      switchLang: isFr ? 'en' : 'fr',
      switchLabel: isFr ? 'English' : 'Français'
    })}

    <main id="main-content" class="guide-main">
      <div class="guide-container">
        <nav class="breadcrumb-nav" aria-label="${isFr ? 'Fil d’Ariane' : 'Breadcrumb'}">
          <ol>
            <li><a href="${homeHref}">${escapeHtml(brandName)}</a></li>
            <li><a href="./${guideFile}">${isFr ? 'Guide' : 'Guide'}</a></li>
            <li aria-current="page">${escapeHtml(h1)}</li>
          </ol>
        </nav>

        <div class="guide-hero">
          <span class="guide-eyebrow">${escapeHtml(eyebrow)}</span>
          <h1>${escapeHtml(h1)}</h1>
          <p class="guide-lead">${escapeHtml(data.intro)}</p>
          <div class="table-cta-bar">
            <a class="btn-practice-cta" href="${practiceHref}">${isFr ? `Lancer l’exercice table de ${n}` : `Practice the ${n} Times Table Now`}</a>
            <a class="btn-secondary-cta" href="./${chartFile}">${isFr ? 'Tableau 12×12 à imprimer' : 'Printable 12×12 Chart'}</a>
          </div>
        </div>

        <section class="guide-section" aria-labelledby="facts-title">
          <h2 id="facts-title">${isFr ? `Tableau complet de la table de ${n}` : `${n} times table chart (1 to 12)`}</h2>
          <div class="table-facts-grid">
${factsHtml}
          </div>
        </section>

        <section class="guide-section" aria-labelledby="tricks-title">
          <h2 id="tricks-title">${isFr ? `Astuces pour retenir la table de ${n}` : `Mental math tricks for the ${n} times table`}</h2>
          <div class="guide-tricks">
${tricksHtml}
          </div>
          <p class="guide-section-intro">${escapeHtml(data.spotlight)}</p>
        </section>

        <section class="guide-section" aria-labelledby="more-tables-title">
          <h2 id="more-tables-title">${isFr ? 'Toutes les tables de 2 à 12' : 'Explore all tables (2 to 12)'}</h2>
          <div class="table-links-grid">
${chipLinks}
            <a class="table-link-chip" href="./${chartFile}">${isFr ? 'Tableau 12×12' : '12×12 Chart'}</a>
          </div>
        </section>

        <div class="table-pager">
          ${prevLink}
          ${nextLink}
        </div>

        <div class="guide-footer-actions">
          <a class="back" href="${practiceHref}"><span aria-hidden="true">←</span> ${isFr ? `Réviser la table de ${n}` : `Open Practice (×${n})`}</a>
          <p class="guide-privacy-note">${isFr ? 'Progression locale, sans compte ni publicité.' : 'Local-only progress, no ads or accounts.'} <a href="./privacy.html">${isFr ? 'Politique de confidentialité' : 'Privacy Policy'}</a>${isFr ? ' (en anglais)' : ''}.</p>
        </div>
      </div>
    </main>
  </div>
</body>
</html>
`;

  fs.writeFileSync(path.join(ROOT, fileName), html, 'utf8');
  return fileName;
}

function buildChartPage(lang) {
  const isFr = lang === 'fr';
  const fileName = isFr ? 'tableau-de-multiplication.html' : 'chart.html';
  const enFile = 'chart.html';
  const frFile = 'tableau-de-multiplication.html';
  const guideFile = isFr ? 'about-fr.html' : 'about.html';
  const practiceHref = isFr ? './?lang=fr' : './';
  const brandName = isFr ? 'Héros des tables' : 'Times Table Hero';
  const title = isFr
    ? 'Tableau de multiplication (1 à 12) à imprimer | Héros des tables'
    : 'Printable Multiplication Chart (1–12) | Times Table Hero';
  const description = isFr
    ? 'Table de Pythagore et tableau de multiplication complet de 1×1 à 12×12 à imprimer gratuitement en une page. Idéal pour la maison et la classe (CE1 à CM2).'
    : 'Free printable 12×12 multiplication chart (1 to 12) formatted cleanly for a single page. Great for parents, classrooms, and daily times tables practice.';
  const h1 = isFr ? 'Tableau de multiplication (1 à 12) à imprimer' : 'Printable Multiplication Chart (1–12)';

  const headerCells = Array.from({ length: 12 }, (_, idx) => `<th scope="col">${idx + 1}</th>`).join('');
  const bodyRows = Array.from({ length: 12 }, (_, rIdx) => {
    const a = rIdx + 1;
    const tds = Array.from({ length: 12 }, (_, cIdx) => {
      const b = cIdx + 1;
      const cls = a === b ? ' class="chart-square"' : '';
      return `<td${cls}>${a * b}</td>`;
    }).join('');
    return `                <tr><th scope="row">${a}</th>${tds}</tr>`;
  }).join('\n');

  const chipLinks = Array.from({ length: 11 }, (_, idx) => {
    const t = idx + 2;
    const href = isFr ? `./table-de-${t}.html` : `./table-${t}.html`;
    const label = isFr ? `Table de ${t}` : `${t} times table`;
    return `            <a class="table-link-chip" href="${href}">${label}</a>`;
  }).join('\n');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'LearningResource',
        name: h1,
        description,
        url: `${BASE_URL}/${fileName}`,
        inLanguage: lang,
        isAccessibleForFree: true,
        learningResourceType: 'Chart',
        educationalUse: 'Reference',
        isPartOf: {
          '@type': 'WebApplication',
          name: 'Times Table Hero',
          url: `${BASE_URL}/`
        }
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: brandName, item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: isFr ? 'Guide' : 'Guide', item: `${BASE_URL}/${guideFile}` },
          { '@type': 'ListItem', position: 3, name: isFr ? 'Tableau 12×12' : 'Printable Chart', item: `${BASE_URL}/${fileName}` }
        ]
      }
    ]
  };

  const html = `<!DOCTYPE html>
${LICENSE_COMMENT}
<html lang="${lang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#4338ca" id="meta-theme-color" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <meta name="description" content="${escapeHtml(description)}" />
  <meta property="og:locale" content="${isFr ? 'fr_FR' : 'en_US'}" />
  <meta property="og:locale:alternate" content="${isFr ? 'en_US' : 'fr_FR'}" />
  <meta property="og:site_name" content="${escapeHtml(brandName)}" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:type" content="article" />
  <meta property="og:url" content="${BASE_URL}/${fileName}" />
  <meta property="og:image" content="${OG_IMAGE}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${OG_IMAGE}" />
  <link rel="canonical" href="${BASE_URL}/${fileName}" />
  <link rel="alternate" hreflang="en" href="${BASE_URL}/${enFile}" />
  <link rel="alternate" hreflang="fr" href="${BASE_URL}/${frFile}" />
  <link rel="alternate" hreflang="x-default" href="${BASE_URL}/${enFile}" />
  <link rel="icon" type="image/png" sizes="192x192" href="./icon-192.png" />
  <link rel="apple-touch-icon" href="./icon-192.png" />
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="./privacy.css" />
  <script src="./privacy-theme.js"></script>
  <script src="./chart-print.js" defer></script>
  ${jsonLdScript(jsonLd)}
</head>
<body>
  <span id="theme-light" class="theme-anchor" aria-hidden="true"></span>
  <span id="theme-dark" class="theme-anchor" aria-hidden="true"></span>
  <a class="skip-link" href="#main-content">${isFr ? 'Aller au contenu' : 'Skip to content'}</a>

  <div class="privacy-shell">
    ${headerHtml({
      lang,
      brandName,
      backHref: practiceHref,
      backLabel: isFr ? 'Retour à l’entraînement' : 'Back to Practice',
      switchHref: `./${isFr ? enFile : frFile}`,
      switchLang: isFr ? 'en' : 'fr',
      switchLabel: isFr ? 'English' : 'Français'
    })}

    <main id="main-content" class="guide-main">
      <div class="guide-container">
        <nav class="breadcrumb-nav" aria-label="${isFr ? 'Fil d’Ariane' : 'Breadcrumb'}">
          <ol>
            <li><a href="${practiceHref}">${escapeHtml(brandName)}</a></li>
            <li><a href="./${guideFile}">${isFr ? 'Guide' : 'Guide'}</a></li>
            <li aria-current="page">${isFr ? 'Tableau 12×12' : 'Printable Chart'}</li>
          </ol>
        </nav>

        <div class="guide-hero">
          <span class="guide-eyebrow">${isFr ? 'Table de Pythagore · Format A4 / Lettre' : '1×1 to 12×12 · Single-Page Print Layout'}</span>
          <h1>${escapeHtml(h1)}</h1>
          <p class="guide-lead">${isFr
            ? 'Retrouvez toutes les tables de multiplication de 1 à 12 dans une grille claire. La diagonale met en évidence les carrés parfaits (1, 4, 9, 16… 144). Cliquez sur « Imprimer » pour obtenir une fiche prête pour le cahier ou la classe.'
            : 'Use this clean 12×12 reference grid at home or in the classroom. Square numbers (1, 4, 9, 16… 144) sit along the highlighted diagonal. Print it on one page without headers or distractions.'}</p>
          <div class="chart-print-bar">
            <button type="button" class="btn-practice-cta" data-print-page>${isFr ? 'Imprimer le tableau' : 'Print Chart'}</button>
            <a class="btn-secondary-cta" href="${practiceHref}">${isFr ? 'S’entraîner en ligne' : 'Practice Interactively'}</a>
          </div>
        </div>

        <section class="guide-section" aria-label="${isFr ? 'Grille de multiplication 12 par 12' : '12 by 12 multiplication grid'}">
          <div class="chart-wrapper">
            <table class="chart-table" dir="ltr">
              <thead>
                <tr><th scope="col" class="chart-corner">×</th>${headerCells}</tr>
              </thead>
              <tbody>
${bodyRows}
              </tbody>
            </table>
          </div>
          <p class="print-credit">${isFr ? 'Fiche gratuite imprimée depuis multiplications.pro (Héros des tables)' : 'Free printable multiplication chart from multiplications.pro (Times Table Hero)'}</p>
        </section>

        <section class="guide-section no-print" aria-labelledby="by-table-title">
          <h2 id="by-table-title">${isFr ? 'Réviser une table précise' : 'Open a single table guide'}</h2>
          <p class="guide-section-intro">${isFr
            ? 'Chaque page propose le tableau détaillé, les astuces de calcul mental et un accès direct à l’exercice ciblé.'
            : 'Each page covers one table with targeted mental math tricks and a one-click practice shortcut.'}</p>
          <div class="table-links-grid">
${chipLinks}
          </div>
        </section>

        <div class="guide-footer-actions">
          <a class="back" href="${practiceHref}"><span aria-hidden="true">←</span> ${isFr ? 'Retour à Héros des tables' : 'Back to Times Table Hero'}</a>
          <p class="guide-privacy-note">${isFr ? 'Gratuit, sans inscription ni publicité.' : 'Free, offline-ready, no ads.'} <a href="./privacy.html">${isFr ? 'Politique de confidentialité' : 'Privacy Policy'}</a>${isFr ? ' (en anglais)' : ''}.</p>
        </div>
      </div>
    </main>
  </div>
</body>
</html>
`;

  fs.writeFileSync(path.join(ROOT, fileName), html, 'utf8');
  return fileName;
}

function build404Page() {
  const html = `<!DOCTYPE html>
${LICENSE_COMMENT}
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, follow" />
  <meta name="theme-color" content="#4338ca" id="meta-theme-color" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <meta name="description" content="Page not found on Times Table Hero (multiplications.pro)." />
  <link rel="icon" type="image/png" sizes="192x192" href="./icon-192.png" />
  <link rel="apple-touch-icon" href="./icon-192.png" />
  <title>Page Not Found | Times Table Hero</title>
  <link rel="stylesheet" href="./privacy.css" />
  <script src="./privacy-theme.js"></script>
</head>
<body>
  <span id="theme-light" class="theme-anchor" aria-hidden="true"></span>
  <span id="theme-dark" class="theme-anchor" aria-hidden="true"></span>
  <a class="skip-link" href="#main-content">Skip to content</a>

  <div class="privacy-shell">
    ${headerHtml({
      lang: 'en',
      brandName: 'Times Table Hero',
      backHref: './',
      backLabel: 'Back to Practice'
    })}

    <main id="main-content" class="guide-main">
      <div class="not-found-card">
        <span class="not-found-code" aria-hidden="true">404</span>
        <h1>Page not found</h1>
        <p class="guide-lead">This page does not exist or has moved. Jump back into practice, explore the multiplication guides, or open the printable 12×12 chart.</p>
        <div class="not-found-actions">
          <a class="btn-practice-cta" href="./">Start Practicing</a>
          <a class="btn-secondary-cta" href="./chart.html">Printable 12×12 Chart</a>
          <a class="btn-secondary-cta" href="./about.html">Guide (EN)</a>
          <a class="btn-secondary-cta" href="./about-fr.html" hreflang="fr" lang="fr">Guide (FR)</a>
        </div>
      </div>
    </main>
  </div>
</body>
</html>
`;

  fs.writeFileSync(path.join(ROOT, '404.html'), html, 'utf8');
  return '404.html';
}

function main() {
  const generated = [];
  for (let n = 2; n <= 12; n++) {
    generated.push(buildTablePage(n, 'en'));
    generated.push(buildTablePage(n, 'fr'));
  }
  generated.push(buildChartPage('en'));
  generated.push(buildChartPage('fr'));
  generated.push(build404Page());
  console.log(`Generated ${generated.length} static SEO pages.`);
}

main();
