'use client';

import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#3d7a3e] font-bold text-white transition active:scale-[0.98] ${
          compact ? 'px-4 text-sm' : 'w-full px-5 text-base'
        }`}
      >
        <Download className="h-5 w-5 shrink-0" />
        <span>Installer sur le téléphone</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#3d7a3e] font-bold text-white transition active:scale-[0.98] ${
            compact ? 'px-4 text-sm' : 'w-full px-5 text-base'
          }`}
        >
          <Share className="h-5 w-5 shrink-0" />
          <span>Ajouter à l&apos;écran d&apos;accueil</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="bia-card w-full max-w-[360px] bg-white p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg font-extrabold text-[#141414]">
                  Installer Zando
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fermer"
                  className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-base text-[#141414]/80">
                <li>
                  1. Appuyez sur le bouton <strong>Partager</strong> en bas de Safari.
                </li>
                <li>
                  2. Choisissez <strong>Sur l&apos;écran d&apos;accueil</strong>.
                </li>
                <li>
                  3. Appuyez sur <strong>Ajouter</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#3d7a3e] text-base font-bold text-white"
              >
                Compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
