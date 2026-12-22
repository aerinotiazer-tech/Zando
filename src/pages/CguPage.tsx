import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { MarketingHeader } from '@/components/MarketingHeader';
import { MarketingFooter } from '@/components/MarketingFooter';

export function CguPage() {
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
            Conditions d&apos;utilisation
          </h1>
          <p className="mt-2 text-[14px] text-[#6b6963]">
            Dernière mise à jour : décembre 2026
          </p>

          <div className="mt-8 space-y-6 text-[15px] leading-relaxed text-[#3a3833]">
            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                1. Objet du service
              </h2>
              <p className="mt-2">
                Zando aide les commerçants à suivre leurs ventes, crédits clients,
                achats, dépenses et stocks en FCFA, à la voix ou manuellement. Zando
                est un outil de gestion quotidienne et ne remplace pas un
                expert-comptable agréé.
              </p>
            </section>

            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                2. Compte utilisateur et sécurité
              </h2>
              <p className="mt-2">
                Vous êtes responsable de la confidentialité de vos identifiants. En
                cas d&apos;utilisation partagée d&apos;un téléphone, pensez à vous
                déconnecter depuis les paramètres.
              </p>
            </section>

            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                3. Vérification des propositions IA
              </h2>
              <p className="mt-2">
                L&apos;assistant vocal et écrit peut parfois mal interpréter un
                montant ou un nom dans le bruit. Vérifiez toujours chaque carte de
                confirmation avant d&apos;appuyer sur{' '}
                <strong>« Oui, enregistrer »</strong>.
              </p>
            </section>

            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                4. Programme de parrainage et ambassadeurs
              </h2>
              <p className="mt-2">
                Les récompenses (+30 jours gratuits) sont attribuées uniquement après
                5 ventes réelles enregistrées par un filleul, dans la limite de 10
                récompenses par mois et par parrain. L&apos;auto-parrainage et la
                création de faux comptes entraînent l&apos;annulation des avantages.
              </p>
            </section>

            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                5. Disponibilité et sauvegardes
              </h2>
              <p className="mt-2">
                Zando fonctionne même avec un réseau instable grâce à sa mémoire
                hors ligne et se synchronise dès le retour d&apos;Internet. Nous vous
                recommandons d&apos;exporter régulièrement vos données en CSV depuis
                les paramètres.
              </p>
            </section>

            <section>
              <h2 className="text-[18px] font-bold text-[#23221f]">
                6. Résiliation
              </h2>
              <p className="mt-2">
                Vous pouvez arrêter d&apos;utiliser Zando et supprimer votre compte
                à tout moment depuis <strong>Paramètres → Compte</strong>.
              </p>
            </section>
          </div>
        </article>
      </main>
      <MarketingFooter />
    </div>
  );
}
