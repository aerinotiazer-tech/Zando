import type {
  AIAction,
  AssistantDataContext,
  ChatMessage,
  Customer,
  Debt,
  DebtPayment,
  Expense,
  ExpenseCategory,
  LastActionNotification,
  MultiSaleInput,
  OnboardingProfile,
  Product,
  Purchase,
  QueuedMessage,
  Sale,
  ShopDataSnapshot,
  ShopSettings,
  ShopSummary,
} from '../types/shop';
import {
  aggregateUnpaidDebts,
  allocateCartSaleItems,
  computeSaleMargin,
  computeWeeklyProfitSeries,
  exportSalesToCsv,
  findMatchingProduct,
  formatFCFA,
  getTodaySalesSummary,
  isLowStock,
  normalizeText,
  summarizeActionNotification,
} from './shopLogic';

/**
 * Isolated data access layer backed by localStorage.
 * Every UI component accesses persistence exclusively through these methods,
 * so the backend can later be swapped for Supabase without touching the UI.
 */

const STORAGE_KEY = 'zando_store_v1';
const CHAT_STORAGE_KEY = 'zando_chat_v1';
const QUEUE_STORAGE_KEY = 'zando_offline_queue_v1';
const SHOPS_REGISTRY_KEY = 'zando_shops_v1';
const ACTIVE_SHOP_KEY = 'zando_active_shop_v1';

const LEGACY_KEYS: Record<string, string> = {
  [STORAGE_KEY]: 'boutiqueia_store_v1',
  [CHAT_STORAGE_KEY]: 'boutiqueia_chat_v1',
  [QUEUE_STORAGE_KEY]: 'boutiqueia_offline_queue_v1',
  [SHOPS_REGISTRY_KEY]: 'boutiqueia_shops_v1',
  [ACTIVE_SHOP_KEY]: 'boutiqueia_active_shop_v1',
};

function migrateLegacyKey(newKey: string, legacyKey?: string): string | null {
  if (typeof window === 'undefined') return null;
  const existing = window.localStorage.getItem(newKey);
  if (existing !== null) return existing;
  if (!legacyKey) return null;
  const legacy = window.localStorage.getItem(legacyKey);
  if (legacy !== null) {
    try {
      window.localStorage.setItem(newKey, legacy);
    } catch {
      // Ignore quota errors
    }
    return legacy;
  }
  return null;
}

function storageKeyForShop(base: string, shopId?: string): string {
  if (!shopId || shopId === 'default') return base;
  return `${base}_${shopId}`;
}

function getActiveIdRaw(): string {
  if (typeof window === 'undefined') return 'default';
  return migrateLegacyKey(ACTIVE_SHOP_KEY, LEGACY_KEYS[ACTIVE_SHOP_KEY]) || 'default';
}

