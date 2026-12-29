// এই ফাইলটি পুরনো রুটিনের সব পিরিয়ড একসাথে নিরাপদে ব্যাচ ডিলিট করার জন্য ২ ধাপের নিজস্ব পপআপ মডাল সরবরাহ করে।
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { useBackLayer } from '../../lib/backNavigation';
import type { LangMode } from '../../types/madrasa';

interface DeleteAllRoutinesModalProps {
  open: boolean;
  count: number;
  lang: LangMode;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

export function DeleteAllRoutinesModal({
  open,
  count,
  lang,
  busy,
  onCancel,
  onConfirm,
}: DeleteAllRoutinesModalProps) {
  const bn = lang === 'bn';
  const expectedWord = bn ? 'মুছুন' : 'DELETE';
  const [step, setStep] = useState<1 | 2>(1);
  const [typed, setTyped] = useState('');
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  useBackLayer(open && !busy, 'delete-all-routines-modal', onCancel);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setTyped('');
    const t = window.setTimeout(() => cancelRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  const canConfirmFinal = typed.trim() === expectedWord;

  return (
    <div
      className="no-print fixed inset-0 z-[92] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4"
      role="alertdialog"
      aria-modal="true"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-5 sm:p-6 pb-safe space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-red-50 text-red-700 flex items-center justify-center shrink-0">
              {step === 1 ? <AlertTriangle className="w-5 h-5" /> : <Trash2 className="w-5 h-5" />}
            </span>
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-[#092C44]">
                {step === 1
                  ? bn
                    ? 'পুরনো সব রুটিন মুছবেন?'
                    : 'Delete all old routines?'
                  : bn
                    ? 'চূড়ান্ত নিশ্চিতকরণ'
                    : 'Final Confirmation'}
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                {step === 1
                  ? bn
                    ? `পুরনো রুটিনের মোট ${count}টি পিরিয়ড একসাথে মুছে ফেলা হবে। শিক্ষকদের নাম ও তালিকা অক্ষত থাকবে।`
                    : `All ${count} routine periods will be batch deleted. Teacher profiles remain untouched.`
                  : bn
                    ? `নিশ্চিত করতে নিচে "${expectedWord}" লিখুন। এই কাজটি ফেরত নেওয়া যাবে না।`
                    : `Type "${expectedWord}" below to confirm. This action cannot be undone.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label={bn ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 2 && (
          <div>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={busy}
              placeholder={expectedWord}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-red-300 text-sm font-bold text-slate-900 focus:outline-none focus:border-red-600"
            />
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            {bn ? 'বাতিল' : 'Cancel'}
          </button>
          {step === 1 ? (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-sm font-bold text-white cursor-pointer"
            >
              {bn ? 'পরবর্তী ধাপ' : 'Next Step'}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || !canConfirmFinal}
              onClick={() => void onConfirm()}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-sm font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {busy
                ? bn
                  ? 'মুছে ফেলা হচ্ছে…'
                  : 'Deleting…'
                : bn
                  ? 'সব পিরিয়ড মুছুন'
                  : 'Delete All'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
