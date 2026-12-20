import type {
  AuthUserProfile,
  ChatMessage,
  OnboardingProfile,
  ShopDataSnapshot,
  ShopSummary,
} from '@/types/shop';
import { getSupabaseClient } from './supabase';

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

/**
 * Isolated Supabase Auth & Multi-Shop PostgreSQL persistence adapter.
 * Every query relies on Supabase RLS (is_shop_member(shop_id)).
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value?: string): boolean {
  return Boolean(value && UUID_RE.test(value));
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
    return 'Un compte existe déjà avec cet e-mail. Connectez-vous plutôt.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Veuillez confirmer votre e-mail en cliquant sur le lien reçu avant de vous connecter.';
  }
  if (lower.includes('password should be at least')) {
    return 'Le mot de passe doit contenir au moins 6 caractères.';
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

  async getCurrentUser(): Promise<AuthUserProfile | null> {
    const sb = getSupabaseClient();
    if (!sb) return null;
    try {
      const { data, error } = await sb.auth.getUser();
      if (error || !data.user) return null;
      return mapSupabaseUser(data.user);
    } catch {
      return null;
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
    return mapSupabaseUser(data.user);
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
      throw new Error(
        'Un compte existe déjà avec cet e-mail. Connectez-vous ou utilisez « Mot de passe oublié ».'
      );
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
          ? `${window.location.origin}/connexion`
          : undefined,
    });
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
  },

  async signOut(): Promise<void> {
    const sb = getSupabaseClient();
    if (!sb) return;
    try {
      await sb.auth.signOut();
    } catch {
      // Clear local UI state even if offline
    }
  },

  async listShops(): Promise<ShopSummary[]> {
    const sb = getSupabaseClient();
    if (!sb) return [];
    const { data, error } = await sb
      .from('shops')
      .select('id, name, city, phone, plan, created_at')
      .order('created_at', { ascending: true });
    if (error || !data) return [];
    return data.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      city: String(row.city || 'Niamey'),
      phone: row.phone ? String(row.phone) : undefined,
      plan: row.plan === 'pro' ? 'pro' : 'free',
      createdAt: String(row.created_at),
    }));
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
      const { data: sessionData } = await sb.auth.getSession();
      const activeOwnerId = sessionData.session?.user?.id || ownerId;
      if (!isUuid(activeOwnerId)) {
        return {
          shop: null,
          error: 'Session expirée. Déconnectez-vous puis reconnectez-vous.',
        };
      }
      const { data, error } = await sb
        .from('shops')
        .insert({
          owner_id: activeOwnerId,
          name: name.trim().slice(0, 120) || 'Ma boutique',
          city: city.trim().slice(0, 80) || 'Niamey',
          phone: phone?.trim().slice(0, 32) || null,
        })
        .select('id, name, city, phone, plan, created_at')
        .single();

      if (error || !data) {
        const msg = (error?.message || '').toLowerCase();
        const code = error?.code || '';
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
            error: 'Session expirée. Reconnectez-vous puis réessayez.',
          };
        }
        return {
          shop: null,
          error: error?.message
            ? `Erreur serveur Supabase : ${error.message}`
            : 'Impossible de créer la boutique sur Supabase.',
        };
      }

      return {
        shop: {
          id: String(data.id),
          name: String(data.name),
          city: String(data.city || 'Niamey'),
          phone: data.phone ? String(data.phone) : undefined,
          plan: data.plan === 'pro' ? 'pro' : 'free',
          createdAt: String(data.created_at),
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
      sb.from('products').select('*').eq('shop_id', shopId),
      sb.from('customers').select('*').eq('shop_id', shopId),
      sb.from('sales').select('*').eq('shop_id', shopId).order('date', { ascending: true }),
      sb.from('purchases').select('*').eq('shop_id', shopId).order('date', { ascending: true }),
      sb.from('expenses').select('*').eq('shop_id', shopId).order('date', { ascending: true }),
      sb.from('debts').select('*').eq('shop_id', shopId).order('created_at', { ascending: true }),
      sb.from('debt_payments').select('*').eq('shop_id', shopId).order('date', { ascending: true }),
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
            buy_price: Math.max(0, Number(p.buyPrice) || 0),
            sell_price: Math.max(0, Number(p.sellPrice) || 0),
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
          store.sales.map((s) => ({
            id: s.id,
            shop_id: shopId,
            product_id: s.productId,
            product_name: s.productName.slice(0, 120),
            quantity: Math.max(1, Number(s.quantity) || 1),
            unit_price: Math.max(0, Number(s.unitPrice) || 0),
            unit_cost: Math.max(0, Number(s.unitCost ?? 0) || 0),
            total: Math.max(0, Number(s.total) || 0),
            paid_amount: Math.max(
              0,
              Number(s.paidAmount ?? (s.paid ? s.total : 0)) || 0
            ),
            customer_id: s.customerId,
            customer_name: s.customerName?.slice(0, 120) || null,
            paid: s.paid,
            debt_id: s.debtId ?? null,
            date: s.date,
            source: s.source,
          }))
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
            unit_price: Math.max(0, Number(p.unitPrice) || 0),
            total: Math.max(0, Number(p.total) || 0),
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
            amount: Math.max(0, Number(e.amount) || 0),
            date: e.date,
            source: e.source,
          }))
        );
        if (res.error) return { ok: false, error: 'Erreur synchro dépenses.' };
      }

      if (store.debts.length > 0) {
        const res = await sb.from('debts').upsert(
          store.debts.map((d) => ({
            id: d.id,
            shop_id: shopId,
            customer_id: d.customerId,
            customer_name: d.customerName.slice(0, 120),
            product_name: d.productName.slice(0, 120),
            quantity: Math.max(1, Number(d.quantity) || 1),
            original_amount: Math.max(0, Number(d.originalAmount ?? d.amount) || 0),
            amount: Math.max(0, Number(d.amount) || 0),
            paid: d.paid,
            created_at: d.createdAt,
            paid_at: d.paidAt ?? null,
            sale_id: d.saleId ?? null,
            source: d.source,
          }))
        );
        if (res.error) return { ok: false, error: 'Erreur synchro dettes.' };
      }

      if (store.debtPayments.length > 0) {
        const res = await sb.from('debt_payments').upsert(
          store.debtPayments
            .filter((dp) => Number(dp.amount) > 0)
            .map((dp) => ({
              id: dp.id,
              shop_id: shopId,
              debt_id: dp.debtId,
              customer_id: dp.customerId,
              customer_name: dp.customerName.slice(0, 120),
              amount: Number(dp.amount),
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
};
