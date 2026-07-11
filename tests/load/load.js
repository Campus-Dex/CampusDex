// k6 load test — ramps to 50 concurrent users against public pages.
//
//   k6 run tests/load/load.js
//   k6 run -e BASE_URL=https://staging.example.com tests/load/load.js
//
// IMPORTANT: run this against LOCAL or STAGING only — never production.
// Page routes are exercised for latency; a separate scenario verifies the
// API rate limiter holds up under a flood (429s there are EXPECTED and
// counted as success for that scenario).

import http from 'k6/http'
import { check, sleep } from 'k6'
import { Rate } from 'k6/metrics'

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000'

// Custom metric: page errors only (API-flood 429s must not pollute it).
const pageErrors = new Rate('page_errors')

export const options = {
  scenarios: {
    pages: {
      executor: 'ramping-vus',
      exec: 'browsePages',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 10 },
        { duration: '1m', target: 50 },
        { duration: '1m', target: 50 },
        { duration: '30s', target: 0 },
      ],
    },
    api_flood: {
      executor: 'constant-vus',
      exec: 'floodApi',
      vus: 5,
      duration: '30s',
      startTime: '30s',
    },
  },
  thresholds: {
    page_errors: ['rate<0.01'],
    'http_req_duration{scenario:pages}': ['p(95)<2000'],
  },
}

export function browsePages() {
  const responses = http.batch([
    ['GET', `${BASE_URL}/portal`],
    ['GET', `${BASE_URL}/`],
  ])

  for (const r of responses) {
    const ok = check(r, { 'page status < 500': (res) => res.status < 500 })
    pageErrors.add(!ok)
  }

  sleep(Math.random() * 2 + 1)
}

export function floodApi() {
  // Unauthenticated flood of an API route: expect 401 until the budget
  // runs out, then 429 — anything else is a failure.
  const r = http.get(`${BASE_URL}/api/imagekit-auth`)
  check(r, {
    'api returns 401 or 429 under flood': (res) =>
      res.status === 401 || res.status === 429,
  })
}
