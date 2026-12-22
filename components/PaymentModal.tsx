'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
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
  const submittingRef = useRef(false);

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPartialMode(false);
      setAmountInput('');
      setError('');
    }
  }

  useEffect(() => {
    if (open) submittingRef.current = false;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handlePartialSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    const numeric = Math.round(Number(amountInput.replace(/\s+/g, '')) || 0);
    if (numeric <= 0) {
      setError('Indiquez un montant supérieur à 0 FCFA.');
      return;
    }
    if (numeric > dueAmount) {
      setError(`Le montant ne peut pas dépasser ${formatFCFA(dueAmount, 'FCFA')}.`);
      return;
    }
    submittingRef.current = true;
    onConfirmPayment(numeric);
    onClose();
  };

  const parsedPartial = Math.round(Number(amountInput.replace(/\s+/g, '')) || 0);
  const halfDue = Math.round(dueAmount / 2);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#171715]/35 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 20, opacity: 0, scale: 0.985 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0, scale: 0.985 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] overflow-hidden rounded-t-2xl border border-[#171715]/10 bg-white shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#171715]/[0.08] px-5 py-4">
              <div className="min-w-0">
                <h2
                  id="payment-modal-title"
                  className="truncate text-[16px] font-bold tracking-[-0.02em] text-[#171715]"
                >
                  Encaisser {customerName}
                </h2>
                {label && (
                  <p className="mt-0.5 truncate text-[12px] text-[#8f8d87]">
                    {label}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8f8d87] transition hover:bg-[#f5f5f2] hover:text-[#171715]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between rounded-xl border border-[#b42318]/15 bg-[#fef3f2]/60 px-4 py-3">
                <span className="text-[12.5px] font-semibold text-[#5f5e59]">
                  Reste à payer
                </span>
                <span className="text-[19px] font-extrabold tracking-[-0.02em] text-[#b42318] tabular-nums">
                  {formatFCFA(dueAmount, 'FCFA')}
                </span>
              </div>

              {!partialMode ? (
                <div className="mt-4 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (submittingRef.current) return;
                      submittingRef.current = true;
                      onConfirmPayment(Math.round(dueAmount));
                      onClose();
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] px-4 text-[13.5px] font-semibold text-white transition hover:bg-[#2f6030]"
                  >
                    <Check className="h-4 w-4" />
                    <span>Tout payé ({formatFCFA(dueAmount, 'F')})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPartialMode(true)}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-lg border border-[#171715]/12 bg-white px-4 text-[13px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2]"
                  >
                    Paiement partiel
                  </button>
                </div>
              ) : (
                <form onSubmit={handlePartialSubmit} className="mt-4 space-y-3.5">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor="partial-pay-amount"
                        className="text-[12.5px] font-semibold text-[#171715]"
                      >
                        Montant versé (FCFA)
                      </label>
                      {halfDue > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setAmountInput(String(halfDue));
                            if (error) setError('');
                          }}
                          className="rounded-md border border-[#171715]/10 bg-[#f7f7f4] px-2 py-0.5 text-[11px] font-semibold text-[#5f5e59] transition hover:text-[#171715]"
                        >
                          50% ({formatFCFA(halfDue, 'F')})
                        </button>
                      )}
                    </div>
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
                      placeholder={String(halfDue)}
                      className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3.5 text-base font-bold text-[#171715] tabular-nums placeholder:font-normal placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:text-[15px]"
                    />
                    {parsedPartial > 0 && parsedPartial <= dueAmount && (
                      <p className="mt-1.5 text-[12px] font-semibold text-[#3D7A3E] tabular-nums">
                        Nouveau reste : {formatFCFA(dueAmount - parsedPartial, 'FCFA')}
                      </p>
                    )}
                  </div>

                  {error && (
                    <p className="text-[12.5px] font-semibold text-[#b42318]" role="alert">
                      {error}
                    </p>
                  )}

                  <div className="flex gap-2 border-t border-[#171715]/[0.07] pt-4">
                    <button
                      type="button"
                      onClick={() => setPartialMode(false)}
                      className="min-h-[44px] rounded-lg border border-[#171715]/12 bg-white px-4 text-[13px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] sm:min-h-[40px]"
                    >
                      Retour
                    </button>
                    <button
                      type="submit"
                      className="min-h-[44px] flex-1 rounded-lg bg-[#3D7A3E] text-[13px] font-semibold text-white transition hover:bg-[#2f6030] sm:min-h-[40px]"
                    >
                      Valider le paiement
                    </button>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
