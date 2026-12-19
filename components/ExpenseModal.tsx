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
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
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
            className="w-full max-w-[440px] rounded-t-[26px] border border-white/90 bg-[#f0f0f0] p-5 pb-7 shadow-xl sm:rounded-[26px]"
          >
            <div className="flex items-center justify-between">
              <h2
                id="expense-modal-title"
                className="text-xl font-extrabold text-[#141414]"
              >
                Ajouter une dépense
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#141414]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <span className="mb-1.5 block text-sm font-bold text-[#141414]/80">
                  Catégorie
                </span>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`min-h-[42px] rounded-full px-3.5 text-sm font-bold transition ${
                        category === cat.id
                          ? 'bg-[#3d7a3e] text-white'
                          : 'bg-white text-[#141414]'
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
                  className="mb-1 block text-sm font-bold text-[#141414]/80"
                >
                  Libellé
                </label>
                <input
                  id="exp-label"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Ex : Électricité Nigelec, Taxi..."
                  className="min-h-[48px] w-full rounded-full border border-white bg-white px-4 text-base focus:border-[#3d7a3e] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="exp-amount"
                  className="mb-1 block text-sm font-bold text-[#141414]/80"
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
                  className="min-h-[48px] w-full rounded-full border border-white bg-white px-4 text-base font-extrabold tabular-nums focus:border-[#3d7a3e] focus:outline-none"
                />
              </div>

              {error && (
                <p className="px-2 text-sm font-bold text-[#b93815]" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#3d7a3e] text-base font-extrabold text-white active:scale-[0.98]"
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
