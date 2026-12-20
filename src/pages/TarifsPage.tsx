import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Check } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { MarketingHeader } from '@/components/MarketingHeader';
import { MarketingFooter } from '@/components/MarketingFooter';

const PLANS = [
  {
    name: 'Gratuit',
    audience: 'Pour démarrer une boutique',
    price: '0 FCFA',
    period: 'sans limite de durée',
    featured: false,
    features: [
      '1 boutique complète',
      'Ventes, dettes, paiements partiels et stock',
      'Ajout de produits par la voix ou par texte',
      'Mode hors ligne et file d’attente des messages',
      'Export CSV compatible Excel',
    ],
    ctaLabel: 'Commencer gratuitement',
    to: '/connexion',
  },
  {
    name: 'Pro Multi-Boutiques',
    audience: 'Pour gérer plusieurs points de vente',
    price: '5 000 FCFA',
    period: 'par mois',
    featured: true,
    features: [
      'Boutiques illimitées avec sélecteur rapide',
      'Sauvegarde cloud sécurisée par compte',
      'Suivi du bénéfice net et top produits sur 7 jours',
      'Transcription vocale rapide avec secours automatique',
      'Rappels WhatsApp pré-rédigés avec soldes réels',
    ],
    ctaLabel: 'Ouvrir un compte Pro',
    to: '/connexion',
  },
];

export function TarifsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#f7f6f3] text-[#23221f]">
      <MarketingHeader />

      <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          <div className="zando-surface p-7 sm:p-10">
            <div className="flex items-center gap-2.5">
              <BrandLogo size={26} />
              <p className="font-mono text-[12px] text-[#6b6963]">
                Tarification transparente
              </p>
            </div>
            <h1 className="mt-3 text-[32px] font-extrabold leading-[1.08] tracking-[-0.032em] text-[#23221f] sm:text-[42px]">
              Des tarifs clairs,{' '}
              <span className="font-serif font-medium italic text-[#3D7A3E]">
                en FCFA
              </span>
              .
            </h1>
            <p className="mt-3 max-w-[560px] text-[15.5px] leading-relaxed text-[#6b6963]">
              Démarrez gratuitement avec votre première boutique, puis passez au
              multi-boutiques dès que vous ouvrez d&apos;autres points de vente.
            </p>
          </div>

          <section className="grid gap-5 md:grid-cols-2">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`flex flex-col justify-between rounded-xl border p-7 sm:p-8 ${
                  plan.featured
                    ? 'border-[#3D7A3E]/30 bg-white shadow-[0_1px_3px_rgba(61,122,62,0.08)]'
                    : 'border-[#37352f]/10 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-medium text-[#6b6963]">
                      {plan.audience}
                    </p>
                    {plan.featured && (
                      <span className="rounded-md bg-[#eef4ed] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#3D7A3E]">
                        Recommandé
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1.5 text-[22px] font-bold tracking-[-0.02em] text-[#23221f]">
                    {plan.name}
                  </h2>
                  <div className="mt-5 flex items-baseline gap-2.5 border-b border-[#37352f]/10 pb-5">
                    <span className="font-mono text-[32px] font-bold leading-none tracking-[-0.03em] text-[#23221f] tabular-nums">
                      {plan.price}
                    </span>
                    <span className="text-[13px] text-[#6b6963]">
                      {plan.period}
                    </span>
                  </div>

                  <ul className="mt-6 space-y-3">
                    {plan.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2.5 text-[14.5px] font-medium text-[#23221f]"
                      >
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A3E]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  <Link
                    to={plan.to}
                    className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-5 text-[14px] font-semibold transition ${
                      plan.featured
                        ? 'bg-[#3D7A3E] text-white hover:bg-[#316432]'
                        : 'border border-[#37352f]/15 bg-[#f7f6f3] text-[#23221f] hover:bg-[#efefed]'
                    }`}
                  >
                    <span>{plan.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            ))}
          </section>

          <div className="zando-callout flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <BrandLogo size={32} />
              <div>
                <p className="text-[14.5px] font-bold text-[#23221f]">
                  Envie d&apos;essayer directement sur votre téléphone ?
                </p>
                <p className="text-[13px] text-[#6b6963]">
                  Ouvrez le lien direct d&apos;installation PWA pour Android et iPhone.
                </p>
              </div>
            </div>
            <Link
              to="/installer"
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-[#37352f]/12 bg-white px-4 text-[13.5px] font-semibold text-[#23221f] transition hover:bg-[#efefed]"
            >
              <span>Installer Zando</span>
              <ArrowRight className="h-4 w-4 text-[#3D7A3E]" />
            </Link>
          </div>
        </motion.div>
      </main>

      <MarketingFooter />
    </div>
  );
}
