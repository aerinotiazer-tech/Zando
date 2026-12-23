export type PaymentMethodId = 'airtel_money' | 'wave' | 'amanata' | 'mynita';

export type ClientPlatform = 'android' | 'ios' | 'desktop';

export interface PaymentMethodDefinition {
  id: PaymentMethodId;
  label: string;
  shortLabel: string;
  subtitle: string;
  ussdCode?: string;
  androidPackage?: string;
  androidScheme?: string;
  playStoreUrl?: string;
  appStoreUrl?: string;
  txLabel: string;
  txPlaceholder: string;
}

export const NIGER_PAYMENT_METHODS: PaymentMethodDefinition[] = [
  {
    id: 'airtel_money',
    label: 'Airtel Money',
    shortLabel: 'Airtel',
    subtitle: 'Code USSD *436#',
    ussdCode: '*436#',
    txLabel: 'ID de transaction Airtel Money',
    txPlaceholder: 'Ex. MP261223.1402.A12345',
  },
  {
    id: 'wave',
    label: 'Wave',
    shortLabel: 'Wave',
    subtitle: 'Ouvre l’app Wave',
    androidPackage: 'com.wave.personal',
    androidScheme: 'wave',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=com.wave.personal',
    appStoreUrl: 'https://apps.apple.com/app/wave-mobile-money/id1506979601',
    txLabel: 'ID de transaction Wave',
    txPlaceholder: 'Ex. T261223-XXXXXX',
  },
  {
    id: 'amanata',
    label: 'AmanaTa',
    shortLabel: 'AmanaTa',
    subtitle: 'Ouvre l’app AmanaTa',
    androidPackage: 'com.iisoft.tm.appamana',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=com.iisoft.tm.appamana',
    txLabel: 'Référence de transfert AmanaTa',
    txPlaceholder: 'Ex. AMN261223XXXX',
  },
  {
    id: 'mynita',
    label: 'MyNITA',
    shortLabel: 'MyNITA',
    subtitle: 'Transfert NITA Niger',
    playStoreUrl: 'https://play.google.com/store/search?q=MyNITA%20NITA%20Transfert&c=apps',
    appStoreUrl: 'https://apps.apple.com/search?term=MyNITA',
    txLabel: 'Référence / code MyNITA',
    txPlaceholder: 'Ex. NITA261223XXXX',
  },
];

export function detectClientPlatform(userAgent?: string): ClientPlatform {
  const ua = String(
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  ).toLowerCase();
  if (ua.includes('android')) return 'android';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  return 'desktop';
}

export interface PaymentLaunchPlan {
  primaryUrl: string | null;
  fallbackStoreUrl: string | null;
  openInNewTab: boolean;
  actionLabel: string;
  steps: string[];
  ussdCode?: string;
}

/**
 * Builds the best direct launch URI for each Niger payment method without
 * inventing unverified deep-link schemes.
 */
export function buildPaymentLaunchPlan(
  methodId: PaymentMethodId,
  paymentNumber: string,
  amountLabel: string,
  platform: ClientPlatform
): PaymentLaunchPlan {
  const method =
    NIGER_PAYMENT_METHODS.find((m) => m.id === methodId) ||
    NIGER_PAYMENT_METHODS[0];
  const cleanNumber = paymentNumber.trim();

  if (method.id === 'airtel_money' && method.ussdCode) {
    const encodedUssd = method.ussdCode.replace('#', '%23');
    return {
      primaryUrl: `tel:${encodedUssd}`,
      fallbackStoreUrl: null,
      openInNewTab: false,
      actionLabel: `Composer ${method.ussdCode}`,
      ussdCode: method.ussdCode,
      steps: [
        `Le numéro ${cleanNumber} est copié.`,
        `Appuie sur « Composer ${method.ussdCode} » puis choisis Transfert d’argent.`,
        `Colle ${cleanNumber}, envoie exactement ${amountLabel}, puis colle l’ID reçu ici.`,
      ],
    };
  }

  if (method.androidPackage && platform === 'android') {
    const scheme = method.androidScheme || 'https';
    const fallback = encodeURIComponent(method.playStoreUrl || '');
    const intentUrl = fallback
      ? `intent://#Intent;scheme=${scheme};package=${method.androidPackage};S.browser_fallback_url=${fallback};end`
      : `intent://#Intent;scheme=${scheme};package=${method.androidPackage};end`;
    return {
      primaryUrl: intentUrl,
      fallbackStoreUrl: method.playStoreUrl || null,
      openInNewTab: false,
      actionLabel: `Ouvrir ${method.label}`,
      steps: [
        `Le numéro ${cleanNumber} est copié.`,
        `Appuie sur « Ouvrir ${method.label} » et choisis Envoyer / Transfert.`,
        `Colle ${cleanNumber}, envoie exactement ${amountLabel}, puis colle l’ID reçu ici.`,
      ],
    };
  }

  const storeUrl =
    platform === 'ios'
      ? method.appStoreUrl || method.playStoreUrl || null
      : method.playStoreUrl || method.appStoreUrl || null;

  return {
    primaryUrl: storeUrl,
    fallbackStoreUrl: storeUrl,
    openInNewTab: Boolean(storeUrl),
    actionLabel: `Ouvrir ${method.label}`,
    steps: [
      `Le numéro ${cleanNumber} est copié.`,
      `Ouvre ${method.label} sur ton téléphone et choisis Envoyer / Transfert.`,
      `Colle ${cleanNumber}, envoie exactement ${amountLabel}, puis colle l’ID reçu ici.`,
    ],
  };
}
