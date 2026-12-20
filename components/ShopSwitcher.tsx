'use client';

import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Plus, Store, X } from 'lucide-react';
import type { ShopSummary } from '@/types/shop';

interface ShopSwitcherProps {
  open: boolean;
  shops: ShopSummary[];
  activeShopId: string;
  onClose: () => void;
  onSelectShop: (shopId: string) => void;
  onCreateShop: (input: { name: string; city: string; phone?: string }) => void;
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
  const [error, setError] = useState('');

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setCreating(false);
      setName('');
      setCity('Niamey');
      setPhone('');
      setError('');
    }
  }

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Donnez un nom à votre nouvelle boutique.');
      return;
    }
    onCreateShop({
      name: name.trim(),
      city: city.trim() || 'Niamey',
      phone: phone.trim() || undefined,
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Mes boutiques"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 32, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 32, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] rounded-t-xl border border-[#23221f]/10 bg-[#f7f6f3] p-5 pb-7 shadow-xl sm:rounded-xl sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold tracking-[-0.02em] text-[#23221f]">
                  Mes boutiques
                </h2>
                <p className="text-xs font-medium text-[#23221f]/60">
                  Chaque boutique a son stock, ses dettes et son chat
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#23221f]/10 bg-white text-[#23221f] transition hover:bg-[#efede6]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!creating ? (
              <div className="mt-4 space-y-2.5">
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
                      className={`flex min-h-[60px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition ${
                        isActive
                          ? 'border-[#3D7A3E]/30 bg-[#eef4ed]'
                          : 'border-[#23221f]/10 bg-white hover:bg-[#faf9f6]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-[#3D7A3E] shadow-2xs">
                          <Store className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#23221f]">
                            {shop.name}
                          </p>
                          <p className="truncate text-xs font-medium text-[#23221f]/60">
                            {shop.city} · Plan {shop.plan === 'pro' ? 'Pro' : 'Gratuit'}
                          </p>
                        </div>
                      </div>
                      {isActive && (
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#3D7A3E] text-white">
                          <Check className="h-4 w-4" />
                        </span>
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setCreating(true)}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] text-sm font-bold text-[#f6f5f1] transition hover:bg-[#316432] active:scale-[0.99]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Ajouter une boutique</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreate} className="mt-4 space-y-3">
                <div className="space-y-3 rounded-xl border border-[#23221f]/10 bg-white p-4">
                  <div>
                    <label
                      htmlFor="new-shop-name"
                      className="mb-1 block text-xs font-semibold text-[#23221f]/70"
                    >
                      Nom de la boutique
                    </label>
                    <input
                      id="new-shop-name"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Ex : Boutique Wadata"
                      className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] px-3.5 text-sm text-[#23221f] focus:border-[#3D7A3E] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="new-shop-city"
                        className="mb-1 block text-xs font-semibold text-[#23221f]/70"
                      >
                        Ville
                      </label>
                      <input
                        id="new-shop-city"
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] px-3.5 text-sm text-[#23221f] focus:border-[#3D7A3E] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="new-shop-phone"
                        className="mb-1 block text-xs font-semibold text-[#23221f]/70"
                      >
                        Téléphone
                      </label>
                      <input
                        id="new-shop-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+227..."
                        className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] px-3.5 text-sm text-[#23221f] focus:border-[#3D7A3E] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
                {error && (
                  <p className="text-sm font-semibold text-[#b42318]" role="alert">
                    {error}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    className="min-h-[46px] rounded-lg border border-[#23221f]/12 bg-white px-5 text-sm font-bold text-[#23221f] hover:bg-[#efede6]"
                  >
                    Retour
                  </button>
                  <button
                    type="submit"
                    className="min-h-[46px] flex-1 rounded-lg bg-[#3D7A3E] text-sm font-bold text-[#f6f5f1] hover:bg-[#316432]"
                  >
                    Créer la boutique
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
