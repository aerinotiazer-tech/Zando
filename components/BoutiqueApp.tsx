'use client';

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  History,
  Home,
  MessageSquare,
  Mic,
  Package,
  Settings,
  Store,
  Users,
  WifiOff,
} from 'lucide-react';
import type {
  AIAction,
  AuthUserProfile,
  ExpenseCategory,
  Product,
  ShopDataSnapshot,
  ShopSummary,
  TabId,
} from '@/types/shop';
import { dataLayer } from '@/lib/dataLayer';
import { isSupabaseConfigured } from '@/lib/supabase';
import { supabaseSync } from '@/lib/supabaseSync';
import {
  aggregateUnpaidDebts,
  formatFCFA,
  formatFrenchHeaderDate,
  isLowStock,
} from '@/lib/shopLogic';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { ServiceWorkerRegistrar } from './ServiceWorkerRegistrar';
import { BrandLogo } from './BrandLogo';
import { WelcomeScreen } from './WelcomeScreen';
import { DashboardView } from './DashboardView';
import { DebtsView } from './DebtsView';
import { StockView } from './StockView';
import { HistoryView } from './HistoryView';
import { BottomTabBar } from './BottomTabBar';
import { ChatBar } from './ChatBar';
import { ChatSheet } from './ChatSheet';
import { SettingsModal } from './SettingsModal';
import { QuickSaleModal } from './QuickSaleModal';
import { QuickPurchaseModal } from './QuickPurchaseModal';
import { ExpenseModal } from './ExpenseModal';
import { ShopSwitcher } from './ShopSwitcher';

