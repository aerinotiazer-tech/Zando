import type {
  AdminAmbassadorRow,
  AmbassadorChannel,
  AmbassadorPayout,
  AmbassadorProfile,
  AmbassadorShopRecord,
  AmbassadorWeeklyBucket,
  PayoutMethod,
  ReferralProfile,
  ReferralRecord,
  ReferralSummaryStats,
} from '@/types/shop';

const PENDING_REF_KEY = 'zando_pending_ref_v1';
const PENDING_REF_COOKIE = 'zando_ref';

export const REFERRAL_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MIN_SALES_FOR_REFERRAL_ACTIVE = 5;
export const MIN_SALES_FOR_AMBASSADOR_ACTIVE = 10;
export const REWARD_DAYS_PER_ACTIVATION = 30;
export const MONTHLY_REFERRAL_REWARD_LIMIT = 10;

export const REFERRAL_MILESTONES = [
  {
    target: 1,
    title: '1er boutiquier actif (5 ventes)',
    reward: '+30 jours Pro offerts',
  },
  {
    target: 5,
    title: '5 boutiquiers actifs',
    reward: '+150 jours Pro cumulés',
  },
  {
    target: 10,
    title: '10 boutiquiers actifs / mois',
    reward: '+300 jours Pro (plafond mensuel)',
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

export function isValid6CharCode(raw?: string | null): boolean {
  const clean = normalizeReferralCode(raw);
  return /^[A-HJ-NP-Z2-9]{6}$/.test(clean);
}

/**
 * Generates a deterministic 6-character code from seed using the unambiguous
 * alphabet (A-Z sans O/I, 2-9 sans 0/1) as a fallback when offline.
 */
export function deriveFallbackReferralCode(seed?: string): string {
  const clean = (seed || 'ZANDO').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  let h = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    h ^= h >>> 13;
    h = Math.imul(h, 16777619);
    const idx = Math.abs(h) % REFERRAL_CODE_ALPHABET.length;
    code += REFERRAL_CODE_ALPHABET[idx];
  }
  return code;
}

export function buildReferralShareUrl(origin: string, code: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanCode = normalizeReferralCode(code);
  return cleanCode
    ? `${cleanOrigin}/app?ref=${encodeURIComponent(cleanCode)}`
    : `${cleanOrigin}/app`;
}

export function buildReferralWhatsAppUrl(
  code: string,
  shareUrl: string
): string {
  const cleanCode = normalizeReferralCode(code);
  const text = `J'utilise Zando pour mes ventes et mes dettes, ça se fait à la voix. Essaie avec mon code ${cleanCode} : ${shareUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildAmbassadorPromoScripts(
  code: string,
  shareUrl: string
): Array<{ id: string; title: string; channel: string; text: string }> {
  const cleanCode = normalizeReferralCode(code) || 'ZANDO2';
  return [
    {
      id: 'whatsapp',
      title: 'Message WhatsApp commerçants',
      channel: 'WhatsApp',
      text: `J'utilise Zando pour mes ventes et mes dettes, ça se fait à la voix. Essaie avec mon code ${cleanCode} : ${shareUrl}`,
    },
    {
      id: 'tiktok',
      title: 'Script vidéo TikTok / Facebook (30 s)',
      channel: 'TikTok / Reels',
      text: `« Commerçant au Niger : tu sais combien tes clients te doivent aujourd'hui sans ouvrir ton cahier ? Regarde Zando : tu appuies sur le micro, tu dis "Moussa a pris 2 sacs de riz à crédit", et ça enregistre tout seul avec relance WhatsApp prête. Inscris-toi avec mon code ${cleanCode} et gagne 30 jours offerts dès ta 5e vente ! »`,
    },
  ];
}

export function computeReferralSummary(
  profile: ReferralProfile | null,
  referrals: ReferralRecord[],
  _ambassador: AmbassadorProfile | null = null,
  payouts: AmbassadorPayout[] = [],
  now: Date = new Date()
): ReferralSummaryStats {
  const totalInvited = referrals.length;
  const activeShops = referrals.filter(
    (r) => r.statut === 'actif' || r.statut === 'récompensé'
  ).length;
  const rewardedShops = referrals.filter(
    (r) => r.statut === 'récompensé'
  ).length;

  const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const monthlyRewardsUsed = referrals.filter((r) => {
    if (r.statut !== 'récompensé' || !r.dateActivation) return false;
    return r.dateActivation.slice(0, 7) === monthPrefix;
  }).length;

  const earnedProDays = Math.max(
    Number(profile?.proBonusDays) || 0,
    rewardedShops * REWARD_DAYS_PER_ACTIVATION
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

  return {
    totalInvited,
    activeShops,
    rewardedShops,
    earnedProDays,
    monthlyRewardsUsed,
    monthlyRewardsLimit: MONTHLY_REFERRAL_REWARD_LIMIT,
    premiumJusquAu: profile?.premiumJusquAu ?? null,
    proConversions: rewardedShops,
    earnedFcfa,
    paidFcfa,
    pendingPayoutFcfa,
    availableFcfa: Math.max(0, earnedFcfa - paidFcfa - pendingPayoutFcfa),
  };
}

export function getIsoWeekStartKey(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '1970-01-01';
  const day = d.getUTCDay(); // 0 = Sun, 1 = Mon
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diff)
  );
  return monday.toISOString().slice(0, 10);
}

