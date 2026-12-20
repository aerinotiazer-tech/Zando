import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Award, Check, Gift, MessageCircle, Wallet } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { MarketingHeader } from '@/components/MarketingHeader';
import { MarketingFooter } from '@/components/MarketingFooter';

const PROGRAMS = [
  {
    name: 'Parrainage Commerçants',
    audience: 'Pour chaque boutiquier déjà inscrit sur Zando',
    reward: '+30 jours Pro',
    period: 'par boutique invitée et activée',
    featured: false,
    points: [
      'Votre filleul reçoit 14 jours Pro offerts à l’ouverture',
      'Lien personnel prêt à partager en 1 clic sur WhatsApp',
      'Palier 3 filleuls : +90 jours Pro et 2 500 FCFA bonus',
      'Palier 5 filleuls : accès direct au statut Ambassadeur',
    ],
    ctaLabel: 'Inviter depuis mon compte',
    to: '/app?open=referral',
  },
  {
    name: 'Programme Ambassadeurs',
    audience: 'Créateurs TikTok, Facebook et agents de marché',
    reward: '1 000 FCFA',
    period: 'par boutique active + 20 % sur les plans Pro',
    featured: true,
    points: [
      'Code promo personnalisé (ex. NIAMEY10 ou votre prénom)',
      '1 000 FCFA crédités dès qu’un commerçant crée sa boutique',
      '20 % récurrents sur chaque passage au plan Pro (5 000 FCFA)',
      'Retraits rapides dès 1 000 FCFA via Airtel Money, Moov Money, Nita ou Amana',
    ],
    ctaLabel: 'Devenir Ambassadeur',
    to: '/app?open=referral',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Activez votre code',
    desc: 'Connectez-vous à Zando et ouvrez Paramètres → Parrainage pour récupérer votre lien ou demander un code personnalisé.',
  },
  {
    num: '02',
    title: 'Partagez sur le terrain ou en ligne',
    desc: 'Montrez la dictée vocale en français, haoussa ou zarma en boutique, sur WhatsApp ou en vidéo TikTok.',
  },
  {
    num: '03',
    title: 'Encaissez vos récompenses',
    desc: 'Suivez chaque boutique inscrite en direct et demandez votre retrait FCFA dès 1 000 FCFA.',
  },
];

export function AmbassadeursPage() {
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
          <section className="zando-surface p-7 sm:p-10">
            <div className="flex items-center gap-2.5">
              <BrandLogo size={26} />
              <p className="font-mono text-[12px] text-[#6b6963]">
                Parrainage &amp; Ambassadeurs · Niger &amp; Afrique de l&apos;Ouest
              </p>
            </div>
            <h1 className="mt-3 max-w-[680px] text-[32px] font-extrabold leading-[1.08] tracking-[-0.032em] text-[#23221f] [text-wrap:balance] sm:text-[42px]">
              Faites connaître Zando, gagnez des{' '}
              <span className="font-serif font-medium italic text-[#3D7A3E]">
                récompenses en FCFA
              </span>
              .
            </h1>
            <p className="mt-3 max-w-[600px] text-[15.5px] leading-relaxed text-[#6b6963]">
              Aidez les commerçants de votre quartier ou votre audience en ligne
              à remplacer leur cahier papier par la voix, et recevez du temps Pro
              ou des commissions payées par Mobile Money, Nita ou Amana.
            </p>
          </section>

          <section className="grid gap-5 md:grid-cols-2">
            {PROGRAMS.map((prog) => (
              <div
                key={prog.name}
                className={`flex flex-col justify-between rounded-xl border p-7 sm:p-8 ${
                  prog.featured
                    ? 'border-[#3D7A3E]/30 bg-white shadow-[0_1px_3px_rgba(61,122,62,0.08)]'
                    : 'border-[#37352f]/10 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-medium text-[#6b6963]">
                      {prog.audience}
                    </p>
                    {prog.featured ? (
                      <Award className="h-4.5 w-4.5 shrink-0 text-[#3D7A3E]" />
                    ) : (
                      <Gift className="h-4.5 w-4.5 shrink-0 text-[#3D7A3E]" />
                    )}
                  </div>
                  <h2 className="mt-1.5 text-[22px] font-bold tracking-[-0.02em] text-[#23221f]">
                    {prog.name}
                  </h2>

                  <div className="mt-5 flex flex-wrap items-baseline gap-2.5 border-b border-[#37352f]/10 pb-5">
                    <span className="font-mono text-[30px] font-bold leading-none tracking-[-0.03em] text-[#23221f] tabular-nums">
                      {prog.reward}
                    </span>
                    <span className="text-[13px] text-[#6b6963]">
                      {prog.period}
                    </span>
                  </div>

                  <ul className="mt-6 space-y-3">
                    {prog.points.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2.5 text-[14.5px] font-medium text-[#23221f]"
                      >
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A3E]" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to={prog.to}
                  className={`mt-8 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-5 text-[14px] font-semibold transition ${
                    prog.featured
                      ? 'bg-[#3D7A3E] text-white hover:bg-[#316432]'
                      : 'border border-[#37352f]/15 bg-[#f7f6f3] text-[#23221f] hover:bg-[#eeece6]'
                  }`}
                >
                  <span>{prog.ctaLabel}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ))}
          </section>

          <section className="zando-surface p-7 sm:p-9">
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#23221f]">
              Comment démarrer en 3 minutes
            </h2>
            <div className="mt-5 grid gap-6 md:grid-cols-3">
              {STEPS.map((step) => (
                <div key={step.num} className="space-y-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#3D7A3E]/25 bg-[#eff4ee] font-mono text-[11px] font-bold text-[#3D7A3E]">
                    {step.num}
                  </span>
                  <h3 className="text-[14.5px] font-bold text-[#23221f]">
                    {step.title}
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#6b6963]">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-7 flex flex-col gap-3 border-t border-[#37352f]/10 pt-5 text-[13px] text-[#6b6963] sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 shrink-0 text-[#3D7A3E]" />
                <span>
                  Paiements disponibles : Airtel Money · Moov Money · Nita · Amana
                </span>
              </div>
              <Link
                to="/app?open=referral"
                className="inline-flex items-center gap-1.5 font-semibold text-[#3D7A3E] hover:underline"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Ouvrir mon espace Parrainage</span>
              </Link>
            </div>
          </section>
        </motion.div>
      </main>

      <MarketingFooter />
    </div>
  );
}
