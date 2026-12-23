import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FREE_LIMIT_EFFECTIVE_AT,
  FREE_MONTHLY_AI_LIMIT,
  FREE_WARNING_THRESHOLD,
  PIONEER_FREE_DAYS,
  PLAN_DEFINITIONS,
  addDaysToSubscription,
  canCreateAdditionalShop,
  formatFrenchShortDate,
  getEffectivePlan,
  getPlanLabel,
  getPlanPriceFcfa,
  getQuotaPromptLevel,
  isTransitionBannerVisible,
  isValidAirtelTransactionId,
  normalizeAirtelTransactionId,
  parseSupportWhatsappNumbers,
} from './billingLogic';

test('PLAN_DEFINITIONS defines 3 tiers with Plus centered and recommended', () => {
  assert.equal(PLAN_DEFINITIONS.length, 3);
  assert.equal(PLAN_DEFINITIONS[0].id, 'free');
  assert.equal(PLAN_DEFINITIONS[1].id, 'plus');
  assert.equal(PLAN_DEFINITIONS[1].recommended, true);
  assert.equal(PLAN_DEFINITIONS[2].id, 'pro');
  assert.equal(PLAN_DEFINITIONS[0].recommended, false);
  assert.equal(PLAN_DEFINITIONS[2].recommended, false);
});

test('pricing matches standard and pioneer -30% lifetime rates', () => {
  // Standard monthly & annual (2 months free)
  assert.equal(getPlanPriceFcfa('free', 'monthly', false), 0);
  assert.equal(getPlanPriceFcfa('free', 'annual', false), 0);
  assert.equal(getPlanPriceFcfa('plus', 'monthly', false), 1000);
  assert.equal(getPlanPriceFcfa('plus', 'annual', false), 10000);
  assert.equal(getPlanPriceFcfa('pro', 'monthly', false), 2500);
  assert.equal(getPlanPriceFcfa('pro', 'annual', false), 25000);

  // Pioneer -30% lifetime
  assert.equal(getPlanPriceFcfa('plus', 'monthly', true), 700);
  assert.equal(getPlanPriceFcfa('plus', 'annual', true), 7000);
  assert.equal(getPlanPriceFcfa('pro', 'monthly', true), 1750);
  assert.equal(getPlanPriceFcfa('pro', 'annual', true), 17500);
});

test('expiration falls back cleanly to free without losing access', () => {
  const now = new Date('2027-02-01T00:00:00Z');
  assert.deepEqual(getEffectivePlan('free', null, now), {
    plan: 'free',
    expired: false,
  });
  assert.deepEqual(getEffectivePlan('plus', '2027-03-01T00:00:00Z', now), {
    plan: 'plus',
    expired: false,
  });
  assert.deepEqual(getEffectivePlan('pro', '2027-01-15T00:00:00Z', now), {
    plan: 'free',
    expired: true,
  });
});

test('addDaysToSubscription stacks referral bonus and pioneer days properly', () => {
  const now = new Date('2026-12-23T00:00:00Z');
  const pioneerExpiry = addDaysToSubscription(null, PIONEER_FREE_DAYS, now);
  const stackedWithReferral = addDaysToSubscription(pioneerExpiry, 30, now);
  const diffDays = Math.round(
    (new Date(stackedWithReferral).getTime() - new Date(pioneerExpiry).getTime()) /
      86_400_000
  );
  assert.equal(diffDays, 30);

  // If expired in the past, new days start from now
  const renewed = addDaysToSubscription('2025-01-01T00:00:00Z', 30, now);
  const renewedDays = Math.round(
    (new Date(renewed).getTime() - now.getTime()) / 86_400_000
  );
  assert.equal(renewedDays, 30);
});

test('quota prompt triggers at 25/30 warning and 30/30 limit on free only', () => {
  const mk = (used: number) => ({
    periodKey: '2027-01',
    used,
    limit: FREE_MONTHLY_AI_LIMIT,
    enforced: true,
  });
  assert.equal(getQuotaPromptLevel('free', mk(24)), 'none');
  assert.equal(getQuotaPromptLevel('free', mk(FREE_WARNING_THRESHOLD)), 'warn_25');
  assert.equal(getQuotaPromptLevel('free', mk(29)), 'warn_25');
  assert.equal(getQuotaPromptLevel('free', mk(FREE_MONTHLY_AI_LIMIT)), 'limit_30');
  assert.equal(getQuotaPromptLevel('plus', mk(30)), 'none');
  assert.equal(getQuotaPromptLevel('pro', mk(30)), 'none');
});

test('transition banner shows inside 30-day window before enforcement date', () => {
  assert.equal(
    isTransitionBannerVisible(
      DEFAULT_FREE_LIMIT_EFFECTIVE_AT,
      new Date('2026-12-23T00:00:00Z')
    ).visible,
    true
  );
  assert.equal(
    isTransitionBannerVisible(
      DEFAULT_FREE_LIMIT_EFFECTIVE_AT,
      new Date('2027-01-21T23:59:00Z')
    ).visible,
    true
  );
  // After effective date
  assert.equal(
    isTransitionBannerVisible(
      DEFAULT_FREE_LIMIT_EFFECTIVE_AT,
      new Date('2027-01-23T00:00:00Z')
    ).visible,
    false
  );
  // More than 30 days before effective date
  assert.equal(
    isTransitionBannerVisible(
      DEFAULT_FREE_LIMIT_EFFECTIVE_AT,
      new Date('2026-11-01T00:00:00Z')
    ).visible,
    false
  );
});

test('Airtel Money transaction ID normalization and validation', () => {
  assert.equal(normalizeAirtelTransactionId(' tx 123-abc '), 'TX123-ABC');
  assert.equal(isValidAirtelTransactionId('MP261223.1234.A56789'), true);
  assert.equal(isValidAirtelTransactionId('12345'), false);
  assert.equal(isValidAirtelTransactionId('bad<script>'), false);
});

test('multi-shop creation allowed only on Pro after first shop', () => {
  assert.equal(canCreateAdditionalShop('free', 0), true);
  assert.equal(canCreateAdditionalShop('free', 1), false);
  assert.equal(canCreateAdditionalShop('plus', 1), false);
  assert.equal(canCreateAdditionalShop('pro', 1), true);
  assert.equal(canCreateAdditionalShop('pro', 5), true);
});

test('plan labels and French date formatting', () => {
  assert.equal(getPlanLabel('free'), 'Gratuit');
  assert.equal(getPlanLabel('plus'), 'Plus');
  assert.equal(getPlanLabel('pro'), 'Pro');
  assert.ok(formatFrenchShortDate('2027-01-22T00:00:00Z').includes('2027'));
});

test('parseSupportWhatsappNumbers parses multiple numbers and falls back to defaults', () => {
  assert.deepEqual(parseSupportWhatsappNumbers(''), [
    '+227 88 27 00 88',
    '+261 32 62 036 21',
  ]);
  assert.deepEqual(
    parseSupportWhatsappNumbers('+227 88 27 00 88, +261 32 62 036 21'),
    ['+227 88 27 00 88', '+261 32 62 036 21']
  );
});
