'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  RefreshCw,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    needRefresh,
    offlineReady,
    checkingUpdate,
    updateMessage,
    install,
    applyUpdate,
    checkForUpdates,
  } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (compact) {
    if (needRefresh) {
      return (
        <button
          type="button"
          onClick={() => void applyUpdate()}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#3D7A3E] px-3.5 text-[13px] font-semibold text-[#f6f5f1] transition hover:bg-[#316432]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Mettre à jour</span>
        </button>
      );
    }

    if (isInstalled) return null;

    if (isInstallable) {
      return (
        <button
          type="button"
          onClick={() => void install()}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#3D7A3E] px-3.5 text-[13px] font-semibold text-white transition hover:bg-[#316432]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Installer Zando</span>
        </button>
      );
    }

    if (isIOS) {
      return (
        <>
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#3D7A3E] px-3.5 text-[13px] font-semibold text-white transition hover:bg-[#316432]"
          >
            <Share className="h-3.5 w-3.5" />
            <span>Installer Zando</span>
          </button>
          {showIOSGuide && (
            <IOSGuideModal onClose={() => setShowIOSGuide(false)} />
          )}
        </>
      );
    }

    return null;
  }

  return (
    <>
      <div className="rounded-xl border border-[#23221f]/10 bg-white p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#eef4ed] text-[#3D7A3E]">
              {isInstalled ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <Smartphone className="h-5 w-5" />
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-[#23221f]">
                {isInstalled
                  ? 'Application installée'
                  : 'Application mobile (PWA)'}
              </p>
              <p className="mt-0.5 text-xs text-[#5c5953]">
                {needRefresh
                  ? 'Une nouvelle version est prête.'
                  : isInstalled || offlineReady
                  ? 'Accès rapide et mode hors ligne actifs.'
                  : 'Installez Zando sur l’écran d’accueil pour l’utiliser sans réseau.'}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {needRefresh && (
            <button
              type="button"
              onClick={() => void applyUpdate()}
              className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] px-4 text-sm font-semibold text-[#f6f5f1] transition hover:bg-[#316432]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Installer la mise à jour</span>
            </button>
          )}

          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => void install()}
              className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] px-4 text-sm font-semibold text-[#f6f5f1] transition hover:bg-[#316432]"
            >
              <Download className="h-4 w-4" />
              <span>Installer sur l&apos;appareil</span>
            </button>
          )}

          {!isInstalled && isIOS && !isInstallable && (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] px-4 text-sm font-semibold text-[#f6f5f1] transition hover:bg-[#316432]"
            >
              <Share className="h-4 w-4" />
              <span>Ajouter à l&apos;écran d&apos;accueil</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void checkForUpdates()}
            disabled={checkingUpdate}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#23221f]/12 bg-[#f7f6f3] px-3.5 text-xs font-semibold text-[#23221f] transition hover:bg-[#f2efe9] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`}
            />
            <span>
              {checkingUpdate ? 'Vérification...' : 'Vérifier les mises à jour'}
            </span>
          </button>
        </div>

        {updateMessage && (
          <p className="mt-2 text-xs font-medium text-[#3D7A3E]">
            {updateMessage}
          </p>
        )}
      </div>

      {showIOSGuide && (
        <IOSGuideModal onClose={() => setShowIOSGuide(false)} />
      )}
    </>
  );
}

function IOSGuideModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[380px] rounded-xl border border-[#23221f]/10 bg-[#f7f6f3] p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-lg font-extrabold tracking-[-0.02em] text-[#23221f]">
            Installer Zando sur iPhone
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#23221f]/10 bg-white text-[#23221f] hover:bg-[#f2efe9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <ol className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#23221f]/80">
          <li>
            1. Touche <strong>Partager</strong> en bas de Safari.
          </li>
          <li>
            2. Puis choisis <strong>Sur l&apos;écran d&apos;accueil</strong>.
          </li>
          <li>
            3. Appuie sur <strong>Ajouter</strong>.
          </li>
        </ol>
        <button
          type="button"
          onClick={onClose}
          className="mt-5 flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#23221f] text-sm font-semibold text-[#f7f6f3] transition hover:bg-black"
        >
          Compris
        </button>
      </div>
    </div>
  );
}
