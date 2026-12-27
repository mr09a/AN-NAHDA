// এই ফাইলটি অ্যাপ আপডেট যাচাই, PWA ইনস্টল ও অ্যান্ড্রয়েড APK গাইড কার্ড দেখায়।
import { Download, RefreshCw, Smartphone } from 'lucide-react';
import { PWAInstallButton } from '../PWAInstallModal';
import type { SettingsCtx } from './useSettingsController';

export function AppUpdateCard({ ctx }: { ctx: SettingsCtx }) {
  const {
    checkingUpdate,
    lang,
    liveWebUpdate,
    onApplyLiveWebUpdate,
    onCheckForUpdate,
    onNotify,
    onOpenAndroidGuide,
    releaseInfo,
  } = ctx;
  const bn = lang === 'bn';

  return (
    <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <Smartphone className="h-5 w-5 text-[#092C44]" />
        <h2 className="text-base font-bold text-[#092C44]">
          {bn ? 'মোবাইল অ্যাপ ও হালনাগাদ' : 'Mobile App & Updates'}
        </h2>
      </div>

      <div className="space-y-2 text-xs sm:text-sm text-slate-600">
        {liveWebUpdate?.hasNewerWebBuild && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900 flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">
              {bn
                ? `নতুন ওয়েব সংস্করণ (${liveWebUpdate.version}) প্রস্তুত আছে।`
                : `New web version (${liveWebUpdate.version}) is ready.`}
            </span>
            {onApplyLiveWebUpdate && (
              <button
                type="button"
                onClick={onApplyLiveWebUpdate}
                className="min-h-[38px] rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
              >
                {bn ? 'আপডেট করুন' : 'Apply Update'}
              </button>
            )}
          </div>
        )}

        {releaseInfo?.hasNewerBuild && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900 flex items-center gap-2">
            <Download className="h-4 w-4 shrink-0" />
            <span>
              {bn
                ? `নতুন Android APK সংস্করণ (${releaseInfo.version}) পাওয়া গেছে।`
                : `New Android APK version (${releaseInfo.version}) available.`}
            </span>
          </div>
        )}

        <p>
          {bn
            ? 'শিক্ষক ও অভিভাবকরা মোবাইল বা কম্পিউটারে অ্যাপটি ইনস্টল করে দ্রুত ব্যবহার করতে পারবেন।'
            : 'Install the portal on phone or desktop for quick access and offline resilience.'}
        </p>
      </div>

      <div className="flex flex-wrap gap-2.5">
        {onCheckForUpdate && (
          <button
            type="button"
            onClick={onCheckForUpdate}
            disabled={checkingUpdate}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${checkingUpdate ? 'animate-spin' : ''}`} />
            <span>{bn ? 'আপডেট যাচাই করুন' : 'Check Updates'}</span>
          </button>
        )}

        {onOpenAndroidGuide && (
          <button
            type="button"
            onClick={onOpenAndroidGuide}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#092C44] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0E3D5E] cursor-pointer"
          >
            <Smartphone className="h-4 w-4" />
            <span>{bn ? 'Android APK গাইড' : 'Android APK Guide'}</span>
          </button>
        )}

        <PWAInstallButton lang={lang} onNotify={onNotify} />
      </div>
    </section>
  );
}
