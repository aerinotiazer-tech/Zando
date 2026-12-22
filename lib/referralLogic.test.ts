import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminAmbassadorsCsv,
  buildAmbassadorPromoScripts,
  buildReferralShareUrl,
  buildReferralWhatsAppUrl,
  computeAmbassadorWeeklyStats,
  computeReferralSummary,
  deriveFallbackReferralCode,
  isValid6CharCode,
  normalizeReferralCode,
} from './referralLogic';
import type {
  AdminAmbassadorRow,
  AmbassadorPayout,
  AmbassadorShopRecord,
  ReferralProfile,
  ReferralRecord,
} from '@/types/shop';

test('normalizeReferralCode cleans whitespace and invalid chars while uppercasing', () => {
  assert.equal(normalizeReferralCode('  k7m3np! '), 'K7M3NP');
  assert.equal(normalizeReferralCode('zando_4821'), 'ZANDO_4821');
  assert.equal(normalizeReferralCode(''), '');
});

test('deriveFallbackReferralCode generates deterministic 6-char codes without 0/O/1/I', () => {
  for (const seed of ['user-123-abc', 'boutique-wadata', 'niamey-001', 'a', 'zando']) {
    const code = deriveFallbackReferralCode(seed);
    assert.equal(code.length, 6);
    assert.ok(isValid6CharCode(code), `Invalid code: ${code}`);
    assert.equal(/[0O1I]/.test(code), false);
  }
  assert.equal(
    deriveFallbackReferralCode('user-123-abc'),
    deriveFallbackReferralCode('user-123-abc')
  );
});

test('buildReferralShareUrl and buildReferralWhatsAppUrl match required Zando sharing format', () => {
  const shareUrl = buildReferralShareUrl('https://zando.app/', 'k7m3np');
  assert.equal(shareUrl, 'https://zando.app/app?ref=K7M3NP');

  const wa = buildReferralWhatsAppUrl('k7m3np', shareUrl);
  assert.ok(wa.startsWith('https://wa.me/?text='));
  const decoded = decodeURIComponent(wa);
  assert.ok(
    decoded.includes(
      "J'utilise Zando pour mes ventes et mes dettes, ça se fait à la voix. Essaie avec mon code K7M3NP : https://zando.app/app?ref=K7M3NP"
    )
  );
});

test('computeReferralSummary tracks inscrits, actifs, Pro days, and monthly 10-reward cap', () => {
  const now = new Date('2026-12-21T12:00:00.000Z');
  const profile: ReferralProfile = {
    userId: 'u1',
    referralCode: 'K7M3NP',
    typeCompte: 'normal',
    premiumJusquAu: '2027-02-20T00:00:00.000Z',
    proBonusDays: 60,
    rewardBalanceFcfa: 0,
    createdAt: '2026-12-01T00:00:00Z',
  };
  const referrals: ReferralRecord[] = [
    {
      id: 'r1',
      filleulNom: 'Boutique Wadata',
      statut: 'récompensé',
      ventesCount: 6,
      dateCreation: '2026-12-10T00:00:00Z',
      dateActivation: '2026-12-12T00:00:00Z',
    },
    {
      id: 'r2',
      filleulNom: 'Alimentation Maradi',
      statut: 'actif',
      ventesCount: 5,
      dateCreation: '2026-12-11T00:00:00Z',
      dateActivation: '2026-12-14T00:00:00Z',
    },
    {
      id: 'r3',
      filleulNom: 'Épicerie Zinder',
      statut: 'inscrit',
      ventesCount: 2,
      dateCreation: '2026-12-18T00:00:00Z',
      dateActivation: null,
    },
  ];
  const payouts: AmbassadorPayout[] = [];

  const summary = computeReferralSummary(profile, referrals, null, payouts, now);
  assert.equal(summary.totalInvited, 3);
  assert.equal(summary.activeShops, 2);
  assert.equal(summary.rewardedShops, 1);
  assert.equal(summary.monthlyRewardsUsed, 1);
  assert.equal(summary.monthlyRewardsLimit, 10);
  assert.equal(summary.earnedProDays, 60);
  assert.equal(summary.premiumJusquAu, '2027-02-20T00:00:00.000Z');
});

test('computeAmbassadorWeeklyStats groups boutiques inscrites et actives (10+ ventes) par semaine', () => {
  const shops: AmbassadorShopRecord[] = [
    {
      id: 's1',
      shopName: 'Boutique A',
      ventesCount: 12,
      isActive10: true,
      statut: 'récompensé',
      dateCreation: '2026-12-14T10:00:00Z',
      dateActivation: '2026-12-16T10:00:00Z',
    },
    {
      id: 's2',
      shopName: 'Boutique B',
      ventesCount: 7,
      isActive10: false,
      statut: 'récompensé',
      dateCreation: '2026-12-15T10:00:00Z',
      dateActivation: '2026-12-16T12:00:00Z',
    },
  ];
  const weeks = computeAmbassadorWeeklyStats(shops);
  assert.equal(weeks.length, 1);
  assert.equal(weeks[0].weekStartIso, '2026-12-14');
  assert.equal(weeks[0].inscribedCount, 2);
  assert.equal(weeks[0].activeCount, 1);
});

test('buildAdminAmbassadorsCsv outputs required columns and escapes spreadsheet formulas', () => {
  const rows: AdminAmbassadorRow[] = [
    {
      userId: 'u1',
      email: 'amb@zando.ne',
      shopName: '=SUM(A1)',
      referralCode: 'K7M3NP',
      typeCompte: 'ambassadeur',
      totalInscribed: 8,
      totalActive10: 5,
      weeklyInscribed: 3,
      weeklyActive10: 2,
      lastActivityAt: '2026-12-21T10:00:00Z',
    },
  ];
  const csv = buildAdminAmbassadorsCsv(rows, new Date('2026-12-21T00:00:00Z'));
  assert.ok(csv.includes('ambassadeur,boutiques actives,date'));
  assert.ok(csv.includes("'=SUM(A1) (K7M3NP),2,2026-12-21"));
});

test('buildAmbassadorPromoScripts embeds custom code and link', () => {
  const scripts = buildAmbassadorPromoScripts('K7M3NP', 'https://zando.app/app?ref=K7M3NP');
  assert.equal(scripts.length, 2);
  assert.ok(scripts[0].text.includes('K7M3NP'));
  assert.ok(scripts[0].text.includes('https://zando.app/app?ref=K7M3NP'));
});
