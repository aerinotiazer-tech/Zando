'use client';

import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          onClick={onCancel}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] rounded-xl border border-[#23221f]/10 bg-[#f7f6f3] p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h2
                id="confirm-dialog-title"
                className="text-lg font-extrabold tracking-[-0.015em] text-[#23221f]"
              >
                {title}
              </h2>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Fermer"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#23221f]/10 bg-white text-[#23221f] hover:bg-[#efede6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#23221f]/70">
              {description}
            </p>
            <div className="mt-6 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onCancel}
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-[#23221f]/12 bg-white px-4 text-sm font-semibold text-[#23221f] transition hover:bg-[#efede6]"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`flex min-h-[44px] flex-1 items-center justify-center rounded-lg px-4 text-sm font-bold text-white transition ${
                  danger
                    ? 'bg-[#b42318] hover:bg-[#961c13]'
                    : 'bg-[#3D7A3E] hover:bg-[#316432]'
                }`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
