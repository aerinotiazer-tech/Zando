'use client';

import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { MultiSaleInput, Product } from '@/types/shop';
import { formatFCFA, formatUnitPlural } from '@/lib/shopLogic';

interface CartLine {
  id: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}

interface QuickSaleModalProps {
  open: boolean;
  products: Product[];
  customerNames: string[];
  onClose: () => void;
  onSaveMultiSale: (input: MultiSaleInput) => void;
}

type PaymentMode = 'paid' | 'credit' | 'partial';

export function QuickSaleModal({
  open,
  products,
  customerNames,
  onClose,
  onSaveMultiSale,
}: QuickSaleModalProps) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedProductId, setSelectedProductId] = useState(
    products[0]?.id ?? '__custom__'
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
      setCart([]);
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
  const activeProductName =
    selectedProductId === '__custom__'
      ? customProduct.trim()
      : selectedProductId
      ? chosenProduct?.name ?? ''
      : '';
  const numericPrice = Math.max(0, Math.round(Number(unitPrice) || 0));
  const activeLineTotal = Math.round(quantity * numericPrice);
  const activeLineValid =
    Boolean(activeProductName) && quantity > 0 && activeLineTotal > 0;

  const effectiveItems: Array<{
    productName: string;
    quantity: number;
    unitPrice: number;
  }> = [
    ...cart.map((line) => ({
      productName: line.productName,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
    })),
    ...(activeLineValid
      ? [
          {
            productName: activeProductName,
            quantity,
            unitPrice: numericPrice,
          },
        ]
      : []),
  ];

  const total = effectiveItems.reduce(
    (sum, item) => sum + Math.round(item.quantity * item.unitPrice),
    0
  );
  const numericPaidNow = Math.max(0, Math.min(total, Number(paidNow) || 0));
  const remaining = Math.max(0, total - numericPaidNow);

  const handleSelectProduct = (id: string) => {
    setSelectedProductId(id);
    const p = products.find((item) => item.id === id);
    if (p) {
      setUnitPrice(String(p.sellPrice));
      setCustomProduct('');
    } else if (id === '') {
      setUnitPrice('');
      setCustomProduct('');
    }
    setError('');
  };

  const handleAddToCart = () => {
    if (!activeProductName) {
      setError('Choisissez ou écrivez un produit à ajouter.');
      return;
    }
    if (quantity <= 0 || numericPrice <= 0) {
      setError('Indiquez une quantité et un prix unitaire valides.');
      return;
    }

    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (line) =>
          line.productName.toLowerCase() === activeProductName.toLowerCase() &&
          line.unitPrice === numericPrice
      );
      if (existingIdx !== -1) {
        return prev.map((line, idx) =>
          idx === existingIdx
            ? { ...line, quantity: line.quantity + quantity }
            : line
        );
      }
      return [
        ...prev,
        {
          id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productName: activeProductName,
          quantity,
          unitPrice: numericPrice,
        },
      ];
    });

    setSelectedProductId('');
    setCustomProduct('');
    setQuantity(1);
    setUnitPrice('');
    setError('');
  };

  const handleUpdateCartQuantity = (lineId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) =>
          line.id === lineId
            ? { ...line, quantity: line.quantity + delta }
            : line
        )
        .filter((line) => line.quantity > 0)
    );
  };

  const handleRemoveCartLine = (lineId: string) => {
    setCart((prev) => prev.filter((line) => line.id !== lineId));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (effectiveItems.length === 0 || total <= 0) {
      setError('Ajoutez au moins un produit avec un prix valide en FCFA.');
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

    onSaveMultiSale({
      items: effectiveItems,
      mode,
      paidAmount:
        mode === 'paid' ? total : mode === 'partial' ? numericPaidNow : 0,
      customerName: customerName.trim() || null,
      source: 'manual',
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
          aria-labelledby="quick-sale-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 36, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-[500px] overflow-y-auto rounded-t-xl border border-[#23221f]/10 bg-[#f7f6f3] p-5 pb-7 shadow-xl sm:rounded-xl sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2
                  id="quick-sale-title"
                  className="text-xl font-extrabold tracking-[-0.02em] text-[#23221f]"
                >
                  Nouvelle vente
                </h2>
                <p className="text-xs font-medium text-[#23221f]/60">
                  Un article ou un panier multi-articles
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

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {/* Cart Items List */}
              {cart.length > 0 && (
                <div className="rounded-xl border border-[#23221f]/10 bg-white p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#23221f]/60">
                      <ShoppingBag className="h-3.5 w-3.5 text-[#3D7A3E]" />
                      Panier ({cart.length} article{cart.length > 1 ? 's' : ''})
                    </span>
                    <span className="text-xs font-semibold text-[#3D7A3E] tabular-nums">
                      {formatFCFA(
                        cart.reduce((s, l) => s + l.quantity * l.unitPrice, 0),
                        'F'
                      )}
                    </span>
                  </div>
                  <ul className="divide-y divide-[#23221f]/[0.07]">
                    {cart.map((line) => (
                      <li
                        key={line.id}
                        className="flex items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-0.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-[#23221f]">
                            {line.productName}
                          </p>
                          <p className="text-xs text-[#23221f]/60 tabular-nums">
                            {formatFCFA(line.unitPrice, 'F')} / u ·{' '}
                            <strong className="text-[#23221f]">
                              {formatFCFA(line.quantity * line.unitPrice, 'F')}
                            </strong>
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleUpdateCartQuantity(line.id, -1)}
                            aria-label={`Diminuer ${line.productName}`}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-[#23221f]/12 bg-[#f7f6f3] text-[#23221f] hover:bg-[#efede6]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[22px] text-center text-sm font-bold text-[#23221f] tabular-nums">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateCartQuantity(line.id, 1)}
                            aria-label={`Augmenter ${line.productName}`}
                            className="flex h-8 w-8 items-center justify-center rounded-md bg-[#3D7A3E] text-white hover:bg-[#316432]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveCartLine(line.id)}
                            aria-label={`Retirer ${line.productName}`}
                            className="ml-1 flex h-8 w-8 items-center justify-center rounded-md text-[#23221f]/45 hover:bg-[#fdf4f3] hover:text-[#b42318]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Active Product Line Composer */}
              <div className="space-y-3 rounded-xl border border-[#23221f]/10 bg-white p-4">
                <div>
                  <label
                    htmlFor="qs-product"
                    className="mb-1.5 block text-xs font-semibold text-[#23221f]/70"
                  >
                    {cart.length > 0 ? 'Ajouter un autre produit' : 'Produit'}
                  </label>
                  <select
                    id="qs-product"
                    value={selectedProductId}
                    onChange={(e) => handleSelectProduct(e.target.value)}
                    className="min-h-[46px] w-full rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] px-3.5 text-sm font-semibold text-[#23221f] focus:border-[#3D7A3E] focus:bg-white focus:outline-none"
                  >
                    {cart.length > 0 && (
                      <option value="">Choisir un autre produit...</option>
                    )}
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.stock} {formatUnitPlural(p.unit, p.stock)}) —{' '}
                        {formatFCFA(p.sellPrice, 'F')}
                      </option>
                    ))}
                    <option value="__custom__">+ Autre produit...</option>
                  </select>
                  {selectedProductId === '__custom__' && (
                    <input
                      type="text"
                      placeholder="Nom du produit"
                      value={customProduct}
                      onChange={(e) => setCustomProduct(e.target.value)}
                      className="mt-2 min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-sm text-[#23221f] focus:border-[#3D7A3E] focus:outline-none"
                    />
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-[#23221f]/70">
                      Quantité
                    </span>
                    <div className="flex min-h-[46px] items-center justify-between rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] p-1">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Diminuer la quantité"
                        className="flex h-9 w-9 items-center justify-center rounded-md bg-white text-[#23221f] shadow-2xs hover:bg-[#efede6]"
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
                      htmlFor="qs-price"
                      className="mb-1.5 block text-xs font-semibold text-[#23221f]/70"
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
                      placeholder="0"
                      className="min-h-[46px] w-full rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] px-3.5 text-sm font-extrabold text-[#23221f] tabular-nums focus:border-[#3D7A3E] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#3D7A3E]/25 bg-[#eef4ed] px-3 text-xs font-bold text-[#3D7A3E] transition hover:bg-[#e1eadf]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>
                    Ajouter au panier
                    {activeLineValid ? ` (${formatFCFA(activeLineTotal, 'F')})` : ''}
                  </span>
                </button>
              </div>

              {/* Total Banner */}
              <div className="flex items-center justify-between rounded-xl border border-[#3D7A3E]/20 bg-[#eef4ed] px-4 py-3.5">
                <div>
                  <span className="block text-sm font-bold text-[#23221f]">
                    Total à encaisser
                  </span>
                  <span className="text-xs font-medium text-[#23221f]/60">
                    {effectiveItems.length} article
                    {effectiveItems.length > 1 ? 's' : ''}
                  </span>
                </div>
                <span className="text-2xl font-extrabold tracking-[-0.02em] text-[#3D7A3E] tabular-nums">
                  {formatFCFA(total, 'FCFA')}
                </span>
              </div>

              {/* Payment Mode */}
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#23221f]/70">
                  Mode de paiement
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
                      className={`min-h-[44px] rounded-lg border text-sm font-bold transition ${
                        mode === opt.id
                          ? 'border-[#3D7A3E] bg-[#3D7A3E] text-[#f6f5f1]'
                          : 'border-[#23221f]/12 bg-white text-[#23221f] hover:bg-[#efede6]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {(mode === 'credit' || mode === 'partial') && (
                <div className="space-y-3 rounded-xl border border-[#23221f]/10 bg-white p-4">
                  <div>
                    <label
                      htmlFor="qs-customer"
                      className="mb-1 block text-xs font-semibold text-[#23221f]/70"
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
                      className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] px-3.5 text-sm text-[#23221f] focus:border-[#3D7A3E] focus:bg-white focus:outline-none"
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
                        className="mb-1 block text-xs font-semibold text-[#23221f]/70"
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
                        className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] px-3.5 text-sm font-extrabold text-[#23221f] tabular-nums focus:border-[#3D7A3E] focus:bg-white focus:outline-none"
                      />
                      {numericPaidNow > 0 && (
                        <p className="mt-1.5 text-xs font-bold text-[#9a5b13] tabular-nums">
                          Reste en dette : {formatFCFA(remaining, 'FCFA')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {error && (
                <p className="text-sm font-semibold text-[#b42318]" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="flex min-h-[50px] w-full items-center justify-center rounded-lg bg-[#3D7A3E] text-sm font-bold text-[#f6f5f1] transition hover:bg-[#316432] active:scale-[0.99]"
              >
                Enregistrer la vente
                {effectiveItems.length > 1
                  ? ` (${effectiveItems.length} articles)`
                  : ''}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
