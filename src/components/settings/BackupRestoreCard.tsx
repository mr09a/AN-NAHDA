// এই ফাইলটি সম্পূর্ণ ডেটা ব্যাকআপ ডাউনলোড, নিরাপদ রিস্টোর ও শিক্ষার্থী ডিরেক্টরি সিঙ্ক কার্ড পরিচালনা করে।
import { useRef } from 'react';
import { Database, Download, RefreshCw, Upload } from 'lucide-react';
import { parseFullWorkspaceBackup } from '../../lib/workspaceService';
import { formatNumber } from '../../lib/i18n';
import type { SettingsCtx } from './useSettingsController';

export function BackupRestoreCard({ ctx }: { ctx: SettingsCtx }) {
  const {
    backfillingDirectory,
    backupCounts,
    backupHealth,
    lang,
    onBackfillStudentDirectory,
    onDownloadFullBackup,
    onDownloadV2Backup,
    onRestoreFullBackup,
    pendingRestore,
    restoreAcknowledged,
    restoreResultMsg,
    restoringBackup,
    setActionError,
    setBackfillingDirectory,
    setPendingRestore,
    setRestoreAcknowledged,
    setRestoreResultMsg,
    setRestoringBackup,
  } = ctx;
  const bn = lang === 'bn';
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    setActionError(null);
    setRestoreResultMsg(null);
    try {
      const text = await file.text();
      const backup = parseFullWorkspaceBackup(text);
      setPendingRestore({ fileName: file.name, backup });
      setRestoreAcknowledged(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : bn ? 'ব্যাকআপ ফাইল পড়া যায়নি' : 'Invalid backup file'
      );
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || !onRestoreFullBackup || !restoreAcknowledged) return;
    setRestoringBackup(true);
    setActionError(null);
    try {
      await onRestoreFullBackup(pendingRestore.backup);
      setRestoreResultMsg(
        bn
          ? `ব্যাকআপ (${pendingRestore.fileName}) থেকে ডেটা পুনরুদ্ধার সম্পন্ন হয়েছে।`
          : `Restored data from ${pendingRestore.fileName}.`
      );
      setPendingRestore(null);
      setRestoreAcknowledged(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : bn ? 'রিস্টোর ব্যর্থ হয়েছে' : 'Restore failed'
      );
    } finally {
      setRestoringBackup(false);
    }
  };

  return (
    <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <Database className="h-5 w-5 text-[#092C44]" />
        <h2 className="text-base font-bold text-[#092C44]">
          {bn ? 'পূর্ণ ব্যাকআপ ও পুনরুদ্ধার' : 'Backup & Restore'}
        </h2>
      </div>

      {backupHealth && (
        <div
          className={`rounded-xl border p-3 text-xs space-y-0.5 ${
            backupHealth.isEmergencyDue
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <p className="font-semibold">
            {backupHealth.lastBackupAt
              ? bn
                ? `সর্বশেষ ব্যাকআপ: ${new Date(backupHealth.lastBackupAt).toLocaleDateString('bn-BD')}${
                    backupHealth.daysSinceBackup !== null
                      ? ` (গত ${formatNumber(backupHealth.daysSinceBackup, 'bn')} দিন আগে)`
                      : ''
                  }`
                : `Last backup: ${new Date(backupHealth.lastBackupAt).toLocaleDateString('en-GB')}${
                    backupHealth.daysSinceBackup !== null
                      ? ` (${backupHealth.daysSinceBackup} days ago)`
                      : ''
                  }`
              : bn
                ? 'এখনো কোনো ব্যাকআপ ডাউনলোড করা হয়নি — দ্রুত একটি ব্যাকআপ নিন।'
                : 'No backup downloaded yet.'}
          </p>
          {backupHealth.isEmergencyDue && (
            <p className="text-[11px] font-bold text-amber-800">
              {bn
                ? 'সতর্কতা: ৭ দিনের বেশি হয়েছে ব্যাকআপ নেওয়া হয়নি। নিচের বাটন থেকে নতুন ব্যাকআপ ডাউনলোড করুন।'
                : 'Reminder: Backup is overdue (7+ days). Download a fresh copy below.'}
            </p>
          )}
        </div>
      )}

      {backupCounts && (
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-2">
            <p className="text-slate-500">{bn ? 'শিক্ষার্থী' : 'Students'}</p>
            <p className="font-bold text-slate-900 tabular-nums">
              {formatNumber(backupCounts.students || 0, lang)}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-2">
            <p className="text-slate-500">{bn ? 'ফলাফল' : 'Results'}</p>
            <p className="font-bold text-slate-900 tabular-nums">
              {formatNumber(backupCounts.examResults || 0, lang)}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-2">
            <p className="text-slate-500">{bn ? 'ফি রসিদ' : 'Receipts'}</p>
            <p className="font-bold text-slate-900 tabular-nums">
              {formatNumber(backupCounts.feePayments || 0, lang)}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {onDownloadFullBackup && (
          <button
            type="button"
            onClick={onDownloadFullBackup}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#092C44] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0E3D5E] cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>{bn ? 'পূর্ণ ব্যাকআপ (.json)' : 'Download Full Backup'}</span>
          </button>
        )}

        {onDownloadV2Backup && (
          <button
            type="button"
            onClick={onDownloadV2Backup}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>{bn ? 'লগ ব্যাকআপ' : 'Logs Backup'}</span>
          </button>
        )}

        {onBackfillStudentDirectory && (
          <button
            type="button"
            disabled={backfillingDirectory}
            onClick={async () => {
              setBackfillingDirectory(true);
              try {
                await onBackfillStudentDirectory();
              } finally {
                setBackfillingDirectory(false);
              }
            }}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${backfillingDirectory ? 'animate-spin' : ''}`} />
            <span>{bn ? 'ডিরেক্টরি ও অভিভাবক সিঙ্ক' : 'Sync Directory'}</span>
          </button>
        )}
      </div>

      {onRestoreFullBackup && (
        <div className="pt-2 border-t border-slate-100 space-y-2.5">
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleFilePick(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{bn ? 'ব্যাকআপ ফাইল থেকে রিস্টোর' : 'Restore from JSON'}</span>
          </button>

          {pendingRestore && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2 text-xs">
              <p className="font-bold text-amber-950">
                {pendingRestore.fileName} — {pendingRestore.backup.students.length}{' '}
                {bn ? 'জন শিক্ষার্থী পাওয়া গেছে' : 'students found'}
              </p>
              <label className="flex items-start gap-2 text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={restoreAcknowledged}
                  onChange={(e) => setRestoreAcknowledged(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  {bn
                    ? 'আমি নিশ্চিত যে এই ব্যাকআপ ফাইল থেকে ডেটা পুনরুদ্ধার করতে চাই।'
                    : 'I confirm restoring records from this backup file.'}
                </span>
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!restoreAcknowledged || restoringBackup}
                  onClick={() => void handleConfirmRestore()}
                  className="min-h-[38px] rounded-lg bg-amber-700 px-3 py-1.5 font-bold text-white hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
                >
                  {restoringBackup
                    ? bn ? 'রিস্টোর হচ্ছে...' : 'Restoring...'
                    : bn ? 'রিস্টোর নিশ্চিত করুন' : 'Confirm Restore'}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingRestore(null)}
                  className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 cursor-pointer"
                >
                  {bn ? 'বাতিল' : 'Cancel'}
                </button>
              </div>
            </div>
          )}

          {restoreResultMsg && (
            <p className="text-xs font-semibold text-emerald-700">{restoreResultMsg}</p>
          )}
        </div>
      )}
    </section>
  );
}
