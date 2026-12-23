import type { ShopSummary } from '@/types/shop';

/**
 * Identifies transient network, timeout, or upstream availability errors
 * where the user's cached local session and shop data MUST be preserved.
 */
export function isTransientNetworkError(
  message?: string | null,
  status?: number | null
): boolean {
  if (typeof status === 'number') {
    if (status === 0 || status === 408 || status === 429 || status >= 500) {
      return true;
    }
  }
  const lower = String(message || '').toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('fetch failed') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborted') ||
    lower.includes('offline') ||
    lower.includes('retryable') ||
    lower.includes('connection') ||
    lower.includes('econnreset')
  );
}

/**
 * Decides whether /app should show the onboarding wizard.
 * Existing onboarded shops MUST NEVER be bounced back to onboarding
 * simply because the user is offline or auth metadata hasn't refreshed.
 */
export function shouldRequireOnboarding(params: {
  supabaseActive: boolean;
  hasUser: boolean;
  userOnboardingDone: boolean;
  shopCount: number;
  activeShopOnboarded: boolean;
  isOffline: boolean;
  showLocalWizard?: boolean;
}): boolean {
  if (!params.supabaseActive) {
    return Boolean(params.showLocalWizard) || !params.activeShopOnboarded;
  }
  if (!params.hasUser) {
    return false;
  }
  // If we already have a completed shop locally or remotely, enter the app directly.
  if (params.shopCount > 0 && params.activeShopOnboarded) {
    return false;
  }
  // Never kick an offline user with a cached shop into a wizard that requires network.
  if (params.isOffline && params.shopCount > 0) {
    return false;
  }
  return (
    params.shopCount === 0 ||
    !params.activeShopOnboarded ||
    !params.userOnboardingDone
  );
}

/**
 * Merges a remote shop listing result with locally cached shops so transient
 * network failures never wipe the local shop list to [].
 */
export function pickFallbackShops(
  remoteResult: { ok: boolean; shops: ShopSummary[] },
  localShops: ShopSummary[]
): ShopSummary[] {
  if (!remoteResult.ok) {
    return localShops;
  }
  return remoteResult.shops;
}

/**
 * Races an async call against a timeout so dead/flaky mobile networks
 * fall back cleanly to cached offline data instead of hanging forever.
 */
export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  fallback: T
): Promise<T> {
  return new Promise<T>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, timeoutMs);
    promise.then(
      (value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      },
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(fallback);
        }
      }
    );
  });
}
