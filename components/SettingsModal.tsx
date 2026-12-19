'use client';

import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Crown,
  Download,
  FileSpreadsheet,
  LogOut,
  RotateCcw,
  Store,
  X,
} from 'lucide-react';
import type { AuthUserProfile, ShopSettings } from '@/types/shop';
import { PWAInstallButton } from './PWAInstallButton';
import { ConfirmDialog } from './ConfirmDialog';

interface SettingsModalProps {
  open: boolean;
  settings: ShopSettings;
  user: AuthUserProfile | null;
  shopCount: number;
  onClose: () => void;
  onSaveShopSettings: (patch: {
    shopName: string;
    city: string;
    phone?: string;
  }) => void;
  onOpenShopSwitcher: () => void;
  onExportData: () => void;
  onExportCsv: () => void;
  onResetAll: () => void;
  onSignOut?: () => void;
}

export function SettingsModal({
  open,
  settings,
  user,
  shopCount,
  onClose,
  onSaveShopSettings,
  onOpenShopSwitcher,
  onExportData,
  onExportCsv,
  onResetAll,
  onSignOut,
}: SettingsModalProps) {
  const [nameInput, setNameInput] = useState(settings.shopName);
  const [cityInput, setCityInput] = useState(settings.city || 'Niamey');
  const [phoneInput, setPhoneInput] = useState(settings.phone || '');
  const [savedMsg, setSavedMsg] = useState('');
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [prevKey, setPrevKey] = useState(
    `${open}-${settings.shopName}-${settings.city || ''}`
  );

  const currentKey = `${open}-${settings.shopName}-${settings.city || ''}`;
  if (currentKey !== prevKey) {
    setPrevKey(currentKey);
    if (open) {
      setNameInput(settings.shopName);
      setCityInput(settings.city || 'Niamey');
      setPhoneInput(settings.phone || '');
      setSavedMsg('');
    }
  }

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    onSaveShopSettings({
      shopName: trimmed,
      city: cityInput.trim() || 'Niamey',
      phone: phoneInput.trim() || undefined,
    });
    setSavedMsg('Modifications enregistrées\u00A0!');
    setTimeout(() => setSavedMsg(''), 2000);
  };

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
            onClick={onClose}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90vh] w-full max-w-[480px] overflow-y-auto rounded-t-2xl border border-[#171614]/10 bg-[#faf8f5] p-6 pb-8 shadow-xl sm:rounded-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2
                    id="settings-title"
                    className="text-xl font-extrabold tracking-[-0.02em] text-[#171614]"
                  >
                    Compte &amp; Paramètres
                  </h2>
                  {user && (
                    <p className="text-xs font-medium text-[#5c5953]">
                      {user.email}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fermer les paramètres"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#171614]/10 bg-white text-[#171614] transition hover:bg-[#f2efe9]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Plan Card */}
              <div className="bia-card bia-card-chartreuse mt-4 flex items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-[#1b4d32]">
                    <Crown className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#171614]">
                      Plan {settings.plan === 'pro' ? 'Pro' : 'Gratuit'}
                    </p>
                    <p className="text-xs font-medium text-[#5c5953]">
                      {shopCount} boutique{shopCount > 1 ? 's' : ''} · dictée vocale &amp; exports
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShopSwitcher();
                  }}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-[#1b4d32]/20 bg-white px-3 text-xs font-semibold text-[#1b4d32] transition hover:bg-[#f7faf6]"
                >
                  <Store className="h-3.5 w-3.5" />
                  <span>Boutiques</span>
                </button>
              </div>

              <form
                onSubmit={handleSave}
                className="bia-card mt-4 space-y-3 bg-white p-4"
              >
                <p className="text-sm font-bold text-[#171614]">
                  Informations de la boutique
                </p>
                <div>
                  <label
                    htmlFor="settings-shop-name"
                    className="mb-1 block text-xs font-semibold text-[#5c5953]"
                  >
                    Nom
                  </label>
                  <input
                    id="settings-shop-name"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-[#171614]/15 px-3.5 text-sm text-[#171614] focus:border-[#171614] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="settings-shop-city"
                      className="mb-1 block text-xs font-semibold text-[#5c5953]"
                    >
                      Ville
                    </label>
                    <input
                      id="settings-shop-city"
                      type="text"
                      value={cityInput}
                      onChange={(e) => setCityInput(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-[#171614]/15 px-3.5 text-sm text-[#171614] focus:border-[#171614] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="settings-shop-phone"
                      className="mb-1 block text-xs font-semibold text-[#5c5953]"
                    >
                      Téléphone
                    </label>
                    <input
                      id="settings-shop-phone"
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="+227..."
                      className="min-h-[44px] w-full rounded-lg border border-[#171614]/15 px-3.5 text-sm text-[#171614] focus:border-[#171614] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] w-full rounded-lg bg-[#171614] text-sm font-semibold text-[#faf8f5] transition hover:bg-black"
                >
                  Enregistrer
                </button>
                {savedMsg && (
                  <p className="text-center text-sm font-semibold text-[#1b4d32]">
                    {savedMsg}
                  </p>
                )}
              </form>

              <div className="mt-4 space-y-2.5">
                <PWAInstallButton />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onExportCsv}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#171614]/12 bg-white px-3 text-sm font-semibold text-[#171614] transition hover:bg-[#f2efe9]"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-[#1b4d32]" />
                    <span>Ventes CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={onExportData}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#171614]/12 bg-white px-3 text-sm font-semibold text-[#171614] transition hover:bg-[#f2efe9]"
                  >
                    <Download className="h-4 w-4 text-[#1b4d32]" />
                    <span>Sauvegarde JSON</span>
                  </button>
                </div>

                {user && onSignOut && (
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      onClose();
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#171614]/12 bg-white px-5 text-sm font-semibold text-[#171614] transition hover:bg-[#f2efe9]"
                  >
                    <LogOut className="h-4 w-4 text-[#5c5953]" />
                    <span>Se déconnecter</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowResetConfirm(true)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#b42318]/18 bg-[#fdf4f3] px-5 text-sm font-semibold text-[#b42318] transition hover:bg-[#fae7e5]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Tout effacer</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={showResetConfirm}
        title="Effacer toutes les données ?"
        description="Toutes vos boutiques, ventes, dettes et produits enregistrés sur cet appareil seront supprimés."
        confirmLabel="Oui, effacer"
        danger
        onCancel={() => setShowResetConfirm(false)}
        onConfirm={() => {
          setShowResetConfirm(false);
          onResetAll();
          onClose();
        }}
      />
    </>
  );
}
