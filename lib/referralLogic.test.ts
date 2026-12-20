import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAmbassadorPromoScripts,
  buildReferralShareUrl,
  buildReferralWhatsAppUrl,
  computeReferralSummary,
  deriveFallbackReferralCode,
  normalizeReferralCode,
} from './referralLogic';
import type {
  AmbassadorPayout,
  AmbassadorProfile,
  ReferralProfile,
  ReferralRecord,
} from '@/types/shop';

test('normalizeReferralCode cleans whitespace and invalid chars while uppercasing', () => {
  assert.equal(normalizeReferralCode('  niamey-10! '), 'NIAMEY-10');
  assert.equal(normalizeReferralCode('zando_4821'), 'ZANDO_4821');
  assert.equal(normalizeReferralCode(''), '');
});

test('deriveFallbackReferralCode generates deterministic ZANDO-XXXX codes', () => {
  const codeA = deriveFallbackReferralCode('user-123-abc');
  const codeB = deriveFallbackReferralCode('user-123-abc');
  assert.equal(codeA, codeB);
  assert.match(codeA, /^ZANDO-\d{4}$/);
});

test('buildReferralShareUrl and buildReferralWhatsAppUrl build valid sharing links', () => {
  const shareUrl = buildReferralShareUrl('https://zando.app/', 'niamey10');
  assert.equal(shareUrl, 'https://zando.app/r/NIAMEY10');

  const wa = buildReferralWhatsAppUrl('niamey10', shareUrl, 'Boutique Sahel');
  assert.ok(wa.startsWith('https://wa.me/?text='));
  const decoded = decodeURIComponent(wa);
  assert.ok(decoded.includes('Boutique Sahel'));
  assert.ok(decoded.includes('NIAMEY10'));
  assert.ok(decoded.includes(shareUrl));
});

test('computeReferralSummary accurately calculates Pro days, FCFA commissions, and available balance', () => {
  const profile: ReferralProfile = {
    userId: 'u1',
    referralCode: 'NIAMEY10',
    proBonusDays: 90,
    rewardBalanceFcfa: 5000,
    createdAt: '2026-12-01T00:00:00Z',
  };
  const referrals: ReferralRecord[] = [
    {
      id: 'r1',
      referrerUserId: 'u1',
      referrerCode: 'NIAMEY10',
      referredUserId: 'u2',
      referredShopName: 'Boutique Wadata',
      referredCity: 'Niamey',
      status: 'shop_active',
      referrerRewardDays: 30,
      commissionFcfa: 1000,
      createdAt: '2026-12-10T00:00:00Z',
    },
    {
      id: 'r2',
      referrerUserId: 'u1',
      referrerCode: 'NIAMEY10',
      referredUserId: 'u3',
      referredShopName: 'Alimentation Maradi',
      referredCity: 'Maradi',
      status: 'pro_converted',
      referrerRewardDays: 30,
      commissionFcfa: 2000,
      createdAt: '2026-12-11T00:00:00Z',
    },
  ];
  const ambassador: AmbassadorProfile = {
    userId: 'u1',
    fullName: 'Ibrahim M.',
    city: 'Niamey',
    phone: '+22796000000',
    channel: 'tiktok',
    customCode: 'NIAMEY10',
    status: 'active',
    tier: 'createur',
    commissionPerShopFcfa: 1000,
    proRevsharePercent: 20,
    payoutMethod: 'airtel_money',
    payoutAccount: '+22796000000',
    createdAt: '2026-12-01T00:00:00Z',
  };
  const payouts: AmbassadorPayout[] = [
    {
      id: 'p1',
      ambassadorUserId: 'u1',
      amountFcfa: 2000,
      payoutMethod: 'airtel_money',
      payoutAccount: '+22796000000',
      status: 'paid',
      createdAt: '2026-12-12T00:00:00Z',
    },
    {
      id: 'p2',
      ambassadorUserId: 'u1',
      amountFcfa: 1000,
      payoutMethod: 'airtel_money',
      payoutAccount: '+22796000000',
      status: 'pending',
      createdAt: '2026-12-15T00:00:00Z',
    },
  ];

  const summary = computeReferralSummary(profile, referrals, ambassador, payouts);
  assert.equal(summary.totalInvited, 2);
  assert.equal(summary.activeShops, 2);
  assert.equal(summary.proConversions, 1);
  assert.equal(summary.earnedProDays, 90);
  assert.equal(summary.earnedFcfa, 5000);
  assert.equal(summary.paidFcfa, 2000);
  assert.equal(summary.pendingPayoutFcfa, 1000);
  assert.equal(summary.availableFcfa, 2000);
});

test('buildAmbassadorPromoScripts embeds custom code and link', () => {
  const scripts = buildAmbassadorPromoScripts('MOUSSA', 'https://zando.app/r/MOUSSA');
  assert.equal(scripts.length, 2);
  assert.ok(scripts[0].text.includes('MOUSSA'));
  assert.ok(scripts[0].text.includes('https://zando.app/r/MOUSSA'));
});
