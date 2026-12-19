import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { MarketingHeader } from '@/components/MarketingHeader';
import { MarketingFooter } from '@/components/MarketingFooter';

const EXAMPLES = [
  {
    category: 'Nouveau produit',
    phrase:
      '« Ajoute un nouveau produit : Café 250g, 12 boîtes en stock, acheté 1 500 F, vendu 2 000 F, alerte à 4. »',
    result:
      'Crée la fiche dans le stock avec l’unité, la marge unitaire et le seuil d’alerte bas.',
  },
  {
    category: 'Vente comptant',
    phrase: '« J’ai vendu 3 sacs de riz et 2 bidons d’huile comptant. »',
    result:
      'Enregistre les ventes, diminue le stock automatiquement et actualise la journée.',
  },
  {
    category: 'Crédit et avance',
    phrase: '« Moussa a pris 1 sac de riz à crédit, il a donné 5 000 F. »',
    result:
      'Ouvre la dette pour le reste dû (10 000 F) et ajoute 5 000 F à la caisse du jour.',
  },
  {
    category: 'Dépense boutique',
    phrase: '« Payé 4 500 F d’électricité et 3 000 F de transport. »',
    result:
      'Classe les charges et les déduit de la marge pour afficher le vrai bénéfice net.',
  },
  {
    category: 'Rappel client',
    phrase: '« Rédige un message WhatsApp poli pour rappeler sa dette à Aïcha. »',
    result: 'Prépare un message courtois avec le montant exact dû par le client.',
  },
];

export function CommentCaMarchePage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#faf8f5] text-[#171614]">
      <MarketingHeader />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8">
        <div className="relative border border-[#171614]/[0.1] bg-white">
          <span className="zando-crosshair pointer-events-none absolute left-0 top-0" />
          <span className="zando-crosshair pointer-events-none absolute right-0 top-0" />

          <section className="grid border-b border-[#171614]/[0.1] lg:grid-cols-12">
            <div className="flex flex-col justify-center p-7 sm:p-10 lg:col-span-6 lg:border-r lg:border-[#171614]/[0.1] lg:p-12">
              <p className="font-mono text-[12px] text-[#5c5953]">
                Fonctionnement en 3 temps
              </p>
              <h1 className="mt-4 text-[34px] font-extrabold leading-[1.06] tracking-[-0.035em] text-[#171614] sm:text-[44px] [text-wrap:balance]">
                Trois gestes pour tenir sa boutique{' '}
                <span className="font-serif font-medium italic text-[#1b4d32]">
                  sans cahier
                </span>
                .
              </h1>
              <p className="mt-4 text-[16px] leading-relaxed text-[#5c5953]">
                Zando fonctionne par la voix ou par message court. Rien
                n&apos;est modifié dans vos comptes avant que vous validiez la
                proposition affichée à l&apos;écran.
              </p>
            </div>
            <div className="bg-[#faf8f5] p-5 sm:p-7 lg:col-span-6">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-[#171614]/[0.1] bg-[#e9e4db]">
                <img
                  src="/images/zando-shop-shelves.jpg"
                  alt="Rayons de boutique organisés"
                  loading="eager"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </section>

          <section className="relative grid divide-y divide-[#171614]/[0.1] border-b border-[#171614]/[0.1] md:grid-cols-3 md:divide-x md:divide-y-0">
            <span className="zando-crosshair pointer-events-none absolute left-0 top-0" />
            <span className="zando-crosshair pointer-events-none absolute right-0 top-0" />

            <div className="p-7 sm:p-9">
              <span className="font-mono text-[12px] font-semibold text-[#1b4d32]">
                01.
              </span>
              <h2 className="mt-2.5 text-[19px] font-bold tracking-[-0.02em] text-[#171614]">
                Parlez ou écrivez
              </h2>
              <p className="mt-2 text-[14.5px] leading-relaxed text-[#5c5953]">
                Dictez vos ventes, nouveaux produits, dettes ou dépenses en
                français simple, avec des mots haoussa ou zarma.
              </p>
            </div>

            <div className="p-7 sm:p-9">
              <span className="font-mono text-[12px] font-semibold text-[#1b4d32]">
                02.
              </span>
              <h2 className="mt-2.5 text-[19px] font-bold tracking-[-0.02em] text-[#171614]">
                Vérifiez avant de valider
              </h2>
              <p className="mt-2 text-[14.5px] leading-relaxed text-[#5c5953]">
                Zando affiche une fiche claire avec quantités, prix et client.
                Corrigez n&apos;importe quelle ligne avant d&apos;enregistrer.
              </p>
            </div>

            <div className="p-7 sm:p-9">
              <span className="font-mono text-[12px] font-semibold text-[#1b4d32]">
                03.
              </span>
              <h2 className="mt-2.5 text-[19px] font-bold tracking-[-0.02em] text-[#171614]">
                Suivez votre bénéfice net
              </h2>
              <p className="mt-2 text-[14.5px] leading-relaxed text-[#5c5953]">
                Le tableau de bord réunit ventes du jour, dettes ouvertes, stock
                bas et bénéfice réel (marge moins dépenses).
              </p>
            </div>
          </section>

          <section className="border-b border-[#171614]/[0.1]">
            <div className="border-b border-[#171614]/[0.1] bg-[#faf8f5] px-7 py-6 sm:px-10">
              <h2 className="text-[22px] font-bold tracking-[-0.025em] text-[#171614]">
                Exemples de phrases comprises
              </h2>
            </div>
            <div className="divide-y divide-[#171614]/[0.07] px-7 sm:px-10">
              {EXAMPLES.map((ex) => (
                <div
                  key={ex.category}
                  className="grid gap-2.5 py-5 md:grid-cols-[170px_1fr_290px] md:items-baseline"
                >
                  <span className="font-mono text-[12.5px] font-semibold text-[#1b4d32]">
                    {ex.category}
                  </span>
                  <p className="text-[15px] font-semibold text-[#171614]">
                    {ex.phrase}
                  </p>
                  <p className="text-[13.5px] leading-snug text-[#5c5953]">
                    {ex.result}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <div className="relative flex flex-wrap gap-3 px-7 py-8 sm:px-10">
            <span className="zando-crosshair pointer-events-none absolute bottom-0 left-0" />
            <span className="zando-crosshair pointer-events-none absolute bottom-0 right-0" />
            <Link
              to="/connexion"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-[#171614] px-5 text-[14px] font-semibold text-[#faf8f5] transition hover:bg-black"
            >
              <span>Créer ma boutique</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/app"
              className="inline-flex min-h-[46px] items-center rounded-lg border border-[#171614]/14 bg-[#faf8f5] px-5 text-[14px] font-semibold text-[#171614] transition hover:bg-[#f1ede6]"
            >
              Ouvrir Zando
            </Link>
          </div>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
