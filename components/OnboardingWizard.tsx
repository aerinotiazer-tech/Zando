'use client';

import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Hammer,
  HeartPulse,
  Loader2,
  LogOut,
  MapPin,
  Phone,
  Shirt,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Tag,
} from 'lucide-react';
import type {
  AcquisitionSource,
  BusinessType,
  OnboardingProfile,
  ShopSize,
} from '@/types/shop';
import {
  ACQUISITION_SOURCE_OPTIONS,
  BUSINESS_TYPE_OPTIONS,
  GOAL_OPTIONS,
  NIGER_CITIES,
  SHOP_SIZE_OPTIONS,
  getAcquisitionSourceLabel,
  getBusinessTypeLabel,
} from '@/lib/onboardingMeta';
import { BrandLogo } from './BrandLogo';

interface OnboardingWizardProps {
  userEmail?: string;
  welcomeNotice?: string;
  initialShopName?: string;
  initialCity?: string;
  onComplete: (payload: {
    shopName: string;
    city: string;
    phone?: string;
    onboarding: OnboardingProfile;
  }) => Promise<void>;
  onSignOut?: () => void;
}

const BUSINESS_ICONS: Record<BusinessType, typeof Store> = {
  epicerie: ShoppingBag,
  vetements: Shirt,
  quincaillerie: Hammer,
  cosmetiques: Sparkles,
  pharmacie: HeartPulse,
  electronique: Smartphone,
  autre: Tag,
};

