'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  MessageCircle,
  ShieldCheck,
  Store,
  Users,
  X,
} from 'lucide-react';
import type {
  AmbassadorShopRecord,
  AuthUserProfile,
  ReferralProfile,
  ReferralRecord,
} from '@/types/shop';
import {
  MIN_SALES_FOR_AMBASSADOR_ACTIVE,
  MIN_SALES_FOR_REFERRAL_ACTIVE,
  MONTHLY_REFERRAL_REWARD_LIMIT,
  buildReferralShareUrl,
  buildReferralWhatsAppUrl,
  computeAmbassadorWeeklyStats,
  computeReferralSummary,
  deriveFallbackReferralCode,
  formatRemainingDaysLabel,
} from '@/lib/referralLogic';
import { supabaseSync } from '@/lib/supabaseSync';

interface ReferralAmbassadorPanelProps {
  user: AuthUserProfile | null;
  shopName?: string;
  defaultSubTab?: 'invite' | 'shops';
  onCloseModal?: () => void;
  onNotificationsSeen?: () => void;
}

function getStatutLabel(ref: ReferralRecord): {
  label: string;
  cls: string;
} {
  if (ref.statut === 'récompensé') {
    return {
      label: 'Récompensé (+30 j)',
      cls: 'border-[#3D7A3E]/25 bg-[#eff4ee] text-[#2f6030]',
    };
  }
  if (ref.statut === 'actif') {
    return {
      label: 'Actif',
      cls: 'border-[#3D7A3E]/25 bg-[#eff4ee] text-[#2f6030]',
    };
  }
  const progress = Math.min(ref.ventesCount, MIN_SALES_FOR_REFERRAL_ACTIVE);
  return {
    label: `Inscrit · ${progress}/${MIN_SALES_FOR_REFERRAL_ACTIVE} ventes`,
    cls: 'border-[#171715]/12 bg-[#f5f5f2] text-[#5f5e59]',
  };
}

