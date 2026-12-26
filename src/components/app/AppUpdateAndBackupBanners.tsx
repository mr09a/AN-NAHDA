// এই ফাইলটি অ্যাপ আপডেট (Web/APK) ও জরুরি ডেটা ব্যাকআপ সতর্কতা ব্যানার দেখায়।
import { AlertTriangle, CheckCircle2, Database, Download, RefreshCw, X } from 'lucide-react';
import type { AppCtx } from '../../hooks/useAppController';
import { OFFICIAL_APK_DOWNLOAD_URL, isNativeAndroidApp, triggerOfficialApkDownload } from '../../lib/appVersion';
import { formatNumber } from '../../lib/i18n';

export function AppUpdateAndBackupBanners({ app }: { app: AppCtx }) {
  const {
    activeStudents,
    backupHealth,
    canAdmin,
    dataLoading,
    dismissedUpdateTag,
    dismissedWebEpoch,
    emergencyBackupDismissed,
    handleApplyLiveWebUpdate,
    handleDownloadFullBackup,
    lang,
    liveWebUpdate,
    navigateTo,
    postUpdatedVersion,
    releaseInfo,
    setDismissedUpdateTag,
    setDismissedWebEpoch,
    setEmergencyBackupDismissed,
    setPostUpdatedVersion,
    showToast,
  } = app;

  return (
    <>
      {postUpdatedVersion && (
        <div className="no-print mb-4 bg-emerald-50 border border-[#136F46]/40 rounded-xl px-4 py-3 flex items-center justify-between gap-3 animate-crest-fade-up">
          <div className="flex items-center gap-2.5 text-xs text-emerald-950">
            <CheckCircle2 className="w-4 h-4 text-[#136F46] shrink-0" />
            <p className="font-semibold">
              {lang === 'bn'
                ? `সফলভাবে নতুন ওয়েব সংস্করণে (Web v${postUpdatedVersion}) আপডেট সম্পন্ন হয়েছে — সকল ডেটা সুরক্ষিত আছে।`
                : `Successfully updated to Web version v${postUpdatedVersion} — all your data is intact.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPostUpdatedVersion(null)}
            className="p-1 text-emerald-700 hover:bg-emerald-100 rounded-lg cursor-pointer shrink-0"
            aria-label="Dismiss update confirmation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {liveWebUpdate?.hasNewerWebBuild &&
        dismissedWebEpoch !== liveWebUpdate.buildEpoch &&
        !(isNativeAndroidApp() && releaseInfo?.hasNewerBuild) && (
        <div className="no-print mb-4 bg-emerald-50 border border-[#136F46]/30 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-900">
            <p className="font-bold text-[#136F46]">
              {lang === 'bn'
                ? `নতুন ওয়েব আপডেট (Web v${liveWebUpdate.version}) পাওয়া গেছে!`
                : `New Live GitHub Update (v${liveWebUpdate.version}) is available!`}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              {lang === 'bn'
                ? 'কোনো প্যাকেজ কনফ্লিক্ট বা আলাদা APK ইনস্টল ছাড়াই সরাসরি নতুন ফিচার চালু করতে রিফ্রেশ করুন।'
                : 'Tap below to apply the latest update immediately without reinstalling any APK.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleApplyLiveWebUpdate()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'অটো-সিঙ্ক ও আপডেট করুন' : 'Sync & Update Now'}</span>
            </button>
            <button
              type="button"
              onClick={() => setDismissedWebEpoch(liveWebUpdate.buildEpoch)}
              className="p-1.5 text-slate-500 hover:bg-emerald-100 rounded-lg cursor-pointer"
              aria-label="Dismiss web update"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {isNativeAndroidApp() &&
        releaseInfo?.hasNewerBuild &&
        dismissedUpdateTag !== releaseInfo.tagName && (
        <div className="no-print mb-4 bg-white border border-[#092C44]/20 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs" role="status">
          <div className="text-xs text-slate-900">
            <p className="font-bold text-[#092C44]">
              {lang === 'bn'
                ? `Android অ্যাপের নতুন আপডেট (APK v${releaseInfo.version}) এসেছে!`
                : `A new Android app update (APK v${releaseInfo.version}) is available!`}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              {lang === 'bn'
                ? 'বাটনে চাপ দিয়ে নতুন APK ডাউনলোড করে ইনস্টল করুন। আগের অ্যাপ মুছতে হবে না, তথ্য ঠিক থাকবে।'
                : 'Tap the button to download and install the new APK over this app. Your data stays intact.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={OFFICIAL_APK_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.preventDefault();
                void triggerOfficialApkDownload(lang, showToast);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'আপডেট ডাউনলোড করুন' : 'Download update'}</span>
            </a>
            <button
              type="button"
              onClick={() => setDismissedUpdateTag(releaseInfo.tagName)}
              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              aria-label="Dismiss update banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {backupHealth.isEmergencyDue &&
        !emergencyBackupDismissed &&
        !dataLoading &&
        canAdmin && (
        <div className="no-print mb-4 bg-red-50 border border-red-300 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-red-950">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-red-900">
                {lang === 'bn'
                  ? 'জরুরি ব্যাকআপ সতর্কতা (Emergency Data Backup)'
                  : 'Emergency Data Backup Alert'}
              </p>
              <p className="text-xs text-red-800 mt-0.5">
                {backupHealth.lastBackupAt === null
                  ? lang === 'bn'
                    ? `আপনার মাদ্রাসার ${formatNumber(activeStudents.length, 'bn')} জন শিক্ষার্থীর তথ্য ও বেতন রসিদের কোনো পূর্ণ ব্যাকআপ এখনো নেওয়া হয়নি। এখনই ১ ক্লিকে নিরাপদ কপি ডাউনলোড করুন।`
                    : `No full backup has been downloaded yet for your ${activeStudents.length} students. Save a backup copy now.`
                  : lang === 'bn'
                    ? `সর্বশেষ পূর্ণ ডেটা ব্যাকআপ নেওয়া হয়েছিল ${formatNumber(backupHealth.daysSinceBackup ?? 7, 'bn')} দিন আগে! ডেটা সুরক্ষায় এখনই নতুন ব্যাকআপ ডাউনলোড করে রাখুন।`
                    : `Last full backup was ${backupHealth.daysSinceBackup ?? 7} days ago. Download a fresh backup now.`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleDownloadFullBackup()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-red-700 rounded-lg hover:bg-red-800 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'এখনই সম্পূর্ণ ব্যাকআপ নিন' : 'Backup Now (.json)'}</span>
            </button>
            {canAdmin && (
              <button
                type="button"
                onClick={() => navigateTo('settings', { settingsSec: 'general' })}
                className="px-3 py-2 text-xs font-semibold text-red-900 bg-white border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
              >
                {lang === 'bn' ? 'রিস্টোর' : 'Restore'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.setItem(
                    'annahda_backup_banner_dismissed_until',
                    String(Date.now() + 7 * 24 * 60 * 60 * 1000)
                  );
                } catch {
                  // ignore storage restrictions
                }
                setEmergencyBackupDismissed(true);
              }}
              className="p-1.5 text-red-500 hover:bg-red-100 rounded-lg cursor-pointer"
              aria-label="Dismiss backup alert"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
