import type {
  AccountType,
  AdminAmbassadorRow,
  AmbassadorPayout,
  AmbassadorProfile,
  AmbassadorShopRecord,
  AuthUserProfile,
  BillingPeriod,
  ChatMessage,
  OnboardingProfile,
  ParrainageStatut,
  PaymentRequest,
  ReferralProfile,
  ReferralRecord,
  ShopDataSnapshot,
  ShopEmployee,
  ShopSummary,
  SubscriptionStatus,
} from '@/types/shop';
import { getSupabaseClient } from './supabase';
import {
  DEFAULT_AIRTEL_MONEY_NUMBER,
  DEFAULT_FREE_LIMIT_EFFECTIVE_AT,
  getEffectivePlan,
} from './billingLogic';
import {
  deriveFallbackReferralCode,
  normalizeReferralCode,
} from './referralLogic';
import { isTransientNetworkError } from './offlineCache';

function extractOnboarding(meta: unknown): OnboardingProfile | undefined {
  if (!meta || typeof meta !== 'object') return undefined;
  const raw = (meta as Record<string, unknown>).onboarding;
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.completedAt !== 'string' || !obj.completedAt.trim()) {
    return undefined;
  }
  return {
    businessType: (obj.businessType as OnboardingProfile['businessType']) || 'epicerie',
    acquisitionSource:
      (obj.acquisitionSource as OnboardingProfile['acquisitionSource']) || 'autre',
    goals: Array.isArray(obj.goals)
      ? obj.goals.filter((g): g is string => typeof g === 'string')
      : [],
    shopSize: (obj.shopSize as OnboardingProfile['shopSize']) || 'starter',
    completedAt: obj.completedAt,
  };
}

function mapSupabaseUser(user: {
  id: string;
  email?: string | null;
  user_metadata?: unknown;
}): AuthUserProfile {
  return {
    id: user.id,
    email: user.email ?? '',
    mode: 'supabase',
    onboarding: extractOnboarding(user.user_metadata),
  };
}

const OFFLINE_USER_KEY = 'zando_offline_user_v1';
const OFFLINE_SUB_CACHE_KEY = 'zando_sub_cache_v1';

function saveOfflineUser(profile: AuthUserProfile | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!profile) {
      window.localStorage.removeItem(OFFLINE_USER_KEY);
      return;
    }
    // Store only safe non-secret display/identity fields (never passwords or tokens)
    const safe: AuthUserProfile = {
      id: profile.id,
      email: profile.email,
      mode: 'supabase',
      onboarding: profile.onboarding,
    };
    window.localStorage.setItem(OFFLINE_USER_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage quota errors
  }
}

export function readOfflineUser(): AuthUserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(OFFLINE_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUserProfile;
    if (!parsed || typeof parsed.id !== 'string' || !parsed.id.trim()) {
      return null;
    }
    return {
      id: parsed.id,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      mode: 'supabase',
      onboarding: parsed.onboarding,
    };
  } catch {
    return null;
  }
}

export function saveOfflineUserOnboarding(
  userId: string,
  onboarding: OnboardingProfile
): void {
  const existing = readOfflineUser();
  if (!existing || existing.id !== userId) return;
  saveOfflineUser({ ...existing, onboarding });
}

function saveCachedSubscription(userId: string, sub: SubscriptionStatus): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      OFFLINE_SUB_CACHE_KEY,
      JSON.stringify({ userId, sub })
    );
  } catch {
    // Ignore storage errors
  }
}

export function readCachedSubscription(userId?: string): SubscriptionStatus | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(OFFLINE_SUB_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: string; sub?: SubscriptionStatus };
    if (!parsed?.sub) return null;
    if (userId && parsed.userId && parsed.userId !== userId) return null;
    // Always re-evaluate expiration locally when displaying offline
    const eff = getEffectivePlan(parsed.sub.storedPlan, parsed.sub.planExpiresAt);
    return {
      ...parsed.sub,
      plan: eff.plan,
      expired: eff.expired,
    };
  } catch {
    return null;
  }
}

function isNetworkFailureMessage(message?: string, status?: number): boolean {
  return isTransientNetworkError(message, status);
}

