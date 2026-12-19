'use client';

import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  CloudOff,
  MessageCircle,
  Mic,
  PackagePlus,
  Plus,
  Receipt,
} from 'lucide-react';
import type { ShopDataSnapshot, TabId } from '@/types/shop';
import {
  aggregateUnpaidDebts,
  buildWhatsAppReminderUrl,
  computeTodayCashIn,
  computeTopProducts,
  computeWeeklyProfitSeries,
  formatFCFA,
  formatFrenchTime,
  formatUnitPlural,
  getTodaySalesSummary,
  isLowStock,
  sortProductsByLowestStock,
} from '@/lib/shopLogic';
import { AnimatedNumber } from './AnimatedNumber';
import { WeeklyProfitChart } from './WeeklyProfitChart';
import { PaymentModal } from './PaymentModal';

interface DashboardViewProps {
  data: ShopDataSnapshot;
  queuedCount: number;
  onNavigateTab: (tab: TabId) => void;
  onRecordCustomerPayment: (customerName: string, amount: number) => void;
  onOpenQuickSale: () => void;
  onOpenQuickPurchase: () => void;
  onOpenAddExpense: () => void;
  onOpenChat: (options?: { startVoice?: boolean; prompt?: string }) => void;
}

const QUICK_PROMPTS = [
  {
    label: 'Nouveau produit',
    prompt:
      'Ajoute un nouveau produit : Café 250g, 12 boîtes en stock, acheté 1500 F, vendu 2000 F, alerte à 4.',
  },
  {
    label: 'Crédit client',
    prompt: 'Moussa a pris 1 carton de lait à crédit',
  },
  {
    label: 'Dépense',
    prompt: "J'ai payé 5 000 F de transport aujourd'hui",
  },
  {
    label: 'Relance WhatsApp',
    prompt:
      'Rédige un message WhatsApp poli et court pour rappeler sa dette à mon plus gros débiteur.',
  },
  {
    label: 'Idée promo',
    prompt:
      'Propose une idée simple de promotion cette semaine basée sur mon stock et mes ventes.',
  },
];

