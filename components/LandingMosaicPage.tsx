'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Mic } from 'lucide-react';
import { dataLayer } from '@/lib/dataLayer';
import { BrandLogo } from './BrandLogo';
import { MarketingHeader } from './MarketingHeader';
import { MarketingFooter } from './MarketingFooter';

interface LedgerRow {
  label: string;
  detail: string;
  amount: string;
  tone?: 'default' | 'positive' | 'warn' | 'debt';
}

interface LedgerExample {
  id: string;
  tab: string;
  spoken: string;
  kind: string;
  time: string;
  note: string;
  rows: LedgerRow[];
  totalLabel: string;
  totalValue: string;
}

const EXAMPLES: LedgerExample[] = [
  {
    id: 'product',
    tab: 'Nouveau produit',
    spoken:
      'Ajoute 12 boîtes de Café 250g, acheté 1\u00A0500\u00A0F, vendu 2\u00A0000\u00A0F, alerte à 4.',
    kind: 'Fiche stock',
    time: '14:34',
    note: 'Ajouté au catalogue dès que vous confirmez la fiche.',
    rows: [
      { label: 'Produit', detail: 'Café 250g · boîte', amount: '12 en stock' },
      { label: 'Prix d’achat', detail: 'Coût unitaire', amount: '1\u00A0500\u00A0F' },
      {
        label: 'Prix de vente',
        detail: 'Marge +500\u00A0F / boîte',
        amount: '2\u00A0000\u00A0F',
        tone: 'positive',
      },
      {
        label: 'Seuil d’alerte',
        detail: 'Rappel automatique',
        amount: '4 boîtes',
        tone: 'warn',
      },
    ],
    totalLabel: 'Valeur d’achat du lot',
    totalValue: '18\u00A0000\u00A0F',
  },
  {
    id: 'sale',
    tab: 'Vente',
    spoken: "J'ai vendu 3 sacs de riz et 2 bidons d'huile comptant.",
    kind: 'Vente comptant',
    time: '11:20',
    note: 'Stock déduit et marge ajoutée au bénéfice net du jour.',
    rows: [
      { label: 'Riz 25kg', detail: '3 sacs × 15\u00A0000\u00A0F', amount: '45\u00A0000\u00A0F' },
      { label: 'Huile 1L', detail: '2 bidons × 1\u00A0400\u00A0F', amount: '2\u00A0800\u00A0F' },
      {
        label: 'Marge brute estimée',
        detail: 'Calculée sur vos prix d’achat',
        amount: '6\u00A0400\u00A0F',
        tone: 'positive',
      },
    ],
    totalLabel: 'Encaissé comptant',
    totalValue: '47\u00A0800\u00A0F',
  },
  {
    id: 'debt',
    tab: 'Crédit',
    spoken: 'Moussa a pris 1 sac de riz à crédit, il a versé 5\u00A0000\u00A0F d’avance.',
    kind: 'Crédit client',
    time: '10:05',
    note: 'Reste suivi sur la fiche de Moussa avec rappel WhatsApp prêt.',
    rows: [
      { label: 'Client', detail: 'Moussa · 1 sac de riz', amount: '15\u00A0000\u00A0F' },
      {
        label: 'Avance reçue',
        detail: 'Ajoutée à la caisse du jour',
        amount: '5\u00A0000\u00A0F',
        tone: 'positive',
      },
      {
        label: 'Reste à payer',
        detail: 'Ajouté au total impayé',
        amount: '10\u00A0000\u00A0F',
        tone: 'debt',
      },
    ],
    totalLabel: 'Solde ouvert Moussa',
    totalValue: '10\u00A0000\u00A0F',
  },
  {
    id: 'expense',
    tab: 'Dépense',
    spoken: "J'ai payé 5\u00A0000\u00A0F de transport au marché aujourd'hui.",
    kind: 'Charge boutique',
    time: '09:12',
    note: 'Déduit de la marge pour connaître votre vrai bénéfice.',
    rows: [
      {
        label: 'Transport marché',
        detail: 'Catégorie · Transport',
        amount: '5\u00A0000\u00A0F',
        tone: 'warn',
      },
      {
        label: 'Impact bénéfice net',
        detail: 'Semaine en cours',
        amount: '−5\u00A0000\u00A0F',
        tone: 'debt',
      },
    ],
    totalLabel: 'Dépense enregistrée',
    totalValue: '5\u00A0000\u00A0F',
  },
  {
    id: 'reminder',
    tab: 'Relance',
    spoken: 'Prépare un message poli sur WhatsApp pour rappeler sa dette à Aïcha.',
    kind: 'Brouillon WhatsApp',
    time: '16:48',
    note: 'Reprend le solde réel du client sans rien inventer.',
    rows: [
      {
        label: 'Destinataire',
        detail: 'Aïcha · Solde ouvert',
        amount: '8\u00A0400\u00A0F',
        tone: 'debt',
      },
      {
        label: 'Message proposé',
        detail:
          '« Salam Aïcha, petit rappel courtois pour le solde de 8\u00A0400\u00A0F à la boutique. Merci beaucoup et bonne journée. »',
        amount: 'Prêt',
        tone: 'positive',
      },
    ],
    totalLabel: 'Solde rappelé',
    totalValue: '8\u00A0400\u00A0F',
  },
];

