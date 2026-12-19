'use client';

import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

const NAV_LINKS = [
  { href: '/?home=1', match: '/', label: 'Accueil' },
  { href: '/comment-ca-marche', match: '/comment-ca-marche', label: 'Fonctionnement' },
  { href: '/tarifs', match: '/tarifs', label: 'Tarifs' },
];

export function MarketingHeader() {
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#171614]/[0.08] bg-[#faf8f5]/92 backdrop-blur-md">
      <div className="mx-auto flex h-[66px] w-full max-w-[1200px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        <Link
          to="/?home=1"
          className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[17.5px] font-extrabold tracking-[-0.03em] text-[#171614]"
        >
          <BrandLogo size={30} />
          <span>Zando</span>
        </Link>

        <nav
          aria-label="Navigation principale"
          className="hidden items-center gap-7 md:flex"
        >
          {NAV_LINKS.map((link) => {
            const active = pathname === link.match;
            return (
              <Link
                key={link.href}
                to={link.href}
                className={`whitespace-nowrap shrink-0 text-[14px] transition-colors ${
                  active
                    ? 'font-semibold text-[#171614]'
                    : 'font-medium text-[#5c5953] hover:text-[#171614]'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            to="/connexion"
            className="hidden min-h-[38px] items-center justify-center whitespace-nowrap rounded-lg px-3.5 text-[13.5px] font-medium text-[#5c5953] transition hover:text-[#171614] md:inline-flex"
          >
            Connexion
          </Link>
          <Link
            to="/app"
            className="hidden min-h-[38px] items-center justify-center whitespace-nowrap rounded-lg bg-[#171614] px-4 text-[13.5px] font-semibold text-[#faf8f5] transition hover:bg-black md:inline-flex"
          >
            Ouvrir Zando
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#171614]/12 bg-white text-[#171614] md:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="border-t border-[#171614]/[0.08] bg-white px-5 py-4 md:hidden">
          <nav className="flex flex-col gap-3">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                to={link.href}
                onClick={() => setMenuOpen(false)}
                className="py-1.5 text-[15px] font-medium text-[#171614]"
              >
                {link.label}
              </Link>
            ))}
            <Link
              to="/connexion"
              onClick={() => setMenuOpen(false)}
              className="py-1.5 text-[15px] font-medium text-[#5c5953]"
            >
              Connexion
            </Link>
            <Link
              to="/app"
              onClick={() => setMenuOpen(false)}
              className="mt-1 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#171614] px-5 text-sm font-semibold text-[#faf8f5]"
            >
              Ouvrir Zando
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
