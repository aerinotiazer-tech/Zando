'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronDown,
  Cloud,
  CloudOff,
  Download,
  Gift,
  History,
  Home,
  Loader2,
  MessageSquare,
  Mic,
  Package,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AIAction,
  AuthUserProfile,
  ExpenseCategory,
  MultiSaleInput,
  OnboardingProfile,
  Product,
  QuotaInfo,
  ReferralRecord,
  ShopDataSnapshot,
  ShopSummary,
  SubscriptionStatus,
  TabId,
} from '@/types/shop';
import {
  canCreateAdditionalShop,
  formatFrenchShortDate,
  getPlanLabel,
  isTransitionBannerVisible,
} from '@/lib/billingLogic';
import {
  buildExcelWorkbookXml,
  buildShopReportPdfBytes,
} from '@/lib/exportPro';
import { dataLayer } from '@/lib/dataLayer';
import { isSupabaseConfigured } from '@/lib/supabase';
import {
  readCachedSubscription,
  readOfflineUser,
  saveOfflineUserOnboarding,
  supabaseSync,
} from '@/lib/supabaseSync';
import {
  pickFallbackShops,
  shouldRequireOnboarding,
  withTimeout,
} from '@/lib/offlineCache';
import {
  aggregateUnpaidDebts,
  formatFCFA,
  formatFrenchHeaderDate,
  isLowStock,
} from '@/lib/shopLogic';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { ServiceWorkerRegistrar } from './ServiceWorkerRegistrar';
import { PWAInstallButton } from './PWAInstallButton';
import { BrandLogo } from './BrandLogo';
import { WelcomeScreen } from './WelcomeScreen';
import { OnboardingWizard } from './OnboardingWizard';
import { DashboardView } from './DashboardView';
import { DebtsView } from './DebtsView';
import { StockView } from './StockView';
import { HistoryView } from './HistoryView';
import { BottomTabBar } from './BottomTabBar';
import { ChatBar } from './ChatBar';
import { ChatSheet } from './ChatSheet';
import { SettingsModal, type SettingsSection } from './SettingsModal';
import { QuickSaleModal } from './QuickSaleModal';
import { QuickPurchaseModal } from './QuickPurchaseModal';
import { ExpenseModal } from './ExpenseModal';
import { ShopSwitcher } from './ShopSwitcher';
import {
  clearPendingReferralCode,
  readPendingReferralCode,
  storePendingReferralCode,
} from '@/lib/referralLogic';

type SyncState = 'local' | 'syncing' | 'synced' | 'offline' | 'error';

