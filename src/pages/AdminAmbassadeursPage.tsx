import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Download,
  Lock,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type {
  AccountType,
  AdminAmbassadorRow,
  AuthUserProfile,
} from '@/types/shop';
import { buildAdminAmbassadorsCsv } from '@/lib/referralLogic';
import { supabaseSync } from '@/lib/supabaseSync';
import { BrandLogo } from '@/components/BrandLogo';

export function AdminAmbassadeursPage() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [accounts, setAccounts] = useState<AdminAmbassadorRow[]>([]);
  const [weekStart, setWeekStart] = useState<string>('');
  const [accessDenied, setAccessDenied] = useState(false);
  const [promoteEmail, setPromoteEmail] = useState('');
  const [promoting, setPromoting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    const currentUser = await supabaseSync.getCurrentUser();
    setUser(currentUser);
    if (!currentUser) {
      setLoading(false);
      return;
    }

    const res = await supabaseSync.getAdminAmbassadorsDashboard();
    if (!res.ok) {
      setAccessDenied(true);
      setError(res.error || 'Accès réservé à l’administrateur Zando.');
      setLoading(false);
      return;
    }

    setAccessDenied(false);
    setAccounts(res.accounts);
    setWeekStart(res.weekStart || '');
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDashboard]);

  const ambassadors = useMemo(
    () =>
      accounts
        .filter((a) => a.typeCompte === 'ambassadeur')
        .sort((a, b) => b.weeklyActive10 - a.weeklyActive10 || b.totalActive10 - a.totalActive10),
    [accounts]
  );

  const otherAccounts = useMemo(
    () => accounts.filter((a) => a.typeCompte !== 'ambassadeur'),
    [accounts]
  );

  const handleToggleType = async (
    target: AdminAmbassadorRow,
    nextType: AccountType
  ) => {
    setError('');
    setFeedback('');
    setTogglingId(target.userId);
    const res = await supabaseSync.adminSetAccountType(
      { userId: target.userId },
      nextType
    );
    setTogglingId(null);
    if (!res.ok) {
      setError(res.error || 'Impossible de modifier ce compte.');
      return;
    }
    setFeedback(
      nextType === 'ambassadeur'
        ? `${target.shopName || target.email} est maintenant Ambassadeur.`
        : `${target.shopName || target.email} repasse en compte Normal.`
    );
    await loadDashboard();
  };

  const handlePromoteByEmail = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = promoteEmail.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Entrez une adresse e-mail valide.');
      return;
    }
    setError('');
    setFeedback('');
    setPromoting(true);
    const res = await supabaseSync.adminSetAccountType(
      { email: cleanEmail },
      'ambassadeur'
    );
    setPromoting(false);
    if (!res.ok) {
      setError(res.error || 'Compte introuvable ou action refusée.');
      return;
    }
    setPromoteEmail('');
    setFeedback(`Compte ${cleanEmail} passé en Ambassadeur.`);
    await loadDashboard();
  };

  const handleExportCsv = () => {
    const csv = buildAdminAmbassadorsCsv(ambassadors);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zando-ambassadeurs-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f5f5f2]">
        <BrandLogo size={44} />
        <p className="text-[13.5px] font-semibold text-[#171715]">
          Vérification des droits administrateur…
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f5f2] text-[#171715]">
      <header className="border-b border-[#171715]/[0.08] bg-white">
        <div className="mx-auto flex h-[56px] w-full max-w-[1060px] items-center justify-between px-4 sm:px-6">
          <Link to="/app" className="flex items-center gap-2.5">
            <BrandLogo size={26} />
            <span className="text-[15.5px] font-extrabold tracking-[-0.025em]">
              Zando Admin
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to="/admin/abonnements"
              className="text-[12.5px] font-semibold text-[#5f5e59] hover:text-[#171715]"
            >
              Paiements
            </Link>
            <Link
              to="/mes-boutiques"
              className="text-[12.5px] font-semibold text-[#5f5e59] hover:text-[#171715]"
            >
              Mes boutiques
            </Link>
            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#171715]/12 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Application</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1060px] px-4 py-7 sm:px-6">
        {!user ? (
          <div className="zando-surface p-7 text-center">
            <Lock className="mx-auto h-6 w-6 text-[#8f8d87]" />
            <h1 className="mt-3 text-[18px] font-bold">Connexion requise</h1>
            <p className="mt-1 text-[13.5px] text-[#5f5e59]">
              Connectez-vous avec votre compte administrateur pour gérer les ambassadeurs.
            </p>
            <Link
              to="/connexion"
              className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#3D7A3E] px-5 text-[13.5px] font-semibold text-white transition hover:bg-[#2f6030]"
            >
              Se connecter
            </Link>
          </div>
        ) : accessDenied ? (
          <div className="zando-surface p-7 text-center">
            <ShieldCheck className="mx-auto h-6 w-6 text-[#b42318]" />
            <h1 className="mt-3 text-[18px] font-bold">Accès refusé</h1>
            <p className="mt-1 text-[13.5px] text-[#5f5e59]">
              Cette page est strictement réservée au compte administrateur Zando.
            </p>
            <Link
              to="/app"
              className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#3D7A3E] px-5 text-[13.5px] font-semibold text-white transition hover:bg-[#2f6030]"
            >
              Retourner à ma boutique
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Top Header + CSV export */}
            <section className="zando-surface p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2 text-[12px] font-semibold text-[#3D7A3E]">
                    <ShieldCheck className="h-4 w-4" />
                    <span>Administration protégée · {user.email}</span>
                  </div>
                  <h1 className="mt-1 text-[22px] font-extrabold tracking-[-0.025em]">
                    Classement des ambassadeurs de la semaine
                  </h1>
                  <p className="mt-0.5 text-[13px] text-[#5f5e59]">
                    Boutiques actives = au moins 10 ventes enregistrées
                    {weekStart
                      ? ` · Semaine débutée le ${new Date(
                          weekStart
                        ).toLocaleDateString('fr-FR')}`
                      : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={ambassadors.length === 0}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] px-4 text-[13px] font-semibold text-white transition hover:bg-[#2f6030] disabled:bg-[#d8d6cf] disabled:text-[#7c7a74]"
                >
                  <Download className="h-4 w-4" />
                  <span>Exporter CSV</span>
                </button>
              </div>
            </section>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-[#b42318]/20 bg-[#fdf4f3] px-4 py-3 text-[13px] font-semibold text-[#b42318]"
              >
                {error}
              </p>
            )}

            {feedback && (
              <p
                role="status"
                className="flex items-center gap-2 rounded-xl border border-[#3D7A3E]/25 bg-[#eff4ee] px-4 py-3 text-[13px] font-semibold text-[#2f6030]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{feedback}</span>
              </p>
            )}

            {/* Add ambassador by email */}
            <section className="zando-surface p-6">
              <h2 className="flex items-center gap-2 text-[14.5px] font-bold">
                <UserPlus className="h-4 w-4 text-[#3D7A3E]" />
                <span>Nommer un ambassadeur par e-mail</span>
              </h2>
              <form
                onSubmit={(e) => void handlePromoteByEmail(e)}
                className="mt-3 flex flex-col gap-2.5 sm:flex-row"
              >
                <input
                  type="email"
                  value={promoteEmail}
                  onChange={(e) => setPromoteEmail(e.target.value)}
                  placeholder="boutiquier@gmail.com"
                  className="min-h-[42px] flex-1 rounded-lg border border-[#171715]/14 bg-white px-3 text-[13.5px] text-[#171715] focus:border-[#3D7A3E] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={promoting}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#171715] px-4 text-[13px] font-semibold text-white transition hover:bg-[#2f2e2b] disabled:opacity-60"
                >
                  {promoting ? 'Activation…' : 'Passer en ambassadeur'}
                </button>
              </form>
            </section>

            {/* Weekly ranking */}
            <section className="zando-surface overflow-hidden">
              <div className="border-b border-[#171715]/[0.07] bg-[#fafaf8] px-6 py-3.5">
                <h2 className="flex items-center gap-2 text-[15px] font-bold">
                  <Award className="h-4 w-4 text-[#3D7A3E]" />
                  <span>Ambassadeurs actifs ({ambassadors.length})</span>
                </h2>
              </div>

              {ambassadors.length === 0 ? (
                <p className="px-6 py-8 text-center text-[13px] text-[#8f8d87]">
                  Aucun compte ambassadeur configuré pour l&apos;instant. Utilisez le formulaire ci-dessus ou la liste des comptes ci-dessous.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead className="border-b border-[#171715]/[0.07] bg-white text-[11.5px] font-medium text-[#8f8d87]">
                      <tr>
                        <th className="py-2.5 pl-6 pr-3">#</th>
                        <th className="px-3 py-2.5">Ambassadeur</th>
                        <th className="px-3 py-2.5">Code</th>
                        <th className="px-3 py-2.5 text-right">
                          Actives (semaine)
                        </th>
                        <th className="hidden px-3 py-2.5 text-right sm:table-cell">
                          Inscrits (semaine)
                        </th>
                        <th className="hidden px-3 py-2.5 text-right md:table-cell">
                          Total actives
                        </th>
                        <th className="py-2.5 pl-3 pr-6 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#171715]/[0.06]">
                      {ambassadors.map((amb, idx) => (
                        <tr key={amb.userId} className="hover:bg-[#fafaf8]">
                          <td className="py-3 pl-6 pr-3 font-mono font-bold text-[#8f8d87]">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-semibold text-[#171715]">
                              {amb.shopName}
                            </p>
                            <p className="text-[11.5px] text-[#8f8d87]">
                              {amb.email}
                            </p>
                          </td>
                          <td className="px-3 py-3 font-mono font-semibold text-[#3D7A3E]">
                            {amb.referralCode}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-bold text-[#3D7A3E] tabular-nums">
                            {amb.weeklyActive10}
                          </td>
                          <td className="hidden px-3 py-3 text-right font-mono text-[#5f5e59] tabular-nums sm:table-cell">
                            {amb.weeklyInscribed}
                          </td>
                          <td className="hidden px-3 py-3 text-right font-mono text-[#171715] tabular-nums md:table-cell">
                            {amb.totalActive10} / {amb.totalInscribed}
                          </td>
                          <td className="py-3 pl-3 pr-6 text-right">
                            <button
                              type="button"
                              disabled={togglingId === amb.userId}
                              onClick={() => void handleToggleType(amb, 'normal')}
                              className="rounded-lg border border-[#171715]/14 bg-white px-2.5 py-1 text-[12px] font-semibold text-[#5f5e59] transition hover:bg-[#f5f5f2] hover:text-[#171715]"
                            >
                              Retirer statut
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Other accounts */}
            {otherAccounts.length > 0 && (
              <section className="zando-surface overflow-hidden">
                <div className="border-b border-[#171715]/[0.07] bg-[#fafaf8] px-6 py-3.5">
                  <h2 className="text-[14.5px] font-bold">
                    Comptes normaux ({otherAccounts.length})
                  </h2>
                </div>
                <div className="divide-y divide-[#171715]/[0.06]">
                  {otherAccounts.map((acc) => (
                    <div
                      key={acc.userId}
                      className="flex flex-col gap-2 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-semibold text-[#171715]">
                          {acc.shopName}{' '}
                          <span className="font-mono text-[12px] text-[#3D7A3E]">
                            · {acc.referralCode}
                          </span>
                        </p>
                        <p className="truncate text-[12px] text-[#8f8d87]">
                          {acc.email} · {acc.totalInscribed} filleul(s)
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={togglingId === acc.userId}
                        onClick={() =>
                          void handleToggleType(acc, 'ambassadeur')
                        }
                        className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-lg border border-[#3D7A3E]/25 bg-[#eff4ee] px-3 text-[12px] font-semibold text-[#2f6030] transition hover:bg-[#e1ede0]"
                      >
                        Passer ambassadeur
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
