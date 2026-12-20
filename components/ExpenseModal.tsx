'use client';

import { useState, type FormEvent } from 'react';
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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numeric = Math.round(Number(amount.replace(/\s+/g, '')) || 0);
    if (!label.trim()) {
      setError('Décrivez brièvement la dépense.');
      return;
    }
    if (numeric <= 0) {
      setError('Indiquez un montant valide en FCFA.');
      return;
    }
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expense-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 32, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 32, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] rounded-t-xl border border-[#23221f]/10 bg-[#f7f6f3] p-5 pb-7 shadow-xl sm:rounded-xl sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                id="expense-modal-title"
                className="text-xl font-extrabold tracking-[-0.02em] text-[#23221f]"
              >
                Ajouter une dépense
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#23221f]/10 bg-white text-[#23221f] transition hover:bg-[#efede6]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="space-y-3 rounded-xl border border-[#23221f]/10 bg-white p-4">
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[#23221f]/70">
                    Catégorie
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategory(cat.id)}
                        className={`min-h-[38px] rounded-lg border px-3 text-xs font-bold transition ${
                          category === cat.id
                            ? 'border-[#3D7A3E] bg-[#3D7A3E] text-[#f6f5f1]'
                            : 'border-[#23221f]/12 bg-[#f7f6f3] text-[#23221f] hover:bg-[#efede6]'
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
                    className="mb-1 block text-xs font-semibold text-[#23221f]/70"
                  >
                    Libellé
                  </label>
                  <input
                    id="exp-label"
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Ex : Électricité Nigelec, Taxi..."
                    className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] px-3.5 text-sm text-[#23221f] focus:border-[#3D7A3E] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="exp-amount"
                    className="mb-1 block text-xs font-semibold text-[#23221f]/70"
                  >
                    Montant (FCFA)
                  </label>
                  <input
                    id="exp-amount"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="2500"
                    className="min-h-[44px] w-full rounded-lg border border-[#23221f]/15 bg-[#f7f6f3] px-3.5 text-sm font-extrabold text-[#23221f] tabular-nums focus:border-[#3D7A3E] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {error && (
                <p className="text-sm font-semibold text-[#b42318]" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="flex min-h-[50px] w-full items-center justify-center rounded-lg bg-[#3D7A3E] text-sm font-bold text-[#f6f5f1] transition hover:bg-[#316432] active:scale-[0.99]"
              >
                Enregistrer la dépense
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
