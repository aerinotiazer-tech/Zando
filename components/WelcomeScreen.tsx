'use client';

import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, CheckCircle2, Gift, Lock, Mail, ShieldCheck, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { isSupabaseConfigured } from '@/lib/supabase';
import { supabaseSync } from '@/lib/supabaseSync';
import {
  clearPendingReferralCode,
  normalizeReferralCode,
  readPendingReferralCode,
  storePendingReferralCode,
} from '@/lib/referralLogic';
import { validateNewPassword } from '@/lib/authRecovery';

export type WelcomeAuthTab = 'signup' | 'signin' | 'reset' | 'update';

interface WelcomeScreenProps {
  onStartLocal?: () => void;
  onAuthSignIn?: (email: string, password: string) => Promise<void>;
  onAuthSignUp?: (
    email: string,
    password: string
  ) => Promise<{ needsEmailConfirm: boolean }>;
  onPasswordUpdated?: () => void;
  initialAuthTab?: WelcomeAuthTab;
  initialError?: string;
}

const STEPS = [
  {
    num: '01',
    title: 'Créez votre compte sécurisé',
    desc: 'Votre e-mail protège vos ventes, dettes et crédits IA.',
  },
  {
    num: '02',
    title: 'Configurez votre boutique en 30 s',
    desc: 'Type de commerce, ville et priorités personnalisées.',
  },
  {
    num: '03',
    title: 'Dictez et encaissez au comptoir',
    desc: 'Français, haoussa ou zarma — même hors réseau.',
  },
];

