'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  Check,
  Download,
  Lock,
  MessageSquare,
  Mic,
  WifiOff,
} from 'lucide-react';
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

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('install') === '1') {
      navigate('/installer', { replace: true });
      return;
    }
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
    <div className="flex min-h-screen flex-col bg-[#f5f5f2] text-[#171715]">
      <MarketingHeader />

      <main className="mx-auto w-full max-w-[1200px] flex-1 space-y-6 px-4 py-7 sm:px-6 lg:space-y-8 lg:px-8 lg:py-10">
        {/* === 1. FLAGSHIP SAAS HERO === */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
          className="zando-surface overflow-hidden"
        >
          <div className="grid items-stretch lg:grid-cols-12">
            {/* Left Value Prop */}
            <div className="flex flex-col justify-between p-7 sm:p-10 lg:col-span-6 lg:border-r lg:border-[#171715]/[0.08] lg:p-12">
              <div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] font-medium text-[#5f5e59] sm:text-[12.5px]">
                  <BrandLogo size={26} />
                  <span>Niamey</span>
                  <span aria-hidden="true" className="text-[#b8b6af]">·</span>
                  <span>FCFA</span>
                  <span aria-hidden="true" className="text-[#b8b6af]">·</span>
                  <span>FR, haoussa et zarma</span>
                </div>

                <h1 className="mt-7 text-[36px] font-extrabold leading-[1.06] tracking-[-0.038em] text-[#171715] sm:text-[46px] lg:text-[52px] [text-wrap:balance]">
                  Le logiciel de caisse{' '}
                  <span className="font-serif font-medium italic tracking-[-0.01em] text-[#3D7A3E]">
                    en une phrase
                  </span>
                  .
                </h1>
                <p className="mt-5 max-w-[490px] text-[16px] leading-[1.6] text-[#5f5e59]">
                  Dictez vos ventes, crédits clients, arrivages et dépenses au
                  comptoir. Zando calcule vos marges en FCFA, suit les impayés
                  et reste accessible même sans Internet.
                </p>
              </div>

              <div className="mt-7 flex flex-col gap-2.5 sm:mt-9 sm:flex-row sm:flex-wrap sm:items-center">
                <Link
                  to="/connexion"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#3D7A3E] px-5 text-[14px] font-semibold text-white shadow-[0_1px_2px_rgba(23,23,21,0.12),0_4px_12px_-4px_rgba(61,122,62,0.45)] transition hover:bg-[#2f6030] sm:min-h-[44px]"
                >
                  <span>Démarrer gratuitement</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/installer"
                  className="inline-flex min-h-[46px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#171715]/12 bg-white px-4 text-[14px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] sm:min-h-[44px]"
                >
                  <Download className="h-4 w-4 text-[#3D7A3E]" />
                  <span>Installer l&apos;app</span>
                </Link>
              </div>
            </div>

            {/* Right Interactive SaaS Dashboard Preview Window */}
            <div className="zando-hero-stage zando-tilt-stage flex flex-col justify-center p-5 sm:p-8 lg:col-span-6 lg:p-10">
              <div className="zando-tilt-card overflow-hidden rounded-xl border border-[#171715]/10 bg-white">
                {/* Browser-style SaaS titlebar */}
                <div className="flex items-center justify-between gap-2 border-b border-[#171715]/[0.07] bg-[#fafaf8] px-3.5 py-2.5 sm:px-4">
                  <div className="flex min-w-0 items-center gap-2">
                    <BrandLogo size={18} />
                    <span className="truncate text-[12px] font-semibold text-[#171715]">
                      Épicerie Plateau
                    </span>
                    <span className="hidden truncate text-[11px] text-[#8f8d87] sm:inline">
                      / Tableau de bord
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[10.5px] font-medium text-[#3D7A3E]">
                    Synchronisé
                  </span>
                </div>

                {/* Live-looking Mini KPI Row */}
                <div className="grid grid-cols-3 divide-x divide-[#171715]/[0.07] border-b border-[#171715]/[0.07]">
                  <div className="p-3.5">
                    <p className="text-[10.5px] font-medium text-[#8f8d87]">
                      Ventes du jour
                    </p>
                    <p className="mt-1 font-mono text-[15px] font-bold tracking-[-0.02em] text-[#171715] tabular-nums">
                      47&nbsp;800&nbsp;F
                    </p>
                  </div>
                  <div className="p-3.5">
                    <p className="text-[10.5px] font-medium text-[#8f8d87]">
                      Bénéfice (7j)
                    </p>
                    <p className="mt-1 font-mono text-[15px] font-bold tracking-[-0.02em] text-[#3D7A3E] tabular-nums">
                      184&nbsp;500&nbsp;F
                    </p>
                  </div>
                  <div className="p-3.5">
                    <p className="text-[10.5px] font-medium text-[#8f8d87]">
                      Crédits ouverts
                    </p>
                    <p className="mt-1 font-mono text-[15px] font-bold tracking-[-0.02em] text-[#b42318] tabular-nums">
                      38&nbsp;800&nbsp;F
                    </p>
                  </div>
                </div>

                {/* Photo + Voice Capture Row */}
                <div className="grid gap-3.5 p-4 sm:grid-cols-12">
                  <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-[#171715]/[0.08] bg-[#e9e4db] sm:col-span-5">
                    <img
                      src="/images/zando-hero-counter.jpg"
                      alt="Comptoir d'épicerie à Niamey avec téléphone et cahier de gestion"
                      loading="eager"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex flex-col justify-between gap-2 sm:col-span-7">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#171715]">
                        <Mic className="h-3.5 w-3.5 text-[#3D7A3E]" />
                        <span>Dictée traitée</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#3D7A3E]">
                        <Check className="h-3 w-3" />
                        <span>Validé</span>
                      </span>
                    </div>
                    <p className="text-[13px] font-semibold leading-snug text-[#171715]">
                      « Moussa a pris 2 sacs de riz, il a versé 10&nbsp;000&nbsp;F »
                    </p>
                    <div className="grid grid-cols-7 items-end gap-1 pt-1">
                      {WEEK_PREVIEW.map((bar) => (
                        <div
                          key={bar.day}
                          className={`rounded-t-[3px] ${
                            bar.today ? 'bg-[#3D7A3E]' : 'bg-[#e6e5df]'
                          }`}
                          style={{ height: `${Math.max(10, Math.round(bar.pct * 0.34))}px` }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Attached SaaS Proof Strip */}
          <div className="grid grid-cols-2 divide-y divide-[#171715]/[0.07] border-t border-[#171715]/[0.08] bg-[#fafaf8] lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {[
              { title: '3 langues comprises', sub: 'Français, haoussa et zarma' },
              { title: 'Mode hors ligne complet', sub: 'File d’attente automatique' },
              { title: 'Gratuit pour démarrer', sub: '1 boutique sans limite de durée' },
              { title: 'Données isolées', sub: 'Cloud chiffré & export CSV' },
            ].map((stat, idx) => (
              <div
                key={stat.title}
                className={`px-6 py-4 ${idx % 2 === 1 ? 'border-l border-[#171715]/[0.07] lg:border-l-0' : ''}`}
              >
                <p className="text-[13.5px] font-bold tracking-[-0.01em] text-[#171715]">
                  {stat.title}
                </p>
                <p className="mt-0.5 text-[12px] text-[#5f5e59]">{stat.sub}</p>
              </div>
            ))}
          </div>
        </motion.section>

        {/* === 2. INTERACTIVE SAAS WORKBENCH === */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          aria-label="Simulateur interactif de saisie Zando"
          className="zando-surface overflow-hidden"
        >
          <div className="flex flex-col gap-4 border-b border-[#171715]/[0.08] bg-[#fafaf8] px-6 py-5 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-[490px]">
              <h2 className="text-[21px] font-extrabold leading-[1.15] tracking-[-0.025em] text-[#171715] sm:text-[24px]">
                Voyez comment Zando range vos phrases.
              </h2>
              <p className="mt-1 text-[13.5px] text-[#5f5e59]">
                Parcourez des opérations réelles ou testez directement la vôtre.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Exemples d'opérations"
              className="flex flex-wrap gap-1 rounded-lg border border-[#171715]/10 bg-white p-1"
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
                    className={`min-h-[34px] whitespace-nowrap rounded-md px-3 text-[12.5px] font-semibold transition ${
                      isSelected
                        ? 'bg-[#171715] text-white'
                        : 'text-[#5f5e59] hover:bg-[#f5f5f2] hover:text-[#171715]'
                    }`}
                  >
                    {item.tab}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid lg:grid-cols-12">
            <div className="flex flex-col justify-between border-b border-[#171715]/[0.08] bg-white p-6 sm:p-8 lg:col-span-5 lg:border-b-0 lg:border-r">
              <div>
                <div className="flex items-center justify-between text-[12px] font-medium text-[#5f5e59]">
                  <span className="inline-flex items-center gap-1.5">
                    <Mic className="h-3.5 w-3.5 text-[#3D7A3E]" />
                    <span>Message au comptoir</span>
                  </span>
                  <span className="font-mono tabular-nums">{active.time}</span>
                </div>

                <p className="mt-4 text-[19px] font-bold leading-[1.35] tracking-[-0.02em] text-[#171715]">
                  « {active.spoken} »
                </p>

                <p className="mt-3 text-[13.5px] leading-relaxed text-[#5f5e59]">
                  {active.note}
                </p>
              </div>

              <form onSubmit={handlePromptSubmit} className="mt-7 space-y-2">
                <label
                  htmlFor="landing-prompt-input"
                  className="block text-[12.5px] font-semibold text-[#171715]"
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
                    className="min-h-[42px] min-w-0 flex-1 rounded-lg border border-[#171715]/14 bg-[#f5f5f2] px-3.5 text-[14px] text-[#171715] placeholder:text-[#8f8d87] focus:border-[#3D7A3E] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#3D7A3E] px-4 text-[13.5px] font-semibold text-white transition hover:bg-[#2f6030]"
                  >
                    <span>Ouvrir</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </div>

            <div className="flex flex-col justify-between bg-[#fafaf8] p-6 sm:p-8 lg:col-span-7">
              <div>
                <div className="flex items-baseline justify-between border-b border-[#171715]/[0.08] pb-3">
                  <h3 className="text-[14px] font-bold text-[#171715]">
                    Proposition avant validation
                  </h3>
                  <span className="font-mono text-[11.5px] font-medium text-[#5f5e59]">
                    {active.kind}
                  </span>
                </div>

                <div className="divide-y divide-[#171715]/[0.07]">
                  {active.rows.map((row) => (
                    <div
                      key={row.label}
                      className="grid grid-cols-[1fr_auto] items-baseline gap-4 py-3.5"
                    >
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[#171715]">
                          {row.label}
                        </p>
                        <p className="mt-0.5 text-[12.5px] leading-snug text-[#5f5e59]">
                          {row.detail}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-[13px] font-semibold tabular-nums ${
                          row.tone === 'positive'
                            ? 'text-[#3D7A3E]'
                            : row.tone === 'debt'
                            ? 'text-[#b42318]'
                            : row.tone === 'warn'
                            ? 'text-[#9a5b13]'
                            : 'text-[#171715]'
                        }`}
                      >
                        {row.amount}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[#171715]/[0.08] pt-3.5">
                <span className="text-[13px] font-medium text-[#5f5e59]">
                  {active.totalLabel}
                </span>
                <span className="font-mono text-[20px] font-bold tracking-[-0.025em] text-[#171715] tabular-nums">
                  {active.totalValue}
                </span>
              </div>
            </div>
          </div>
        </motion.section>

        {/* === 3. SAAS CAPABILITIES BENTO === */}
        <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: MessageSquare,
              title: 'Assistant complet',
              desc: 'Dictée vocale, lecture à voix haute, commande fournisseur et bilans chiffrés.',
            },
            {
              icon: BarChart3,
              title: 'Marges en temps réel',
              desc: 'Chaque vente calcule votre vraie marge brute après déduction des dépenses.',
            },
            {
              icon: WifiOff,
              title: 'Fiable hors réseau',
              desc: 'Consultez votre stock et enregistrez vos ventes même sans connexion.',
            },
            {
              icon: Lock,
              title: 'Contrôle total',
              desc: 'Aucune ligne n’est enregistrée sans votre validation explicite.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="zando-surface-interactive p-6">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#eff4ee] text-[#3D7A3E]">
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <h3 className="mt-4 text-[15.5px] font-bold tracking-[-0.015em] text-[#171715]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#5f5e59]">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </section>

        {/* === 4. SHOP REALITY + WEEKLY LEDGER PREVIEW === */}
        <section className="zando-surface grid overflow-hidden lg:grid-cols-12">
          <div className="border-b border-[#171715]/[0.08] p-6 sm:p-7 lg:col-span-6 lg:border-b-0 lg:border-r">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-[#171715]/[0.08] bg-[#e9e4db]">
              <img
                src="/images/zando-shop-shelves.jpg"
                alt="Rayons organisés d'une boutique moderne"
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <p className="mt-3.5 text-[13.5px] leading-relaxed text-[#5f5e59]">
              Chaque produit garde son stock exact, son prix d&apos;achat et
              une alerte automatique avant la rupture — prêt à envoyer au
              fournisseur en un clic.
            </p>
          </div>

          <div className="flex flex-col justify-between bg-[#fafaf8] p-6 sm:p-7 lg:col-span-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-[12.5px] font-medium text-[#5f5e59]">
                  Suivi hebdomadaire · Bénéfice net cumulé
                </p>
                <p className="mt-1 font-mono text-[28px] font-bold tracking-[-0.03em] text-[#171715] tabular-nums">
                  184&nbsp;500&nbsp;FCFA
                </p>
              </div>
              <span className="font-mono text-[11.5px] font-semibold text-[#3D7A3E]">
                Marge réelle − dépenses
              </span>
            </div>

            <div className="relative mt-7 grid h-[142px] grid-cols-7 items-end gap-2.5 border-t border-[#171715]/[0.08] pt-5">
              {WEEK_PREVIEW.map((bar) => (
                <div
                  key={bar.day}
                  className="flex h-full flex-col items-center justify-end gap-2"
                >
                  <div
                    className={`w-full rounded-t-md transition-all ${
                      bar.today
                        ? 'bg-gradient-to-b from-[#4c944d] to-[#2f6030]'
                        : 'bg-[#e3e2dc]'
                    }`}
                    style={{ height: `${bar.pct}%` }}
                    title={`${bar.day} : ${bar.amount} FCFA`}
                  />
                  <span
                    className={`font-mono text-[11px] ${
                      bar.today
                        ? 'font-bold text-[#3D7A3E]'
                        : 'text-[#8f8d87]'
                    }`}
                  >
                    {bar.day}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* === 5. FLAGSHIP DARK SAAS FINAL CTA === */}
        <section className="zando-dark-panel flex flex-col items-start justify-between gap-6 rounded-xl p-8 text-white sm:flex-row sm:items-center sm:p-10">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white p-1.5">
              <BrandLogo size={32} />
            </div>
            <div>
              <h2 className="text-[24px] font-extrabold tracking-[-0.025em] text-white sm:text-[28px]">
                Ouvrez votre boutique sur Zando.
              </h2>
              <p className="mt-1.5 max-w-[460px] text-[14.5px] text-white/75">
                Gratuit pour une boutique. Passez en multi-boutiques dès que
                vous ouvrez un second point de vente.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/installer"
              className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 bg-white/10 px-4 text-[13.5px] font-semibold text-white transition hover:bg-white/15"
            >
              <Download className="h-4 w-4" />
              <span>Installer l&apos;app</span>
            </Link>
            <Link
              to="/connexion"
              className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#3D7A3E] px-5 text-[13.5px] font-semibold text-white transition hover:bg-[#4b914c]"
            >
              <span>Créer ma boutique</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
