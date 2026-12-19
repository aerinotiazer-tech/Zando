import { useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';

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

    registerSW({
      immediate: true,
    });
  }, []);

  return null;
}
