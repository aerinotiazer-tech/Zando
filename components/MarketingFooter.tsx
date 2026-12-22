import { Link } from 'react-router-dom';
import { BrandLogo } from './BrandLogo';

export function MarketingFooter() {
  return (
    <footer className="border-t border-[#37352f]/10 bg-white">
      <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <BrandLogo size={28} />
          <div>
            <p className="text-[14.5px] font-bold tracking-[-0.02em] text-[#23221f]">
              Zando
            </p>
            <p className="mt-0.5 text-[12.5px] text-[#6b6963]">
              Cahier de boutique vocal en FCFA — français, haoussa et zarma.
            </p>
          </div>
        </div>

        <nav
          aria-label="Liens de pied de page"
          className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13.5px] font-medium text-[#6b6963]"
        >
          <Link to="/?home=1" className="transition hover:text-[#23221f]">
            Accueil
          </Link>
          <Link to="/comment-ca-marche" className="transition hover:text-[#23221f]">
            Fonctionnement
          </Link>
          <Link to="/tarifs" className="transition hover:text-[#23221f]">
            Tarifs
          </Link>
          <Link to="/ambassadeurs" className="transition hover:text-[#23221f]">
            Ambassadeurs
          </Link>
          <Link to="/installer" className="transition hover:text-[#23221f]">
            Installer l&apos;app
          </Link>
          <Link to="/connexion" className="transition hover:text-[#23221f]">
            Connexion
          </Link>
          <Link
            to="/app"
            className="font-semibold text-[#3D7A3E] hover:underline hover:underline-offset-4"
          >
            Ouvrir Zando
          </Link>
        </nav>
      </div>
      <div className="border-t border-[#37352f]/5">
        <div className="mx-auto flex w-full max-w-[1160px] flex-wrap items-center justify-between gap-3 px-4 py-3 text-[12.5px] text-[#6b6963] sm:px-6 lg:px-8">
          <span>© {new Date().getFullYear()} Zando — Niamey, Niger</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link to="/mentions-legales" className="transition hover:text-[#23221f]">
              Mentions légales
            </Link>
            <Link to="/confidentialite" className="transition hover:text-[#23221f]">
              Confidentialité
            </Link>
            <Link to="/cgu" className="transition hover:text-[#23221f]">
              Conditions d&apos;utilisation
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
