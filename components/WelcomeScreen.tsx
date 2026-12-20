'use client';

import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Lock, Mail, Store } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { isSupabaseConfigured } from '@/lib/supabase';
import { supabaseSync } from '@/lib/supabaseSync';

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
  const [authTab, setAuthTab] = useState<'signup' | 'signin' | 'reset'>('signup');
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

    if (supabaseActive && authTab === 'reset') {
      if (!email.trim()) {
        setError('Saisissez votre adresse e-mail.');
        return;
      }
      setSubmitting(true);
      try {
        await supabaseSync.resetPassword(email.trim());
        setNotice(
          'Lien de réinitialisation envoyé. Vérifiez votre boîte e-mail.'
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Envoi impossible. Vérifiez votre adresse e-mail.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (supabaseActive && onAuthSignIn && onAuthSignUp) {
      if (!email.trim() || !password) {
        setError('Saisissez votre e-mail et votre mot de passe.');
        return;
      }
      if (password.length < 6) {
        setError('Le mot de passe doit contenir au moins 6 caractères.');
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
    <main className="mx-auto flex min-h-[calc(100vh-140px)] w-full max-w-[1040px] items-center px-4 py-8 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="zando-surface grid w-full overflow-hidden lg:grid-cols-12"
      >
        {/* Left: Calm Notion workspace preview */}
        <div className="hidden flex-col justify-between gap-6 border-r border-[#37352f]/10 bg-[#f7f6f3] p-9 lg:col-span-6 lg:flex">
          <div>
            <div className="flex items-center gap-2.5">
              <BrandLogo size={30} />
              <p className="font-mono text-[12px] text-[#6b6963]">
                Niamey · FCFA
              </p>
            </div>
            <h2 className="mt-4 text-[32px] font-extrabold leading-[1.08] tracking-[-0.03em] text-[#23221f] [text-wrap:balance]">
              Votre comptoir, tenu{' '}
              <span className="font-serif font-medium italic text-[#3D7A3E]">
                sans cahier
              </span>
              .
            </h2>
            <p className="mt-3 max-w-[420px] text-[14.5px] leading-relaxed text-[#6b6963]">
              Produits, ventes, dettes clients et dépenses en FCFA. Fonctionne
              en français, haoussa et zarma, même hors ligne.
            </p>
          </div>

          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#37352f]/10 bg-[#e9e4db]">
            <img
              src="/images/zando-hero-counter.jpg"
              alt="Comptoir de boutique avec téléphone et cahier"
              loading="eager"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        {/* Right: Unified auth / onboarding card */}
        <div className="mx-auto flex w-full max-w-[460px] flex-col justify-center p-7 sm:p-10 lg:col-span-6">
          <div className="flex items-center gap-3">
            <BrandLogo size={40} />
            <div>
              <h1 className="text-[20px] font-extrabold tracking-[-0.025em] text-[#23221f]">
                Zando
              </h1>
              <p className="text-[12.5px] text-[#6b6963]">
                {authTab === 'reset'
                  ? 'Réinitialiser votre mot de passe'
                  : 'Ouvrez votre espace boutique'}
              </p>
            </div>
          </div>

          {supabaseActive && authTab !== 'reset' && (
            <div className="mt-6 grid grid-cols-2 gap-1 rounded-lg border border-[#37352f]/10 bg-[#f7f6f3] p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signup');
                  setError('');
                  setNotice('');
                }}
                className={`min-h-[38px] rounded-md text-[13.5px] font-semibold transition ${
                  authTab === 'signup'
                    ? 'bg-white text-[#23221f] shadow-sm'
                    : 'text-[#6b6963] hover:text-[#23221f]'
                }`}
              >
                Créer un compte
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signin');
                  setError('');
                  setNotice('');
                }}
                className={`min-h-[38px] rounded-md text-[13.5px] font-semibold transition ${
                  authTab === 'signin'
                    ? 'bg-white text-[#23221f] shadow-sm'
                    : 'text-[#6b6963] hover:text-[#23221f]'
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
                  className="mb-1.5 block text-[13px] font-semibold text-[#23221f]"
                >
                  Nom de votre boutique
                </label>
                <div className="relative">
                  <Store className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9b9a97]" />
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
                    className="min-h-[44px] w-full rounded-lg border border-[#37352f]/15 bg-white pl-10 pr-4 text-[14.5px] text-[#23221f] placeholder:text-[#9b9a97] focus:border-[#3D7A3E] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {supabaseActive && (
              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1.5 block text-[13px] font-semibold text-[#23221f]"
                >
                  E-mail
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9b9a97]" />
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nom@boutique.com"
                    autoComplete="email"
                    className="min-h-[44px] w-full rounded-lg border border-[#37352f]/15 bg-white pl-10 pr-4 text-[14.5px] text-[#23221f] placeholder:text-[#9b9a97] focus:border-[#3D7A3E] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {supabaseActive && authTab !== 'reset' && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="auth-password"
                    className="block text-[13px] font-semibold text-[#23221f]"
                  >
                    Mot de passe
                  </label>
                  {authTab === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('reset');
                        setError('');
                        setNotice('');
                      }}
                      className="text-[12px] font-medium text-[#3D7A3E] hover:underline"
                    >
                      Mot de passe oublié ?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9b9a97]" />
                  <input
                    id="auth-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 caractères"
                    autoComplete={
                      authTab === 'signin' ? 'current-password' : 'new-password'
                    }
                    className="min-h-[44px] w-full rounded-lg border border-[#37352f]/15 bg-white pl-10 pr-4 text-[14.5px] text-[#23221f] placeholder:text-[#9b9a97] focus:border-[#3D7A3E] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {error && (
              <p className="rounded-lg border border-[#b42318]/20 bg-[#fdf4f3] px-3 py-2 text-[13px] font-semibold text-[#b42318]" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="rounded-lg border border-[#3D7A3E]/25 bg-[#eef4ed] px-3 py-2 text-[13px] font-semibold text-[#3D7A3E]" role="status">
                {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] px-5 text-[14px] font-semibold text-white transition hover:bg-[#316432] disabled:opacity-60"
            >
              <span>
                {submitting
                  ? 'Chargement…'
                  : supabaseActive && authTab === 'reset'
                  ? 'Envoyer le lien'
                  : supabaseActive && authTab === 'signin'
                  ? 'Se connecter'
                  : 'Ouvrir ma boutique'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>

            {supabaseActive && authTab === 'reset' && (
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signin');
                  setError('');
                  setNotice('');
                }}
                className="w-full py-1 text-center text-[13px] font-medium text-[#6b6963] hover:text-[#23221f]"
              >
                Retour à la connexion
              </button>
            )}
          </form>

          <p className="mt-5 text-[12.5px] leading-relaxed text-[#6b6963]">
            Vos ventes, crédits et stocks restent enregistrés sur votre
            appareil même sans connexion Internet.
          </p>
        </div>
      </motion.div>
    </main>
  );
}
