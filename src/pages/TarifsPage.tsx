import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { MarketingHeader } from '@/components/MarketingHeader';
import { MarketingFooter } from '@/components/MarketingFooter';

const PLANS = [
  {
    name: 'Gratuit',
    audience: 'Pour démarrer une boutique',
    price: '0 FCFA',
    period: 'sans limite de durée',
    dark: false,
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
    dark: true,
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
    <div className="flex min-h-screen flex-col bg-[#faf8f5] text-[#171614]">
      <MarketingHeader />

      <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8">
        <div className="relative border border-[#171614]/[0.1] bg-white">
          <span className="zando-crosshair pointer-events-none absolute left-0 top-0" />
          <span className="zando-crosshair pointer-events-none absolute right-0 top-0" />

          <div className="border-b border-[#171614]/[0.1] px-7 py-10 sm:px-10 lg:px-12">
            <p className="font-mono text-[12px] text-[#5c5953]">
              Tarification transparente
            </p>
            <h1 className="mt-3 text-[34px] font-extrabold leading-[1.06] tracking-[-0.035em] text-[#171614] sm:text-[46px]">
              Des tarifs clairs,{' '}
              <span className="font-serif font-medium italic text-[#1b4d32]">
                en FCFA
              </span>
              .
            </h1>
            <p className="mt-3 max-w-[580px] text-[16px] leading-relaxed text-[#5c5953]">
              Démarrez gratuitement avec votre première boutique, puis passez au
              multi-boutiques dès que vous ouvrez d&apos;autres points de vente.
            </p>
          </div>

          <section className="relative grid divide-y divide-[#171614]/[0.1] md:grid-cols-2 md:divide-x md:divide-y-0">
            <span className="zando-crosshair pointer-events-none absolute bottom-0 left-0" />
            <span className="zando-crosshair pointer-events-none absolute bottom-0 right-0" />

            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`flex flex-col justify-between p-7 sm:p-10 ${
                  plan.dark ? 'bg-[#141513] text-[#faf8f5]' : 'bg-white text-[#171614]'
                }`}
              >
                <div>
                  <p
                    className={`text-[13px] font-medium ${
                      plan.dark ? 'text-white/60' : 'text-[#5c5953]'
                    }`}
                  >
                    {plan.audience}
                  </p>
                  <h2 className="mt-1 text-[22px] font-bold tracking-[-0.02em]">
                    {plan.name}
                  </h2>
                  <div
                    className={`mt-5 flex items-baseline gap-2.5 border-b pb-5 ${
                      plan.dark ? 'border-white/15' : 'border-[#171614]/[0.1]'
                    }`}
                  >
                    <span className="font-mono text-[34px] font-bold leading-none tracking-[-0.03em] tabular-nums">
                      {plan.price}
                    </span>
                    <span
                      className={`text-[13.5px] ${
                        plan.dark ? 'text-white/60' : 'text-[#5c5953]'
                      }`}
                    >
                      {plan.period}
                    </span>
                  </div>

                  <ul className="mt-6 space-y-3.5">
                    {plan.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2.5 text-[14.5px] font-medium"
                      >
                        <Check
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            plan.dark ? 'text-[#7ad498]' : 'text-[#1b4d32]'
                          }`}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  <Link
                    to={plan.to}
                    className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg px-5 text-[14px] font-semibold transition ${
                      plan.dark
                        ? 'bg-[#faf8f5] text-[#171614] hover:bg-white'
                        : 'bg-[#171614] text-[#faf8f5] hover:bg-black'
                    }`}
                  >
                    <span>{plan.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            ))}
          </section>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
