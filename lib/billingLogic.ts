import type { BillingPeriod, PlanId, QuotaInfo } from '@/types/shop';

export const FREE_MONTHLY_AI_LIMIT = 30;
export const FREE_WARNING_THRESHOLD = 25;
export const PAID_FAIR_USE_AI_LIMIT = 1500;
export const PIONEER_CAP = 100;
export const PIONEER_FREE_DAYS = 180;
export const PIONEER_DISCOUNT_PERCENT = 30;
export const PRO_MAX_EMPLOYEES = 3;

/**
 * Default transition date (30 days from launch on 2026-12-23).
 * Before this date, the announcement banner is shown in /app and quota is tracked
 * without hard-blocking free accounts.
 */
export const DEFAULT_FREE_LIMIT_EFFECTIVE_AT = '2027-01-22T00:00:00Z';

export const DEFAULT_AIRTEL_MONEY_NUMBER = '+227 88 27 00 88';
export const DEFAULT_PAYMENT_METHODS_LABEL = 'Airtel Money · Wave · AmanaTa · MyNITA';
export const DEFAULT_SUPPORT_WHATSAPP_NUMBERS = [
  '+227 88 27 00 88',
  '+261 32 62 036 21',
];

export function parseSupportWhatsappNumbers(raw: string | null | undefined): string[] {
  const parts = String(raw || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.replace(/\D/g, '').length >= 8);
  return parts.length > 0 ? parts : [...DEFAULT_SUPPORT_WHATSAPP_NUMBERS];
}

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyPriceFcfa: number;
  annualPriceFcfa: number;
  pioneerMonthlyPriceFcfa: number;
  pioneerAnnualPriceFcfa: number;
  recommended: boolean;
  ctaLabel: string;
  features: string[];
}

export const PLAN_DEFINITIONS: PlanDefinition[] = [
  {
    id: 'free',
    name: 'Gratuit',
    tagline: 'Pour bien démarrer ta boutique',
    monthlyPriceFcfa: 0,
    annualPriceFcfa: 0,
    pioneerMonthlyPriceFcfa: 0,
    pioneerAnnualPriceFcfa: 0,
    recommended: false,
    ctaLabel: 'Continuer gratuitement',
    features: [
      'Cahier de ventes, dettes et stock',
      'Saisie manuelle illimitée',
      '30 saisies vocales ou questions par mois',
      '1 boutique complète',
      'Mode hors ligne et sauvegarde cloud',
    ],
  },
  {
    id: 'plus',
    name: 'Plus',
    tagline: 'Pour gagner du temps chaque jour',
    monthlyPriceFcfa: 1000,
    annualPriceFcfa: 10000,
    pioneerMonthlyPriceFcfa: 700,
    pioneerAnnualPriceFcfa: 7000,
    recommended: true,
    ctaLabel: 'Choisir Plus',
    features: [
      'Tout ce qui est dans Gratuit',
      'Assistant vocal sans limite (usage raisonnable)',
      'Rappels de dettes par WhatsApp (message prérempli)',
      'Résumé de la semaine prêt à partager',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Pour une équipe et plusieurs boutiques',
    monthlyPriceFcfa: 2500,
    annualPriceFcfa: 25000,
    pioneerMonthlyPriceFcfa: 1750,
    pioneerAnnualPriceFcfa: 17500,
    recommended: false,
    ctaLabel: 'Choisir Pro',
    features: [
      'Tout ce qui est dans Plus',
      'Comptes employés (jusqu’à 3 par boutique)',
      'Plusieurs boutiques avec sélecteur rapide',
      'Export PDF et Excel',
      'Support prioritaire sur WhatsApp',
    ],
  },
];

export function getPlanPriceFcfa(
  plan: PlanId,
  period: BillingPeriod,
  isPioneer = false
): number {
  if (plan === 'free') return 0;
  if (plan === 'plus') {
    if (period === 'annual') return isPioneer ? 7000 : 10000;
    return isPioneer ? 700 : 1000;
  }
  if (period === 'annual') return isPioneer ? 17500 : 25000;
  return isPioneer ? 1750 : 2500;
}

export function getEffectivePlan(
  storedPlan: PlanId,
  planExpiresAt: string | null | undefined,
  now: Date = new Date()
): { plan: PlanId; expired: boolean } {
  if (storedPlan === 'free') {
    return { plan: 'free', expired: false };
  }
  if (!planExpiresAt) {
    return { plan: storedPlan, expired: false };
  }
  const expiresMs = new Date(planExpiresAt).getTime();
  if (!Number.isFinite(expiresMs)) {
    return { plan: storedPlan, expired: false };
  }
  if (expiresMs < now.getTime()) {
    return { plan: 'free', expired: true };
  }
  return { plan: storedPlan, expired: false };
}

/**
 * Adds extra days (e.g. +30d from referral or +30/+365d from payment)
 * starting from max(currentExpiry, now) so users never lose paid days.
 */
export function addDaysToSubscription(
  currentExpiresAt: string | null | undefined,
  daysToAdd: number,
  now: Date = new Date()
): string {
  const safeDays = Math.max(0, Math.round(daysToAdd));
  const nowMs = now.getTime();
  const currentMs = currentExpiresAt ? new Date(currentExpiresAt).getTime() : 0;
  const baseMs = Number.isFinite(currentMs) && currentMs > nowMs ? currentMs : nowMs;
  return new Date(baseMs + safeDays * 24 * 60 * 60 * 1000).toISOString();
}

export type QuotaPromptLevel = 'none' | 'warn_25' | 'limit_30';

export function getQuotaPromptLevel(
  plan: PlanId,
  quota: Pick<QuotaInfo, 'used' | 'limit'> | null | undefined
): QuotaPromptLevel {
  if (plan !== 'free' || !quota) return 'none';
  if (quota.used >= FREE_MONTHLY_AI_LIMIT) return 'limit_30';
  if (quota.used >= FREE_WARNING_THRESHOLD) return 'warn_25';
  return 'none';
}

export function isTransitionBannerVisible(
  freeLimitEffectiveAt: string | null | undefined,
  now: Date = new Date()
): { visible: boolean; daysLeft: number; formattedDate: string } {
  const iso = freeLimitEffectiveAt || DEFAULT_FREE_LIMIT_EFFECTIVE_AT;
  const targetMs = new Date(iso).getTime();
  if (!Number.isFinite(targetMs)) {
    return { visible: false, daysLeft: 0, formattedDate: '' };
  }
  const diffMs = targetMs - now.getTime();
  if (diffMs <= 0) {
    return { visible: false, daysLeft: 0, formattedDate: '' };
  }
  const daysLeft = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  const formattedDate = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(targetMs));
  return { visible: daysLeft <= 35, daysLeft, formattedDate };
}

export function normalizeAirtelTransactionId(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function isValidAirtelTransactionId(raw: string): boolean {
  const norm = normalizeAirtelTransactionId(raw);
  return norm.length >= 6 && norm.length <= 64 && /^[A-Z0-9._-]+$/.test(norm);
}

export function canCreateAdditionalShop(plan: PlanId, existingShopCount: number): boolean {
  if (plan === 'pro') return true;
  return existingShopCount < 1;
}

export function getPlanLabel(plan: PlanId): string {
  switch (plan) {
    case 'pro':
      return 'Pro';
    case 'plus':
      return 'Plus';
    default:
      return 'Gratuit';
  }
}

export function formatFrenchShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}
