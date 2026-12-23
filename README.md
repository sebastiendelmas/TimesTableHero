# Times Table Hero

## Install on Android

Publish the repository root with GitHub Pages, then open
`https://<username>.github.io/<repository>/` in Chrome on your phone. Use
Chrome's menu to install the app or add it to your home screen. Open it once
while online so the app files can be cached for offline practice.

The app's files use relative paths, so they also work when hosted in a
subfolder. Online loads bypass stale HTTP caches and the app automatically
checks for updates when returning to it, but when changing offline assets
(manifest, icons, or service worker logic) increment `CACHE_NAME` in `sw.js`
so the updated service worker installs and clears older caches.

## Tests

Automated tests cover the game logic (unit tests) and the key learner
journeys (browser tests). See [TESTING.md](./TESTING.md) for the details.

```bash
npm install
npx playwright install chromium   # one-time
npm test
```
