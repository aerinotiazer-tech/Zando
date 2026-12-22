import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { MarketingHeader } from '@/components/MarketingHeader';
import { MarketingFooter } from '@/components/MarketingFooter';

export function MentionsLegalesPage() {
  return (
    <div className="min-h-screen w-full bg-[#f7f6f3] text-[#23221f]">
      <MarketingHeader />
      <main className="mx-auto w-full max-w-[780px] px-4 py-10 sm:px-6 lg:px-8">
        <Link
          to="/?home=1"
          className="mb-6 inline-flex items-center gap-2 text-[14px] font-medium text-[#6b6963] transition hover:text-[#23221f]"
        >
          <ArrowLeft size={16} />
          Retour à l&apos;accueil
        </Link>

        <article className="rounded-[24px] border border-[#37352f]/10 bg-white p-6 shadow-sm sm:p-10">
          <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[#23221f] sm:text-[34px]">
            Mentions légales
          </h1>
          <p className="mt-2 text-[14px] text-[#6b6963]">
            Dernière mise à jour : décembre 2026
          </p>

          <div className="mt-8 space-y-6 text-[15px] leading-relaxed text-[#3a3833]">
            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                1. Éditeur de l&apos;application
              </h2>
              <p className="mt-2">
                <strong>Zando</strong> est une application web progressive (PWA) de
                gestion commerciale vocale conçue pour les boutiquiers et commerçants
                (Niamey, Niger).
              </p>
              <p className="mt-2">
                Responsable de publication : Rachid — Contact :{' '}
                <a
                  href="mailto:rachidlemonteur@gmail.com"
                  className="font-semibold text-[#3D7A3E] underline underline-offset-4"
                >
                  rachidlemonteur@gmail.com
                </a>
                .
              </p>
            </section>

            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                2. Hébergement et infrastructure technique
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  Application web et passerelle API : Cloudflare Workers / Pages
                  (Cloudflare, Inc.).
                </li>
                <li>
                  Base de données, authentification et isolation par boutique :
                  Supabase (PostgreSQL avec Row Level Security).
                </li>
                <li>
                  Traitement vocal et assistant IA : API Gemini (Google) avec repli
                  sur Groq, appelés exclusivement depuis le serveur sécurisé.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                3. Propriété intellectuelle
              </h2>
              <p className="mt-2">
                Le nom « Zando », le logo, les textes, illustrations et le code
                source de l&apos;application sont protégés. Toute reproduction non
                autorisée est interdite. Vos données de boutique (produits, ventes,
                clients, dettes) vous appartiennent intégralement.
              </p>
            </section>

            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                4. Contact
              </h2>
              <p className="mt-2">
                Pour toute question juridique, signalement de sécurité ou demande
                relative à vos données, écrivez à{' '}
                <a
                  href="mailto:rachidlemonteur@gmail.com"
                  className="font-semibold text-[#3D7A3E] underline underline-offset-4"
                >
                  rachidlemonteur@gmail.com
                </a>
                .
              </p>
            </section>
          </div>
        </article>
      </main>
      <MarketingFooter />
    </div>
  );
}
