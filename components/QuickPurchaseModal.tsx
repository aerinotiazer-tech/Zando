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
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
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
            className="w-full max-w-[440px] rounded-t-[26px] border border-white/90 bg-[#f0f0f0] p-5 pb-7 shadow-xl sm:rounded-[26px]"
          >
            <div className="flex items-center justify-between">
              <h2
                id="purchase-modal-title"
                className="text-xl font-extrabold text-[#141414]"
              >
                Approvisionner le stock
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#141414]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="qp-product"
                  className="mb-1 block text-sm font-bold text-[#141414]/80"
                >
                  Produit
                </label>
                <select
                  id="qp-product"
                  value={selectedProductId}
                  onChange={(e) => handleProductChange(e.target.value)}
                  className="min-h-[48px] w-full rounded-full border border-white bg-white px-4 text-base font-bold text-[#141414] focus:border-[#3d7a3e] focus:outline-none"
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
                    className="mb-1 block text-sm font-bold text-[#141414]/80"
                  >
                    Nom du nouveau produit
                  </label>
                  <input
                    id="qp-custom"
                    type="text"
                    value={customProduct}
                    onChange={(e) => setCustomProduct(e.target.value)}
                    placeholder="Ex : Farine, Biscuit..."
                    className="min-h-[48px] w-full rounded-full border border-white bg-white px-4 text-base focus:border-[#3d7a3e] focus:outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="mb-1 block text-sm font-bold text-[#141414]/80">
                    Quantité
                  </span>
                  <div className="flex min-h-[48px] items-center justify-between rounded-full border border-white bg-white px-1.5">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Diminuer la quantité"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f0f0f0] text-[#141414]"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="bia-num text-lg text-[#141414]">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => q + 1)}
                      aria-label="Augmenter la quantité"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e2ebc9] text-[#3d7a3e]"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="qp-price"
                    className="mb-1 block text-sm font-bold text-[#141414]/80"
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
                    className="min-h-[48px] w-full rounded-full border border-white bg-white px-4 text-base font-extrabold tabular-nums focus:border-[#3d7a3e] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-[#f9f1e8] px-4 py-3">
                <span className="text-sm font-bold text-[#141414]/75">
                  Coût total stock
                </span>
                <span className="bia-num text-xl text-[#8a5c16]">
                  {formatFCFA(total, 'FCFA')}
                </span>
              </div>

              {error && (
                <p className="px-2 text-sm font-bold text-[#b93815]" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#3d7a3e] text-base font-extrabold text-white active:scale-[0.98]"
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
