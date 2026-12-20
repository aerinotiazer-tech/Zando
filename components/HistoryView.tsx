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
      <section className="rounded-xl border border-[#23221f]/10 bg-white p-5 sm:p-6">
        <h2 className="text-[18px] font-extrabold tracking-[-0.02em] text-[#23221f]">
          Historique des opérations
        </h2>
        <div className="relative mt-3">
          <div
            role="tablist"
            aria-label="Filtrer l'historique"
            className="no-scrollbar flex gap-1 overflow-x-auto pb-0.5 sm:gap-1.5"
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg border px-2.5 text-[11.5px] font-semibold transition sm:min-h-[38px] sm:px-3.5 sm:text-[13px] ${
                  filter === tab.id
                    ? 'border-[#171715] bg-[#171715] text-white'
                    : 'border-[#171715]/10 bg-[#f7f7f4] text-[#5f5e59] hover:bg-[#efefeb] hover:text-[#171715]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {grouped.length === 0 ? (
        <section className="rounded-xl border border-[#23221f]/10 bg-white p-8 text-center">
          <p className="text-sm font-medium text-[#23221f]/65">
            Aucune opération à afficher.
          </p>
        </section>
      ) : (
        grouped.map(([dateKey, items]) => (
          <section
            key={dateKey}
            className="rounded-xl border border-[#23221f]/10 bg-white p-5 sm:p-6"
          >
            <h3 className="border-b border-[#23221f]/[0.08] pb-2.5 text-[13.5px] font-bold uppercase tracking-[0.03em] text-[#23221f]/60">
              {formatFrenchDayHeading(dateKey)}
            </h3>
            <ul className="mt-2 divide-y divide-[#23221f]/[0.07]">
              {items.map((item) => (
                <li
                  key={`${item.kind}-${item.id}`}
                  className="flex items-center justify-between gap-3 py-3 first:pt-2 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        item.kind === 'sale'
                          ? 'bg-[#eef4ed] text-[#3D7A3E]'
                          : item.kind === 'debt'
                          ? 'bg-[#fdf4f3] text-[#b42318]'
                          : item.kind === 'expense'
                          ? 'bg-[#fdf4f3] text-[#b42318]'
                          : 'bg-[#faf6ee] text-[#9a5b13]'
                      }`}
                    >
                      {item.kind === 'sale' ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : item.kind === 'debt' ? (
                        <Clock className="h-4 w-4" />
                      ) : item.kind === 'expense' ? (
                        <Receipt className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-[#23221f]">
                        {item.title}
                      </p>
                      <p className="truncate text-[12px] text-[#23221f]/58">
                        {item.subtitle} · {formatFrenchTime(item.date)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`text-[14.5px] font-bold tabular-nums ${
                        item.kind === 'expense'
                          ? 'text-[#b42318]'
                          : item.kind === 'purchase'
                          ? 'text-[#9a5b13]'
                          : item.kind === 'debt' && !item.paid
                          ? 'text-[#b42318]'
                          : 'text-[#3D7A3E]'
                      }`}
                    >
                      {item.kind === 'purchase' || item.kind === 'expense'
                        ? '-'
                        : '+'}
                      {formatFCFA(item.amount, 'F')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Supprimer ${item.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#23221f]/40 transition hover:bg-[#fdf4f3] hover:text-[#b42318]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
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
