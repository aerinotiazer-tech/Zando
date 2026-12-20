'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, X } from 'lucide-react';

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
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#171715]/35 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          onClick={onCancel}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] overflow-hidden rounded-2xl border border-[#171715]/10 bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 px-5 pt-5">
              <div className="flex items-start gap-3">
                {danger && (
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#fef3f2] text-[#b42318]">
                    <AlertTriangle className="h-4.5 w-4.5" />
                  </span>
                )}
                <div>
                  <h2
                    id="confirm-dialog-title"
                    className="text-[16px] font-bold tracking-[-0.02em] text-[#171715]"
                  >
                    {title}
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-[#5f5e59]">
                    {description}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Fermer"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8f8d87] transition hover:bg-[#f5f5f2] hover:text-[#171715]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#171715]/[0.07] bg-[#fafaf8] px-5 py-3.5">
              <button
                type="button"
                onClick={onCancel}
                className="flex min-h-[38px] items-center justify-center rounded-lg border border-[#171715]/12 bg-white px-4 text-[13px] font-semibold text-[#171715] transition hover:bg-[#f5f5f2]"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`flex min-h-[38px] items-center justify-center rounded-lg px-4 text-[13px] font-semibold text-white transition ${
                  danger
                    ? 'bg-[#b42318] hover:bg-[#961c13]'
                    : 'bg-[#3D7A3E] hover:bg-[#2f6030]'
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
