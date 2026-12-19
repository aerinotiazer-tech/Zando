'use client';

import { useState, type FormEvent } from 'react';
import { ArrowRight, Lock, Mail, Store } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { isSupabaseConfigured } from '@/lib/supabase';

interface WelcomeScreenProps {
  onStart: (shopName: string) => void;
  onAuthSignIn?: (email: string, password: string) => Promise<void>;
  onAuthSignUp?: (
    email: string,
    password: string,
    shopName: string
  ) => Promise<{ needsEmailConfirm: boolean }>;
}

export function WelcomeScreen({
  onStart,
  onAuthSignIn,
  onAuthSignUp,
}: WelcomeScreenProps) {
  const supabaseActive = isSupabaseConfigured();
  const [authTab, setAuthTab] = useState<'signup' | 'signin'>('signup');
  const [shopName, setShopName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (supabaseActive && onAuthSignIn && onAuthSignUp) {
      if (!email.trim() || !password) {
        setError('Saisissez votre e-mail et votre mot de passe.');
        return;
      }
      if (authTab === 'signup' && !shopName.trim()) {
        setError('Écrivez le nom de votre boutique.');
        return;
      }
      setSubmitting(true);
      try {
        if (authTab === 'signin') {
          await onAuthSignIn(email.trim(), password);
        } else {
          const res = await onAuthSignUp(
            email.trim(),
            password,
            shopName.trim()
          );
          if (res.needsEmailConfirm) {
            setNotice(
              'Compte créé. Vérifiez votre boîte e-mail pour confirmer votre accès.'
            );
          }
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Connexion impossible. Vérifiez vos informations.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const trimmed = shopName.trim();
    if (!trimmed) {
      setError('Écrivez le nom de votre boutique pour commencer.');
      return;
    }
    onStart(trimmed);
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-140px)] w-full max-w-[1120px] items-center px-4 py-10 sm:px-6 lg:px-8">
      <div className="relative grid w-full border border-[#171614]/[0.1] bg-white lg:grid-cols-12">
        <span className="zando-crosshair pointer-events-none absolute left-0 top-0" />
        <span className="zando-crosshair pointer-events-none absolute right-0 top-0" />
        <span className="zando-crosshair pointer-events-none absolute bottom-0 left-0" />
        <span className="zando-crosshair pointer-events-none absolute bottom-0 right-0" />

        {/* Left: Calm editorial photo panel */}
        <div className="hidden flex-col justify-between gap-6 border-r border-[#171614]/[0.1] bg-[#faf8f5] p-10 lg:col-span-6 lg:flex">
          <div>
            <p className="font-mono text-[12px] text-[#5c5953]">
              Niamey · FCFA
            </p>
            <h2 className="mt-3 text-[34px] font-extrabold leading-[1.08] tracking-[-0.032em] text-[#171614] [text-wrap:balance]">
              Votre comptoir, tenu{' '}
              <span className="font-serif font-medium italic text-[#1b4d32]">
                sans cahier
              </span>
              .
            </h2>
            <p className="mt-3 max-w-[440px] text-[15px] leading-relaxed text-[#5c5953]">
              Produits, ventes, dettes clients et dépenses en FCFA. Fonctionne
              en français, haoussa et zarma, même hors ligne.
            </p>
          </div>

          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#171614]/[0.1] bg-[#e9e4db]">
            <img
              src="/images/zando-hero-counter.jpg"
              alt="Comptoir de boutique avec téléphone et cahier"
              loading="eager"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        {/* Right: Clean production auth / onboarding card */}
        <div className="mx-auto flex w-full max-w-[460px] flex-col justify-center p-7 sm:p-10 lg:col-span-6">
          <div className="flex items-center gap-3">
            <BrandLogo size={40} />
            <div>
              <h1 className="text-[20px] font-extrabold tracking-[-0.025em] text-[#171614]">
                Zando
              </h1>
              <p className="text-[12.5px] text-[#5c5953]">
                Ouvrez votre espace boutique
              </p>
            </div>
          </div>

          {supabaseActive && (
            <div className="mt-6 grid grid-cols-2 gap-1 rounded-lg border border-[#171614]/[0.09] bg-[#faf8f5] p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signup');
                  setError('');
                }}
                className={`min-h-[38px] rounded-md text-[13.5px] font-semibold transition ${
                  authTab === 'signup'
                    ? 'bg-[#171614] text-[#faf8f5]'
                    : 'text-[#5c5953] hover:text-[#171614]'
                }`}
              >
                Créer un compte
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signin');
                  setError('');
                }}
                className={`min-h-[38px] rounded-md text-[13.5px] font-semibold transition ${
                  authTab === 'signin'
                    ? 'bg-[#171614] text-[#faf8f5]'
                    : 'text-[#5c5953] hover:text-[#171614]'
                }`}
              >
                Se connecter
              </button>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            {(!supabaseActive || authTab === 'signup') && (
              <div>
                <label
                  htmlFor="shop-name-input"
                  className="mb-1.5 block text-[13px] font-semibold text-[#171614]"
                >
                  Nom de votre boutique
                </label>
                <div className="relative">
                  <Store className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8c877f]" />
                  <input
                    id="shop-name-input"
                    type="text"
                    value={shopName}
                    onChange={(e) => {
                      setShopName(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Ex : Épicerie Plateau"
                    autoComplete="organization"
                    className="min-h-[44px] w-full rounded-lg border border-[#171614]/15 bg-white pl-10 pr-4 text-[14.5px] text-[#171614] placeholder:text-[#8c877f] focus:border-[#171614] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {supabaseActive && (
              <>
                <div>
                  <label
                    htmlFor="auth-email"
                    className="mb-1.5 block text-[13px] font-semibold text-[#171614]"
                  >
                    E-mail
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8c877f]" />
                    <input
                      id="auth-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nom@boutique.com"
                      autoComplete="email"
                      className="min-h-[44px] w-full rounded-lg border border-[#171614]/15 bg-white pl-10 pr-4 text-[14.5px] text-[#171614] placeholder:text-[#8c877f] focus:border-[#171614] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="auth-password"
                    className="mb-1.5 block text-[13px] font-semibold text-[#171614]"
                  >
                    Mot de passe
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8c877f]" />
                    <input
                      id="auth-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 caractères"
                      autoComplete={
                        authTab === 'signin' ? 'current-password' : 'new-password'
                      }
                      className="min-h-[44px] w-full rounded-lg border border-[#171614]/15 bg-white pl-10 pr-4 text-[14.5px] text-[#171614] placeholder:text-[#8c877f] focus:border-[#171614] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            {error && (
              <p className="text-[13px] font-semibold text-[#b42318]" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="text-[13px] font-semibold text-[#1b4d32]" role="status">
                {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#171614] px-5 text-[14px] font-semibold text-[#faf8f5] transition hover:bg-black disabled:opacity-60"
            >
              <span>
                {submitting
                  ? 'Chargement...'
                  : supabaseActive && authTab === 'signin'
                  ? 'Se connecter'
                  : 'Ouvrir ma boutique'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-5 text-[12.5px] leading-relaxed text-[#5c5953]">
            Vos ventes, crédits et stocks restent enregistrés sur votre
            appareil même sans connexion Internet.
          </p>
        </div>
      </div>
    </main>
  );
}
