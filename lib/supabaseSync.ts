import type {
  AuthUserProfile,
  ChatMessage,
  ShopDataSnapshot,
  ShopSummary,
} from '@/types/shop';
import { getSupabaseClient } from './supabase';

/**
 * Isolated Supabase Auth & Multi-Shop PostgreSQL persistence adapter.
 * Every query relies on Supabase RLS (is_shop_member(shop_id)).
 */

export const supabaseSync = {
  async getCurrentUser(): Promise<AuthUserProfile | null> {
    const sb = getSupabaseClient();
    if (!sb) return null;
    const { data, error } = await sb.auth.getUser();
    if (error || !data.user) return null;
    return {
      id: data.user.id,
      email: data.user.email ?? '',
      mode: 'supabase',
    };
  },

  async signIn(email: string, password: string): Promise<AuthUserProfile> {
    const sb = getSupabaseClient();
    if (!sb) throw new Error('SUPABASE_NOT_CONFIGURED');
    const { data, error } = await sb.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error || !data.user) {
      throw new Error(error?.message || 'Identifiants invalides.');
    }
    return {
      id: data.user.id,
      email: data.user.email ?? email.trim(),
      mode: 'supabase',
    };
  },

  async signUp(
    email: string,
    password: string,
    shopName: string
  ): Promise<{ user: AuthUserProfile | null; needsEmailConfirm: boolean }> {
    const sb = getSupabaseClient();
    if (!sb) throw new Error('SUPABASE_NOT_CONFIGURED');
    const { data, error } = await sb.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { default_shop_name: shopName.trim() },
      },
    });
    if (error) {
      throw new Error(error.message || 'Impossible de créer le compte.');
    }
    if (!data.session || !data.user) {
      return { user: null, needsEmailConfirm: true };
    }
    await this.createShop(data.user.id, shopName.trim() || 'Ma boutique');
    return {
      user: {
        id: data.user.id,
        email: data.user.email ?? email.trim(),
        mode: 'supabase',
      },
      needsEmailConfirm: false,
    };
  },

  async signOut(): Promise<void> {
    const sb = getSupabaseClient();
    if (!sb) return;
    await sb.auth.signOut();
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

  async createShop(
    ownerId: string,
    name: string,
    city = 'Niamey',
    phone?: string
  ): Promise<ShopSummary | null> {
    const sb = getSupabaseClient();
    if (!sb) return null;
    const { data, error } = await sb
      .from('shops')
      .insert({
        owner_id: ownerId,
        name: name.trim(),
        city: city.trim() || 'Niamey',
        phone: phone?.trim() || null,
      })
      .select('id, name, city, phone, plan, created_at')
      .single();
    if (error || !data) return null;
    return {
      id: String(data.id),
      name: String(data.name),
      city: String(data.city || 'Niamey'),
      phone: data.phone ? String(data.phone) : undefined,
      plan: data.plan === 'pro' ? 'pro' : 'free',
      createdAt: String(data.created_at),
    };
  },

  async loadShopSnapshot(shop: ShopSummary): Promise<ShopDataSnapshot | null> {
    const sb = getSupabaseClient();
    if (!sb) return null;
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

    if (productsRes.error || salesRes.error || debtsRes.error) {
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
  ): Promise<void> {
    const sb = getSupabaseClient();
    if (!sb || !shopId || !/^[0-9a-f-]{36}$/i.test(shopId)) return;

    await sb
      .from('shops')
      .update({
        name: store.settings.shopName,
        city: store.settings.city || 'Niamey',
        phone: store.settings.phone || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', shopId);

    if (store.products.length > 0) {
      await sb.from('products').upsert(
        store.products.map((p) => ({
          id: p.id,
          shop_id: shopId,
          name: p.name,
          unit: p.unit,
          stock: p.stock,
          buy_price: p.buyPrice,
          sell_price: p.sellPrice,
          alert_threshold: p.alertThreshold,
          updated_at: p.updatedAt,
        }))
      );
    }

    if (store.customers.length > 0) {
      await sb.from('customers').upsert(
        store.customers.map((c) => ({
          id: c.id,
          shop_id: shopId,
          name: c.name,
          phone: c.phone || null,
          created_at: c.createdAt,
        }))
      );
    }

    if (store.sales.length > 0) {
      await sb.from('sales').upsert(
        store.sales.map((s) => ({
          id: s.id,
          shop_id: shopId,
          product_id: s.productId,
          product_name: s.productName,
          quantity: s.quantity,
          unit_price: s.unitPrice,
          unit_cost: s.unitCost ?? 0,
          total: s.total,
          paid_amount: s.paidAmount ?? (s.paid ? s.total : 0),
          customer_id: s.customerId,
          customer_name: s.customerName,
          paid: s.paid,
          debt_id: s.debtId ?? null,
          date: s.date,
          source: s.source,
        }))
      );
    }

    if (store.purchases.length > 0) {
      await sb.from('purchases').upsert(
        store.purchases.map((p) => ({
          id: p.id,
          shop_id: shopId,
          product_id: p.productId,
          product_name: p.productName,
          quantity: p.quantity,
          unit_price: p.unitPrice,
          total: p.total,
          date: p.date,
          source: p.source,
        }))
      );
    }

    if (store.expenses.length > 0) {
      await sb.from('expenses').upsert(
        store.expenses.map((e) => ({
          id: e.id,
          shop_id: shopId,
          label: e.label,
          category: e.category,
          amount: e.amount,
          date: e.date,
          source: e.source,
        }))
      );
    }

    if (store.debts.length > 0) {
      await sb.from('debts').upsert(
        store.debts.map((d) => ({
          id: d.id,
          shop_id: shopId,
          customer_id: d.customerId,
          customer_name: d.customerName,
          product_name: d.productName,
          quantity: d.quantity,
          original_amount: d.originalAmount ?? d.amount,
          amount: d.amount,
          paid: d.paid,
          created_at: d.createdAt,
          paid_at: d.paidAt ?? null,
          sale_id: d.saleId ?? null,
          source: d.source,
        }))
      );
    }

    if (store.debtPayments.length > 0) {
      await sb.from('debt_payments').upsert(
        store.debtPayments.map((dp) => ({
          id: dp.id,
          shop_id: shopId,
          debt_id: dp.debtId,
          customer_id: dp.customerId,
          customer_name: dp.customerName,
          amount: dp.amount,
          date: dp.date,
        }))
      );
    }

    await sb.from('shop_notifications').upsert({
      shop_id: shopId,
      last_action: store.lastAction,
      updated_at: new Date().toISOString(),
    });
  },

  async pushChatMessages(
    shopId: string,
    messages: ChatMessage[]
  ): Promise<void> {
    const sb = getSupabaseClient();
    if (!sb || !shopId || !/^[0-9a-f-]{36}$/i.test(shopId)) return;
    if (messages.length === 0) return;

    await sb.from('chat_messages').upsert(
      messages.slice(-50).map((m) => ({
        id: m.id,
        shop_id: shopId,
        role: m.role,
        text: m.text,
        is_voice: Boolean(m.isVoice),
        ai_response: m.aiResponse ?? null,
        confirmation_state: m.confirmationState ?? null,
        data_card: m.dataCard ?? null,
        created_at: m.timestamp,
      }))
    );
  },

  async loadChatMessages(shopId: string): Promise<ChatMessage[] | null> {
    const sb = getSupabaseClient();
    if (!sb || !shopId || !/^[0-9a-f-]{36}$/i.test(shopId)) return null;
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
  },
};