/**
 * Isolated Supabase Auth & Multi-Shop PostgreSQL persistence adapter.
 * Every query relies on Supabase RLS (is_shop_member(shop_id)).
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value?: string): boolean {
  return Boolean(value && UUID_RE.test(value));
}

export function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface SyncResult {
  ok: boolean;
  error?: string;
}

export function translateAuthError(message?: string): string {
  const raw = (message || '').trim();
  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou mot de passe incorrect.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'Si cet e-mail peut être utilisé, vous recevrez un lien de vérification. Sinon, essayez de vous connecter ou « Mot de passe oublié ».';
  }
  if (lower.includes('email not confirmed')) {
    return 'Veuillez confirmer votre e-mail en cliquant sur le lien reçu avant de vous connecter.';
  }
  if (lower.includes('password should be at least')) {
    return 'Le mot de passe doit contenir au moins 6 caractères.';
  }
  if (
    lower.includes('same password') ||
    lower.includes('different from the old password')
  ) {
    return 'Choisissez un mot de passe différent de l’ancien.';
  }
  if (
    lower.includes('otp_expired') ||
    lower.includes('token has expired') ||
    lower.includes('link is invalid') ||
    lower.includes('auth session missing')
  ) {
    return 'Ce lien de réinitialisation a expiré ou n’est plus valide. Demandez un nouveau lien.';
  }
  if (
    lower.includes('invalid email') ||
    lower.includes('unable to validate email') ||
    (lower.includes('email address') && lower.includes('invalid'))
  ) {
    return 'Adresse e-mail invalide. Vérifiez le format (ex. nom@gmail.com).';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Trop de tentatives. Patientez quelques minutes avant de réessayer.';
  }
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Connexion Internet indisponible. Vérifiez votre réseau et réessayez.';
  }
  if (raw === 'SUPABASE_NOT_CONFIGURED') {
    return "Le service de comptes n'est pas encore activé sur ce serveur.";
  }
  return raw || 'Une erreur est survenue. Réessayez dans un instant.';
}

function firstError(
  ...results: Array<{ error?: { message?: string } | null }>
): string | null {
  for (const r of results) {
    if (r?.error?.message) return r.error.message;
  }
  return null;
}

const PAGE_SIZE = 500;
const MAX_ROWS_PER_TABLE = 5000;

async function fetchAllPaged(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  makeQuery: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: { message?: string } | null }>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<{ data: any[]; error: { message?: string } | null }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const all: any[] = [];
  for (let offset = 0; offset < MAX_ROWS_PER_TABLE; offset += PAGE_SIZE) {
    const { data, error } = await makeQuery(offset, offset + PAGE_SIZE - 1);
    if (error) return { data: all, error };
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return { data: all, error: null };
}

export const supabaseSync = {
  onAuthStateChange(
    callback: (user: AuthUserProfile | null) => void
  ): () => void {
    const sb = getSupabaseClient();
    if (!sb) return () => {};
    const { data } = sb.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        callback(mapSupabaseUser(session.user));
      } else {
        callback(null);
      }
    });
    return () => {
      data.subscription.unsubscribe();
    };
  },

  onPasswordRecovery(callback: () => void): () => void {
    const sb = getSupabaseClient();
    if (!sb) return () => {};
    const { data } = sb.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        callback();
      }
    });
    return () => {
      data.subscription.unsubscribe();
    };
  },

  async getCurrentUser(): Promise<AuthUserProfile | null> {
    const sb = getSupabaseClient();
    if (!sb) return null;

    // 1. Read persisted local session FIRST (instant, works 100% offline).
    let sessionUser: AuthUserProfile | null = null;
    try {
      const { data: sessionData } = await sb.auth.getSession();
      if (sessionData?.session?.user) {
        sessionUser = mapSupabaseUser(sessionData.session.user);
        saveOfflineUser(sessionUser);
      }
    } catch {
      // Fall back to cached offline user profile below
    }

    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (isOffline) {
      return sessionUser || readOfflineUser();
    }

    // 2. When online, validate/refresh against Supabase Auth server.
    try {
      const { data, error } = await sb.auth.getUser();
      if (error) {
        const errStatus =
          typeof (error as { status?: number }).status === 'number'
            ? (error as { status?: number }).status
            : undefined;
        if (isNetworkFailureMessage(error.message, errStatus)) {
          return sessionUser || readOfflineUser();
        }
        // Explicitly invalid / revoked session (401/403) -> clear cached offline profile
        saveOfflineUser(null);
        return null;
      }
      if (!data.user) {
        return sessionUser || readOfflineUser();
      }
      const fresh = mapSupabaseUser(data.user);
      saveOfflineUser(fresh);
      return fresh;
    } catch {
      // Network/timeout failure -> keep user signed in offline with cached profile
      return sessionUser || readOfflineUser();
    }
  },

  async getAccessToken(): Promise<string | null> {
    const sb = getSupabaseClient();
    if (!sb) return null;
    try {
      const { data, error } = await sb.auth.getSession();
      if (error || !data.session?.access_token) return null;
      return data.session.access_token;
    } catch {
      return null;
    }
  },

  async signIn(email: string, password: string): Promise<AuthUserProfile> {
    const sb = getSupabaseClient();
    if (!sb) throw new Error(translateAuthError('SUPABASE_NOT_CONFIGURED'));
    const { data, error } = await sb.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error || !data.user) {
      throw new Error(translateAuthError(error?.message));
    }
    const mapped = mapSupabaseUser(data.user);
    saveOfflineUser(mapped);
    return mapped;
  },

  async signUp(
    email: string,
    password: string
  ): Promise<{ user: AuthUserProfile | null; needsEmailConfirm: boolean }> {
    const sb = getSupabaseClient();
    if (!sb) throw new Error(translateAuthError('SUPABASE_NOT_CONFIGURED'));
    const cleanEmail = email.trim().toLowerCase();

    const { data, error } = await sb.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo:
          typeof window !== 'undefined'
            ? `${window.location.origin}/app?welcome=1`
            : undefined,
      },
    });
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      // Neutral response avoids revealing whether an account already exists
      return { user: null, needsEmailConfirm: true };
    }
    if (!data.session || !data.user) {
      return { user: null, needsEmailConfirm: true };
    }

    return {
      user: mapSupabaseUser(data.user),
      needsEmailConfirm: false,
    };
  },

  async resendConfirmation(email: string): Promise<void> {
    const sb = getSupabaseClient();
    if (!sb) throw new Error(translateAuthError('SUPABASE_NOT_CONFIGURED'));
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      throw new Error('Entrez votre adresse e-mail.');
    }
    const { error } = await sb.auth.resend({
      type: 'signup',
      email: cleanEmail,
      options: {
        emailRedirectTo:
          typeof window !== 'undefined'
            ? `${window.location.origin}/app?welcome=1`
            : undefined,
      },
    });
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
  },

  async saveOnboardingProfile(
    userId: string,
    shopId: string | null,
    profile: OnboardingProfile
  ): Promise<SyncResult> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false };
    try {
      const authRes = await sb.auth.updateUser({
        data: { onboarding: profile, onboarding_completed: true },
      });
      if (authRes.error) {
        return { ok: false, error: authRes.error.message };
      }

      if (isUuid(userId)) {
        // Persist in dedicated table when migration has been executed
        try {
          await sb.from('user_onboarding').upsert({
            user_id: userId,
            shop_id: shopId && isUuid(shopId) ? shopId : null,
            business_type: profile.businessType,
            acquisition_source: profile.acquisitionSource,
            goals: profile.goals,
            shop_size: profile.shopSize,
            completed_at: profile.completedAt,
            updated_at: new Date().toISOString(),
          });
        } catch {
          // Gracefully keep auth metadata if SQL migration isn't applied yet
        }
      }

      if (shopId && isUuid(shopId)) {
        try {
          await sb
            .from('shops')
            .update({
              business_type: profile.businessType,
              acquisition_source: profile.acquisitionSource,
              shop_size: profile.shopSize,
              updated_at: new Date().toISOString(),
            })
            .eq('id', shopId);
        } catch {
          // Optional columns may not exist yet on older DB schema
        }
      }

      return { ok: true };
    } catch {
      return { ok: false, error: 'Impossible d’enregistrer le profil.' };
    }
  },

  async resetPassword(email: string): Promise<void> {
    const sb = getSupabaseClient();
    if (!sb) throw new Error(translateAuthError('SUPABASE_NOT_CONFIGURED'));
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      throw new Error('Entrez votre adresse e-mail.');
    }
    const { error } = await sb.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo:
        typeof window !== 'undefined'
          ? `${window.location.origin}/reinitialiser-mot-de-passe`
          : undefined,
    });
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
  },

  async updatePassword(newPassword: string): Promise<void> {
    const sb = getSupabaseClient();
    if (!sb) throw new Error(translateAuthError('SUPABASE_NOT_CONFIGURED'));
    if (!newPassword || newPassword.length < 6) {
      throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
    }
    if (newPassword.length > 128) {
      throw new Error('Le mot de passe est trop long (maximum 128 caractères).');
    }
    const { data, error } = await sb.auth.updateUser({
      password: newPassword,
    });
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
    if (data?.user) {
      saveOfflineUser(mapSupabaseUser(data.user));
    }
  },

  async signOut(): Promise<void> {
    saveOfflineUser(null);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(OFFLINE_SUB_CACHE_KEY);
      } catch {
        // ignore
      }
    }
    const sb = getSupabaseClient();
    if (!sb) return;
    try {
      await sb.auth.signOut();
    } catch {
      // Clear local UI state even if offline
    }
  },

  async listShopsStrict(): Promise<{
    ok: boolean;
    shops: ShopSummary[];
    error?: string;
  }> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, shops: [], error: 'Supabase non configuré.' };
    try {
      const { data, error } = await sb
        .from('shops')
        .select('id, name, city, phone, plan, created_at')
        .order('created_at', { ascending: true });
      if (error) {
        return { ok: false, shops: [], error: error.message };
      }
      if (!data) {
        return { ok: false, shops: [], error: 'Réponse vide.' };
      }
      return {
        ok: true,
        shops: data.map((row) => ({
          id: String(row.id),
          name: String(row.name),
          city: String(row.city || 'Niamey'),
          phone: row.phone ? String(row.phone) : undefined,
          plan:
            row.plan === 'pro' || row.plan === 'plus'
              ? row.plan
              : 'free',
          createdAt: String(row.created_at),
        })),
      };
    } catch (err) {
      return {
        ok: false,
        shops: [],
        error: err instanceof Error ? err.message : 'Erreur réseau.',
      };
    }
  },

  async listShops(): Promise<ShopSummary[]> {
    const res = await this.listShopsStrict();
    return res.shops;
  },

  async createShopStrict(
    ownerId: string,
    name: string,
    city = 'Niamey',
    phone?: string
  ): Promise<{ shop: ShopSummary | null; error?: string }> {
    const sb = getSupabaseClient();
    if (!sb) {
      return { shop: null, error: 'Client Supabase non configuré.' };
    }
    try {
      let { data: sessionData } = await sb.auth.getSession();
      if (!sessionData.session?.access_token) {
        const refreshed = await sb.auth.refreshSession();
        sessionData = { session: refreshed.data.session };
      }
      const activeOwnerId =
        sessionData.session?.user?.id || (isUuid(ownerId) ? ownerId : '');
      if (!sessionData.session?.access_token || !isUuid(activeOwnerId)) {
        return {
          shop: null,
          error:
            'Session expirée ou non connectée. Déconnectez-vous puis reconnectez-vous.',
        };
      }

      const shopId = generateUuidV4();
      const cleanName = name.trim().slice(0, 120) || 'Ma boutique';
      const cleanCity = city.trim().slice(0, 80) || 'Niamey';
      const cleanPhone = phone?.trim().slice(0, 32) || undefined;
      const nowIso = new Date().toISOString();

      // Insert with a client-generated UUID and omit .select() so PostgreSQL
      // does not evaluate SELECT RLS (is_shop_member) inside INSERT ... RETURNING.
      const { error } = await sb.from('shops').insert({
        id: shopId,
        owner_id: activeOwnerId,
        name: cleanName,
        city: cleanCity,
        phone: cleanPhone ?? null,
      });

      if (error) {
        const msg = (error.message || '').toLowerCase();
        const code = error.code || '';
        if (
          code === '42P01' ||
          msg.includes('does not exist') ||
          msg.includes('schema cache')
        ) {
          return {
            shop: null,
            error:
              'Table « shops » absente dans Supabase. Exécutez le script SQL (supabase/schema.sql) dans Supabase → SQL Editor.',
          };
        }
        if (code === '42501' || msg.includes('row-level security')) {
          return {
            shop: null,
            error:
              'Permission Supabase refusée (RLS). Exécutez le script supabase/schema.sql puis reconnectez-vous.',
          };
        }
        if (msg.includes('jwt') || msg.includes('token')) {
          return {
            shop: null,
            error: 'Session expirée. Déconnectez-vous puis reconnectez-vous.',
          };
        }
        return {
          shop: null,
          error: 'Impossible de créer la boutique pour le moment. Vérifiez votre connexion.',
        };
      }

      return {
        shop: {
          id: shopId,
          name: cleanName,
          city: cleanCity,
          phone: cleanPhone,
          plan: 'free',
          createdAt: nowIso,
        },
      };
    } catch (err) {
      return {
        shop: null,
        error:
          err instanceof Error && err.message
            ? err.message
            : 'Impossible de joindre Supabase. Vérifiez votre connexion.',
      };
    }
  },

  async createShop(
    ownerId: string,
    name: string,
    city = 'Niamey',
    phone?: string
  ): Promise<ShopSummary | null> {
    const res = await this.createShopStrict(ownerId, name, city, phone);
    return res.shop;
  },

  async loadShopSnapshot(shop: ShopSummary): Promise<ShopDataSnapshot | null> {
    const sb = getSupabaseClient();
    if (!sb || !isUuid(shop.id)) return null;
    const shopId = shop.id;

    const [
      productsRes,
      customersRes,
      salesRes,
      purchasesRes,
      expensesRes,
      debtsRes,
      paymentsRes,
      notifRes,
    ] = await Promise.all([
      fetchAllPaged((from, to) =>
        sb.from('products').select('*').eq('shop_id', shopId).order('id', { ascending: true }).range(from, to)
      ),
      fetchAllPaged((from, to) =>
        sb.from('customers').select('*').eq('shop_id', shopId).order('id', { ascending: true }).range(from, to)
      ),
      fetchAllPaged((from, to) =>
        sb.from('sales').select('*').eq('shop_id', shopId).order('date', { ascending: true }).order('id', { ascending: true }).range(from, to)
      ),
      fetchAllPaged((from, to) =>
        sb.from('purchases').select('*').eq('shop_id', shopId).order('date', { ascending: true }).order('id', { ascending: true }).range(from, to)
      ),
      fetchAllPaged((from, to) =>
        sb.from('expenses').select('*').eq('shop_id', shopId).order('date', { ascending: true }).order('id', { ascending: true }).range(from, to)
      ),
      fetchAllPaged((from, to) =>
        sb.from('debts').select('*').eq('shop_id', shopId).order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, to)
      ),
      fetchAllPaged((from, to) =>
        sb.from('debt_payments').select('*').eq('shop_id', shopId).order('date', { ascending: true }).order('id', { ascending: true }).range(from, to)
      ),
      sb.from('shop_notifications').select('last_action').eq('shop_id', shopId).maybeSingle(),
    ]);

    const err = firstError(
      productsRes,
      customersRes,
      salesRes,
      purchasesRes,
      expensesRes,
      debtsRes,
      paymentsRes,
      notifRes
    );
    if (err) {
      return null;
    }

    return {
      settings: {
        shopId: shop.id,
        shopName: shop.name,
        city: shop.city,
        phone: shop.phone,
        plan: shop.plan,
        onboarded: true,
        createdAt: shop.createdAt,
      },
      products: (productsRes.data ?? []).map((p) => ({
        id: String(p.id),
        name: String(p.name),
        unit: String(p.unit || 'unité'),
        stock: Number(p.stock) || 0,
        buyPrice: Number(p.buy_price) || 0,
        sellPrice: Number(p.sell_price) || 0,
        alertThreshold: Number(p.alert_threshold) || 3,
        updatedAt: String(p.updated_at),
      })),
      customers: (customersRes.data ?? []).map((c) => ({
        id: String(c.id),
        name: String(c.name),
        phone: c.phone ? String(c.phone) : undefined,
        createdAt: String(c.created_at),
      })),
      sales: (salesRes.data ?? []).map((s) => ({
        id: String(s.id),
        productId: s.product_id ? String(s.product_id) : null,
        productName: String(s.product_name),
        quantity: Number(s.quantity) || 1,
        unitPrice: Number(s.unit_price) || 0,
        unitCost: Number(s.unit_cost) || 0,
        total: Number(s.total) || 0,
        paidAmount: Number(s.paid_amount) || 0,
        customerId: s.customer_id ? String(s.customer_id) : null,
        customerName: s.customer_name ? String(s.customer_name) : null,
        paid: Boolean(s.paid),
        debtId: s.debt_id ? String(s.debt_id) : null,
        date: String(s.date),
        source:
          s.source === 'ai' || s.source === 'demo' ? s.source : 'manual',
      })),
      purchases: (purchasesRes.data ?? []).map((p) => ({
        id: String(p.id),
        productId: p.product_id ? String(p.product_id) : null,
        productName: String(p.product_name),
        quantity: Number(p.quantity) || 1,
        unitPrice: Number(p.unit_price) || 0,
        total: Number(p.total) || 0,
        date: String(p.date),
        source:
          p.source === 'ai' || p.source === 'demo' ? p.source : 'manual',
      })),
      expenses: (expensesRes.data ?? []).map((e) => ({
        id: String(e.id),
        label: String(e.label),
        category: e.category,
        amount: Number(e.amount) || 0,
        date: String(e.date),
        source:
          e.source === 'ai' || e.source === 'demo' ? e.source : 'manual',
      })),
      debts: (debtsRes.data ?? []).map((d) => ({
        id: String(d.id),
        customerId: String(d.customer_id),
        customerName: String(d.customer_name),
        productName: String(d.product_name),
        quantity: Number(d.quantity) || 1,
        originalAmount: Number(d.original_amount) || Number(d.amount) || 0,
        amount: Number(d.amount) || 0,
        paid: Boolean(d.paid),
        createdAt: String(d.created_at),
        paidAt: d.paid_at ? String(d.paid_at) : null,
        saleId: d.sale_id ? String(d.sale_id) : null,
        source:
          d.source === 'ai' || d.source === 'demo' ? d.source : 'manual',
      })),
      debtPayments: (paymentsRes.data ?? []).map((dp) => ({
        id: String(dp.id),
        debtId: String(dp.debt_id),
        customerId: String(dp.customer_id),
        customerName: String(dp.customer_name),
        amount: Number(dp.amount) || 0,
        date: String(dp.date),
      })),
      lastAction: (notifRes.data?.last_action as ShopDataSnapshot['lastAction']) ?? null,
    };
  },

  async pushShopSnapshot(
    shopId: string,
    store: ShopDataSnapshot
  ): Promise<SyncResult> {
    const sb = getSupabaseClient();
    if (!sb || !isUuid(shopId)) {
      return { ok: false, error: 'Synchronisation indisponible.' };
    }

    try {
      const shopRes = await sb
        .from('shops')
        .update({
          name: store.settings.shopName.trim().slice(0, 120) || 'Ma boutique',
          city: (store.settings.city || 'Niamey').trim().slice(0, 80),
          phone: store.settings.phone?.trim().slice(0, 32) || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', shopId);
      if (shopRes.error) return { ok: false, error: 'Erreur de sauvegarde.' };

      // Order matters due to foreign keys: products & customers first, then sales/debts/payments
      if (store.products.length > 0) {
        const res = await sb.from('products').upsert(
          store.products.map((p) => ({
            id: p.id,
            shop_id: shopId,
            name: p.name.slice(0, 120),
            unit: (p.unit || 'unité').slice(0, 40),
            stock: Math.max(0, Number(p.stock) || 0),
            buy_price: Math.max(0, Math.round(Number(p.buyPrice) || 0)),
            sell_price: Math.max(0, Math.round(Number(p.sellPrice) || 0)),
            alert_threshold: Math.max(0, Number(p.alertThreshold) || 0),
            updated_at: p.updatedAt,
          }))
        );
        if (res.error) return { ok: false, error: 'Erreur synchro produits.' };
      }

      if (store.customers.length > 0) {
        const res = await sb.from('customers').upsert(
          store.customers.map((c) => ({
            id: c.id,
            shop_id: shopId,
            name: c.name.slice(0, 120),
            phone: c.phone?.slice(0, 32) || null,
            created_at: c.createdAt,
          }))
        );
        if (res.error) return { ok: false, error: 'Erreur synchro clients.' };
      }

      if (store.sales.length > 0) {
        const res = await sb.from('sales').upsert(
          store.sales.map((s) => {
            const totalInt = Math.max(0, Math.round(Number(s.total) || 0));
            const paidInt = Math.max(
              0,
              Math.min(
                totalInt,
                Math.round(Number(s.paidAmount ?? (s.paid ? totalInt : 0)) || 0)
              )
            );
            return {
              id: s.id,
              shop_id: shopId,
              product_id: s.productId,
              product_name: s.productName.slice(0, 120),
              quantity: Math.max(1, Number(s.quantity) || 1),
              unit_price: Math.max(0, Math.round(Number(s.unitPrice) || 0)),
              unit_cost: Math.max(0, Math.round(Number(s.unitCost ?? 0) || 0)),
              total: totalInt,
              paid_amount: paidInt,
              customer_id: s.customerId,
              customer_name: s.customerName?.slice(0, 120) || null,
              paid: s.paid,
              debt_id: s.debtId ?? null,
              date: s.date,
              source: s.source,
            };
          })
        );
        if (res.error) return { ok: false, error: 'Erreur synchro ventes.' };
      }

      if (store.purchases.length > 0) {
        const res = await sb.from('purchases').upsert(
          store.purchases.map((p) => ({
            id: p.id,
            shop_id: shopId,
            product_id: p.productId,
            product_name: p.productName.slice(0, 120),
            quantity: Math.max(1, Number(p.quantity) || 1),
            unit_price: Math.max(0, Math.round(Number(p.unitPrice) || 0)),
            total: Math.max(0, Math.round(Number(p.total) || 0)),
            date: p.date,
            source: p.source,
          }))
        );
        if (res.error) return { ok: false, error: 'Erreur synchro achats.' };
      }

      if (store.expenses.length > 0) {
        const res = await sb.from('expenses').upsert(
          store.expenses.map((e) => ({
            id: e.id,
            shop_id: shopId,
            label: e.label.slice(0, 160),
            category: e.category,
            amount: Math.max(0, Math.round(Number(e.amount) || 0)),
            date: e.date,
            source: e.source,
          }))
        );
        if (res.error) return { ok: false, error: 'Erreur synchro dépenses.' };
      }

      if (store.debts.length > 0) {
        const res = await sb.from('debts').upsert(
          store.debts.map((d) => {
            const origInt = Math.max(0, Math.round(Number(d.originalAmount ?? d.amount) || 0));
            const remInt = Math.max(0, Math.min(origInt, Math.round(Number(d.amount) || 0)));
            return {
              id: d.id,
              shop_id: shopId,
              customer_id: d.customerId,
              customer_name: d.customerName.slice(0, 120),
              product_name: d.productName.slice(0, 120),
              quantity: Math.max(1, Number(d.quantity) || 1),
              original_amount: origInt,
              amount: remInt,
              paid: d.paid,
              created_at: d.createdAt,
              paid_at: d.paidAt ?? null,
              sale_id: d.saleId ?? null,
              source: d.source,
            };
          })
        );
        if (res.error) return { ok: false, error: 'Erreur synchro dettes.' };
      }

      if (store.debtPayments.length > 0) {
        const res = await sb.from('debt_payments').upsert(
          store.debtPayments
            .filter((dp) => Math.round(Number(dp.amount)) > 0)
            .map((dp) => ({
              id: dp.id,
              shop_id: shopId,
              debt_id: dp.debtId,
              customer_id: dp.customerId,
              customer_name: dp.customerName.slice(0, 120),
              amount: Math.round(Number(dp.amount)),
              date: dp.date,
            }))
        );
        if (res.error) return { ok: false, error: 'Erreur synchro paiements.' };
      }

      const notifRes = await sb.from('shop_notifications').upsert({
        shop_id: shopId,
        last_action: store.lastAction,
        updated_at: new Date().toISOString(),
      });
      if (notifRes.error) return { ok: false, error: 'Erreur synchro statut.' };

      return { ok: true };
    } catch {
      return { ok: false, error: 'Réseau indisponible.' };
    }
  },

  async deleteRow(
    table: 'products' | 'sales' | 'purchases' | 'expenses' | 'debts',
    shopId: string,
    rowId: string
  ): Promise<SyncResult> {
    const sb = getSupabaseClient();
    if (!sb || !isUuid(shopId) || !rowId) return { ok: false };
    try {
      const { error } = await sb
        .from(table)
        .delete()
        .eq('shop_id', shopId)
        .eq('id', rowId);
      if (error) return { ok: false, error: 'Suppression non synchronisée.' };
      return { ok: true };
    } catch {
      return { ok: false, error: 'Réseau indisponible.' };
    }
  },

  async pushChatMessages(
    shopId: string,
    messages: ChatMessage[]
  ): Promise<SyncResult> {
    const sb = getSupabaseClient();
    if (!sb || !isUuid(shopId)) return { ok: false };
    if (messages.length === 0) return { ok: true };

    try {
      const { error } = await sb.from('chat_messages').upsert(
        messages.slice(-50).map((m) => ({
          id: m.id,
          shop_id: shopId,
          role: m.role,
          text: m.text.slice(0, 4000),
          is_voice: Boolean(m.isVoice),
          ai_response: m.aiResponse ?? null,
          confirmation_state: m.confirmationState ?? null,
          data_card: m.dataCard ?? null,
          created_at: m.timestamp,
        }))
      );
      if (error) return { ok: false, error: 'Erreur synchro discussion.' };
      return { ok: true };
    } catch {
      return { ok: false, error: 'Réseau indisponible.' };
    }
  },

  async loadChatMessages(shopId: string): Promise<ChatMessage[] | null> {
    const sb = getSupabaseClient();
    if (!sb || !isUuid(shopId)) return null;
    try {
      const { data, error } = await sb
        .from('chat_messages')
        .select('*')
        .eq('shop_id', shopId)
        .order('created_at', { ascending: true })
        .limit(80);
      if (error || !data) return null;
      return data.map((row) => ({
        id: String(row.id),
        role: row.role,
        text: String(row.text),
        isVoice: Boolean(row.is_voice),
        timestamp: String(row.created_at),
        aiResponse: row.ai_response ?? undefined,
        confirmationState: row.confirmation_state ?? undefined,
        dataCard: row.data_card ?? null,
      }));
    } catch {
      return null;
    }
  },

  async validateReferralCode(code: string): Promise<{
    valid: boolean;
    code?: string;
    rateLimited?: boolean;
    error?: string;
  }> {
    const clean = normalizeReferralCode(code);
    if (clean.length < 3 || clean.length > 24) {
      return {
        valid: false,
        error: 'Code de parrainage invalide (6 caractères attendus).',
      };
    }

    // 1. Call server API route first (enforces 10 attempts/hour/IP rate limit)
    if (typeof window !== 'undefined') {
      try {
        const res = await fetch('/api/referral', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'validate', code: clean }),
        });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (res.status === 429) {
          return {
            valid: false,
            rateLimited: true,
            error:
              typeof data.error === 'string'
                ? data.error
                : 'Trop de tentatives de code (10 par heure max). Réessayez plus tard.',
          };
        }
        if (res.status !== 503 && res.status !== 404) {
          return {
            valid: Boolean(data.valid),
            code: typeof data.code === 'string' ? data.code : clean,
            error:
              typeof data.error === 'string'
                ? data.error
                : data.valid
                ? undefined
                : "Ce code de parrainage n'existe pas. Vérifiez-le ou laissez le champ vide.",
          };
        }
      } catch {
        // Fallback to direct Supabase RPC if Worker route unavailable
      }
    }

    const sb = getSupabaseClient();
    if (!sb) {
      return {
        valid: false,
        error: 'Service de validation indisponible pour le moment.',
      };
    }
    try {
      const { data, error } = await sb.rpc('validate_referral_code', {
        p_code: clean,
      });
      if (error || !data || typeof data !== 'object') {
        return {
          valid: false,
          error: 'Impossible de vérifier ce code pour le moment.',
        };
      }
      const res = data as Record<string, unknown>;
      const valid = Boolean(res.valid);
      return {
        valid,
        code: typeof res.code === 'string' ? res.code : clean,
        error: valid
          ? undefined
          : "Ce code de parrainage n'existe pas. Vérifiez-le ou laissez le champ vide.",
      };
    } catch {
      return {
        valid: false,
        error: 'Impossible de vérifier ce code pour le moment.',
      };
    }
  },

  async claimReferralCode(
    code: string,
    shopId: string | null,
    shopName: string,
    city = 'Niamey'
  ): Promise<{
    ok: boolean;
    alreadyClaimed?: boolean;
    rateLimited?: boolean;
    error?: string;
  }> {
    const clean = normalizeReferralCode(code);
    if (clean.length < 3 || clean.length > 24) {
      return { ok: false, error: 'Code de parrainage invalide.' };
    }
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, error: 'Connexion requise.' };

    const token = await this.getAccessToken();
    if (typeof window !== 'undefined' && token) {
      try {
        const res = await fetch('/api/referral', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'claim',
            code: clean,
            shopId: shopId && isUuid(shopId) ? shopId : null,
            shopName: shopName.trim().slice(0, 120),
            city: city.trim().slice(0, 80) || 'Niamey',
          }),
        });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (res.status === 429) {
          return {
            ok: false,
            rateLimited: true,
            error:
              typeof data.error === 'string'
                ? data.error
                : 'Trop de tentatives de code (10/heure max).',
          };
        }
        if (res.status !== 503 && res.status !== 404) {
          return {
            ok: Boolean(data.ok),
            alreadyClaimed: Boolean(data.already_claimed),
            error: typeof data.error === 'string' ? data.error : undefined,
          };
        }
      } catch {
        // Fallback to RPC if /api/referral unavailable
      }
    }

    try {
      const { data, error } = await sb.rpc('claim_referral_code', {
        p_code: clean,
        p_shop_id: shopId && isUuid(shopId) ? shopId : null,
        p_shop_name: shopName.trim().slice(0, 120) || null,
        p_city: city.trim().slice(0, 80) || 'Niamey',
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      const res = (data || {}) as Record<string, unknown>;
      return {
        ok: Boolean(res.ok),
        alreadyClaimed: Boolean(res.already_claimed),
        error: typeof res.error === 'string' ? res.error : undefined,
      };
    } catch {
      return { ok: false, error: 'Impossible de valider le parrainage.' };
    }
  },

  async getReferralHubState(userId: string): Promise<{
    profile: ReferralProfile;
    referrals: ReferralRecord[];
    monthlyRewardsUsed: number;
    ambassador: AmbassadorProfile | null;
    payouts: AmbassadorPayout[];
    isAdmin: boolean;
    schemaMissing: boolean;
  }> {
    const fallbackCode = deriveFallbackReferralCode(userId);
    const fallbackProfile: ReferralProfile = {
      userId,
      referralCode: fallbackCode,
      typeCompte: 'normal',
      premiumJusquAu: null,
      referredByCode: null,
      proBonusDays: 0,
      rewardBalanceFcfa: 0,
      createdAt: new Date().toISOString(),
    };
    const sb = getSupabaseClient();
    if (!sb || !isUuid(userId)) {
      return {
        profile: fallbackProfile,
        referrals: [],
        monthlyRewardsUsed: 0,
        ambassador: null,
        payouts: [],
        isAdmin: false,
        schemaMissing: false,
      };
    }

    const mapRpcPayload = (raw: Record<string, unknown>) => {
      const p = (raw.profile || {}) as Record<string, unknown>;
      const profile: ReferralProfile = {
        userId: String(p.user_id || userId),
        referralCode: String(p.referral_code || fallbackCode),
        typeCompte:
          p.type_compte === 'ambassadeur' ? 'ambassadeur' : 'normal',
        premiumJusquAu: p.premium_jusqu_au
          ? String(p.premium_jusqu_au)
          : null,
        referredByCode: p.referred_by_code ? String(p.referred_by_code) : null,
        proBonusDays: Number(p.pro_bonus_days) || 0,
        rewardBalanceFcfa: Number(p.reward_balance_fcfa) || 0,
        createdAt: String(p.created_at || new Date().toISOString()),
      };
      const rows = Array.isArray(raw.parrainages) ? raw.parrainages : [];
      const referrals: ReferralRecord[] = rows.map((item) => {
        const r = item as Record<string, unknown>;
        const rawStatut = String(r.statut || 'inscrit');
        const statut: ParrainageStatut =
          rawStatut === 'récompensé' || rawStatut === 'actif'
            ? rawStatut
            : 'inscrit';
        return {
          id: String(r.id),
          filleulNom: String(r.filleul_nom || 'Boutique'),
          statut,
          ventesCount: Number(r.ventes_count) || 0,
          dateCreation: String(r.date_creation || new Date().toISOString()),
          dateActivation: r.date_activation ? String(r.date_activation) : null,
          notifieParrain: Boolean(r.notifie_parrain),
        };
      });
      return {
        profile,
        referrals,
        monthlyRewardsUsed: Number(raw.monthly_rewards_used) || 0,
        ambassador: null,
        payouts: [],
        isAdmin: Boolean(raw.is_admin === true),
        schemaMissing: false,
      };
    };

    try {
      const token = await this.getAccessToken();
      if (typeof window !== 'undefined' && token) {
        try {
          const apiRes = await fetch('/api/referral', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ action: 'state' }),
          });
          if (apiRes.ok) {
            const payload = (await apiRes.json()) as Record<string, unknown>;
            if (payload && typeof payload === 'object' && payload.profile) {
              return mapRpcPayload(payload);
            }
          }
        } catch {
          // Fall through to Supabase RPC
        }
      }

      const { data, error } = await sb.rpc('get_my_referral_state');
      if (error) {
        const msg = (error.message || '').toLowerCase();
        const code = error.code || '';
        if (
          code === '42P01' ||
          code === '42883' ||
          code === 'PGRST202' ||
          msg.includes('does not exist') ||
          msg.includes('could not find the function')
        ) {
          return {
            profile: fallbackProfile,
            referrals: [],
            monthlyRewardsUsed: 0,
            ambassador: null,
            payouts: [],
            isAdmin: false,
            schemaMissing: true,
          };
        }
        throw error;
      }

      if (data && typeof data === 'object') {
        return mapRpcPayload(data as Record<string, unknown>);
      }
      return {
        profile: fallbackProfile,
        referrals: [],
        monthlyRewardsUsed: 0,
        ambassador: null,
        payouts: [],
        isAdmin: false,
        schemaMissing: false,
      };
    } catch {
      return {
        profile: fallbackProfile,
        referrals: [],
        monthlyRewardsUsed: 0,
        ambassador: null,
        payouts: [],
        isAdmin: false,
        schemaMissing: false,
      };
    }
  },

  async markReferralNotificationsSeen(): Promise<void> {
    const sb = getSupabaseClient();
    if (!sb) return;
    const token = await this.getAccessToken();
    if (typeof window !== 'undefined' && token) {
      try {
        const res = await fetch('/api/referral', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ action: 'mark_notified' }),
        });
        if (res.ok) return;
      } catch {
        // Fallback below
      }
    }
    try {
      await sb.rpc('mark_referral_notifications_seen');
    } catch {
      // Ignore silent read update error
    }
  },

  async getAmbassadorShops(): Promise<{
    ok: boolean;
    shops: AmbassadorShopRecord[];
    error?: string;
  }> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, shops: [], error: 'Connexion requise.' };

    const mapRows = (rawRows: unknown[]): AmbassadorShopRecord[] =>
      rawRows.map((item) => {
        const r = item as Record<string, unknown>;
        const rawStatut = String(r.statut || 'inscrit');
        const statut: ParrainageStatut =
          rawStatut === 'récompensé' || rawStatut === 'actif'
            ? rawStatut
            : 'inscrit';
        return {
          id: String(r.id),
          shopName: String(r.shop_name || 'Boutique'),
          ventesCount: Number(r.ventes_count) || 0,
          isActive10: Boolean(r.is_active_10),
          statut,
          dateCreation: String(r.date_creation || new Date().toISOString()),
          dateActivation: r.date_activation ? String(r.date_activation) : null,
        };
      });

    const token = await this.getAccessToken();
    if (typeof window !== 'undefined' && token) {
      try {
        const res = await fetch('/api/referral', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ action: 'ambassador_shops' }),
        });
        if (res.status !== 503 && res.status !== 404) {
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          return {
            ok: Boolean(data.ok),
            shops: Array.isArray(data.shops) ? mapRows(data.shops) : [],
            error: typeof data.error === 'string' ? data.error : undefined,
          };
        }
      } catch {
        // Fallback below
      }
    }

    try {
      const { data, error } = await sb.rpc('get_my_ambassador_shops');
      if (error || !data || typeof data !== 'object') {
        return {
          ok: false,
          shops: [],
          error: error?.message || 'Accès refusé.',
        };
      }
      const res = data as Record<string, unknown>;
      return {
        ok: Boolean(res.ok),
        shops: Array.isArray(res.shops) ? mapRows(res.shops) : [],
        error: typeof res.error === 'string' ? res.error : undefined,
      };
    } catch {
      return { ok: false, shops: [], error: 'Erreur réseau.' };
    }
  },

  async getAdminAmbassadorsDashboard(): Promise<{
    ok: boolean;
    accounts: AdminAmbassadorRow[];
    weekStart?: string;
    error?: string;
  }> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, accounts: [], error: 'Connexion requise.' };

    const mapAccounts = (rawList: unknown[]): AdminAmbassadorRow[] =>
      rawList.map((item) => {
        const r = item as Record<string, unknown>;
        return {
          userId: String(r.user_id),
          email: String(r.email || ''),
          shopName: String(r.shop_name || 'Sans boutique'),
          referralCode: String(r.referral_code || ''),
          typeCompte:
            r.type_compte === 'ambassadeur' ? 'ambassadeur' : 'normal',
          totalInscribed: Number(r.total_inscribed) || 0,
          totalActive10: Number(r.total_active_10) || 0,
          weeklyInscribed: Number(r.weekly_inscribed) || 0,
          weeklyActive10: Number(r.weekly_active_10) || 0,
          lastActivityAt: String(
            r.last_activity_at || new Date().toISOString()
          ),
        };
      });

    const token = await this.getAccessToken();
    if (typeof window !== 'undefined' && token) {
      try {
        const res = await fetch('/api/referral', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ action: 'admin_dashboard' }),
        });
        if (res.status !== 503 && res.status !== 404) {
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          return {
            ok: Boolean(data.ok),
            accounts: Array.isArray(data.accounts) ? mapAccounts(data.accounts) : [],
            weekStart:
              typeof data.week_start === 'string' ? data.week_start : undefined,
            error: typeof data.error === 'string' ? data.error : undefined,
          };
        }
      } catch {
        // Fallback below
      }
    }

    try {
      const { data, error } = await sb.rpc('admin_get_ambassadors_dashboard');
      if (error || !data || typeof data !== 'object') {
        return {
          ok: false,
          accounts: [],
          error: error?.message || 'Accès réservé à l’administrateur.',
        };
      }
      const res = data as Record<string, unknown>;
      return {
        ok: Boolean(res.ok),
        accounts: Array.isArray(res.accounts) ? mapAccounts(res.accounts) : [],
        weekStart:
          typeof res.week_start === 'string' ? res.week_start : undefined,
        error: typeof res.error === 'string' ? res.error : undefined,
      };
    } catch {
      return { ok: false, accounts: [], error: 'Erreur réseau.' };
    }
  },

  async adminSetAccountType(
    target: { userId?: string; email?: string },
    type: AccountType
  ): Promise<{ ok: boolean; error?: string }> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, error: 'Connexion requise.' };

    const token = await this.getAccessToken();
    if (typeof window !== 'undefined' && token) {
      try {
        const res = await fetch('/api/referral', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'admin_set_type',
            userId: target.userId,
            email: target.email,
            type,
          }),
        });
        if (res.status !== 503 && res.status !== 404) {
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          return {
            ok: Boolean(data.ok),
            error: typeof data.error === 'string' ? data.error : undefined,
          };
        }
      } catch {
        // Fallback below
      }
    }

    try {
      const { data, error } = target.userId
        ? await sb.rpc('admin_set_account_type', {
            p_user_id: target.userId,
            p_type: type,
          })
        : await sb.rpc('admin_set_account_type_by_email', {
            p_email: target.email || '',
            p_type: type,
          });
      if (error || !data || typeof data !== 'object') {
        return { ok: false, error: error?.message || 'Action refusée.' };
      }
      const res = data as Record<string, unknown>;
      return {
        ok: Boolean(res.ok),
        error: typeof res.error === 'string' ? res.error : undefined,
      };
    } catch {
      return { ok: false, error: 'Erreur réseau.' };
    }
  },

  async deleteMyAccount(): Promise<{
    ok: boolean;
    authDeleted?: boolean;
    message?: string;
    error?: string;
  }> {
    const sb = getSupabaseClient();
    if (!sb) {
      return { ok: true, authDeleted: false, message: 'Données locales supprimées.' };
    }

    const token = await this.getAccessToken();
    if (token) {
      try {
        const res = await fetch('/api/account', {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ confirm: 'SUPPRIMER' }),
        });
        if (res.status !== 404 && res.status !== 503) {
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          if (!res.ok) {
            return {
              ok: false,
              error:
                typeof data.error === 'string'
                  ? data.error
                  : 'Impossible de supprimer votre compte.',
            };
          }
          return {
            ok: true,
            authDeleted: Boolean(data.authDeleted),
            message:
              typeof data.message === 'string'
                ? data.message
                : 'Votre compte et vos données ont été supprimés.',
          };
        }
      } catch {
        // Fallback to direct RPC below
      }
    }

    try {
      const { error } = await sb.rpc('delete_my_data');
      if (error) {
        return {
          ok: false,
          error:
            "La suppression serveur nécessite la mise à jour SQL (delete_my_data). Contactez le support Zando.",
        };
      }
      saveOfflineUser(null);
      return {
        ok: true,
        authDeleted: false,
        message: 'Toutes vos données boutique ont été supprimées.',
      };
    } catch {
      return { ok: false, error: 'Erreur réseau. Réessayez plus tard.' };
    }
  },

  // --- Subscriptions, Airtel Money Payments, Admin Review & Pro Employees ---

  async getSubscriptionStatus(userId?: string): Promise<SubscriptionStatus | null> {
    const cached = readCachedSubscription(userId);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return cached;
    }

    const token = await this.getAccessToken();
    if (!token) return cached;

    try {
      const res = await fetch('/api/billing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'status' }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          status?: SubscriptionStatus;
        };
        if (data.ok && data.status) {
          if (userId) saveCachedSubscription(userId, data.status);
          return data.status;
        }
      }
    } catch {
      // Fallback to direct RPC or cache below
    }

    const sb = getSupabaseClient();
    if (!sb) return cached;
    try {
      const { data, error } = await sb.rpc('get_my_subscription_status');
      if (!error && data && typeof data === 'object') {
        const raw = data as Record<string, unknown>;
        const cfg = (raw.config || {}) as Record<string, unknown>;
        const q = (raw.quota || {}) as Record<string, unknown>;
        const lp = raw.latest_payment as Record<string, unknown> | null;
        const status: SubscriptionStatus = {
          plan:
            raw.plan === 'pro' || raw.plan === 'plus' || raw.plan === 'free'
              ? raw.plan
              : 'free',
          storedPlan:
            raw.stored_plan === 'pro' ||
            raw.stored_plan === 'plus' ||
            raw.stored_plan === 'free'
              ? raw.stored_plan
              : 'free',
          expired: Boolean(raw.expired),
          planExpiresAt:
            typeof raw.plan_expires_at === 'string' ? raw.plan_expires_at : null,
          isPioneer: Boolean(raw.is_pioneer),
          pioneerNumber:
            typeof raw.pioneer_number === 'number' ? raw.pioneer_number : null,
          referenceCode: String(raw.reference_code || ''),
          referralBonusDays: Number(raw.referral_bonus_days || 0),
          shopCount: Number(raw.shop_count || 0),
          quota: {
            periodKey: String(q.period_key || new Date().toISOString().slice(0, 7)),
            used: Number(q.used || 0),
            limit: Number(q.limit || 30),
            enforced: Boolean(q.enforced),
          },
          freeLimitEffectiveAt:
            typeof cfg.free_limit_effective_at === 'string'
              ? cfg.free_limit_effective_at
              : DEFAULT_FREE_LIMIT_EFFECTIVE_AT,
          airtelMoneyNumber:
            String(
              ((import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
                ?.VITE_AIRTEL_MONEY_NUMBER || '')
            ).trim() ||
            (typeof cfg.airtel_money_number === 'string' &&
            cfg.airtel_money_number.trim() &&
            cfg.airtel_money_number.trim() !== '[TON NUMÉRO]'
              ? cfg.airtel_money_number.trim()
              : DEFAULT_AIRTEL_MONEY_NUMBER),
          supportWhatsappNumber:
            (typeof cfg.support_whatsapp_number === 'string' &&
            cfg.support_whatsapp_number.trim()
              ? cfg.support_whatsapp_number.trim()
              : '+227 88 27 00 88, +261 32 62 036 21'),
          latestPayment: lp
            ? {
                id: String(lp.id || ''),
                plan: lp.plan === 'pro' ? 'pro' : 'plus',
                billingPeriod: lp.billing_period === 'annual' ? 'annual' : 'monthly',
                amountFcfa: Number(lp.amount_fcfa || 0),
                transactionId: String(lp.transaction_id || ''),
                status:
                  lp.status === 'approved' || lp.status === 'rejected'
                    ? lp.status
                    : 'pending',
                adminNote: typeof lp.admin_note === 'string' ? lp.admin_note : '',
                createdAt: String(lp.created_at || ''),
              }
            : null,
          isAdmin: Boolean(raw.is_admin),
        };
        if (userId) saveCachedSubscription(userId, status);
        return status;
      }
    } catch {
      // ignore
    }

    return cached;
  },

  async submitAirtelPayment(params: {
    plan: 'plus' | 'pro';
    billingPeriod: BillingPeriod;
    transactionId: string;
    shopName?: string;
  }): Promise<{ ok: boolean; payment?: PaymentRequest; error?: string }> {
    const token = await this.getAccessToken();
    if (!token) {
      return { ok: false, error: 'Connecte-toi à ton compte Zando pour envoyer le paiement.' };
    }
    try {
      const res = await fetch('/api/billing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'submit_payment',
          plan: params.plan,
          billingPeriod: params.billingPeriod,
          transactionId: params.transactionId,
          shopName: params.shopName || '',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        payment?: PaymentRequest;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        return {
          ok: false,
          error: data.error || "Impossible d'enregistrer ce paiement.",
        };
      }
      return { ok: true, payment: data.payment };
    } catch {
      return { ok: false, error: 'Connexion impossible. Réessaie avec du réseau.' };
    }
  },

  async adminListSubscriptionPayments(): Promise<{
    ok: boolean;
    payments: PaymentRequest[];
    stats?: {
      pendingCount: number;
      plusActive: number;
      proActive: number;
      pioneersCount: number;
      pioneerCap: number;
    };
    error?: string;
  }> {
    const token = await this.getAccessToken();
    if (!token) {
      return { ok: false, payments: [], error: 'Connexion requise.' };
    }
    try {
      const res = await fetch('/api/billing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'admin_list_payments' }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        payments?: PaymentRequest[];
        stats?: {
          pendingCount: number;
          plusActive: number;
          proActive: number;
          pioneersCount: number;
          pioneerCap: number;
        };
        error?: string;
      };
      if (!res.ok || !data.ok) {
        return {
          ok: false,
          payments: [],
          error: data.error || 'Accès réservé à l’administrateur Zando.',
        };
      }
      return {
        ok: true,
        payments: Array.isArray(data.payments) ? data.payments : [],
        stats: data.stats,
      };
    } catch {
      return { ok: false, payments: [], error: 'Erreur réseau.' };
    }
  },

  async adminReviewSubscriptionPayment(
    paymentId: string,
    decision: 'approved' | 'rejected',
    note = ''
  ): Promise<{ ok: boolean; error?: string }> {
    const token = await this.getAccessToken();
    if (!token) return { ok: false, error: 'Connexion requise.' };
    try {
      const res = await fetch('/api/billing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'admin_review_payment',
          paymentId,
          decision,
          note,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'Action refusée.' };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Erreur réseau.' };
    }
  },

  async listShopEmployees(
    shopId: string
  ): Promise<{ ok: boolean; employees: ShopEmployee[]; error?: string }> {
    const token = await this.getAccessToken();
    if (!token) return { ok: false, employees: [], error: 'Connexion requise.' };
    try {
      const res = await fetch('/api/billing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'list_employees', shopId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        employees?: ShopEmployee[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        return {
          ok: false,
          employees: [],
          error: data.error || 'Impossible de charger l’équipe.',
        };
      }
      return {
        ok: true,
        employees: Array.isArray(data.employees) ? data.employees : [],
      };
    } catch {
      return { ok: false, employees: [], error: 'Erreur réseau.' };
    }
  },

  async inviteShopEmployee(
    shopId: string,
    email: string
  ): Promise<{ ok: boolean; error?: string }> {
    const token = await this.getAccessToken();
    if (!token) return { ok: false, error: 'Connexion requise.' };
    try {
      const res = await fetch('/api/billing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'invite_employee', shopId, email }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'Ajout refusé.' };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Erreur réseau.' };
    }
  },

  async removeShopEmployee(
    shopId: string,
    employeeUserId: string
  ): Promise<{ ok: boolean; error?: string }> {
    const token = await this.getAccessToken();
    if (!token) return { ok: false, error: 'Connexion requise.' };
    try {
      const res = await fetch('/api/billing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'remove_employee',
          shopId,
          employeeUserId,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'Suppression refusée.' };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Erreur réseau.' };
    }
  },
};
