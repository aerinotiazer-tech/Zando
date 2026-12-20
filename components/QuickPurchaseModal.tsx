'use client';

import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Minus, Plus, X } from 'lucide-react';
import type { Product } from '@/types/shop';
import { formatFCFA, formatUnitPlural } from '@/lib/shopLogic';

interface QuickPurchaseModalProps {
  open: boolean;
  products: Product[];
  onClose: () => void;
  onSavePurchase: (input: {
    productName: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }) => void;
}

export function QuickPurchaseModal({
  open,
  products,
  onClose,
  onSavePurchase,
}: QuickPurchaseModalProps) {
  const [selectedProductId, setSelectedProductId] = useState(
    products[0]?.id ?? '__custom__'
  );
  const [customProduct, setCustomProduct] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState(
    products[0] ? String(products[0].buyPrice) : ''
  );
  const [error, setError] = useState('');

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      const first = products[0];
      setSelectedProductId(first?.id ?? '__custom__');
      setCustomProduct('');
      setQuantity(1);
      setUnitPrice(first ? String(first.buyPrice) : '');
      setError('');
    }
  }

  const selectedProduct = products.find((p) => p.id === selectedProductId);
  const numericPrice = Math.max(0, Math.round(Number(unitPrice) || 0));
  const total = numericPrice * quantity;

  const handleProductChange = (id: string) => {
    setSelectedProductId(id);
    const p = products.find((item) => item.id === id);
    if (p) {
      setUnitPrice(String(p.buyPrice));
    }
    setError('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const resolvedName =
      selectedProductId === '__custom__'
        ? customProduct.trim()
        : selectedProduct?.name ?? '';

    if (!resolvedName) {
      setError('Choisissez ou écrivez un nom de produit.');
      return;
    }
    if (quantity <= 0) {
      setError('Indiquez une quantité valide.');
      return;
    }
    if (total <= 0) {
      setError("Indiquez le prix d'achat unitaire en FCFA.");
      return;
    }

    onSavePurchase({
      productName: resolvedName,
      quantity,
      unitPrice: numericPrice,
      total,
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
          aria-labelledby="purchase-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 32, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 32, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] rounded-t-xl border border-[#23221f]/10 bg-[#f7f6f3] p-5 pb-7 shadow-xl sm:rounded-xl sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                id="purchase-modal-title"
                className="text-xl font-extrabold tracking-[-0.02em] text-[#23221f]"
              >
                Approvisionner le stock
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#23221f]/10 bg-white text-[#23221f] transition hover:bg-[#efede6]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="space-y-3 rounded-xl border border-[#23221f]/10 bg-white p-4">
                <div>
                  <label
                    htmlFor="qp-product"
                    className="mb-1 block text-xs font-semibold text-[#23221f]/70"
                  >
                    Produit
                  </label>
                  <select
                    id="qp-product"
                    value={selectedProductId}
                    onChange={(e) => handleProductChange(e.target.value)}
                    className="min-h-[46px] w-full rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] px-3.5 text-sm font-semibold text-[#23221f] focus:border-[#3D7A3E] focus:bg-white focus:outline-none"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.stock} {formatUnitPlural(p.unit, p.stock)}) — achat {formatFCFA(p.buyPrice, 'F')}
                      </option>
                    ))}
                    <option value="__custom__">+ Nouveau produit...</option>
                  </select>
                </div>

                {selectedProductId === '__custom__' && (
                  <div>
                    <label
                      htmlFor="qp-custom"
                      className="mb-1 block text-xs font-semibold text-[#23221f]/70"
                    >
                      Nom du nouveau produit
                    </label>
                    <input
                      id="qp-custom"
                      type="text"
                      value={customProduct}
                      onChange={(e) => setCustomProduct(e.target.value)}
                      placeholder="Ex : Farine, Biscuit..."
                      className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-sm text-[#23221f] focus:border-[#3D7A3E] focus:outline-none"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="mb-1 block text-xs font-semibold text-[#23221f]/70">
                      Quantité
                    </span>
                    <div className="flex min-h-[46px] items-center justify-between rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] p-1">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Diminuer la quantité"
                        className="flex h-9 w-9 items-center justify-center rounded-md bg-white text-[#23221f] hover:bg-[#efede6]"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="text-base font-extrabold text-[#23221f] tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => q + 1)}
                        aria-label="Augmenter la quantité"
                        className="flex h-9 w-9 items-center justify-center rounded-md bg-[#3D7A3E] text-white hover:bg-[#316432]"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="qp-price"
                      className="mb-1 block text-xs font-semibold text-[#23221f]/70"
                    >
                      Prix achat (F)
                    </label>
                    <input
                      id="qp-price"
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={unitPrice}
                      onChange={(e) => setUnitPrice(e.target.value)}
                      placeholder="0"
                      className="min-h-[46px] w-full rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] px-3.5 text-sm font-extrabold text-[#23221f] tabular-nums focus:border-[#3D7A3E] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#9a5b13]/20 bg-[#f9f3ea] px-4 py-3.5">
                <span className="text-sm font-bold text-[#23221f]">
                  Coût total stock
                </span>
                <span className="text-xl font-extrabold text-[#9a5b13] tabular-nums">
                  {formatFCFA(total, 'FCFA')}
                </span>
              </div>

              {error && (
                <p className="text-sm font-semibold text-[#b42318]" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="flex min-h-[50px] w-full items-center justify-center rounded-lg bg-[#3D7A3E] text-sm font-bold text-[#f6f5f1] transition hover:bg-[#316432] active:scale-[0.99]"
              >
                Ajouter au stock
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
