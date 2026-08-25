// k6 load test — simulates 1,000+ concurrent Virtual Users (VUs) on deployed site.
//
// Usage:
//   npx k6 run -e BASE_URL=https://your-domain.com tests/load/1000_users.js
//   OR if k6 CLI is installed:
//   k6 run -e BASE_URL=https://your-domain.com tests/load/1000_users.js

import http from 'k6/http'
import { check, sleep } from 'k6'
import { Rate } from 'k6/metrics'

// Default to localhost to protect live production Cloudflare quotas.
// To test staging/production intentionally, pass: -e BASE_URL=https://your-domain.com
const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000'
const pageErrors = new Rate('page_errors')

export const options = {
  scenarios: {
    high_concurrency_students: {
      executor: 'ramping-vus',
      startVUs: 10,
      stages: [
        { duration: '30s', target: 200 },   // Warm up to 200 users
        { duration: '1m', target: 1000 },   // Ramp up to 1,000 concurrent users
        { duration: '2m', target: 1000 },   // Hold 1,000 users at peak load
        { duration: '30s', target: 0 },      // Ramp down
      ],
    },
  },
  thresholds: {
    page_errors: ['rate<0.02'], // Error rate under 2%
    http_req_duration: ['p(95)<1500'], // 95% of requests complete under 1.5s
  },
}

export default function loadScenario() {
  // Batch request simulating typical user session load
  const responses = http.batch([
    ['GET', `${BASE_URL}/portal`],
    ['GET', `${BASE_URL}/events`],
    ['GET', `${BASE_URL}/clubs`],
    ['GET', `${BASE_URL}/leaderboard`],
  ])

  for (const res of responses) {
    const ok = check(res, {
      'status is 200 or 304': (r) => r.status === 200 || r.status === 304,
      'response time < 2000ms': (r) => r.timings.duration < 2000,
    })
    pageErrors.add(!ok)
  }

  // Simulate realistic user dwell time between actions (1-3 seconds)
  sleep(Math.random() * 2 + 1)
}