export function WelcomeScreen({
  onStartLocal,
  onAuthSignIn,
  onAuthSignUp,
  onPasswordUpdated,
  initialAuthTab = 'signup',
  initialError = '',
}: WelcomeScreenProps) {
  const supabaseActive = isSupabaseConfigured();
  const [authTab, setAuthTab] = useState<WelcomeAuthTab>(initialAuthTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [awaitingConfirm, setAwaitingConfirm] = useState(false);
  const [passwordUpdated, setPasswordUpdated] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(initialError);
  const [referralCode, setReferralCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const paramRef = new URLSearchParams(window.location.search).get('ref');
    if (paramRef) {
      return storePendingReferralCode(paramRef);
    }
    return readPendingReferralCode();
  });

  const handleResendConfirmation = async () => {
    if (!email.trim() || resending) return;
    setError('');
    setResending(true);
    try {
      await supabaseSync.resendConfirmation(email.trim());
      setNotice(
        'Nouvel e-mail de confirmation envoyé. Pensez aussi à vérifier vos courriers indésirables (spam).'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de renvoyer l’e-mail pour le moment.'
      );
    } finally {
      setResending(false);
    }
  };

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
          'Si un compte existe avec cet e-mail, vous recevrez un lien de réinitialisation. Pensez à vérifier vos courriers indésirables (spam).'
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

    if (supabaseActive && authTab === 'update') {
      if (passwordUpdated) {
        onPasswordUpdated?.();
        return;
      }
      const validationError = validateNewPassword(password, confirmPassword);
      if (validationError) {
        setError(validationError);
        return;
      }
      setSubmitting(true);
      try {
        await supabaseSync.updatePassword(password);
        if (typeof window !== 'undefined' && (window.location.hash || window.location.search)) {
          window.history.replaceState(null, '', window.location.pathname);
        }
        setPassword('');
        setConfirmPassword('');
        setPasswordUpdated(true);
        setNotice(
          'Mot de passe mis à jour ! Vous êtes maintenant connecté à votre compte.'
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Impossible de mettre à jour le mot de passe. Demandez un nouveau lien.'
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
      if (authTab === 'signup' && password !== confirmPassword) {
        setError('Les deux mots de passe ne correspondent pas.');
        return;
      }
      setSubmitting(true);
      try {
        if (authTab === 'signin') {
          await onAuthSignIn(email.trim(), password);
        } else {
          const cleanCode = normalizeReferralCode(referralCode);
          if (cleanCode) {
            const check = await supabaseSync.validateReferralCode(cleanCode);
            if (!check.valid) {
              setError(
                check.error ||
                  "Ce code de parrainage n'existe pas. Vérifiez-le ou laissez le champ vide."
              );
              setSubmitting(false);
              return;
            }
            storePendingReferralCode(check.code || cleanCode);
          } else {
            clearPendingReferralCode();
          }

          const res = await onAuthSignUp(email.trim(), password);
          if (res.needsEmailConfirm) {
            setAwaitingConfirm(true);
            setNotice(
              'Compte créé ! Vérifiez votre boîte de réception et vos spams, puis cliquez sur le lien pour continuer.'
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

    onStartLocal?.();
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-140px)] w-full max-w-[1040px] items-center px-4 py-8 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="zando-surface grid w-full overflow-hidden lg:grid-cols-12"
      >
        {/* Left: Calm SaaS 3-step onboarding preview */}
        <div className="hidden flex-col justify-between gap-7 border-r border-[#171715]/[0.08] bg-[#f7f7f4] p-9 lg:col-span-6 lg:flex">
          <div>
            <div className="flex items-center gap-2.5">
              <BrandLogo size={30} />
              <p className="font-mono text-[12px] text-[#5f5e59]">
                Niamey · FCFA
              </p>
            </div>
            <h2 className="mt-5 text-[32px] font-extrabold leading-[1.08] tracking-[-0.03em] text-[#171715] [text-wrap:balance]">
              Votre comptoir, tenu{' '}
              <span className="font-serif font-medium italic text-[#3D7A3E]">
                sans cahier
              </span>
              .
            </h2>
            <p className="mt-3 max-w-[420px] text-[14px] leading-relaxed text-[#5f5e59]">
              Connectez-vous pour synchroniser vos boutiques, activer l’assistant
              vocal et sécuriser vos données dans le cloud.
            </p>

            <ol className="mt-6 space-y-3.5">
              {STEPS.map((item) => (
                <li key={item.num} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#3D7A3E]/25 bg-[#eff4ee] font-mono text-[10.5px] font-bold text-[#3D7A3E]">
                    {item.num}
                  </span>
                  <div>
                    <p className="text-[13.5px] font-semibold text-[#171715]">
                      {item.title}
                    </p>
                    <p className="text-[12px] text-[#5f5e59]">{item.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-[#171715]/10 bg-[#e9e4db]">
            <img
              src="/images/zando-hero-counter.jpg"
              alt="Comptoir de boutique avec téléphone et cahier"
              loading="eager"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        {/* Right: Strict Auth Card */}
        <div className="mx-auto flex w-full max-w-[460px] flex-col justify-center p-7 sm:p-10 lg:col-span-6">
          <div className="flex items-center gap-3">
            <BrandLogo size={38} />
            <div>
              <h1 className="text-[20px] font-extrabold tracking-[-0.025em] text-[#171715]">
                {authTab === 'update'
                  ? 'Nouveau mot de passe'
                  : authTab === 'reset'
                  ? 'Mot de passe oublié'
                  : authTab === 'signin'
                  ? 'Bon retour sur Zando'
                  : 'Créer votre compte'}
              </h1>
              <p className="text-[12.5px] text-[#5f5e59]">
                {authTab === 'update'
                  ? 'Choisissez un nouveau mot de passe sécurisé'
                  : authTab === 'reset'
                  ? 'Recevez un lien par e-mail'
                  : authTab === 'signin'
                  ? 'Accédez à votre boutique synchronisée'
                  : 'Gratuit pour démarrer · Configuration en 1 min'}
              </p>
            </div>
          </div>

          {supabaseActive && authTab !== 'reset' && authTab !== 'update' && (
            <div className="mt-6 grid grid-cols-2 gap-1 rounded-lg border border-[#171715]/10 bg-[#f5f5f2] p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signup');
                  setAwaitingConfirm(false);
                  setError('');
                  setNotice('');
                }}
                className={`min-h-[38px] rounded-md text-[13px] font-semibold transition ${
                  authTab === 'signup'
                    ? 'bg-white text-[#171715] shadow-sm'
                    : 'text-[#5f5e59] hover:text-[#171715]'
                }`}
              >
                Créer un compte
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signin');
                  setAwaitingConfirm(false);
                  setError('');
                  setNotice('');
                }}
                className={`min-h-[38px] rounded-md text-[13px] font-semibold transition ${
                  authTab === 'signin'
                    ? 'bg-white text-[#171715] shadow-sm'
                    : 'text-[#5f5e59] hover:text-[#171715]'
                }`}
              >
                Se connecter
              </button>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            {supabaseActive && authTab !== 'update' && (
              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1.5 block text-[13px] font-semibold text-[#171715]"
                >
                  Adresse e-mail
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8f8d87]" />
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="nom@gmail.com"
                    autoComplete="email"
                    className="min-h-[44px] w-full rounded-lg border border-[#171715]/15 bg-white pl-10 pr-4 text-base text-[#171715] placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:text-[14.5px]"
                  />
                </div>
              </div>
            )}

            {supabaseActive && authTab !== 'reset' && !(authTab === 'update' && passwordUpdated) && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="auth-password"
                    className="block text-[13px] font-semibold text-[#171715]"
                  >
                    {authTab === 'update' ? 'Nouveau mot de passe' : 'Mot de passe'}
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
                      Oublié&nbsp;?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8f8d87]" />
                  <input
                    id="auth-password"
                    type="password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Minimum 6 caractères"
                    autoComplete={
                      authTab === 'signin' ? 'current-password' : 'new-password'
                    }
                    className="min-h-[44px] w-full rounded-lg border border-[#171715]/15 bg-white pl-10 pr-4 text-base text-[#171715] placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:text-[14.5px]"
                  />
                </div>
              </div>
            )}

            {supabaseActive &&
              (authTab === 'signup' || (authTab === 'update' && !passwordUpdated)) && (
              <div>
                <label
                  htmlFor="auth-password-confirm"
                  className="mb-1.5 block text-[13px] font-semibold text-[#171715]"
                >
                  Confirmer le mot de passe
                </label>
                <div className="relative">
                  <ShieldCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8f8d87]" />
                  <input
                    id="auth-password-confirm"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Retapez votre mot de passe"
                    autoComplete="new-password"
                    className="min-h-[44px] w-full rounded-lg border border-[#171715]/15 bg-white pl-10 pr-4 text-base text-[#171715] placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:text-[14.5px]"
                  />
                </div>
              </div>
            )}

            {supabaseActive && authTab === 'signup' && (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-ref-code"
                    className="block text-[13px] font-semibold text-[#171715]"
                  >
                    Code de parrainage{' '}
                    <span className="font-normal text-[#8f8d87]">
                      (facultatif)
                    </span>
                  </label>
                  {referralCode && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11.5px] font-semibold text-[#3D7A3E]">
                      <Gift className="h-3 w-3" />
                      Prérempli
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Gift className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8f8d87]" />
                  <input
                    id="auth-ref-code"
                    type="text"
                    maxLength={24}
                    value={referralCode}
                    onChange={(e) => {
                      const clean = normalizeReferralCode(e.target.value);
                      setReferralCode(clean);
                      if (error) setError('');
                      if (clean) storePendingReferralCode(clean);
                      else clearPendingReferralCode();
                    }}
                    placeholder="Ex : K7M3NP"
                    autoCapitalize="characters"
                    autoComplete="off"
                    className="min-h-[44px] w-full rounded-lg border border-[#171715]/15 bg-white pl-10 pr-10 font-mono text-base uppercase text-[#171715] placeholder:font-sans placeholder:normal-case placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:text-[14px]"
                  />
                  {referralCode && (
                    <button
                      type="button"
                      onClick={() => {
                        clearPendingReferralCode();
                        setReferralCode('');
                        if (error) setError('');
                      }}
                      aria-label="Effacer le code de parrainage"
                      className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#8f8d87] transition hover:bg-[#f5f5f2] hover:text-[#171715]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11.5px] text-[#8f8d87]">
                  +30 jours offerts pour vous et votre parrain après 5 ventes.
                </p>
              </div>
            )}

            {error && (
              <p
                className="rounded-lg border border-[#b42318]/20 bg-[#fdf4f3] px-3 py-2 text-[13px] font-semibold text-[#b42318]"
                role="alert"
              >
                {error}
              </p>
            )}
            {notice && (
              <div
                className="space-y-2 rounded-lg border border-[#3D7A3E]/25 bg-[#eff4ee] px-3.5 py-2.5 text-[13px] font-medium text-[#2f6030]"
                role="status"
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{notice}</span>
                </div>
                {awaitingConfirm && authTab === 'signup' && (
                  <button
                    type="button"
                    onClick={() => void handleResendConfirmation()}
                    disabled={resending}
                    className="ml-6 text-[12.5px] font-semibold text-[#1f4d20] underline underline-offset-2 hover:text-[#171715] disabled:opacity-50"
                  >
                    {resending ? 'Envoi en cours…' : 'Renvoyer l’e-mail de confirmation'}
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] px-5 text-[14px] font-semibold text-white transition hover:bg-[#2f6030] disabled:opacity-60"
            >
              <span>
                {submitting
                  ? 'Vérification…'
                  : !supabaseActive
                  ? 'Configurer ma boutique'
                  : authTab === 'update'
                  ? passwordUpdated
                    ? 'Ouvrir ma boutique'
                    : 'Enregistrer le mot de passe'
                  : authTab === 'reset'
                  ? 'Envoyer le lien'
                  : authTab === 'signin'
                  ? 'Se connecter'
                  : 'Continuer'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>

            {supabaseActive && authTab === 'update' && !passwordUpdated && (
              <button
                type="button"
                onClick={() => {
                  setAuthTab('reset');
                  setPassword('');
                  setConfirmPassword('');
                  setError('');
                  setNotice('');
                }}
                className="w-full py-1 text-center text-[13px] font-medium text-[#5f5e59] hover:text-[#171715]"
              >
                Demander un nouveau lien
              </button>
            )}

            {supabaseActive && authTab === 'reset' && (
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signin');
                  setError('');
                  setNotice('');
                }}
                className="w-full py-1 text-center text-[13px] font-medium text-[#5f5e59] hover:text-[#171715]"
              >
                Retour à la connexion
              </button>
            )}
          </form>

          <p className="mt-5 text-[12px] leading-relaxed text-[#8f8d87]">
            La connexion est requise pour protéger vos données commerciales et
            activer l’assistant vocal IA sur tous vos appareils.
          </p>
        </div>
      </motion.div>
    </main>
  );
}
