# Times Table Hero

## Install on Android

Publish the repository root with GitHub Pages, then open
`https://<username>.github.io/<repository>/` in Chrome on your phone. Use
Chrome's menu to install the app or add it to your home screen. Open it once
while online so the app files can be cached for offline practice.

The app's files use relative paths, so they also work when hosted in a
subfolder. When changing the offline assets, increment `CACHE_NAME` in `sw.js`
so an updated service worker refreshes the cache.

## Tests

Automated tests cover the game logic (unit tests) and the key learner
journeys (browser tests). See [TESTING.md](./TESTING.md) for the details.

```bash
npm install
npx playwright install chromium   # one-time
npm test
```
