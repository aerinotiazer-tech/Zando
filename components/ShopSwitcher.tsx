'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, MapPin, Phone, Plus, Store, X } from 'lucide-react';
import type { ShopSummary } from '@/types/shop';
import { NIGER_CITIES } from '@/lib/onboardingMeta';
import { getPlanLabel } from '@/lib/billingLogic';

interface ShopSwitcherProps {
  open: boolean;
  shops: ShopSummary[];
  activeShopId: string;
  onClose: () => void;
  onSelectShop: (shopId: string) => void;
  onCreateShop: (input: {
    name: string;
    city: string;
    phone?: string;
  }) => Promise<void> | void;
}

export function ShopSwitcher({
  open,
  shops,
  activeShopId,
  onClose,
  onSelectShop,
  onCreateShop,
}: ShopSwitcherProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [city, setCity] = useState('Niamey');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setCreating(false);
      setName('');
      setCity('Niamey');
      setPhone('');
      setSubmitting(false);
      setError('');
    }
  }

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Donnez un nom à votre nouvelle boutique.');
      return;
    }
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await onCreateShop({
        name: name.trim(),
        city: city.trim() || 'Niamey',
        phone: phone.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de créer la boutique. Réessayez.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="switcher-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#171715]/35 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Mes boutiques"
          onClick={onClose}
        >
          <motion.div
            key="switcher-panel"
            initial={{ y: 20, opacity: 0, scale: 0.985 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0, scale: 0.985 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] overflow-hidden rounded-t-2xl border border-[#171715]/10 bg-white shadow-2xl sm:rounded-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#171715]/[0.08] px-5 py-4">
              <div>
                <h2 className="text-[16px] font-bold tracking-[-0.02em] text-[#171715]">
                  {creating ? 'Nouvelle boutique' : 'Mes boutiques'}
                </h2>
                <p className="text-[12px] text-[#8f8d87]">
                  {creating
                    ? 'Stock, dettes et historique séparés automatiquement.'
                    : 'Chaque point de vente garde ses propres comptes.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8f8d87] transition hover:bg-[#f5f5f2] hover:text-[#171715]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {!creating ? (
              <div className="p-4 sm:p-5">
                <div className="divide-y divide-[#171715]/[0.07] rounded-xl border border-[#171715]/10 bg-white">
                  {shops.map((shop) => {
                    const isActive = shop.id === activeShopId;
                    return (
                      <button
                        key={shop.id}
                        type="button"
                        onClick={() => {
                          onSelectShop(shop.id);
                          onClose();
                        }}
                        className={`flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition first:rounded-t-xl last:rounded-b-xl ${
                          isActive
                            ? 'bg-[#eff4ee]/80'
                            : 'hover:bg-[#fafaf8]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                              isActive
                                ? 'bg-[#3D7A3E] text-white'
                                : 'bg-[#f5f5f2] text-[#5f5e59]'
                            }`}
                          >
                            <Store className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-bold text-[#171715]">
                              {shop.name}
                            </p>
                            <p className="truncate text-[11.5px] text-[#5f5e59]">
                              {shop.city} · Offre {getPlanLabel(shop.plan || 'free')}
                            </p>
                          </div>
                        </div>
                        {isActive && (
                          <Check className="h-4 w-4 shrink-0 text-[#3D7A3E]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setCreating(true)}
                  className="mt-4 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] text-[13.5px] font-semibold text-white transition hover:bg-[#2f6030]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Ajouter une boutique</span>
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleCreate(e)} className="space-y-4 p-4 sm:p-5">
                <div>
                  <label
                    htmlFor="new-shop-name"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                  >
                    Nom de la boutique
                  </label>
                  <div className="relative">
                    <Store className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8f8d87]" />
                    <input
                      id="new-shop-name"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Ex : Boutique Wadata"
                      autoFocus
                      className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white pl-9 pr-3.5 text-base text-[#171715] placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[42px] sm:text-[14px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="new-shop-city"
                      className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                    >
                      Ville
                    </label>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8f8d87]" />
                      <input
                        id="new-shop-city"
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white pl-9 pr-3 text-base text-[#171715] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[42px] sm:text-[14px]"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="new-shop-phone"
                      className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                    >
                      Téléphone{' '}
                      <span className="font-normal text-[#8f8d87]">(optionnel)</span>
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8f8d87]" />
                      <input
                        id="new-shop-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+227..."
                        className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white pl-9 pr-3 text-base text-[#171715] placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[42px] sm:text-[14px]"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {NIGER_CITIES.slice(0, 5).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCity(c)}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                        city.trim().toLowerCase() === c.toLowerCase()
                          ? 'border-[#3D7A3E]/35 bg-[#eff4ee] text-[#2f6030]'
                          : 'border-[#171715]/10 bg-[#f7f7f4] text-[#5f5e59] hover:text-[#171715]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                {error && (
                  <p className="text-[12.5px] font-semibold text-[#b42318]" role="alert">
                    {error}
                  </p>
                )}

                <div className="flex gap-2 border-t border-[#171715]/[0.07] pt-4">
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    className="min-h-[40px] rounded-lg border border-[#171715]/12 bg-white px-4 text-[13px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2]"
                  >
                    Retour
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[40px] flex-1 rounded-lg bg-[#3D7A3E] text-[13px] font-semibold text-white transition hover:bg-[#2f6030] disabled:opacity-60"
                  >
                    {submitting ? 'Création…' : 'Créer la boutique'}
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