export function OnboardingWizard({
  userEmail,
  welcomeNotice,
  initialShopName = '',
  initialCity = 'Niamey',
  onComplete,
  onSignOut,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [shopName, setShopName] = useState(initialShopName);
  const [city, setCity] = useState(initialCity);
  const [phone, setPhone] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>('epicerie');
  const [acquisitionSource, setAcquisitionSource] =
    useState<AcquisitionSource | null>(null);
  const [shopSize, setShopSize] = useState<ShopSize>('starter');
  const [goals, setGoals] = useState<string[]>(['dettes', 'benefices']);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const toggleGoal = (goalId: string) => {
    setGoals((prev) =>
      prev.includes(goalId)
        ? prev.filter((id) => id !== goalId)
        : [...prev, goalId]
    );
    if (error) setError('');
  };

  const handleNext = () => {
    setError('');
    if (step === 1) {
      if (shopName.trim().length < 2) {
        setError('Indiquez le nom de votre boutique pour continuer.');
        return;
      }
      if (!city.trim()) {
        setError('Indiquez votre ville.');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!acquisitionSource) {
        setError('Sélectionnez comment vous avez découvert Zando.');
        return;
      }
      setStep(3);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      handleNext();
      return;
    }
    setError('');
    if (goals.length === 0) {
      setError('Choisissez au moins un objectif pour personnaliser Zando.');
      return;
    }
    setSubmitting(true);
    try {
      await onComplete({
        shopName: shopName.trim(),
        city: city.trim() || 'Niamey',
        phone: phone.trim() || undefined,
        onboarding: {
          businessType,
          acquisitionSource: acquisitionSource || 'autre',
          goals,
          shopSize,
          completedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de finaliser votre espace. Réessayez.'
      );
      setSubmitting(false);
    }
  };

  const progressPct = step === 1 ? 33 : step === 2 ? 66 : 100;

  return (
    <div className="flex min-h-screen flex-col bg-[#f5f5f2]">
      {/* Minimal SaaS Wizard Header */}
      <header className="sticky top-0 z-20 border-b border-[#171715]/[0.08] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-[60px] w-full max-w-[760px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={28} />
            <span className="text-[15.5px] font-extrabold tracking-[-0.025em] text-[#171715]">
              Zando
            </span>
            <span className="hidden text-[#c8c6bf] sm:inline">·</span>
            <span className="hidden text-[12.5px] font-medium text-[#5f5e59] sm:inline">
              Configuration de votre espace
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-[11.5px] font-medium text-[#8f8d87]">
              Étape {step} / 3
            </span>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#171715]/10 bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#5f5e59] transition hover:bg-[#f5f5f2] hover:text-[#171715]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Déconnexion</span>
              </button>
            )}
          </div>
        </div>
        <div className="h-[2px] w-full bg-[#171715]/[0.06]">
          <motion.div
            className="h-full bg-[#3D7A3E]"
            initial={false}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>
      </header>

      {/* Main Step Container */}
      <main className="mx-auto flex w-full max-w-[760px] flex-1 flex-col justify-center px-4 pt-6 pb-24 sm:px-6 sm:py-10">
        {welcomeNotice && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2.5 rounded-xl border border-[#3D7A3E]/25 bg-[#eff4ee] px-4 py-3 text-[13px] font-semibold text-[#2f6030]"
          >
            <Check className="h-4 w-4 shrink-0" />
            <span>{welcomeNotice}</span>
          </div>
        )}
        {userEmail && (
          <p className="mb-3 text-[12px] font-medium text-[#8f8d87]">
            Connecté en tant que{' '}
            <span className="font-semibold text-[#5f5e59]">{userEmail}</span>
          </p>
        )}

        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="zando-surface overflow-hidden p-5 sm:p-8">
            <AnimatePresence mode="wait">
              {step === 1 && (
                <motion.div
                  key="step-1"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-6"
                >
                  <div>
                    <h1 className="text-[24px] font-extrabold tracking-[-0.03em] text-[#171715] sm:text-[28px]">
                      Parlez-nous de votre boutique
                    </h1>
                    <p className="mt-1.5 text-[14px] text-[#5f5e59]">
                      Ces informations personnalisent votre tableau de bord, vos
                      reçus et vos alertes de stock.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="ob-shop-name"
                        className="mb-1.5 block text-[13px] font-semibold text-[#171715]"
                      >
                        Nom de la boutique
                      </label>
                      <div className="relative">
                        <Store className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8f8d87]" />
                        <input
                          id="ob-shop-name"
                          type="text"
                          value={shopName}
                          onChange={(e) => {
                            setShopName(e.target.value);
                            if (error) setError('');
                          }}
                          placeholder="Ex : Épicerie Plateau, Boutique Aïcha..."
                          autoFocus
                          className="min-h-[44px] w-full rounded-lg border border-[#171715]/15 bg-white pl-10 pr-4 text-[14.5px] text-[#171715] placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="ob-city"
                        className="mb-1.5 block text-[13px] font-semibold text-[#171715]"
                      >
                        Ville
                      </label>
                      <div className="relative">
                        <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8f8d87]" />
                        <input
                          id="ob-city"
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Niamey"
                          className="min-h-[44px] w-full rounded-lg border border-[#171715]/15 bg-white pl-10 pr-4 text-[14px] text-[#171715] placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none"
                        />
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {NIGER_CITIES.slice(0, 5).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setCity(c)}
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                              city.trim().toLowerCase() === c.toLowerCase()
                                ? 'border-[#3D7A3E]/35 bg-[#eff4ee] text-[#2f6030]'
                                : 'border-[#171715]/10 bg-[#f7f7f4] text-[#5f5e59] hover:text-[#171715]'
                            }`}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="ob-phone"
                        className="mb-1.5 block text-[13px] font-semibold text-[#171715]"
                      >
                        Téléphone WhatsApp{' '}
                        <span className="font-normal text-[#8f8d87]">
                          (optionnel)
                        </span>
                      </label>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8f8d87]" />
                        <input
                          id="ob-phone"
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+227 90 00 00 00"
                          className="min-h-[44px] w-full rounded-lg border border-[#171715]/15 bg-white pl-10 pr-4 text-[14px] text-[#171715] placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-[13px] font-semibold text-[#171715]">
                      Type de commerce
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {BUSINESS_TYPE_OPTIONS.map((opt) => {
                        const Icon = BUSINESS_ICONS[opt.id];
                        const selected = businessType === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setBusinessType(opt.id)}
                            className={`flex items-start gap-3 rounded-lg border p-3 text-left transition ${
                              selected
                                ? 'border-[#3D7A3E] bg-[#eff4ee]/80 ring-1 ring-[#3D7A3E]/20'
                                : 'border-[#171715]/10 bg-white hover:border-[#171715]/25 hover:bg-[#fafaf8]'
                            }`}
                          >
                            <div
                              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                                selected
                                  ? 'bg-[#3D7A3E] text-white'
                                  : 'bg-[#f5f5f2] text-[#5f5e59]'
                              }`}
                            >
                              <Icon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] font-semibold text-[#171715]">
                                {opt.label}
                              </p>
                              <p className="text-[11.5px] text-[#8f8d87]">
                                {opt.desc}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div
                  key="step-2"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-6"
                >
                  <div>
                    <h1 className="text-[24px] font-extrabold tracking-[-0.03em] text-[#171715] sm:text-[28px]">
                      Comment nous avez-vous trouvés&nbsp;?
                    </h1>
                    <p className="mt-1.5 text-[14px] text-[#5f5e59]">
                      Deux clics pour mieux comprendre notre communauté de
                      commerçants et adapter Zando à votre activité.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {ACQUISITION_SOURCE_OPTIONS.map((opt) => {
                      const selected = acquisitionSource === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setAcquisitionSource(opt.id);
                            if (error) setError('');
                          }}
                          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left transition ${
                            selected
                              ? 'border-[#3D7A3E] bg-[#eff4ee]/80 ring-1 ring-[#3D7A3E]/20'
                              : 'border-[#171715]/10 bg-white hover:border-[#171715]/25 hover:bg-[#fafaf8]'
                          }`}
                        >
                          <div>
                            <p className="text-[13.5px] font-semibold text-[#171715]">
                              {opt.label}
                            </p>
                            <p className="text-[11.5px] text-[#8f8d87]">
                              {opt.desc}
                            </p>
                          </div>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              selected
                                ? 'border-[#3D7A3E] bg-[#3D7A3E] text-white'
                                : 'border-[#171715]/20 bg-white'
                            }`}
                          >
                            {selected && <Check className="h-3 w-3" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="border-t border-[#171715]/[0.07] pt-5">
                    <p className="mb-2.5 text-[13px] font-semibold text-[#171715]">
                      Quelle est la taille de votre boutique&nbsp;?
                    </p>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {SHOP_SIZE_OPTIONS.map((opt) => {
                        const selected = shopSize === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setShopSize(opt.id)}
                            className={`rounded-lg border px-3.5 py-3 text-left transition ${
                              selected
                                ? 'border-[#3D7A3E] bg-[#eff4ee]/80 ring-1 ring-[#3D7A3E]/20'
                                : 'border-[#171715]/10 bg-white hover:border-[#171715]/25 hover:bg-[#fafaf8]'
                            }`}
                          >
                            <p className="text-[13px] font-semibold text-[#171715]">
                              {opt.label}
                            </p>
                            <p className="mt-0.5 text-[11.5px] text-[#8f8d87]">
                              {opt.desc}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}

              {step === 3 && (
                <motion.div
                  key="step-3"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-6"
                >
                  <div>
                    <h1 className="text-[24px] font-extrabold tracking-[-0.03em] text-[#171715] sm:text-[28px]">
                      Pourquoi utilisez-vous Zando&nbsp;?
                    </h1>
                    <p className="mt-1.5 text-[14px] text-[#5f5e59]">
                      Sélectionnez une ou plusieurs priorités. Nous mettrons en
                      avant les outils qui comptent le plus pour vous.
                    </p>
                  </div>

                  <div className="space-y-2">
                    {GOAL_OPTIONS.map((opt) => {
                      const selected = goals.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleGoal(opt.id)}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left transition ${
                            selected
                              ? 'border-[#3D7A3E] bg-[#eff4ee]/80 ring-1 ring-[#3D7A3E]/20'
                              : 'border-[#171715]/10 bg-white hover:border-[#171715]/25 hover:bg-[#fafaf8]'
                          }`}
                        >
                          <div>
                            <p className="text-[13.5px] font-semibold text-[#171715]">
                              {opt.label}
                            </p>
                            <p className="text-[12px] text-[#5f5e59]">
                              {opt.desc}
                            </p>
                          </div>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                              selected
                                ? 'border-[#3D7A3E] bg-[#3D7A3E] text-white'
                                : 'border-[#171715]/20 bg-white'
                            }`}
                          >
                            {selected && <Check className="h-3 w-3" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Calm Summary Strip */}
                  <div className="rounded-lg border border-[#171715]/[0.08] bg-[#f7f7f4] px-4 py-3 text-[12.5px] text-[#5f5e59]">
                    <span className="font-semibold text-[#171715]">
                      {shopName.trim()}
                    </span>{' '}
                    · {city.trim() || 'Niamey'} ·{' '}
                    {getBusinessTypeLabel(businessType)} · via{' '}
                    {getAcquisitionSourceLabel(acquisitionSource || 'autre')}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {error && (
              <p
                role="alert"
                className="mt-5 rounded-lg border border-[#b42318]/20 bg-[#fdf4f3] px-3.5 py-2.5 text-[13px] font-semibold text-[#b42318]"
              >
                {error}
              </p>
            )}

            {/* Wizard Actions */}
            <div className="mt-7 flex items-center justify-between gap-3 border-t border-[#171715]/[0.08] pt-5">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStep((prev) => (prev === 3 ? 2 : 1));
                  }}
                  disabled={submitting}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#171715]/12 bg-white px-4 text-[13.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] disabled:opacity-60"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Retour</span>
                </button>
              ) : (
                <span className="text-[12px] text-[#8f8d87]">
                  Moins d&apos;une minute
                </span>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] px-6 text-[14px] font-semibold text-white transition hover:bg-[#2f6030] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Création…</span>
                  </>
                ) : step < 3 ? (
                  <>
                    <span>Continuer</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                ) : (
                  <>
                    <span>Lancer ma boutique</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