const WEEK_PREVIEW = [
  { day: 'Lun', amount: '12 000', pct: 22 },
  { day: 'Mar', amount: '28 500', pct: 38 },
  { day: 'Mer', amount: '54 000', pct: 55 },
  { day: 'Jeu', amount: '82 000', pct: 68 },
  { day: 'Ven', amount: '118 000', pct: 80 },
  { day: 'Sam', amount: '152 000', pct: 91 },
  { day: 'Dim', amount: '184 500', pct: 100, today: true },
];

export function LandingMosaicPage() {
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState<string>('product');
  const [query, setQuery] = useState('');

  // First visit stays on landing; returning merchants go straight to /app dashboard
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('home') === '1') {
      return;
    }
    const snap = dataLayer.getSnapshot();
    const hasShops = dataLayer.getShops().length > 0;
    const enteredBefore =
      window.localStorage.getItem('zando_entered_app_v1') === '1';

    if (snap.settings.onboarded || hasShops || enteredBefore) {
      navigate('/app', { replace: true });
    }
  }, [navigate]);

  const active = EXAMPLES.find((item) => item.id === selectedId) || EXAMPLES[0];

  const handlePromptSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim() || active.spoken;
    const snap = dataLayer.getSnapshot();
    if (snap.settings.onboarded) {
      navigate(`/app?prompt=${encodeURIComponent(trimmed)}`);
      return;
    }
    navigate(`/connexion?prompt=${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#faf8f5] text-[#171614]">
      <MarketingHeader />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8">
        <div className="relative border border-[#171614]/[0.1] bg-white">
          <span className="zando-crosshair pointer-events-none absolute left-0 top-0" />
          <span className="zando-crosshair pointer-events-none absolute right-0 top-0" />

          {/* === 1. HERO BAND === */}
          <section className="grid border-b border-[#171614]/[0.1] lg:grid-cols-12">
            <div className="flex flex-col justify-between p-7 sm:p-10 lg:col-span-7 lg:border-r lg:border-[#171614]/[0.1] lg:p-14">
              <div>
                <div className="flex items-center gap-3">
                  <BrandLogo size={38} />
                  <p className="font-mono text-[12px] tracking-[0.01em] text-[#5c5953]">
                    Niamey · FCFA · Français, haoussa et zarma
                  </p>
                </div>

                <h1 className="mt-7 text-[36px] font-extrabold leading-[1.08] tracking-[-0.035em] text-[#171614] sm:text-[48px] lg:text-[54px] [text-wrap:balance]">
                  Tenez votre caisse{' '}
                  <span className="font-serif font-medium italic tracking-[-0.01em] text-[#1b4d32]">
                    en une phrase
                  </span>
                  , même sans réseau.
                </h1>
                <p className="mt-5 max-w-[520px] text-[16.5px] leading-[1.62] text-[#5c5953]">
                  Au comptoir, vous n&apos;avez pas le temps d&apos;ouvrir des
                  tableaux. Dictez une vente, un crédit client ou un arrivage :
                  Zando range les montants en FCFA et attend votre accord.
                </p>
              </div>

              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Link
                  to="/connexion"
                  className="inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#171614] px-6 text-[14.5px] font-semibold text-[#faf8f5] transition hover:bg-black"
                >
                  <span>Créer ma boutique</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/comment-ca-marche"
                  className="inline-flex min-h-[48px] items-center whitespace-nowrap rounded-lg border border-[#171614]/14 bg-[#faf8f5] px-5 text-[14.5px] font-semibold text-[#171614] transition hover:bg-[#f1ede6]"
                >
                  Voir comment ça marche
                </Link>
              </div>
            </div>

            <div className="relative flex flex-col justify-between bg-[#faf8f5] p-5 sm:p-7 lg:col-span-5">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#171614]/[0.1] bg-[#e9e4db] lg:min-h-[300px]">
                <img
                  src="/images/zando-hero-counter.jpg"
                  alt="Comptoir d'épicerie à Niamey avec téléphone et cahier de gestion"
                  loading="eager"
                  className="h-full w-full object-cover"
                />
              </div>

              {/* Grounded real-world counter slip */}
              <div className="mt-4 rounded-xl border border-[#171614]/[0.1] bg-white p-4">
                <div className="flex items-center justify-between gap-2 text-[12px] text-[#5c5953]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#171614]">
                    <Mic className="h-3.5 w-3.5 text-[#1b4d32]" />
                    <span>Dictée au comptoir</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#1b4d32]">
                    <Check className="h-3.5 w-3.5" />
                    <span>Validé</span>
                  </span>
                </div>
                <p className="mt-2 text-[14px] font-semibold text-[#171614]">
                  « Moussa a pris 2 sacs de riz, il a versé 10&nbsp;000&nbsp;F »
                </p>
                <div className="mt-3 flex items-center justify-between border-t border-[#171614]/[0.08] pt-2.5 text-[12.5px] tabular-nums">
                  <span className="text-[#5c5953]">
                    Encaissé :{' '}
                    <strong className="font-semibold text-[#1b4d32]">
                      10&nbsp;000&nbsp;F
                    </strong>
                  </span>
                  <span className="font-mono font-semibold text-[#b42318]">
                    Reste dû : 20&nbsp;000&nbsp;F
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* === 2. INTERACTIVE COUNTER WORKBENCH === */}
          <section
            aria-label="Simulateur interactif de saisie Zando"
            className="relative border-b border-[#171614]/[0.1]"
          >
            <span className="zando-crosshair pointer-events-none absolute left-0 top-0" />
            <span className="zando-crosshair pointer-events-none absolute right-0 top-0" />

            <div className="flex flex-col gap-5 border-b border-[#171614]/[0.1] bg-[#faf8f5] px-7 py-8 sm:px-10 lg:flex-row lg:items-end lg:justify-between lg:px-14">
              <div className="max-w-[540px]">
                <h2 className="text-[26px] font-extrabold leading-[1.12] tracking-[-0.03em] text-[#171614] sm:text-[32px] [text-wrap:balance]">
                  Voyez comment Zando range vos phrases.
                </h2>
                <p className="mt-2 text-[15px] leading-relaxed text-[#5c5953]">
                  Parcourez des opérations du quotidien ou tapez la vôtre pour
                  l&apos;ouvrir directement dans votre boutique.
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Exemples d'opérations"
                className="flex flex-wrap gap-1 rounded-lg border border-[#171614]/[0.09] bg-white p-1"
              >
                {EXAMPLES.map((item) => {
                  const isSelected = item.id === selectedId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setSelectedId(item.id)}
                      className={`min-h-[34px] whitespace-nowrap rounded-md px-3 text-[13px] font-medium transition ${
                        isSelected
                          ? 'bg-[#171614] text-[#faf8f5]'
                          : 'text-[#5c5953] hover:text-[#171614]'
                      }`}
                    >
                      {item.tab}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid lg:grid-cols-12">
              {/* Left: Merchant input */}
              <div className="flex flex-col justify-between border-b border-[#171614]/[0.1] bg-white p-7 sm:p-10 lg:col-span-5 lg:border-b-0 lg:border-r lg:p-12">
                <div>
                  <div className="flex items-center justify-between text-[12px] font-medium text-[#5c5953]">
                    <span className="inline-flex items-center gap-1.5">
                      <Mic className="h-3.5 w-3.5 text-[#1b4d32]" />
                      <span>Message au comptoir</span>
                    </span>
                    <span className="font-mono tabular-nums">{active.time}</span>
                  </div>

                  <p className="mt-5 text-[20px] font-bold leading-[1.35] tracking-[-0.02em] text-[#171614]">
                    « {active.spoken} »
                  </p>

                  <p className="mt-3.5 text-[14px] leading-relaxed text-[#5c5953]">
                    {active.note}
                  </p>
                </div>

                <form onSubmit={handlePromptSubmit} className="mt-8 space-y-2.5">
                  <label
                    htmlFor="landing-prompt-input"
                    className="block text-[12.5px] font-semibold text-[#171614]"
                  >
                    Essayez avec votre propre phrase
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="landing-prompt-input"
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={active.spoken}
                      className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[#171614]/15 bg-[#faf8f5] px-3.5 text-[14px] text-[#171614] placeholder:text-[#8c877f] focus:border-[#171614] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#171614] px-4 text-[13.5px] font-semibold text-[#faf8f5] transition hover:bg-black"
                    >
                      <span>Ouvrir</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              </div>

              {/* Right: Structured ledger output */}
              <div className="flex flex-col justify-between bg-[#faf8f5]/60 p-7 sm:p-10 lg:col-span-7 lg:p-12">
                <div>
                  <div className="flex items-baseline justify-between border-b border-[#171614]/[0.09] pb-3.5">
                    <h3 className="text-[14.5px] font-bold text-[#171614]">
                      Proposition avant validation
                    </h3>
                    <span className="font-mono text-[12px] font-medium text-[#5c5953]">
                      {active.kind}
                    </span>
                  </div>

                  <div className="divide-y divide-[#171614]/[0.07]">
                    {active.rows.map((row) => (
                      <div
                        key={row.label}
                        className="grid grid-cols-[1fr_auto] items-baseline gap-4 py-4"
                      >
                        <div className="min-w-0">
                          <p className="text-[14.5px] font-semibold text-[#171614]">
                            {row.label}
                          </p>
                          <p className="mt-0.5 text-[13px] leading-snug text-[#5c5953]">
                            {row.detail}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 font-mono text-[13.5px] font-semibold tracking-[-0.015em] tabular-nums ${
                            row.tone === 'positive'
                              ? 'text-[#1b4d32]'
                              : row.tone === 'debt'
                              ? 'text-[#b42318]'
                              : row.tone === 'warn'
                              ? 'text-[#9a5b13]'
                              : 'text-[#171614]'
                          }`}
                        >
                          {row.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[#171614]/[0.1] pt-4">
                  <span className="text-[13px] font-medium text-[#5c5953]">
                    {active.totalLabel}
                  </span>
                  <span className="font-mono text-[22px] font-bold tracking-[-0.025em] text-[#171614] tabular-nums">
                    {active.totalValue}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* === 3. OBSIDIAN EDITORIAL CONTRAST BAND === */}
          <section className="relative grid border-b border-[#171614]/[0.1] bg-[#141513] text-[#faf8f5] lg:grid-cols-12">
            <div className="flex flex-col justify-between border-b border-white/12 p-7 sm:p-10 lg:col-span-5 lg:border-b-0 lg:border-r lg:p-12">
              <div>
                <BrandLogo size={42} />
                <h2 className="mt-6 text-[28px] font-bold leading-[1.14] tracking-[-0.028em] sm:text-[34px] [text-wrap:balance]">
                  Pensé pour un téléphone tenu{' '}
                  <span className="font-serif font-normal italic text-[#7ad498]">
                    d&apos;une seule main
                  </span>
                  .
                </h2>
                <p className="mt-4 text-[15px] leading-relaxed text-white/70">
                  Pas de menus cachés ni de colonnes comptables illisibles.
                  Chaque geste correspond à ce qui se passe vraiment dans une
                  boutique à Niamey.
                </p>
              </div>
              <p className="mt-8 font-mono text-[12px] text-white/50">
                Multi-boutiques · Sauvegarde cloud · Export Excel CSV
              </p>
            </div>

            <div className="divide-y divide-white/12 lg:col-span-7">
              {[
                {
                  num: '01',
                  title: 'Voix naturelle en français, haoussa et zarma',
                  desc: 'Dictez un nouveau produit avec son prix d’achat, son prix de vente et son seuil d’alerte, ou enregistrez cinq ventes d’un coup.',
                },
                {
                  num: '02',
                  title: 'Vos comptes tiennent même si Internet coupe',
                  desc: 'Le tableau de bord reste consultable hors ligne. Vos dictées attendent dans la file d’attente et se synchronisent dès que le réseau revient.',
                },
                {
                  num: '03',
                  title: 'Vous validez chaque ligne avant enregistrement',
                  desc: 'Zando propose toujours une fiche claire avec quantités, client et marge : rien n’entre dans votre caisse sans votre confirmation.',
                },
              ].map((item) => (
                <div
                  key={item.num}
                  className="grid gap-2 p-7 sm:grid-cols-[52px_1fr] sm:p-9"
                >
                  <span className="font-mono text-[13px] font-medium text-[#7ad498]">
                    {item.num}
                  </span>
                  <div>
                    <h3 className="text-[18px] font-bold tracking-[-0.015em] text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-[14.5px] leading-relaxed text-white/70">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* === 4. SHOP REALITY + WEEKLY LEDGER PREVIEW === */}
          <section className="grid border-b border-[#171614]/[0.1] lg:grid-cols-12">
            <div className="border-b border-[#171614]/[0.1] p-6 sm:p-8 lg:col-span-6 lg:border-b-0 lg:border-r lg:p-10">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-[#171614]/[0.1] bg-[#e9e4db]">
                <img
                  src="/images/zando-shop-shelves.jpg"
                  alt="Rayons organisés d'une boutique moderne"
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>
              <p className="mt-4 text-[14px] leading-relaxed text-[#5c5953]">
                Chaque produit garde son stock exact, son historique d&apos;achat
                et une alerte automatique avant la rupture.
              </p>
            </div>

            <div className="flex flex-col justify-between bg-[#faf8f5]/60 p-6 sm:p-8 lg:col-span-6 lg:p-10">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="text-[12.5px] font-medium text-[#5c5953]">
                    Suivi hebdomadaire · Bénéfice net cumulé
                  </p>
                  <p className="mt-1 font-mono text-[30px] font-bold tracking-[-0.03em] text-[#171614] tabular-nums">
                    184&nbsp;500&nbsp;FCFA
                  </p>
                </div>
                <span className="font-mono text-[12px] font-semibold text-[#1b4d32]">
                  Marge réelle − dépenses
                </span>
              </div>

              <div className="mt-8 grid h-[140px] grid-cols-7 items-end gap-2.5 border-t border-[#171614]/[0.08] pt-6">
                {WEEK_PREVIEW.map((bar) => (
                  <div
                    key={bar.day}
                    className="flex h-full flex-col items-center justify-end gap-2"
                  >
                    <div
                      className={`w-full rounded-t-sm ${
                        bar.today ? 'bg-[#1b4d32]' : 'bg-[#e3ded5]'
                      }`}
                      style={{ height: `${bar.pct}%` }}
                      title={`${bar.day} : ${bar.amount} FCFA`}
                    />
                    <span
                      className={`font-mono text-[11px] ${
                        bar.today
                          ? 'font-bold text-[#1b4d32]'
                          : 'text-[#6e6a63]'
                      }`}
                    >
                      {bar.day}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* === 5. QUIET FINAL CTA === */}
          <section className="relative flex flex-col items-start justify-between gap-6 px-7 py-10 sm:flex-row sm:items-center sm:px-10 lg:px-14">
            <span className="zando-crosshair pointer-events-none absolute bottom-0 left-0" />
            <span className="zando-crosshair pointer-events-none absolute bottom-0 right-0" />
            <div>
              <h2 className="text-[24px] font-extrabold tracking-[-0.025em] text-[#171614]">
                Ouvrez votre boutique sur{' '}
                <span className="font-serif font-medium italic text-[#1b4d32]">
                  Zando
                </span>
                .
              </h2>
              <p className="mt-1 text-[14.5px] text-[#5c5953]">
                Gratuit pour une boutique. Passez en multi-boutiques quand votre
                activité grandit.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/tarifs"
                className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-lg border border-[#171614]/14 bg-[#faf8f5] px-5 text-[14px] font-semibold text-[#171614] transition hover:bg-[#f1ede6]"
              >
                Voir les tarifs
              </Link>
              <Link
                to="/connexion"
                className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#171614] px-5 text-[14px] font-semibold text-[#faf8f5] transition hover:bg-black"
              >
                <span>Créer ma boutique</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
