# Times Table Hero

Live site: [https://multiplications.pro/](https://multiplications.pro/)

## Install on Android

Open [https://multiplications.pro/](https://multiplications.pro/) in Chrome on your
phone and use Chrome's menu to install the app or add it to your home screen.
Open it once while online so the app files can be cached for offline practice.

## Deployment (GitHub Pages)

`.github/workflows/pages.yml` deploys only the production static assets
(`index.html`, `about.html`, `about-fr.html`, `privacy.html`, `404.html`,
`chart.html`, `tableau-de-multiplication.html`, `table-2.html`–`table-12.html`,
`table-de-2.html`–`table-de-12.html`, `tth-core.js`, `locales.js`, `app.js`,
`sw-register.js`, `analytics.js`, `privacy-theme.js`, `chart-print.js`,
`styles.css`, `privacy.css`, `sw.js`, `manifest.webmanifest`, `icon-192.png`,
`icon-512.png`, `og-card.png`, `CNAME`, `robots.txt`, `sitemap.xml`, `LICENSE`,
`THIRD_PARTY_NOTICES.md`, and `.nojekyll`); dev and test files are not published.
Configure **Settings → Pages → Source** to **GitHub Actions** in the repository settings.

The app's files use relative paths, so they also work when hosted in a
subfolder. Online loads bypass stale HTTP caches and the app automatically
checks for updates when returning to it (deferring reloads while a learner is
mid-answer or reading feedback). When changing offline assets (manifest, icons,
CSS/JS file list, or service worker logic), increment `CACHE_NAME` in `sw.js` so
the updated service worker installs and clears older caches.

## Search & Indexing

`robots.txt` allows crawling and points to `https://multiplications.pro/sitemap.xml`,
which lists the canonical URLs (with bidirectional `hreflang` alternates) for `/`,
`/about.html`, `/about-fr.html`, printable 12×12 charts (`/chart.html`,
`/tableau-de-multiplication.html`), per-table guides (`table-2.html`–`table-12.html`
and `table-de-2.html`–`table-de-12.html`), and `/privacy.html`. A branded `404.html`
(`noindex, follow`) handles missing routes, and `og-card.png` provides the 1200×630
social preview card. Companion pages deep-link directly into the app via
`/?tables=7` or `/?tables=7&lang=fr` (cleaned via `history.replaceState` after load).
Regenerate static pages with `node scripts/generate-seo-pages.js` and the social
card with `node scripts/generate-og-card.js`. After deploying, verify
`https://multiplications.pro/` in Google Search Console and Bing Webmaster Tools and
submit `https://multiplications.pro/sitemap.xml`.

## Tests

Automated tests cover the game logic (unit tests) and the key learner
journeys (browser tests). See [TESTING.md](./TESTING.md) for the details.

```bash
npm install
npx playwright install chromium   # one-time
npm test
```

## License & Attribution

Times Table Hero is licensed under the GNU General Public License v3.0 or later
(`GPL-3.0-or-later`; see [LICENSE](./LICENSE)).

- Third-party icon and dependency notices (including Feather Icons under MIT
  and Lucide Icons under ISC): [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)
- Complete repository licensing inventory and provenance notes:
  [LICENSING.md](./LICENSING.md)
