'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  CloudOff,
  Copy,
  Database,
  Gift,
  MessageCircle,
  Mic,
  PackagePlus,
  Plus,
  Receipt,
  Share2,
  ShoppingCart,
  TrendingUp,
  Wallet,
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
  onLoadDemoData?: () => void;
  onOpenReferral?: () => void;
}

const QUICK_PROMPTS = [
  {
    label: 'Bilan du soir',
    prompt: 'Fais-moi un bilan court de ma boutique aujourd’hui.',
  },
  {
    label: 'Liste fournisseur',
    prompt: 'Que dois-je commander chez mon fournisseur ? Donne les quantités et le coût estimé.',
  },
  {
    label: 'Top marges',
    prompt: 'Quels produits me rapportent le plus cette semaine ?',
  },
  {
    label: 'Relance WhatsApp',
    prompt:
      'Rédige un message WhatsApp poli et court pour rappeler sa dette à mon plus gros débiteur.',
  },
  {
    label: 'Idée promo',
    prompt:
      'Propose une idée simple de promotion ou de lot cette semaine basée sur mon stock et mes ventes.',
  },
];

interface ActivityRow {
  id: string;
  kind: 'sale' | 'debt' | 'purchase' | 'expense';
  title: string;
  meta: string;
  amount: number;
  date: string;
}

