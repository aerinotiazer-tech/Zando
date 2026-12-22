import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Award, Check, Gift, MessageCircle, Wallet } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { MarketingHeader } from '@/components/MarketingHeader';
import { MarketingFooter } from '@/components/MarketingFooter';

const PROGRAMS = [
  {
    name: 'Inviter un boutiquier',
    audience: 'Pour chaque boutiquier inscrit sur Zando',
    reward: '+30 jours',
    period: 'offerts pour vous et votre filleul',
    featured: false,
    points: [
      'Chaque compte reçoit un code unique de 6 caractères dès l’inscription',
      'Partagez votre lien ou votre code en 1 clic sur WhatsApp',
      'Votre filleul devient actif dès qu’il enregistre 5 ventes',
      '+30 jours Pro crédités automatiquement pour chacun (max 10 par mois)',
    ],
    ctaLabel: 'Inviter un boutiquier',
    to: '/app?open=referral',
  },
  {
    name: 'Comptes Ambassadeurs',
    audience: 'Agents terrain et partenaires de marché',
    reward: '10 ventes',
    period: 'pour valider une boutique active par semaine',
    featured: true,
    points: [
      'Suivi clair sur votre page dédiée « Mes boutiques »',
      'Nombre de boutiques inscrites et actives classé par semaine',
      'Calcul simple de vos commissions avec l’équipe Zando',
      'Statut activé directement par l’administrateur Zando',
    ],
    ctaLabel: 'Voir mes boutiques',
    to: '/mes-boutiques',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Récupérez votre code unique',
    desc: 'Connectez-vous à Zando et ouvrez « Inviter un boutiquier » dans le menu pour copier votre code de 6 caractères ou votre lien.',
  },
  {
    num: '02',
    title: 'Partagez sur WhatsApp ou sur le marché',
    desc: 'Envoyez le message prérempli ou saisissez votre code lors de l’inscription d’un ami boutiquier.',
  },
  {
    num: '03',
    title: 'Débloquez +30 jours offerts',
    desc: 'Dès la 5e vente réelle enregistrée par votre filleul, +30 jours offerts sont ajoutés des deux côtés.',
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
