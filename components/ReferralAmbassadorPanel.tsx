'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  Megaphone,
  MessageCircle,
  Send,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  AmbassadorChannel,
  AmbassadorPayout,
  AmbassadorProfile,
  AuthUserProfile,
  PayoutMethod,
  ReferralProfile,
  ReferralRecord,
} from '@/types/shop';
import {
  AMBASSADOR_CHANNEL_OPTIONS,
  PAYOUT_METHOD_OPTIONS,
  REFERRAL_MILESTONES,
  buildAmbassadorPromoScripts,
  buildReferralShareUrl,
  buildReferralWhatsAppUrl,
  computeReferralSummary,
  deriveFallbackReferralCode,
  getChannelLabel,
  getPayoutMethodLabel,
  normalizeReferralCode,
} from '@/lib/referralLogic';
import { NIGER_CITIES } from '@/lib/onboardingMeta';
import { formatFCFA } from '@/lib/shopLogic';
import { supabaseSync } from '@/lib/supabaseSync';

interface ReferralAmbassadorPanelProps {
  user: AuthUserProfile | null;
  shopName?: string;
  shopCity?: string;
  shopPhone?: string;
  defaultSubTab?: 'referral' | 'ambassador' | 'admin';
}

export function ReferralAmbassadorPanel({
  user,
  shopName,
  shopCity,
  shopPhone,
  defaultSubTab = 'referral',
}: ReferralAmbassadorPanelProps) {
  const [subTab, setSubTab] = useState<'referral' | 'ambassador' | 'admin'>(
    defaultSubTab
  );
  const [loading, setLoading] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<ReferralProfile | null>(null);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [ambassador, setAmbassador] = useState<AmbassadorProfile | null>(null);
  const [payouts, setPayouts] = useState<AmbassadorPayout[]>([]);

  // Admin state
  const [adminAmbassadors, setAdminAmbassadors] = useState<
    Array<AmbassadorProfile & { referralCount: number; totalFcfa: number }>
  >([]);
  const [adminPayouts, setAdminPayouts] = useState<AmbassadorPayout[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);

  // Copy & feedback state
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // Ambassador application form state
  const [fullName, setFullName] = useState('');
  const [city, setCity] = useState(shopCity || 'Niamey');
  const [phone, setPhone] = useState(shopPhone || '');
  const [channel, setChannel] = useState<AmbassadorChannel>('whatsapp');
  const [handle, setHandle] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>('airtel_money');
  const [payoutAccount, setPayoutAccount] = useState(shopPhone || '');
  const [notes, setNotes] = useState('');
  const [applying, setApplying] = useState(false);

  // Payout request state
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);

  const userId = user?.id;
  const loadHub = useCallback(async () => {
    setLoading(true);
    setError('');
    if (!userId) {
      setProfile({
        userId: 'local',
        referralCode: deriveFallbackReferralCode(shopName || 'zando'),
        proBonusDays: 0,
        rewardBalanceFcfa: 0,
        createdAt: new Date().toISOString(),
      });
      setReferrals([]);
      setAmbassador(null);
      setPayouts([]);
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    const res = await supabaseSync.getReferralHubState(userId);
    setProfile(res.profile);
    setReferrals(res.referrals);
    setAmbassador(res.ambassador);
    setPayouts(res.payouts);
    setIsAdmin(res.isAdmin);
    setSchemaMissing(res.schemaMissing);
    setLoading(false);

    if (res.isAdmin) {
      setAdminLoading(true);
      const adminRes = await supabaseSync.listAdminAmbassadors();
      setAdminAmbassadors(adminRes.ambassadors);
      setAdminPayouts(adminRes.payouts);
      setAdminLoading(false);
    }
  }, [userId, shopName]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadHub();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadHub]);

  const activeCode =
    (ambassador?.status === 'active' && ambassador.customCode) ||
    profile?.referralCode ||
    deriveFallbackReferralCode(user?.id || shopName);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://zando.app';
  const shareUrl = buildReferralShareUrl(origin, activeCode);
  const waUrl = buildReferralWhatsAppUrl(activeCode, shareUrl, shopName);
  const summary = computeReferralSummary(profile, referrals, ambassador, payouts);
  const promoScripts = buildAmbassadorPromoScripts(activeCode, shareUrl);

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 2000);
    } catch {
      setError('Copie automatique impossible sur ce navigateur.');
    }
  };

  const handleApplyAmbassador = async (e: FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      setError('Connectez-vous à votre compte Zando pour devenir ambassadeur.');
      return;
    }
    if (fullName.trim().length < 2) {
      setError('Indiquez votre nom complet.');
      return;
    }
    if (!phone.trim()) {
      setError('Indiquez votre numéro WhatsApp.');
      return;
    }
    const cleanCode = normalizeReferralCode(customCode);
    if (cleanCode.length < 3) {
      setError('Choisissez un code promo d’au moins 3 caractères (ex. NIAMEY10).');
      return;
    }
    if (!payoutAccount.trim()) {
      setError('Indiquez votre numéro de retrait Mobile Money / Nita / Amana.');
      return;
    }

    setError('');
    setFeedback('');
    setApplying(true);
    const res = await supabaseSync.submitAmbassadorApplication({
      userId: user.id,
      email: user.email,
      fullName: fullName.trim(),
      city: city.trim() || 'Niamey',
      phone: phone.trim(),
      channel,
      handle: handle.trim() || undefined,
      customCode: cleanCode,
      payoutMethod,
      payoutAccount: payoutAccount.trim(),
      notes: notes.trim() || undefined,
    });
    setApplying(false);

    if (!res.ok) {
      setError(res.error || 'Envoi impossible pour le moment.');
      return;
    }
    setFeedback(
      'Candidature ambassadeur enregistrée ! Vous serez activé après validation.'
    );
    await loadHub();
  };

  const handleRequestPayout = async (e: FormEvent) => {
    e.preventDefault();
    if (!ambassador) return;
    const numericAmount = Number(withdrawAmount.replace(/\s+/g, ''));
    if (!Number.isFinite(numericAmount) || numericAmount < 1000) {
      setError('Montant minimum de retrait : 1 000 FCFA.');
      return;
    }
    if (numericAmount > summary.availableFcfa) {
      setError('Le montant dépasse votre solde disponible.');
      return;
    }
    setError('');
    setFeedback('');
    setWithdrawing(true);
    const res = await supabaseSync.requestAmbassadorPayout(
      numericAmount,
      ambassador.payoutMethod,
      ambassador.payoutAccount || ambassador.phone
    );
    setWithdrawing(false);
    if (!res.ok) {
      setError(res.error || 'Impossible de demander ce retrait.');
      return;
    }
    setWithdrawAmount('');
    setFeedback('Demande de retrait envoyée. Paiement traité sous 24 à 48 h.');
    await loadHub();
  };

  const handleAdminReview = async (
    targetUserId: string,
    status: 'active' | 'paused' | 'rejected',
    commissionFcfa = 1000
  ) => {
    setError('');
    setFeedback('');
    const res = await supabaseSync.adminReviewAmbassador({
      userId: targetUserId,
      status,
      commissionPerShopFcfa: commissionFcfa,
    });
    if (!res.ok) {
      setError(res.error || 'Action impossible.');
      return;
    }
    setFeedback(
      status === 'active'
        ? 'Ambassadeur activé avec succès.'
        : 'Statut ambassadeur mis à jour.'
    );
    await loadHub();
  };

  const handleAdminMarkPaid = async (
    payoutId: string,
    status: 'paid' | 'rejected'
  ) => {
    setError('');
    const res = await supabaseSync.adminMarkPayoutPaid(payoutId, status);
    if (!res.ok) {
      setError(res.error || 'Mise à jour impossible.');
      return;
    }
    setFeedback(
      status === 'paid' ? 'Retrait marqué comme payé.' : 'Retrait refusé.'
    );
    await loadHub();
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-xl bg-[#f5f5f2]" />
        <div className="h-32 animate-pulse rounded-xl bg-[#f5f5f2]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation segmented control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Programme promotionnel"
          className="inline-flex rounded-lg border border-[#171715]/10 bg-[#f5f5f2] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'referral'}
            onClick={() => setSubTab('referral')}
            className={`min-h-[36px] whitespace-nowrap rounded-md px-3 text-[12.5px] font-semibold transition ${
              subTab === 'referral'
                ? 'bg-white text-[#171715] shadow-sm'
                : 'text-[#5f5e59] hover:text-[#171715]'
            }`}
          >
            Parrainage
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'ambassador'}
            onClick={() => setSubTab('ambassador')}
            className={`min-h-[36px] whitespace-nowrap rounded-md px-3 text-[12.5px] font-semibold transition ${
              subTab === 'ambassador'
                ? 'bg-white text-[#171715] shadow-sm'
                : 'text-[#5f5e59] hover:text-[#171715]'
            }`}
          >
            Compte Ambassadeur
          </button>
          {isAdmin && (
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'admin'}
              onClick={() => setSubTab('admin')}
              className={`min-h-[36px] whitespace-nowrap rounded-md px-3 text-[12.5px] font-semibold transition ${
                subTab === 'admin'
                  ? 'bg-white text-[#171715] shadow-sm'
                  : 'text-[#5f5e59] hover:text-[#171715]'
              }`}
            >
              Gestion ({adminAmbassadors.length})
            </button>
          )}
        </div>

        <span className="font-mono text-[12px] font-semibold text-[#3D7A3E] tabular-nums">
          Code : {activeCode}
        </span>
      </div>

      {schemaMissing && (
        <p className="rounded-lg border border-[#9a5b13]/25 bg-[#faf6ee] px-3.5 py-2.5 text-[12.5px] font-medium text-[#7c490e]">
          Exécutez la mise à jour de <code className="font-mono">supabase/schema.sql</code> dans Supabase pour activer le suivi serveur des parrainages et retraits.
        </p>
      )}

      {error && (
        <p
          className="rounded-lg border border-[#b42318]/20 bg-[#fdf4f3] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#b42318]"
          role="alert"
        >
          {error}
        </p>
      )}

      {feedback && (
        <p
          className="flex items-center gap-2 rounded-lg border border-[#3D7A3E]/25 bg-[#eff4ee] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#2f6030]"
          role="status"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </p>
      )}

      {subTab === 'referral' && (
        <div className="space-y-6">
          {/* Invite card */}
          <div className="rounded-xl border border-[#171715]/10 bg-[#f7f7f4] p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eff4ee] text-[#3D7A3E]">
                <Gift className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-[15px] font-bold text-[#171715]">
                  Invitez des commerçants, gagnez du Pro offert
                </h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#5f5e59]">
                  Votre ami reçoit <strong className="text-[#171715]">14 jours Pro offerts</strong> à l&apos;ouverture de sa boutique, et vous gagnez <strong className="text-[#171715]">+30 jours Pro</strong> par boutique activée.
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="flex min-h-[42px] flex-1 items-center justify-between gap-2 rounded-lg border border-[#171715]/12 bg-white px-3">
                <span className="truncate font-mono text-[12.5px] text-[#171715]">
                  {shareUrl}
                </span>
                <button
                  type="button"
                  onClick={() => void copyText('share-url', shareUrl)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[12px] font-semibold text-[#3D7A3E] transition hover:bg-[#eff4ee]"
                >
                  {copiedId === 'share-url' ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copié</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copier</span>
                    </>
                  )}
                </button>
              </div>

              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#3D7A3E] px-4 text-[13px] font-semibold text-white transition hover:bg-[#2f6030]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Inviter sur WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Metrics strip */}
          <dl className="grid grid-cols-3 divide-x divide-[#171715]/[0.08] rounded-xl border border-[#171715]/10 bg-white">
            <div className="px-3 py-3.5 sm:px-4">
              <dt className="text-[11.5px] text-[#8f8d87]">Boutiques invitées</dt>
              <dd className="mt-1 font-mono text-[20px] font-bold text-[#171715] tabular-nums">
                {summary.totalInvited}
              </dd>
            </div>
            <div className="px-3 py-3.5 sm:px-4">
              <dt className="text-[11.5px] text-[#8f8d87]">Jours Pro gagnés</dt>
              <dd className="mt-1 font-mono text-[20px] font-bold text-[#3D7A3E] tabular-nums">
                +{summary.earnedProDays} j
              </dd>
            </div>
            <div className="px-3 py-3.5 sm:px-4">
              <dt className="text-[11.5px] text-[#8f8d87]">Gains cumulés</dt>
              <dd className="mt-1 font-mono text-[17px] font-bold text-[#171715] tabular-nums sm:text-[20px]">
                {formatFCFA(summary.earnedFcfa, 'F')}
              </dd>
            </div>
          </dl>

          {/* Milestones */}
          <div>
            <h3 className="mb-2 text-[13.5px] font-bold text-[#171715]">
              Paliers de récompenses
            </h3>
            <div className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
              {REFERRAL_MILESTONES.map((m) => {
                const reached = summary.activeShops >= m.target;
                return (
                  <div
                    key={m.target}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#171715]">
                        {m.title}
                      </p>
                      <p className="text-[12px] text-[#8f8d87]">{m.reward}</p>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-[12px] font-semibold tabular-nums ${
                        reached ? 'text-[#3D7A3E]' : 'text-[#8f8d87]'
                      }`}
                    >
                      {reached
                        ? 'Débloqué'
                        : `${Math.min(summary.activeShops, m.target)}/${m.target}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Referrals list */}
          <div>
            <h3 className="mb-2 text-[13.5px] font-bold text-[#171715]">
              Commerçants parrainés
            </h3>
            {referrals.length === 0 ? (
              <div className="rounded-xl border border-[#171715]/10 bg-[#fafaf8] px-4 py-6 text-center">
                <Users className="mx-auto h-5 w-5 text-[#8f8d87]" />
                <p className="mt-2 text-[13px] font-semibold text-[#171715]">
                  Aucun filleul pour le moment
                </p>
                <p className="mt-0.5 text-[12px] text-[#8f8d87]">
                  Partagez votre lien WhatsApp à un commerçant de votre marché pour recevoir vos premiers jours Pro.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                {referrals.map((ref) => (
                  <div
                    key={ref.id}
                    className="flex items-center justify-between gap-3 py-3 text-[13px]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#171715]">
                        {ref.referredShopName}
                      </p>
                      <p className="truncate text-[11.5px] text-[#8f8d87]">
                        {ref.referredCity} ·{' '}
                        {new Date(ref.createdAt).toLocaleDateString('fr-FR')}
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[12px] tabular-nums">
                      <p className="font-semibold text-[#3D7A3E]">
                        +{ref.referrerRewardDays} j Pro
                      </p>
                      {ref.commissionFcfa > 0 && (
                        <p className="text-[#5f5e59]">
                          +{formatFCFA(ref.commissionFcfa, 'F')}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'ambassador' && (
        <div className="space-y-6">
          {!ambassador ? (
            <form onSubmit={(e) => void handleApplyAmbassador(e)} className="space-y-5">
              <div className="rounded-xl border border-[#171715]/10 bg-[#f7f7f4] p-5">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eff4ee] text-[#3D7A3E]">
                    <Award className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <h3 className="text-[15px] font-bold text-[#171715]">
                      Devenez Ambassadeur Zando (Gains en FCFA)
                    </h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-[#5f5e59]">
                      Créateur TikTok/Facebook ou agent terrain sur les marchés : recevez un code personnalisé (ex. <span className="font-mono font-semibold text-[#171715]">NIAMEY10</span>), gagnez <strong className="text-[#171715]">1 000 FCFA</strong> par boutique activée et <strong className="text-[#171715]">20 %</strong> sur les abonnements Pro.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="amb-fullname"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                  >
                    Nom complet
                  </label>
                  <input
                    id="amb-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex : Ibrahim Mahamane"
                    className="min-h-[42px] w-full rounded-lg border border-[#171715]/14 bg-white px-3 text-[13.5px] text-[#171715] focus:border-[#3D7A3E] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="amb-city"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                  >
                    Ville / Zone
                  </label>
                  <select
                    id="amb-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[#171715]/14 bg-white px-3 text-[13.5px] text-[#171715] focus:border-[#3D7A3E] focus:outline-none"
                  >
                    {NIGER_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="amb-phone"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                  >
                    Téléphone WhatsApp
                  </label>
                  <input
                    id="amb-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+227 90 00 00 00"
                    className="min-h-[42px] w-full rounded-lg border border-[#171715]/14 bg-white px-3 text-[13.5px] text-[#171715] focus:border-[#3D7A3E] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="amb-code"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                  >
                    Code promo souhaité
                  </label>
                  <input
                    id="amb-code"
                    type="text"
                    value={customCode}
                    onChange={(e) =>
                      setCustomCode(normalizeReferralCode(e.target.value))
                    }
                    placeholder="Ex : NIAMEY10 ou IBRAHIM"
                    className="min-h-[42px] w-full rounded-lg border border-[#171715]/14 bg-white px-3 font-mono text-[13.5px] uppercase text-[#171715] focus:border-[#3D7A3E] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="amb-channel"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                  >
                    Canal principal
                  </label>
                  <select
                    id="amb-channel"
                    value={channel}
                    onChange={(e) =>
                      setChannel(e.target.value as AmbassadorChannel)
                    }
                    className="min-h-[42px] w-full rounded-lg border border-[#171715]/14 bg-white px-3 text-[13.5px] text-[#171715] focus:border-[#3D7A3E] focus:outline-none"
                  >
                    {AMBASSADOR_CHANNEL_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="amb-handle"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                  >
                    Compte / Marché couvert
                  </label>
                  <input
                    id="amb-handle"
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="@moncompte ou Grand Marché"
                    className="min-h-[42px] w-full rounded-lg border border-[#171715]/14 bg-white px-3 text-[13.5px] text-[#171715] focus:border-[#3D7A3E] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="amb-payout-method"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                  >
                    Réception des gains
                  </label>
                  <select
                    id="amb-payout-method"
                    value={payoutMethod}
                    onChange={(e) =>
                      setPayoutMethod(e.target.value as PayoutMethod)
                    }
                    className="min-h-[42px] w-full rounded-lg border border-[#171715]/14 bg-white px-3 text-[13.5px] text-[#171715] focus:border-[#3D7A3E] focus:outline-none"
                  >
                    {PAYOUT_METHOD_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="amb-payout-account"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                  >
                    Numéro de paiement
                  </label>
                  <input
                    id="amb-payout-account"
                    type="text"
                    value={payoutAccount}
                    onChange={(e) => setPayoutAccount(e.target.value)}
                    placeholder={
                      PAYOUT_METHOD_OPTIONS.find((m) => m.id === payoutMethod)
                        ?.placeholder
                    }
                    className="min-h-[42px] w-full rounded-lg border border-[#171715]/14 bg-white px-3 text-[13.5px] text-[#171715] focus:border-[#3D7A3E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="amb-notes"
                  className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                >
                  Comment comptez-vous présenter Zando ?{' '}
                  <span className="font-normal text-[#8f8d87]">(optionnel)</span>
                </label>
                <textarea
                  id="amb-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex : Vidéos TikTok en haoussa/zarma, tournée chez les boutiquiers du quartier…"
                  className="w-full rounded-lg border border-[#171715]/14 bg-white px-3 py-2 text-[13.5px] text-[#171715] focus:border-[#3D7A3E] focus:outline-none"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={applying}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] px-5 text-[13.5px] font-semibold text-white transition hover:bg-[#2f6030] disabled:opacity-60 sm:w-auto"
                >
                  <Send className="h-4 w-4" />
                  <span>
                    {applying
                      ? 'Envoi en cours…'
                      : 'Activer mon profil Ambassadeur'}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              {/* Ambassador Status Banner */}
              <div className="rounded-xl border border-[#171715]/10 bg-[#f7f7f4] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[12px] font-medium text-[#8f8d87]">
                      {ambassador.status === 'active'
                        ? 'Compte Ambassadeur actif'
                        : ambassador.status === 'pending'
                        ? 'Candidature en attente de validation'
                        : 'Compte Ambassadeur en pause'}
                    </p>
                    <h3 className="mt-0.5 text-[16px] font-bold text-[#171715]">
                      {ambassador.fullName} · Code{' '}
                      <span className="font-mono text-[#3D7A3E]">
                        {ambassador.customCode}
                      </span>
                    </h3>
                    <p className="mt-1 text-[12px] text-[#5f5e59]">
                      {formatFCFA(ambassador.commissionPerShopFcfa, 'FCFA')} par boutique activée ·{' '}
                      {ambassador.proRevsharePercent}% sur les plans Pro ·{' '}
                      {getPayoutMethodLabel(ambassador.payoutMethod)}
                    </p>
                  </div>

                  {ambassador.status === 'active' && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#3D7A3E] px-4 text-[12.5px] font-semibold text-white transition hover:bg-[#2f6030]"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Partager mon lien</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Ambassador Metrics */}
              <dl className="grid grid-cols-3 divide-x divide-[#171715]/[0.08] rounded-xl border border-[#171715]/10 bg-white">
                <div className="px-3 py-3.5 sm:px-4">
                  <dt className="text-[11.5px] text-[#8f8d87]">Boutiques actives</dt>
                  <dd className="mt-1 font-mono text-[18px] font-bold text-[#171715] tabular-nums sm:text-[20px]">
                    {summary.activeShops}
                  </dd>
                </div>
                <div className="px-3 py-3.5 sm:px-4">
                  <dt className="text-[11.5px] text-[#8f8d87]">Gains cumulés</dt>
                  <dd className="mt-1 font-mono text-[17px] font-bold text-[#171715] tabular-nums sm:text-[20px]">
                    {formatFCFA(summary.earnedFcfa, 'F')}
                  </dd>
                </div>
                <div className="px-3 py-3.5 sm:px-4">
                  <dt className="text-[11.5px] text-[#8f8d87]">Disponible</dt>
                  <dd className="mt-1 font-mono text-[17px] font-bold text-[#3D7A3E] tabular-nums sm:text-[20px]">
                    {formatFCFA(summary.availableFcfa, 'F')}
                  </dd>
                </div>
              </dl>

              {/* Withdraw Funds */}
              {ambassador.status === 'active' && (
                <form
                  onSubmit={(e) => void handleRequestPayout(e)}
                  className="rounded-xl border border-[#171715]/10 bg-white p-4 sm:p-5"
                >
                  <div className="flex items-center gap-2">
                    <Wallet className="h-4 w-4 text-[#3D7A3E]" />
                    <h4 className="text-[13.5px] font-bold text-[#171715]">
                      Retirer mes gains ({getPayoutMethodLabel(ambassador.payoutMethod)})
                    </h4>
                  </div>
                  <p className="mt-1 text-[12px] text-[#8f8d87]">
                    Compte de paiement :{' '}
                    <span className="font-mono font-medium text-[#171715]">
                      {ambassador.payoutAccount || ambassador.phone}
                    </span>{' '}
                    · Minimum 1 000 FCFA
                  </p>
                  <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
                    <input
                      type="number"
                      min={1000}
                      step={500}
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                      placeholder="Montant en FCFA (ex : 5000)"
                      className="min-h-[42px] flex-1 rounded-lg border border-[#171715]/14 bg-white px-3 font-mono text-[13.5px] text-[#171715] focus:border-[#3D7A3E] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={withdrawing || summary.availableFcfa < 1000}
                      className="inline-flex min-h-[42px] items-center justify-center whitespace-nowrap rounded-lg bg-[#3D7A3E] px-4 text-[13px] font-semibold text-white transition hover:bg-[#2f6030] disabled:bg-[#d8d6cf] disabled:text-[#7c7a74]"
                    >
                      {withdrawing ? 'Envoi…' : 'Demander le retrait'}
                    </button>
                  </div>
                </form>
              )}

              {/* Promo Kit */}
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-[#3D7A3E]" />
                  <h4 className="text-[13.5px] font-bold text-[#171715]">
                    Kit de promotion prêt à copier
                  </h4>
                </div>
                <div className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                  {promoScripts.map((script) => (
                    <div key={script.id} className="py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[12.5px] font-semibold text-[#171715]">
                          {script.title} ·{' '}
                          <span className="font-normal text-[#8f8d87]">
                            {script.channel}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            void copyText(`script-${script.id}`, script.text)
                          }
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-semibold text-[#3D7A3E] hover:bg-[#eff4ee]"
                        >
                          {copiedId === `script-${script.id}` ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>Copié</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copier</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#5f5e59]">
                        {script.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payout History */}
              {payouts.length > 0 && (
                <div>
                  <h4 className="mb-2 text-[13.5px] font-bold text-[#171715]">
                    Historique des retraits
                  </h4>
                  <div className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                    {payouts.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 py-3 text-[13px]"
                      >
                        <div>
                          <p className="font-mono font-semibold text-[#171715] tabular-nums">
                            {formatFCFA(p.amountFcfa, 'FCFA')}
                          </p>
                          <p className="text-[11.5px] text-[#8f8d87]">
                            {getPayoutMethodLabel(p.payoutMethod)} ·{' '}
                            {p.payoutAccount}
                          </p>
                        </div>
                        <span
                          className={`text-[12px] font-semibold ${
                            p.status === 'paid'
                              ? 'text-[#3D7A3E]'
                              : p.status === 'rejected'
                              ? 'text-[#b42318]'
                              : 'text-[#9a5b13]'
                          }`}
                        >
                          {p.status === 'paid'
                            ? 'Payé'
                            : p.status === 'rejected'
                            ? 'Refusé'
                            : 'En attente'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {subTab === 'admin' && isAdmin && (
        <div className="space-y-6">
          <div className="flex items-center gap-2 rounded-xl border border-[#171715]/10 bg-[#f7f7f4] px-4 py-3">
            <ShieldCheck className="h-4.5 w-4.5 shrink-0 text-[#3D7A3E]" />
            <p className="text-[12.5px] font-medium text-[#171715]">
              Espace Fondateur · Validation des ambassadeurs et suivi des retraits FCFA.
            </p>
          </div>

          {adminLoading ? (
            <div className="h-28 animate-pulse rounded-xl bg-[#f5f5f2]" />
          ) : (
            <>
              <div>
                <h3 className="mb-2 text-[13.5px] font-bold text-[#171715]">
                  Comptes &amp; candidatures Ambassadeurs
                </h3>
                {adminAmbassadors.length === 0 ? (
                  <p className="rounded-xl border border-[#171715]/10 bg-[#fafaf8] px-4 py-5 text-center text-[12.5px] text-[#8f8d87]">
                    Aucune candidature ambassadeur pour l&apos;instant.
                  </p>
                ) : (
                  <div className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                    {adminAmbassadors.map((amb) => (
                      <div
                        key={amb.userId}
                        className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-bold text-[#171715]">
                            {amb.fullName}{' '}
                            <span className="font-mono text-[#3D7A3E]">
                              · {amb.customCode}
                            </span>
                          </p>
                          <p className="text-[12px] text-[#5f5e59]">
                            {amb.city} · {getChannelLabel(amb.channel)}{' '}
                            {amb.handle ? `(${amb.handle})` : ''} · {amb.phone}
                          </p>
                          <p className="mt-0.5 font-mono text-[11.5px] text-[#8f8d87] tabular-nums">
                            {amb.referralCount} filleuls ·{' '}
                            {formatFCFA(amb.totalFcfa, 'FCFA')} · Statut :{' '}
                            {amb.status === 'active'
                              ? 'Actif'
                              : amb.status === 'pending'
                              ? 'En attente'
                              : 'En pause'}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-wrap gap-2">
                          {amb.status !== 'active' && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleAdminReview(amb.userId, 'active', 1000)
                              }
                              className="min-h-[36px] rounded-lg bg-[#3D7A3E] px-3 text-[12px] font-semibold text-white transition hover:bg-[#2f6030]"
                            >
                              Activer (1 000 F)
                            </button>
                          )}
                          {amb.status === 'active' && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleAdminReview(amb.userId, 'paused', amb.commissionPerShopFcfa)
                              }
                              className="min-h-[36px] rounded-lg border border-[#171715]/14 bg-white px-3 text-[12px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2]"
                            >
                              Mettre en pause
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {adminPayouts.length > 0 && (
                <div>
                  <h3 className="mb-2 text-[13.5px] font-bold text-[#171715]">
                    Demandes de retrait FCFA
                  </h3>
                  <div className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                    {adminPayouts.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <p className="font-mono text-[13.5px] font-bold text-[#171715] tabular-nums">
                            {formatFCFA(p.amountFcfa, 'FCFA')} ·{' '}
                            {getPayoutMethodLabel(p.payoutMethod)}
                          </p>
                          <p className="text-[12px] text-[#5f5e59]">
                            Compte : {p.payoutAccount} ·{' '}
                            {new Date(p.createdAt).toLocaleDateString('fr-FR')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {p.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleAdminMarkPaid(p.id, 'paid')
                                }
                                className="min-h-[34px] rounded-lg bg-[#3D7A3E] px-3 text-[12px] font-semibold text-white"
                              >
                                Marquer payé
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleAdminMarkPaid(p.id, 'rejected')
                                }
                                className="min-h-[34px] rounded-lg border border-[#b42318]/25 bg-white px-3 text-[12px] font-semibold text-[#b42318]"
                              >
                                Refuser
                              </button>
                            </>
                          ) : (
                            <span
                              className={`text-[12px] font-semibold ${
                                p.status === 'paid'
                                  ? 'text-[#3D7A3E]'
                                  : 'text-[#b42318]'
                              }`}
                            >
                              {p.status === 'paid' ? 'Payé' : 'Refusé'}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