export function BoutiqueApp() {
  const [data, setData] = useState<ShopDataSnapshot | null>(null);
  const [shops, setShops] = useState<ShopSummary[]>([]);
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [chatOpen, setChatOpen] = useState(false);
  const [voiceTrigger, setVoiceTrigger] = useState(0);
  const [pendingPrompt, setPendingPrompt] = useState<{
    id: number;
    text: string;
  } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [quickSaleOpen, setQuickSaleOpen] = useState(false);
  const [quickPurchaseOpen, setQuickPurchaseOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [resetVersion, setResetVersion] = useState(0);
  const isOnline = useOnlineStatus();

  const syncCloudIfActive = useCallback((snapshot: ShopDataSnapshot) => {
    if (!isSupabaseConfigured() || !user || !snapshot.settings.shopId) return;
    void supabaseSync
      .pushShopSnapshot(snapshot.settings.shopId, snapshot)
      .catch(() => {
        // Offline or transient error; local cache remains authoritative
      });
  }, [user]);

  const refresh = useCallback(
    (pushCloud = true) => {
      const next = dataLayer.getSnapshot();
      setData(next);
      setShops(dataLayer.getShops());
      if (pushCloud) {
        syncCloudIfActive(next);
      }
    },
    [syncCloudIfActive]
  );

  // Initial hydration (local cache first for instant load, then Supabase if configured)
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const existing = dataLayer.getSnapshot();
      setQueuedCount(dataLayer.getOfflineQueue().length);
      setShops(dataLayer.getShops());
      const params = new URLSearchParams(window.location.search);
      const urlPrompt = params.get('prompt')?.trim();
      if (existing.settings.onboarded) {
        window.localStorage.setItem('zando_entered_app_v1', '1');
      }
      setData(existing);

      if (urlPrompt && existing.settings.onboarded) {
        setChatOpen(true);
        setPendingPrompt({ id: Date.now(), text: urlPrompt });
        window.history.replaceState({}, '', window.location.pathname);
      }

      if (isSupabaseConfigured()) {
        void (async () => {
          const authUser = await supabaseSync.getCurrentUser();
          if (!authUser) return;
          setUser(authUser);
          const remoteShops = await supabaseSync.listShops();
          if (remoteShops.length > 0) {
            setShops(remoteShops);
            const activeId = dataLayer.getActiveShopId();
            const chosen =
              remoteShops.find((s) => s.id === activeId) || remoteShops[0];
            const remoteSnap = await supabaseSync.loadShopSnapshot(chosen);
            if (remoteSnap) {
              dataLayer.replaceSnapshot(remoteSnap, chosen.id);
              setData(remoteSnap);
              setResetVersion((v) => v + 1);
            }
          }
        })();
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handleQueueChange = useCallback((count: number) => {
    setQueuedCount(count);
  }, []);

  const handleStart = (shopName: string) => {
    dataLayer.createShop({ name: shopName, city: 'Niamey' });
    window.localStorage.setItem('zando_entered_app_v1', '1');
    refresh(false);
  };

  const handleAuthSignIn = async (email: string, password: string) => {
    const authUser = await supabaseSync.signIn(email, password);
    setUser(authUser);
    const remoteShops = await supabaseSync.listShops();
    if (remoteShops.length > 0) {
      setShops(remoteShops);
      const chosen = remoteShops[0];
      const remoteSnap = await supabaseSync.loadShopSnapshot(chosen);
      if (remoteSnap) {
        dataLayer.replaceSnapshot(remoteSnap, chosen.id);
        setData(remoteSnap);
        setResetVersion((v) => v + 1);
        return;
      }
    }
    const created = await supabaseSync.createShop(authUser.id, 'Ma boutique');
    if (created) {
      const snap = dataLayer.createShop({
        id: created.id,
        name: created.name,
        city: created.city,
        plan: created.plan,
      });
      setData(snap);
      setShops(dataLayer.getShops());
    }
  };

  const handleAuthSignUp = async (
    email: string,
    password: string,
    shopName: string
  ) => {
    const res = await supabaseSync.signUp(email, password, shopName);
    if (res.user) {
      setUser(res.user);
      const remoteShops = await supabaseSync.listShops();
      if (remoteShops.length > 0) {
        const chosen = remoteShops[0];
        const snap = dataLayer.createShop({
          id: chosen.id,
          name: chosen.name,
          city: chosen.city,
          plan: chosen.plan,
        });
        setData(snap);
        setShops(remoteShops);
      }
    }
    return { needsEmailConfirm: res.needsEmailConfirm };
  };

  const handleSignOut = async () => {
    await supabaseSync.signOut();
    setUser(null);
    dataLayer.resetAllData();
    window.localStorage.removeItem('zando_entered_app_v1');
    setResetVersion((v) => v + 1);
    setActiveTab('dashboard');
    refresh(false);
  };

  const handleSelectShop = (shopId: string) => {
    const next = dataLayer.switchShop(shopId);
    setData(next);
    setResetVersion((v) => v + 1);
    setActiveTab('dashboard');

    if (isSupabaseConfigured() && user) {
      const target = shops.find((s) => s.id === shopId);
      if (target) {
        void supabaseSync.loadShopSnapshot(target).then((remoteSnap) => {
          if (remoteSnap) {
            dataLayer.replaceSnapshot(remoteSnap, target.id);
            setData(remoteSnap);
          }
        });
      }
    }
  };

  const handleCreateShop = (input: {
    name: string;
    city: string;
    phone?: string;
  }) => {
    if (isSupabaseConfigured() && user) {
      void supabaseSync
        .createShop(user.id, input.name, input.city, input.phone)
        .then((created) => {
          if (created) {
            const snap = dataLayer.createShop({
              id: created.id,
              name: created.name,
              city: created.city,
              phone: created.phone,
              plan: created.plan,
            });
            setData(snap);
            setShops(dataLayer.getShops());
            setResetVersion((v) => v + 1);
          }
        });
      return;
    }
    const snap = dataLayer.createShop(input);
    setData(snap);
    setShops(dataLayer.getShops());
    setResetVersion((v) => v + 1);
    setActiveTab('dashboard');
  };

  const handleOpenChat = (options?: { startVoice?: boolean; prompt?: string }) => {
    setChatOpen(true);
    if (options?.startVoice) {
      setVoiceTrigger((n) => n + 1);
    }
    if (options?.prompt && options.prompt.trim()) {
      setPendingPrompt({ id: Date.now(), text: options.prompt.trim() });
    }
  };

  const handleConfirmAIActions = (actions: AIAction[]) => {
    dataLayer.applyConfirmedActions(actions);
    refresh();
  };

  const handleQuickSale = (input: {
    productName: string;
    quantity: number;
    unitPrice: number;
    total: number;
    paidAmount?: number;
    customerName?: string | null;
    paid: boolean;
  }) => {
    const sale = dataLayer.addSale({ ...input, source: 'manual' });
    const remaining = Math.max(0, sale.total - (sale.paidAmount ?? 0));
    if (sale.paid) {
      dataLayer.setLastAction({
        id: `notif-${Date.now()}`,
        title: 'Vente enregistrée\u00A0!',
        message: `${sale.quantity} ${sale.productName} vendu(s) pour ${formatFCFA(sale.total, 'FCFA')}.`,
        timestamp: new Date().toISOString(),
        kind: 'sale',
      });
    } else if ((sale.paidAmount ?? 0) > 0) {
      dataLayer.setLastAction({
        id: `notif-${Date.now()}`,
        title: 'Vente partielle enregistrée\u00A0!',
        message: `${sale.customerName || 'Client'} a payé ${formatFCFA(sale.paidAmount ?? 0, 'F')}, reste ${formatFCFA(remaining, 'FCFA')}.`,
        timestamp: new Date().toISOString(),
        kind: 'debt',
      });
    } else {
      dataLayer.setLastAction({
        id: `notif-${Date.now()}`,
        title: 'Dette enregistrée\u00A0!',
        message: `${sale.customerName || 'Client'} vous doit ${formatFCFA(remaining, 'FCFA')} (${sale.productName}).`,
        timestamp: new Date().toISOString(),
        kind: 'debt',
      });
    }
    refresh();
  };

  const handleQuickPurchase = (input: {
    productName: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }) => {
    dataLayer.addPurchase({ ...input, source: 'manual' });
    dataLayer.setLastAction({
      id: `notif-${Date.now()}`,
      title: 'Stock réapprovisionné\u00A0!',
      message: `+${input.quantity} ${input.productName} (${formatFCFA(input.total, 'FCFA')}).`,
      timestamp: new Date().toISOString(),
      kind: 'purchase',
    });
    refresh();
  };

  const handleAddExpense = (input: {
    label: string;
    category: ExpenseCategory;
    amount: number;
  }) => {
    dataLayer.addExpense({ ...input, source: 'manual' });
    dataLayer.setLastAction({
      id: `notif-${Date.now()}`,
      title: 'Dépense enregistrée\u00A0!',
      message: `${input.label} : ${formatFCFA(input.amount, 'FCFA')}.`,
      timestamp: new Date().toISOString(),
      kind: 'expense',
    });
    refresh();
  };

  const handleRecordCustomerPayment = (customerName: string, amount: number) => {
    dataLayer.recordCustomerPayment(customerName, amount);
    refresh();
  };

  const handleRecordDebtPayment = (debtId: string, amount: number) => {
    dataLayer.recordDebtPayment(debtId, amount);
    refresh();
  };

  const handleUpdateCustomerPhone = (customerId: string, phone: string) => {
    dataLayer.updateCustomerPhone(customerId, phone);
    refresh();
  };

  const handleAddDebt = (input: {
    customerName: string;
    productName: string;
    quantity: number;
    amount: number;
    phone?: string;
  }) => {
    dataLayer.addDebt({ ...input, source: 'manual' });
    dataLayer.setLastAction({
      id: `notif-${Date.now()}`,
      title: 'Dette enregistrée\u00A0!',
      message: `${input.customerName} vous doit ${formatFCFA(input.amount, 'FCFA')}.`,
      timestamp: new Date().toISOString(),
      kind: 'debt',
    });
    refresh();
  };

  const handleAddProduct = (input: Omit<Product, 'id' | 'updatedAt'>) => {
    dataLayer.addProduct(input);
    refresh();
  };

  const handleUpdateProduct = (
    id: string,
    patch: Partial<Omit<Product, 'id'>>
  ) => {
    dataLayer.updateProduct(id, patch);
    refresh();
  };

  const handleDeleteProduct = (id: string) => {
    dataLayer.deleteProduct(id);
    refresh();
  };

  const handleDeleteSale = (saleId: string) => {
    dataLayer.deleteSale(saleId);
    refresh();
  };

  const handleDeletePurchase = (purchaseId: string) => {
    dataLayer.deletePurchase(purchaseId);
    refresh();
  };

  const handleDeleteExpense = (expenseId: string) => {
    dataLayer.deleteExpense(expenseId);
    refresh();
  };

  const handleDeleteDebt = (debtId: string) => {
    dataLayer.deleteDebt(debtId);
    refresh();
  };

  const handleSaveShopSettings = (patch: {
    shopName: string;
    city: string;
    phone?: string;
  }) => {
    dataLayer.updateShopSettings(patch);
    refresh();
  };

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportData = () => {
    downloadBlob(
      dataLayer.exportAllData(),
      `zando-export-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
  };

  const handleExportCsv = () => {
    downloadBlob(
      dataLayer.exportSalesCsv(),
      `zando-ventes-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  const handleResetAll = () => {
    dataLayer.resetAllData();
    window.localStorage.removeItem('zando_entered_app_v1');
    setQueuedCount(0);
    setResetVersion((v) => v + 1);
    setActiveTab('dashboard');
    refresh(false);
  };

  if (!data) {
    return (
      <>
        <ServiceWorkerRegistrar />
        <div className="mx-auto flex min-h-screen w-full items-center justify-center bg-[#fafafa]">
          <div className="rounded-xl border border-black/10 bg-white px-6 py-4 text-sm font-semibold text-[#171717]">
            Chargement...
          </div>
        </div>
      </>
    );
  }

  if (!data.settings.onboarded) {
    return (
      <>
        <ServiceWorkerRegistrar />
        <WelcomeScreen
          onStart={handleStart}
          onAuthSignIn={isSupabaseConfigured() ? handleAuthSignIn : undefined}
          onAuthSignUp={isSupabaseConfigured() ? handleAuthSignUp : undefined}
        />
      </>
    );
  }

  const unpaidGroupsCount = aggregateUnpaidDebts(data.debts).groups.length;
  const lowStockCount = data.products.filter((p) => isLowStock(p)).length;
  const customerNames = data.customers.map((c) => c.name);
  const activeShopId = data.settings.shopId || dataLayer.getActiveShopId();

  const navItems: Array<{
    id: TabId;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Tableau de bord', icon: Home },
    { id: 'debts', label: 'Dettes clients', icon: Users, badge: unpaidGroupsCount },
    { id: 'stock', label: 'Stock produits', icon: Package, badge: lowStockCount },
    { id: 'history', label: 'Historique', icon: History },
  ];

  return (
    <>
      <ServiceWorkerRegistrar />
      <div className="relative mx-auto flex min-h-screen w-full max-w-[480px] bg-[#fafafa] lg:max-w-[1360px] lg:gap-6 lg:px-6 lg:py-5">
        {/* Desktop Sidebar Rail */}
        <aside className="hidden lg:sticky lg:top-5 lg:flex lg:h-[calc(100vh-40px)] lg:w-[232px] lg:shrink-0 lg:flex-col lg:justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 px-1">
              <BrandLogo size={32} />
              <div>
                <p className="text-[17px] font-extrabold tracking-[-0.025em] text-[#171717]">
                  Zando
                </p>
                <p className="text-[11px] font-medium text-[#666666]">
                  Plan {data.settings.plan === 'pro' ? 'Pro' : 'Gratuit'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSwitcherOpen(true)}
              className="bia-card flex min-h-[54px] w-full items-center justify-between gap-2 bg-white px-3.5 py-2.5 text-left transition hover:bg-[#fafafa]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Store className="h-4 w-4 shrink-0 text-[#1f5a38]" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-[#171717]">
                    {data.settings.shopName || 'Ma boutique'}
                  </p>
                  <p className="truncate text-[11px] font-semibold text-[#666666]">
                    {data.settings.city || 'Niamey'}
                  </p>
                </div>
              </div>
              <ChevronDown className="h-4 w-4 shrink-0 text-[#666666]" />
            </button>

            <nav aria-label="Menu principal" className="space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3.5 text-[13.5px] font-semibold transition ${
                      active
                        ? 'bg-[#171717] text-white'
                        : 'text-[#666666] hover:bg-white hover:text-[#171717]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`font-mono text-[11.5px] font-semibold tabular-nums ${
                          active ? 'text-white/85' : 'text-[#b42318]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => handleOpenChat()}
              className="flex min-h-[46px] w-full items-center justify-between rounded-lg border border-[#1f5a38]/20 bg-[#eef4ed] px-3.5 text-[13.5px] font-semibold text-[#171717] transition hover:bg-[#e4eee2]"
            >
              <span className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[#1f5a38]" />
                <span>Assistant vocal</span>
              </span>
              <Mic className="h-4 w-4 text-[#1f5a38]" />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg border border-black/[0.08] bg-white px-3.5 text-[13.5px] font-semibold text-[#171717] transition hover:bg-[#f5f5f5]"
            >
              <Settings className="h-4 w-4 text-[#666666]" />
              <span>Compte & Paramètres</span>
            </button>
            <Link
              to="/?home=1"
              className="flex min-h-[36px] w-full items-center gap-2 rounded-lg px-3.5 text-[12.5px] font-medium text-[#666666] transition hover:bg-white hover:text-[#171717]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Retour à l&apos;accueil</span>
            </Link>
          </div>
        </aside>

        {/* Main Workspace Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Offline status strip */}
          {!isOnline && (
            <div className="flex items-center justify-center gap-2 rounded-b-2xl bg-[#fbe3d8] px-4 py-2 text-xs font-bold text-[#b93815] lg:mb-3 lg:rounded-2xl">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>Hors ligne — vos données sont disponibles</span>
            </div>
          )}

          {/* Header */}
          <header className="flex items-center justify-between gap-3 px-4 pb-3 pt-5 lg:px-0 lg:pt-1">
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => setSwitcherOpen(true)}
                className="group inline-flex max-w-full items-center gap-1.5 text-left lg:cursor-pointer"
                aria-label="Changer de boutique"
              >
                <h1 className="truncate text-[22px] font-extrabold tracking-[-0.02em] text-[#141414] lg:text-[26px]">
                  Bonjour, {data.settings.shopName || 'ma boutique'}
                </h1>
                <ChevronDown className="h-4 w-4 shrink-0 text-[#141414]/45 transition group-hover:text-[#3d7a3e] lg:hidden" />
              </button>
              <p className="text-sm font-medium text-[#141414]/60">
                {formatFrenchHeaderDate()} · {data.settings.city || 'Niamey'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Ouvrir les paramètres"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/90 bg-white/85 text-[#141414] shadow-sm transition hover:bg-white active:scale-95 lg:hidden"
            >
              <Settings className="h-5 w-5" />
            </button>
          </header>

          {/* Scrollable Content */}
          <main className="flex-1 px-4 pb-[156px] lg:px-0 lg:pb-10">
            {activeTab === 'dashboard' && (
              <DashboardView
                data={data}
                queuedCount={queuedCount}
                onNavigateTab={setActiveTab}
                onRecordCustomerPayment={handleRecordCustomerPayment}
                onOpenQuickSale={() => setQuickSaleOpen(true)}
                onOpenQuickPurchase={() => setQuickPurchaseOpen(true)}
                onOpenAddExpense={() => setExpenseOpen(true)}
                onOpenChat={handleOpenChat}
              />
            )}
            {activeTab === 'debts' && (
              <DebtsView
                data={data}
                onAddDebt={handleAddDebt}
                onRecordDebtPayment={handleRecordDebtPayment}
                onRecordCustomerPayment={handleRecordCustomerPayment}
                onUpdateCustomerPhone={handleUpdateCustomerPhone}
              />
            )}
            {activeTab === 'stock' && (
              <StockView
                products={data.products}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
              />
            )}
            {activeTab === 'history' && (
              <HistoryView
                data={data}
                onDeleteSale={handleDeleteSale}
                onDeletePurchase={handleDeletePurchase}
                onDeleteExpense={handleDeleteExpense}
                onDeleteDebt={handleDeleteDebt}
              />
            )}
          </main>
        </div>

        {/* Fixed Bottom AI Chat Bar + Tab Bar (Mobile & Tablet) */}
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[480px] lg:hidden">
          <ChatBar onOpenChat={handleOpenChat} />
          <BottomTabBar
            activeTab={activeTab}
            unpaidCount={unpaidGroupsCount}
            lowStockCount={lowStockCount}
            onChangeTab={setActiveTab}
          />
        </div>

        {/* Full-height AI Chat Sheet */}
        <ChatSheet
          key={resetVersion}
          open={chatOpen}
          startVoiceTrigger={voiceTrigger}
          pendingPrompt={pendingPrompt}
          shopData={data}
          onClose={() => setChatOpen(false)}
          onConfirmActions={handleConfirmAIActions}
          onQueueChange={handleQueueChange}
        />

        {/* Quick Sale Modal */}
        <QuickSaleModal
          open={quickSaleOpen}
          products={data.products}
          customerNames={customerNames}
          onClose={() => setQuickSaleOpen(false)}
          onSaveSale={handleQuickSale}
        />

        {/* Quick Purchase Modal */}
        <QuickPurchaseModal
          open={quickPurchaseOpen}
          products={data.products}
          onClose={() => setQuickPurchaseOpen(false)}
          onSavePurchase={handleQuickPurchase}
        />

        {/* Expense Modal */}
        <ExpenseModal
          open={expenseOpen}
          onClose={() => setExpenseOpen(false)}
          onSaveExpense={handleAddExpense}
        />

        {/* Multi-Shop Switcher */}
        <ShopSwitcher
          open={switcherOpen}
          shops={shops}
          activeShopId={activeShopId}
          onClose={() => setSwitcherOpen(false)}
          onSelectShop={handleSelectShop}
          onCreateShop={handleCreateShop}
        />

        {/* Settings & Account Hub */}
        <SettingsModal
          open={settingsOpen}
          settings={data.settings}
          user={user}
          shopCount={Math.max(1, shops.length)}
          onClose={() => setSettingsOpen(false)}
          onSaveShopSettings={handleSaveShopSettings}
          onOpenShopSwitcher={() => setSwitcherOpen(true)}
          onExportData={handleExportData}
          onExportCsv={handleExportCsv}
          onResetAll={handleResetAll}
          onSignOut={isSupabaseConfigured() && user ? () => void handleSignOut() : undefined}
        />
      </div>
    </>
  );
}
