import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Download } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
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
    <div className="flex min-h-screen flex-col bg-[#f7f6f3] text-[#23221f]">
      <MarketingHeader />

      <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          <section className="zando-surface grid overflow-hidden lg:grid-cols-12">
            <div className="flex flex-col justify-center p-7 sm:p-10 lg:col-span-6 lg:border-r lg:border-[#37352f]/10">
              <div className="flex items-center gap-2.5">
                <BrandLogo size={26} />
                <p className="font-mono text-[12px] text-[#6b6963]">
                  Fonctionnement en 3 temps
                </p>
              </div>
              <h1 className="mt-4 text-[32px] font-extrabold leading-[1.08] tracking-[-0.032em] text-[#23221f] sm:text-[40px] [text-wrap:balance]">
                Trois gestes pour tenir sa boutique{' '}
                <span className="font-serif font-medium italic text-[#3D7A3E]">
                  sans cahier
                </span>
                .
              </h1>
              <p className="mt-3.5 text-[15.5px] leading-relaxed text-[#6b6963]">
                Zando fonctionne par la voix ou par message court. Rien
                n&apos;est modifié dans vos comptes avant que vous validiez la
                proposition affichée à l&apos;écran.
              </p>
            </div>
            <div className="bg-[#f7f6f3] p-5 sm:p-6 lg:col-span-6">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-[#37352f]/10 bg-[#e9e4db]">
                <img
                  src="/images/zando-shop-shelves.jpg"
                  alt="Rayons de boutique organisés"
                  loading="eager"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </section>

          <section className="grid gap-4 md:grid-cols-3">
            {[
              {
                num: '01',
                title: 'Parlez ou écrivez',
                desc: 'Dictez vos ventes, nouveaux produits, dettes ou dépenses en français simple, avec des mots haoussa ou zarma.',
              },
              {
                num: '02',
                title: 'Vérifiez avant de valider',
                desc: 'Zando affiche une fiche claire avec quantités, prix et client. Corrigez n’importe quelle ligne avant d’enregistrer.',
              },
              {
                num: '03',
                title: 'Suivez votre bénéfice net',
                desc: 'Le tableau de bord réunit ventes du jour, dettes ouvertes, stock bas et bénéfice réel (marge moins dépenses).',
              },
            ].map((step) => (
              <div key={step.num} className="zando-surface p-6">
                <span className="inline-flex rounded-md bg-[#eef4ed] px-2 py-0.5 font-mono text-[12px] font-semibold text-[#3D7A3E]">
                  {step.num}
                </span>
                <h2 className="mt-3 text-[17.5px] font-bold tracking-[-0.015em] text-[#23221f]">
                  {step.title}
                </h2>
                <p className="mt-1.5 text-[14px] leading-relaxed text-[#6b6963]">
                  {step.desc}
                </p>
              </div>
            ))}
          </section>

          <section className="zando-surface overflow-hidden">
            <div className="border-b border-[#37352f]/10 bg-[#f7f6f3] px-6 py-4">
              <h2 className="text-[16px] font-bold tracking-[-0.015em] text-[#23221f]">
                Exemples de phrases comprises
              </h2>
            </div>
            <div className="divide-y divide-[#37352f]/[0.08] px-6">
              {EXAMPLES.map((ex) => (
                <div
                  key={ex.category}
                  className="grid gap-2 py-4 md:grid-cols-[160px_1fr_280px] md:items-baseline"
                >
                  <span className="font-mono text-[12px] font-semibold text-[#3D7A3E]">
                    {ex.category}
                  </span>
                  <p className="text-[14.5px] font-semibold text-[#23221f]">
                    {ex.phrase}
                  </p>
                  <p className="text-[13px] leading-snug text-[#6b6963]">
                    {ex.result}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/connexion"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#3D7A3E] px-5 text-[14px] font-semibold text-white transition hover:bg-[#316432]"
            >
              <span>Créer ma boutique</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/installer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#37352f]/12 bg-white px-5 text-[14px] font-semibold text-[#23221f] transition hover:bg-[#efefed]"
            >
              <Download className="h-4 w-4 text-[#3D7A3E]" />
              <span>Installer l&apos;application</span>
            </Link>
          </div>
        </motion.div>
      </main>

      <MarketingFooter />
    </div>
  );
}
