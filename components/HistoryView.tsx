'use client';

import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Receipt,
  Trash2,
} from 'lucide-react';
import type { ShopDataSnapshot } from '@/types/shop';
import {
  formatFCFA,
  formatFrenchDayHeading,
  formatFrenchTime,
  formatShortDateKey,
} from '@/lib/shopLogic';
import { ConfirmDialog } from './ConfirmDialog';

interface HistoryViewProps {
  data: ShopDataSnapshot;
  onDeleteSale: (saleId: string) => void;
  onDeletePurchase: (purchaseId: string) => void;
  onDeleteExpense: (expenseId: string) => void;
  onDeleteDebt: (debtId: string) => void;
}

type HistoryFilter = 'all' | 'sales' | 'debts' | 'purchases' | 'expenses';

interface HistoryEntry {
  id: string;
  kind: 'sale' | 'debt' | 'purchase' | 'expense';
  title: string;
  subtitle: string;
  amount: number;
  date: string;
  paid?: boolean;
}

export function HistoryView({
  data,
  onDeleteSale,
  onDeletePurchase,
  onDeleteExpense,
  onDeleteDebt,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [deleteTarget, setDeleteTarget] = useState<HistoryEntry | null>(null);

  const grouped = useMemo(() => {
    const entries: HistoryEntry[] = [];

    for (const s of data.sales) {
      entries.push({
        id: s.id,
        kind: s.paid ? 'sale' : 'debt',
        title: s.productName,
        subtitle: s.paid
          ? `Vente payée · ${s.quantity}×${s.customerName ? ` · ${s.customerName}` : ''}`
          : `Dette${s.paidAmount && s.paidAmount > 0 ? ' (partiel)' : ''} · ${s.customerName || 'Client'} · ${s.quantity}×`,
        amount: s.total,
        date: s.date,
        paid: s.paid,
      });
    }

    for (const d of data.debts) {
      if (d.saleId) continue;
      entries.push({
        id: d.id,
        kind: 'debt',
        title: d.productName,
        subtitle: `${d.paid ? 'Dette payée' : 'Dette'} · ${d.customerName} · ${d.quantity}×`,
        amount: d.originalAmount || d.amount,
        date: d.createdAt,
        paid: d.paid,
      });
    }

    for (const p of data.purchases) {
      entries.push({
        id: p.id,
        kind: 'purchase',
        title: p.productName,
        subtitle: `Achat stock · +${p.quantity}`,
        amount: p.total,
        date: p.date,
      });
    }

    for (const e of data.expenses) {
      entries.push({
        id: e.id,
        kind: 'expense',
        title: e.label,
        subtitle: `Dépense · ${e.category}`,
        amount: e.amount,
        date: e.date,
      });
    }

    const filtered = entries.filter((entry) => {
      if (filter === 'all') return true;
      if (filter === 'sales') return entry.kind === 'sale';
      if (filter === 'debts') return entry.kind === 'debt';
      if (filter === 'purchases') return entry.kind === 'purchase';
      return entry.kind === 'expense';
    });

    filtered.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    const map = new Map<string, HistoryEntry[]>();
    for (const entry of filtered) {
      const key = formatShortDateKey(entry.date);
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    }

    return Array.from(map.entries());
  }, [data.sales, data.purchases, data.expenses, data.debts, filter]);

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'purchase') {
      onDeletePurchase(deleteTarget.id);
    } else if (deleteTarget.kind === 'expense') {
      onDeleteExpense(deleteTarget.id);
    } else if (deleteTarget.kind === 'debt') {
      const isSale = data.sales.some((s) => s.id === deleteTarget.id);
      if (isSale) onDeleteSale(deleteTarget.id);
      else onDeleteDebt(deleteTarget.id);
    } else {
      onDeleteSale(deleteTarget.id);
    }
    setDeleteTarget(null);
  };

  const tabs: Array<{ id: HistoryFilter; label: string }> = [
    { id: 'all', label: 'Tout' },
    { id: 'sales', label: 'Ventes' },
    { id: 'debts', label: 'Dettes' },
    { id: 'purchases', label: 'Achats' },
    { id: 'expenses', label: 'Dépenses' },
  ];

  return (
    <div className="space-y-4">
      <section className="bia-card bia-card-grey bia-enter p-5">
        <h2 className="text-xl font-extrabold text-[#141414]">Historique</h2>
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-bold transition ${
                filter === tab.id
                  ? 'bg-[#3d7a3e] text-white'
                  : 'bg-white/85 text-[#141414]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {grouped.length === 0 ? (
        <section className="bia-card bia-card-grey p-6 text-center">
          <p className="text-base font-medium text-[#141414]/70">
            Aucune opération à afficher.
          </p>
        </section>
      ) : (
        grouped.map(([dateKey, items], idx) => (
          <section
            key={dateKey}
            className="bia-card bia-card-grey bia-enter p-5"
            style={{ animationDelay: `${0.05 * idx}s` }}
          >
            <h3 className="text-base font-extrabold text-[#141414]/80">
              {formatFrenchDayHeading(dateKey)}
            </h3>
            <ul className="mt-3 divide-y divide-[#141414]/8">
              {items.map((item) => (
                <li
                  key={`${item.kind}-${item.id}`}
                  className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                        item.kind === 'sale'
                          ? 'bg-[#e2ebc9] text-[#3d7a3e]'
                          : item.kind === 'debt'
                          ? 'bg-[#f9d9e9] text-[#9c3667]'
                          : item.kind === 'expense'
                          ? 'bg-[#fbe3d8] text-[#b93815]'
                          : 'bg-[#f9f1e8] text-[#8a5c16]'
                      }`}
                    >
                      {item.kind === 'sale' ? (
                        <ArrowDownLeft className="h-5 w-5" />
                      ) : item.kind === 'debt' ? (
                        <Clock className="h-5 w-5" />
                      ) : item.kind === 'expense' ? (
                        <Receipt className="h-5 w-5" />
                      ) : (
                        <ArrowUpRight className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-[#141414]">
                        {item.title}
                      </p>
                      <p className="truncate text-sm text-[#141414]/65">
                        {item.subtitle} · {formatFrenchTime(item.date)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`bia-num text-base ${
                        item.kind === 'expense'
                          ? 'text-[#b93815]'
                          : item.kind === 'purchase'
                          ? 'text-[#8a5c16]'
                          : item.kind === 'debt' && !item.paid
                          ? 'text-[#9c3667]'
                          : 'text-[#3d7a3e]'
                      }`}
                    >
                      {item.kind === 'purchase' || item.kind === 'expense' ? '-' : '+'}
                      {formatFCFA(item.amount, 'F')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Supprimer ${item.title}`}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-[#141414]/45 hover:bg-white/80 hover:text-[#b93815]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Supprimer cette ligne ?"
        description={
          deleteTarget
            ? `Supprimer « ${deleteTarget.title} » (${formatFCFA(
                deleteTarget.amount,
                'FCFA'
              )}) ? Le stock sera ajusté automatiquement si besoin.`
            : ''
        }
        confirmLabel="Supprimer"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
