'use client';

import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Download, Menu, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

const NAV_LINKS = [
  { href: '/?home=1', match: '/', label: 'Accueil' },
  { href: '/comment-ca-marche', match: '/comment-ca-marche', label: 'Fonctionnement' },
  { href: '/tarifs', match: '/tarifs', label: 'Tarifs' },
  { href: '/ambassadeurs', match: '/ambassadeurs', label: 'Ambassadeurs' },
  { href: '/installer', match: '/installer', label: 'Installer' },
];

export function MarketingHeader() {
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#37352f]/10 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-[62px] w-full max-w-[1160px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        <Link
          to="/?home=1"
          className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[17px] font-extrabold tracking-[-0.025em] text-[#23221f]"
        >
          <BrandLogo size={28} />
          <span>Zando</span>
        </Link>

        <nav
          aria-label="Navigation principale"
          className="hidden items-center gap-1 md:flex"
        >
          {NAV_LINKS.map((link) => {
            const active = pathname === link.match;
            return (
              <Link
                key={link.href}
                to={link.href}
                className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-[13.5px] transition-colors ${
                  active
                    ? 'bg-[#f7f6f3] font-semibold text-[#23221f]'
                    : 'font-medium text-[#6b6963] hover:bg-[#f7f6f3] hover:text-[#23221f]'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            to="/connexion"
            className="hidden min-h-[36px] items-center justify-center whitespace-nowrap rounded-lg px-3 text-[13.5px] font-medium text-[#6b6963] transition hover:bg-[#f7f6f3] hover:text-[#23221f] md:inline-flex"
          >
            Connexion
          </Link>
          <Link
            to="/app"
            className="hidden min-h-[36px] items-center justify-center whitespace-nowrap rounded-lg bg-[#3D7A3E] px-3.5 text-[13.5px] font-semibold text-white transition hover:bg-[#316432] md:inline-flex"
          >
            Ouvrir Zando
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#37352f]/12 bg-white text-[#23221f] md:hidden"
          >
            {menuOpen ? <X className="h-4.5 w-4.5" /> : <Menu className="h-4.5 w-4.5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="border-t border-[#37352f]/10 bg-white px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => {
              const active = pathname === link.match;
              return (
                <Link
                  key={link.href}
                  to={link.href}
                  onClick={() => setMenuOpen(false)}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-[14.5px] font-medium ${
                    active ? 'bg-[#f7f6f3] font-semibold text-[#23221f]' : 'text-[#23221f] hover:bg-[#f7f6f3]'
                  }`}
                >
                  {link.match === '/installer' && (
                    <Download className="h-4 w-4 text-[#3D7A3E]" />
                  )}
                  <span>{link.label}</span>
                </Link>
              );
            })}
            <Link
              to="/connexion"
              onClick={() => setMenuOpen(false)}
              className="rounded-lg px-3 py-2.5 text-[14.5px] font-medium text-[#6b6963] hover:bg-[#f7f6f3]"
            >
              Connexion
            </Link>
            <Link
              to="/app"
              onClick={() => setMenuOpen(false)}
              className="mt-1.5 inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#3D7A3E] px-5 text-sm font-semibold text-white"
            >
              Ouvrir Zando
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
