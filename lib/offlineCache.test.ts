import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isTransientNetworkError,
  pickFallbackShops,
  shouldRequireOnboarding,
  withTimeout,
} from './offlineCache';

const SAMPLE_SHOPS = [
  {
    id: 'shop-1',
    name: 'Zando official',
    city: 'Niamey',
    plan: 'free' as const,
    createdAt: '2026-12-01T10:00:00Z',
  },
];

test('isTransientNetworkError detects offline, timeout, and 5xx errors but not 401/403', () => {
  assert.equal(isTransientNetworkError('Failed to fetch'), true);
  assert.equal(isTransientNetworkError('Request timed out'), true);
  assert.equal(isTransientNetworkError('AuthRetryableFetchError', 0), true);
  assert.equal(isTransientNetworkError('Bad Gateway', 502), true);
  assert.equal(isTransientNetworkError('Invalid JWT', 401), false);
  assert.equal(isTransientNetworkError('Forbidden', 403), false);
});

test('shouldRequireOnboarding never bounces an existing onboarded shop back to wizard', () => {
  // Exact regression from mobile screenshot: existing shop, missing user onboarding metadata, offline/flaky net
  assert.equal(
    shouldRequireOnboarding({
      supabaseActive: true,
      hasUser: true,
      userOnboardingDone: false,
      shopCount: 1,
      activeShopOnboarded: true,
      isOffline: true,
    }),
    false
  );
  // Even online, if shop exists & is onboarded, enter app directly
  assert.equal(
    shouldRequireOnboarding({
      supabaseActive: true,
      hasUser: true,
      userOnboardingDone: false,
      shopCount: 1,
      activeShopOnboarded: true,
      isOffline: false,
    }),
    false
  );
  // Offline with cached shop must stay inside app
  assert.equal(
    shouldRequireOnboarding({
      supabaseActive: true,
      hasUser: true,
      userOnboardingDone: false,
      shopCount: 1,
      activeShopOnboarded: false,
      isOffline: true,
    }),
    false
  );
  // Brand new user online with 0 shops SHOULD see onboarding
  assert.equal(
    shouldRequireOnboarding({
      supabaseActive: true,
      hasUser: true,
      userOnboardingDone: false,
      shopCount: 0,
      activeShopOnboarded: false,
      isOffline: false,
    }),
    true
  );
  // Unauthenticated user is handled by /connexion redirect, not onboarding
  assert.equal(
    shouldRequireOnboarding({
      supabaseActive: true,
      hasUser: false,
      userOnboardingDone: false,
      shopCount: 0,
      activeShopOnboarded: false,
      isOffline: false,
    }),
    false
  );
});

test('pickFallbackShops preserves cached shops when remote fetch fails', () => {
  assert.deepEqual(
    pickFallbackShops({ ok: false, shops: [] }, SAMPLE_SHOPS),
    SAMPLE_SHOPS
  );
  assert.deepEqual(
    pickFallbackShops({ ok: true, shops: [] }, SAMPLE_SHOPS),
    []
  );
  const updated = [{ ...SAMPLE_SHOPS[0], name: 'Boutique Plateau' }];
  assert.deepEqual(
    pickFallbackShops({ ok: true, shops: updated }, SAMPLE_SHOPS),
    updated
  );
});

test('withTimeout resolves with fallback on slow promise and preserves fast result', async () => {
  const fast = await withTimeout(Promise.resolve('ok'), 200, 'fallback');
  assert.equal(fast, 'ok');

  const slow = await withTimeout(
    new Promise<string>((resolve) => setTimeout(() => resolve('late'), 200)),
    20,
    'fallback'
  );
  assert.equal(slow, 'fallback');
});
