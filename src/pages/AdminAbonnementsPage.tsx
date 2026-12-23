import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { AuthUserProfile, PaymentRequest } from '@/types/shop';
import { formatFrenchShortDate, getPlanLabel } from '@/lib/billingLogic';
import { formatFCFA } from '@/lib/shopLogic';
import { supabaseSync } from '@/lib/supabaseSync';
import { BrandLogo } from '@/components/BrandLogo';

export function AdminAbonnementsPage() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [payments, setPayments] = useState<PaymentRequest[]>([]);
  const [stats, setStats] = useState({
    pendingCount: 0,
    plusActive: 0,
    proActive: 0,
    pioneersCount: 0,
    pioneerCap: 100,
  });
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    const current = await supabaseSync.getCurrentUser();
    setUser(current);
    if (!current) {
      setLoading(false);
      return;
    }

    const res = await supabaseSync.adminListSubscriptionPayments();
    if (!res.ok) {
      setAccessDenied(true);
      setError(res.error || 'Accès réservé à l’administrateur Zando.');
      setLoading(false);
      return;
    }

    setAccessDenied(false);
    setPayments(res.payments);
    if (res.stats) setStats(res.stats);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadData]);

  const handleDecision = async (
    payment: PaymentRequest,
    decision: 'approved' | 'rejected'
  ) => {
    setError('');
    setFeedback('');
    setBusyId(payment.id);
    const res = await supabaseSync.adminReviewSubscriptionPayment(
      payment.id,
      decision,
      noteById[payment.id] || ''
    );
    setBusyId(null);
    if (!res.ok) {
      setError(res.error || 'Impossible de traiter ce paiement.');
      return;
    }
    setFeedback(
      decision === 'approved'
        ? `Paiement ${payment.transactionId} validé : ${getPlanLabel(payment.plan)} activé !`
        : `Paiement ${payment.transactionId} refusé. Cet ID reste bloqué pour éviter toute réutilisation.`
    );
    await loadData();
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
              Zando Admin · Paiements
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to="/admin/ambassadeurs"
              className="text-[12.5px] font-semibold text-[#5f5e59] hover:text-[#171715]"
            >
              Ambassadeurs
            </Link>
            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#171715]/12 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>App</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1060px] px-4 py-7 sm:px-6">
        {!user ? (
          <div className="zando-surface p-7 text-center">
            <Lock className="mx-auto h-6 w-6 text-[#8f8d87]" />
            <h1 className="mt-3 text-[19px] font-bold">Connexion requise</h1>
            <p className="mt-1 text-[13.5px] text-[#5f5e59]">
              Connecte-toi avec ton compte administrateur Zando.
            </p>
            <Link
              to="/connexion"
              className="mt-4 inline-flex min-h-[42px] items-center rounded-lg bg-[#3D7A3E] px-5 text-[13.5px] font-semibold text-white"
            >
              Se connecter
            </Link>
          </div>
        ) : accessDenied ? (
          <div className="zando-surface p-7 text-center">
            <Lock className="mx-auto h-6 w-6 text-[#b42318]" />
            <h1 className="mt-3 text-[19px] font-bold">Accès refusé</h1>
            <p className="mt-1 text-[13.5px] text-[#5f5e59]">
              {error || 'Cette page est réservée au propriétaire de Zando.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="flex items-center gap-2 text-[22px] font-extrabold tracking-[-0.025em]">
                  <ShieldCheck className="h-5 w-5 text-[#3D7A3E]" />
                  <span>Paiements Wave, Amana &amp; Airtel Money</span>
                </h1>
                <p className="mt-1 text-[13px] text-[#5f5e59]">
                  Vérifie chaque ID de transaction sur ton téléphone avant d&apos;activer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadData()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#171715]/12 bg-white px-3.5 text-[12.5px] font-semibold text-[#171715] hover:bg-[#f5f5f2]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Actualiser</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#171715]/10 bg-white p-4">
                <p className="text-[12px] text-[#6b6963]">En attente</p>
                <p className="mt-1 font-mono text-[24px] font-extrabold text-[#9a5b13] tabular-nums">
                  {stats.pendingCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#171715]/10 bg-white p-4">
                <p className="text-[12px] text-[#6b6963]">Plus actifs</p>
                <p className="mt-1 font-mono text-[24px] font-extrabold text-[#3D7A3E] tabular-nums">
                  {stats.plusActive}
                </p>
              </div>
              <div className="rounded-xl border border-[#171715]/10 bg-white p-4">
                <p className="text-[12px] text-[#6b6963]">Pro actifs</p>
                <p className="mt-1 font-mono text-[24px] font-extrabold text-[#171715] tabular-nums">
                  {stats.proActive}
                </p>
              </div>
              <div className="rounded-xl border border-[#171715]/10 bg-white p-4">
                <p className="text-[12px] text-[#6b6963]">Pionniers</p>
                <p className="mt-1 font-mono text-[24px] font-extrabold text-[#3D7A3E] tabular-nums">
                  {stats.pioneersCount} / {stats.pioneerCap}
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[#b42318]/20 bg-[#fdf4f3] px-4 py-3 text-[13px] font-semibold text-[#b42318]"
              >
                {error}
              </div>
            )}
            {feedback && (
              <div
                role="status"
                className="rounded-xl border border-[#3D7A3E]/25 bg-[#eef4ed] px-4 py-3 text-[13px] font-semibold text-[#2f6030]"
              >
                {feedback}
              </div>
            )}

            <div className="space-y-3">
              {payments.length === 0 ? (
                <div className="rounded-xl border border-[#171715]/10 bg-white p-8 text-center text-[13.5px] text-[#6b6963]">
                  Aucune demande de paiement pour l&apos;instant.
                </div>
              ) : (
                payments.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-[#171715]/10 bg-white p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-bold text-[#171715]">
                            {p.shopName || p.userEmail || 'Boutique'}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold ${
                              p.status === 'pending'
                                ? 'bg-[#faf6ee] text-[#9a5b13]'
                                : p.status === 'approved'
                                ? 'bg-[#eef4ed] text-[#3D7A3E]'
                                : 'bg-[#fdf4f3] text-[#b42318]'
                            }`}
                          >
                            {p.status === 'pending' && <Clock className="h-3 w-3" />}
                            {p.status === 'approved' && <CheckCircle2 className="h-3 w-3" />}
                            {p.status === 'rejected' && <XCircle className="h-3 w-3" />}
                            {p.status === 'pending'
                              ? 'En attente'
                              : p.status === 'approved'
                              ? 'Validé'
                              : 'Refusé'}
                          </span>
                          {p.isPioneerPrice && (
                            <span className="rounded bg-[#eef4ed] px-1.5 py-0.5 text-[11px] font-semibold text-[#3D7A3E]">
                              Pionnier -30 %
                            </span>
                          )}
                        </div>
                        <p className="text-[12.5px] text-[#5f5e59]">
                          {p.userEmail} · Réf Zando :{' '}
                          <span className="font-mono font-semibold text-[#171715]">
                            {p.referenceCode || '—'}
                          </span>
                        </p>
                        <p className="text-[13px] text-[#171715]">
                          Offre <strong>{getPlanLabel(p.plan)}</strong> (
                          {p.billingPeriod === 'annual' ? 'Annuel' : 'Mensuel'}) ·{' '}
                          <strong className="font-mono tabular-nums">
                            {formatFCFA(p.amountFcfa, 'FCFA')}
                          </strong>{' '}
                          · ID transaction :{' '}
                          <span className="rounded bg-[#f5f5f2] px-1.5 py-0.5 font-mono text-[12.5px] font-bold">
                            {p.transactionId}
                          </span>
                        </p>
                        <p className="text-[11.5px] text-[#8f8d87]">
                          Reçu le {formatFrenchShortDate(p.createdAt)}
                          {p.adminNote ? ` · Note : ${p.adminNote}` : ''}
                        </p>
                      </div>

                      {p.status === 'pending' && (
                        <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-[260px]">
                          <input
                            type="text"
                            value={noteById[p.id] || ''}
                            onChange={(e) =>
                              setNoteById((prev) => ({
                                ...prev,
                                [p.id]: e.target.value,
                              }))
                            }
                            placeholder="Note optionnelle (ex. montant manquant)"
                            className="min-h-[38px] rounded-lg border border-[#171715]/12 bg-[#f7f6f3] px-3 text-base text-[#171715] sm:text-[12.5px]"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => void handleDecision(p, 'approved')}
                              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#3D7A3E] px-3 text-[12.5px] font-semibold text-white transition hover:bg-[#316432] disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Activer</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => void handleDecision(p, 'rejected')}
                              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#b42318]/25 bg-[#fdf4f3] px-3 text-[12.5px] font-semibold text-[#b42318] transition hover:bg-[#fae6e4] disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Refuser</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
