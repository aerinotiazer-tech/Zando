'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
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
  const submittingRef = useRef(false);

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

  useEffect(() => {
    if (open) submittingRef.current = false;
  }, [open]);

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
    if (submittingRef.current) return;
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

    submittingRef.current = true;
    onSavePurchase({
      productName: resolvedName,
      quantity,
      unitPrice: numericPrice,
      total: Math.round(total),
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#171715]/35 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="purchase-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 20, opacity: 0, scale: 0.985 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0, scale: 0.985 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] overflow-hidden rounded-t-2xl border border-[#171715]/10 bg-white shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#171715]/[0.08] px-5 py-4">
              <div>
                <h2
                  id="purchase-modal-title"
                  className="text-[16px] font-bold tracking-[-0.02em] text-[#171715]"
                >
                  Approvisionner le stock
                </h2>
                <p className="text-[12px] text-[#8f8d87]">
                  Ajoute les quantités reçues et met à jour le coût d’achat.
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

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div>
                <label
                  htmlFor="qp-product"
                  className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                >
                  Produit
                </label>
                <select
                  id="qp-product"
                  value={selectedProductId}
                  onChange={(e) => handleProductChange(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3.5 text-base font-medium text-[#171715] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[42px] sm:text-[14px]"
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
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                  >
                    Nom du nouveau produit
                  </label>
                  <input
                    id="qp-custom"
                    type="text"
                    value={customProduct}
                    onChange={(e) => {
                      setCustomProduct(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Ex : Farine, Biscuit..."
                    autoFocus
                    className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3.5 text-base text-[#171715] placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[42px] sm:text-[14px]"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]">
                    Quantité
                  </span>
                  <div className="flex min-h-[42px] items-center justify-between rounded-lg border border-[#171715]/14 bg-[#fafaf8] p-1">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Diminuer la quantité"
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-[#171715]/10 bg-white text-[#171715] transition hover:bg-[#f5f5f2]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-[15px] font-bold text-[#171715] tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => q + 1)}
                      aria-label="Augmenter la quantité"
                      className="flex h-8 w-8 items-center justify-center rounded-md bg-[#3D7A3E] text-white transition hover:bg-[#2f6030]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="qp-price"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                  >
                    Prix achat (F)
                  </label>
                  <input
                    id="qp-price"
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={unitPrice}
                    onChange={(e) => {
                      setUnitPrice(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="0"
                    className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3.5 text-base font-bold text-[#171715] tabular-nums placeholder:font-normal placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[42px] sm:text-[14px]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#9a5b13]/15 bg-[#fbf6ee] px-4 py-3">
                <span className="text-[12.5px] font-semibold text-[#5f5e59]">
                  Coût total stock
                </span>
                <span className="text-[18px] font-extrabold tracking-[-0.02em] text-[#9a5b13] tabular-nums">
                  {formatFCFA(total, 'FCFA')}
                </span>
              </div>

              {error && (
                <p className="text-[12.5px] font-semibold text-[#b42318]" role="alert">
                  {error}
                </p>
              )}

              <div className="flex gap-2 border-t border-[#171715]/[0.07] pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] rounded-lg border border-[#171715]/12 bg-white px-4 text-[13px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] sm:min-h-[40px]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-lg bg-[#3D7A3E] text-[13px] font-semibold text-white transition hover:bg-[#2f6030] sm:min-h-[40px]"
                >
                  Ajouter au stock
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
