'use client';

import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Minus, Plus, X } from 'lucide-react';
import type { Product } from '@/types/shop';
import { formatFCFA, formatUnitPlural } from '@/lib/shopLogic';

interface QuickSaleModalProps {
  open: boolean;
  products: Product[];
  customerNames: string[];
  onClose: () => void;
  onSaveSale: (input: {
    productName: string;
    quantity: number;
    unitPrice: number;
    total: number;
    paidAmount?: number;
    customerName?: string | null;
    paid: boolean;
  }) => void;
}

type PaymentMode = 'paid' | 'credit' | 'partial';

export function QuickSaleModal({
  open,
  products,
  customerNames,
  onClose,
  onSaveSale,
}: QuickSaleModalProps) {
  const [selectedProductId, setSelectedProductId] = useState(
    products[0]?.id ?? ''
  );
  const [customProduct, setCustomProduct] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState(
    products[0] ? String(products[0].sellPrice) : ''
  );
  const [mode, setMode] = useState<PaymentMode>('paid');
  const [customerName, setCustomerName] = useState('');
  const [paidNow, setPaidNow] = useState('');
  const [error, setError] = useState('');

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      const first = products[0];
      setSelectedProductId(first?.id ?? '__custom__');
      setCustomProduct('');
      setQuantity(1);
      setUnitPrice(first ? String(first.sellPrice) : '');
      setMode('paid');
      setCustomerName('');
      setPaidNow('');
      setError('');
    }
  }

  const chosenProduct = products.find((p) => p.id === selectedProductId);
  const numericPrice = Math.max(0, Number(unitPrice) || 0);
  const total = Math.round(quantity * numericPrice);
  const numericPaidNow = Math.max(0, Math.min(total, Number(paidNow) || 0));
  const remaining = Math.max(0, total - numericPaidNow);

  const handleSelectProduct = (id: string) => {
    setSelectedProductId(id);
    const p = products.find((item) => item.id === id);
    if (p) {
      setUnitPrice(String(p.sellPrice));
      setCustomProduct('');
    }
    setError('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const productName =
      selectedProductId === '__custom__'
        ? customProduct.trim()
        : chosenProduct?.name ?? '';

    if (!productName) {
      setError('Choisissez ou écrivez un produit.');
      return;
    }
    if (total <= 0) {
      setError('Indiquez un prix valide en FCFA.');
      return;
    }
    if ((mode === 'credit' || mode === 'partial') && !customerName.trim()) {
      setError('Indiquez le nom du client pour le crédit.');
      return;
    }
    if (mode === 'partial' && (numericPaidNow <= 0 || numericPaidNow >= total)) {
      setError('Entrez un acompte entre 1 F et le montant total.');
      return;
    }

    onSaveSale({
      productName,
      quantity,
      unitPrice: numericPrice,
      total,
      paidAmount: mode === 'paid' ? total : mode === 'partial' ? numericPaidNow : 0,
      customerName: customerName.trim() || null,
      paid: mode === 'paid',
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
          aria-labelledby="quick-sale-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-[480px] overflow-y-auto rounded-t-[26px] border border-white/90 bg-[#f0f0f0] p-5 pb-7 shadow-xl sm:rounded-[26px]"
          >
            <div className="flex items-center justify-between">
              <h2
                id="quick-sale-title"
                className="text-xl font-extrabold text-[#141414]"
              >
                Vente rapide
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

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="qs-product"
                  className="mb-1.5 block text-sm font-bold text-[#141414]/80"
                >
                  Produit
                </label>
                <select
                  id="qs-product"
                  value={selectedProductId}
                  onChange={(e) => handleSelectProduct(e.target.value)}
                  className="min-h-[50px] w-full rounded-full border border-white bg-white px-4 text-base font-bold text-[#141414] focus:border-[#3d7a3e] focus:outline-none"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.stock} {formatUnitPlural(p.unit, p.stock)}) — {formatFCFA(p.sellPrice, 'F')}
                    </option>
                  ))}
                  <option value="__custom__">Autre produit...</option>
                </select>
                {selectedProductId === '__custom__' && (
                  <input
                    type="text"
                    placeholder="Nom du produit"
                    value={customProduct}
                    onChange={(e) => setCustomProduct(e.target.value)}
                    className="mt-2 min-h-[48px] w-full rounded-full border border-white bg-white px-4 text-base focus:border-[#3d7a3e] focus:outline-none"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="mb-1.5 block text-sm font-bold text-[#141414]/80">
                    Quantité
                  </span>
                  <div className="flex min-h-[50px] items-center justify-between rounded-full bg-white p-1">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Diminuer la quantité"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f0f0f0] text-[#141414]"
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
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-[#3d7a3e] text-white"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="qs-price"
                    className="mb-1.5 block text-sm font-bold text-[#141414]/80"
                  >
                    Prix unitaire (F)
                  </label>
                  <input
                    id="qs-price"
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className="min-h-[50px] w-full rounded-full border border-white bg-white px-4 text-base font-extrabold tabular-nums focus:border-[#3d7a3e] focus:outline-none"
                  />
                </div>
              </div>

              <div className="bia-card bia-card-chartreuse flex items-center justify-between px-5 py-3.5">
                <span className="text-base font-bold text-[#141414]/80">Total</span>
                <span className="bia-num text-2xl text-[#141414]">
                  {formatFCFA(total, 'FCFA')}
                </span>
              </div>

              <div>
                <span className="mb-1.5 block text-sm font-bold text-[#141414]/80">
                  Paiement
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'paid', label: 'Payé' },
                      { id: 'partial', label: 'Partiel' },
                      { id: 'credit', label: 'Crédit' },
                    ] as Array<{ id: PaymentMode; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setMode(opt.id);
                        setError('');
                      }}
                      className={`min-h-[48px] rounded-full text-sm font-extrabold transition ${
                        mode === opt.id
                          ? 'bg-[#3d7a3e] text-white shadow-sm'
                          : 'bg-white text-[#141414]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {(mode === 'credit' || mode === 'partial') && (
                <div className="space-y-3 rounded-2xl bg-white/80 p-3.5">
                  <div>
                    <label
                      htmlFor="qs-customer"
                      className="mb-1 block text-sm font-bold text-[#141414]/80"
                    >
                      Nom du client
                    </label>
                    <input
                      id="qs-customer"
                      type="text"
                      list="qs-customer-list"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Ex : Moussa"
                      className="min-h-[48px] w-full rounded-full border border-[#141414]/15 bg-white px-4 text-base focus:border-[#3d7a3e] focus:outline-none"
                    />
                    <datalist id="qs-customer-list">
                      {customerNames.map((n) => (
                        <option key={n} value={n} />
                      ))}
                    </datalist>
                  </div>

                  {mode === 'partial' && (
                    <div>
                      <label
                        htmlFor="qs-paid-now"
                        className="mb-1 block text-sm font-bold text-[#141414]/80"
                      >
                        Montant versé maintenant (FCFA)
                      </label>
                      <input
                        id="qs-paid-now"
                        type="number"
                        min={1}
                        max={Math.max(1, total - 1)}
                        inputMode="numeric"
                        value={paidNow}
                        onChange={(e) => setPaidNow(e.target.value)}
                        placeholder={String(Math.round(total / 2))}
                        className="min-h-[48px] w-full rounded-full border border-[#141414]/15 bg-white px-4 text-base font-extrabold tabular-nums focus:border-[#3d7a3e] focus:outline-none"
                      />
                      {numericPaidNow > 0 && (
                        <p className="mt-1.5 px-2 text-sm font-bold text-[#9c3667]">
                          Reste en dette : {formatFCFA(remaining, 'FCFA')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {error && (
                <p className="px-2 text-sm font-bold text-[#b93815]" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="flex min-h-[54px] w-full items-center justify-center rounded-full bg-[#3d7a3e] text-base font-extrabold text-white shadow-sm transition active:scale-[0.98]"
              >
                Enregistrer la vente
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
