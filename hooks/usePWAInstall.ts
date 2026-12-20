'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAExternalState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  acceptedInstall: boolean;
  needRefresh: boolean;
  offlineReady: boolean;
  checkingUpdate: boolean;
  bannerDismissed: boolean;
}

const state: PWAExternalState = {
  deferredPrompt: null,
  acceptedInstall: false,
  needRefresh: false,
  offlineReady: false,
  checkingUpdate: false,
  bannerDismissed: false,
};

let updateSwAction: ((reloadPage?: boolean) => Promise<void>) | null = null;
let registrationRef: ServiceWorkerRegistration | null = null;
let listenersAttached = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

const BANNER_DATE_KEY = 'zando_pwa_banner_last_shown_date';

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function attachGlobalListeners() {
  if (typeof window === 'undefined' || listenersAttached) return;
  listenersAttached = true;

  try {
    state.bannerDismissed =
      window.localStorage.getItem(BANNER_DATE_KEY) === getTodayDateKey();
  } catch {
    state.bannerDismissed = false;
  }

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    state.deferredPrompt = e as BeforeInstallPromptEvent;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    state.acceptedInstall = true;
    state.deferredPrompt = null;
    emit();
  });
}

export function setPWAUpdateHandler(
  handler: ((reloadPage?: boolean) => Promise<void>) | null,
  registration?: ServiceWorkerRegistration
) {
  updateSwAction = handler;
  if (registration) {
    registrationRef = registration;
  }
}

export function markPWANeedRefresh(value: boolean) {
  state.needRefresh = value;
  emit();
}

export function markPWAOfflineReady(value: boolean) {
  state.offlineReady = value;
  emit();
}

function subscribe(listener: () => void) {
  attachGlobalListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let cachedSnapshot = { ...state };
function getSnapshot() {
  if (
    cachedSnapshot.deferredPrompt !== state.deferredPrompt ||
    cachedSnapshot.acceptedInstall !== state.acceptedInstall ||
    cachedSnapshot.needRefresh !== state.needRefresh ||
    cachedSnapshot.offlineReady !== state.offlineReady ||
    cachedSnapshot.checkingUpdate !== state.checkingUpdate ||
    cachedSnapshot.bannerDismissed !== state.bannerDismissed
  ) {
    cachedSnapshot = { ...state };
  }
  return cachedSnapshot;
}

const noopSubscribe = () => () => undefined;

function getStandaloneSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function getIOSSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  return /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
}

export function usePWAInstall() {
  useEffect(() => {
    attachGlobalListeners();
  }, []);

  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const isStandalone = useSyncExternalStore(
    noopSubscribe,
    getStandaloneSnapshot,
    () => false
  );
  const isIOS = useSyncExternalStore(noopSubscribe, getIOSSnapshot, () => false);
  const [updateMessage, setUpdateMessage] = useState('');

  const install = async (): Promise<boolean> => {
    if (!state.deferredPrompt) return false;
    await state.deferredPrompt.prompt();
    const { outcome } = await state.deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      state.acceptedInstall = true;
      state.deferredPrompt = null;
      emit();
      return true;
    }
    return false;
  };

  const applyUpdate = async () => {
    if (updateSwAction) {
      await updateSwAction(true);
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  const checkForUpdates = async () => {
    if (state.checkingUpdate) return;
    state.checkingUpdate = true;
    setUpdateMessage('');
    emit();
    try {
      const reg =
        registrationRef ||
        (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
          ? await navigator.serviceWorker.getRegistration()
          : undefined);
      if (reg) {
        await reg.update();
        if (!state.needRefresh) {
          setUpdateMessage('Votre application est à jour.');
        }
      } else {
        setUpdateMessage('Prêt pour la mise en cache hors ligne.');
      }
    } catch {
      setUpdateMessage('Impossible de vérifier maintenant.');
    } finally {
      state.checkingUpdate = false;
      emit();
    }
  };

  const dismissBanner = () => {
    state.bannerDismissed = true;
    try {
      window.localStorage.setItem(BANNER_DATE_KEY, getTodayDateKey());
    } catch {
      // ignore
    }
    emit();
  };

  return {
    isInstallable: Boolean(snap.deferredPrompt),
    isInstalled: isStandalone || snap.acceptedInstall,
    isIOS,
    needRefresh: snap.needRefresh,
    offlineReady: snap.offlineReady,
    checkingUpdate: snap.checkingUpdate,
    bannerDismissed: snap.bannerDismissed,
    updateMessage,
    install,
    applyUpdate,
    checkForUpdates,
    dismissBanner,
  };
}