export function DashboardView({
  data,
  queuedCount,
  onNavigateTab,
  onRecordCustomerPayment,
  onOpenQuickSale,
  onOpenQuickPurchase,
  onOpenAddExpense,
  onOpenChat,
}: DashboardViewProps) {
  const [payingCustomer, setPayingCustomer] = useState<{
    name: string;
    amount: number;
  } | null>(null);
  const [query, setQuery] = useState('');

  const todaySales = getTodaySalesSummary(data.sales);
  const todayCashIn = computeTodayCashIn(data.sales, data.debtPayments);
  const weekly = computeWeeklyProfitSeries(
    data.sales,
    data.expenses,
    data.products
  );
  const topProducts = computeTopProducts(data.sales, data.products, 7, 5);
  const unpaid = aggregateUnpaidDebts(data.debts);
  const sortedStock = sortProductsByLowestStock(data.products);
  const lowStockCount = data.products.filter((p) => isLowStock(p)).length;

  const findCustomerPhone = (customerName: string): string | undefined => {
    const match = data.customers.find(
      (c) => c.name.toLowerCase() === customerName.toLowerCase()
    );
    return match?.phone;
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const text = query.trim();
    if (!text) {
      onOpenChat();
      return;
    }
    setQuery('');
    onOpenChat({ prompt: text });
  };

  return (
    <div className="space-y-5">
      {/* Offline Queue Banner */}
      {queuedCount > 0 && (
        <button
          type="button"
          onClick={() => onOpenChat()}
          className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-[#b42318]/20 bg-[#f8f0ee] px-4 py-2.5 text-left transition hover:brightness-[0.98]"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-[#b42318]">
            <CloudOff className="h-4 w-4 shrink-0" />
            <span>
              {queuedCount} message{queuedCount > 1 ? 's' : ''} en attente
              d&apos;envoi
            </span>
          </span>
          <span className="shrink-0 text-xs font-semibold text-[#b42318] underline underline-offset-4">
            Ouvrir
          </span>
        </button>
      )}

      {/* Last Recorded Operation Strip (calm hairline, zero sparkles) */}
      {data.lastAction && (
        <button
          type="button"
          onClick={() => onNavigateTab('history')}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#142019]/[0.09] bg-white px-4 py-3 text-left transition hover:bg-[#faf9f6]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <Check className="h-4 w-4 shrink-0 text-[#1f5a38]" />
            <p className="truncate text-[13.5px] text-[#142019]">
              <strong className="font-semibold">
                {data.lastAction.title}
              </strong>
              <span className="mx-2 text-[#142019]/30">·</span>
              <span className="text-[#142019]/70">
                {data.lastAction.message}
              </span>
            </p>
          </div>
          <span className="shrink-0 font-mono text-[12px] text-[#142019]/50 tabular-nums">
            {formatFrenchTime(data.lastAction.timestamp)}
          </span>
        </button>
      )}

      {/* Quick Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenQuickSale}
            className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1f5a38] px-4 text-[13.5px] font-semibold text-[#f6f5f1] transition hover:bg-[#17452a]"
          >
            <Plus className="h-4 w-4" />
            <span>Nouvelle vente</span>
          </button>
          <button
            type="button"
            onClick={onOpenQuickPurchase}
            className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#142019]/12 bg-white px-3.5 text-[13.5px] font-semibold text-[#142019] transition hover:bg-[#eeece5]"
          >
            <PackagePlus className="h-4 w-4 text-[#1f5a38]" />
            <span>Approvisionner</span>
          </button>
          <button
            type="button"
            onClick={onOpenAddExpense}
            className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#142019]/12 bg-white px-3.5 text-[13.5px] font-semibold text-[#142019] transition hover:bg-[#eeece5]"
          >
            <Receipt className="h-4 w-4 text-[#9a5b13]" />
            <span>Dépense</span>
          </button>
        </div>

        {lowStockCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigateTab('stock')}
            className="inline-flex min-h-[38px] items-center gap-1.5 text-[13px] font-semibold text-[#b42318] hover:underline hover:underline-offset-4"
          >
            <AlertTriangle className="h-4 w-4" />
            <span>
              {lowStockCount} produit{lowStockCount > 1 ? 's' : ''} en stock bas
            </span>
          </button>
        )}
      </div>

      {/* Unified 4-Cell KPI Ledger Strip (no competing candy boxes) */}
      <section
        aria-label="Indicateurs clés de la boutique"
        className="grid grid-cols-2 divide-y divide-[#142019]/[0.08] overflow-hidden rounded-2xl border border-[#142019]/10 bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0"
      >
        <div className="p-5">
          <p className="text-[12.5px] font-medium text-[#142019]/60">
            Ventes du jour
          </p>
          <AnimatedNumber
            value={todaySales.total}
            suffix="F"
            className="mt-2 block text-[26px] font-extrabold leading-none tracking-[-0.03em] text-[#142019] tabular-nums sm:text-[28px]"
          />
          <p className="mt-2 text-[12px] text-[#142019]/55 tabular-nums">
            {todaySales.count} vente{todaySales.count > 1 ? 's' : ''} enregistrée
            {todaySales.count > 1 ? 's' : ''}
          </p>
        </div>

        <div className="border-l border-[#142019]/[0.08] p-5 lg:border-l-0">
          <p className="text-[12.5px] font-medium text-[#142019]/60">
            Encaissé aujourd&apos;hui
          </p>
          <AnimatedNumber
            value={todayCashIn}
            suffix="F"
            className="mt-2 block text-[26px] font-extrabold leading-none tracking-[-0.03em] text-[#1f5a38] tabular-nums sm:text-[28px]"
          />
          <p className="mt-2 text-[12px] text-[#142019]/55">
            Comptant + remboursements
          </p>
        </div>

        <div className="p-5">
          <p className="text-[12.5px] font-medium text-[#142019]/60">
            Bénéfice net (7 jours)
          </p>
          <AnimatedNumber
            value={weekly.weekProfit}
            suffix="F"
            className={`mt-2 block text-[26px] font-extrabold leading-none tracking-[-0.03em] tabular-nums sm:text-[28px] ${
              weekly.weekProfit < 0 ? 'text-[#b42318]' : 'text-[#142019]'
            }`}
          />
          <p className="mt-2 text-[12px] text-[#142019]/55 tabular-nums">
            Marge {formatFCFA(weekly.weekMargin, 'F')} · Dép.{' '}
            {formatFCFA(weekly.weekExpenses, 'F')}
          </p>
        </div>

        <div className="border-l border-[#142019]/[0.08] p-5 lg:border-l-0">
          <p className="text-[12.5px] font-medium text-[#142019]/60">
            Crédits clients ouverts
          </p>
          <AnimatedNumber
            value={unpaid.total}
            suffix="F"
            className={`mt-2 block text-[26px] font-extrabold leading-none tracking-[-0.03em] tabular-nums sm:text-[28px] ${
              unpaid.total > 0 ? 'text-[#b42318]' : 'text-[#142019]'
            }`}
          />
          <p className="mt-2 text-[12px] text-[#142019]/55 tabular-nums">
            {unpaid.groups.length} client{unpaid.groups.length > 1 ? 's' : ''}{' '}
            en cours
          </p>
        </div>
      </section>

      {/* Main Split: Command Bar + Profit Chart (Left) | Debts (Right) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-7">
          {/* Calm Command & Voice Input Panel */}
          <section
            aria-label="Saisie rapide vocale ou écrite"
            className="rounded-2xl border border-[#142019]/10 bg-[#edf2eb] p-5"
          >
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
              <h2 className="text-[15.5px] font-bold text-[#142019]">
                Noter ou demander à Zando
              </h2>
              <span className="text-[12px] font-medium text-[#142019]/60">
                Français · haoussa · zarma
              </span>
            </div>

            <form
              onSubmit={handleSubmit}
              className="mt-3 flex items-center gap-2 rounded-lg border border-[#142019]/12 bg-white p-1.5"
            >
              <button
                type="button"
                onClick={() => onOpenChat({ startVoice: true })}
                aria-label="Dicter un message vocal"
                className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-md bg-[#f2f0ea] text-[#1f5a38] transition hover:bg-[#e5e2d9]"
              >
                <Mic className="h-4.5 w-4.5" />
              </button>
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ex : Ajoute 12 boîtes de Café 250g acheté 1500 F vendu 2000 F"
                aria-label="Écrire une opération ou une question"
                className="min-w-0 flex-1 bg-transparent px-1.5 text-[14.5px] text-[#142019] placeholder:text-[#142019]/42 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Envoyer"
                className="inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-md bg-[#1f5a38] px-3.5 text-[13.5px] font-semibold text-[#f6f5f1] transition hover:bg-[#17452a]"
              >
                <span className="hidden sm:inline">Envoyer</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onOpenChat({ prompt: item.prompt })}
                  className="min-h-[34px] rounded-md border border-[#142019]/10 bg-white/85 px-2.5 text-[12.5px] font-medium text-[#142019]/85 transition hover:bg-white hover:text-[#142019]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </section>

          {/* Weekly Profit Chart */}
          <section
            aria-label="Graphique du bénéfice net sur 7 jours"
            className="flex flex-1 flex-col rounded-2xl border border-[#142019]/10 bg-white p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold text-[#142019]">
                  Bénéfice cumulé sur 7 jours
                </h2>
                <p className="mt-0.5 text-[13px] text-[#142019]/58">
                  Marge brute des ventes moins vos dépenses boutique
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenAddExpense}
                className="text-[13px] font-semibold text-[#1f5a38] hover:underline hover:underline-offset-4"
              >
                + Ajouter une dépense
              </button>
            </div>

            <div className="mt-4 flex-1">
              <WeeklyProfitChart bars={weekly.bars} />
            </div>
          </section>
        </div>

        {/* Right: Qui me doit de l'argent ? */}
        <section
          className="flex flex-col rounded-2xl border border-[#142019]/10 bg-white p-5 sm:p-6 lg:col-span-5"
          aria-label="Clients qui doivent de l'argent"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[#142019]/[0.08] pb-3.5">
            <div>
              <h2 className="text-[16px] font-bold text-[#142019]">
                Qui me doit de l&apos;argent&nbsp;?
              </h2>
              <p className="mt-0.5 text-[13px] text-[#142019]/60 tabular-nums">
                Total impayé :{' '}
                <strong className="font-bold text-[#142019] tabular-nums">
                  {formatFCFA(unpaid.total, 'FCFA')}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('debts')}
              className="shrink-0 text-[13px] font-semibold text-[#1f5a38] hover:underline hover:underline-offset-4"
            >
              Tout voir
            </button>
          </div>

          {unpaid.groups.length === 0 ? (
            <div className="mt-5 flex flex-1 flex-col items-center justify-center rounded-xl bg-[#faf9f6] px-4 py-8 text-center">
              <Clock className="h-5 w-5 text-[#142019]/35" />
              <p className="mt-2 text-[14px] font-medium text-[#142019]/65">
                Aucune dette client ouverte.
              </p>
            </div>
          ) : (
            <ul className="mt-1 divide-y divide-[#142019]/[0.07]">
              {unpaid.groups.slice(0, 5).map((group) => {
                const phone = findCustomerPhone(group.customerName);
                const waUrl = buildWhatsAppReminderUrl(
                  group.customerName,
                  group.totalAmount,
                  data.settings.shopName || 'ma boutique',
                  phone
                );
                return (
                  <li
                    key={group.customerName}
                    className="flex flex-col gap-2.5 py-3.5 last:pb-0"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[14.5px] font-semibold text-[#142019]">
                          {group.customerName}
                        </p>
                        <p className="text-[12px] text-[#142019]/55">
                          {group.debts.length} crédit
                          {group.debts.length > 1 ? 's' : ''}
                        </p>
                      </div>
                      <p className="shrink-0 text-[15px] font-bold tracking-[-0.015em] text-[#142019] tabular-nums">
                        {formatFCFA(group.totalAmount, 'F')}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#142019]/12 bg-[#faf9f6] px-3 text-[13px] font-semibold text-[#142019] transition hover:bg-[#eeece5]"
                        aria-label={`Rappeler ${group.customerName} sur WhatsApp`}
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-[#1f5a38]" />
                        <span>Rappeler</span>
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          setPayingCustomer({
                            name: group.customerName,
                            amount: group.totalAmount,
                          })
                        }
                        className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1f5a38] px-3 text-[13px] font-semibold text-[#f6f5f1] transition hover:bg-[#17452a]"
                        aria-label={`Encaisser ${group.customerName}`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Encaisser</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Bottom Row: Top Produits (7j) | Stock */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section
          className="rounded-2xl border border-[#142019]/10 bg-white p-5 sm:p-6 lg:col-span-7"
          aria-label="Top produits de la semaine"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#142019]/[0.08] pb-3.5">
            <h2 className="text-[16px] font-bold text-[#142019]">
              Meilleures ventes (7 jours)
            </h2>
            <span className="text-[12px] text-[#142019]/55">
              Classées par chiffre d&apos;affaires
            </span>
          </div>

          {topProducts.length === 0 ? (
            <p className="mt-5 text-[14px] text-[#142019]/60">
              Vos meilleures ventes apparaîtront ici dès votre première journée.
            </p>
          ) : (
            <ul className="mt-3 space-y-3.5">
              {topProducts.map((tp, idx) => (
                <li key={tp.productName} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="truncate font-semibold text-[#142019]">
                      <span className="mr-2 font-mono text-[12px] text-[#142019]/45">
                        0{idx + 1}.
                      </span>
                      {tp.productName}
                    </span>
                    <span className="shrink-0 text-[14px] font-bold tracking-[-0.015em] text-[#142019] tabular-nums">
                      {formatFCFA(tp.revenue, 'F')}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#efede6]">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0 ? 'bg-[#1f5a38]' : 'bg-[#5c8669]'
                      }`}
                      style={{ width: `${Math.max(8, tp.sharePercent)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[12px] text-[#142019]/55 tabular-nums">
                    <span>
                      {tp.quantity} vendu{tp.quantity > 1 ? 's' : ''}
                    </span>
                    <span>Marge : {formatFCFA(tp.margin, 'F')}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          className="rounded-2xl border border-[#142019]/10 bg-white p-5 sm:p-6 lg:col-span-5"
          aria-label="État du stock"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#142019]/[0.08] pb-3.5">
            <h2 className="text-[16px] font-bold text-[#142019]">
              Stock à surveiller
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('stock')}
              className="text-[13px] font-semibold text-[#1f5a38] hover:underline hover:underline-offset-4"
            >
              Gérer
            </button>
          </div>

          {sortedStock.length === 0 ? (
            <p className="mt-5 text-[14px] text-[#142019]/60">
              Aucun produit enregistré pour le moment.
            </p>
          ) : (
            <ul className="mt-1 divide-y divide-[#142019]/[0.07]">
              {sortedStock.slice(0, 6).map((product) => {
                const low = isLowStock(product);
                return (
                  <li
                    key={product.id}
                    className="flex items-center justify-between gap-3 py-3 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-[#142019]">
                        {product.name}
                      </p>
                      <p className="text-[12px] text-[#142019]/55 tabular-nums">
                        Vente {formatFCFA(product.sellPrice, 'F')} · alerte{' '}
                        {product.alertThreshold}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {low && (
                        <AlertTriangle
                          className="h-3.5 w-3.5 text-[#b42318]"
                          aria-label="Stock bas"
                        />
                      )}
                      <span
                        className={`text-[13.5px] font-bold tracking-[-0.01em] tabular-nums ${
                          low ? 'text-[#b42318]' : 'text-[#142019]'
                        }`}
                      >
                        {product.stock}{' '}
                        {formatUnitPlural(product.unit, product.stock)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <PaymentModal
        open={Boolean(payingCustomer)}
        customerName={payingCustomer?.name ?? ''}
        dueAmount={payingCustomer?.amount ?? 0}
        onClose={() => setPayingCustomer(null)}
        onConfirmPayment={(amount) => {
          if (payingCustomer) {
            onRecordCustomerPayment(payingCustomer.name, amount);
          }
          setPayingCustomer(null);
        }}
      />
    </div>
  );
}
