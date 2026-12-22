'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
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
  const submittingRef = useRef(false);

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
  const numericPaidNow = Math.max(0, Math.min(total, Math.round(Number(paidNow) || 0)));
  const remaining = Math.max(0, total - numericPaidNow);

  // Aggregate requested quantities per product to warn clearly when stock is exceeded
  const stockWarnings: string[] = [];
  const requestedByProduct = new Map<string, number>();
  for (const item of effectiveItems) {
    const key = item.productName.trim().toLowerCase();
    requestedByProduct.set(key, (requestedByProduct.get(key) ?? 0) + item.quantity);
  }
  for (const p of products) {
    const reqQty = requestedByProduct.get(p.name.trim().toLowerCase()) ?? 0;
    if (reqQty > p.stock) {
      stockWarnings.push(
        `${p.name} : demandé ${reqQty}, stock actuel ${p.stock} ${formatUnitPlural(p.unit, p.stock)}.`
      );
    }
  }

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
    if (submittingRef.current) return;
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

    submittingRef.current = true;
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#171715]/35 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-sale-title"
          onClick={onClose}
        >
          <motion.form
            onSubmit={handleSubmit}
            initial={{ y: 24, opacity: 0, scale: 0.985 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 18, opacity: 0, scale: 0.985 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-t-2xl border border-[#171715]/10 bg-white shadow-2xl sm:rounded-2xl"
          >
            {/* Sticky Header */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#171715]/[0.08] px-5 py-4">
              <div>
                <h2
                  id="quick-sale-title"
                  className="text-[16px] font-bold tracking-[-0.02em] text-[#171715]"
                >
                  Nouvelle vente
                </h2>
                <p className="text-[12px] text-[#8f8d87]">
                  Un article ou un panier multi-articles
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

            {/* Scrollable Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* Cart Items List */}
              {cart.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-[#171715]/10 bg-[#fafaf8]">
                  <div className="flex items-center justify-between border-b border-[#171715]/[0.07] px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-[#5f5e59]">
                      <ShoppingBag className="h-3.5 w-3.5 text-[#3D7A3E]" />
                      Panier ({cart.length} article{cart.length > 1 ? 's' : ''})
                    </span>
                    <span className="text-[12.5px] font-bold text-[#3D7A3E] tabular-nums">
                      {formatFCFA(
                        cart.reduce((s, l) => s + l.quantity * l.unitPrice, 0),
                        'F'
                      )}
                    </span>
                  </div>
                  <ul className="divide-y divide-[#171715]/[0.07] bg-white">
                    {cart.map((line) => (
                      <li
                        key={line.id}
                        className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13.5px] font-semibold text-[#171715]">
                            {line.productName}
                          </p>
                          <p className="text-[11.5px] text-[#8f8d87] tabular-nums">
                            {formatFCFA(line.unitPrice, 'F')} / u ·{' '}
                            <strong className="text-[#171715]">
                              {formatFCFA(line.quantity * line.unitPrice, 'F')}
                            </strong>
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleUpdateCartQuantity(line.id, -1)}
                            aria-label={`Diminuer ${line.productName}`}
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-[#171715]/10 bg-[#fafaf8] text-[#171715] transition hover:bg-[#f0f0ec]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-[24px] text-center text-[13px] font-bold text-[#171715] tabular-nums">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateCartQuantity(line.id, 1)}
                            aria-label={`Augmenter ${line.productName}`}
                            className="flex h-7 w-7 items-center justify-center rounded-md bg-[#3D7A3E] text-white transition hover:bg-[#2f6030]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveCartLine(line.id)}
                            aria-label={`Retirer ${line.productName}`}
                            className="ml-1 flex h-7 w-7 items-center justify-center rounded-md text-[#8f8d87] transition hover:bg-[#fef3f2] hover:text-[#b42318]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Active Product Line Composer */}
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="qs-product"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                  >
                    {cart.length > 0 ? 'Ajouter un autre produit' : 'Produit'}
                  </label>
                  <select
                    id="qs-product"
                    value={selectedProductId}
                    onChange={(e) => handleSelectProduct(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3.5 text-base font-medium text-[#171715] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[42px] sm:text-[14px]"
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
                      className="mt-2 min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3.5 text-base text-[#171715] placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[42px] sm:text-[14px]"
                    />
                  )}
                </div>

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
                      htmlFor="qs-price"
                      className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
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
                      className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3.5 text-base font-bold text-[#171715] tabular-nums placeholder:font-normal placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[42px] sm:text-[14px]"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#3D7A3E]/25 bg-[#eff4ee] px-3 text-[12.5px] font-semibold text-[#2f6030] transition hover:bg-[#e3ece2]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>
                    Ajouter au panier
                    {activeLineValid ? ` (${formatFCFA(activeLineTotal, 'F')})` : ''}
                  </span>
                </button>
              </div>

              {/* Payment Mode */}
              <div className="border-t border-[#171715]/[0.07] pt-4">
                <span className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]">
                  Mode de paiement
                </span>
                <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#f5f5f2] p-1">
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
                      className={`min-h-[36px] rounded-lg text-[13px] font-semibold transition ${
                        mode === opt.id
                          ? 'bg-white text-[#171715] shadow-xs ring-1 ring-[#171715]/8'
                          : 'text-[#5f5e59] hover:text-[#171715]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {(mode === 'credit' || mode === 'partial') && (
                <div className="space-y-3 rounded-xl border border-[#171715]/10 bg-[#fafaf8] p-3.5">
                  <div>
                    <label
                      htmlFor="qs-customer"
                      className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                    >
                      Nom du client
                    </label>
                    <input
                      id="qs-customer"
                      type="text"
                      list="qs-customer-list"
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Ex : Moussa"
                      className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3.5 text-base text-[#171715] placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[40px] sm:text-[14px]"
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
                        className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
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
                        onChange={(e) => {
                          setPaidNow(e.target.value);
                          if (error) setError('');
                        }}
                        placeholder={String(Math.round(total / 2))}
                        className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3.5 text-base font-bold text-[#171715] tabular-nums placeholder:font-normal placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[40px] sm:text-[14px]"
                      />
                      {numericPaidNow > 0 && (
                        <p className="mt-1.5 text-[12px] font-semibold text-[#9a5b13] tabular-nums">
                          Reste en dette : {formatFCFA(remaining, 'FCFA')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {stockWarnings.length > 0 && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-[#f59e0b]/40 bg-[#fffbeb] px-3.5 py-2.5 text-[12.5px] text-[#92400e]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#d97706]" />
                  <div className="space-y-0.5">
                    <p className="font-bold">Stock insuffisant</p>
                    {stockWarnings.map((w) => (
                      <p key={w}>{w}</p>
                    ))}
                  </div>
                </div>
              )}

              {error && (
                <p className="text-[12.5px] font-semibold text-[#b42318]" role="alert">
                  {error}
                </p>
              )}
            </div>

            {/* Sticky Footer */}
            <div className="shrink-0 space-y-3 border-t border-[#171715]/[0.08] bg-[#fafaf8] px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <div className="flex items-baseline justify-between">
                <span className="text-[12.5px] font-semibold text-[#5f5e59]">
                  Total · {effectiveItems.length} article
                  {effectiveItems.length > 1 ? 's' : ''}
                </span>
                <span className="text-[22px] font-extrabold tracking-[-0.02em] text-[#3D7A3E] tabular-nums">
                  {formatFCFA(total, 'FCFA')}
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] rounded-lg border border-[#171715]/12 bg-white px-4 text-[13px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-lg bg-[#3D7A3E] px-4 text-[13.5px] font-semibold text-white transition hover:bg-[#2f6030]"
                >
                  Enregistrer la vente
                  {effectiveItems.length > 1
                    ? ` (${effectiveItems.length})`
                    : ''}
                </button>
              </div>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
