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
  const [editingPhoneCustomerId, setEditingPhoneCustomerId] = useState<
    string | null
  >(null);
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
    const numericAmount = Math.round(Number(amount.replace(/\s+/g, '')) || 0);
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
      <section className="rounded-xl border border-[#23221f]/10 bg-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12.5px] font-medium text-[#23221f]/60">
              Total des dettes clients
            </p>
            <p
              className={`mt-1.5 whitespace-nowrap text-[28px] font-extrabold leading-none tracking-[-0.03em] tabular-nums sm:text-[32px] ${
                unpaid.total > 0 ? 'text-[#b42318]' : 'text-[#23221f]'
              }`}
            >
              {formatFCFA(unpaid.total, 'FCFA')}
            </p>
            <p className="mt-2 text-[13px] text-[#23221f]/60">
              {unpaid.groups.length === 0
                ? 'Aucun client ne vous doit'
                : `${unpaid.groups.length} client${unpaid.groups.length > 1 ? 's' : ''} en attente`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg px-4 text-[13.5px] font-semibold transition ${
              showAddForm
                ? 'border border-[#23221f]/12 bg-[#f7f6f3] text-[#23221f] hover:bg-[#efede6]'
                : 'bg-[#3D7A3E] text-[#f6f5f1] hover:bg-[#316432]'
            }`}
          >
            {showAddForm ? (
              <X className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>{showAddForm ? 'Fermer' : 'Ajouter'}</span>
          </button>
        </div>

        {/* Sub-tab switch */}
        <div
          role="tablist"
          aria-label="Filtrer les dettes"
          className="mt-4 grid grid-cols-2 gap-1.5 rounded-lg border border-[#23221f]/10 bg-[#f7f6f3] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'open'}
            onClick={() => setSubTab('open')}
            className={`min-h-[38px] rounded-md text-[13.5px] font-semibold transition ${
              subTab === 'open'
                ? 'bg-[#171614] text-white'
                : 'text-[#23221f]/65 hover:text-[#23221f]'
            }`}
          >
            En cours ({unpaid.groups.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'paid'}
            onClick={() => setSubTab('paid')}
            className={`min-h-[38px] rounded-md text-[13.5px] font-semibold transition ${
              subTab === 'paid'
                ? 'bg-[#171614] text-white'
                : 'text-[#23221f]/65 hover:text-[#23221f]'
            }`}
          >
            Réglées ({recentPayments.length})
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleSubmit}
            className="mt-4 space-y-3 rounded-xl border border-[#23221f]/10 bg-[#f7f6f3] p-4"
          >
            <h3 className="text-[15px] font-bold text-[#23221f]">
              Nouvelle dette client
            </h3>
            <div>
              <label
                htmlFor="debt-customer"
                className="mb-1 block text-xs font-semibold text-[#5c5953]"
              >
                Nom du client
              </label>
              <input
                id="debt-customer"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Ex : Moussa"
                className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-base text-[#23221f] focus:border-[#3D7A3E] focus:outline-none sm:text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label
                  htmlFor="debt-product"
                  className="mb-1 block text-xs font-semibold text-[#5c5953]"
                >
                  Produit (optionnel)
                </label>
                <input
                  id="debt-product"
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Ex : Sac de riz"
                  className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-base text-[#23221f] focus:border-[#3D7A3E] focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="debt-qty"
                  className="mb-1 block text-xs font-semibold text-[#5c5953]"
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
                  className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-base font-semibold tabular-nums text-[#23221f] focus:border-[#3D7A3E] focus:outline-none sm:text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="debt-amount"
                  className="mb-1 block text-xs font-semibold text-[#5c5953]"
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
                  className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-base font-bold tabular-nums text-[#23221f] focus:border-[#3D7A3E] focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="debt-phone"
                  className="mb-1 block text-xs font-semibold text-[#5c5953]"
                >
                  Téléphone
                </label>
                <input
                  id="debt-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+227..."
                  className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-base text-[#23221f] focus:border-[#3D7A3E] focus:outline-none sm:text-sm"
                />
              </div>
            </div>

            {formError && (
              <p className="text-xs font-semibold text-[#b42318]" role="alert">
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#3D7A3E] text-sm font-semibold text-[#f6f5f1] transition hover:bg-[#316432]"
            >
              Enregistrer la dette
            </button>
          </form>
        )}
      </section>

      {subTab === 'open' ? (
        unpaid.groups.length === 0 ? (
          <section className="rounded-xl border border-[#23221f]/10 bg-white p-8 text-center">
            <p className="text-sm font-medium text-[#23221f]/65">
              Toutes les dettes sont réglées.
            </p>
          </section>
        ) : (
          <div className="space-y-3">
            {unpaid.groups.map((group) => {
              const isOpen = expanded === group.customerName;
              const currentPhone = getCustomerPhone(group.customerId);
              const waUrl = buildWhatsAppReminderUrl(
                group.customerName,
                group.totalAmount,
                data.settings.shopName || 'ma boutique',
                currentPhone
              );
              const isEditingPhone =
                editingPhoneCustomerId === group.customerId;

              const customerPayments = recentPayments.filter(
                (p) => p.customerId === group.customerId
              );

              return (
                <section
                  key={group.customerName}
                  className="rounded-xl border border-[#23221f]/10 bg-white p-5"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpanded(isOpen ? null : group.customerName)
                    }
                    aria-expanded={isOpen}
                    className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <h3 className="truncate text-[16px] font-bold text-[#23221f]">
                        {group.customerName}
                      </h3>
                      <p className="text-[12.5px] text-[#23221f]/58">
                        {group.debts.length} opération
                        {group.debts.length > 1 ? 's' : ''} impayée
                        {group.debts.length > 1 ? 's' : ''}
                        {currentPhone ? ` · ${currentPhone}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-[17px] font-extrabold tracking-[-0.02em] text-[#23221f] tabular-nums">
                        {formatFCFA(group.totalAmount, 'F')}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 text-[#23221f]/50" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-[#23221f]/50" />
                      )}
                    </div>
                  </button>

                  <div className="mt-3.5 flex gap-2">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#23221f]/12 bg-[#f7f6f3] px-3 text-[13px] font-semibold text-[#23221f] transition hover:bg-[#efede6]"
                      aria-label={`Rappeler ${group.customerName} sur WhatsApp`}
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-[#3D7A3E]" />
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
                      className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#3D7A3E] px-3 text-[13px] font-semibold text-[#f6f5f1] transition hover:bg-[#316432]"
                      aria-label={`Encaisser ${group.customerName}`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Encaisser</span>
                    </button>
                  </div>

                  {isOpen && (
                    <div className="mt-4 space-y-3 border-t border-[#23221f]/[0.08] pt-3.5">
                      {/* Phone Editor */}
                      <div className="rounded-xl border border-[#23221f]/[0.08] bg-[#f7f6f3] p-3">
                        {isEditingPhone ? (
                          <form
                            onSubmit={(e) =>
                              handleSavePhone(e, group.customerId)
                            }
                            className="flex items-center gap-2"
                          >
                            <input
                              type="tel"
                              value={phoneDraft}
                              onChange={(e) => setPhoneDraft(e.target.value)}
                              placeholder="+227 90 12 34 56"
                              aria-label={`Téléphone de ${group.customerName}`}
                              autoFocus
                              className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[#23221f]/15 bg-white px-3 text-base font-medium focus:border-[#3D7A3E] focus:outline-none sm:min-h-[40px] sm:text-sm"
                            />
                            <button
                              type="submit"
                              className="min-h-[40px] shrink-0 rounded-lg bg-[#3D7A3E] px-3.5 text-xs font-semibold text-white"
                            >
                              Enregistrer
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-[13px] font-medium text-[#23221f]/80">
                              <Phone className="h-3.5 w-3.5 text-[#3D7A3E]" />
                              {currentPhone || 'Aucun numéro enregistré'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleStartEditPhone(
                                  group.customerId,
                                  currentPhone
                                )
                              }
                              aria-label={`Modifier le numéro de ${group.customerName}`}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#23221f]/10 bg-white px-2.5 text-xs font-semibold text-[#3D7A3E] hover:bg-[#eef4ed]"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>
                                {currentPhone ? 'Modifier' : 'Ajouter'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Open debt rows */}
                      <ul className="divide-y divide-[#23221f]/[0.07] rounded-xl border border-[#23221f]/[0.08] bg-[#f7f6f3] px-3.5">
                        {group.debts.map((debt) => (
                          <li
                            key={debt.id}
                            className="flex items-center justify-between gap-3 py-3"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-[14px] font-semibold text-[#23221f]">
                                {debt.quantity > 1 ? `${debt.quantity}× ` : ''}
                                {debt.productName}
                              </p>
                              <p className="text-[12px] text-[#23221f]/58">
                                {formatFrenchDayHeading(
                                  formatShortDateKey(debt.createdAt)
                                )}
                                {debt.originalAmount &&
                                debt.originalAmount > debt.amount
                                  ? ` · sur ${formatFCFA(debt.originalAmount, 'F')}`
                                  : ''}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span className="text-[14px] font-bold text-[#23221f] tabular-nums">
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
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#3D7A3E]/20 bg-[#eef4ed] text-[#3D7A3E] transition hover:bg-[#dfe9dc]"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>

                      {/* Past payments for this customer */}
                      {customerPayments.length > 0 && (
                        <div className="rounded-xl border border-[#3D7A3E]/15 bg-[#eef4ed] px-3.5 py-3">
                          <p className="text-xs font-bold text-[#3D7A3E]">
                            Versements reçus
                          </p>
                          <ul className="mt-1.5 space-y-1 text-[13px]">
                            {customerPayments.slice(0, 4).map((pay) => (
                              <li
                                key={pay.id}
                                className="flex items-center justify-between text-[#23221f]/80"
                              >
                                <span>
                                  {formatFrenchDayHeading(
                                    formatShortDateKey(pay.date)
                                  )}{' '}
                                  · {formatFrenchTime(pay.date)}
                                </span>
                                <span className="font-bold text-[#3D7A3E] tabular-nums">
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
          <section className="rounded-xl border border-[#23221f]/10 bg-white p-5 sm:p-6">
            <h3 className="text-[16px] font-bold text-[#23221f]">
              Versements reçus
            </h3>
            {recentPayments.length === 0 ? (
              <p className="mt-3 text-sm font-medium text-[#23221f]/60">
                Aucun paiement enregistré pour le moment.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#23221f]/[0.07]">
                {recentPayments.map((pay) => (
                  <li
                    key={pay.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-[#23221f]">
                        {pay.customerName}
                      </p>
                      <p className="text-[12px] text-[#23221f]/58">
                        {formatFrenchDayHeading(formatShortDateKey(pay.date))} ·{' '}
                        {formatFrenchTime(pay.date)}
                      </p>
                    </div>
                    <span className="shrink-0 text-[14.5px] font-bold text-[#3D7A3E] tabular-nums">
                      +{formatFCFA(pay.amount, 'F')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {paidDebts.length > 0 && (
            <section className="rounded-xl border border-[#23221f]/10 bg-white p-5 sm:p-6">
              <h3 className="text-[16px] font-bold text-[#23221f]">
                Dettes soldées
              </h3>
              <ul className="mt-3 divide-y divide-[#23221f]/[0.07]">
                {paidDebts.map((debt) => (
                  <li
                    key={debt.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-[#23221f]">
                        {debt.customerName} · {debt.productName}
                      </p>
                      <p className="text-[12px] text-[#23221f]/58">
                        Réglée{' '}
                        {formatFrenchDayHeading(
                          formatShortDateKey(debt.paidAt || debt.createdAt)
                        )}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-[#eef4ed] px-2.5 py-1 text-[13px] font-bold text-[#3D7A3E] tabular-nums">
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
