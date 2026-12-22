import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkCodeRateLimitForIp,
  onRequestPost,
} from './referral.js';

test('checkCodeRateLimitForIp enforces 10 attempts per hour per IP', () => {
  const ip = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
  const baseNow = 1_700_000_000_000;

  for (let i = 0; i < 10; i += 1) {
    const res = checkCodeRateLimitForIp(ip, baseNow + i * 1000);
    assert.equal(res.allowed, true, `attempt ${i + 1} should be allowed`);
  }

  const eleventh = checkCodeRateLimitForIp(ip, baseNow + 15_000);
  assert.equal(eleventh.allowed, false);
  assert.ok(eleventh.retryAfterSec >= 60);
  assert.match(eleventh.message, /10 par heure/);

  // After 1 hour, window resets cleanly
  const afterHour = checkCodeRateLimitForIp(ip, baseNow + 60 * 60 * 1000 + 20_000);
  assert.equal(afterHour.allowed, true);
});

test('onRequestPost rejects unauthenticated requests on protected referral actions', async () => {
  const env = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'anon-test-key',
  };

  for (const action of [
    'claim',
    'state',
    'mark_notified',
    'ambassador_shops',
    'admin_dashboard',
    'admin_set_type',
  ]) {
    const req = new Request('http://localhost:3000/api/referral', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, code: 'K7M3NP' }),
    });
    const res = await onRequestPost({ request: req, env });
    assert.equal(res.status, 401, `${action} must require auth`);
  }
});

test('onRequestPost returns 400 on malformed referral code during validate', async () => {
  const env = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'anon-test-key',
  };
  const req = new Request('http://localhost:3000/api/referral', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '198.51.100.77',
    },
    body: JSON.stringify({ action: 'validate', code: 'A' }),
  });
  const res = await onRequestPost({ request: req, env });
  assert.equal(res.status, 400);
  const body = (await res.json()) as Record<string, unknown>;
  assert.equal(body.valid, false);
});
