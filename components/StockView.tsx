'use client';

import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Product } from '@/types/shop';
import {
  formatFCFA,
  formatUnitPlural,
  isLowStock,
  normalizeText,
  sortProductsByLowestStock,
} from '@/lib/shopLogic';
import { ConfirmDialog } from './ConfirmDialog';

interface StockViewProps {
  products: Product[];
  onAddProduct: (input: Omit<Product, 'id' | 'updatedAt'>) => void;
  onUpdateProduct: (id: string, patch: Partial<Omit<Product, 'id'>>) => void;
  onDeleteProduct: (id: string) => void;
}

export function StockView({
  products,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
}: StockViewProps) {
  const [search, setSearch] = useState('');
  const [onlyLow, setOnlyLow] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const [name, setName] = useState('');
  const [unit, setUnit] = useState('unité');
  const [stock, setStock] = useState('0');
  const [buyPrice, setBuyPrice] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [alertThreshold, setAlertThreshold] = useState('5');
  const [formError, setFormError] = useState('');

  const lowCount = products.filter((p) => isLowStock(p)).length;
  const sorted = sortProductsByLowestStock(products);
  const filtered = sorted.filter((p) => {
    if (onlyLow && !isLowStock(p)) return false;
    if (
      search.trim() &&
      !normalizeText(p.name).includes(normalizeText(search))
    ) {
      return false;
    }
    return true;
  });

  const openNewForm = () => {
    setEditingId(null);
    setName('');
    setUnit('sac');
    setStock('0');
    setBuyPrice('');
    setSellPrice('');
    setAlertThreshold('5');
    setFormError('');
    setShowForm(true);
  };

  const openEditForm = (p: Product) => {
    setEditingId(p.id);
    setName(p.name);
    setUnit(p.unit);
    setStock(String(p.stock));
    setBuyPrice(String(p.buyPrice));
    setSellPrice(String(p.sellPrice));
    setAlertThreshold(String(p.alertThreshold));
    setFormError('');
    setShowForm(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Indiquez le nom du produit.');
      return;
    }
    const payload = {
      name: name.trim(),
      unit: unit.trim() || 'unité',
      stock: Math.max(0, Number(stock) || 0),
      buyPrice: Math.max(0, Number(buyPrice) || 0),
      sellPrice: Math.max(0, Number(sellPrice) || 0),
      alertThreshold: Math.max(0, Number(alertThreshold) || 0),
    };
    if (editingId) {
      onUpdateProduct(editingId, payload);
    } else {
      onAddProduct(payload);
    }
    setShowForm(false);
    setEditingId(null);
  };

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-[#23221f]/10 bg-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-extrabold tracking-[-0.02em] text-[#23221f]">
              Catalogue &amp; Stock ({products.length})
            </h2>
            <p
              className={`mt-1 text-[13px] font-medium ${
                lowCount > 0 ? 'text-[#b42318]' : 'text-[#23221f]/60'
              }`}
            >
              {lowCount > 0
                ? `${lowCount} produit${lowCount > 1 ? 's' : ''} sous le seuil d'alerte`
                : 'Tous vos stocks sont à niveau'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => (showForm ? setShowForm(false) : openNewForm())}
            className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg px-4 text-[13.5px] font-semibold transition ${
              showForm
                ? 'border border-[#23221f]/12 bg-[#f7f6f3] text-[#23221f] hover:bg-[#efede6]'
                : 'bg-[#3D7A3E] text-[#f6f5f1] hover:bg-[#316432]'
            }`}
          >
            {showForm ? (
              <X className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>{showForm ? 'Fermer' : 'Ajouter'}</span>
          </button>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8f8d87]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher..."
              aria-label="Chercher un produit"
              className="min-h-[44px] w-full rounded-lg border border-[#171715]/12 bg-[#f7f7f4] pl-9 pr-3 text-base text-[#171715] placeholder:text-[#8f8d87] focus:border-[#3D7A3E] focus:bg-white focus:outline-none sm:min-h-[42px] sm:text-[13.5px]"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyLow((prev) => !prev)}
            className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[12.5px] font-semibold transition sm:px-3.5 sm:text-[13.5px] ${
              onlyLow
                ? 'border-[#b42318] bg-[#b42318] text-white'
                : 'border-[#171715]/12 bg-[#f7f7f4] text-[#171715] hover:bg-[#efefeb]'
            }`}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Stock bas</span>
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="mt-4 space-y-3 rounded-xl border border-[#23221f]/10 bg-[#f7f6f3] p-4"
          >
            <h3 className="text-[15px] font-bold text-[#23221f]">
              {editingId ? 'Modifier le produit' : 'Nouveau produit'}
            </h3>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label
                  htmlFor="prd-name"
                  className="mb-1 block text-xs font-semibold text-[#5c5953]"
                >
                  Nom
                </label>
                <input
                  id="prd-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex : Riz"
                  className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-base text-[#23221f] focus:border-[#3D7A3E] focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="prd-unit"
                  className="mb-1 block text-xs font-semibold text-[#5c5953]"
                >
                  Unité
                </label>
                <input
                  id="prd-unit"
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="sac"
                  className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-base text-[#23221f] focus:border-[#3D7A3E] focus:outline-none sm:text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="prd-buy"
                  className="mb-1 block text-xs font-semibold text-[#5c5953]"
                >
                  Prix d&apos;achat (F)
                </label>
                <input
                  id="prd-buy"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={buyPrice}
                  onChange={(e) => setBuyPrice(e.target.value)}
                  placeholder="13000"
                  className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-base font-semibold tabular-nums text-[#23221f] focus:border-[#3D7A3E] focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="prd-sell"
                  className="mb-1 block text-xs font-semibold text-[#5c5953]"
                >
                  Prix de vente (F)
                </label>
                <input
                  id="prd-sell"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={sellPrice}
                  onChange={(e) => setSellPrice(e.target.value)}
                  placeholder="15000"
                  className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-base font-bold tabular-nums text-[#23221f] focus:border-[#3D7A3E] focus:outline-none sm:text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="prd-stock"
                  className="mb-1 block text-xs font-semibold text-[#5c5953]"
                >
                  Stock actuel
                </label>
                <input
                  id="prd-stock"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-base font-semibold tabular-nums text-[#23221f] focus:border-[#3D7A3E] focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="prd-alert"
                  className="mb-1 block text-xs font-semibold text-[#5c5953]"
                >
                  Seuil d&apos;alerte
                </label>
                <input
                  id="prd-alert"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={alertThreshold}
                  onChange={(e) => setAlertThreshold(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-base font-semibold tabular-nums text-[#23221f] focus:border-[#3D7A3E] focus:outline-none sm:text-sm"
                />
              </div>
            </div>

            {formError && (
              <p className="text-xs font-semibold text-[#b42318]" role="alert">
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#3D7A3E] text-sm font-semibold text-[#f6f5f1] transition hover:bg-[#316432]"
            >
              {editingId
                ? 'Enregistrer les modifications'
                : 'Ajouter le produit'}
            </button>
          </form>
        )}
      </section>

      {filtered.length === 0 ? (
        <section className="rounded-xl border border-[#23221f]/10 bg-white p-8 text-center">
          <p className="text-sm font-medium text-[#23221f]/65">
            Aucun produit trouvé.
          </p>
        </section>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((product) => {
            const low = isLowStock(product);
            return (
              <section
                key={product.id}
                className="flex flex-col justify-between rounded-xl border border-[#23221f]/10 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[16px] font-bold text-[#23221f]">
                        {product.name}
                      </h3>
                      {low && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#b42318]/20 bg-[#fdf4f3] px-2 py-0.5 text-[11.5px] font-semibold text-[#b42318]">
                          <AlertTriangle className="h-3 w-3" />
                          Stock bas
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[13px] font-medium text-[#23221f]/70 tabular-nums">
                      Achat {formatFCFA(product.buyPrice, 'F')} · Vente{' '}
                      {formatFCFA(product.sellPrice, 'F')}
                    </p>
                    <p className="text-[12px] text-[#23221f]/52">
                      Alerte à {product.alertThreshold}{' '}
                      {formatUnitPlural(product.unit, product.alertThreshold)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditForm(product)}
                      aria-label={`Modifier ${product.name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#23221f]/10 bg-[#f7f6f3] text-[#23221f] transition hover:bg-[#efede6]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(product)}
                      aria-label={`Supprimer ${product.name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#b42318]/15 bg-[#fdf4f3] text-[#b42318] transition hover:bg-[#fae7e5]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-[#23221f]/10 bg-[#f7f6f3] p-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProduct(product.id, {
                        stock: Math.max(0, product.stock - 1),
                      })
                    }
                    aria-label={`Retirer 1 ${product.unit} de ${product.name}`}
                    className="flex h-9 w-9 items-center justify-center rounded-md border border-[#23221f]/10 bg-white text-[#23221f] transition hover:bg-[#efede6]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span
                    className={`text-[15px] font-bold tabular-nums ${
                      low ? 'text-[#b42318]' : 'text-[#23221f]'
                    }`}
                  >
                    {product.stock}{' '}
                    {formatUnitPlural(product.unit, product.stock)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProduct(product.id, {
                        stock: product.stock + 1,
                      })
                    }
                    aria-label={`Ajouter 1 ${product.unit} de ${product.name}`}
                    className="flex h-9 w-9 items-center justify-center rounded-md bg-[#3D7A3E] text-white transition hover:bg-[#316432]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Supprimer ce produit ?"
        description={
          deleteTarget
            ? `Voulez-vous vraiment retirer « ${deleteTarget.name} » de votre stock ?`
            : ''
        }
        confirmLabel="Supprimer"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteProduct(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
