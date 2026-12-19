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
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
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
            className="w-full max-w-[400px] rounded-t-[26px] border border-white/90 bg-white p-6 pb-8 shadow-xl sm:rounded-[26px]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="payment-modal-title"
                  className="text-xl font-extrabold text-[#141414]"
                >
                  Encaisser {customerName}
                </h2>
                {label && (
                  <p className="mt-0.5 text-sm font-medium text-[#141414]/65">
                    {label}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f0f0f0] text-[#141414]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="bia-card bia-card-grey mt-4 flex items-center justify-between px-4 py-3">
              <span className="text-sm font-bold text-[#141414]/70">
                Reste à payer
              </span>
              <span className="bia-num text-xl text-[#141414]">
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
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#3d7a3e] px-5 text-base font-extrabold text-white active:scale-[0.98]"
                >
                  <Check className="h-5 w-5" />
                  <span>Tout payé ({formatFCFA(dueAmount, 'F')})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPartialMode(true)}
                  className="flex min-h-[50px] w-full items-center justify-center rounded-full bg-[#f0f0f0] px-5 text-base font-bold text-[#141414] active:scale-[0.98]"
                >
                  Paiement partiel
                </button>
              </div>
            ) : (
              <form onSubmit={handlePartialSubmit} className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="partial-pay-amount"
                    className="mb-1.5 block text-sm font-bold text-[#141414]/80"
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
                    className="min-h-[50px] w-full rounded-full border border-[#141414]/20 px-4 text-base font-extrabold tabular-nums focus:border-[#3d7a3e] focus:outline-none"
                  />
                  {Number(amountInput) > 0 && Number(amountInput) <= dueAmount && (
                    <p className="mt-1.5 px-2 text-sm font-bold text-[#3d7a3e]">
                      Nouveau reste :{' '}
                      {formatFCFA(dueAmount - Math.round(Number(amountInput)), 'FCFA')}
                    </p>
                  )}
                </div>

                {error && (
                  <p className="px-2 text-sm font-bold text-[#b93815]" role="alert">
                    {error}
                  </p>
                )}

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPartialMode(false)}
                    className="flex min-h-[48px] flex-1 items-center justify-center rounded-full bg-[#f0f0f0] text-sm font-bold text-[#141414]"
                  >
                    Retour
                  </button>
                  <button
                    type="submit"
                    className="flex min-h-[48px] flex-1 items-center justify-center rounded-full bg-[#3d7a3e] text-sm font-extrabold text-white"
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
