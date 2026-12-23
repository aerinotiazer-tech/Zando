import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  Phone,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AuthUserProfile,
  BillingPeriod,
  SubscriptionStatus,
} from '@/types/shop';
import {
  DEFAULT_AIRTEL_MONEY_NUMBER,
  DEFAULT_PAYMENT_METHODS_LABEL,
  PLAN_DEFINITIONS,
  formatFrenchShortDate,
  getPlanLabel,
  getPlanPriceFcfa,
  isValidAirtelTransactionId,
  parseSupportWhatsappNumbers,
} from '@/lib/billingLogic';
import { formatFCFA } from '@/lib/shopLogic';
import {
  NIGER_PAYMENT_METHODS,
  buildPaymentLaunchPlan,
  detectClientPlatform,
  type PaymentMethodId,
} from '@/lib/paymentMethods';
import { isSupabaseConfigured } from '@/lib/supabase';
import { supabaseSync } from '@/lib/supabaseSync';
import { dataLayer } from '@/lib/dataLayer';
import { BrandLogo } from '@/components/BrandLogo';
import { MarketingHeader } from '@/components/MarketingHeader';
import { MarketingFooter } from '@/components/MarketingFooter';

export function TarifsPage() {
  const navigate = useNavigate();
  const [period, setPeriod] = useState<BillingPeriod>('monthly');
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [sub, setSub] = useState<SubscriptionStatus | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<'plus' | 'pro' | null>(null);
  const [selectedMethod, setSelectedMethod] =
    useState<PaymentMethodId>('airtel_money');
  const [txId, setTxId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState('');
  const [paySuccess, setPaySuccess] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadAccount = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const current = await supabaseSync.getCurrentUser();
    setUser(current);
    if (current) {
      const status = await supabaseSync.getSubscriptionStatus(current.id);
      if (status) setSub(status);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadAccount();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadAccount]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSelectPlan = (planId: 'free' | 'plus' | 'pro') => {
    if (planId === 'free') {
      navigate(user ? '/app' : '/connexion');
      return;
    }
    if (!user && isSupabaseConfigured()) {
      navigate('/connexion');
      return;
    }
    setPayError('');
    setPaySuccess('');
    setTxId('');
    setSelectedPlan(planId);
  };

  const handleSubmitPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPlan || submitting) return;
    if (!isValidAirtelTransactionId(txId)) {
      setPayError(
        'Entre un ID de transaction valide (6 à 64 lettres ou chiffres).'
      );
      return;
    }
    setPayError('');
    setPaySuccess('');
    setSubmitting(true);
    const shopName = dataLayer.getSnapshot().settings.shopName || '';
    const res = await supabaseSync.submitAirtelPayment({
      plan: selectedPlan,
      billingPeriod: period,
      transactionId: txId.trim(),
      shopName,
    });
    setSubmitting(false);
    if (!res.ok) {
      setPayError(res.error || "Impossible d'envoyer ta preuve de paiement.");
      return;
    }
    setPaySuccess(
      'Paiement envoyé ! Statut : en attente de vérification. Ton abonnement sera activé dès validation.'
    );
    setTxId('');
    await loadAccount();
  };

  const isPioneer = Boolean(sub?.isPioneer);
  const envAirtel = String(
    (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
      ?.VITE_AIRTEL_MONEY_NUMBER || ''
  ).trim();
  const rawSubNumber = sub?.airtelMoneyNumber?.trim() || '';
  const airtelNumber =
    rawSubNumber && rawSubNumber !== '[TON NUMÉRO]'
      ? rawSubNumber
      : envAirtel && envAirtel !== '[TON NUMÉRO]'
      ? envAirtel
      : DEFAULT_AIRTEL_MONEY_NUMBER;
  const supportNumbers = parseSupportWhatsappNumbers(sub?.supportWhatsappNumber);
  const userRef = sub?.referenceCode || 'ZDO-XXXXXX';
  const checkoutAmount = selectedPlan
    ? getPlanPriceFcfa(selectedPlan, period, isPioneer)
    : 0;
  const activeMethodDef =
    NIGER_PAYMENT_METHODS.find((m) => m.id === selectedMethod) ||
    NIGER_PAYMENT_METHODS[0];
  const launchPlan = buildPaymentLaunchPlan(
    selectedMethod,
    airtelNumber,
    formatFCFA(checkoutAmount, 'FCFA'),
    detectClientPlatform()
  );

  const handleChoosePaymentMethod = (methodId: PaymentMethodId) => {
    setSelectedMethod(methodId);
    setPayError('');
    void handleCopy('airtel', airtelNumber);
  };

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
          {/* Header Card */}
          <div className="zando-surface p-6 sm:p-10">
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div>
                <div className="flex items-center gap-2.5">
                  <BrandLogo size={26} />
                  <p className="font-mono text-[12px] text-[#6b6963]">
                    Tarifs simples en FCFA
                  </p>
                </div>
                <h1 className="mt-3 text-[32px] font-extrabold leading-[1.08] tracking-[-0.032em] text-[#23221f] sm:text-[42px]">
                  Choisis l&apos;offre adaptée{' '}
                  <span className="font-serif font-medium italic text-[#3D7A3E]">
                    à ta boutique
                  </span>
                  .
                </h1>
                <p className="mt-3 max-w-[580px] text-[15px] leading-relaxed text-[#6b6963]">
                  Tes ventes, dettes et stocks ne sont jamais bloqués ni
                  supprimés, même si ton abonnement expire : tu repasses
                  simplement au Gratuit.
                </p>
              </div>

              {/* Monthly / Annual Switch */}
              <div
                className="inline-flex w-fit shrink-0 items-center rounded-xl border border-[#37352f]/12 bg-[#f5f5f2] p-1"
                role="tablist"
                aria-label="Durée d'abonnement"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={period === 'monthly'}
                  onClick={() => setPeriod('monthly')}
                  className={`min-h-[40px] rounded-lg px-4 text-[13.5px] font-semibold transition ${
                    period === 'monthly'
                      ? 'bg-white text-[#171715] shadow-sm'
                      : 'text-[#6b6963] hover:text-[#171715]'
                  }`}
                >
                  Mensuel
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={period === 'annual'}
                  onClick={() => setPeriod('annual')}
                  className={`flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-[13.5px] font-semibold transition ${
                    period === 'annual'
                      ? 'bg-white text-[#171715] shadow-sm'
                      : 'text-[#6b6963] hover:text-[#171715]'
                  }`}
                >
                  <span>Annuel</span>
                  <span className="rounded bg-[#eef4ed] px-1.5 py-0.5 text-[11px] font-bold text-[#3D7A3E]">
                    2 mois offerts
                  </span>
                </button>
              </div>
            </div>

            {/* Active subscription status for logged-in merchants */}
            {user && sub && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#3D7A3E]/20 bg-[#eef4ed]/70 px-4 py-3">
                <div className="space-y-0.5">
                  <p className="text-[13.5px] font-bold text-[#171715]">
                    Ton offre actuelle :{' '}
                    <span className="text-[#3D7A3E]">
                      {getPlanLabel(sub.plan)}
                    </span>
                    {sub.isPioneer && (
                      <span className="ml-2 rounded bg-[#3D7A3E] px-2 py-0.5 text-[11px] font-semibold text-white">
                        Pionnier #{sub.pioneerNumber} · -30 % à vie
                      </span>
                    )}
                  </p>
                  <p className="text-[12.5px] text-[#5f5e59]">
                    {sub.plan !== 'free' && sub.planExpiresAt
                      ? `Valable jusqu’au ${formatFrenchShortDate(sub.planExpiresAt)}.`
                      : sub.expired
                      ? 'Ton abonnement a expiré — tu es repassé sur Gratuit sans perdre aucune donnée.'
                      : `Quota IA ce mois-ci : ${sub.quota.used} / ${sub.quota.limit}.`}
                    {sub.referralBonusDays > 0 &&
                      ` (+${sub.referralBonusDays} j gagnés via parrainage)`}
                  </p>
                </div>
                {sub.latestPayment && (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#37352f]/10 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#23221f]">
                    <Clock className="h-3.5 w-3.5 text-[#9a5b13]" />
                    <span>
                      Dernier paiement ({getPlanLabel(sub.latestPayment.plan)}) :{' '}
                      {sub.latestPayment.status === 'pending'
                        ? 'En attente'
                        : sub.latestPayment.status === 'approved'
                        ? 'Validé'
                        : 'Refusé'}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Factual Pioneer Notice (no fake countdown / no fake spots left) */}
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#37352f]/10 bg-[#fafaf8] px-4 py-3.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A3E]" />
              <p className="text-[13.5px] leading-relaxed text-[#4f4d47]">
                <strong className="text-[#171715]">Offre Pionniers :</strong> les
                100 premières boutiques inscrites profitent de 180 jours de Plus
                offerts, puis -30 % à vie (Plus à 700 F/mois, Pro à 1 750
                F/mois). Les mois gagnés par parrainage s&apos;ajoutent
                automatiquement à ton abonnement.
              </p>
            </div>
          </div>

          {/* 3 Pricing Cards — Plus centered and larger */}
          <section className="grid items-center gap-5 lg:grid-cols-3">
            {PLAN_DEFINITIONS.map((plan) => {
              const price = getPlanPriceFcfa(plan.id, period, isPioneer);
              const isCurrent = user && sub?.plan === plan.id;
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-xl border bg-white transition ${
                    plan.recommended
                      ? 'border-2 border-[#3D7A3E] p-7 shadow-[0_8px_28px_rgba(61,122,62,0.12)] sm:p-9 lg:-my-3 lg:py-11'
                      : 'border-[#37352f]/12 p-6 sm:p-7'
                  }`}
                >
                  <div>
                    <p className="text-[13px] font-medium text-[#6b6963]">
                      {plan.tagline}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <h2 className="text-[24px] font-extrabold tracking-[-0.02em] text-[#23221f]">
                        {plan.name}
                      </h2>
                      {plan.recommended && (
                        <span className="shrink-0 rounded-md bg-[#3D7A3E] px-2.5 py-1 text-[11px] font-bold text-white">
                          Recommandé
                        </span>
                      )}
                    </div>

                    <div className="mt-5 flex flex-wrap items-baseline gap-1.5 border-b border-[#37352f]/10 pb-5">
                      <span
                        className={`font-extrabold leading-none tracking-[-0.03em] text-[#23221f] tabular-nums ${
                          plan.recommended ? 'text-[38px]' : 'text-[32px]'
                        }`}
                      >
                        {formatFCFA(price, 'F')}
                      </span>
                      <span className="text-[13.5px] font-medium text-[#6b6963]">
                        {plan.id === 'free'
                          ? 'pour toujours'
                          : period === 'annual'
                          ? '/ an'
                          : '/ mois'}
                      </span>
                      {plan.id !== 'free' && isPioneer && (
                        <span className="rounded bg-[#eef4ed] px-1.5 py-0.5 text-[11px] font-bold text-[#3D7A3E]">
                          Tarif pionnier -30 %
                        </span>
                      )}
                    </div>

                    {plan.id !== 'free' && period === 'annual' && (
                      <p className="mt-2 text-[12px] font-semibold text-[#3D7A3E]">
                        2 mois offerts inclus
                      </p>
                    )}

                    <ul className="mt-6 space-y-3">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2.5 text-[14px] font-medium text-[#23221f]"
                        >
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A3E]" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-8">
                    <button
                      type="button"
                      onClick={() => handleSelectPlan(plan.id)}
                      className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg px-5 text-[14px] font-semibold transition ${
                        plan.recommended
                          ? 'bg-[#3D7A3E] text-white hover:bg-[#316432]'
                          : plan.id === 'pro'
                          ? 'bg-[#171715] text-white hover:bg-[#2a2a26]'
                          : 'border border-[#37352f]/15 bg-[#f7f6f3] text-[#23221f] hover:bg-[#efefed]'
                      }`}
                    >
                      <span>
                        {isCurrent && plan.id === 'free'
                          ? 'Ton offre actuelle'
                          : isCurrent
                          ? `Prolonger ${plan.name}`
                          : plan.ctaLabel}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Wave, Amana & Airtel Money payment + Support explanation */}
          <div className="zando-callout flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef4ed] text-[#3D7A3E]">
                <Smartphone className="h-5 w-5" />
              </div>
              <div className="space-y-2">
                <p className="text-[14.5px] font-bold text-[#23221f]">
                  Paiement simple par {DEFAULT_PAYMENT_METHODS_LABEL}
                </p>
                <p className="text-[13px] text-[#6b6963]">
                  Envoie le montant exact au{' '}
                  <strong className="font-mono text-[#171715]">
                    {airtelNumber}
                  </strong>
                  , indique ton numéro Zando en référence, puis saisis l&apos;ID
                  de transaction. On valide sous peu.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="text-[12px] font-semibold text-[#5f5e59]">
                    Support WhatsApp :
                  </span>
                  {supportNumbers.map((num) => (
                    <a
                      key={num}
                      href={`https://wa.me/${num.replace(/\D/g, '')}?text=${encodeURIComponent(
                        `Bonjour support Zando, j'ai une question sur les abonnements.`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#3D7A3E]/25 bg-white px-2.5 py-1 font-mono text-[12px] font-semibold text-[#3D7A3E] transition hover:bg-[#eff4ee]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>{num}</span>
                    </a>
                  ))}
                </div>
              </div>
            </div>
            <Link
              to={user ? '/app' : '/connexion'}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-[#37352f]/12 bg-white px-4 text-[13.5px] font-semibold text-[#23221f] transition hover:bg-[#efefed]"
            >
              <span>{user ? 'Retour à ma boutique' : 'Créer mon compte'}</span>
              <ArrowRight className="h-4 w-4 text-[#3D7A3E]" />
            </Link>
          </div>
        </motion.div>
      </main>

      {/* Airtel Money Manual Checkout Modal */}
      <AnimatePresence>
        {selectedPlan && (
          <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedPlan(null)}
              className="fixed inset-0 bg-[#171715]/40 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              role="dialog"
              aria-modal="true"
              aria-label="Paiement par Wave, Amana ou Airtel Money"
              className="relative z-10 max-h-[92vh] w-full max-w-[460px] overflow-y-auto rounded-t-2xl border border-[#171715]/10 bg-white p-6 shadow-2xl sm:rounded-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] font-semibold text-[#3D7A3E]">
                    Paiement manuel · Niger
                  </p>
                  <h2 className="mt-0.5 text-[20px] font-extrabold text-[#171715]">
                    Zando {getPlanLabel(selectedPlan)} ({period === 'annual' ? '1 an' : '1 mois'})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPlan(null)}
                  aria-label="Fermer"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#171715]/10 text-[#5f5e59] hover:bg-[#f5f5f2]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 space-y-3 rounded-xl border border-[#171715]/10 bg-[#f7f6f3] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11.5px] font-medium text-[#6b6963]">
                      Montant exact à envoyer
                    </p>
                    <p className="text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-[#171715] tabular-nums">
                      {formatFCFA(checkoutAmount, 'FCFA')}
                    </p>
                  </div>
                  {isPioneer && (
                    <span className="rounded bg-[#eef4ed] px-2 py-1 text-[11px] font-bold text-[#3D7A3E]">
                      -30 % pionnier
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[#171715]/[0.08] pt-3">
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-medium text-[#6b6963]">
                      Numéro de paiement
                    </p>
                    <p className="truncate font-mono text-[15px] font-bold text-[#171715]">
                      {airtelNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy('airtel', airtelNumber)}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[#171715]/12 bg-white px-3 text-[12px] font-semibold text-[#171715] hover:bg-[#f5f5f2]"
                  >
                    {copiedKey === 'airtel' ? (
                      <Check className="h-3.5 w-3.5 text-[#3D7A3E]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedKey === 'airtel' ? 'Copié' : 'Copier'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[#171715]/[0.08] pt-3">
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-medium text-[#6b6963]">
                      Référence (ton numéro Zando)
                    </p>
                    <p className="truncate font-mono text-[15px] font-bold text-[#3D7A3E]">
                      {userRef}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy('ref', userRef)}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[#171715]/12 bg-white px-3 text-[12px] font-semibold text-[#171715] hover:bg-[#f5f5f2]"
                  >
                    {copiedKey === 'ref' ? (
                      <Check className="h-3.5 w-3.5 text-[#3D7A3E]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedKey === 'ref' ? 'Copié' : 'Copier'}</span>
                  </button>
                </div>
              </div>

              {/* Interactive Niger payment chooser */}
              <div className="mt-5">
                <p className="mb-2 text-[13px] font-semibold text-[#171715]">
                  1. Choisis ton moyen de paiement
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {NIGER_PAYMENT_METHODS.map((method) => {
                    const active = selectedMethod === method.id;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        onClick={() => handleChoosePaymentMethod(method.id)}
                        className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                          active
                            ? 'border-[#3D7A3E] bg-[#eef4ed] ring-1 ring-[#3D7A3E]/25'
                            : 'border-[#171715]/12 bg-white hover:bg-[#f7f6f3]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-[13.5px] font-bold text-[#171715]">
                            {method.label}
                          </span>
                          {active && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#3D7A3E]" />
                          )}
                        </div>
                        <span className="mt-0.5 text-[11.5px] text-[#5f5e59]">
                          {method.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Direct launch action + short 3-step guide */}
                <div className="mt-3 rounded-xl border border-[#3D7A3E]/20 bg-[#f7faf6] p-3.5">
                  {launchPlan.primaryUrl && (
                    <a
                      href={launchPlan.primaryUrl}
                      target={launchPlan.openInNewTab ? '_blank' : undefined}
                      rel={launchPlan.openInNewTab ? 'noopener noreferrer' : undefined}
                      onClick={() => void handleCopy('airtel', airtelNumber)}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#171715] px-4 text-[13.5px] font-semibold text-white transition hover:bg-[#2a2a26]"
                    >
                      {activeMethodDef.ussdCode ? (
                        <Phone className="h-4 w-4" />
                      ) : (
                        <ExternalLink className="h-4 w-4" />
                      )}
                      <span>{launchPlan.actionLabel}</span>
                    </a>
                  )}
                  <ol className="mt-2.5 space-y-1 text-[12px] leading-snug text-[#464540]">
                    {launchPlan.steps.map((step, i) => (
                      <li key={step}>
                        <span className="font-bold text-[#3D7A3E]">{i + 1}.</span>{' '}
                        {step}
                      </li>
                    ))}
                  </ol>
                  <p className="mt-2 text-[11px] text-[#6b6963]">
                    Par sécurité, ton téléphone te demandera toujours de confirmer avec ton code secret.
                  </p>
                </div>
              </div>

              <form onSubmit={(e) => void handleSubmitPayment(e)} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="airtel-tx-id"
                    className="mb-1.5 block text-[13px] font-semibold text-[#171715]"
                  >
                    2. {activeMethodDef.txLabel}
                  </label>
                  <input
                    id="airtel-tx-id"
                    type="text"
                    value={txId}
                    onChange={(e) => setTxId(e.target.value)}
                    placeholder={activeMethodDef.txPlaceholder}
                    className="min-h-[46px] w-full rounded-lg border border-[#171715]/15 bg-[#f7f6f3] px-3.5 font-mono text-base font-medium text-[#171715] placeholder:text-[#8f8d87] focus:border-[#3D7A3E] focus:bg-white focus:outline-none sm:text-[14px]"
                  />
                  <p className="mt-1 text-[11.5px] text-[#6b6963]">
                    Chaque ID de transaction ne peut servir qu&apos;une seule fois.
                  </p>
                </div>

                {payError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#b42318]/20 bg-[#fdf4f3] px-3.5 py-2.5 text-[13px] font-semibold text-[#b42318]"
                  >
                    {payError}
                  </div>
                )}

                {paySuccess && (
                  <div
                    role="status"
                    className="rounded-lg border border-[#3D7A3E]/25 bg-[#eef4ed] px-3.5 py-2.5 text-[13px] font-semibold text-[#2f6030]"
                  >
                    {paySuccess}
                  </div>
                )}

                <div className="flex items-center gap-2 text-[11.5px] text-[#6b6963]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#3D7A3E]" />
                  <span>
                    Le montant exact est vérifié côté serveur. Statut affiché :{' '}
                    <strong>en attente</strong> jusqu&apos;à validation.
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !txId.trim()}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] px-5 text-[14px] font-semibold text-white transition hover:bg-[#316432] disabled:opacity-55"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {submitting ? 'Envoi...' : 'Envoyer ma preuve de paiement'}
                  </span>
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <MarketingFooter />
    </div>
  );
}