export function ReferralAmbassadorPanel({
  user,
  shopName,
  defaultSubTab = 'invite',
  onCloseModal,
  onNotificationsSeen,
}: ReferralAmbassadorPanelProps) {
  const [subTab, setSubTab] = useState<'invite' | 'shops'>(defaultSubTab);
  const [loading, setLoading] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<ReferralProfile | null>(null);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [monthlyRewardsUsed, setMonthlyRewardsUsed] = useState(0);
  const [ambassadorShops, setAmbassadorShops] = useState<AmbassadorShopRecord[]>(
    []
  );
  const [shopsLoading, setShopsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const userId = user?.id;

  const loadState = useCallback(async () => {
    setLoading(true);
    setError('');
    if (!userId) {
      setProfile({
        userId: 'local',
        referralCode: deriveFallbackReferralCode(shopName || 'zando'),
        typeCompte: 'normal',
        premiumJusquAu: null,
        referredByCode: null,
        proBonusDays: 0,
        rewardBalanceFcfa: 0,
        createdAt: new Date().toISOString(),
      });
      setReferrals([]);
      setMonthlyRewardsUsed(0);
      setIsAdmin(false);
      setSchemaMissing(false);
      setLoading(false);
      return;
    }

    const res = await supabaseSync.getReferralHubState(userId);
    setProfile(res.profile);
    setReferrals(res.referrals);
    setMonthlyRewardsUsed(res.monthlyRewardsUsed);
    setIsAdmin(res.isAdmin);
    setSchemaMissing(res.schemaMissing);
    setLoading(false);

    if (res.profile.typeCompte === 'ambassadeur' || res.isAdmin) {
      setShopsLoading(true);
      const shopsRes = await supabaseSync.getAmbassadorShops();
      if (shopsRes.ok) {
        setAmbassadorShops(shopsRes.shops);
      }
      setShopsLoading(false);
    }
  }, [userId, shopName]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadState();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadState]);

  const activeCode =
    profile?.referralCode || deriveFallbackReferralCode(userId || shopName);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://zando.app';
  const shareUrl = buildReferralShareUrl(origin, activeCode);
  const waUrl = buildReferralWhatsAppUrl(activeCode, shareUrl);

  const summary = useMemo(
    () => computeReferralSummary(profile, referrals, null, []),
    [profile, referrals]
  );

  const unreadActivatedReferrals = useMemo(
    () =>
      referrals.filter(
        (r) =>
          (r.statut === 'actif' || r.statut === 'récompensé') &&
          !r.notifieParrain
      ),
    [referrals]
  );

  const weeklyBuckets = useMemo(
    () => computeAmbassadorWeeklyStats(ambassadorShops),
    [ambassadorShops]
  );

  const isAmbassador = profile?.typeCompte === 'ambassadeur';
  const usedThisMonth = Math.max(monthlyRewardsUsed, summary.monthlyRewardsUsed);
  const premiumLabel = formatRemainingDaysLabel(profile?.premiumJusquAu);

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

  const handleDismissNotifications = async () => {
    setReferrals((prev) =>
      prev.map((r) =>
        r.statut === 'actif' || r.statut === 'récompensé'
          ? { ...r, notifieParrain: true }
          : r
      )
    );
    await supabaseSync.markReferralNotificationsSeen();
    onNotificationsSeen?.();
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-xl bg-[#f5f5f2]" />
        <div className="h-36 animate-pulse rounded-xl bg-[#f5f5f2]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header strip + ambassador/admin navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {isAmbassador && (
            <div
              role="tablist"
              aria-label="Navigation parrainage"
              className="inline-flex rounded-lg border border-[#171715]/10 bg-[#f5f5f2] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'invite'}
                onClick={() => setSubTab('invite')}
                className={`min-h-[34px] whitespace-nowrap rounded-md px-3 text-[12.5px] font-semibold transition ${
                  subTab === 'invite'
                    ? 'bg-white text-[#171715] shadow-sm'
                    : 'text-[#5f5e59] hover:text-[#171715]'
                }`}
              >
                Inviter un boutiquier
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'shops'}
                onClick={() => setSubTab('shops')}
                className={`min-h-[34px] whitespace-nowrap rounded-md px-3 text-[12.5px] font-semibold transition ${
                  subTab === 'shops'
                    ? 'bg-white text-[#171715] shadow-sm'
                    : 'text-[#5f5e59] hover:text-[#171715]'
                }`}
              >
                Mes boutiques ({ambassadorShops.length})
              </button>
            </div>
          )}

          {!isAmbassador && (
            <div className="flex items-center gap-2">
              <Gift className="h-4.5 w-4.5 text-[#3D7A3E]" />
              <h3 className="text-[15.5px] font-bold tracking-[-0.015em] text-[#171715]">
                Inviter un boutiquier
              </h3>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAmbassador && (
            <Link
              to="/mes-boutiques"
              onClick={onCloseModal}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#3D7A3E]/25 bg-[#eff4ee] px-2.5 text-[12px] font-semibold text-[#2f6030] transition hover:bg-[#e1ede0]"
            >
              <Award className="h-3.5 w-3.5" />
              <span>Page Mes boutiques</span>
            </Link>
          )}
          {isAdmin && (
            <Link
              to="/admin/ambassadeurs"
              onClick={onCloseModal}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#171715]/14 bg-white px-2.5 text-[12px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#3D7A3E]" />
              <span>Admin ambassadeurs</span>
            </Link>
          )}
        </div>
      </div>

      {schemaMissing && (
        <p className="rounded-lg border border-[#9a5b13]/25 bg-[#faf6ee] px-3.5 py-2.5 text-[12.5px] font-medium text-[#7c490e]">
          Exécutez la mise à jour SQL dans Supabase pour activer le suivi serveur des parrainages.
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

      {/* In-app activation notification */}
      {unreadActivatedReferrals.length > 0 && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-[#3D7A3E]/30 bg-[#eff4ee] px-4 py-3 text-[#2f6030]"
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#3D7A3E]" />
            <div className="space-y-1 text-[13px] font-semibold">
              {unreadActivatedReferrals.map((r) => (
                <p key={r.id}>
                  Bravo, {r.filleulNom} est actif. +30 jours offerts !
                </p>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleDismissNotifications()}
            aria-label="Marquer comme lu"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#2f6030] transition hover:bg-[#3D7A3E]/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {subTab === 'invite' && (
        <div className="space-y-6">
          {/* Code + Share CTA Card */}
          <div className="rounded-xl border border-[#171715]/10 bg-[#f7f7f4] p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[12px] font-medium text-[#5f5e59]">
                  Votre code de parrainage unique
                </p>
                <div className="mt-1 flex items-center gap-2.5">
                  <span className="rounded-lg border border-[#3D7A3E]/25 bg-white px-3.5 py-1.5 font-mono text-[22px] font-extrabold tracking-[0.12em] text-[#171715]">
                    {activeCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText('code', activeCode)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#171715]/12 bg-white px-3 text-[12px] font-semibold text-[#171715] transition hover:bg-[#efefeb]"
                  >
                    {copiedId === 'code' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#3D7A3E]" />
                        <span>Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#5f5e59]" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#171715]/10 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#171715]">
                  {isAmbassador ? (
                    <>
                      <Award className="h-3.5 w-3.5 text-[#3D7A3E]" />
                      <span>Compte Ambassadeur</span>
                    </>
                  ) : (
                    <span>Compte Boutiquier</span>
                  )}
                </span>
                <p className="mt-1.5 text-[11.5px] text-[#5f5e59]">
                  +30 jours offerts dès 5 ventes du filleul
                </p>
              </div>
            </div>

            <p className="mt-4 text-[12.5px] leading-relaxed text-[#5f5e59]">
              Quand un boutiquier s&apos;inscrit avec votre code et enregistre{' '}
              <strong className="text-[#171715]">5 ventes</strong>, vous recevez
              chacun <strong className="text-[#171715]">30 jours offerts</strong>{' '}
              sur l&apos;offre Pro (limite : {MONTHLY_REFERRAL_REWARD_LIMIT}{' '}
              récompenses par mois).
            </p>

            {/* Link + Actions */}
            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="flex min-h-[42px] min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-[#171715]/12 bg-white px-3">
                <span className="truncate font-mono text-[12px] text-[#171715]">
                  {shareUrl}
                </span>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:shrink-0">
                <button
                  type="button"
                  onClick={() => void copyText('share-url', shareUrl)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#171715]/14 bg-white px-4 text-[13px] font-semibold text-[#171715] transition hover:bg-[#efefeb]"
                >
                  {copiedId === 'share-url' ? (
                    <>
                      <Check className="h-4 w-4 text-[#3D7A3E]" />
                      <span>Lien copié</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-[#5f5e59]" />
                      <span>Copier le lien</span>
                    </>
                  )}
                </button>

                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#3D7A3E] px-4 text-[13px] font-semibold text-white transition hover:bg-[#2f6030]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Partager sur WhatsApp</span>
                </a>
              </div>
            </div>
          </div>

          {/* Summary KPI Strip */}
          <dl className="grid grid-cols-3 divide-x divide-[#171715]/[0.08] rounded-xl border border-[#171715]/10 bg-white">
            <div className="px-3 py-3.5 sm:px-4">
              <dt className="text-[11.5px] text-[#8f8d87]">Filleuls inscrits</dt>
              <dd className="mt-1 font-mono text-[20px] font-bold text-[#171715] tabular-nums">
                {summary.totalInvited}
              </dd>
            </div>
            <div className="px-3 py-3.5 sm:px-4">
              <dt className="text-[11.5px] text-[#8f8d87]">Filleuls actifs</dt>
              <dd className="mt-1 font-mono text-[20px] font-bold text-[#3D7A3E] tabular-nums">
                {summary.activeShops}
              </dd>
            </div>
            <div className="px-3 py-3.5 sm:px-4">
              <dt className="text-[11.5px] text-[#8f8d87]">Jours gagnés</dt>
              <dd className="mt-1 font-mono text-[20px] font-bold text-[#3D7A3E] tabular-nums">
                +{summary.earnedProDays} j
              </dd>
            </div>
          </dl>

          {/* Premium validity date & monthly cap bar */}
          <div className="flex flex-col gap-3 rounded-xl border border-[#171715]/10 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A3E]" />
              <div>
                <p className="text-[13px] font-bold text-[#171715]">
                  {premiumLabel
                    ? `Offre Pro offerte jusqu’au ${premiumLabel}`
                    : 'Aucun jour Pro offert actif pour le moment'}
                </p>
                <p className="text-[12px] text-[#8f8d87]">
                  {profile?.referredByCode
                    ? `Parrainé avec le code ${profile.referredByCode} · `
                    : ''}
                  Récompenses ce mois-ci : {usedThisMonth}/
                  {MONTHLY_REFERRAL_REWARD_LIMIT}
                </p>
              </div>
            </div>
          </div>

          {/* Filleuls tracking section */}
          <div>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[14px] font-bold text-[#171715]">
                Tes filleuls : {summary.totalInvited} inscrit
                {summary.totalInvited > 1 ? 's' : ''}, {summary.activeShops}{' '}
                actif{summary.activeShops > 1 ? 's' : ''}
              </h3>
              <span className="text-[11.5px] text-[#8f8d87]">
                Activation automatique à 5 ventes
              </span>
            </div>

            {referrals.length === 0 ? (
              <div className="rounded-xl border border-[#171715]/10 bg-[#fafaf8] px-4 py-6 text-center">
                <Users className="mx-auto h-5 w-5 text-[#8f8d87]" />
                <p className="mt-2 text-[13px] font-semibold text-[#171715]">
                  Aucun filleul pour le moment
                </p>
                <p className="mt-0.5 text-[12px] text-[#8f8d87]">
                  Partagez votre lien WhatsApp avec un autre boutiquier pour
                  gagner +30 jours offerts chacun.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                {referrals.map((ref) => {
                  const badge = getStatutLabel(ref);
                  const displayDate = new Date(
                    ref.dateActivation || ref.dateCreation
                  ).toLocaleDateString('fr-FR');
                  return (
                    <div
                      key={ref.id}
                      className="flex items-center justify-between gap-3 py-3 text-[13px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#171715]">
                          {ref.filleulNom}
                        </p>
                        <p className="text-[11.5px] text-[#8f8d87]">
                          {ref.dateActivation
                            ? `Activé le ${displayDate}`
                            : `Inscrit le ${displayDate}`}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11.5px] font-semibold tabular-nums ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'shops' && isAmbassador && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#171715]/10 bg-[#f7f7f4] p-4">
            <div className="flex items-start gap-3">
              <Store className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#3D7A3E]" />
              <div>
                <h4 className="text-[14px] font-bold text-[#171715]">
                  Mes boutiques (Ambassadeur)
                </h4>
                <p className="mt-0.5 text-[12px] text-[#5f5e59]">
                  Une boutique compte comme active dès{' '}
                  <strong className="text-[#171715]">
                    {MIN_SALES_FOR_AMBASSADOR_ACTIVE} ventes enregistrées
                  </strong>
                  . Vos chiffres par semaine facilitent le calcul de vos commissions.
                </p>
              </div>
            </div>
          </div>

          {shopsLoading ? (
            <div className="h-24 animate-pulse rounded-xl bg-[#f5f5f2]" />
          ) : (
            <>
              <div>
                <h4 className="mb-2 text-[13.5px] font-bold text-[#171715]">
                  Activité par semaine
                </h4>
                {weeklyBuckets.length === 0 ? (
                  <p className="rounded-xl border border-[#171715]/10 bg-[#fafaf8] px-4 py-5 text-center text-[12.5px] text-[#8f8d87]">
                    Aucune boutique inscrite avec votre code pour le moment.
                  </p>
                ) : (
                  <div className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                    {weeklyBuckets.map((week) => (
                      <div
                        key={week.weekStartIso}
                        className="flex items-center justify-between gap-3 py-3 text-[13px]"
                      >
                        <span className="font-semibold text-[#171715]">
                          {week.label}
                        </span>
                        <div className="flex items-center gap-3 font-mono text-[12px] tabular-nums">
                          <span className="text-[#5f5e59]">
                            {week.inscribedCount} inscrite
                            {week.inscribedCount > 1 ? 's' : ''}
                          </span>
                          <span className="font-bold text-[#3D7A3E]">
                            {week.activeCount} active
                            {week.activeCount > 1 ? 's' : ''}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {ambassadorShops.length > 0 && (
                <div>
                  <h4 className="mb-2 text-[13.5px] font-bold text-[#171715]">
                    Liste des boutiques ({ambassadorShops.length})
                  </h4>
                  <div className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                    {ambassadorShops.map((shop) => (
                      <div
                        key={shop.id}
                        className="flex items-center justify-between gap-3 py-3 text-[13px]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#171715]">
                            {shop.shopName}
                          </p>
                          <p className="text-[11.5px] text-[#8f8d87]">
                            Inscrite le{' '}
                            {new Date(shop.dateCreation).toLocaleDateString(
                              'fr-FR'
                            )}
                          </p>
                        </div>
                        <div className="shrink-0 text-right font-mono text-[12px] tabular-nums">
                          <span
                            className={`rounded-md border px-2 py-0.5 font-semibold ${
                              shop.isActive10
                                ? 'border-[#3D7A3E]/25 bg-[#eff4ee] text-[#2f6030]'
                                : 'border-[#171715]/12 bg-[#f5f5f2] text-[#5f5e59]'
                            }`}
                          >
                            {shop.isActive10
                              ? `Active · ${shop.ventesCount} ventes`
                              : `${shop.ventesCount}/${MIN_SALES_FOR_AMBASSADOR_ACTIVE} ventes`}
                          </span>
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
