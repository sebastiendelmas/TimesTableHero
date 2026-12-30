# Testing

Times Table Hero ships with two test layers that both run locally with no
external services:

| Layer | What it covers | Runner |
| --- | --- | --- |
| `tests/unit/` | Pure game logic: fact selection & spaced-repetition scheduling, answer scoring and mastery updates, persistence/state migration & hardening (prototype-key filtering, table deduplication, finite clamping), fixed-length round progress and summary maths, strategy hints (including 1s), calm mastery rewards (3-star table progress, Table Mastery Checks, 1-day-grace Practice Rhythm, 30 milestones, and 14-language localization parity), asset-list sync, licensing/attribution consistency, and SEO/crawlability checks | Node's built-in test runner |
| `tests/e2e/` | Learner journeys in a real browser: a complete practice round (progress → feedback → summary → retry-missed → new round), the end-of-round countdown and the lighter review-round ending, Table Mastery Checks, Practice Rhythm, milestones and reset behavior, hint behaviour and its setting, round persistence across reloads, warm-up/closing cards, offline startup via the service worker including the privacy policy page, deferred mid-interaction update reloads, production-only analytics loading and DNT/GPC/in-app opt-out, keyboard-only navigation, CSP/console cleanliness, ARIA states & native dialog focus, RTL/Arabic & Dutch i18n, numpad/Phone Keyboard switching, mid-round round-length shrinking, and mobile viewport layout, plus `robots.txt`/`sitemap.xml`/static-copy crawlability checks | Playwright (Chromium) |

The app's game logic lives in `tth-core.js`, which is loaded both by
`index.html` and by the unit tests, so the code under test is exactly the
code that ships.

## Commands

```bash
npm install              # one-time: installs the Playwright test runner
npx playwright install chromium   # one-time: downloads the test browser

npm test                 # unit tests + browser tests
npm run test:unit        # unit tests only (fast, no browser)
npm run test:e2e         # browser tests only
npm run serve            # optional: serve the app on http://127.0.0.1:4173
```

The browser tests start their own static server (`tests/e2e/static-server.js`)
automatically via `playwright.config.js`, so no manual server is needed.
Every browser context uses `tests/e2e/fixtures.js`, which aborts requests to
both Cloudflare domains. Production-host analytics tests route
`https://multiplications.pro` to the local static server, so the suite makes
no real production or analytics network requests.

## Determinism

- **Randomness** is injected: the scheduler takes an `rng` function, and tests
  pass a seeded generator (`tests/unit/helpers.js`). Where sampling is
  inherently random, tests assert behavioural invariants over fixed seeded
  runs (e.g. "unseen facts are introduced far more often than mastered ones")
  instead of exact sequences.
- **Time** is injected: `recordAnswer` receives the elapsed milliseconds, so
  scoring tests never sleep or use timers. Browser tests poll for visible
  outcomes instead of using fixed sleeps.
- **Storage** is injected: unit tests use an in-memory `fakeStorage`, browser
  tests clear `localStorage` before each test.

## CI

`.github/workflows/tests.yml` runs both suites on every push and pull
request (Node 22, Chromium for Playwright) with least-privilege permissions,
timeouts, and concurrency cancellation.

## Adding tests

- New learning behaviour → add focused unit tests next to the existing ones
  and keep the logic in `tth-core.js`.
- New learner journeys → extend `tests/e2e/practice-flow.spec.js` or
  `tests/e2e/accessibility-and-ux.spec.js`. Assert what a learner sees
  (labels, feedback, summary text), not implementation details.
