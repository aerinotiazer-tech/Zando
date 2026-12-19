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
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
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
            className="w-full max-w-[440px] rounded-t-[26px] border border-white/90 bg-[#f0f0f0] p-5 pb-7 shadow-xl sm:rounded-[26px]"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-extrabold text-[#141414]">
                  Mes boutiques
                </h2>
                <p className="text-xs font-semibold text-[#141414]/60">
                  Chaque boutique a son stock, ses dettes et son chat
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#141414]"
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
                      className={`bia-card flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition ${
                        isActive ? 'bia-card-chartreuse' : 'bg-white hover:bg-white/90'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/90 text-[#3d7a3e]">
                          <Store className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-base font-extrabold text-[#141414]">
                            {shop.name}
                          </p>
                          <p className="truncate text-xs font-semibold text-[#141414]/60">
                            {shop.city} · Plan {shop.plan === 'pro' ? 'Pro' : 'Gratuit'}
                          </p>
                        </div>
                      </div>
                      {isActive && (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#3d7a3e] text-white">
                          <Check className="h-4 w-4" />
                        </span>
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setCreating(true)}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#3d7a3e] text-sm font-extrabold text-white shadow-sm transition active:scale-[0.98]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Ajouter une boutique</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreate} className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="new-shop-name"
                    className="mb-1 block text-sm font-bold text-[#141414]/80"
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
                    className="min-h-[48px] w-full rounded-full border border-white bg-white px-4 text-base focus:border-[#3d7a3e] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="new-shop-city"
                      className="mb-1 block text-sm font-bold text-[#141414]/80"
                    >
                      Ville
                    </label>
                    <input
                      id="new-shop-city"
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="min-h-[48px] w-full rounded-full border border-white bg-white px-4 text-base focus:border-[#3d7a3e] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-shop-phone"
                      className="mb-1 block text-sm font-bold text-[#141414]/80"
                    >
                      Téléphone
                    </label>
                    <input
                      id="new-shop-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+227..."
                      className="min-h-[48px] w-full rounded-full border border-white bg-white px-4 text-base focus:border-[#3d7a3e] focus:outline-none"
                    />
                  </div>
                </div>
                {error && (
                  <p className="px-2 text-sm font-bold text-[#b93815]" role="alert">
                    {error}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    className="min-h-[48px] rounded-full bg-white px-5 text-sm font-bold text-[#141414]"
                  >
                    Retour
                  </button>
                  <button
                    type="submit"
                    className="min-h-[48px] flex-1 rounded-full bg-[#3d7a3e] text-sm font-extrabold text-white"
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