export function formatWeekRangeLabel(weekStartIso: string): string {
  const d = new Date(`${weekStartIso}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return weekStartIso;
  return `Semaine du ${d.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })}`;
}

export function computeAmbassadorWeeklyStats(
  shops: AmbassadorShopRecord[]
): AmbassadorWeeklyBucket[] {
  const map = new Map<
    string,
    { inscribedCount: number; activeCount: number }
  >();

  for (const s of shops) {
    const createdWeek = getIsoWeekStartKey(s.dateCreation);
    const createdBucket = map.get(createdWeek) || {
      inscribedCount: 0,
      activeCount: 0,
    };
    createdBucket.inscribedCount += 1;
    if (s.isActive10 && !s.dateActivation) {
      createdBucket.activeCount += 1;
    }
    map.set(createdWeek, createdBucket);

    if (s.isActive10 && s.dateActivation) {
      const actWeek = getIsoWeekStartKey(s.dateActivation);
      const actBucket = map.get(actWeek) || {
        inscribedCount: 0,
        activeCount: 0,
      };
      actBucket.activeCount += 1;
      map.set(actWeek, actBucket);
    }
  }

  return Array.from(map.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([weekStartIso, counts]) => ({
      weekStartIso,
      label: formatWeekRangeLabel(weekStartIso),
      inscribedCount: counts.inscribedCount,
      activeCount: counts.activeCount,
    }));
}

function escapeCsvField(raw: string | number): string {
  const str = String(raw ?? '');
  // Neutralize Excel/Sheets formula injection prefixes
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildAdminAmbassadorsCsv(
  rows: AdminAmbassadorRow[],
  referenceDate: Date = new Date()
): string {
  const dateStr = referenceDate.toISOString().slice(0, 10);
  const header = 'ambassadeur,boutiques actives,date';
  const lines = rows.map((row) => {
    const label = row.shopName?.trim()
      ? `${row.shopName.trim()} (${row.referralCode})`
      : row.email || row.referralCode;
    return [
      escapeCsvField(label),
      escapeCsvField(row.weeklyActive10),
      escapeCsvField(row.lastActivityAt ? row.lastActivityAt.slice(0, 10) : dateStr),
    ].join(',');
  });
  return `\uFEFF${[header, ...lines].join('\n')}`;
}

export function formatRemainingDaysLabel(iso?: string | null): string {
  if (!iso) return '';
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return '';
  const diffDays = Math.max(
    0,
    Math.ceil((target.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
  );
  const formattedDate = target.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return `${formattedDate} (${diffDays} j restants)`;
}

function readCookieValue(name: string): string {
  if (typeof document === 'undefined') return '';
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      try {
        return decodeURIComponent(trimmed.slice(prefix.length));
      } catch {
        return trimmed.slice(prefix.length);
      }
    }
  }
  return '';
}

export function storePendingReferralCode(raw: string): string {
  const code = normalizeReferralCode(raw);
  if (typeof window !== 'undefined' && code) {
    try {
      window.localStorage.setItem(PENDING_REF_KEY, code);
    } catch {
      // Ignore storage errors
    }
    try {
      const secureFlag =
        window.location?.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${PENDING_REF_COOKIE}=${encodeURIComponent(
        code
      )}; path=/; max-age=2592000; SameSite=Lax${secureFlag}`;
    } catch {
      // Ignore cookie errors
    }
  }
  return code;
}

export function readPendingReferralCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    const fromStorage = normalizeReferralCode(
      window.localStorage.getItem(PENDING_REF_KEY)
    );
    if (fromStorage) return fromStorage;
  } catch {
    // Ignore storage errors
  }
  try {
    return normalizeReferralCode(readCookieValue(PENDING_REF_COOKIE));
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
  try {
    document.cookie = `${PENDING_REF_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    // Ignore cookie errors
  }
}