function readShopsRegistry(): ShopSummary[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = migrateLegacyKey(SHOPS_REGISTRY_KEY, LEGACY_KEYS[SHOPS_REGISTRY_KEY]);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeShopsRegistry(shops: ShopSummary[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHOPS_REGISTRY_KEY, JSON.stringify(shops));
  } catch {
    // Ignore storage quota errors
  }
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 11)}_${Math.random().toString(36).slice(2, 8)}`;
}

function emptyStore(): ShopDataSnapshot {
  return {
    settings: {
      shopName: '',
      onboarded: false,
      createdAt: new Date().toISOString(),
    },
    products: [],
    customers: [],
    sales: [],
    purchases: [],
    expenses: [],
    debts: [],
    debtPayments: [],
    lastAction: null,
  };
}

function readStore(explicitShopId?: string): ShopDataSnapshot {
  if (typeof window === 'undefined') return emptyStore();
  const shopId = explicitShopId || getActiveIdRaw();
  try {
    const raw = migrateLegacyKey(
      storageKeyForShop(STORAGE_KEY, shopId),
      storageKeyForShop(LEGACY_KEYS[STORAGE_KEY], shopId)
    );
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<ShopDataSnapshot>;
    return {
      settings: parsed.settings ?? emptyStore().settings,
      products: Array.isArray(parsed.products) ? parsed.products : [],
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      sales: Array.isArray(parsed.sales) ? parsed.sales : [],
      purchases: Array.isArray(parsed.purchases) ? parsed.purchases : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      debts: Array.isArray(parsed.debts) ? parsed.debts : [],
      debtPayments: Array.isArray(parsed.debtPayments) ? parsed.debtPayments : [],
      lastAction: parsed.lastAction ?? null,
    };
  } catch {
    return emptyStore();
  }
}

function writeStore(store: ShopDataSnapshot, explicitShopId?: string): void {
  if (typeof window === 'undefined') return;
  const shopId = explicitShopId || store.settings.shopId || getActiveIdRaw();
  try {
    window.localStorage.setItem(
      storageKeyForShop(STORAGE_KEY, shopId),
      JSON.stringify(store)
    );
    if (store.settings.onboarded && store.settings.shopName.trim()) {
      const registry = readShopsRegistry();
      const id = shopId || 'default';
      const idx = registry.findIndex((s) => s.id === id);
      const entry: ShopSummary = {
        id,
        name: store.settings.shopName.trim(),
        city: store.settings.city?.trim() || 'Niamey',
        phone: store.settings.phone?.trim() || undefined,
        plan:
          store.settings.plan === 'pro' || store.settings.plan === 'plus'
            ? store.settings.plan
            : 'free',
        createdAt: store.settings.createdAt || new Date().toISOString(),
      };
      if (idx >= 0) registry[idx] = entry;
      else registry.push(entry);
      writeShopsRegistry(registry);
    }
  } catch {
    // Storage full or unavailable
  }
}

function daysAgoIso(daysAgo: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export const dataLayer = {
  getActiveShopId(): string {
    return getActiveIdRaw();
  },

  getShops(): ShopSummary[] {
    const registry = readShopsRegistry();
    if (registry.length > 0) return registry;
    const current = readStore();
    if (current.settings.onboarded && current.settings.shopName.trim()) {
      return [
        {
          id: current.settings.shopId || getActiveIdRaw(),
          name: current.settings.shopName.trim(),
          city: current.settings.city?.trim() || 'Niamey',
          phone: current.settings.phone?.trim() || undefined,
          plan:
            current.settings.plan === 'pro' || current.settings.plan === 'plus'
              ? current.settings.plan
              : 'free',
          createdAt: current.settings.createdAt,
        },
      ];
    }
    return [];
  },

  switchShop(shopId: string): ShopDataSnapshot {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ACTIVE_SHOP_KEY, shopId);
    }
    return readStore(shopId);
  },

  createShop(input: {
    id?: string;
    name: string;
    city?: string;
    phone?: string;
    plan?: 'free' | 'plus' | 'pro';
    onboarding?: OnboardingProfile;
  }): ShopDataSnapshot {
    const shopId = input.id || createId('shop');
    const nowIso = new Date().toISOString();
    const store: ShopDataSnapshot = {
      ...emptyStore(),
      settings: {
        shopId,
        shopName: input.name.trim(),
        city: input.city?.trim() || 'Niamey',
        phone: input.phone?.trim() || undefined,
        plan: input.plan ?? 'free',
        onboarded: true,
        onboarding: input.onboarding,
        createdAt: nowIso,
      },
    };
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ACTIVE_SHOP_KEY, shopId);
    }
    writeStore(store, shopId);
    return store;
  },

  replaceSnapshot(snapshot: ShopDataSnapshot, shopId?: string): void {
    const targetId = shopId || snapshot.settings.shopId || getActiveIdRaw();
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ACTIVE_SHOP_KEY, targetId);
    }
    writeStore(
      {
        ...snapshot,
        settings: { ...snapshot.settings, shopId: targetId, onboarded: true },
      },
      targetId
    );
  },

  getSnapshot(): ShopDataSnapshot {
    return readStore();
  },

  getShopSettings(): ShopSettings {
    return readStore().settings;
  },

  updateShopSettings(patch: Partial<ShopSettings>): ShopSettings {
    const store = readStore();
    store.settings = { ...store.settings, ...patch };
    writeStore(store);
    return store.settings;
  },

  getProducts(): Product[] {
    return readStore().products;
  },

  addProduct(input: Omit<Product, 'id' | 'updatedAt'>): Product {
    const store = readStore();
    const product: Product = {
      ...input,
      stock: Math.max(0, Number(input.stock) || 0),
      buyPrice: Math.max(0, Math.round(Number(input.buyPrice) || 0)),
      sellPrice: Math.max(0, Math.round(Number(input.sellPrice) || 0)),
      alertThreshold: Math.max(0, Number(input.alertThreshold) || 0),
      id: createId('prd'),
      updatedAt: new Date().toISOString(),
    };
    store.products.push(product);
    writeStore(store);
    return product;
  },

  updateProduct(id: string, patch: Partial<Omit<Product, 'id'>>): Product | null {
    const store = readStore();
    const idx = store.products.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    store.products[idx] = {
      ...store.products[idx],
      ...patch,
      stock:
        patch.stock !== undefined
          ? Math.max(0, Number(patch.stock) || 0)
          : store.products[idx].stock,
      buyPrice:
        patch.buyPrice !== undefined
          ? Math.max(0, Math.round(Number(patch.buyPrice) || 0))
          : store.products[idx].buyPrice,
      sellPrice:
        patch.sellPrice !== undefined
          ? Math.max(0, Math.round(Number(patch.sellPrice) || 0))
          : store.products[idx].sellPrice,
      alertThreshold:
        patch.alertThreshold !== undefined
          ? Math.max(0, Number(patch.alertThreshold) || 0)
          : store.products[idx].alertThreshold,
      updatedAt: new Date().toISOString(),
    };
    writeStore(store);
    return store.products[idx];
  },

  deleteProduct(id: string): void {
    const store = readStore();
    store.products = store.products.filter((p) => p.id !== id);
    writeStore(store);
  },

  getCustomers(): Customer[] {
    return readStore().customers;
  },

  addCustomer(name: string, phone?: string): Customer {
    const store = readStore();
    const customer: Customer = {
      id: createId('cus'),
      name: name.trim(),
      phone: phone?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    store.customers.push(customer);
    writeStore(store);
    return customer;
  },

  updateCustomerPhone(customerId: string, phone: string): void {
    const store = readStore();
    const customer = store.customers.find((c) => c.id === customerId);
    if (customer) {
      customer.phone = phone.trim() || undefined;
      writeStore(store);
    }
  },

  getSales(): Sale[] {
    return readStore().sales;
  },

  addSale(input: {
    productName: string;
    quantity: number;
    unitPrice: number;
    total: number;
    paidAmount?: number; // For partial payments
    customerName?: string | null;
    paid: boolean;
    source?: 'manual' | 'ai' | 'demo';
    date?: string;
  }): Sale {
    const store = readStore();
    const nowIso = input.date || new Date().toISOString();
    const matchedProduct = findMatchingProduct(store.products, input.productName);
    const resolvedName = matchedProduct ? matchedProduct.name : input.productName.trim();
    const unitCost = matchedProduct ? matchedProduct.buyPrice : 0;

    if (matchedProduct) {
      matchedProduct.stock = Math.max(0, matchedProduct.stock - input.quantity);
      matchedProduct.updatedAt = nowIso;
    }

    let customerId: string | null = null;
    let resolvedCustomerName: string | null = input.customerName?.trim() || null;
    if (resolvedCustomerName) {
      const existing = store.customers.find(
        (c) => normalizeText(c.name) === normalizeText(resolvedCustomerName!)
      );
      if (existing) {
        customerId = existing.id;
        resolvedCustomerName = existing.name;
      } else {
        const created: Customer = {
          id: createId('cus'),
          name: resolvedCustomerName,
          createdAt: nowIso,
        };
        store.customers.push(created);
        customerId = created.id;
      }
    }

    const unitPriceInt = Math.max(0, Math.round(Number(input.unitPrice) || 0));
    const totalInt = Math.max(0, Math.round(Number(input.total) || 0));
    const unitCostInt = Math.max(0, Math.round(Number(unitCost) || 0));
    const qtyVal = Math.max(0.01, Number(input.quantity) || 1);

    const paidAmount = input.paid
      ? totalInt
      : Math.max(0, Math.min(totalInt, Math.round(Number(input.paidAmount ?? 0) || 0)));
    const remainingDebt = Math.max(0, totalInt - paidAmount);
    const isActuallyPaid = remainingDebt === 0;

    const saleId = createId('sal');
    let debtId: string | null = null;

    if (!isActuallyPaid) {
      const debtCustomerName = resolvedCustomerName || 'Client';
      if (!customerId) {
        const created: Customer = {
          id: createId('cus'),
          name: debtCustomerName,
          createdAt: nowIso,
        };
        store.customers.push(created);
        customerId = created.id;
        resolvedCustomerName = created.name;
      }
      debtId = createId('dbt');
      const debt: Debt = {
        id: debtId,
        customerId,
        customerName: debtCustomerName,
        productName: resolvedName,
        quantity: qtyVal,
        originalAmount: totalInt,
        amount: remainingDebt,
        paid: false,
        createdAt: nowIso,
        paidAt: null,
        saleId,
        source: input.source ?? 'manual',
      };
      store.debts.push(debt);

      if (paidAmount > 0) {
        store.debtPayments.push({
          id: createId('pay'),
          debtId,
          customerId,
          customerName: debtCustomerName,
          amount: paidAmount,
          date: nowIso,
        });
      }
    }

    const sale: Sale = {
      id: saleId,
      productId: matchedProduct?.id ?? null,
      productName: resolvedName,
      quantity: qtyVal,
      unitPrice: unitPriceInt,
      unitCost: unitCostInt,
      total: totalInt,
      paidAmount,
      customerId,
      customerName: resolvedCustomerName,
      paid: isActuallyPaid,
      debtId,
      date: nowIso,
      source: input.source ?? 'manual',
    };

    store.sales.push(sale);
    writeStore(store);
    return sale;
  },

  addMultiSale(input: MultiSaleInput): {
    sales: Sale[];
    grandTotal: number;
    paidTotal: number;
    remainingTotal: number;
  } {
    const allocated = allocateCartSaleItems(
      input.items,
      input.mode,
      input.paidAmount ?? 0
    );
    const nowIso = input.date || new Date().toISOString();
    const sales: Sale[] = [];

    for (const line of allocated.lines) {
      const sale = this.addSale({
        productName: line.productName,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        total: line.total,
        paidAmount: line.paidAmount,
        customerName: input.customerName ?? null,
        paid: line.paid,
        source: input.source ?? 'manual',
        date: nowIso,
      });
      sales.push(sale);
    }

    if (sales.length > 0) {
      if (sales.length === 1) {
        const only = sales[0];
        const rem = Math.max(0, only.total - (only.paidAmount ?? 0));
        if (only.paid) {
          this.setLastAction({
            id: createId('notif'),
            title: 'Vente enregistrée\u00A0!',
            message: `${only.quantity} ${only.productName} vendu(s) pour ${formatFCFA(only.total, 'FCFA')}.`,
            timestamp: nowIso,
            kind: 'sale',
          });
        } else if ((only.paidAmount ?? 0) > 0) {
          this.setLastAction({
            id: createId('notif'),
            title: 'Vente partielle enregistrée\u00A0!',
            message: `${only.customerName || 'Client'} a payé ${formatFCFA(only.paidAmount ?? 0, 'F')}, reste ${formatFCFA(rem, 'FCFA')}.`,
            timestamp: nowIso,
            kind: 'debt',
          });
        } else {
          this.setLastAction({
            id: createId('notif'),
            title: 'Dette enregistrée\u00A0!',
            message: `${only.customerName || 'Client'} vous doit ${formatFCFA(rem, 'FCFA')} (${only.productName}).`,
            timestamp: nowIso,
            kind: 'debt',
          });
        }
      } else {
        const summaryTitle =
          allocated.remainingTotal === 0
            ? `Vente (${sales.length} articles)\u00A0!`
            : allocated.paidTotal > 0
            ? `Vente partielle (${sales.length} articles)\u00A0!`
            : `Crédit (${sales.length} articles)\u00A0!`;
        const summaryMsg =
          allocated.remainingTotal === 0
            ? `Total encaissé : ${formatFCFA(allocated.grandTotal, 'FCFA')}.`
            : allocated.paidTotal > 0
            ? `${input.customerName || 'Client'} a payé ${formatFCFA(allocated.paidTotal, 'F')}, reste ${formatFCFA(allocated.remainingTotal, 'FCFA')}.`
            : `${input.customerName || 'Client'} vous doit ${formatFCFA(allocated.remainingTotal, 'FCFA')}.`;
        this.setLastAction({
          id: createId('notif'),
          title: summaryTitle,
          message: summaryMsg,
          timestamp: nowIso,
          kind: allocated.remainingTotal > 0 ? 'debt' : 'sale',
        });
      }
    }

    return {
      sales,
      grandTotal: allocated.grandTotal,
      paidTotal: allocated.paidTotal,
      remainingTotal: allocated.remainingTotal,
    };
  },

  deleteSale(saleId: string): void {
    const store = readStore();
    const sale = store.sales.find((s) => s.id === saleId);
    if (!sale) return;
    if (sale.productId) {
      const p = store.products.find((pr) => pr.id === sale.productId);
      if (p) {
        p.stock += sale.quantity;
        p.updatedAt = new Date().toISOString();
      }
    }
    if (sale.debtId) {
      store.debts = store.debts.filter((d) => d.id !== sale.debtId);
      store.debtPayments = store.debtPayments.filter((p) => p.debtId !== sale.debtId);
    }
    store.sales = store.sales.filter((s) => s.id !== saleId);
    writeStore(store);
  },

  getPurchases(): Purchase[] {
    return readStore().purchases;
  },

  addPurchase(input: {
    productName: string;
    quantity: number;
    unitPrice: number;
    total: number;
    source?: 'manual' | 'ai' | 'demo';
    date?: string;
  }): Purchase {
    const store = readStore();
    const nowIso = input.date || new Date().toISOString();
    const matchedProduct = findMatchingProduct(store.products, input.productName);
    const resolvedName = matchedProduct ? matchedProduct.name : input.productName.trim();

    const unitPriceInt = Math.max(0, Math.round(Number(input.unitPrice) || 0));
    const totalInt = Math.max(0, Math.round(Number(input.total) || 0));

    if (matchedProduct) {
      matchedProduct.stock += input.quantity;
      if (unitPriceInt > 0) {
        matchedProduct.buyPrice = unitPriceInt;
      }
      matchedProduct.updatedAt = nowIso;
    } else if (resolvedName) {
      const created: Product = {
        id: createId('prd'),
        name: resolvedName,
        unit: 'unité',
        stock: input.quantity,
        buyPrice: unitPriceInt || (input.quantity > 0 ? Math.round(totalInt / input.quantity) : 0),
        sellPrice: unitPriceInt ? Math.round(unitPriceInt * 1.2) : 0,
        alertThreshold: 3,
        updatedAt: nowIso,
      };
      store.products.push(created);
    }

    const purchase: Purchase = {
      id: createId('pur'),
      productId: matchedProduct?.id ?? null,
      productName: resolvedName,
      quantity: input.quantity,
      unitPrice: unitPriceInt,
      total: totalInt,
      date: nowIso,
      source: input.source ?? 'manual',
    };
    store.purchases.push(purchase);
    writeStore(store);
    return purchase;
  },

  deletePurchase(purchaseId: string): void {
    const store = readStore();
    const purchase = store.purchases.find((p) => p.id === purchaseId);
    if (!purchase) return;
    if (purchase.productId) {
      const p = store.products.find((pr) => pr.id === purchase.productId);
      if (p) {
        p.stock = Math.max(0, p.stock - purchase.quantity);
        p.updatedAt = new Date().toISOString();
      }
    }
    store.purchases = store.purchases.filter((p) => p.id !== purchaseId);
    writeStore(store);
  },

  getExpenses(): Expense[] {
    return readStore().expenses;
  },

  addExpense(input: {
    label: string;
    category: ExpenseCategory;
    amount: number;
    date?: string;
    source?: 'manual' | 'ai' | 'demo';
  }): Expense {
    const store = readStore();
    const nowIso = input.date || new Date().toISOString();
    const expense: Expense = {
      id: createId('exp'),
      label: input.label.trim() || 'Dépense boutique',
      category: input.category,
      amount: Math.max(0, Math.round(input.amount)),
      date: nowIso,
      source: input.source ?? 'manual',
    };
    store.expenses.push(expense);
    writeStore(store);
    return expense;
  },

  deleteExpense(expenseId: string): void {
    const store = readStore();
    store.expenses = store.expenses.filter((e) => e.id !== expenseId);
    writeStore(store);
  },

  getDebts(): Debt[] {
    return readStore().debts;
  },

  getDebtPayments(): DebtPayment[] {
    return readStore().debtPayments;
  },

  addDebt(input: {
    customerName: string;
    productName: string;
    quantity: number;
    amount: number;
    phone?: string;
    source?: 'manual' | 'ai' | 'demo';
  }): Debt {
    const store = readStore();
    const nowIso = new Date().toISOString();
    const cleanName = input.customerName.trim();
    let customer = store.customers.find(
      (c) => normalizeText(c.name) === normalizeText(cleanName)
    );
    if (!customer) {
      customer = {
        id: createId('cus'),
        name: cleanName,
        phone: input.phone?.trim() || undefined,
        createdAt: nowIso,
      };
      store.customers.push(customer);
    } else if (input.phone?.trim()) {
      customer.phone = input.phone.trim();
    }

    const amountInt = Math.max(0, Math.round(Number(input.amount) || 0));
    const debt: Debt = {
      id: createId('dbt'),
      customerId: customer.id,
      customerName: customer.name,
      productName: input.productName.trim() || 'Crédit boutique',
      quantity: input.quantity > 0 ? input.quantity : 1,
      originalAmount: amountInt,
      amount: amountInt,
      paid: false,
      createdAt: nowIso,
      paidAt: null,
      saleId: null,
      source: input.source ?? 'manual',
    };
    store.debts.push(debt);
    writeStore(store);
    return debt;
  },

  /**
   * Record a full or partial payment against a specific debt.
   */
  recordDebtPayment(debtId: string, paymentAmount?: number): DebtPayment | null {
    const store = readStore();
    const debt = store.debts.find((d) => d.id === debtId);
    if (!debt || debt.paid) return null;

    const amountToPay =
      paymentAmount && paymentAmount > 0
        ? Math.min(debt.amount, Math.round(paymentAmount))
        : debt.amount;

    const nowIso = new Date().toISOString();
    debt.amount = Math.max(0, debt.amount - amountToPay);
    if (debt.amount === 0) {
      debt.paid = true;
      debt.paidAt = nowIso;
      if (debt.saleId) {
        const sale = store.sales.find((s) => s.id === debt.saleId);
        if (sale) {
          sale.paid = true;
          sale.paidAmount = sale.total;
        }
      }
    } else if (debt.saleId) {
      const sale = store.sales.find((s) => s.id === debt.saleId);
      if (sale) {
        sale.paidAmount = (sale.paidAmount ?? 0) + amountToPay;
      }
    }

    const payment: DebtPayment = {
      id: createId('pay'),
      debtId: debt.id,
      customerId: debt.customerId,
      customerName: debt.customerName,
      amount: amountToPay,
      date: nowIso,
    };
    store.debtPayments.push(payment);

    store.lastAction = {
      id: createId('notif'),
      title: debt.paid ? 'Dette réglée\u00A0!' : 'Paiement partiel reçu\u00A0!',
      message: debt.paid
        ? `${debt.customerName} a payé ${formatFCFA(amountToPay, 'FCFA')}.`
        : `${debt.customerName} a versé ${formatFCFA(amountToPay, 'F')}, reste ${formatFCFA(debt.amount, 'FCFA')}.`,
      timestamp: nowIso,
      kind: 'debt_paid',
    };
    writeStore(store);
    return payment;
  },

  markDebtPaid(debtId: string): Debt | null {
    this.recordDebtPayment(debtId);
    return readStore().debts.find((d) => d.id === debtId) ?? null;
  },

  /**
   * Record a full or partial payment across all open debts of a customer (FIFO oldest first).
   */
  recordCustomerPayment(customerName: string, paymentAmount?: number): number {
    const store = readStore();
    const target = normalizeText(customerName);
    const open = store.debts
      .filter((d) => !d.paid && d.amount > 0 && normalizeText(d.customerName) === target)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    if (open.length === 0) return 0;

    const totalOpen = open.reduce((sum, d) => sum + d.amount, 0);
    let remaining =
      paymentAmount && paymentAmount > 0
        ? Math.min(totalOpen, Math.round(paymentAmount))
        : totalOpen;
    const paidNow = remaining;
    const nowIso = new Date().toISOString();

    for (const debt of open) {
      if (remaining <= 0) break;
      const applied = Math.min(debt.amount, remaining);
      debt.amount -= applied;
      remaining -= applied;

      store.debtPayments.push({
        id: createId('pay'),
        debtId: debt.id,
        customerId: debt.customerId,
        customerName: debt.customerName,
        amount: applied,
        date: nowIso,
      });

      if (debt.amount === 0) {
        debt.paid = true;
        debt.paidAt = nowIso;
        if (debt.saleId) {
          const sale = store.sales.find((s) => s.id === debt.saleId);
          if (sale) {
            sale.paid = true;
            sale.paidAmount = sale.total;
          }
        }
      } else if (debt.saleId) {
        const sale = store.sales.find((s) => s.id === debt.saleId);
        if (sale) {
          sale.paidAmount = (sale.paidAmount ?? 0) + applied;
        }
      }
    }

    const leftover = Math.max(0, totalOpen - paidNow);
    store.lastAction = {
      id: createId('notif'),
      title: leftover === 0 ? 'Dette réglée\u00A0!' : 'Paiement partiel reçu\u00A0!',
      message:
        leftover === 0
          ? `${customerName} a réglé ${formatFCFA(paidNow, 'FCFA')}.`
          : `${customerName} a versé ${formatFCFA(paidNow, 'F')}, reste ${formatFCFA(leftover, 'FCFA')}.`,
      timestamp: nowIso,
      kind: 'debt_paid',
    };
    writeStore(store);
    return paidNow;
  },

  markCustomerDebtsPaid(customerName: string): number {
    return this.recordCustomerPayment(customerName);
  },

  deleteDebt(debtId: string): void {
    const store = readStore();
    store.debts = store.debts.filter((d) => d.id !== debtId);
    store.debtPayments = store.debtPayments.filter((p) => p.debtId !== debtId);
    writeStore(store);
  },

  getLastAction(): LastActionNotification | null {
    return readStore().lastAction;
  },

  setLastAction(notification: LastActionNotification | null): void {
    const store = readStore();
    store.lastAction = notification;
    writeStore(store);
  },

  applyConfirmedActions(actions: AIAction[]): LastActionNotification {
    const nowIso = new Date().toISOString();

    for (const action of actions) {
      const qty = action.quantity > 0 ? action.quantity : 1;
      const total = action.total > 0 ? action.total : qty * (action.unit_price || 0);
      const unitPrice = action.unit_price > 0 ? action.unit_price : Math.round(total / qty);

      if (action.type === 'sale') {
        this.addSale({
          productName: action.product,
          quantity: qty,
          unitPrice,
          total,
          paidAmount: action.paid ? total : action.paid_amount ?? 0,
          customerName: action.customer,
          paid: action.paid,
          source: 'ai',
          date: nowIso,
        });
      } else if (action.type === 'debt') {
        this.addSale({
          productName: action.product,
          quantity: qty,
          unitPrice,
          total,
          paidAmount: action.paid_amount ?? 0,
          customerName: action.customer || 'Client',
          paid: false,
          source: 'ai',
          date: nowIso,
        });
      } else if (action.type === 'purchase') {
        this.addPurchase({
          productName: action.product,
          quantity: qty,
          unitPrice,
          total,
          source: 'ai',
          date: nowIso,
        });
      } else if (action.type === 'expense') {
        this.addExpense({
          label: action.product || 'Dépense boutique',
          category: action.category || 'autre',
          amount: total,
          source: 'ai',
          date: nowIso,
        });
      } else if (action.type === 'product') {
        const cleanName = (action.product || 'Nouveau produit').trim();
        const existing = findMatchingProduct(this.getProducts(), cleanName);
        const qtyToSet = Math.max(0, Number(action.quantity) || 0);
        const buyPrice = Math.max(0, Number(action.buy_price) || 0);
        const sellPrice = Math.max(0, Number(action.sell_price ?? action.unit_price) || 0);
        const unit = (action.unit || '').trim() || existing?.unit || 'unité';
        const alertThreshold = Math.max(
          0,
          Number(action.alert_threshold ?? existing?.alertThreshold ?? 5) || 5
        );
        if (existing) {
          this.updateProduct(existing.id, {
            unit,
            stock: existing.stock + qtyToSet,
            buyPrice: buyPrice > 0 ? buyPrice : existing.buyPrice,
            sellPrice: sellPrice > 0 ? sellPrice : existing.sellPrice,
            alertThreshold,
          });
        } else {
          this.addProduct({
            name: cleanName,
            unit,
            stock: qtyToSet,
            buyPrice,
            sellPrice,
            alertThreshold,
          });
        }
      } else if (action.type === 'debt_paid') {
        const customerName = action.customer || '';
        if (customerName) {
          this.recordCustomerPayment(customerName, total > 0 ? total : undefined);
        }
      }
    }

    const notif = summarizeActionNotification(actions, nowIso);
    this.setLastAction(notif);
    return notif;
  },

  getAssistantSnapshot(): AssistantDataContext {
    const store = readStore();
    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(now.getDate() - 30);

    const todaySales = getTodaySalesSummary(store.sales, now);
    const weekly = computeWeeklyProfitSeries(
      store.sales,
      store.expenses,
      store.products,
      now
    );
    const unpaid = aggregateUnpaidDebts(store.debts);
    const lowStockProducts = store.products
      .filter((p) => isLowStock(p))
      .map((p) => `${p.name} (${p.stock} ${p.unit})`);

    return {
      shopName: store.settings.shopName || 'Ma boutique',
      todayISO: now.toISOString(),
      products: store.products.map((p) => ({
        name: p.name,
        unit: p.unit,
        stock: p.stock,
        buyPrice: p.buyPrice,
        sellPrice: p.sellPrice,
        alertThreshold: p.alertThreshold,
      })),
      customers: store.customers.map((c) => ({ name: c.name, phone: c.phone })),
      openDebts: store.debts
        .filter((d) => !d.paid && d.amount > 0)
        .map((d) => ({
          customer: d.customerName,
          product: d.productName,
          quantity: d.quantity,
          amount: d.amount,
          date: d.createdAt,
        })),
      recentSales: store.sales
        .filter((s) => new Date(s.date) >= thirtyDaysAgo)
        .slice(-60)
        .map((s) => ({
          product: s.productName,
          quantity: s.quantity,
          unitPrice: s.unitPrice,
          unitCost:
            typeof s.unitCost === 'number'
              ? s.unitCost
              : s.quantity > 0
              ? Math.round((s.total - computeSaleMargin(s, store.products)) / s.quantity)
              : 0,
          total: s.total,
          customer: s.customerName,
          paid: s.paid,
          date: s.date,
        })),
      recentPurchases: store.purchases
        .filter((p) => new Date(p.date) >= thirtyDaysAgo)
        .slice(-40)
        .map((p) => ({
          product: p.productName,
          quantity: p.quantity,
          unitPrice: p.unitPrice,
          total: p.total,
          date: p.date,
        })),
      recentExpenses: store.expenses
        .filter((e) => new Date(e.date) >= thirtyDaysAgo)
        .slice(-40)
        .map((e) => ({
          label: e.label,
          category: e.category,
          amount: e.amount,
          date: e.date,
        })),
      summary: {
        todaySalesTotal: todaySales.total,
        todaySalesCount: todaySales.count,
        weekProfit: weekly.weekProfit,
        weekMargin: weekly.weekMargin,
        weekSales: weekly.weekSales,
        weekExpenses: weekly.weekExpenses,
        totalUnpaidDebts: unpaid.total,
        lowStockProducts,
      },
    };
  },

  /* Persistent chat history (per active shop) */
  getChatMessages(): ChatMessage[] {
    if (typeof window === 'undefined') return [];
    const shopId = getActiveIdRaw();
    try {
      const raw = migrateLegacyKey(
        storageKeyForShop(CHAT_STORAGE_KEY, shopId),
        storageKeyForShop(LEGACY_KEYS[CHAT_STORAGE_KEY], shopId)
      );
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(-80) : [];
    } catch {
      return [];
    }
  },

  saveChatMessages(messages: ChatMessage[]): void {
    if (typeof window === 'undefined') return;
    const shopId = getActiveIdRaw();
    try {
      window.localStorage.setItem(
        storageKeyForShop(CHAT_STORAGE_KEY, shopId),
        JSON.stringify(messages.slice(-80))
      );
    } catch {
      // Ignore quota errors
    }
  },

  clearChatMessages(): void {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(
      storageKeyForShop(CHAT_STORAGE_KEY, getActiveIdRaw())
    );
  },

  /* Offline queue for pending voice & text AI messages */
  getOfflineQueue(): QueuedMessage[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = migrateLegacyKey(
        QUEUE_STORAGE_KEY,
        LEGACY_KEYS[QUEUE_STORAGE_KEY]
      );
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  enqueueOfflineMessage(item: Omit<QueuedMessage, 'id' | 'createdAt'>): QueuedMessage {
    const queue = this.getOfflineQueue();
    const created: QueuedMessage = {
      ...item,
      id: createId('qmsg'),
      createdAt: new Date().toISOString(),
    };
    queue.push(created);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
      } catch {
        // Audio blobs could exceed localStorage quota on some phones
      }
    }
    return created;
  },

  removeOfflineMessage(id: string): void {
    const queue = this.getOfflineQueue().filter((q) => q.id !== id);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
    }
  },

  loadDemoData(customShopName?: string): ShopDataSnapshot {
    const nowIso = new Date().toISOString();
    const shopName = customShopName?.trim() || 'Boutique Sahel';

    const products: Product[] = [
      { id: 'prd_riz', name: 'Riz', unit: 'sac', stock: 14, buyPrice: 13000, sellPrice: 15000, alertThreshold: 5, updatedAt: nowIso },
      { id: 'prd_huile', name: 'Huile', unit: 'litre', stock: 22, buyPrice: 1200, sellPrice: 1400, alertThreshold: 8, updatedAt: nowIso },
      { id: 'prd_sucre', name: 'Sucre', unit: 'kg', stock: 18, buyPrice: 650, sellPrice: 800, alertThreshold: 6, updatedAt: nowIso },
      { id: 'prd_lait', name: 'Lait en poudre', unit: 'boîte', stock: 3, buyPrice: 2200, sellPrice: 2600, alertThreshold: 6, updatedAt: nowIso },
      { id: 'prd_savon', name: 'Savon', unit: 'morceau', stock: 4, buyPrice: 250, sellPrice: 350, alertThreshold: 10, updatedAt: nowIso },
      { id: 'prd_tomate', name: 'Tomate concentrée', unit: 'boîte', stock: 16, buyPrice: 400, sellPrice: 500, alertThreshold: 5, updatedAt: nowIso },
      { id: 'prd_spaghetti', name: 'Spaghetti', unit: 'paquet', stock: 25, buyPrice: 450, sellPrice: 600, alertThreshold: 8, updatedAt: nowIso },
      { id: 'prd_the', name: 'Thé', unit: 'paquet', stock: 19, buyPrice: 800, sellPrice: 1000, alertThreshold: 6, updatedAt: nowIso },
    ];

    const customers: Customer[] = [
      { id: 'cus_moussa', name: 'Moussa', phone: '+22790112233', createdAt: daysAgoIso(12, 9) },
      { id: 'cus_aicha', name: 'Aïcha', phone: '+22796445566', createdAt: daysAgoIso(10, 11) },
      { id: 'cus_ibrahim', name: 'Ibrahim', createdAt: daysAgoIso(8, 15) },
      { id: 'cus_hadiza', name: 'Hadiza', createdAt: daysAgoIso(5, 10) },
    ];

    const sales: Sale[] = [
      { id: 'sal_1', productId: 'prd_riz', productName: 'Riz', quantity: 2, unitPrice: 15000, unitCost: 13000, total: 30000, paidAmount: 30000, customerId: null, customerName: null, paid: true, date: daysAgoIso(13, 10, 15), source: 'demo' },
      { id: 'sal_2', productId: 'prd_huile', productName: 'Huile', quantity: 8, unitPrice: 1400, unitCost: 1200, total: 11200, paidAmount: 11200, customerId: null, customerName: null, paid: true, date: daysAgoIso(12, 16, 40), source: 'demo' },
      { id: 'sal_3', productId: 'prd_sucre', productName: 'Sucre', quantity: 10, unitPrice: 800, unitCost: 650, total: 8000, paidAmount: 8000, customerId: null, customerName: null, paid: true, date: daysAgoIso(10, 9, 20), source: 'demo' },
      { id: 'sal_4', productId: 'prd_spaghetti', productName: 'Spaghetti', quantity: 12, unitPrice: 600, unitCost: 450, total: 7200, paidAmount: 7200, customerId: null, customerName: null, paid: true, date: daysAgoIso(9, 13, 10), source: 'demo' },
      { id: 'sal_5', productId: 'prd_the', productName: 'Thé', quantity: 6, unitPrice: 1000, unitCost: 800, total: 6000, paidAmount: 6000, customerId: null, customerName: null, paid: true, date: daysAgoIso(8, 17, 5), source: 'demo' },

      // Last 7 days (realistic Niamey retail margins)
      { id: 'sal_6', productId: 'prd_riz', productName: 'Riz', quantity: 2, unitPrice: 15000, unitCost: 13000, total: 30000, paidAmount: 30000, customerId: null, customerName: null, paid: true, date: daysAgoIso(6, 11, 20), source: 'demo' },
      { id: 'sal_7', productId: 'prd_huile', productName: 'Huile', quantity: 6, unitPrice: 1400, unitCost: 1200, total: 8400, paidAmount: 0, customerId: 'cus_aicha', customerName: 'Aïcha', paid: false, debtId: 'dbt_2', date: daysAgoIso(5, 14, 15), source: 'demo' },
      { id: 'sal_8', productId: 'prd_tomate', productName: 'Tomate concentrée', quantity: 14, unitPrice: 500, unitCost: 400, total: 7000, paidAmount: 7000, customerId: null, customerName: null, paid: true, date: daysAgoIso(5, 17, 30), source: 'demo' },
      { id: 'sal_9', productId: 'prd_riz', productName: 'Riz', quantity: 1, unitPrice: 15000, unitCost: 13000, total: 15000, paidAmount: 0, customerId: 'cus_moussa', customerName: 'Moussa', paid: false, debtId: 'dbt_1', date: daysAgoIso(4, 10, 45), source: 'demo' },
      { id: 'sal_10', productId: 'prd_spaghetti', productName: 'Spaghetti', quantity: 10, unitPrice: 600, unitCost: 450, total: 6000, paidAmount: 6000, customerId: null, customerName: null, paid: true, date: daysAgoIso(4, 16, 0), source: 'demo' },
      { id: 'sal_11', productId: 'prd_lait', productName: 'Lait en poudre', quantity: 4, unitPrice: 2600, unitCost: 2200, total: 10400, paidAmount: 0, customerId: 'cus_ibrahim', customerName: 'Ibrahim', paid: false, debtId: 'dbt_3', date: daysAgoIso(3, 12, 10), source: 'demo' },
      { id: 'sal_12', productId: 'prd_sucre', productName: 'Sucre', quantity: 8, unitPrice: 800, unitCost: 650, total: 6400, paidAmount: 6400, customerId: null, customerName: null, paid: true, date: daysAgoIso(2, 9, 50), source: 'demo' },
      { id: 'sal_13', productId: 'prd_the', productName: 'Thé', quantity: 5, unitPrice: 1000, unitCost: 800, total: 5000, paidAmount: 0, customerId: 'cus_hadiza', customerName: 'Hadiza', paid: false, debtId: 'dbt_4', date: daysAgoIso(2, 15, 25), source: 'demo' },
      { id: 'sal_14', productId: 'prd_riz', productName: 'Riz', quantity: 2, unitPrice: 15000, unitCost: 13000, total: 30000, paidAmount: 30000, customerId: null, customerName: null, paid: true, date: daysAgoIso(1, 11, 30), source: 'demo' },
      { id: 'sal_15', productId: 'prd_savon', productName: 'Savon', quantity: 10, unitPrice: 350, unitCost: 250, total: 3500, paidAmount: 3500, customerId: null, customerName: null, paid: true, date: daysAgoIso(1, 16, 40), source: 'demo' },
      // Today
      { id: 'sal_16', productId: 'prd_riz', productName: 'Riz', quantity: 1, unitPrice: 15000, unitCost: 13000, total: 15000, paidAmount: 15000, customerId: null, customerName: null, paid: true, date: daysAgoIso(0, 8, 45), source: 'demo' },
      { id: 'sal_17', productId: 'prd_huile', productName: 'Huile', quantity: 5, unitPrice: 1400, unitCost: 1200, total: 7000, paidAmount: 7000, customerId: null, customerName: null, paid: true, date: daysAgoIso(0, 10, 15), source: 'demo' },
      { id: 'sal_18', productId: 'prd_spaghetti', productName: 'Spaghetti', quantity: 6, unitPrice: 600, unitCost: 450, total: 3600, paidAmount: 3600, customerId: null, customerName: null, paid: true, date: daysAgoIso(0, 11, 5), source: 'demo' },
    ];

    const purchases: Purchase[] = [
      { id: 'pur_1', productId: 'prd_riz', productName: 'Riz', quantity: 4, unitPrice: 13000, total: 52000, date: daysAgoIso(12, 8, 0), source: 'demo' },
      { id: 'pur_2', productId: 'prd_huile', productName: 'Huile', quantity: 15, unitPrice: 1200, total: 18000, date: daysAgoIso(9, 8, 30), source: 'demo' },
      { id: 'pur_3', productId: 'prd_sucre', productName: 'Sucre', quantity: 20, unitPrice: 650, total: 13000, date: daysAgoIso(6, 7, 45), source: 'demo' },
      { id: 'pur_4', productId: 'prd_tomate', productName: 'Tomate concentrée', quantity: 20, unitPrice: 400, total: 8000, date: daysAgoIso(4, 8, 15), source: 'demo' },
      { id: 'pur_5', productId: 'prd_the', productName: 'Thé', quantity: 15, unitPrice: 800, total: 12000, date: daysAgoIso(3, 8, 0), source: 'demo' },
      { id: 'pur_6', productId: 'prd_savon', productName: 'Savon', quantity: 12, unitPrice: 250, total: 3000, date: daysAgoIso(1, 9, 0), source: 'demo' },
    ];

    const expenses: Expense[] = [
      { id: 'exp_1', label: 'Transport marché', category: 'transport', amount: 2500, date: daysAgoIso(5, 8, 30), source: 'demo' },
      { id: 'exp_2', label: 'Électricité Nigelec', category: 'electricite', amount: 4000, date: daysAgoIso(3, 10, 0), source: 'demo' },
      { id: 'exp_3', label: 'Sachets emballage', category: 'autre', amount: 1500, date: daysAgoIso(1, 14, 20), source: 'demo' },
    ];

    const debts: Debt[] = [
      { id: 'dbt_1', customerId: 'cus_moussa', customerName: 'Moussa', productName: 'Riz', quantity: 1, originalAmount: 15000, amount: 15000, paid: false, createdAt: daysAgoIso(4, 10, 45), paidAt: null, saleId: 'sal_9', source: 'demo' },
      { id: 'dbt_2', customerId: 'cus_aicha', customerName: 'Aïcha', productName: 'Huile', quantity: 6, originalAmount: 8400, amount: 8400, paid: false, createdAt: daysAgoIso(5, 14, 15), paidAt: null, saleId: 'sal_7', source: 'demo' },
      { id: 'dbt_3', customerId: 'cus_ibrahim', customerName: 'Ibrahim', productName: 'Lait en poudre', quantity: 4, originalAmount: 10400, amount: 10400, paid: false, createdAt: daysAgoIso(3, 12, 10), paidAt: null, saleId: 'sal_11', source: 'demo' },
      { id: 'dbt_4', customerId: 'cus_hadiza', customerName: 'Hadiza', productName: 'Thé', quantity: 5, originalAmount: 5000, amount: 5000, paid: false, createdAt: daysAgoIso(2, 15, 25), paidAt: null, saleId: 'sal_13', source: 'demo' },
      { id: 'dbt_paid_1', customerId: 'cus_moussa', customerName: 'Moussa', productName: 'Sucre', quantity: 5, originalAmount: 4000, amount: 0, paid: true, createdAt: daysAgoIso(11, 15, 0), paidAt: daysAgoIso(7, 11, 0), saleId: null, source: 'demo' },
    ];

    const debtPayments: DebtPayment[] = [
      { id: 'pay_demo_1', debtId: 'dbt_paid_1', customerId: 'cus_moussa', customerName: 'Moussa', amount: 4000, date: daysAgoIso(7, 11, 0) },
    ];

    const store: ShopDataSnapshot = {
      settings: {
        shopName,
        onboarded: true,
        createdAt: daysAgoIso(14, 8),
      },
      products,
      customers,
      sales,
      purchases,
      expenses,
      debts,
      debtPayments,
      lastAction: {
        id: 'notif_demo',
        title: 'Données de démo prêtes\u00A0!',
        message: 'Moussa vous doit 15 000 FCFA (1 sac de riz).',
        timestamp: daysAgoIso(0, 10, 20),
        kind: 'debt',
      },
    };

    writeStore(store);
    return store;
  },

  resetAllData(): void {
    if (typeof window === 'undefined') return;
    const shops = readShopsRegistry();
    for (const s of shops) {
      window.localStorage.removeItem(storageKeyForShop(STORAGE_KEY, s.id));
      window.localStorage.removeItem(storageKeyForShop(CHAT_STORAGE_KEY, s.id));
    }
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(CHAT_STORAGE_KEY);
    window.localStorage.removeItem(QUEUE_STORAGE_KEY);
    window.localStorage.removeItem(SHOPS_REGISTRY_KEY);
    window.localStorage.removeItem(ACTIVE_SHOP_KEY);
  },

  exportAllData(): string {
    return JSON.stringify(readStore(), null, 2);
  },

  exportSalesCsv(): string {
    return exportSalesToCsv(readStore().sales);
  },
};
