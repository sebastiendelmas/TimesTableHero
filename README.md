# Times Table Hero

Live site: [https://multiplications.pro/](https://multiplications.pro/)

## Install on Android

Open [https://multiplications.pro/](https://multiplications.pro/) in Chrome on your
phone and use Chrome's menu to install the app or add it to your home screen.
Open it once while online so the app files can be cached for offline practice.

## Deployment (GitHub Pages)

`.github/workflows/pages.yml` deploys only the production static assets
(`index.html`, `privacy.html`, `tth-core.js`, `locales.js`, `app.js`,
`sw-register.js`, `analytics.js`, `styles.css`, `privacy.css`, `sw.js`,
`manifest.webmanifest`, `icon-192.png`, `icon-512.png`, `CNAME`, `robots.txt`,
and `.nojekyll`) — dev and test files are not published. Configure **Settings →
Pages → Source** to **GitHub Actions** in the repository settings.

The app's files use relative paths, so they also work when hosted in a
subfolder. Online loads bypass stale HTTP caches and the app automatically
checks for updates when returning to it (deferring reloads while a learner is
mid-answer or reading feedback). When changing offline assets (manifest, icons,
CSS/JS file list, or service worker logic), increment `CACHE_NAME` in `sw.js` so
the updated service worker installs and clears older caches.

## Tests

Automated tests cover the game logic (unit tests) and the key learner
journeys (browser tests). See [TESTING.md](./TESTING.md) for the details.

```bash
npm install
npx playwright install chromium   # one-time
npm test
```
