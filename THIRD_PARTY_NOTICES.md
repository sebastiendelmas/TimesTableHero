# Third-Party Notices

Times Table Hero is licensed under the GNU General Public License v3.0 or later
(`GPL-3.0-or-later`; see [`LICENSE`](./LICENSE)).

Third-party material included in or derived within this repository retains its
original license terms, which are compatible with GPL-3.0-or-later and are
reproduced verbatim below. Nothing in this file alters or replaces any
third-party license.

---

## Feather Icons (MIT License)

Source: <https://github.com/feathericons/feather>

Scope in this repository:
- `index.html`: inline UI SVG icons (`book-open`, `settings` gear, `delete`/backspace,
  `check`, `chevron-down` accordion chevrons, and `grid` derived with `rx="1"`)
- `about.html`: inline UI SVG icon (`arrow-left` derived, `<path d="M19 12H5" />` + polyline)
- `about-fr.html`: inline UI SVG icon (`arrow-left` derived, `<path d="M19 12H5" />` + polyline)
- `privacy.html`: inline UI SVG icon (`arrow-left` derived, `<path d="M19 12H5" />` + polyline)
- `404.html`, `chart.html`, `tableau-de-multiplication.html`, `table-2.html`–`table-12.html`,
  and `table-de-2.html`–`table-de-12.html`: inline UI SVG icon (`arrow-left` derived,
  `<path d="M19 12H5" />` + polyline)
- `app.js`: `createSvgIcon()` (`check`, `grid` derived with `rx="1"`, and
  `calendar`-style geometry)

```text
The MIT License (MIT)

Copyright (c) 2013-2023 Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## Lucide Icons (ISC License, with Feather Icons MIT Notice)

Source: <https://github.com/lucide-icons/lucide>

Scope in this repository:
- `app.js`: `createSvgIcon()` `award` SVG icon path
  (`M15.477 12.89 17 22l-5-3-5 3 1.523-9.11` with `<circle cx="12" cy="8" r="6" />`),
  `bulb` base line segments (`M9 18h6`, `M10 22h4`), and icons shared with the
  Feather project.

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## Mulberry32 PRNG (Test-Only, CC0-1.0 / Public Domain)

Scope in this repository:
- `tests/unit/helpers.js`: `seededRng` implements the `mulberry32` 32-bit
  pseudo-random number generator (constant `0x6D2B79F5`). This file is only used
  by the automated unit tests and is not shipped to production.

Attribution:
- Originally written in 2017 by Tommy Ettinger (`tommy.ettinger@gmail.com`) and
  dedicated to the public domain under CC0 1.0 Universal
  (<https://creativecommons.org/publicdomain/zero/1.0/>).

---

## Development Dependencies, CI Actions, and External Runtime Services

None of the items below are vendored into this repository or bundled into the
published GitHub Pages artifact.

### Automated Testing `devDependencies` (`package.json` / `package-lock.json`)
- `@playwright/test` (`1.66.1` in lockfile): Apache License 2.0
- `playwright` (`1.66.1` in lockfile): Apache License 2.0
- `playwright-core` (`1.66.1` in lockfile): Apache License 2.0
- Upstream notices: `Portions Copyright (c) Microsoft Corporation.` and
  `Portions Copyright 2017 Google Inc.` Licensed under the Apache License,
  Version 2.0 (<https://www.apache.org/licenses/LICENSE-2.0>).

### GitHub Actions (`.github/workflows/`)
- `actions/checkout@v4`: MIT License
- `actions/setup-node@v4`: MIT License
- `actions/upload-pages-artifact@v3`: MIT License
- `actions/deploy-pages@v4`: MIT License

### External Runtime Services
- **Cloudflare Web Analytics**
  (`https://static.cloudflareinsights.com/beacon.min.js`): third-party runtime
  service optionally loaded on `multiplications.pro` unless opted out or
  blocked by DNT/GPC (see [`privacy.html`](./privacy.html)). It is not
  vendored or redistributed in this repository.

### Fonts and Audio
- **Typography**: the application uses system font stacks only (no bundled or
  remote web fonts).
- **Audio**: sound effects are synthesized at runtime via the browser's Web
  Audio API (no bundled audio files).