export function BoutiqueApp() {
  const location = useLocation();
  const navigate = useNavigate();
  const wasOfflineRef = useRef(false);
  const [data, setData] = useState<ShopDataSnapshot>(() =>
    dataLayer.getSnapshot()
  );
  const [shops, setShops] = useState<ShopSummary[]>(() => dataLayer.getShops());
  const [user, setUser] = useState<AuthUserProfile | null>(() => {
    if (
      typeof navigator !== 'undefined' &&
      navigator.onLine === false &&
      isSupabaseConfigured()
    ) {
      return readOfflineUser();
    }
    return null;
  });
  const [authChecked, setAuthChecked] = useState<boolean>(() => {
    if (!isSupabaseConfigured()) return true;
    return (
      typeof navigator !== 'undefined' &&
      navigator.onLine === false &&
      Boolean(readOfflineUser())
    );
  });
  const [remoteShopsLoaded, setRemoteShopsLoaded] = useState<boolean>(() => {
    if (!isSupabaseConfigured()) return true;
    return (
      typeof navigator !== 'undefined' &&
      navigator.onLine === false &&
      Boolean(readOfflineUser()) &&
      dataLayer.getShops().length > 0
    );
  });
  const [showLocalWizard, setShowLocalWizard] = useState<boolean>(false);
  const [syncState, setSyncState] = useState<SyncState>(() =>
    isSupabaseConfigured() ? 'syncing' : 'local'
  );
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [chatOpen, setChatOpen] = useState(false);
  const [voiceTrigger, setVoiceTrigger] = useState(0);
  const [pendingPrompt, setPendingPrompt] = useState<{
    id: number;
    text: string;
  } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] =
    useState<SettingsSection>('general');
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [quickSaleOpen, setQuickSaleOpen] = useState(false);
  const [quickPurchaseOpen, setQuickPurchaseOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [queuedCount, setQueuedCount] = useState<number>(
    () => dataLayer.getOfflineQueue().length
  );
  const [resetVersion, setResetVersion] = useState(0);
  const [welcomeNotice] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    const isWelcomeRedirect =
      params.get('welcome') === '1' ||
      params.has('code') ||
      window.location.hash.includes('type=signup') ||
      window.location.hash.includes('access_token=');
    return isWelcomeRedirect
      ? 'Bienvenue sur Zando ! Votre adresse e-mail est confirmée.'
      : '';
  });
  const isOnline = useOnlineStatus();
  const pwa = usePWAInstall();
  const [isAmbassadorAccount, setIsAmbassadorAccount] = useState(false);
  const [isAdminAccount, setIsAdminAccount] = useState(false);
  const [unreadActivatedReferrals, setUnreadActivatedReferrals] = useState<
    ReferralRecord[]
  >([]);
  const [selfRefNotice, setSelfRefNotice] = useState('');
  const [subscription, setSubscription] = useState<SubscriptionStatus | null>(
    () => readCachedSubscription()
  );

  const syncCloudIfActive = useCallback(
    (snapshot: ShopDataSnapshot) => {
      if (!isSupabaseConfigured() || !user || !snapshot.settings.shopId) {
        setSyncState(isSupabaseConfigured() ? 'local' : 'local');
        return;
      }
      if (!navigator.onLine) {
        setSyncState('offline');
        return;
      }
      setSyncState('syncing');
      void supabaseSync
        .pushShopSnapshot(snapshot.settings.shopId, snapshot)
        .then((res) => {
          setSyncState(res.ok ? 'synced' : 'error');
        });
    },
    [user]
  );

  const deleteCloudRowIfActive = useCallback(
    (
      table: 'products' | 'sales' | 'purchases' | 'expenses' | 'debts',
      rowId: string
    ) => {
      const shopId = data.settings.shopId;
      if (!isSupabaseConfigured() || !user || !shopId || !navigator.onLine) return;
      void supabaseSync.deleteRow(table, shopId, rowId).then((res) => {
        if (!res.ok) setSyncState('error');
      });
    },
    [user, data.settings.shopId]
  );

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

  // Sync URL prompt & optional Supabase cloud state + live auth listener on mount
  useEffect(() => {
    let cancelled = false;
    const existing = dataLayer.getSnapshot();
    const params = new URLSearchParams(window.location.search);
    const urlPrompt = params.get('prompt')?.trim();
    const urlRef = params.get('ref')?.trim();
    const urlOpen = params.get('open')?.trim();

    if (urlRef) {
      storePendingReferralCode(urlRef);
    }
    if (existing.settings.onboarded) {
      window.localStorage.setItem('zando_entered_app_v1', '1');
    }

    const shouldOpenReferral = urlOpen === 'referral';

    let timer: number | undefined;
    if (urlPrompt && existing.settings.onboarded) {
      timer = window.setTimeout(() => {
        if (cancelled) return;
        window.history.replaceState({}, '', window.location.pathname);
        setChatOpen(true);
        setPendingPrompt({ id: Date.now(), text: urlPrompt });
      }, 0);
    } else if (shouldOpenReferral && existing.settings.onboarded) {
      timer = window.setTimeout(() => {
        if (cancelled) return;
        window.history.replaceState({}, '', window.location.pathname);
        setSettingsSection('referral');
        setSettingsOpen(true);
      }, 0);
    }

    const hydrateRemoteAccount = async (authUser: AuthUserProfile) => {
      if (cancelled) return;
      setUser(authUser);

      // Offline boot: keep the logged-in user inside the workspace with cached local data.
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const localShops = dataLayer.getShops();
        const localSnap = dataLayer.getSnapshot();
        setShops(localShops);
        setData(localSnap);
        const cachedSub = readCachedSubscription(authUser.id);
        if (cachedSub) {
          setSubscription(cachedSub);
          setIsAdminAccount(cachedSub.isAdmin);
        }
        setSyncState('offline');
        setRemoteShopsLoaded(true);
        setAuthChecked(true);
        return;
      }

      setSyncState('syncing');
      try {
        const localShopsFallback = dataLayer.getShops();
        const remoteRes = await withTimeout(
          supabaseSync.listShopsStrict(),
          5000,
          { ok: false, shops: [], error: 'timeout' }
        );
        if (cancelled) return;

        const effectiveShops = pickFallbackShops(remoteRes, localShopsFallback);
        setShops(effectiveShops);

        if (!remoteRes.ok) {
          // Transient network/timeout error: stay in the cached shop cleanly!
          const localSnap = dataLayer.getSnapshot();
          setData(localSnap);
          if (localSnap.settings.onboarding) {
            saveOfflineUserOnboarding(authUser.id, localSnap.settings.onboarding);
          }
          const cachedSub = readCachedSubscription(authUser.id);
          if (cachedSub) {
            setSubscription(cachedSub);
            setIsAdminAccount(cachedSub.isAdmin);
          }
          setSyncState(navigator.onLine ? 'error' : 'offline');
          return;
        }

        if (remoteRes.shops.length > 0) {
          const activeId = dataLayer.getActiveShopId();
          const chosen =
            remoteRes.shops.find((s) => s.id === activeId) || remoteRes.shops[0];
          const remoteSnap = await withTimeout(
            supabaseSync.loadShopSnapshot(chosen),
            6000,
            null
          );
          if (cancelled) return;
          if (remoteSnap) {
            const mergedOnboarding =
              authUser.onboarding || remoteSnap.settings.onboarding;
            if (mergedOnboarding) {
              remoteSnap.settings.onboarding = mergedOnboarding;
              saveOfflineUserOnboarding(authUser.id, mergedOnboarding);
              setUser((prev) =>
                prev && !prev.onboarding
                  ? { ...prev, onboarding: mergedOnboarding }
                  : prev
              );
            }
            dataLayer.replaceSnapshot(remoteSnap, chosen.id);
            setData(remoteSnap);
            setResetVersion((v) => v + 1);
            setSyncState('synced');
            if (
              shouldOpenReferral &&
              (mergedOnboarding?.completedAt || remoteSnap.settings.onboarded)
            ) {
              window.history.replaceState({}, '', window.location.pathname);
              setSettingsSection('referral');
              setSettingsOpen(true);
            }
          } else {
            // Snapshot timed out or dropped: keep cached shop data usable offline.
            const cachedSnap = dataLayer.switchShop(chosen.id);
            setData(cachedSnap);
            setSyncState(navigator.onLine ? 'error' : 'offline');
          }
        } else {
          setSyncState('synced');
        }

        const [refHub, subStatus] = await Promise.all([
          withTimeout(supabaseSync.getReferralHubState(authUser.id), 4500, null),
          withTimeout(supabaseSync.getSubscriptionStatus(authUser.id), 4500, null),
        ]);
        if (!cancelled) {
          if (subStatus) {
            setSubscription(subStatus);
          } else {
            const cachedSub = readCachedSubscription(authUser.id);
            if (cachedSub) setSubscription(cachedSub);
          }
          if (refHub) {
            setIsAmbassadorAccount(refHub.profile.typeCompte === 'ambassadeur');
            setIsAdminAccount(refHub.isAdmin || Boolean(subStatus?.isAdmin));
            setUnreadActivatedReferrals(
              refHub.referrals.filter(
                (r) =>
                  (r.statut === 'actif' || r.statut === 'récompensé') &&
                  !r.notifieParrain
              )
            );
            if (
              urlRef &&
              refHub.profile.referralCode &&
              urlRef.toUpperCase() === refHub.profile.referralCode.toUpperCase()
            ) {
              clearPendingReferralCode();
              setSelfRefNotice(
                'Vous ne pouvez pas utiliser votre propre code de parrainage.'
              );
            }
          } else if (subStatus?.isAdmin) {
            setIsAdminAccount(true);
          }
        }
      } catch {
        // Network error during hydration: fall back cleanly to cached local shop data.
        if (!cancelled) {
          const localShops = dataLayer.getShops();
          if (localShops.length > 0) setShops(localShops);
          setData(dataLayer.getSnapshot());
          const cachedSub = readCachedSubscription(authUser.id);
          if (cachedSub) {
            setSubscription(cachedSub);
            setIsAdminAccount(cachedSub.isAdmin);
          }
          setSyncState(navigator.onLine ? 'error' : 'offline');
        }
      } finally {
        if (!cancelled) {
          setRemoteShopsLoaded(true);
          setAuthChecked(true);
        }
      }
    };

    let unsubscribe = () => {};
    if (isSupabaseConfigured()) {
      let initialHydrated = false;
      unsubscribe = supabaseSync.onAuthStateChange((nextUser) => {
        if (cancelled) return;
        setUser(nextUser);
        if (!nextUser) {
          setSyncState('local');
          return;
        }
        if (initialHydrated) {
          void hydrateRemoteAccount(nextUser);
        }
      });

      void (async () => {
        try {
          const authUser = await supabaseSync.getCurrentUser();
          if (cancelled) return;
          if (!authUser) {
            setUser(null);
            setSyncState('local');
            setRemoteShopsLoaded(true);
            setAuthChecked(true);
            initialHydrated = true;
            return;
          }
          await hydrateRemoteAccount(authUser);
          initialHydrated = true;
          if (!cancelled && params.get('welcome') === '1') {
            window.history.replaceState({}, '', window.location.pathname);
          }
        } catch {
          if (!cancelled) {
            initialHydrated = true;
            setRemoteShopsLoaded(true);
            setAuthChecked(true);
          }
        }
      })();
    }

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  // Global Cmd/Ctrl+K shortcut to open/close the AI assistant quickly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setChatOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Automatically push pending local snapshot when network returns after offline edits
  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      return;
    }
    if (
      wasOfflineRef.current &&
      isSupabaseConfigured() &&
      user &&
      data.settings.shopId
    ) {
      wasOfflineRef.current = false;
      syncCloudIfActive(dataLayer.getSnapshot());
    }
  }, [isOnline, user, data.settings.shopId, syncCloudIfActive]);

  const handleQueueChange = useCallback((count: number) => {
    setQueuedCount(count);
  }, []);

  const handleCompleteOnboarding = async (payload: {
    shopName: string;
    city: string;
    phone?: string;
    onboarding: OnboardingProfile;
  }) => {
    if (isSupabaseConfigured() && user) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const localShops = dataLayer.getShops();
        if (localShops.length > 0) {
          setShops(localShops);
          setData(dataLayer.getSnapshot());
          setRemoteShopsLoaded(true);
          setSyncState('offline');
          return;
        }
        throw new Error(
          'Connexion Internet requise pour créer ta première boutique. Réessaie dès que le réseau revient.'
        );
      }
      let targetShopId: string | null = null;
      const remoteRes = await supabaseSync.listShopsStrict();
      if (!remoteRes.ok) {
        const localShops = dataLayer.getShops();
        if (localShops.length > 0) {
          setShops(localShops);
          setData(dataLayer.getSnapshot());
          setRemoteShopsLoaded(true);
          setSyncState('offline');
          return;
        }
        throw new Error(
          'Impossible de joindre le serveur pour créer ta boutique. Vérifie ta connexion.'
        );
      }
      const existingRemote = remoteRes.shops;
      if (existingRemote.length > 0) {
        const primary = existingRemote[0];
        targetShopId = primary.id;
        const remoteSnap = await supabaseSync.loadShopSnapshot(primary);
        if (remoteSnap) {
          remoteSnap.settings.shopName = payload.shopName;
          remoteSnap.settings.city = payload.city;
          remoteSnap.settings.phone = payload.phone;
          remoteSnap.settings.onboarding = payload.onboarding;
          remoteSnap.settings.onboarded = true;
          dataLayer.replaceSnapshot(remoteSnap, primary.id);
          await supabaseSync.pushShopSnapshot(primary.id, remoteSnap);
          setData(remoteSnap);
        } else {
          const snap = dataLayer.createShop({
            id: primary.id,
            name: payload.shopName,
            city: payload.city,
            phone: payload.phone,
            plan: primary.plan,
            onboarding: payload.onboarding,
          });
          setData(snap);
        }
        setShops(dataLayer.getShops());
      } else {
        const { shop: created, error: createError } =
          await supabaseSync.createShopStrict(
            user.id,
            payload.shopName,
            payload.city,
            payload.phone
          );
        if (!created) {
          throw new Error(
            createError ||
              'Impossible de créer votre boutique sur le serveur. Vérifiez votre connexion.'
          );
        }
        targetShopId = created.id;
        const snap = dataLayer.createShop({
          id: created.id,
          name: created.name,
          city: created.city,
          phone: created.phone,
          plan: created.plan,
          onboarding: payload.onboarding,
        });
        setData(snap);
        setShops(dataLayer.getShops());
      }

      await supabaseSync.saveOnboardingProfile(
        user.id,
        targetShopId,
        payload.onboarding
      );
      saveOfflineUserOnboarding(user.id, payload.onboarding);
      const pendingRef = readPendingReferralCode();
      if (pendingRef) {
        await supabaseSync.claimReferralCode(
          pendingRef,
          targetShopId,
          payload.shopName,
          payload.city
        );
        clearPendingReferralCode();
      }
      setUser((prev) =>
        prev ? { ...prev, onboarding: payload.onboarding } : prev
      );
      setRemoteShopsLoaded(true);
      setSyncState('synced');
      window.localStorage.setItem('zando_entered_app_v1', '1');
      return;
    }

    const snap = dataLayer.createShop({
      name: payload.shopName,
      city: payload.city,
      phone: payload.phone,
      onboarding: payload.onboarding,
    });
    setData(snap);
    setShops(dataLayer.getShops());
    setShowLocalWizard(false);
    window.localStorage.setItem('zando_entered_app_v1', '1');
    refresh(false);
  };

  const handleSignOut = async () => {
    await supabaseSync.signOut();
    setUser(null);
    setShops([]);
    setSyncState('local');
    setShowLocalWizard(false);
    dataLayer.resetAllData();
    window.localStorage.removeItem('zando_entered_app_v1');
    setResetVersion((v) => v + 1);
    setActiveTab('dashboard');
    refresh(false);
  };

  const handleDeleteAccount = async () => {
    const res = await supabaseSync.deleteMyAccount();
    if (!res.ok) return res;
    if (isSupabaseConfigured()) {
      await supabaseSync.signOut().catch(() => {});
    }
    setUser(null);
    setShops([]);
    setSyncState('local');
    setShowLocalWizard(false);
    dataLayer.resetAllData();
    window.localStorage.removeItem('zando_entered_app_v1');
    clearPendingReferralCode();
    setQueuedCount(0);
    setResetVersion((v) => v + 1);
    setActiveTab('dashboard');
    refresh(false);
    if (isSupabaseConfigured()) {
      navigate('/connexion', { replace: true });
    }
    return res;
  };

  const handleSelectShop = (shopId: string) => {
    const next = dataLayer.switchShop(shopId);
    setData(next);
    setResetVersion((v) => v + 1);
    setActiveTab('dashboard');

    if (isSupabaseConfigured() && user) {
      const target = shops.find((s) => s.id === shopId);
      if (target) {
        setSyncState('syncing');
        void supabaseSync.loadShopSnapshot(target).then((remoteSnap) => {
          if (remoteSnap) {
            dataLayer.replaceSnapshot(remoteSnap, target.id);
            setData(remoteSnap);
            setSyncState('synced');
          } else {
            setSyncState('error');
          }
        });
      }
    }
  };

  const handleCreateShop = async (input: {
    name: string;
    city: string;
    phone?: string;
  }) => {
    const activePlan = subscription?.plan ?? data.settings.plan ?? 'free';
    if (!canCreateAdditionalShop(activePlan, shops.length)) {
      throw new Error(
        'Plusieurs boutiques sont incluses dans l’offre Pro. Passe à Pro depuis la page Tarifs pour ajouter un autre point de vente.'
      );
    }
    if (isSupabaseConfigured() && user) {
      setSyncState('syncing');
      const { shop: created, error } = await supabaseSync.createShopStrict(
        user.id,
        input.name,
        input.city,
        input.phone
      );
      if (!created) {
        setSyncState('error');
        throw new Error(
          error ||
            'Impossible de créer votre boutique sur le serveur. Vérifiez votre connexion.'
        );
      }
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
      setSyncState('synced');
      setActiveTab('dashboard');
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

  const handleLoadDemoData = () => {
    dataLayer.loadDemoData(data.settings.shopName || 'Boutique Sahel');
    refresh();
  };

  const handleMultiSale = (input: MultiSaleInput) => {
    dataLayer.addMultiSale({ ...input, source: 'manual' });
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
    deleteCloudRowIfActive('products', id);
    refresh();
  };

  const handleDeleteSale = (saleId: string) => {
    dataLayer.deleteSale(saleId);
    deleteCloudRowIfActive('sales', saleId);
    refresh();
  };

  const handleDeletePurchase = (purchaseId: string) => {
    dataLayer.deletePurchase(purchaseId);
    deleteCloudRowIfActive('purchases', purchaseId);
    refresh();
  };

  const handleDeleteExpense = (expenseId: string) => {
    dataLayer.deleteExpense(expenseId);
    deleteCloudRowIfActive('expenses', expenseId);
    refresh();
  };

  const handleDeleteDebt = (debtId: string) => {
    dataLayer.deleteDebt(debtId);
    deleteCloudRowIfActive('debts', debtId);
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

  const handleExportExcel = () => {
    const xml = buildExcelWorkbookXml(data);
    downloadBlob(
      xml,
      `zando-rapport-${new Date().toISOString().slice(0, 10)}.xls`,
      'application/vnd.ms-excel;charset=utf-8'
    );
  };

  const handleExportPdf = () => {
    const bytes = buildShopReportPdfBytes(data);
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const blob = new Blob([buffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zando-rapport-${new Date().toISOString().slice(0, 10)}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleQuotaUpdate = useCallback((quota: QuotaInfo) => {
    setSubscription((prev) => (prev ? { ...prev, quota } : prev));
  }, []);

  const handleResetAll = () => {
    dataLayer.resetAllData();
    window.localStorage.removeItem('zando_entered_app_v1');
    setQueuedCount(0);
    setResetVersion((v) => v + 1);
    setActiveTab('dashboard');
    refresh(false);
  };

  if (!data || !authChecked || (isSupabaseConfigured() && user && !remoteShopsLoaded)) {
    return (
      <>
        <ServiceWorkerRegistrar />
        <div className="mx-auto flex min-h-screen w-full flex-col items-center justify-center gap-3 bg-[#f5f5f2]">
          <BrandLogo size={52} />
          <p className="text-sm font-semibold text-[#171715]">Chargement…</p>
        </div>
      </>
    );
  }

  // Strict Auth Gate: When Supabase is configured, redirect cleanly to /connexion without rendering protected UI.
  if (isSupabaseConfigured() && !user) {
    const nextSearch = location.search || '';
    return <Navigate to={`/connexion${nextSearch}`} replace />;
  }

  // Logged-in user who genuinely has no completed shop yet
  const needsOnboarding = shouldRequireOnboarding({
    supabaseActive: isSupabaseConfigured(),
    hasUser: Boolean(user),
    userOnboardingDone: Boolean(user?.onboarding?.completedAt),
    shopCount: shops.length,
    activeShopOnboarded: Boolean(data.settings.onboarded),
    isOffline: !isOnline,
    showLocalWizard,
  });

  if (needsOnboarding) {
    return (
      <>
        <ServiceWorkerRegistrar />
        {!isSupabaseConfigured() && !showLocalWizard && !data.settings.onboarded ? (
          <WelcomeScreen onStartLocal={() => setShowLocalWizard(true)} />
        ) : (
          <OnboardingWizard
            userEmail={user?.email}
            welcomeNotice={welcomeNotice}
            initialShopName={data.settings.shopName}
            initialCity={data.settings.city || 'Niamey'}
            onComplete={handleCompleteOnboarding}
            onSignOut={isSupabaseConfigured() && user ? () => void handleSignOut() : undefined}
          />
        )}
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

  const syncLabel =
    !isOnline || syncState === 'offline'
      ? 'Hors ligne'
      : syncState === 'syncing'
      ? 'Synchronisation…'
      : syncState === 'synced'
      ? 'Cloud synchronisé'
      : syncState === 'error'
      ? 'Synchro à réessayer'
      : 'Sauvegarde locale';

  const activeTabLabel =
    navItems.find((n) => n.id === activeTab)?.label || 'Tableau de bord';

  return (
    <>
      <ServiceWorkerRegistrar />
      <div className="relative mx-auto flex min-h-screen w-full bg-[#f5f5f2] lg:max-w-[1440px] lg:gap-0 lg:px-0 lg:py-0">
        {/* Desktop Flagship SaaS Sidebar */}
        <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[248px] lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-[#171715]/[0.08] lg:bg-white lg:p-3.5">
          <div className="space-y-4">
            <div className="flex items-center justify-between px-2 pt-0.5">
              <Link to="/?home=1" className="flex items-center gap-2.5">
                <BrandLogo size={26} />
                <span className="text-[16px] font-extrabold tracking-[-0.025em] text-[#171715]">
                  Zando
                </span>
              </Link>
              <span className="font-mono text-[10.5px] font-medium text-[#8f8d87]">
                {getPlanLabel(subscription?.plan ?? data.settings.plan ?? 'free')}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSwitcherOpen(true)}
              className="flex min-h-[46px] w-full items-center justify-between gap-2 rounded-lg border border-[#171715]/10 bg-[#f7f7f4] px-3 py-2 text-left transition hover:bg-[#efefeb]"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Store className="h-4 w-4 shrink-0 text-[#3D7A3E]" />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-bold text-[#171715]">
                    {data.settings.shopName || 'Ma boutique'}
                  </p>
                  <p className="truncate text-[11px] text-[#5f5e59]">
                    {data.settings.city || 'Niamey'}
                  </p>
                </div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#8f8d87]" />
            </button>

            <button
              type="button"
              onClick={() => handleOpenChat()}
              className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-lg border border-[#171715]/10 bg-white px-2.5 text-[12.5px] text-[#8f8d87] transition hover:border-[#3D7A3E]/30 hover:text-[#171715]"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Dicter ou chercher…</span>
              </span>
              <span className="shrink-0 rounded border border-[#171715]/10 bg-[#f5f5f2] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#5f5e59]">
                ⌘K
              </span>
            </button>

            <div className="space-y-1">
              <p className="px-2.5 text-[11px] font-medium text-[#8f8d87]">
                Gestion
              </p>
              <nav aria-label="Menu principal" className="space-y-0.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-[36px] w-full items-center justify-between rounded-lg px-2.5 text-[13.5px] transition ${
                        active
                          ? 'bg-[#eff4ee] font-semibold text-[#171715]'
                          : 'font-medium text-[#5f5e59] hover:bg-[#f5f5f2] hover:text-[#171715]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 ${
                            active ? 'text-[#3D7A3E]' : 'text-[#8f8d87]'
                          }`}
                        />
                        <span>{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span
                          className={`font-mono text-[11px] font-semibold tabular-nums ${
                            active ? 'text-[#3D7A3E]' : 'text-[#b42318]'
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
          </div>

          <div className="space-y-1 border-t border-[#171715]/[0.07] pt-3">
            {/* Calm Cloud Sync Indicator */}
            <button
              type="button"
              onClick={() => {
                if (syncState === 'error') refresh(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] font-medium text-[#6b6963] transition hover:bg-[#f7f6f3]"
            >
              {syncState === 'syncing' ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#3D7A3E]" />
              ) : !isOnline || syncState === 'offline' ? (
                <CloudOff className="h-3.5 w-3.5 shrink-0 text-[#b42318]" />
              ) : syncState === 'error' ? (
                <CloudOff className="h-3.5 w-3.5 shrink-0 text-[#9a5b13]" />
              ) : (
                <Cloud className="h-3.5 w-3.5 shrink-0 text-[#3D7A3E]" />
              )}
              <span className="truncate">{syncLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenChat()}
              className="flex min-h-[40px] w-full items-center justify-between rounded-lg border border-[#3D7A3E]/25 bg-[#eef4ed] px-3 text-[13px] font-semibold text-[#3D7A3E] transition hover:bg-[#e1ede0]"
            >
              <span className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4" />
                <span>Assistant vocal</span>
              </span>
              <Mic className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSettingsSection('referral');
                setSettingsOpen(true);
              }}
              className="flex min-h-[36px] w-full items-center gap-2 rounded-lg px-3 text-[12.5px] font-medium text-[#6b6963] transition hover:bg-[#f7f6f3] hover:text-[#23221f]"
            >
              <Gift className="h-3.5 w-3.5 text-[#3D7A3E]" />
              <span>Inviter un boutiquier</span>
            </button>
            {isAmbassadorAccount && (
              <Link
                to="/mes-boutiques"
                className="flex min-h-[36px] w-full items-center gap-2 rounded-lg px-3 text-[12.5px] font-medium text-[#6b6963] transition hover:bg-[#f7f6f3] hover:text-[#23221f]"
              >
                <Award className="h-3.5 w-3.5 text-[#3D7A3E]" />
                <span>Mes boutiques</span>
              </Link>
            )}
            {isAdminAccount && (
              <>
                <Link
                  to="/admin/abonnements"
                  className="flex min-h-[36px] w-full items-center gap-2 rounded-lg px-3 text-[12.5px] font-medium text-[#6b6963] transition hover:bg-[#f7f6f3] hover:text-[#23221f]"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#3D7A3E]" />
                  <span>Admin paiements</span>
                </Link>
                <Link
                  to="/admin/ambassadeurs"
                  className="flex min-h-[36px] w-full items-center gap-2 rounded-lg px-3 text-[12.5px] font-medium text-[#6b6963] transition hover:bg-[#f7f6f3] hover:text-[#23221f]"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#3D7A3E]" />
                  <span>Admin ambassadeurs</span>
                </Link>
              </>
            )}
            <Link
              to="/installer"
              className="flex min-h-[36px] w-full items-center gap-2 rounded-lg px-3 text-[12.5px] font-medium text-[#6b6963] transition hover:bg-[#f7f6f3] hover:text-[#23221f]"
            >
              <Download className="h-3.5 w-3.5 text-[#3D7A3E]" />
              <span>Installer l&apos;app</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setSettingsSection('general');
                setSettingsOpen(true);
              }}
              className="flex min-h-[36px] w-full items-center gap-2 rounded-lg px-3 text-[12.5px] font-medium text-[#6b6963] transition hover:bg-[#f7f6f3] hover:text-[#23221f]"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Compte &amp; Paramètres</span>
            </button>
            <Link
              to="/?home=1"
              className="flex min-h-[34px] w-full items-center gap-2 rounded-lg px-3 text-[12px] font-medium text-[#9b9a97] transition hover:bg-[#f7f6f3] hover:text-[#23221f]"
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
            <div className="mx-4 mt-3 flex items-center justify-center gap-2 rounded-xl border border-[#b42318]/20 bg-[#fdf4f3] px-4 py-2 text-center text-xs font-semibold text-[#b42318] lg:mx-0 lg:mt-0 lg:mb-3">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>
                Hors ligne — ventes, dettes et stock fonctionnent. Synchro et IA au retour d&apos;Internet.
              </span>
            </div>
          )}

          {/* 30-day Transition Announcement Banner before Free AI Limit enforcement */}
          {subscription &&
            subscription.plan === 'free' &&
            isTransitionBannerVisible(subscription.freeLimitEffectiveAt).visible && (
              <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#3D7A3E]/25 bg-[#eff4ee] px-4 py-2.5 text-[12.5px] text-[#2f6030] lg:mx-0 lg:mt-0 lg:mb-3">
                <p className="min-w-0 flex-1 font-medium">
                  À partir du{' '}
                  <strong>
                    {formatFrenchShortDate(subscription.freeLimitEffectiveAt)}
                  </strong>
                  , l&apos;offre Gratuit inclura 30 saisies vocales/mois. La saisie manuelle reste illimitée et tes données ne sont jamais bloquées.
                </p>
                <Link
                  to="/tarifs"
                  className="shrink-0 whitespace-nowrap rounded-lg bg-[#3D7A3E] px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#2f6030]"
                >
                  Voir les offres
                </Link>
              </div>
            )}

          {/* PWA Install / Update Banner */}
          {(pwa.needRefresh ||
            (!pwa.isInstalled &&
              !pwa.bannerDismissed &&
              (pwa.isInstallable || pwa.isIOS))) && (
            <div className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#37352f]/10 bg-white px-4 py-2.5 lg:mx-0 lg:mt-0 lg:mb-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eef4ed] text-[#3D7A3E]">
                  {pwa.needRefresh ? (
                    <RefreshCw className="h-4 w-4" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#23221f]">
                    {pwa.needRefresh
                      ? 'Mise à jour Zando prête'
                      : 'Installer Zando sur cet appareil'}
                  </p>
                  <p className="truncate text-[11px] text-[#6b6963]">
                    {pwa.needRefresh
                      ? 'Rechargez pour profiter des dernières améliorations.'
                      : 'Accès direct sans navigateur et mode hors ligne.'}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <PWAInstallButton compact />
                {!pwa.needRefresh && (
                  <button
                    type="button"
                    onClick={pwa.dismissBanner}
                    aria-label="Masquer"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9b9a97] transition hover:bg-[#f7f6f3] hover:text-[#23221f]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Unified Workspace Header (Sticky on both Mobile & Desktop) */}
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[#171715]/[0.07] bg-white/95 px-4 py-3 backdrop-blur-md lg:z-30 lg:h-[60px] lg:border-[#171715]/[0.08] lg:bg-white/90 lg:px-7 lg:py-0">
            <div className="flex min-w-0 items-center gap-2.5">
              <BrandLogo size={32} className="lg:hidden" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSwitcherOpen(true)}
                    className="group inline-flex max-w-full items-center gap-1.5 text-left"
                    aria-label="Changer de boutique"
                  >
                    <h1 className="truncate text-[19px] font-extrabold tracking-[-0.02em] text-[#171715] lg:text-[15px] lg:font-bold">
                      {data.settings.shopName || 'Ma boutique'}
                    </h1>
                    <ChevronDown className="h-4 w-4 shrink-0 text-[#8f8d87] transition group-hover:text-[#3D7A3E] lg:hidden" />
                  </button>
                  <span className="hidden text-[#b8b6af] lg:inline">/</span>
                  <span className="hidden truncate text-[14.5px] font-medium text-[#5f5e59] lg:inline">
                    {activeTabLabel}
                  </span>
                </div>
                <p className="truncate text-[12px] font-medium text-[#5f5e59] lg:hidden">
                  {formatFrenchHeaderDate()} · {data.settings.city || 'Niamey'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <span className="hidden text-[12px] text-[#8f8d87] lg:inline">
                {formatFrenchHeaderDate()}
              </span>
              <button
                type="button"
                onClick={() => handleOpenChat({ startVoice: true })}
                className="hidden min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#171715]/10 bg-white px-3 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] lg:inline-flex"
              >
                <Mic className="h-3.5 w-3.5 text-[#3D7A3E]" />
                <span>Dicter</span>
              </button>
              <button
                type="button"
                onClick={() => setQuickSaleOpen(true)}
                className="hidden min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#3D7A3E] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[#2f6030] lg:inline-flex"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nouvelle vente</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsSection('general');
                  setSettingsOpen(true);
                }}
                aria-label="Ouvrir les paramètres"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#171715]/12 bg-white text-[#171715] transition hover:bg-[#efefeb] lg:hidden"
              >
                <Settings className="h-4.5 w-4.5" />
              </button>
            </div>
          </header>

          {/* Scrollable Content with subtle tab animation */}
          <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-[156px] pt-3.5 lg:px-7 lg:py-6 lg:pb-12">
            {selfRefNotice && (
              <div
                role="alert"
                className="mb-3.5 flex items-center justify-between gap-3 rounded-xl border border-[#b42318]/20 bg-[#fdf4f3] px-4 py-2.5 text-[13px] font-semibold text-[#b42318]"
              >
                <span>{selfRefNotice}</span>
                <button
                  type="button"
                  onClick={() => setSelfRefNotice('')}
                  aria-label="Fermer"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-[#b42318]/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {unreadActivatedReferrals.length > 0 && (
              <div
                role="status"
                className="mb-3.5 flex items-center justify-between gap-3 rounded-xl border border-[#3D7A3E]/30 bg-[#eff4ee] px-4 py-3 text-[#2f6030]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSettingsSection('referral');
                    setSettingsOpen(true);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left text-[13px] font-semibold"
                >
                  <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#3D7A3E]" />
                  <span className="truncate">
                    Bravo, {unreadActivatedReferrals[0].filleulNom} est actif.
                    +30 jours offerts !
                    {unreadActivatedReferrals.length > 1
                      ? ` (+${unreadActivatedReferrals.length - 1} autre)`
                      : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUnreadActivatedReferrals([]);
                    void supabaseSync.markReferralNotificationsSeen();
                  }}
                  aria-label="Fermer la notification"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#2f6030] hover:bg-[#3D7A3E]/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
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
                  onLoadDemoData={handleLoadDemoData}
                  onOpenReferral={() => {
                    setSettingsSection('referral');
                    setSettingsOpen(true);
                  }}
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
            </motion.div>
          </main>
        </div>

        {/* Fixed Bottom AI Chat Bar + Tab Bar (Mobile & Tablet, full width) */}
        <div className="fixed inset-x-0 bottom-0 z-30 w-full lg:hidden">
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
          subscription={subscription}
          onQuotaUpdate={handleQuotaUpdate}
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
          onSaveMultiSale={handleMultiSale}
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
          initialSection={settingsSection}
          settings={data.settings}
          user={user}
          shopCount={Math.max(1, shops.length)}
          shops={shops}
          activeShopId={activeShopId}
          subscription={subscription}
          onSelectShop={handleSelectShop}
          onClose={() => setSettingsOpen(false)}
          onSaveShopSettings={handleSaveShopSettings}
          onOpenShopSwitcher={() => setSwitcherOpen(true)}
          onExportData={handleExportData}
          onExportCsv={handleExportCsv}
          onExportPdf={handleExportPdf}
          onExportExcel={handleExportExcel}
          onResetAll={handleResetAll}
          onSignOut={isSupabaseConfigured() && user ? () => void handleSignOut() : undefined}
          onDeleteAccount={handleDeleteAccount}
          onReferralNotificationsSeen={() => setUnreadActivatedReferrals([])}
        />
      </div>
    </>
  );
}
