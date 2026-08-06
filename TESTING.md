# Testing Guide

How to test CampusDex at every layer. All commands run from the repo root.

| Layer | Tool | Command | Needs |
|---|---|---|---|
| Unit | Vitest | `npm test` | nothing |
| Integration + E2E | Playwright | `npm run test:e2e` | `.env.local` |
| Accessibility (automated) | axe-core via Playwright | `npm run test:a11y` | `.env.local` |
| Performance | Lighthouse CI | `npm run build && npm run lighthouse` | `.env.local` |
| Load | k6 | `npm run test:load` | k6 installed, running server |
| Pen test (baseline) | OWASP ZAP | see below | staging URL |

**Prerequisite for everything except unit tests:** copy `.env.example` to
`.env.local` and fill in real values. This checkout has no `.env.local`, so
browser/server-based suites will not run until you add one.

## 1. Unit tests (Vitest)

```bash
npm test              # run once
npm run test:watch    # watch mode
npm run test:coverage # with coverage report (coverage/ folder)
```

Tests live in `tests/unit/`. Current coverage targets the security layer and
shared logic: rate limiter, input validators, CSV sanitizer, security
headers, role predicates (`src/lib/roles.ts`), and formatting utils.
49 tests, all passing as of 2026-07-10.

**Adding more:** anything in `src/lib/` that is a pure function belongs here.
Server actions (`src/actions/*`) need a mocked Supabase client — if you start
testing those, add a shared mock in `tests/unit/helpers/` first.

## 2. Integration + E2E tests (Playwright)

```bash
npm run test:e2e       # all browsers/viewports (Playwright boots the dev server)
npm run test:e2e:ui    # interactive UI mode
npx playwright test --project=chromium   # single browser (fastest)
npx playwright show-report               # open the last HTML report
```

Configured projects: desktop Chromium/Firefox/WebKit + Pixel 7 + iPhone 14
viewports (`playwright.config.ts`). Specs in `tests/e2e/`:

- `smoke.spec.ts` — public pages render; unauthenticated visits to
  `/feed`, `/profile`, `/events`, `/clubs`, `/admin` redirect to `/portal`.
  Runs on **all five** projects (this is the automated half of multi-device
  testing).
- `api-security.spec.ts` — integration tests for the security layer:
  OWASP headers on every response, 401s from every API route when
  anonymous, 410 from the disabled fix-samsung endpoint, and a real 429
  from the AI rate limiter. Chromium-only by design (shared rate budget).
- `accessibility.spec.ts` — see below.

**Authenticated flows** (login → feed → register for event → QR check-in)
are not yet automated: they need a dedicated test user in a **staging**
Supabase project (never production). Once staging exists, add a
`storageState`-based login fixture and build on it.

## 3. Accessibility testing

Automated (axe-core, the same engine as the axe DevTools extension):

```bash
npm run test:a11y
```

Fails on `critical`/`serious` WCAG 2.1 A/AA violations on public pages and
logs everything else in the report.

Manual pass (required before a release — automation catches ~40% of issues):

1. **axe DevTools** browser extension — run on each core page *after login*
   (feed, events, profile, admin) since automation only covers public pages.
2. **WAVE** (wave.webaim.org or extension) — same pages; pay attention to
   contrast errors and missing form labels.
3. **Keyboard-only walk-through** — Tab/Shift+Tab/Enter through login, feed
   posting, event registration. No focus traps; visible focus ring everywhere.
4. **Zoom to 200%** — no lost content or horizontal scroll.

## 4. Performance (Lighthouse CI)

```bash
npm run build
npm run lighthouse
```

Config in `lighthouserc.json`: 3 runs against `/` and `/portal` on a
production build; accessibility score < 0.9 fails, performance < 0.8 warns.
Add authenticated URLs once a staging login flow exists.

## 5. Load testing (k6)

Install k6 (`winget install k6 --source winget` on Windows), then:

```bash
npm run test:load:smoke   # 2 VUs, 30s sanity check
npm run test:load         # ramp to 50 VUs + API-flood scenario
k6 run -e BASE_URL=https://your-staging-url tests/load/load.js
```

**Never point k6 at production.** The load script asserts p95 < 2s on pages
with <1% errors, and separately verifies the API rate limiter answers a
flood with 401/429 (a 429 there is a *pass* — it means the limiter held).

## 6. Staging environment

Mirror production with zero shared state:

1. **Supabase**: create a second project (`campusdex-staging`). Apply the
   same migrations (`supabase db push` or run `supabase/migrations/*` in
   order). Seed a few test users/events. Never reuse the production
   database or its keys.
2. **Cloudflare**: enable non-production branch builds on both Workers
   (Settings → Build → Branch control) so pushes to non-`main` branches get
   a preview deployment. Set staging variables/secrets (Settings → Variables
   & Secrets) pointing at the staging Supabase project and separate
   ImageKit folder/account, staging VAPID pair, and (ideally) a separate
   Gemini key with a spending cap.
3. Every PR then gets a preview URL wired to staging data — that URL is the
   target for k6, ZAP, Lighthouse, and manual device testing.

## 7. Basic penetration testing (OWASP ZAP)

Run the ZAP **baseline** scan (passive, safe) against **staging only**:

```bash
docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
  -t https://your-staging-url -r zap-report.html
```

For an authenticated/active scan (`zap-full-scan.py`), do it on staging with
seeded test accounts. Only scan systems you own or have written permission
to test; for anything customer-facing at scale, hire a specialist.
Findings triage: anything ZAP flags as High goes into SECURITY.md's log.

## 8. Manual multi-device / browser checklist

Before each release, on real devices where possible:

| Check | Windows Chrome | Windows Edge | macOS Safari | Android Chrome | iOS Safari |
|---|---|---|---|---|---|
| Login / logout | ☐ | ☐ | ☐ | ☐ | ☐ |
| Feed scroll + post + image upload | ☐ | ☐ | ☐ | ☐ | ☐ |
| Event registration + join code | ☐ | ☐ | ☐ | ☐ | ☐ |
| QR scanner (camera permission) | n/a | n/a | n/a | ☐ | ☐ |
| Digital ID card 3D flip | ☐ | ☐ | ☐ | ☐ | ☐ (past bleed-through bug) |
| Push notification opt-in | ☐ | ☐ | ☐ | ☐ | ☐ |
| Dark mode toggle | ☐ | ☐ | ☐ | ☐ | ☐ |

Known history: mobile Safari had a 3D flip-card bleed-through bug (fixed in
`6be6eb4`) — always re-verify the ID card there.
