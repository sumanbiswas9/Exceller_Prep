import http from 'k6/http';
import { check, sleep } from 'k6';

const targetUrl = __ENV.TARGET_URL || 'http://localhost:3000';
const expectedStatus = Number(__ENV.EXPECTED_STATUS || 200);

export const options = {
  scenarios: {
    five_hundred_users: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 50 },
        { duration: '30s', target: 100 },
        { duration: '30s', target: 250 },
        { duration: '1m', target: 500 },
        { duration: '5m', target: 500 },
        { duration: '1m', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
};

export default function () {
  const response = http.get(targetUrl, {
    headers: {
      Accept: 'text/html,application/json',
    },
    tags: { name: 'target_url' },
  });

  check(response, {
    'status matches expected status': (r) => r.status === expectedStatus,
    'response received within 2s': (r) => r.timings.duration < 2000,
  });

  sleep(Number(__ENV.SLEEP_SECONDS || 1));
}
