import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { MarketingHeader } from '@/components/MarketingHeader';
import { MarketingFooter } from '@/components/MarketingFooter';

export function ConfidentialitePage() {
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
            Politique de confidentialité
          </h1>
          <p className="mt-2 text-[14px] text-[#6b6963]">
            Dernière mise à jour : décembre 2026
          </p>

          <div className="mt-8 space-y-6 text-[15px] leading-relaxed text-[#3a3833]">
            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                1. Données collectées
              </h2>
              <p className="mt-2">
                Zando collecte uniquement ce qui est nécessaire pour gérer votre
                boutique : votre adresse e-mail de connexion, le nom/ville/téléphone
                facultatif de votre boutique, vos produits, ventes, achats, dépenses,
                clients, dettes et vos messages à l&apos;assistant.
              </p>
            </section>

            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                2. Messages vocaux et assistant IA
              </h2>
              <p className="mt-2">
                Lorsque vous dictez une opération, l&apos;audio est envoyé via notre
                serveur sécurisé uniquement pour être transcrit et transformé en
                proposition de saisie. Aucune opération n&apos;est enregistrée dans
                votre cahier sans votre confirmation explicite. Les audios ne sont
                pas conservés après traitement.
              </p>
            </section>

            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                3. Isolation et sécurité
              </h2>
              <p className="mt-2">
                Chaque boutique est strictement isolée grâce au contrôle d&apos;accès
                au niveau des lignes (Row Level Security). Un autre boutiquier ne
                peut jamais consulter ni modifier vos chiffres. Les échanges se font
                exclusivement en HTTPS.
              </p>
            </section>

            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                4. Partage et revente
              </h2>
              <p className="mt-2">
                Nous ne vendons jamais vos données personnelles ni celles de vos
                clients. Les seuls sous-traitants techniques sont Cloudflare
                (hébergement), Supabase (base de données) et Google/Groq (traitement
                ponctuel des requêtes IA).
              </p>
            </section>

            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                5. Vos droits : export et suppression
              </h2>
              <p className="mt-2">
                Depuis <strong>Paramètres → Compte</strong> dans Zando, vous pouvez
                à tout moment :
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>Exporter vos ventes en fichier CSV compatible Excel.</li>
                <li>
                  Supprimer définitivement votre compte et toutes vos données
                  boutique via le bouton{' '}
                  <strong>« Supprimer mon compte et mes données »</strong>.
                </li>
              </ul>
              <p className="mt-2">
                Pour toute demande complémentaire, écrivez à{' '}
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
