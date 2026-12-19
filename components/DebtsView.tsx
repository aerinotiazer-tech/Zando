'use client';

import { useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  X,
} from 'lucide-react';
import type { ShopDataSnapshot } from '@/types/shop';
import {
  aggregateUnpaidDebts,
  buildWhatsAppReminderUrl,
  formatFCFA,
  formatFrenchDayHeading,
  formatFrenchTime,
  formatShortDateKey,
} from '@/lib/shopLogic';
import { PaymentModal } from './PaymentModal';

interface DebtsViewProps {
  data: ShopDataSnapshot;
  onAddDebt: (input: {
    customerName: string;
    productName: string;
    quantity: number;
    amount: number;
    phone?: string;
  }) => void;
  onRecordDebtPayment: (debtId: string, amount: number) => void;
  onRecordCustomerPayment: (customerName: string, amount: number) => void;
  onUpdateCustomerPhone: (customerId: string, phone: string) => void;
}

export function DebtsView({
  data,
  onAddDebt,
  onRecordDebtPayment,
  onRecordCustomerPayment,
  onUpdateCustomerPhone,
}: DebtsViewProps) {
  const [subTab, setSubTab] = useState<'open' | 'paid'>('open');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // Add debt form
  const [customerName, setCustomerName] = useState('');
  const [productName, setProductName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState('');

  // Edit customer phone inline
  const [editingPhoneCustomerId, setEditingPhoneCustomerId] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState('');

  // Payment modal
  const [paymentTarget, setPaymentTarget] = useState<{
    kind: 'debt' | 'customer';
    id?: string;
    name: string;
    amount: number;
    label?: string;
  } | null>(null);

  const unpaid = aggregateUnpaidDebts(data.debts);

  const getCustomerPhone = (customerId: string): string | undefined =>
    data.customers.find((c) => c.id === customerId)?.phone;

  const paidDebts = [...data.debts]
    .filter((d) => d.paid)
    .sort(
      (a, b) =>
        new Date(b.paidAt || b.createdAt).getTime() -
        new Date(a.paidAt || a.createdAt).getTime()
    );

  const recentPayments = [...data.debtPayments].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount.replace(/\s+/g, ''));
    const numericQty = Math.max(1, Number(quantity) || 1);
    if (!customerName.trim()) {
      setFormError('Indiquez le nom du client.');
      return;
    }
    if (!numericAmount || numericAmount <= 0) {
      setFormError('Indiquez un montant valide en FCFA.');
      return;
    }
    onAddDebt({
      customerName: customerName.trim(),
      productName: productName.trim() || 'Crédit boutique',
      quantity: numericQty,
      amount: numericAmount,
      phone: phone.trim() || undefined,
    });
    setCustomerName('');
    setProductName('');
    setQuantity('1');
    setAmount('');
    setPhone('');
    setFormError('');
    setShowAddForm(false);
  };

  const handleStartEditPhone = (customerId: string, currentPhone?: string) => {
    setEditingPhoneCustomerId(customerId);
    setPhoneDraft(currentPhone || '');
  };

  const handleSavePhone = (e: FormEvent, customerId: string) => {
    e.preventDefault();
    onUpdateCustomerPhone(customerId, phoneDraft);
    setEditingPhoneCustomerId(null);
    setPhoneDraft('');
  };

  return (
    <div className="space-y-4">
      <section className="bia-card bia-card-grey bia-enter p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#141414]/65">Total des dettes</p>
            <p className="bia-num mt-1 whitespace-nowrap text-[28px] leading-tight text-[#141414] sm:text-[32px]">
              {formatFCFA(unpaid.total, 'FCFA')}
            </p>
            <p className="mt-1 text-base font-medium text-[#141414]/70">
              {unpaid.groups.length === 0
                ? 'Aucun client ne vous doit'
                : `${unpaid.groups.length} client${unpaid.groups.length > 1 ? 's' : ''} en attente`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-full bg-[#3d7a3e] px-4 text-sm font-bold text-white shadow-sm transition active:scale-[0.98]"
          >
            {showAddForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            <span>{showAddForm ? 'Fermer' : 'Ajouter'}</span>
          </button>
        </div>

        {/* Sub-tab switch */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-full bg-white/75 p-1">
          <button
            type="button"
            onClick={() => setSubTab('open')}
            className={`min-h-[42px] rounded-full text-sm font-extrabold transition ${
              subTab === 'open'
                ? 'bg-[#3d7a3e] text-white shadow-sm'
                : 'text-[#141414]/70 hover:text-[#141414]'
            }`}
          >
            En cours ({unpaid.groups.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('paid')}
            className={`min-h-[42px] rounded-full text-sm font-extrabold transition ${
              subTab === 'paid'
                ? 'bg-[#3d7a3e] text-white shadow-sm'
                : 'text-[#141414]/70 hover:text-[#141414]'
            }`}
          >
            Réglées ({recentPayments.length})
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleSubmit}
            className="mt-5 space-y-3 rounded-2xl bg-white/85 p-4"
          >
            <h3 className="text-base font-extrabold text-[#141414]">
              Nouvelle dette
            </h3>
            <div>
              <label
                htmlFor="debt-customer"
                className="mb-1 block text-sm font-bold text-[#141414]/80"
              >
                Nom du client
              </label>
              <input
                id="debt-customer"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Ex : Moussa"
                className="min-h-[48px] w-full rounded-full border border-[#141414]/15 bg-white px-4 text-base focus:border-[#3d7a3e] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label
                  htmlFor="debt-product"
                  className="mb-1 block text-sm font-bold text-[#141414]/80"
                >
                  Produit (optionnel)
                </label>
                <input
                  id="debt-product"
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Ex : Sac de riz"
                  className="min-h-[48px] w-full rounded-full border border-[#141414]/15 bg-white px-4 text-base focus:border-[#3d7a3e] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="debt-qty"
                  className="mb-1 block text-sm font-bold text-[#141414]/80"
                >
                  Qté
                </label>
                <input
                  id="debt-qty"
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="min-h-[48px] w-full rounded-full border border-[#141414]/15 bg-white px-4 text-base tabular-nums focus:border-[#3d7a3e] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="debt-amount"
                  className="mb-1 block text-sm font-bold text-[#141414]/80"
                >
                  Montant (FCFA)
                </label>
                <input
                  id="debt-amount"
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="15000"
                  className="min-h-[48px] w-full rounded-full border border-[#141414]/15 bg-white px-4 text-base tabular-nums focus:border-[#3d7a3e] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="debt-phone"
                  className="mb-1 block text-sm font-bold text-[#141414]/80"
                >
                  Téléphone
                </label>
                <input
                  id="debt-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+227..."
                  className="min-h-[48px] w-full rounded-full border border-[#141414]/15 bg-white px-4 text-base focus:border-[#3d7a3e] focus:outline-none"
                />
              </div>
            </div>

            {formError && (
              <p className="text-sm font-bold text-[#b93815]" role="alert">
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#3d7a3e] text-base font-bold text-white active:scale-[0.98]"
            >
              Enregistrer la dette
            </button>
          </form>
        )}
      </section>

      {subTab === 'open' ? (
        unpaid.groups.length === 0 ? (
          <section className="bia-card bia-card-grey p-6 text-center">
            <p className="text-base font-semibold text-[#141414]/70">
              Toutes les dettes sont réglées.
            </p>
          </section>
        ) : (
          <div className="space-y-3">
            {unpaid.groups.map((group, idx) => {
              const isOpen = expanded === group.customerName;
              const currentPhone = getCustomerPhone(group.customerId);
              const waUrl = buildWhatsAppReminderUrl(
                group.customerName,
                group.totalAmount,
                data.settings.shopName || 'ma boutique',
                currentPhone
              );
              const isEditingPhone = editingPhoneCustomerId === group.customerId;

              const customerPayments = recentPayments.filter(
                (p) => p.customerId === group.customerId
              );

              return (
                <section
                  key={group.customerName}
                  className="bia-card bia-card-grey bia-enter p-5"
                  style={{ animationDelay: `${0.05 * idx}s` }}
                >
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : group.customerName)}
                    aria-expanded={isOpen}
                    className="flex min-h-[48px] w-full items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <h3 className="truncate text-lg font-extrabold text-[#141414]">
                        {group.customerName}
                      </h3>
                      <p className="text-sm font-medium text-[#141414]/65">
                        {group.debts.length} opération{group.debts.length > 1 ? 's' : ''} impayée{group.debts.length > 1 ? 's' : ''}
                        {currentPhone ? ` · ${currentPhone}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="bia-num text-xl text-[#141414]">
                        {formatFCFA(group.totalAmount, 'F')}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="h-5 w-5 text-[#141414]/55" />
                      ) : (
                        <ChevronDown className="h-5 w-5 text-[#141414]/55" />
                      )}
                    </div>
                  </button>

                  <div className="mt-3 flex gap-2.5">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-white/90 px-4 text-sm font-bold text-[#141414] hover:bg-white"
                    >
                      <MessageCircle className="h-4 w-4 text-[#25a244]" />
                      <span>Rappeler</span>
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        setPaymentTarget({
                          kind: 'customer',
                          name: group.customerName,
                          amount: group.totalAmount,
                          label: 'Paiement total ou partiel',
                        })
                      }
                      className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#3d7a3e] px-4 text-sm font-bold text-white"
                    >
                      <Check className="h-4 w-4" />
                      <span>Encaisser</span>
                    </button>
                  </div>

                  {isOpen && (
                    <div className="mt-4 space-y-3">
                      {/* Phone Editor */}
                      <div className="rounded-2xl bg-white/75 p-3">
                        {isEditingPhone ? (
                          <form
                            onSubmit={(e) => handleSavePhone(e, group.customerId)}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="tel"
                              value={phoneDraft}
                              onChange={(e) => setPhoneDraft(e.target.value)}
                              placeholder="+227 90 12 34 56"
                              aria-label={`Téléphone de ${group.customerName}`}
                              autoFocus
                              className="min-h-[42px] min-w-0 flex-1 rounded-full border border-[#141414]/20 bg-white px-3.5 text-sm font-semibold focus:border-[#3d7a3e] focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="min-h-[42px] shrink-0 rounded-full bg-[#3d7a3e] px-4 text-sm font-bold text-white"
                            >
                              OK
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-sm font-semibold text-[#141414]/80">
                              <Phone className="h-4 w-4 text-[#3d7a3e]" />
                              {currentPhone || 'Aucun numéro enregistré'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleStartEditPhone(group.customerId, currentPhone)
                              }
                              aria-label={`Modifier le numéro de ${group.customerName}`}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-white px-3 text-xs font-extrabold text-[#3d7a3e]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>{currentPhone ? 'Modifier' : 'Ajouter'}</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Open debt rows */}
                      <ul className="divide-y divide-[#141414]/8 rounded-2xl bg-white/75 px-4 py-1">
                        {group.debts.map((debt) => (
                          <li
                            key={debt.id}
                            className="flex items-center justify-between gap-3 py-3"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-base font-bold text-[#141414]">
                                {debt.quantity > 1 ? `${debt.quantity}× ` : ''}
                                {debt.productName}
                              </p>
                              <p className="text-sm text-[#141414]/60">
                                {formatFrenchDayHeading(formatShortDateKey(debt.createdAt))}
                                {debt.originalAmount && debt.originalAmount > debt.amount
                                  ? ` · sur ${formatFCFA(debt.originalAmount, 'F')}`
                                  : ''}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span className="bia-num text-base text-[#141414]">
                                {formatFCFA(debt.amount, 'F')}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPaymentTarget({
                                    kind: 'debt',
                                    id: debt.id,
                                    name: group.customerName,
                                    amount: debt.amount,
                                    label: debt.productName,
                                  })
                                }
                                aria-label={`Encaisser ${debt.productName} de ${group.customerName}`}
                                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#3d7a3e]/15 text-[#3d7a3e] hover:bg-[#3d7a3e]/25"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>

                      {/* Past payments for this customer */}
                      {customerPayments.length > 0 && (
                        <div className="rounded-2xl bg-[#e2ebc9]/60 px-4 py-3">
                          <p className="text-xs font-extrabold text-[#3d7a3e]">
                            Versements reçus
                          </p>
                          <ul className="mt-1.5 space-y-1 text-sm">
                            {customerPayments.slice(0, 4).map((pay) => (
                              <li
                                key={pay.id}
                                className="flex items-center justify-between text-[#141414]/80"
                              >
                                <span>
                                  {formatFrenchDayHeading(formatShortDateKey(pay.date))} ·{' '}
                                  {formatFrenchTime(pay.date)}
                                </span>
                                <span className="bia-num font-bold text-[#3d7a3e]">
                                  +{formatFCFA(pay.amount, 'F')}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )
      ) : (
        /* Paid History Sub-tab */
        <div className="space-y-4">
          <section className="bia-card bia-card-grey bia-enter p-5">
            <h3 className="text-lg font-extrabold text-[#141414]">
              Versements reçus
            </h3>
            {recentPayments.length === 0 ? (
              <p className="mt-3 text-base font-medium text-[#141414]/65">
                Aucun paiement enregistré pour le moment.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#141414]/8">
                {recentPayments.map((pay) => (
                  <li
                    key={pay.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-base font-extrabold text-[#141414]">
                        {pay.customerName}
                      </p>
                      <p className="text-sm text-[#141414]/60">
                        {formatFrenchDayHeading(formatShortDateKey(pay.date))} ·{' '}
                        {formatFrenchTime(pay.date)}
                      </p>
                    </div>
                    <span className="bia-num shrink-0 text-base text-[#3d7a3e]">
                      +{formatFCFA(pay.amount, 'F')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {paidDebts.length > 0 && (
            <section className="bia-card bia-card-grey bia-enter p-5">
              <h3 className="text-lg font-extrabold text-[#141414]">
                Dettes soldées
              </h3>
              <ul className="mt-3 divide-y divide-[#141414]/8">
                {paidDebts.map((debt) => (
                  <li
                    key={debt.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-[#141414]">
                        {debt.customerName} · {debt.productName}
                      </p>
                      <p className="text-sm text-[#141414]/60">
                        Réglée{' '}
                        {formatFrenchDayHeading(
                          formatShortDateKey(debt.paidAt || debt.createdAt)
                        )}
                      </p>
                    </div>
                    <span className="bia-num shrink-0 rounded-full bg-[#e2ebc9] px-3 py-1 text-sm text-[#3d7a3e]">
                      {formatFCFA(debt.originalAmount || debt.amount, 'F')}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <PaymentModal
        open={Boolean(paymentTarget)}
        customerName={paymentTarget?.name ?? ''}
        dueAmount={paymentTarget?.amount ?? 0}
        label={paymentTarget?.label}
        onClose={() => setPaymentTarget(null)}
        onConfirmPayment={(amt) => {
          if (!paymentTarget) return;
          if (paymentTarget.kind === 'debt' && paymentTarget.id) {
            onRecordDebtPayment(paymentTarget.id, amt);
          } else {
            onRecordCustomerPayment(paymentTarget.name, amt);
          }
        }}
      />
    </div>
  );
}
