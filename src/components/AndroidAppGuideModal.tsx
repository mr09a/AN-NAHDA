import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FolderArchive,
  Globe,
  Smartphone,
  X,
} from 'lucide-react';
import { generateAndroidApkProjectZip } from '../lib/androidApkProjectZip';
import { usePWAInstall } from '../lib/usePWAInstall';
import type { LangMode } from '../types/madrasa';

interface AndroidAppGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: LangMode;
}

const SHARED_PREVIEW_URL =
  'https://ais-pre-5eu26d6nma2aolibuxjdea-542796225198.asia-southeast1.run.app';

function isAuthGatedAiStudioUrl(url: string): boolean {
  return /ais-(dev|pre)-/i.test(url);
}

export function AndroidAppGuideModal({
  isOpen,
  onClose,
  lang,
}: AndroidAppGuideModalProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : SHARED_PREVIEW_URL;
  const isAiStudioPreview = isAuthGatedAiStudioUrl(currentOrigin);
  const recommendedAppUrl = isAiStudioPreview ? SHARED_PREVIEW_URL : currentOrigin;

  const [copied, setCopied] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [apkProjectUrl, setApkProjectUrl] = useState(recommendedAppUrl);
  const [publicDeployUrl, setPublicDeployUrl] = useState(
    isAiStudioPreview ? '' : currentOrigin
  );
  const [pwabuilderWarning, setPwabuilderWarning] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(recommendedAppUrl);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = recommendedAppUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadApkProject = async () => {
    const target = (apkProjectUrl || recommendedAppUrl).trim();
    if (!target.startsWith('http')) return;
    setDownloadingZip(true);
    try {
      const zipBlob = await generateAndroidApkProjectZip(target);
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'annahda-android-apk-project.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleOpenPwaBuilder = () => {
    const trimmed = publicDeployUrl.trim();
    if (!trimmed || !trimmed.startsWith('https://')) {
      setPwabuilderWarning(
        lang === 'bn'
          ? 'অনুগ্রহ করে একটি পাবলিক https:// লিংক দিন (যেমন Firebase Hosting বা Vercel লিংক)।'
          : 'Please enter a valid public https:// URL (e.g. Firebase Hosting or Vercel).'
      );
      return;
    }
    if (isAuthGatedAiStudioUrl(trimmed)) {
      setPwabuilderWarning(
        lang === 'bn'
          ? 'ais-dev বা ais-pre লিংক লগইন-সুরক্ষিত থাকায় PWABuilder এগুলো স্ক্যান করতে পারে না। পাবলিক লিংক দিন অথবা ওপরের ১ ও ২ নম্বর উপায় ব্যবহার করুন।'
          : 'ais-dev / ais-pre URLs are behind login auth, so PWABuilder cannot scan them. Use a public hosting URL or Options 1 & 2 above.'
      );
      return;
    }
    setPwabuilderWarning(null);
    window.open(
      `https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(trimmed)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl my-6 overflow-hidden shadow-2xl">
        <div className="px-5 sm:px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Smartphone className="w-6 h-6 shrink-0 text-amber-400" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold truncate">
                {lang === 'bn'
                  ? 'ফ্রি মোবাইল অ্যাপ ও APK ডাউনলোড গাইড'
                  : 'Free Mobile App & APK Setup'}
              </h2>
              <p className="text-xs text-slate-300 truncate">
                {lang === 'bn'
                  ? 'ক্রোম ব্রাউজার ছাড়াই ফুলস্ক্রিন ও অনলাইন Firebase সিঙ্ক'
                  : 'Fullscreen app without browser bar, synced live online'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[78vh] overflow-y-auto text-xs sm:text-sm text-slate-700 leading-relaxed">
          {isAiStudioPreview && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  {lang === 'bn'
                    ? 'কেন PWABuilder-এ "Missing Name" দেখিয়েছিল?'
                    : 'Why PWABuilder showed "Missing Name"?'}
                </p>
                <p className="mt-1 text-amber-900 leading-relaxed">
                  {lang === 'bn'
                    ? 'AI Studio-এর প্রিভিউ লিংক (ais-dev / ais-pre) লগইন প্রোটেকশনের ভেতর থাকে, তাই PWABuilder-এর মতো বাইরের ওয়েবসাইট এটি স্ক্যান করতে পারে না। নিচের ১ বা ২ নম্বর উপায়ে ১০০% ফ্রিতে ক্রোম-ছাড়া আসল অ্যাপ বা APK পাবেন:'
                    : 'AI Studio preview URLs are behind login protection, blocking external scrapers like PWABuilder. Use Option 1 or 2 below for a 100% free standalone app or APK:'}
                </p>
              </div>
            </div>
          )}

          {/* Option 1: Direct Standalone WebAPK (Works immediately, 100% Free, Zero Chrome UI) */}
          <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-4 space-y-3">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-bold text-slate-900 text-sm">
                  {lang === 'bn'
                    ? '১. এখনই ফোনে Chrome-ছাড়া আসল অ্যাপ ইনস্টল (১০০% ফ্রি)'
                    : '1. Instant Standalone App Install (100% Free, No Chrome UI)'}
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  {lang === 'bn'
                    ? 'AI Studio-এর ভেতর থেকে ইনস্টল হয় না—নিচের বাটনে চাপ দিয়ে সরাসরি Chrome-এ ওপেন করে মেনু (⋮) থেকে "Install app" চাপলেই ফোনে আসল অ্যাপের মতো ইনস্টল হয়ে যাবে (কোনো Chrome বার থাকবে না)।'
                    : 'Open outside the AI Studio preview in Chrome and tap ⋮ → "Install app" to create a real standalone app with zero Chrome bars.'}
                </p>
              </div>
            </div>

            <div className="bg-white border border-emerald-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
              <span className="font-mono-tabular text-[11px] text-slate-600 truncate">
                {recommendedAppUrl}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0B2545] bg-slate-100 rounded-md hover:bg-slate-200 shrink-0 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>
                  {copied
                    ? lang === 'bn'
                      ? 'কপি হয়েছে'
                      : 'Copied'
                    : lang === 'bn'
                      ? 'কপি'
                      : 'Copy'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {isInstallable && !isInstalled ? (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {lang === 'bn' ? '১-ক্লিকে ইনস্টল করুন' : 'Install App (1-Click)'}
                  </span>
                </button>
              ) : (
                <a
                  href={recommendedAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866]"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>
                    {lang === 'bn'
                      ? 'Chrome-এ ওপেন করে ইনস্টল করুন'
                      : 'Open in Chrome to Install'}
                  </span>
                </a>
              )}

              <div className="bg-white border border-emerald-200 rounded-lg px-3 py-2 text-[11px] text-slate-700 flex items-center">
                {isIOS
                  ? lang === 'bn'
                    ? 'Safari → Share (↑) → Add to Home Screen'
                    : 'Safari → Share (↑) → Add to Home Screen'
                  : lang === 'bn'
                    ? 'Chrome-এ খুলে ডান কোণায় ⋮ → Install app চাপুন'
                    : 'In Chrome tap ⋮ (top right) → Install app'}
              </div>
            </div>
          </div>

          {/* Option 2: Real Downloadable Free Android APK Project (.zip) with GitHub Actions Cloud Builder */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <FolderArchive className="w-5 h-5 text-[#0B2545] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900 text-sm">
                  {lang === 'bn'
                    ? '২. সম্পূর্ণ ফ্রি .APK প্রজেক্ট প্যাকেজ ডাউনলোড (.zip)'
                    : '2. Free Downloadable Android APK Project (.zip)'}
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  {lang === 'bn'
                    ? 'এতে মাদ্রাসার লোগোসহ সম্পূর্ণ Android অ্যাপের কোড ও ফ্রি GitHub ক্লাউড বিল্ডার দেওয়া আছে। প্লে স্টোর বা কোনো টাকা ছাড়াই ফ্রি GitHub-এ আপলোড করলে ২ মিনিটে সরাসরি .apk ফাইল ডাউনলোড করতে পারবেন।'
                    : 'Includes complete Android WebView source, Madrasa icon, and a free GitHub Actions cloud workflow that compiles a downloadable app-debug.apk in 2 minutes.'}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {lang === 'bn'
                  ? 'অ্যাপের ভেতর যে লাইভ লিংক চলবে:'
                  : 'Live App URL embedded in APK:'}
              </label>
              <input
                type="url"
                value={apkProjectUrl}
                onChange={(e) => setApkProjectUrl(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B2545]"
              />
            </div>

            <button
              type="button"
              disabled={downloadingZip}
              onClick={() => void handleDownloadApkProject()}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>
                {downloadingZip
                  ? lang === 'bn'
                    ? 'প্যাকেজ তৈরি হচ্ছে...'
                    : 'Generating ZIP...'
                  : lang === 'bn'
                    ? 'ফ্রি Android APK বিল্ডার (.zip) ডাউনলোড করুন'
                    : 'Download Free Android APK Project (.zip)'}
              </span>
            </button>

            <ol className="list-decimal list-inside text-[11px] text-slate-600 space-y-1 pt-0.5">
              <li>
                {lang === 'bn'
                  ? 'ডাউনলোড করা ZIP ফাইলটি আনজিপ করে আপনার ফ্রি GitHub (github.com) অ্যাকাউন্টের একটি রিপোজিটরিতে আপলোড করুন।'
                  : 'Unzip and upload all files to a free repository on GitHub (github.com).'}
              </li>
              <li>
                {lang === 'bn'
                  ? 'GitHub-এর "Actions" ট্যাবে গিয়ে ২ মিনিট অপেক্ষা করলেই সরাসরি "An-Nahda-Madrasa-APK" নামে .apk ডাউনলোড বাটন চলে আসবে।'
                  : 'Open the "Actions" tab on GitHub and download the compiled .apk artifact in ~2 minutes.'}
              </li>
            </ol>
          </div>

          {/* Option 3: Public Domain PWABuilder (Only works on public deployed URLs, not ais-dev/ais-pre) */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
            <p className="font-bold text-slate-900 text-xs flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#0B2545]" />
              <span>
                {lang === 'bn'
                  ? '৩. পাবলিক ডোমেইনে Deploy করলে ১-ক্লিকে PWABuilder .APK:'
                  : '3. 1-Click PWABuilder .APK (For Public Deployed URLs):'}
              </span>
            </p>
            <p className="text-[11px] text-slate-600">
              {lang === 'bn'
                ? 'আপনি যদি অ্যাপটি Firebase Hosting / Vercel / Netlify-তে পাবলিকলি Deploy করেন, তবে সেই পাবলিক https:// লিংক নিচে দিয়ে ১ ক্লিকে PWABuilder থেকে APK বানাতে পারবেন:'
                : 'If you deploy this app publicly to Firebase Hosting, Vercel, or Netlify, paste that public https:// URL below:'}
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={publicDeployUrl}
                onChange={(e) => {
                  setPublicDeployUrl(e.target.value);
                  setPwabuilderWarning(null);
                }}
                placeholder="https://your-public-madrasa.web.app"
                className="flex-1 px-3 py-2 text-xs font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B2545]"
              />
              <button
                type="button"
                onClick={handleOpenPwaBuilder}
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B2545] bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 whitespace-nowrap cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'PWABuilder খুলুন' : 'Open PWABuilder'}</span>
              </button>
            </div>
            {pwabuilderWarning && (
              <p className="text-[11px] text-red-600 font-medium">{pwabuilderWarning}</p>
            )}
          </div>
        </div>

        <div className="px-5 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] transition-colors cursor-pointer"
          >
            {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
