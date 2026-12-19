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
    if (search.trim() && !normalizeText(p.name).includes(normalizeText(search))) {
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
      <section className="bia-card bia-card-grey bia-enter p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-[#141414]">
              Stock ({products.length})
            </h2>
            <p className="text-sm font-medium text-[#141414]/65">
              {lowCount > 0
                ? `${lowCount} produit${lowCount > 1 ? 's' : ''} sous le seuil d'alerte`
                : 'Tous vos stocks sont bons'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => (showForm ? setShowForm(false) : openNewForm())}
            className="flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-full bg-[#3d7a3e] px-4 text-sm font-bold text-white shadow-sm active:scale-[0.98]"
          >
            {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            <span>{showForm ? 'Fermer' : 'Ajouter'}</span>
          </button>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#141414]/45" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Chercher un produit..."
              aria-label="Chercher un produit"
              className="min-h-[48px] w-full rounded-full border border-white bg-white/90 pl-10 pr-4 text-base text-[#141414] placeholder:text-[#141414]/45 focus:border-[#3d7a3e] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyLow((prev) => !prev)}
            className={`flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-bold transition ${
              onlyLow
                ? 'bg-[#b93815] text-white'
                : 'bg-white/90 text-[#141414]'
            }`}
          >
            <AlertTriangle className="h-4 w-4" />
            <span>Bas</span>
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="mt-4 space-y-3 rounded-2xl bg-white/90 p-4"
          >
            <h3 className="text-base font-extrabold text-[#141414]">
              {editingId ? 'Modifier le produit' : 'Nouveau produit'}
            </h3>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label
                  htmlFor="prd-name"
                  className="mb-1 block text-sm font-bold text-[#141414]/80"
                >
                  Nom
                </label>
                <input
                  id="prd-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex : Riz"
                  className="min-h-[48px] w-full rounded-full border border-[#141414]/15 bg-white px-4 text-base focus:border-[#3d7a3e] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="prd-unit"
                  className="mb-1 block text-sm font-bold text-[#141414]/80"
                >
                  Unité
                </label>
                <input
                  id="prd-unit"
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="sac"
                  className="min-h-[48px] w-full rounded-full border border-[#141414]/15 bg-white px-4 text-base focus:border-[#3d7a3e] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="prd-buy"
                  className="mb-1 block text-sm font-bold text-[#141414]/80"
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
                  className="min-h-[48px] w-full rounded-full border border-[#141414]/15 bg-white px-4 text-base tabular-nums focus:border-[#3d7a3e] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="prd-sell"
                  className="mb-1 block text-sm font-bold text-[#141414]/80"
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
                  className="min-h-[48px] w-full rounded-full border border-[#141414]/15 bg-white px-4 text-base tabular-nums focus:border-[#3d7a3e] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="prd-stock"
                  className="mb-1 block text-sm font-bold text-[#141414]/80"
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
                  className="min-h-[48px] w-full rounded-full border border-[#141414]/15 bg-white px-4 text-base tabular-nums focus:border-[#3d7a3e] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="prd-alert"
                  className="mb-1 block text-sm font-bold text-[#141414]/80"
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
                  className="min-h-[48px] w-full rounded-full border border-[#141414]/15 bg-white px-4 text-base tabular-nums focus:border-[#3d7a3e] focus:outline-none"
                />
              </div>
            </div>

            {formError && (
              <p className="text-sm font-bold text-[#b93815]" role="alert">
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#3d7a3e] text-base font-bold text-white active:scale-[0.98]"
            >
              {editingId ? 'Enregistrer les modifications' : 'Ajouter le produit'}
            </button>
          </form>
        )}
      </section>

      {filtered.length === 0 ? (
        <section className="bia-card bia-card-grey p-6 text-center">
          <p className="text-base font-medium text-[#141414]/70">
            Aucun produit trouvé.
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {filtered.map((product, idx) => {
            const low = isLowStock(product);
            return (
              <section
                key={product.id}
                className="bia-card bia-card-grey bia-enter p-5"
                style={{ animationDelay: `${0.04 * idx}s` }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-extrabold text-[#141414]">
                        {product.name}
                      </h3>
                      {low && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#fbe3d8] px-2.5 py-0.5 text-xs font-extrabold text-[#b93815]">
                          <AlertTriangle className="h-3 w-3" />
                          Stock bas
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-medium text-[#141414]/70 tabular-nums">
                      Achat {formatFCFA(product.buyPrice, 'F')} · Vente{' '}
                      {formatFCFA(product.sellPrice, 'F')}
                    </p>
                    <p className="text-xs font-medium text-[#141414]/55">
                      Alerte à {product.alertThreshold}{' '}
                      {formatUnitPlural(product.unit, product.alertThreshold)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditForm(product)}
                      aria-label={`Modifier ${product.name}`}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-white/85 text-[#141414] hover:bg-white"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(product)}
                      aria-label={`Supprimer ${product.name}`}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-white/85 text-[#b93815] hover:bg-white"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 rounded-full bg-white/80 p-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProduct(product.id, {
                        stock: Math.max(0, product.stock - 1),
                      })
                    }
                    aria-label={`Retirer 1 ${product.unit} de ${product.name}`}
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f0f0f0] text-[#141414] transition active:scale-95"
                  >
                    <Minus className="h-5 w-5" />
                  </button>
                  <span
                    className={`bia-num text-lg ${
                      low ? 'text-[#b93815]' : 'text-[#141414]'
                    }`}
                  >
                    {product.stock} {formatUnitPlural(product.unit, product.stock)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProduct(product.id, {
                        stock: product.stock + 1,
                      })
                    }
                    aria-label={`Ajouter 1 ${product.unit} de ${product.name}`}
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-[#3d7a3e] text-white transition active:scale-95"
                  >
                    <Plus className="h-5 w-5" />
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
