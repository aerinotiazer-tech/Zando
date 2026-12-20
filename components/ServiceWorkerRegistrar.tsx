import { useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';
import {
  markPWANeedRefresh,
  markPWAOfflineReady,
  setPWAUpdateHandler,
} from '@/hooks/usePWAInstall';

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    if (!import.meta.env.PROD) {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          registrations.forEach((registration) => {
            void registration.unregister();
          });
        })
        .catch(() => undefined);

      if ('caches' in window) {
        caches
          .keys()
          .then((keys) => {
            keys
              .filter(
                (key) =>
                  key.startsWith('boutiqueia-shell-') ||
                  key.startsWith('zando-shell-') ||
                  key.startsWith('workbox-')
              )
              .forEach((key) => {
                void caches.delete(key);
              });
          })
          .catch(() => undefined);
      }
      return;
    }

    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;
    const onControllerChange = () => {
      if (!hadController || reloading) return;
      reloading = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      onControllerChange
    );

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        markPWANeedRefresh(true);
      },
      onOfflineReady() {
        markPWAOfflineReady(true);
      },
      onRegisteredSW(_swUrl, registration) {
        setPWAUpdateHandler(updateSW, registration);
        if (registration) {
          void registration.update().catch(() => undefined);
        }
      },
    });

    setPWAUpdateHandler(updateSW);

    return () => {
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        onControllerChange
      );
    };
  }, []);

  return null;
}
