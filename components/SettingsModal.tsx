'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Crown,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Gift,
  Globe,
  HardDrive,
  Loader2,
  LogOut,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Share,
  Shield,
  Smartphone,
  Store,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AuthUserProfile,
  ShopEmployee,
  ShopSettings,
  ShopSummary,
  SubscriptionStatus,
} from '@/types/shop';
import {
  PRO_MAX_EMPLOYEES,
  formatFrenchShortDate,
  getPlanLabel,
  parseSupportWhatsappNumbers,
} from '@/lib/billingLogic';
import { supabaseSync } from '@/lib/supabaseSync';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import {
  getAcquisitionSourceLabel,
  getBusinessTypeLabel,
  getGoalLabels,
  getShopSizeLabel,
} from '@/lib/onboardingMeta';
import { ConfirmDialog } from './ConfirmDialog';
import { ReferralAmbassadorPanel } from './ReferralAmbassadorPanel';

export type SettingsSection =
  | 'general'
  | 'billing'
  | 'referral'
  | 'data'
  | 'account';

interface SettingsModalProps {
  open: boolean;
  initialSection?: SettingsSection;
  settings: ShopSettings;
  user: AuthUserProfile | null;
  shopCount: number;
  shops?: ShopSummary[];
  activeShopId?: string;
  subscription?: SubscriptionStatus | null;
  onSelectShop?: (shopId: string) => void;
  onClose: () => void;
  onSaveShopSettings: (patch: {
    shopName: string;
    city: string;
    phone?: string;
  }) => void;
  onOpenShopSwitcher: () => void;
  onExportData: () => void;
  onExportCsv: () => void;
  onExportPdf?: () => void;
  onExportExcel?: () => void;
  onResetAll: () => void;
  onSignOut?: () => void;
  onDeleteAccount?: () => Promise<{ ok: boolean; message?: string; error?: string }>;
  onReferralNotificationsSeen?: () => void;
}

const SECTIONS: Array<{
  id: SettingsSection;
  label: string;
  shortLabel: string;
  icon: typeof Store;
}> = [
  { id: 'general', label: 'Général', shortLabel: 'Général', icon: Store },
  {
    id: 'billing',
    label: 'Boutiques & Plan',
    shortLabel: 'Boutiques',
    icon: Crown,
  },
  {
    id: 'referral',
    label: 'Inviter un boutiquier',
    shortLabel: 'Inviter',
    icon: Gift,
  },
  {
    id: 'data',
    label: 'Application & Données',
    shortLabel: 'Données',
    icon: HardDrive,
  },
  {
    id: 'account',
    label: 'Compte & Sécurité',
    shortLabel: 'Compte',
    icon: User,
  },
];

