import type {
  AmbassadorChannel,
  AmbassadorPayout,
  AmbassadorProfile,
  PayoutMethod,
  ReferralProfile,
  ReferralRecord,
  ReferralSummaryStats,
} from '@/types/shop';

const PENDING_REF_KEY = 'zando_pending_ref_v1';

export const REFERRAL_MILESTONES = [
  {
    target: 1,
    title: '1er commerçant invité',
    reward: '+30 jours Pro offerts',
  },
  {
    target: 3,
    title: '3 boutiques actives',
    reward: '+90 jours Pro & 2 500 FCFA bonus',
  },
  {
    target: 5,
    title: '5 boutiques actives',
    reward: 'Accès Ambassadeur · 1 000 FCFA / boutique',
  },
] as const;

export const AMBASSADOR_CHANNEL_OPTIONS: Array<{
  id: AmbassadorChannel;
  label: string;
}> = [
  { id: 'whatsapp', label: 'WhatsApp & Statuts' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'terrain', label: 'Agent terrain / Marché' },
  { id: 'autre', label: 'Autre réseau' },
];

export const PAYOUT_METHOD_OPTIONS: Array<{
  id: PayoutMethod;
  label: string;
  placeholder: string;
}> = [
  { id: 'airtel_money', label: 'Airtel Money', placeholder: '+227 96 00 00 00' },
  { id: 'moov_money', label: 'Moov Money', placeholder: '+227 90 00 00 00' },
  { id: 'nita', label: 'Nita Transfert', placeholder: 'Nom complet + téléphone' },
  { id: 'amana', label: 'Amana Transfert', placeholder: 'Nom complet + téléphone' },
];

export function getChannelLabel(channel?: AmbassadorChannel | string): string {
  return (
    AMBASSADOR_CHANNEL_OPTIONS.find((c) => c.id === channel)?.label || 'WhatsApp'
  );
}

export function getPayoutMethodLabel(method?: PayoutMethod | string): string {
  return (
    PAYOUT_METHOD_OPTIONS.find((m) => m.id === method)?.label || 'Airtel Money'
  );
}

export function normalizeReferralCode(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function deriveFallbackReferralCode(seed?: string): string {
  const clean = (seed || 'zando').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!clean) return 'ZANDO-1001';
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 9000;
  }
  const suffix = String(1000 + hash);
  return `ZANDO-${suffix}`;
}

export function buildReferralShareUrl(origin: string, code: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanCode = normalizeReferralCode(code);
  return cleanCode ? `${cleanOrigin}/r/${cleanCode}` : `${cleanOrigin}/app`;
}

export function buildReferralWhatsAppUrl(
  code: string,
  shareUrl: string,
  shopName?: string
): string {
  const cleanCode = normalizeReferralCode(code);
  const sender = shopName?.trim() ? ` (${shopName.trim()})` : '';
  const text = [
    `Salam ! J'utilise Zando${sender} pour gérer mes ventes, mes dettes clients et mon stock à la voix en FCFA.`,
    `Inscris ta boutique gratuitement avec mon lien et reçois 14 jours Pro offerts (code ${cleanCode}) :`,
    shareUrl,
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildAmbassadorPromoScripts(
  code: string,
  shareUrl: string
): Array<{ id: string; title: string; channel: string; text: string }> {
  const cleanCode = normalizeReferralCode(code) || 'ZANDO';
  return [
    {
      id: 'whatsapp',
      title: 'Message WhatsApp commerçants',
      channel: 'WhatsApp',
      text: `Fini les cahiers perdus et les oublis de crédit ! Avec Zando, tu dictes ta vente en français, haoussa ou zarma et l'app calcule ton stock, tes dettes et ton vrai bénéfice en FCFA. Crée ta boutique gratuite avec mon code ${cleanCode} (14 jours Pro offerts) : ${shareUrl}`,
    },
    {
      id: 'tiktok',
      title: 'Script vidéo TikTok / Facebook (30 s)',
      channel: 'TikTok / Reels',
      text: `« Commerçant au Niger : tu sais combien tes clients te doivent aujourd'hui sans ouvrir ton cahier ? Regarde Zando : tu appuies sur le micro, tu dis "Moussa a pris 2 sacs de riz à crédit", et ça enregistre tout seul avec relance WhatsApp prête. Lien en bio ou tape mon code ${cleanCode} pour 14 jours Pro offerts ! »`,
    },
  ];
}

export function computeReferralSummary(
  profile: ReferralProfile | null,
  referrals: ReferralRecord[],
  ambassador: AmbassadorProfile | null,
  payouts: AmbassadorPayout[]
): ReferralSummaryStats {
  const totalInvited = referrals.length;
  const activeShops = referrals.filter(
    (r) => r.status === 'shop_active' || r.status === 'pro_converted'
  ).length;
  const proConversions = referrals.filter(
    (r) => r.status === 'pro_converted'
  ).length;

  const referralProDays = referrals.reduce(
    (sum, r) => sum + (Number(r.referrerRewardDays) || 0),
    0
  );
  const earnedProDays = Math.max(
    Number(profile?.proBonusDays) || 0,
    referralProDays
  );

  const referralFcfa = referrals.reduce(
    (sum, r) => sum + (Number(r.commissionFcfa) || 0),
    0
  );
  const earnedFcfa = Math.max(
    Number(profile?.rewardBalanceFcfa) || 0,
    referralFcfa
  );

  const paidFcfa = payouts
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + (Number(p.amountFcfa) || 0), 0);
  const pendingPayoutFcfa = payouts
    .filter((p) => p.status === 'pending')
    .reduce((sum, p) => sum + (Number(p.amountFcfa) || 0), 0);

  const availableFcfa = Math.max(
    0,
    earnedFcfa - paidFcfa - pendingPayoutFcfa + (ambassador ? 0 : 0)
  );

  return {
    totalInvited,
    activeShops,
    proConversions,
    earnedProDays,
    earnedFcfa,
    paidFcfa,
    pendingPayoutFcfa,
    availableFcfa,
  };
}

export function storePendingReferralCode(raw: string): string {
  const code = normalizeReferralCode(raw);
  if (typeof window !== 'undefined' && code) {
    try {
      window.localStorage.setItem(PENDING_REF_KEY, code);
    } catch {
      // Ignore storage errors
    }
  }
  return code;
}

export function readPendingReferralCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    return normalizeReferralCode(window.localStorage.getItem(PENDING_REF_KEY));
  } catch {
    return '';
  }
}

export function clearPendingReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_REF_KEY);
  } catch {
    // Ignore storage errors
  }
}
