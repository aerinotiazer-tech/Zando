import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Check,
  Copy,
  Lock,
  MessageCircle,
  Store,
} from 'lucide-react';
import type {
  AmbassadorShopRecord,
  AuthUserProfile,
  ReferralProfile,
} from '@/types/shop';
import {
  MIN_SALES_FOR_AMBASSADOR_ACTIVE,
  buildReferralShareUrl,
  buildReferralWhatsAppUrl,
  computeAmbassadorWeeklyStats,
  deriveFallbackReferralCode,
} from '@/lib/referralLogic';
import { supabaseSync } from '@/lib/supabaseSync';
import { BrandLogo } from '@/components/BrandLogo';

export function MesBoutiquesPage() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [profile, setProfile] = useState<ReferralProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [shops, setShops] = useState<AmbassadorShopRecord[]>([]);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    const currentUser = await supabaseSync.getCurrentUser();
    setUser(currentUser);
    if (!currentUser) {
      setLoading(false);
      return;
    }

    const hub = await supabaseSync.getReferralHubState(currentUser.id);
    setProfile(hub.profile);
    setIsAdmin(hub.isAdmin);

    if (hub.profile.typeCompte === 'ambassadeur' || hub.isAdmin) {
      const res = await supabaseSync.getAmbassadorShops();
      if (!res.ok) {
        setError(res.error || 'Accès réservé aux comptes ambassadeurs.');
      } else {
        setShops(res.shops);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const weeklyBuckets = useMemo(
    () => computeAmbassadorWeeklyStats(shops),
    [shops]
  );

  const totalActive10 = useMemo(
    () => shops.filter((s) => s.isActive10).length,
    [shops]
  );

  const code =
    profile?.referralCode || deriveFallbackReferralCode(user?.id || 'zando');
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://zando.app';
  const shareUrl = buildReferralShareUrl(origin, code);
  const waUrl = buildReferralWhatsAppUrl(code, shareUrl);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f5f5f2]">
        <BrandLogo size={44} />
        <p className="text-[13.5px] font-semibold text-[#171715]">
          Chargement de vos boutiques…
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f5f2] text-[#171715]">
      <header className="border-b border-[#171715]/[0.08] bg-white">
        <div className="mx-auto flex h-[56px] w-full max-w-[980px] items-center justify-between px-4 sm:px-6">
          <Link to="/app" className="flex items-center gap-2.5">
            <BrandLogo size={26} />
            <span className="text-[15.5px] font-extrabold tracking-[-0.025em]">
              Zando
            </span>
          </Link>
          <div className="flex items-center gap-3">
            {isAdmin && (
              <Link
                to="/admin/ambassadeurs"
                className="text-[12.5px] font-semibold text-[#3D7A3E] hover:underline"
              >
                Admin
              </Link>
            )}
            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#171715]/12 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Retour à la boutique</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[980px] px-4 py-7 sm:px-6">
        {!user ? (
          <div className="zando-surface p-7 text-center">
            <Lock className="mx-auto h-6 w-6 text-[#8f8d87]" />
            <h1 className="mt-3 text-[18px] font-bold">Connexion requise</h1>
            <p className="mt-1 text-[13.5px] text-[#5f5e59]">
              Connectez-vous à votre compte Zando pour accéder à votre espace ambassadeur.
            </p>
            <Link
              to="/connexion"
              className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#3D7A3E] px-5 text-[13.5px] font-semibold text-white transition hover:bg-[#2f6030]"
            >
              Se connecter
            </Link>
          </div>
        ) : profile?.typeCompte !== 'ambassadeur' && !isAdmin ? (
          <div className="zando-surface p-7 text-center">
            <Award className="mx-auto h-6 w-6 text-[#8f8d87]" />
            <h1 className="mt-3 text-[18px] font-bold">
              Compte Ambassadeur requis
            </h1>
            <p className="mt-1 text-[13.5px] text-[#5f5e59]">
              Cette page est réservée aux comptes marqués comme Ambassadeur par l&apos;administrateur Zando.
            </p>
            <Link
              to="/app?open=referral"
              className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#3D7A3E] px-5 text-[13.5px] font-semibold text-white transition hover:bg-[#2f6030]"
            >
              Inviter un boutiquier
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Hero summary card */}
            <section className="zando-surface p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2 text-[12px] font-semibold text-[#3D7A3E]">
                    <Award className="h-4 w-4" />
                    <span>Espace Ambassadeur</span>
                  </div>
                  <h1 className="mt-1 text-[22px] font-extrabold tracking-[-0.025em]">
                    Mes boutiques
                  </h1>
                  <p className="mt-1 text-[13px] text-[#5f5e59]">
                    Code ambassadeur :{' '}
                    <strong className="font-mono text-[#171715]">{code}</strong>{' '}
                    · Boutique active dès{' '}
                    <strong className="text-[#171715]">
                      {MIN_SALES_FOR_AMBASSADOR_ACTIVE} ventes
                    </strong>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#171715]/14 bg-white px-3.5 text-[13px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2]"
                  >
                    {copied ? (
                      <>
                        <Check className="h-4 w-4 text-[#3D7A3E]" />
                        <span>Copié</span>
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
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#3D7A3E] px-4 text-[13px] font-semibold text-white transition hover:bg-[#2f6030]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Partager sur WhatsApp</span>
                  </a>
                </div>
              </div>

              <dl className="mt-5 grid grid-cols-2 divide-x divide-[#171715]/[0.08] rounded-xl border border-[#171715]/10 bg-[#fafaf8]">
                <div className="p-4">
                  <dt className="text-[12px] text-[#5f5e59]">
                    Boutiques inscrites
                  </dt>
                  <dd className="mt-1 font-mono text-[24px] font-extrabold text-[#171715] tabular-nums">
                    {shops.length}
                  </dd>
                </div>
                <div className="p-4">
                  <dt className="text-[12px] text-[#5f5e59]">
                    Boutiques actives ({MIN_SALES_FOR_AMBASSADOR_ACTIVE}+ ventes)
                  </dt>
                  <dd className="mt-1 font-mono text-[24px] font-extrabold text-[#3D7A3E] tabular-nums">
                    {totalActive10}
                  </dd>
                </div>
              </dl>
            </section>

            {error && (
              <p className="rounded-xl border border-[#b42318]/20 bg-[#fdf4f3] px-4 py-3 text-[13px] font-semibold text-[#b42318]">
                {error}
              </p>
            )}

            {/* Weekly breakdown */}
            <section className="zando-surface p-6">
              <h2 className="text-[15.5px] font-bold">Par semaine</h2>
              <p className="mt-0.5 text-[12.5px] text-[#8f8d87]">
                Nombre de boutiques inscrites et actives chaque semaine pour le calcul de vos commissions.
              </p>

              {weeklyBuckets.length === 0 ? (
                <p className="mt-4 rounded-xl border border-[#171715]/10 bg-[#fafaf8] px-4 py-6 text-center text-[13px] text-[#8f8d87]">
                  Aucune boutique parrainée pour le moment.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                  {weeklyBuckets.map((week) => (
                    <div
                      key={week.weekStartIso}
                      className="flex items-center justify-between gap-3 py-3.5 text-[13.5px]"
                    >
                      <span className="font-semibold text-[#171715]">
                        {week.label}
                      </span>
                      <div className="flex items-center gap-4 font-mono text-[12.5px] tabular-nums">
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
            </section>

            {/* Full boutique list (no personal PII) */}
            <section className="zando-surface p-6">
              <h2 className="text-[15.5px] font-bold">
                Liste des boutiques ({shops.length})
              </h2>
              {shops.length === 0 ? (
                <div className="mt-4 rounded-xl border border-[#171715]/10 bg-[#fafaf8] px-4 py-8 text-center">
                  <Store className="mx-auto h-5 w-5 text-[#8f8d87]" />
                  <p className="mt-2 text-[13px] font-semibold">
                    Aucune boutique enregistrée
                  </p>
                </div>
              ) : (
                <div className="mt-3 divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                  {shops.map((shop) => (
                    <div
                      key={shop.id}
                      className="flex items-center justify-between gap-3 py-3.5 text-[13px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#171715]">
                          {shop.shopName}
                        </p>
                        <p className="text-[11.5px] text-[#8f8d87]">
                          Inscrite le{' '}
                          {new Date(shop.dateCreation).toLocaleDateString('fr-FR')}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-2.5 py-1 font-mono text-[11.5px] font-semibold tabular-nums ${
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
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