export function SettingsModal({
  open,
  initialSection = 'general',
  settings,
  user,
  shopCount,
  shops = [],
  activeShopId,
  subscription = null,
  onSelectShop,
  onClose,
  onSaveShopSettings,
  onOpenShopSwitcher,
  onExportData,
  onExportCsv,
  onExportPdf,
  onExportExcel,
  onResetAll,
  onSignOut,
  onDeleteAccount,
  onReferralNotificationsSeen,
}: SettingsModalProps) {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [nameInput, setNameInput] = useState(settings.shopName);
  const [cityInput, setCityInput] = useState(settings.city || 'Niamey');
  const [phoneInput, setPhoneInput] = useState(settings.phone || '');
  const [savedToast, setSavedToast] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState('');
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [employees, setEmployees] = useState<ShopEmployee[]>([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [employeeEmail, setEmployeeEmail] = useState('');
  const [employeeBusy, setEmployeeBusy] = useState(false);
  const [employeeMessage, setEmployeeMessage] = useState('');
  const [employeeError, setEmployeeError] = useState('');
  const pwa = usePWAInstall();

  const effectivePlan = subscription?.plan ?? settings.plan ?? 'free';
  const currentShopIdForTeam = activeShopId || settings.shopId || '';

  useEffect(() => {
    if (!open || section !== 'billing' || !user || !currentShopIdForTeam) return;
    if (effectivePlan !== 'pro') return;
    let cancelled = false;
    const load = async () => {
      const res = await supabaseSync.listShopEmployees(currentShopIdForTeam);
      if (cancelled) return;
      setEmployeesLoading(false);
      if (res.ok) {
        setEmployees(res.employees);
        setEmployeeError('');
      } else {
        setEmployeeError(res.error || 'Impossible de charger l’équipe.');
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [open, section, user, currentShopIdForTeam, effectivePlan]);

  const handleInviteEmployee = async (e: FormEvent) => {
    e.preventDefault();
    const email = employeeEmail.trim();
    if (!email || !email.includes('@') || !currentShopIdForTeam) {
      setEmployeeError('Saisis une adresse e-mail valide.');
      return;
    }
    setEmployeeBusy(true);
    setEmployeeError('');
    setEmployeeMessage('');
    const res = await supabaseSync.inviteShopEmployee(currentShopIdForTeam, email);
    setEmployeeBusy(false);
    if (!res.ok) {
      setEmployeeError(res.error || 'Impossible d’ajouter cet employé.');
      return;
    }
    setEmployeeEmail('');
    setEmployeeMessage('Employé ajouté à ta boutique.');
    const refreshed = await supabaseSync.listShopEmployees(currentShopIdForTeam);
    if (refreshed.ok) setEmployees(refreshed.employees);
  };

  const handleRemoveEmployee = async (employeeUserId: string) => {
    if (!currentShopIdForTeam) return;
    setEmployeeBusy(true);
    setEmployeeError('');
    setEmployeeMessage('');
    const res = await supabaseSync.removeShopEmployee(currentShopIdForTeam, employeeUserId);
    setEmployeeBusy(false);
    if (!res.ok) {
      setEmployeeError(res.error || 'Impossible de retirer cet employé.');
      return;
    }
    setEmployees((prev) => prev.filter((emp) => emp.userId !== employeeUserId));
    setEmployeeMessage('Employé retiré.');
  };

  const [prevKey, setPrevKey] = useState(
    `${open}-${initialSection}-${settings.shopName}-${settings.city || ''}-${settings.phone || ''}`
  );
  const currentKey = `${open}-${initialSection}-${settings.shopName}-${settings.city || ''}-${settings.phone || ''}`;
  if (currentKey !== prevKey) {
    setPrevKey(currentKey);
    if (open) {
      setSection(initialSection);
      setNameInput(settings.shopName);
      setCityInput(settings.city || 'Niamey');
      setPhoneInput(settings.phone || '');
      setSavedToast(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showResetConfirm && !showIOSGuide) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, showResetConfirm, showIOSGuide, onClose]);

  const isDirty =
    nameInput.trim() !== (settings.shopName || '').trim() ||
    cityInput.trim() !== (settings.city || 'Niamey').trim() ||
    phoneInput.trim() !== (settings.phone || '').trim();

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    onSaveShopSettings({
      shopName: trimmed,
      city: cityInput.trim() || 'Niamey',
      phone: phoneInput.trim() || undefined,
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2200);
  };

  const onboarding = user?.onboarding || settings.onboarding;
  const goalLabels = getGoalLabels(onboarding?.goals);
  const initialLetter = (user?.email || settings.shopName || 'Z')
    .charAt(0)
    .toUpperCase();

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            key="settings-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-stretch justify-center bg-[#171715]/35 backdrop-blur-[2px] sm:items-center sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
            onClick={onClose}
          >
            <motion.div
              key="settings-panel"
              initial={{ opacity: 0, y: 18, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.985 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-[100dvh] w-full max-w-[840px] flex-col overflow-hidden bg-white shadow-2xl sm:h-[630px] sm:max-h-[88vh] sm:rounded-2xl sm:border sm:border-[#171715]/10"
            >
              {/* Mobile Sticky Header (Safe-Area Aware) */}
              <div className="shrink-0 border-b border-[#171715]/[0.08] bg-white pt-[env(safe-area-inset-top)] sm:hidden">
                <div className="flex h-[58px] items-center justify-between gap-3 px-4">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#3D7A3E] text-[13px] font-bold text-white">
                      {initialLetter}
                    </span>
                    <div className="min-w-0">
                      <h2
                        id="settings-title"
                        className="truncate text-[16px] font-bold tracking-[-0.02em] text-[#171715]"
                      >
                        Paramètres
                      </h2>
                      <p className="truncate text-[11.5px] text-[#8f8d87]">
                        {user?.email || settings.shopName}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Fermer les paramètres"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#171715]/10 bg-[#f5f5f2] text-[#171715] transition hover:bg-[#eaeae4]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Mobile Horizontal Tab Bar (44px+ hit targets, zero overflow) */}
                <div
                  role="tablist"
                  aria-label="Sections des paramètres"
                  className="no-scrollbar flex overflow-x-auto border-t border-[#171715]/[0.05] px-2"
                >
                  {SECTIONS.map((s) => {
                    const active = section === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSection(s.id)}
                        className={`relative flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap px-3.5 text-[13px] font-semibold transition ${
                          active
                            ? 'text-[#171715]'
                            : 'text-[#8f8d87] hover:text-[#171715]'
                        }`}
                      >
                        <span>{s.shortLabel}</span>
                        {active && (
                          <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-t-full bg-[#3D7A3E]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Desktop Two-Pane Layout */}
              <div className="flex min-h-0 flex-1">
                {/* Desktop Sidebar Navigation */}
                <aside className="hidden w-[228px] shrink-0 flex-col justify-between border-r border-[#171715]/[0.08] bg-[#f7f7f4] p-4 sm:flex">
                  <div>
                    <div className="mb-5 flex items-center gap-2.5 px-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#3D7A3E] text-[13px] font-bold text-white">
                        {initialLetter}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-bold text-[#171715]">
                          {settings.shopName || 'Ma boutique'}
                        </p>
                        <p className="truncate text-[11px] text-[#8f8d87]">
                          {user?.email || 'Paramètres'}
                        </p>
                      </div>
                    </div>

                    <p className="mb-1.5 px-2 text-[11px] font-medium text-[#8f8d87]">
                      Paramètres
                    </p>
                    <nav className="space-y-0.5" aria-label="Sections des paramètres">
                      {SECTIONS.map((s) => {
                        const Icon = s.icon;
                        const active = section === s.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setSection(s.id)}
                            className={`flex min-h-[34px] w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition ${
                              active
                                ? 'bg-white font-semibold text-[#171715] shadow-[0_1px_2px_rgba(23,23,21,0.06)] ring-1 ring-[#171715]/[0.06]'
                                : 'font-medium text-[#5f5e59] hover:bg-[#efefeb] hover:text-[#171715]'
                            }`}
                          >
                            <Icon
                              className={`h-4 w-4 ${
                                active ? 'text-[#3D7A3E]' : 'text-[#8f8d87]'
                              }`}
                            />
                            <span className="truncate">{s.label}</span>
                          </button>
                        );
                      })}
                    </nav>
                  </div>

                  <p className="px-2 text-[11px] text-[#8f8d87]">
                    Zando · FCFA · Niger
                  </p>
                </aside>

                {/* Content Column */}
                <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
                  {/* Desktop Section Header */}
                  <div className="hidden h-[58px] shrink-0 items-center justify-between border-b border-[#171715]/[0.07] px-7 sm:flex">
                    <div>
                      <h2 className="text-[15.5px] font-bold tracking-[-0.015em] text-[#171715]">
                        {SECTIONS.find((s) => s.id === section)?.label}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Fermer les paramètres"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8f8d87] transition hover:bg-[#f5f5f2] hover:text-[#171715]"
                    >
                      <X className="h-4.5 w-4.5" />
                    </button>
                  </div>

                  {/* Scrollable Panel Content */}
                  <div className="flex-1 overflow-y-auto px-4 py-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))] sm:px-7 sm:py-6">
                    {section === 'general' && (
                      <form onSubmit={handleSave} className="space-y-6">
                        <div>
                          <h3 className="text-[13.5px] font-bold text-[#171715]">
                            Identité de la boutique
                          </h3>
                          <p className="mt-0.5 text-[12.5px] text-[#8f8d87]">
                            Affichée sur votre tableau de bord, vos reçus et vos
                            relances WhatsApp.
                          </p>
                        </div>

                        <div className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                          <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                            <div className="min-w-0 sm:max-w-[210px]">
                              <label
                                htmlFor="settings-shop-name"
                                className="block text-[13px] font-semibold text-[#171715]"
                              >
                                Nom de la boutique
                              </label>
                              <p className="text-[11.5px] text-[#8f8d87]">
                                Visible par vos clients
                              </p>
                            </div>
                            <input
                              id="settings-shop-name"
                              type="text"
                              value={nameInput}
                              onChange={(e) => setNameInput(e.target.value)}
                              className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3 text-base text-[#171715] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[38px] sm:max-w-[260px] sm:text-[13.5px]"
                            />
                          </div>

                          <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                            <div className="min-w-0 sm:max-w-[210px]">
                              <label
                                htmlFor="settings-shop-city"
                                className="block text-[13px] font-semibold text-[#171715]"
                              >
                                Ville
                              </label>
                              <p className="text-[11.5px] text-[#8f8d87]">
                                Localisation principale
                              </p>
                            </div>
                            <input
                              id="settings-shop-city"
                              type="text"
                              value={cityInput}
                              onChange={(e) => setCityInput(e.target.value)}
                              className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3 text-base text-[#171715] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[38px] sm:max-w-[260px] sm:text-[13.5px]"
                            />
                          </div>

                          <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                            <div className="min-w-0 sm:max-w-[210px]">
                              <label
                                htmlFor="settings-shop-phone"
                                className="block text-[13px] font-semibold text-[#171715]"
                              >
                                Téléphone WhatsApp
                              </label>
                              <p className="text-[11.5px] text-[#8f8d87]">
                                Pour vos reçus et commandes
                              </p>
                            </div>
                            <input
                              id="settings-shop-phone"
                              type="tel"
                              value={phoneInput}
                              onChange={(e) => setPhoneInput(e.target.value)}
                              placeholder="+227 90 00 00 00"
                              className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3 text-base text-[#171715] placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[38px] sm:max-w-[260px] sm:text-[13.5px]"
                            />
                          </div>

                          <div className="flex items-center justify-between gap-4 py-4">
                            <div>
                              <p className="text-[13px] font-semibold text-[#171715]">
                                Devise &amp; langues dictées
                              </p>
                              <p className="text-[11.5px] text-[#8f8d87]">
                                Français, haoussa et zarma
                              </p>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[12px] font-medium text-[#5f5e59] tabular-nums">
                              <Globe className="h-3.5 w-3.5 text-[#8f8d87]" />
                              FCFA
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="text-[12.5px]">
                            {savedToast ? (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-[#3D7A3E]">
                                <Check className="h-4 w-4" />
                                Modifications enregistrées
                              </span>
                            ) : isDirty ? (
                              <span className="text-[#8f8d87]">
                                Modifications non enregistrées
                              </span>
                            ) : (
                              <span className="text-[#a2a09a]">À jour</span>
                            )}
                          </div>
                          <button
                            type="submit"
                            disabled={!isDirty || !nameInput.trim()}
                            className="inline-flex min-h-[44px] w-full items-center justify-center whitespace-nowrap rounded-lg bg-[#3D7A3E] px-5 text-[13.5px] font-semibold text-white transition hover:bg-[#2f6030] disabled:bg-[#d8d6cf] disabled:text-[#7c7a74] sm:min-h-[38px] sm:w-auto sm:text-[13px]"
                          >
                            Enregistrer
                          </button>
                        </div>
                      </form>
                    )}

                    {section === 'billing' && (
                      <div className="space-y-6">
                        <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#171715]/10 bg-[#f7f7f4] p-5 sm:flex-row sm:items-center">
                          <div>
                            <div className="flex items-center gap-2">
                              <Crown className="h-4 w-4 text-[#3D7A3E]" />
                              <h3 className="text-[15px] font-bold text-[#171715]">
                                Offre {getPlanLabel(effectivePlan)}
                              </h3>
                              {subscription?.isPioneer && (
                                <span className="rounded bg-[#eff4ee] px-1.5 py-0.5 text-[10.5px] font-bold text-[#2f6030]">
                                  Pionnier -30 % à vie
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[12.5px] text-[#5f5e59]">
                              {subscription?.planExpiresAt && effectivePlan !== 'free'
                                ? `Valable jusqu’au ${formatFrenchShortDate(subscription.planExpiresAt)}. `
                                : subscription?.expired
                                ? 'Ton offre payante est expirée : tu es revenu en Gratuit sans rien perdre. '
                                : ''}
                              <span className="tabular-nums">{shopCount}</span> boutique
                              {shopCount > 1 ? 's' : ''} active
                              {shopCount > 1 ? 's' : ''}.
                            </p>
                          </div>
                          <Link
                            to="/tarifs"
                            onClick={onClose}
                            className="inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-[#3D7A3E] px-4 text-[12.5px] font-semibold text-white transition hover:bg-[#2f6030] sm:min-h-[36px]"
                          >
                            Voir les offres
                          </Link>
                        </div>

                        {subscription?.latestPayment && (
                          <div
                            className={`rounded-xl border px-4 py-3 text-[12.5px] ${
                              subscription.latestPayment.status === 'pending'
                                ? 'border-[#9a5b13]/25 bg-[#faf6ee] text-[#7a4a10]'
                                : subscription.latestPayment.status === 'approved'
                                ? 'border-[#3D7A3E]/25 bg-[#eff4ee] text-[#2f6030]'
                                : 'border-[#b42318]/20 bg-[#fdf4f3] text-[#912018]'
                            }`}
                          >
                            <p className="font-semibold">
                              Dernier paiement ({subscription.latestPayment.amountFcfa.toLocaleString('fr-FR')} F · {subscription.latestPayment.transactionId}) :{' '}
                              {subscription.latestPayment.status === 'pending'
                                ? 'en attente de validation'
                                : subscription.latestPayment.status === 'approved'
                                ? 'validé'
                                : 'refusé'}
                            </p>
                            {subscription.latestPayment.adminNote && (
                              <p className="mt-0.5 text-[12px]">
                                Note : {subscription.latestPayment.adminNote}
                              </p>
                            )}
                          </div>
                        )}

                        <div>
                          <h3 className="mb-2 text-[13.5px] font-bold text-[#171715]">
                            Ce qui est inclus
                          </h3>
                          <dl className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07] text-[13px]">
                            <div className="flex items-center justify-between gap-4 py-3">
                              <dt className="text-[#8f8d87]">Assistant vocal ce mois</dt>
                              <dd className="font-mono font-semibold text-[#171715] tabular-nums">
                                {effectivePlan === 'free'
                                  ? `${subscription?.quota?.used ?? 0} / ${subscription?.quota?.limit ?? 30}`
                                  : 'Illimité'}
                              </dd>
                            </div>
                            <div className="flex items-center justify-between gap-4 py-3">
                              <dt className="text-[#8f8d87]">Boutiques actives</dt>
                              <dd className="font-mono font-semibold text-[#171715] tabular-nums">
                                {shopCount} / {effectivePlan === 'pro' ? 'Plusieurs' : '1'}
                              </dd>
                            </div>
                            <div className="flex items-center justify-between gap-4 py-3">
                              <dt className="text-[#8f8d87]">Jours offerts par parrainage</dt>
                              <dd className="font-mono font-semibold text-[#3D7A3E] tabular-nums">
                                +{subscription?.referralBonusDays ?? 0} jour{(subscription?.referralBonusDays ?? 0) > 1 ? 's' : ''}
                              </dd>
                            </div>
                            {subscription?.referenceCode && (
                              <div className="flex items-center justify-between gap-4 py-3">
                                <dt className="text-[#8f8d87]">Référence paiement</dt>
                                <dd className="font-mono font-bold text-[#171715]">
                                  {subscription.referenceCode}
                                </dd>
                              </div>
                            )}
                            <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                              <dt className="shrink-0 text-[#8f8d87]">Support WhatsApp</dt>
                              <dd className="flex flex-wrap gap-2 font-medium text-[#171715] sm:justify-end">
                                {effectivePlan === 'pro' ? (
                                  parseSupportWhatsappNumbers(
                                    subscription?.supportWhatsappNumber
                                  ).map((num) => (
                                    <a
                                      key={num}
                                      href={`https://wa.me/${num.replace(/\D/g, '')}?text=${encodeURIComponent(
                                        `Bonjour support prioritaire Zando Pro — Boutique ${settings.shopName || ''} (${subscription?.referenceCode || ''})`
                                      )}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 rounded-lg border border-[#3D7A3E]/25 bg-[#eff4ee] px-2.5 py-1 font-mono text-[12px] font-semibold text-[#2f6030] hover:bg-[#e1ede0]"
                                    >
                                      <MessageCircle className="h-3.5 w-3.5" />
                                      <span>{num}</span>
                                    </a>
                                  ))
                                ) : (
                                  'Standard (support prioritaire dans Pro)'
                                )}
                              </dd>
                            </div>
                          </dl>
                        </div>

                        {/* Équipe / Comptes employés (Pro) */}
                        <div>
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <div>
                              <h3 className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#171715]">
                                <Users className="h-4 w-4 text-[#3D7A3E]" />
                                <span>Équipe (employés)</span>
                              </h3>
                              <p className="text-[12px] text-[#8f8d87]">
                                Jusqu&apos;à {PRO_MAX_EMPLOYEES} comptes employés dans l&apos;offre Pro.
                              </p>
                            </div>
                            {effectivePlan !== 'pro' && (
                              <Link
                                to="/tarifs"
                                onClick={onClose}
                                className="shrink-0 whitespace-nowrap rounded-lg border border-[#171715]/12 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2]"
                              >
                                Passer à Pro
                              </Link>
                            )}
                          </div>

                          {effectivePlan === 'pro' && user ? (
                            <div className="space-y-3 rounded-xl border border-[#171715]/10 bg-[#f7f6f3] p-4">
                              <form
                                onSubmit={(e) => void handleInviteEmployee(e)}
                                className="flex flex-col gap-2 sm:flex-row"
                              >
                                <input
                                  type="email"
                                  value={employeeEmail}
                                  onChange={(e) => setEmployeeEmail(e.target.value)}
                                  placeholder="E-mail du compte Zando de l’employé"
                                  aria-label="Adresse e-mail de l’employé"
                                  disabled={employeeBusy || employees.length >= PRO_MAX_EMPLOYEES}
                                  className="min-h-[40px] flex-1 rounded-lg border border-[#171715]/12 bg-white px-3 text-[13px] text-[#171715] placeholder:text-[#8f8d87] focus:border-[#3D7A3E] focus:outline-none disabled:opacity-60"
                                />
                                <button
                                  type="submit"
                                  disabled={employeeBusy || employees.length >= PRO_MAX_EMPLOYEES}
                                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#3D7A3E] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[#2f6030] disabled:opacity-60"
                                >
                                  <UserPlus className="h-3.5 w-3.5" />
                                  <span>Ajouter</span>
                                </button>
                              </form>

                              {employeeError && (
                                <p className="text-[12px] font-semibold text-[#b42318]">
                                  {employeeError}
                                </p>
                              )}
                              {employeeMessage && (
                                <p className="text-[12px] font-semibold text-[#2f6030]">
                                  {employeeMessage}
                                </p>
                              )}

                              {employeesLoading ? (
                                <p className="flex items-center gap-2 text-[12px] text-[#5f5e59]">
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  <span>Chargement de l&apos;équipe…</span>
                                </p>
                              ) : employees.length === 0 ? (
                                <p className="text-[12px] text-[#5f5e59]">
                                  Aucun employé ajouté pour le moment ({employees.length} / {PRO_MAX_EMPLOYEES}).
                                </p>
                              ) : (
                                <ul className="divide-y divide-[#171715]/[0.07] rounded-lg border border-[#171715]/[0.08] bg-white">
                                  {employees.map((emp) => (
                                    <li
                                      key={emp.userId}
                                      className="flex items-center justify-between gap-3 px-3 py-2.5 text-[12.5px]"
                                    >
                                      <span className="truncate font-medium text-[#171715]">
                                        {emp.email}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={employeeBusy}
                                        onClick={() => void handleRemoveEmployee(emp.userId)}
                                        className="shrink-0 text-[12px] font-semibold text-[#b42318] hover:underline disabled:opacity-60"
                                      >
                                        Retirer
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ) : (
                            <p className="rounded-xl border border-dashed border-[#171715]/14 bg-[#fafaf8] px-4 py-3 text-[12.5px] text-[#5f5e59]">
                              Avec l&apos;offre Pro, ajoute jusqu&apos;à {PRO_MAX_EMPLOYEES} employés qui accèdent à ta boutique depuis leur téléphone.
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <div>
                              <h3 className="text-[13.5px] font-bold text-[#171715]">
                                Vos points de vente
                              </h3>
                              <p className="text-[12px] text-[#8f8d87]">
                                Passez d&apos;une boutique à l&apos;autre ou ajoutez-en une nouvelle.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenShopSwitcher();
                              }}
                              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#171715]/12 bg-white px-3.5 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] sm:min-h-[34px]"
                            >
                              <Store className="h-3.5 w-3.5 text-[#3D7A3E]" />
                              <span>Gérer / Créer</span>
                            </button>
                          </div>

                          <div className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                            {(shops.length > 0
                              ? shops
                              : [
                                  {
                                    id: activeShopId || settings.shopId || 'current',
                                    name: settings.shopName || 'Ma boutique',
                                    city: settings.city || 'Niamey',
                                    plan: settings.plan || 'free',
                                    createdAt: settings.createdAt,
                                  },
                                ]
                            ).map((shop) => {
                              const isActive =
                                (activeShopId && shop.id === activeShopId) ||
                                (!activeShopId && shop.name === settings.shopName);
                              return (
                                <button
                                  key={shop.id}
                                  type="button"
                                  onClick={() => {
                                    if (!isActive && onSelectShop) {
                                      onSelectShop(shop.id);
                                    }
                                    onClose();
                                  }}
                                  className="flex min-h-[52px] w-full items-center justify-between gap-3 py-3 text-left transition hover:bg-[#fafaf8]"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-[13px] font-semibold text-[#171715]">
                                      {shop.name}
                                    </p>
                                    <p className="truncate text-[11.5px] text-[#8f8d87]">
                                      {shop.city || 'Niamey'} · Offre{' '}
                                      {getPlanLabel(shop.plan || 'free')}
                                    </p>
                                  </div>
                                  <span
                                    className={`shrink-0 text-[12px] font-semibold ${
                                      isActive ? 'text-[#3D7A3E]' : 'text-[#8f8d87]'
                                    }`}
                                  >
                                    {isActive ? 'Active' : 'Basculer'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {section === 'referral' && (
                      <ReferralAmbassadorPanel
                        user={user}
                        shopName={settings.shopName}
                        onCloseModal={onClose}
                        onNotificationsSeen={onReferralNotificationsSeen}
                      />
                    )}

                    {section === 'data' && (
                      <div className="space-y-6">
                        <div>
                          <h3 className="text-[13.5px] font-bold text-[#171715]">
                            Application mobile
                          </h3>
                          <p className="mt-0.5 text-[12.5px] text-[#8f8d87]">
                            Installez Zando sur l&apos;écran d&apos;accueil pour un accès
                            instantané sans réseau.
                          </p>
                        </div>

                        <div className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-start gap-3">
                              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A3E]" />
                              <div>
                                <p className="text-[13px] font-semibold text-[#171715]">
                                  {pwa.isInstalled
                                    ? 'Zando est installé sur cet appareil'
                                    : 'Installer sur l’écran d’accueil'}
                                </p>
                                <p className="text-[11.5px] text-[#8f8d87]">
                                  {pwa.isInstalled
                                    ? 'Mode application et hors ligne actifs.'
                                    : 'Fonctionne comme une vraie application mobile.'}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap shrink-0 items-center gap-2 pl-7 sm:pl-0">
                              {!pwa.isInstalled && pwa.isInstallable && (
                                <button
                                  type="button"
                                  onClick={() => void pwa.install()}
                                  className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#3D7A3E] px-3 text-[12.5px] font-semibold text-white transition hover:bg-[#2f6030] sm:min-h-[34px]"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>Installer</span>
                                </button>
                              )}
                              {!pwa.isInstalled && pwa.isIOS && !pwa.isInstallable && (
                                <button
                                  type="button"
                                  onClick={() => setShowIOSGuide(true)}
                                  className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#3D7A3E] px-3 text-[12.5px] font-semibold text-white transition hover:bg-[#2f6030] sm:min-h-[34px]"
                                >
                                  <Share className="h-3.5 w-3.5" />
                                  <span>Guide iPhone</span>
                                </button>
                              )}
                              <Link
                                to="/installer"
                                onClick={onClose}
                                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#171715]/12 bg-white px-3 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] sm:min-h-[34px]"
                              >
                                <ExternalLink className="h-3.5 w-3.5 text-[#5f5e59]" />
                                <span>Lien direct</span>
                              </Link>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-4 py-4">
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold text-[#171715]">
                                Mises à jour de l&apos;application
                              </p>
                              <p className="text-[11.5px] text-[#8f8d87]">
                                {pwa.updateMessage ||
                                  (pwa.needRefresh
                                    ? 'Une nouvelle version est prête.'
                                    : 'Vérifier si une version plus récente est disponible.')}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                pwa.needRefresh
                                  ? void pwa.applyUpdate()
                                  : void pwa.checkForUpdates()
                              }
                              disabled={pwa.checkingUpdate}
                              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#171715]/12 bg-white px-3 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] disabled:opacity-60 sm:min-h-[34px]"
                            >
                              <RefreshCw
                                className={`h-3.5 w-3.5 ${
                                  pwa.checkingUpdate ? 'animate-spin' : ''
                                }`}
                              />
                              <span>
                                {pwa.needRefresh ? 'Mettre à jour' : 'Vérifier'}
                              </span>
                            </button>
                          </div>
                        </div>

                        <div>
                          <h3 className="text-[13.5px] font-bold text-[#171715]">
                            Exports &amp; sauvegardes
                          </h3>
                          <p className="mt-0.5 text-[12.5px] text-[#8f8d87]">
                            Téléchargez vos ventes pour Excel ou une archive complète.
                          </p>
                        </div>

                        <div className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07]">
                          {onExportPdf && (
                            <div className="flex items-center justify-between gap-4 py-4">
                              <div className="flex min-w-0 items-start gap-3">
                                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A3E]" />
                                <div className="min-w-0">
                                  <p className="text-[13px] font-semibold text-[#171715]">
                                    Rapport PDF (.pdf)
                                  </p>
                                  <p className="text-[11.5px] text-[#8f8d87]">
                                    Ventes, dettes impayées et stock prêts à imprimer.
                                  </p>
                                </div>
                              </div>
                              {effectivePlan === 'pro' ? (
                                <button
                                  type="button"
                                  onClick={onExportPdf}
                                  className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-lg bg-[#3D7A3E] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[#2f6030] sm:min-h-[34px]"
                                >
                                  Télécharger PDF
                                </button>
                              ) : (
                                <Link
                                  to="/tarifs"
                                  onClick={onClose}
                                  className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-lg border border-[#171715]/12 bg-white px-3.5 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] sm:min-h-[34px]"
                                >
                                  Inclus dans Pro
                                </Link>
                              )}
                            </div>
                          )}

                          {onExportExcel && (
                            <div className="flex items-center justify-between gap-4 py-4">
                              <div className="flex min-w-0 items-start gap-3">
                                <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A3E]" />
                                <div className="min-w-0">
                                  <p className="text-[13px] font-semibold text-[#171715]">
                                    Classeur Excel (.xls)
                                  </p>
                                  <p className="text-[11.5px] text-[#8f8d87]">
                                    4 onglets : Ventes, Dettes, Stock et Dépenses.
                                  </p>
                                </div>
                              </div>
                              {effectivePlan === 'pro' ? (
                                <button
                                  type="button"
                                  onClick={onExportExcel}
                                  className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-lg bg-[#3D7A3E] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[#2f6030] sm:min-h-[34px]"
                                >
                                  Télécharger Excel
                                </button>
                              ) : (
                                <Link
                                  to="/tarifs"
                                  onClick={onClose}
                                  className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-lg border border-[#171715]/12 bg-white px-3.5 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] sm:min-h-[34px]"
                                >
                                  Inclus dans Pro
                                </Link>
                              )}
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-4 py-4">
                            <div className="flex min-w-0 items-start gap-3">
                              <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A3E]" />
                              <div className="min-w-0">
                                <p className="text-[13px] font-semibold text-[#171715]">
                                  Exporter les ventes (CSV)
                                </p>
                                <p className="text-[11.5px] text-[#8f8d87]">
                                  Compatible Excel et Google Sheets.
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={onExportCsv}
                              className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-lg border border-[#171715]/12 bg-white px-3.5 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] sm:min-h-[34px]"
                            >
                              Exporter
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-4 py-4">
                            <div className="flex min-w-0 items-start gap-3">
                              <Download className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A3E]" />
                              <div className="min-w-0">
                                <p className="text-[13px] font-semibold text-[#171715]">
                                  Sauvegarde complète (JSON)
                                </p>
                                <p className="text-[11.5px] text-[#8f8d87]">
                                  Produits, ventes, clients, dettes et dépenses.
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={onExportData}
                              className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-lg border border-[#171715]/12 bg-white px-3.5 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] sm:min-h-[34px]"
                            >
                              Télécharger
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {section === 'account' && (
                      <div className="space-y-6">
                        <div className="flex flex-col gap-3 rounded-xl border border-[#171715]/10 bg-[#f7f7f4] p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#3D7A3E] text-[14px] font-bold text-white">
                              {initialLetter}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[14px] font-bold text-[#171715]">
                                {user?.email || 'Session locale'}
                              </p>
                              <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-[#5f5e59]">
                                <Shield className="h-3.5 w-3.5 shrink-0 text-[#3D7A3E]" />
                                <span className="truncate">
                                  {user
                                    ? 'Compte protégé · Synchronisé'
                                    : 'Appareil local'}
                                </span>
                              </p>
                            </div>
                          </div>
                          {user && onSignOut && (
                            <button
                              type="button"
                              onClick={() => {
                                onSignOut();
                                onClose();
                              }}
                              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#171715]/12 bg-white px-3.5 text-[12.5px] font-semibold text-[#171715] transition hover:bg-[#f0efe9] sm:min-h-[36px]"
                            >
                              <LogOut className="h-3.5 w-3.5 text-[#5f5e59]" />
                              <span>Déconnexion</span>
                            </button>
                          )}
                        </div>

                        {onboarding && (
                          <div>
                            <h3 className="mb-2 text-[13.5px] font-bold text-[#171715]">
                              Profil d&apos;inscription
                            </h3>
                            <dl className="divide-y divide-[#171715]/[0.07] border-y border-[#171715]/[0.07] text-[13px]">
                              <div className="flex items-center justify-between gap-4 py-3">
                                <dt className="text-[#8f8d87]">Activité</dt>
                                <dd className="font-medium text-[#171715]">
                                  {getBusinessTypeLabel(onboarding.businessType)}
                                </dd>
                              </div>
                              <div className="flex items-center justify-between gap-4 py-3">
                                <dt className="text-[#8f8d87]">Taille</dt>
                                <dd className="font-medium text-[#171715]">
                                  {getShopSizeLabel(onboarding.shopSize)}
                                </dd>
                              </div>
                              <div className="flex items-center justify-between gap-4 py-3">
                                <dt className="text-[#8f8d87]">Découvert via</dt>
                                <dd className="font-medium text-[#171715]">
                                  {getAcquisitionSourceLabel(
                                    onboarding.acquisitionSource
                                  )}
                                </dd>
                              </div>
                              {goalLabels.length > 0 && (
                                <div className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                                  <dt className="shrink-0 text-[#8f8d87]">
                                    Priorités
                                  </dt>
                                  <dd className="flex flex-wrap gap-x-2.5 gap-y-1 text-left sm:justify-end">
                                    {goalLabels.map((label) => (
                                      <span
                                        key={label}
                                        className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#171715]"
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5 text-[#3D7A3E]" />
                                        {label}
                                      </span>
                                    ))}
                                  </dd>
                                </div>
                              )}
                            </dl>
                          </div>
                        )}

                        <div className="space-y-3 rounded-xl border border-[#b42318]/20 bg-[#fdf7f6] p-4">
                          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                            <div>
                              <h3 className="text-[13.5px] font-bold text-[#912018]">
                                Réinitialiser l&apos;appareil
                              </h3>
                              <p className="mt-0.5 text-[12px] text-[#7a271a]/80">
                                Efface le cache local de cette boutique sur cet
                                appareil.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setShowResetConfirm(true)}
                              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#b42318]/25 bg-white px-3.5 text-[12.5px] font-semibold text-[#b42318] transition hover:bg-[#fee4e2] sm:min-h-[36px]"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Vider le cache</span>
                            </button>
                          </div>

                          {onDeleteAccount && (
                            <div className="flex flex-col justify-between gap-3 border-t border-[#b42318]/15 pt-3 sm:flex-row sm:items-center">
                              <div>
                                <h3 className="text-[13.5px] font-bold text-[#912018]">
                                  Supprimer mon compte et mes données
                                </h3>
                                <p className="mt-0.5 text-[12px] text-[#7a271a]/80">
                                  Suppression définitive de vos boutiques, ventes,
                                  dettes et profils sur le serveur.
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteConfirmText('');
                                  setDeleteAccountError('');
                                  setShowDeleteAccountModal(true);
                                }}
                                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#b42318] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[#912018] sm:min-h-[36px]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Supprimer mon compte</span>
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#171715]/[0.07] pt-4 text-[12.5px] text-[#6b6963]">
                          <Link
                            to="/mentions-legales"
                            onClick={onClose}
                            className="hover:text-[#171715] hover:underline"
                          >
                            Mentions légales
                          </Link>
                          <Link
                            to="/confidentialite"
                            onClick={onClose}
                            className="hover:text-[#171715] hover:underline"
                          >
                            Confidentialité
                          </Link>
                          <Link
                            to="/cgu"
                            onClick={onClose}
                            className="hover:text-[#171715] hover:underline"
                          >
                            Conditions d&apos;utilisation
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-[380px] rounded-xl border border-[#171715]/10 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[16px] font-bold text-[#171715]">
                Installer Zando sur iPhone
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Fermer"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5f5e59] hover:bg-[#f5f5f2]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-3 space-y-2 text-[13.5px] leading-relaxed text-[#5f5e59]">
              <li>
                1. Touchez <strong className="text-[#171715]">Partager</strong>{' '}
                en bas de Safari.
              </li>
              <li>
                2. Choisissez{' '}
                <strong className="text-[#171715]">
                  Sur l&apos;écran d&apos;accueil
                </strong>
                .
              </li>
              <li>
                3. Appuyez sur{' '}
                <strong className="text-[#171715]">Ajouter</strong>.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 flex min-h-[40px] w-full items-center justify-center rounded-lg bg-[#3D7A3E] text-[13.5px] font-semibold text-white transition hover:bg-[#2f6030]"
            >
              Compris
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={showResetConfirm}
        title="Effacer toutes les données ?"
        description="Toutes vos boutiques, ventes, dettes et produits enregistrés sur cet appareil seront supprimés."
        confirmLabel="Oui, effacer"
        danger
        onCancel={() => setShowResetConfirm(false)}
        onConfirm={() => {
          setShowResetConfirm(false);
          onResetAll();
          onClose();
        }}
      />

      {showDeleteAccountModal && onDeleteAccount && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          onClick={() => {
            if (!deletingAccount) setShowDeleteAccountModal(false);
          }}
        >
          <div
            className="w-full max-w-[420px] rounded-2xl border border-[#b42318]/20 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="delete-account-title"
              className="text-[17px] font-bold text-[#912018]"
            >
              Supprimer mon compte et mes données
            </h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-[#5f5e59]">
              Cette action est <strong>irréversible</strong>. Toutes vos boutiques,
              ventes, dettes, produits et parrainages seront supprimés. Exportez
              d&apos;abord vos données si besoin.
            </p>
            <label
              htmlFor="delete-account-confirm-input"
              className="mt-4 block text-[13px] font-semibold text-[#171715]"
            >
              Tapez <strong>SUPPRIMER</strong> pour confirmer :
            </label>
            <input
              id="delete-account-confirm-input"
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="SUPPRIMER"
              autoComplete="off"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#b42318]/30 bg-white px-3 text-base text-[#171715] focus:border-[#b42318] focus:outline-none"
            />
            {deleteAccountError && (
              <p className="mt-2 rounded-lg bg-[#fef3f2] px-3 py-2 text-[13px] text-[#b42318]">
                {deleteAccountError}
              </p>
            )}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setShowDeleteAccountModal(false)}
                className="min-h-[44px] rounded-lg border border-[#171715]/15 bg-white px-4 text-[13.5px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] sm:min-h-[40px]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={deletingAccount || deleteConfirmText.trim() !== 'SUPPRIMER'}
                onClick={async () => {
                  setDeletingAccount(true);
                  setDeleteAccountError('');
                  const res = await onDeleteAccount();
                  setDeletingAccount(false);
                  if (res.ok) {
                    setShowDeleteAccountModal(false);
                    onClose();
                  } else {
                    setDeleteAccountError(
                      res.error || 'Suppression impossible pour le moment.'
                    );
                  }
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#b42318] px-4 text-[13.5px] font-semibold text-white transition hover:bg-[#912018] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[40px]"
              >
                {deletingAccount && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Confirmer la suppression</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
