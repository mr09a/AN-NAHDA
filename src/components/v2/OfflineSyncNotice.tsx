import { useEffect, useState } from 'react';
import { waitForPendingWrites } from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  RefreshCw,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import {
  clearSettledQueuedWrites,
  dismissFailedPendingWrite,
  markQueuedAsSyncing,
  subscribePendingWrites,
  type PendingWriteItem,
} from '../../lib/v2/offlineQueue';
import { formatNumber } from '../../lib/i18n';
import type { LangMode } from '../../types/madrasa';

export function OfflineSyncNotice({
  lang,
  onRetrySync,
}: {
  lang: LangMode;
  onRetrySync?: () => void;
}) {
  const bn = lang === 'bn';
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [justSynced, setJustSynced] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [flushing, setFlushing] = useState(false);
  const [items, setItems] = useState<PendingWriteItem[]>([]);

  useEffect(() => {
    return subscribePendingWrites(setItems);
  }, []);

  const flushPendingWrites = async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    setFlushing(true);
    markQueuedAsSyncing();
    try {
      await waitForPendingWrites(db);
      clearSettledQueuedWrites();
      setJustSynced(true);
      window.setTimeout(() => setJustSynced(false), 3500);
    } catch {
      // Keep queued state visible so user can retry when connection stabilizes
    } finally {
      setFlushing(false);
    }
  };

  useEffect(() => {
    const onOffline = () => {
      setOnline(false);
      setJustSynced(false);
    };
    const onOnline = () => {
      setOnline(true);
      void flushPendingWrites();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const pendingCount = items.filter((x) => x.status !== 'failed').length;
  const failedCount = items.filter((x) => x.status === 'failed').length;
  const totalCount = items.length;

  // Hide completely when online, no pending items, and no recent sync notice
  if (online && totalCount === 0 && !justSynced) return null;

  const isErrorTone = failedCount > 0;
  const isSuccessTone = online && totalCount === 0 && justSynced;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`no-print border-b text-xs sm:text-sm ${
        isErrorTone
          ? 'bg-red-50 text-red-900 border-red-200'
          : isSuccessTone
            ? 'bg-emerald-50 text-[#136F46] border-emerald-200'
            : 'bg-amber-50 text-amber-950 border-amber-200'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-8 py-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            if (totalCount > 0) setQueueOpen((prev) => !prev);
          }}
          className={`flex items-center gap-2 min-w-0 text-left ${
            totalCount > 0 ? 'cursor-pointer min-h-[36px]' : 'cursor-default'
          }`}
        >
          {isErrorTone ? (
            <AlertCircle className="w-4 h-4 shrink-0 text-red-700" />
          ) : isSuccessTone ? (
            <Wifi className="w-4 h-4 shrink-0 text-[#136F46]" />
          ) : !online ? (
            <WifiOff className="w-4 h-4 shrink-0 text-amber-700" />
          ) : (
            <Clock className="w-4 h-4 shrink-0 text-amber-700" />
          )}
          <span className="font-semibold truncate">
            {isErrorTone
              ? bn
                ? `${formatNumber(failedCount, 'bn')}টি তথ্য সংরক্ষণে সমস্যা হয়েছে — দেখতে চাপুন`
                : `${failedCount} save(s) failed — tap to review`
              : isSuccessTone
                ? bn
                  ? 'ইন্টারনেট সংযোগ ফিরেছে — সব তথ্য অনলাইনে সিঙ্ক হয়েছে।'
                  : 'Back online — queued updates synced.'
                : !online && pendingCount > 0
                  ? bn
                    ? `অফলাইন — ${formatNumber(pendingCount, 'bn')}টি তথ্য ফোনে জমা আছে, নেট এলেই যাবে`
                    : `Offline — ${pendingCount} change(s) queued to sync when online`
                  : !online
                    ? bn
                      ? 'আপনি অফলাইনে আছেন — ফোনে জমা তথ্য দেখা যাবে'
                      : 'Offline — showing data saved on this device'
                    : bn
                      ? `${formatNumber(pendingCount, 'bn')}টি তথ্য অনলাইনে যাচ্ছে…`
                      : `Syncing ${pendingCount} pending change(s)…`}
          </span>
          {totalCount > 0 &&
            (queueOpen ? (
              <ChevronUp className="w-4 h-4 shrink-0 opacity-70" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0 opacity-70" />
            ))}
        </button>

        {online && (pendingCount > 0 || failedCount > 0) && (
          <button
            type="button"
            disabled={flushing}
            onClick={() => {
              void flushPendingWrites();
              onRetrySync?.();
            }}
            className="shrink-0 min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white/90 border border-current/20 hover:bg-white cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${flushing ? 'animate-spin' : ''}`} />
            <span>{bn ? 'এখনই চেষ্টা' : 'Retry'}</span>
          </button>
        )}
      </div>

      {queueOpen && totalCount > 0 && (
        <div className="max-w-7xl mx-auto px-3 sm:px-8 pb-3">
          <ul className="divide-y divide-slate-200/80 rounded-xl border border-slate-200 bg-white text-slate-800 max-h-52 overflow-y-auto">
            {items.map((item) => (
              <li
                key={item.id}
                className="px-3 py-2.5 flex items-start justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">
                    {bn ? item.labelBn : item.labelEn}
                  </p>
                  <p className="text-slate-500 mt-0.5 flex items-center gap-1.5">
                    {item.status === 'failed' ? (
                      <span className="text-red-700 font-medium">
                        {item.errorMsg ||
                          (bn ? 'সংরক্ষণ ব্যর্থ হয়েছে' : 'Failed to save')}
                      </span>
                    ) : item.status === 'syncing' ? (
                      <span className="text-[#092C44] font-medium">
                        {bn ? 'অনলাইনে পাঠানো হচ্ছে…' : 'Syncing…'}
                      </span>
                    ) : (
                      <span className="text-amber-800 font-medium">
                        {bn
                          ? 'অফলাইন কিউতে অপেক্ষমাণ'
                          : 'Waiting in offline queue'}
                      </span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {new Date(item.createdAtMs).toLocaleTimeString(
                        bn ? 'bn-BD' : 'en-US',
                        { hour: '2-digit', minute: '2-digit' }
                      )}
                    </span>
                  </p>
                </div>
                {item.status === 'failed' ? (
                  <button
                    type="button"
                    onClick={() => dismissFailedPendingWrite(item.id)}
                    aria-label={bn ? 'সতর্কবার্তা সরান' : 'Dismiss'}
                    className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
