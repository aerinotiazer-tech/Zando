'use client';

import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, X } from 'lucide-react';
import { formatFCFA } from '@/lib/shopLogic';

interface PaymentModalProps {
  open: boolean;
  customerName: string;
  dueAmount: number;
  label?: string;
  onClose: () => void;
  onConfirmPayment: (amount: number) => void;
}

export function PaymentModal({
  open,
  customerName,
  dueAmount,
  label,
  onClose,
  onConfirmPayment,
}: PaymentModalProps) {
  const [partialMode, setPartialMode] = useState(false);
  const [amountInput, setAmountInput] = useState('');
  const [error, setError] = useState('');

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPartialMode(false);
      setAmountInput('');
      setError('');
    }
  }

  const handlePartialSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numeric = Math.round(Number(amountInput.replace(/\s+/g, '')) || 0);
    if (numeric <= 0) {
      setError('Indiquez un montant supérieur à 0 FCFA.');
      return;
    }
    if (numeric > dueAmount) {
      setError(`Le montant ne peut pas dépasser ${formatFCFA(dueAmount, 'FCFA')}.`);
      return;
    }
    onConfirmPayment(numeric);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 32, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 32, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-t-xl border border-[#23221f]/10 bg-[#f7f6f3] p-6 pb-8 shadow-xl sm:rounded-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="payment-modal-title"
                  className="text-xl font-extrabold tracking-[-0.02em] text-[#23221f]"
                >
                  Encaisser {customerName}
                </h2>
                {label && (
                  <p className="mt-0.5 text-sm font-medium text-[#23221f]/60">
                    {label}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#23221f]/10 bg-white text-[#23221f] transition hover:bg-[#efede6]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl border border-[#23221f]/10 bg-white px-4 py-3.5">
              <span className="text-sm font-semibold text-[#23221f]/65">
                Reste à payer
              </span>
              <span className="text-xl font-extrabold text-[#b42318] tabular-nums">
                {formatFCFA(dueAmount, 'FCFA')}
              </span>
            </div>

            {!partialMode ? (
              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onConfirmPayment(dueAmount);
                    onClose();
                  }}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] px-5 text-sm font-bold text-[#f6f5f1] transition hover:bg-[#316432] active:scale-[0.99]"
                >
                  <Check className="h-4 w-4" />
                  <span>Tout payé ({formatFCFA(dueAmount, 'F')})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPartialMode(true)}
                  className="flex min-h-[46px] w-full items-center justify-center rounded-lg border border-[#23221f]/12 bg-white px-5 text-sm font-bold text-[#23221f] transition hover:bg-[#efede6]"
                >
                  Paiement partiel
                </button>
              </div>
            ) : (
              <form onSubmit={handlePartialSubmit} className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="partial-pay-amount"
                    className="mb-1.5 block text-xs font-semibold text-[#23221f]/70"
                  >
                    Montant versé (FCFA)
                  </label>
                  <input
                    id="partial-pay-amount"
                    type="number"
                    min={1}
                    max={dueAmount}
                    inputMode="numeric"
                    autoFocus
                    value={amountInput}
                    onChange={(e) => {
                      setAmountInput(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={String(Math.round(dueAmount / 2))}
                    className="min-h-[46px] w-full rounded-lg border border-[#23221f]/15 bg-white px-3.5 text-base font-extrabold text-[#23221f] tabular-nums focus:border-[#3D7A3E] focus:outline-none"
                  />
                  {Number(amountInput) > 0 && Number(amountInput) <= dueAmount && (
                    <p className="mt-1.5 text-xs font-bold text-[#3D7A3E] tabular-nums">
                      Nouveau reste :{' '}
                      {formatFCFA(dueAmount - Math.round(Number(amountInput)), 'FCFA')}
                    </p>
                  )}
                </div>

                {error && (
                  <p className="text-sm font-semibold text-[#b42318]" role="alert">
                    {error}
                  </p>
                )}

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPartialMode(false)}
                    className="flex min-h-[46px] flex-1 items-center justify-center rounded-lg border border-[#23221f]/12 bg-white text-sm font-bold text-[#23221f] hover:bg-[#efede6]"
                  >
                    Retour
                  </button>
                  <button
                    type="submit"
                    className="flex min-h-[46px] flex-1 items-center justify-center rounded-lg bg-[#3D7A3E] text-sm font-bold text-[#f6f5f1] hover:bg-[#316432]"
                  >
                    Valider
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
