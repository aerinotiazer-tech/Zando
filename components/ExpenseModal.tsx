'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import type { ExpenseCategory } from '@/types/shop';

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  onSaveExpense: (input: {
    label: string;
    category: ExpenseCategory;
    amount: number;
  }) => void;
}

const CATEGORIES: Array<{ id: ExpenseCategory; label: string }> = [
  { id: 'transport', label: 'Transport' },
  { id: 'electricite', label: 'Électricité' },
  { id: 'loyer', label: 'Loyer' },
  { id: 'salaires', label: 'Salaire' },
  { id: 'autre', label: 'Autre' },
];

export function ExpenseModal({
  open,
  onClose,
  onSaveExpense,
}: ExpenseModalProps) {
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('transport');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const submittingRef = useRef(false);

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setLabel('');
      setCategory('transport');
      setAmount('');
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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    const numeric = Math.round(Number(amount.replace(/\s+/g, '')) || 0);
    if (!label.trim()) {
      setError('Décrivez brièvement la dépense.');
      return;
    }
    if (numeric <= 0) {
      setError('Indiquez un montant valide en FCFA.');
      return;
    }
    submittingRef.current = true;
    onSaveExpense({
      label: label.trim(),
      category,
      amount: numeric,
    });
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#171715]/35 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expense-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 20, opacity: 0, scale: 0.985 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0, scale: 0.985 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] overflow-hidden rounded-t-2xl border border-[#171715]/10 bg-white shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#171715]/[0.08] px-5 py-4">
              <div>
                <h2
                  id="expense-modal-title"
                  className="text-[16px] font-bold tracking-[-0.02em] text-[#171715]"
                >
                  Ajouter une dépense
                </h2>
                <p className="text-[12px] text-[#8f8d87]">
                  Déduite automatiquement du bénéfice net sur 7 jours.
                </p>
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

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div>
                <span className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]">
                  Catégorie
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`min-h-[34px] rounded-lg border px-3 text-[12.5px] font-semibold transition ${
                        category === cat.id
                          ? 'border-[#3D7A3E]/35 bg-[#eff4ee] text-[#2f6030]'
                          : 'border-[#171715]/10 bg-[#fafaf8] text-[#5f5e59] hover:border-[#171715]/20 hover:text-[#171715]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="exp-label"
                  className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                >
                  Libellé
                </label>
                <input
                  id="exp-label"
                  type="text"
                  value={label}
                  onChange={(e) => {
                    setLabel(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Ex : Électricité Nigelec, Taxi..."
                  autoFocus
                  className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3.5 text-base text-[#171715] placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[42px] sm:text-[14px]"
                />
              </div>

              <div>
                <label
                  htmlFor="exp-amount"
                  className="mb-1.5 block text-[12.5px] font-semibold text-[#171715]"
                >
                  Montant (FCFA)
                </label>
                <input
                  id="exp-amount"
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="2500"
                  className="min-h-[44px] w-full rounded-lg border border-[#171715]/14 bg-white px-3.5 text-base font-bold text-[#171715] tabular-nums placeholder:font-normal placeholder:text-[#a2a09a] focus:border-[#3D7A3E] focus:outline-none sm:min-h-[42px] sm:text-[14px]"
                />
              </div>

              {error && (
                <p className="text-[12.5px] font-semibold text-[#b42318]" role="alert">
                  {error}
                </p>
              )}

              <div className="flex gap-2 border-t border-[#171715]/[0.07] pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] rounded-lg border border-[#171715]/12 bg-white px-4 text-[13px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2] sm:min-h-[40px]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-lg bg-[#3D7A3E] text-[13px] font-semibold text-white transition hover:bg-[#2f6030] sm:min-h-[40px]"
                >
                  Enregistrer la dépense
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
