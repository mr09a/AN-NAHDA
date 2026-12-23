import { useEffect, useRef } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { useBackLayer } from '../../lib/backNavigation';
import type { LangMode } from '../../types/madrasa';

export interface ConfirmActionModalProps {
  open: boolean;
  lang: LangMode;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Accessible, Android-WebView-safe confirmation modal replacing native window.confirm.
 * Default focus lands on the safe Cancel button to prevent accidental deletion.
 */
export function ConfirmActionModal({
  open,
  lang,
  title,
  description,
  confirmLabel,
  cancelLabel,
  danger = true,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  const bn = lang === 'bn';
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useBackLayer(open && !busy, 'confirm-action-modal', onCancel);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => cancelBtnRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-action-title"
      aria-describedby="confirm-action-desc"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-5 sm:p-6 animate-modal-pop pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                danger ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'
              }`}
            >
              {danger ? <Trash2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
            </span>
            <div className="min-w-0">
              <h3
                id="confirm-action-title"
                className="font-display text-base sm:text-lg font-bold text-[#092C44] leading-snug"
              >
                {title}
              </h3>
              <p
                id="confirm-action-desc"
                className="mt-1.5 text-sm text-slate-600 leading-relaxed whitespace-pre-wrap"
              >
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label={bn ? 'বন্ধ করুন' : 'Close'}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-col-reverse sm:flex-row gap-2.5 sm:justify-end">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer active:scale-[0.98] transition-all disabled:opacity-50"
          >
            {cancelLabel || (bn ? 'বাতিল' : 'Cancel')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            className={`min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-bold text-white cursor-pointer active:scale-[0.98] transition-all disabled:opacity-60 ${
              danger
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-[#092C44] hover:bg-[#0E3D5E]'
            }`}
          >
            {busy
              ? bn
                ? 'অপেক্ষা করুন…'
                : 'Please wait…'
              : confirmLabel || (danger ? (bn ? 'হ্যাঁ, মুছুন' : 'Yes, delete') : bn ? 'নিশ্চিত করুন' : 'Confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}
