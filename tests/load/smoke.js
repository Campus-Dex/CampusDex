// k6 smoke test — minimal load, verifies the system works at all under
// concurrency before running the real load test.
//
//   k6 run tests/load/smoke.js
//   k6 run -e BASE_URL=https://staging.example.com tests/load/smoke.js
//
// Install k6: https://k6.io/docs/get-started/installation/

import http from 'k6/http'
import { check, sleep } from 'k6'

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000'

export const options = {
  vus: 2,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'],   // <1% errors
    http_req_duration: ['p(95)<1500'], // 95% under 1.5s (dev-server friendly)
  },
}

export default function smokeScenario() {
  const portal = http.get(`${BASE_URL}/portal`)
  check(portal, {
    'portal is 200': (r) => r.status === 200,
    'portal has security headers': (r) =>
      r.headers['X-Content-Type-Options'] === 'nosniff',
  })

  sleep(1)
}