export function DashboardView({
  data,
  queuedCount,
  onNavigateTab,
  onRecordCustomerPayment,
  onOpenQuickSale,
  onOpenQuickPurchase,
  onOpenAddExpense,
  onOpenChat,
  onLoadDemoData,
  onOpenReferral,
}: DashboardViewProps) {
  const [payingCustomer, setPayingCustomer] = useState<{
    name: string;
    amount: number;
  } | null>(null);
  const [query, setQuery] = useState('');
  const [summaryCopied, setSummaryCopied] = useState(false);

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

  const isBrandNew =
    data.products.length === 0 &&
    data.sales.length === 0 &&
    data.debts.length === 0 &&
    data.expenses.length === 0;

  const recentActivity = useMemo<ActivityRow[]>(() => {
    const list: ActivityRow[] = [];
    for (const s of data.sales) {
      list.push({
        id: `s-${s.id}`,
        kind: s.paid ? 'sale' : 'debt',
        title: s.productName,
        meta: s.paid
          ? `Vente · ${s.quantity}×${s.customerName ? ` · ${s.customerName}` : ''}`
          : `Crédit · ${s.customerName || 'Client'} · ${s.quantity}×`,
        amount: s.total,
        date: s.date,
      });
    }
    for (const d of data.debts) {
      if (d.saleId) continue;
      list.push({
        id: `d-${d.id}`,
        kind: 'debt',
        title: d.productName,
        meta: `Crédit · ${d.customerName}`,
        amount: d.originalAmount || d.amount,
        date: d.createdAt,
      });
    }
    for (const p of data.purchases) {
      list.push({
        id: `p-${p.id}`,
        kind: 'purchase',
        title: p.productName,
        meta: `Approvisionnement · +${p.quantity}`,
        amount: p.total,
        date: p.date,
      });
    }
    for (const e of data.expenses) {
      list.push({
        id: `e-${e.id}`,
        kind: 'expense',
        title: e.label,
        meta: `Dépense · ${e.category}`,
        amount: e.amount,
        date: e.date,
      });
    }
    return list
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 6);
  }, [data.sales, data.debts, data.purchases, data.expenses]);

  const checklist = [
    {
      label: 'Ajouter vos premiers produits',
      done: data.products.length > 0,
      action: () => onNavigateTab('stock'),
      cta: 'Catalogue',
    },
    {
      label: 'Enregistrer une première vente',
      done: data.sales.length > 0,
      action: onOpenQuickSale,
      cta: 'Vendre',
    },
    {
      label: 'Noter une dépense boutique',
      done: data.expenses.length > 0,
      action: onOpenAddExpense,
      cta: 'Ajouter',
    },
    {
      label: "Essayer la dictée avec l'assistant",
      done: Boolean(data.lastAction),
      action: () => onOpenChat({ startVoice: true }),
      cta: 'Dicter',
    },
  ];
  const doneCount = checklist.filter((c) => c.done).length;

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
    <div className="min-w-0 space-y-4">
      {/* Offline Queue Banner */}
      {queuedCount > 0 && (
        <button
          type="button"
          onClick={() => onOpenChat()}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[#b42318]/20 bg-[#fdf4f3] px-4 py-2.5 text-left transition hover:brightness-[0.98]"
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

      {/* Compact Last Action Activity Strip */}
      {data.lastAction ? (
        <button
          type="button"
          onClick={() => onNavigateTab('history')}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#171715]/[0.08] bg-white px-4 py-2.5 text-left transition hover:bg-[#fafaf8]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#eff4ee] text-[#3D7A3E]">
              <Check className="h-3.5 w-3.5" />
            </span>
            <p className="truncate text-[13px] text-[#171715]">
              <strong className="font-semibold">
                {data.lastAction.title}
              </strong>
              <span className="mx-2 text-[#b8b6af]">·</span>
              <span className="text-[#5f5e59]">{data.lastAction.message}</span>
            </p>
          </div>
          <span className="shrink-0 font-mono text-[11px] text-[#8f8d87] tabular-nums">
            {formatFrenchTime(data.lastAction.timestamp)}
          </span>
        </button>
      ) : null}

      {/* Quick Actions Bar */}
      <div className="space-y-2 lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-2.5 lg:space-y-0">
        {/* Mobile Primary Pair */}
        <div className="grid grid-cols-2 gap-2 lg:hidden">
          <button
            type="button"
            onClick={onOpenQuickSale}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#3D7A3E] px-3 text-[13px] font-semibold text-white shadow-[0_1px_2px_rgba(23,23,21,0.1)] transition hover:bg-[#2f6030]"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Nouvelle vente</span>
          </button>
          <button
            type="button"
            onClick={onOpenQuickPurchase}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#171715]/10 bg-white px-3 text-[13px] font-semibold text-[#171715] transition hover:bg-[#f0f0ec]"
          >
            <PackagePlus className="h-4 w-4 shrink-0 text-[#3D7A3E]" />
            <span>Approvisionner</span>
          </button>
        </div>

        {/* Mobile Secondary Scroll Row */}
        <div className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 lg:flex-wrap lg:overflow-visible lg:pb-0">
          <button
            type="button"
            onClick={onOpenQuickPurchase}
            className="hidden min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#171715]/10 bg-white px-3 text-[13px] font-semibold text-[#171715] transition hover:bg-[#f0f0ec] lg:inline-flex"
          >
            <PackagePlus className="h-3.5 w-3.5 text-[#3D7A3E]" />
            <span>Approvisionner</span>
          </button>
          <button
            type="button"
            onClick={onOpenAddExpense}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#171715]/10 bg-white px-3 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f0f0ec] lg:min-h-[38px] lg:text-[13px]"
          >
            <Receipt className="h-3.5 w-3.5 text-[#9a5b13]" />
            <span>Dépense</span>
          </button>
          {lowStockCount > 0 && (
            <button
              type="button"
              onClick={() =>
                onOpenChat({
                  prompt:
                    'Que dois-je commander chez mon fournisseur ? Donne les quantités et le coût estimé.',
                })
              }
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#171715]/10 bg-white px-3 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f0f0ec] lg:min-h-[38px] lg:text-[13px]"
            >
              <ShoppingCart className="h-3.5 w-3.5 text-[#3D7A3E]" />
              <span>Commande IA</span>
            </button>
          )}
          {lowStockCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab('stock')}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#b42318]/20 bg-[#fdf4f3] px-3 text-[12px] font-semibold text-[#b42318] transition hover:brightness-[0.98] lg:hidden"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>
                {lowStockCount} stock{lowStockCount > 1 ? 's' : ''} bas
              </span>
            </button>
          )}
        </div>

        {lowStockCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigateTab('stock')}
            className="hidden min-h-[34px] items-center gap-1.5 rounded-lg border border-[#b42318]/20 bg-[#fdf4f3] px-3 text-[12px] font-semibold text-[#b42318] transition hover:brightness-[0.98] lg:inline-flex"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>
              {lowStockCount} stock{lowStockCount > 1 ? 's' : ''} bas
            </span>
          </button>
        )}
      </div>

      {/* Empty-State Onboarding Checklist */}
      {isBrandNew && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="zando-surface overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#171715]/[0.08] bg-[#fafaf8] px-5 py-3.5">
            <div>
              <h2 className="text-[14.5px] font-bold text-[#171715]">
                Démarrer votre boutique ({doneCount}/4)
              </h2>
              <p className="text-[12.5px] text-[#5f5e59]">
                Complétez ces étapes rapides pour voir vos premiers chiffres.
              </p>
            </div>
            {onLoadDemoData && (
              <button
                type="button"
                onClick={onLoadDemoData}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#3D7A3E]/25 bg-[#eff4ee] px-3 text-[12.5px] font-semibold text-[#3D7A3E] transition hover:bg-[#e1ede0]"
              >
                <Database className="h-3.5 w-3.5" />
                <span>Charger un exemple</span>
              </button>
            )}
          </div>
          <div className="divide-y divide-[#171715]/[0.06]">
            {checklist.map((step) => (
              <button
                key={step.label}
                type="button"
                onClick={step.action}
                className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition hover:bg-[#f5f5f2]"
              >
                <span className="flex items-center gap-2.5 text-[13.5px] font-medium text-[#171715]">
                  {step.done ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#3D7A3E]" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-[#8f8d87]" />
                  )}
                  <span className={step.done ? 'line-through text-[#8f8d87]' : ''}>
                    {step.label}
                  </span>
                </span>
                <span className="shrink-0 rounded-md border border-[#171715]/10 bg-white px-2.5 py-1 text-[12px] font-semibold text-[#3D7A3E]">
                  {step.cta}
                </span>
              </button>
            ))}
          </div>
        </motion.section>
      )}

      {/* Unified SaaS 4-Column KPI Strip */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.03, ease: [0.16, 1, 0.3, 1] }}
        aria-label="Indicateurs clés de la boutique"
        className="zando-surface grid grid-cols-2 divide-y divide-[#171715]/[0.07] overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0"
      >
        <div className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1 text-[#5f5e59]">
            <p className="truncate text-[11.5px] font-medium sm:text-[12px]">Ventes du jour</p>
            <BarChart3 className="h-3.5 w-3.5 shrink-0 text-[#8f8d87]" />
          </div>
          <AnimatedNumber
            value={todaySales.total}
            suffix="F"
            className="mt-1.5 block text-[21px] font-extrabold leading-none tracking-[-0.035em] text-[#171715] tabular-nums sm:mt-2 sm:text-[27px]"
          />
          <p className="mt-1.5 truncate text-[11px] text-[#8f8d87] tabular-nums sm:mt-2 sm:text-[11.5px]">
            {todaySales.count} vente{todaySales.count > 1 ? 's' : ''}
          </p>
        </div>

        <div className="border-l border-[#171715]/[0.07] p-3.5 sm:p-5 lg:border-l-0">
          <div className="flex items-center justify-between gap-1 text-[#5f5e59]">
            <p className="truncate text-[11.5px] font-medium sm:text-[12px]">Encaissé</p>
            <Wallet className="h-3.5 w-3.5 shrink-0 text-[#3D7A3E]" />
          </div>
          <AnimatedNumber
            value={todayCashIn}
            suffix="F"
            className="mt-1.5 block text-[21px] font-extrabold leading-none tracking-[-0.035em] text-[#3D7A3E] tabular-nums sm:mt-2 sm:text-[27px]"
          />
          <p className="mt-1.5 truncate text-[11px] text-[#8f8d87] sm:mt-2 sm:text-[11.5px]">
            <span className="sm:hidden">Comptant &amp; remb.</span>
            <span className="hidden sm:inline">Comptant · remboursements</span>
          </p>
        </div>

        <div className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1 text-[#5f5e59]">
            <p className="truncate text-[11.5px] font-medium sm:text-[12px]">Bénéfice (7j)</p>
            <TrendingUp className="h-3.5 w-3.5 shrink-0 text-[#8f8d87]" />
          </div>
          <AnimatedNumber
            value={weekly.weekProfit}
            suffix="F"
            className={`mt-1.5 block text-[21px] font-extrabold leading-none tracking-[-0.035em] tabular-nums sm:mt-2 sm:text-[27px] ${
              weekly.weekProfit < 0 ? 'text-[#b42318]' : 'text-[#171715]'
            }`}
          />
          <p className="mt-1.5 truncate text-[11px] text-[#8f8d87] tabular-nums sm:mt-2 sm:text-[11.5px]">
            <span className="sm:hidden">Dép. {formatFCFA(weekly.weekExpenses, 'F')}</span>
            <span className="hidden sm:inline">
              Marge {formatFCFA(weekly.weekMargin, 'F')} · Dép. {formatFCFA(weekly.weekExpenses, 'F')}
            </span>
          </p>
        </div>

        <div className="border-l border-[#171715]/[0.07] p-3.5 sm:p-5 lg:border-l-0">
          <div className="flex items-center justify-between gap-1 text-[#5f5e59]">
            <p className="truncate text-[11.5px] font-medium sm:text-[12px]">Crédits clients</p>
            <Clock className="h-3.5 w-3.5 shrink-0 text-[#b42318]/80" />
          </div>
          <AnimatedNumber
            value={unpaid.total}
            suffix="F"
            className={`mt-1.5 block text-[21px] font-extrabold leading-none tracking-[-0.035em] tabular-nums sm:mt-2 sm:text-[27px] ${
              unpaid.total > 0 ? 'text-[#b42318]' : 'text-[#171715]'
            }`}
          />
          <p className="mt-1.5 truncate text-[11px] text-[#8f8d87] tabular-nums sm:mt-2 sm:text-[11.5px]">
            {unpaid.groups.length} client{unpaid.groups.length > 1 ? 's' : ''}
          </p>
        </div>
      </motion.section>

      {/* Main Workspace Grid: AI Command + Profit Chart | Debts Panel */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
          {/* Mobile AI Quick Shortcuts (no duplicate input over floating ChatBar) */}
          <section
            aria-label="Raccourcis de l'assistant"
            className="min-w-0 lg:hidden"
          >
            <div className="flex items-center justify-between px-0.5 pb-1.5">
              <span className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#8f8d87]">
                Raccourcis assistant
              </span>
              <span className="font-mono text-[10.5px] text-[#8f8d87]">
                FR · HA · ZR
              </span>
            </div>
            <div className="relative">
              <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 pr-8">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => onOpenChat({ prompt: item.prompt })}
                    className="min-h-[34px] shrink-0 whitespace-nowrap rounded-lg border border-[#171715]/10 bg-white px-3 text-[12.5px] font-semibold text-[#171715] transition hover:border-[#3D7A3E]/30 hover:bg-[#eff4ee]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#f5f5f2] to-transparent" />
            </div>
          </section>

          {/* Sleek SaaS AI Command Bar (Desktop) */}
          <section
            aria-label="Saisie rapide vocale ou écrite"
            className="zando-surface hidden overflow-hidden lg:block"
          >
            <div className="bg-gradient-to-br from-[#eff4ee] via-[#f4f7f3] to-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[14px] font-bold tracking-[-0.01em] text-[#171715]">
                  Assistant Zando
                </h2>
                <span className="font-mono text-[11px] text-[#5f5e59]">
                  Français · haoussa · zarma
                </span>
              </div>

              <form
                onSubmit={handleSubmit}
                className="bia-search-bar mt-3 flex items-center gap-1.5 rounded-lg bg-white p-1"
              >
                <button
                  type="button"
                  onClick={() => onOpenChat({ startVoice: true })}
                  aria-label="Dicter un message vocal"
                  className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-md bg-[#eff4ee] text-[#3D7A3E] transition hover:bg-[#e1ede0]"
                >
                  <Mic className="h-4 w-4" />
                </button>
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ex : Vendu 2 sacs de riz à Moussa, ou bilan du soir..."
                  aria-label="Écrire une opération ou une question"
                  className="min-w-0 flex-1 bg-transparent px-1.5 text-[13.5px] text-[#171715] placeholder:text-[#8f8d87] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Envoyer"
                  className="inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-md bg-[#3D7A3E] px-3.5 text-[13px] font-semibold text-white transition hover:bg-[#2f6030]"
                >
                  <span>Envoyer</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => onOpenChat({ prompt: item.prompt })}
                    className="min-h-[30px] rounded-md border border-[#171715]/10 bg-white/90 px-2.5 text-[12px] font-medium text-[#171715] transition hover:border-[#3D7A3E]/30 hover:bg-white"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Weekly Profit Chart */}
          <section
            aria-label="Graphique du bénéfice net sur 7 jours"
            className="zando-surface flex flex-1 flex-col p-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#171715]">
                  Bénéfice cumulé sur 7 jours
                </h2>
                <p className="mt-0.5 text-[12px] text-[#5f5e59]">
                  Marge brute des ventes moins vos dépenses boutique
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenAddExpense}
                className="text-[12.5px] font-semibold text-[#3D7A3E] hover:underline hover:underline-offset-4"
              >
                + Dépense
              </button>
            </div>

            <div className="mt-4 flex-1">
              <WeeklyProfitChart bars={weekly.bars} />
            </div>
          </section>
        </div>

        {/* Right: Unpaid Customer Credits */}
        <section
          className="zando-surface flex min-w-0 flex-col p-5 lg:col-span-5"
          aria-label="Clients qui doivent de l'argent"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[#171715]/[0.07] pb-3">
            <div>
              <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#171715]">
                Crédits clients ouverts
              </h2>
              <p className="mt-0.5 text-[12px] text-[#5f5e59] tabular-nums">
                Total impayé :{' '}
                <strong className="font-bold text-[#171715] tabular-nums">
                  {formatFCFA(unpaid.total, 'FCFA')}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('debts')}
              className="shrink-0 text-[12.5px] font-semibold text-[#3D7A3E] hover:underline hover:underline-offset-4"
            >
              Tout voir
            </button>
          </div>

          {unpaid.groups.length === 0 ? (
            <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-[#171715]/14 bg-[#fafaf8] px-4 py-8 text-center">
              <Clock className="h-5 w-5 text-[#8f8d87]" />
              <p className="mt-2 text-[13.5px] font-semibold text-[#171715]">
                Aucune dette ouverte
              </p>
              <p className="mt-0.5 text-[12px] text-[#5f5e59]">
                Les crédits clients apparaîtront ici avec rappel WhatsApp.
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('debts')}
                className="mt-3 rounded-lg border border-[#171715]/12 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f0f0ec]"
              >
                Ajouter un crédit
              </button>
            </div>
          ) : (
            <ul className="mt-1 divide-y divide-[#171715]/[0.06]">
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
                    className="flex flex-col gap-2 py-3 last:pb-0"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-semibold text-[#171715]">
                          {group.customerName}
                        </p>
                        <p className="text-[11.5px] text-[#8f8d87]">
                          {group.debts.length} crédit
                          {group.debts.length > 1 ? 's' : ''}
                        </p>
                      </div>
                      <p className="shrink-0 font-mono text-[14px] font-bold text-[#171715] tabular-nums">
                        {formatFCFA(group.totalAmount, 'F')}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#171715]/10 bg-[#f5f5f2] px-3 text-[12px] font-semibold text-[#171715] transition hover:bg-[#ecece6]"
                        aria-label={`Rappeler ${group.customerName} sur WhatsApp`}
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-[#3D7A3E]" />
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
                        className="flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#3D7A3E] px-3 text-[12px] font-semibold text-white transition hover:bg-[#2f6030]"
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

      {/* Bottom Row: Top Products (7j) | Low Stock Watch */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section
          className="zando-surface p-5 lg:col-span-7"
          aria-label="Top produits de la semaine"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#171715]/[0.07] pb-3">
            <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#171715]">
              Meilleures ventes (7 jours)
            </h2>
            <span className="text-[12px] text-[#8f8d87]">
              Par chiffre d&apos;affaires
            </span>
          </div>

          {topProducts.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-[#171715]/14 bg-[#fafaf8] px-4 py-6 text-center">
              <p className="text-[13px] font-medium text-[#5f5e59]">
                Vos meilleures ventes apparaîtront ici dès votre première journée.
              </p>
            </div>
          ) : (
            <ul className="mt-3 space-y-3">
              {topProducts.map((tp, idx) => (
                <li key={tp.productName} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="truncate font-semibold text-[#171715]">
                      <span className="mr-2 font-mono text-[11px] text-[#8f8d87]">
                        0{idx + 1}
                      </span>
                      {tp.productName}
                    </span>
                    <span className="shrink-0 font-mono font-bold text-[#171715] tabular-nums">
                      {formatFCFA(tp.revenue, 'F')}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f0efe9]">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0 ? 'bg-[#3D7A3E]' : 'bg-[#73a374]'
                      }`}
                      style={{ width: `${Math.max(8, tp.sharePercent)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#8f8d87] tabular-nums">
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
          className="zando-surface p-5 lg:col-span-5"
          aria-label="État du stock"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#171715]/[0.07] pb-3">
            <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#171715]">
              Stock à surveiller
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('stock')}
              className="text-[12.5px] font-semibold text-[#3D7A3E] hover:underline hover:underline-offset-4"
            >
              Gérer
            </button>
          </div>

          {sortedStock.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-[#171715]/14 bg-[#fafaf8] px-4 py-6 text-center">
              <p className="text-[13px] font-medium text-[#5f5e59]">
                Aucun produit enregistré.
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('stock')}
                className="mt-3 rounded-lg border border-[#171715]/12 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f0f0ec]"
              >
                Ajouter un produit
              </button>
            </div>
          ) : (
            <ul className="mt-1 divide-y divide-[#171715]/[0.06]">
              {sortedStock.slice(0, 6).map((product) => {
                const low = isLowStock(product);
                return (
                  <li
                    key={product.id}
                    className="flex items-center justify-between gap-3 py-2.5 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-[#171715]">
                        {product.name}
                      </p>
                      <p className="text-[11px] text-[#8f8d87] tabular-nums">
                        {formatFCFA(product.sellPrice, 'F')} · alerte{' '}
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
                        className={`font-mono text-[12.5px] font-bold tabular-nums ${
                          low ? 'text-[#b42318]' : 'text-[#171715]'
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

      {/* SaaS Recent Activity Data Table */}
      <section className="zando-surface overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-[#171715]/[0.07] bg-[#fafaf8] px-5 py-3">
          <h2 className="text-[14px] font-bold tracking-[-0.01em] text-[#171715]">
            Activité récente
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('history')}
            className="text-[12.5px] font-semibold text-[#3D7A3E] hover:underline hover:underline-offset-4"
          >
            Voir l&apos;historique
          </button>
        </div>

        {recentActivity.length === 0 ? (
          <p className="px-5 py-6 text-center text-[13px] text-[#5f5e59]">
            Vos dernières ventes, approvisionnements et dépenses s&apos;afficheront ici.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-[#171715]/[0.06] bg-white text-[11px] font-medium text-[#8f8d87]">
                <tr>
                  <th className="py-2 pl-5 pr-3 font-medium">Opération</th>
                  <th className="hidden px-3 py-2 font-medium sm:table-cell">Détail</th>
                  <th className="px-3 py-2 text-right font-medium">Montant</th>
                  <th className="py-2 pl-3 pr-5 text-right font-medium">Heure</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171715]/[0.06]">
                {recentActivity.map((row) => {
                  const Icon =
                    row.kind === 'sale'
                      ? ArrowDownLeft
                      : row.kind === 'debt'
                      ? Clock
                      : row.kind === 'purchase'
                      ? ArrowUpRight
                      : Receipt;
                  const badgeCls =
                    row.kind === 'sale'
                      ? 'bg-[#eff4ee] text-[#3D7A3E]'
                      : row.kind === 'debt'
                      ? 'bg-[#fdf4f3] text-[#b42318]'
                      : 'bg-[#faf6ee] text-[#9a5b13]';
                  return (
                    <tr
                      key={row.id}
                      className="transition hover:bg-[#fafaf8]"
                    >
                      <td className="py-2.5 pl-5 pr-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${badgeCls}`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#171715]">
                              {row.title}
                            </p>
                            <p className="truncate text-[11.5px] text-[#8f8d87] sm:hidden">
                              {row.meta}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-3 py-2.5 text-[#5f5e59] sm:table-cell">
                        {row.meta}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${
                          row.kind === 'sale'
                            ? 'text-[#3D7A3E]'
                            : row.kind === 'debt'
                            ? 'text-[#b42318]'
                            : 'text-[#171715]'
                        }`}
                      >
                        {formatFCFA(row.amount, 'F')}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono text-[11.5px] text-[#8f8d87] tabular-nums">
                        {formatFrenchTime(row.date)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Résumé de la semaine (fonction réelle Plus, prêt à partager) */}
      <section
        className="zando-surface p-5"
        aria-label="Résumé de la semaine"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#171715]">
              Résumé de la semaine
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#5f5e59]">
              Tes chiffres des 7 derniers jours, prêts à copier ou envoyer sur WhatsApp.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const text = [
                  `Résumé Zando (7 jours) — ${data.settings.shopName || 'Ma boutique'}`,
                  `Ventes : ${formatFCFA(weekly.weekSales, 'FCFA')}`,
                  `Dépenses : ${formatFCFA(weekly.weekExpenses, 'FCFA')}`,
                  `Bénéfice net : ${formatFCFA(weekly.weekProfit, 'FCFA')}`,
                  `Dettes à encaisser : ${formatFCFA(unpaid.total, 'FCFA')}`,
                  topProducts[0]
                    ? `Top produit : ${topProducts[0].productName} (${formatFCFA(topProducts[0].revenue, 'FCFA')})`
                    : '',
                ]
                  .filter(Boolean)
                  .join('\n');
                void navigator.clipboard?.writeText(text).catch(() => {});
                setSummaryCopied(true);
                window.setTimeout(() => setSummaryCopied(false), 2000);
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#171715]/12 bg-white px-3 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2]"
            >
              {summaryCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#3D7A3E]" />
                  <span>Copié</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#5f5e59]" />
                  <span>Copier</span>
                </>
              )}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                [
                  `Résumé Zando (7 jours) — ${data.settings.shopName || 'Ma boutique'}`,
                  `Ventes : ${formatFCFA(weekly.weekSales, 'FCFA')}`,
                  `Dépenses : ${formatFCFA(weekly.weekExpenses, 'FCFA')}`,
                  `Bénéfice net : ${formatFCFA(weekly.weekProfit, 'FCFA')}`,
                  `Dettes à encaisser : ${formatFCFA(unpaid.total, 'FCFA')}`,
                  topProducts[0]
                    ? `Top produit : ${topProducts[0].productName} (${formatFCFA(topProducts[0].revenue, 'FCFA')})`
                    : '',
                ]
                  .filter(Boolean)
                  .join('\n')
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#3D7A3E] px-3 text-[12.5px] font-semibold text-white transition hover:bg-[#2f6030]"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#171715]/[0.07] bg-[#f7f6f3] p-3">
            <dt className="text-[11px] font-medium text-[#8f8d87]">Ventes (7j)</dt>
            <dd className="mt-1 font-mono text-[15px] font-bold text-[#171715] tabular-nums">
              {formatFCFA(weekly.weekSales, 'F')}
            </dd>
          </div>
          <div className="rounded-xl border border-[#171715]/[0.07] bg-[#f7f6f3] p-3">
            <dt className="text-[11px] font-medium text-[#8f8d87]">Dépenses (7j)</dt>
            <dd className="mt-1 font-mono text-[15px] font-bold text-[#171715] tabular-nums">
              {formatFCFA(weekly.weekExpenses, 'F')}
            </dd>
          </div>
          <div className="rounded-xl border border-[#171715]/[0.07] bg-[#eff4ee] p-3">
            <dt className="text-[11px] font-medium text-[#2f6030]">Bénéfice net</dt>
            <dd
              className={`mt-1 font-mono text-[15px] font-bold tabular-nums ${
                weekly.weekProfit >= 0 ? 'text-[#2f6030]' : 'text-[#b42318]'
              }`}
            >
              {formatFCFA(weekly.weekProfit, 'F')}
            </dd>
          </div>
          <div className="rounded-xl border border-[#171715]/[0.07] bg-[#f7f6f3] p-3">
            <dt className="text-[11px] font-medium text-[#8f8d87]">Dettes ouvertes</dt>
            <dd className="mt-1 font-mono text-[15px] font-bold text-[#b42318] tabular-nums">
              {formatFCFA(unpaid.total, 'F')}
            </dd>
          </div>
        </dl>
      </section>

      {onOpenReferral && (
        <button
          type="button"
          onClick={onOpenReferral}
          className="zando-surface flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-[#fafaf8]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eff4ee] text-[#3D7A3E]">
              <Gift className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-[#171715]">
                Inviter un boutiquier · +30 jours offerts
              </p>
              <p className="truncate text-[12px] text-[#5f5e59]">
                Partagez votre code unique : vous et votre filleul gagnez 30 jours Plus dès sa 5e vente.
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-[#3D7A3E]" />
        </button>
      )}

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
