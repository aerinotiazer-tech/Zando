import { Link } from 'react-router-dom';
import { BrandLogo } from './BrandLogo';

export function MarketingFooter() {
  return (
    <footer className="border-t border-[#171614]/[0.08] bg-white">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-start gap-3">
          <BrandLogo size={28} />
          <div>
            <p className="text-[14.5px] font-bold tracking-[-0.02em] text-[#171614]">
              Zando
            </p>
            <p className="mt-0.5 text-[13px] text-[#5c5953]">
              Cahier de boutique en FCFA pour commerçants de Niamey — français,
              haoussa et zarma.
            </p>
          </div>
        </div>

        <nav
          aria-label="Liens de pied de page"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13.5px] font-medium text-[#5c5953]"
        >
          <Link to="/?home=1" className="hover:text-[#171614]">
            Accueil
          </Link>
          <Link to="/comment-ca-marche" className="hover:text-[#171614]">
            Fonctionnement
          </Link>
          <Link to="/tarifs" className="hover:text-[#171614]">
            Tarifs
          </Link>
          <Link to="/connexion" className="hover:text-[#171614]">
            Connexion
          </Link>
          <Link
            to="/app"
            className="font-semibold text-[#1b4d32] hover:underline"
          >
            Ouvrir Zando
          </Link>
        </nav>
      </div>
    </footer>
  );
}
