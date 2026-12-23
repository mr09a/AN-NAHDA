import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import { getAssetUrl, openExternalLink, triggerOfficialApkDownload } from '../lib/appVersion';
import {
  OFFICIAL_APK_DOWNLOAD_URL,
  buildAppShareMessage,
  getOfficialReleasePageUrl,
  getOfficialWebAppUrl,
} from '../lib/v2/appShareGuide';
import { useBackLayer } from '../lib/backNavigation';
import { useOnlineStatus, usePWAInstall } from '../lib/usePWAInstall';
import type { LangMode } from '../types/madrasa';

interface PWAInstallButtonProps {
  lang: LangMode;
  compact?: boolean;
  darkSurface?: boolean;
  onNotify?: (msg: string) => void;
}

export function PWAInstallButton({
  lang,
  compact = false,
  darkSurface = false,
  onNotify,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [openGuide, setOpenGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  useBackLayer(openGuide, 'pwa-install-guide-modal', () => setOpenGuide(false));

  if (isInstalled) {
    return null;
  }

  // Always share the official direct APK release link and web app link,
  // never a GitHub repository root or preview origin.
  const appUrl = getOfficialWebAppUrl();
  const apkUrl = OFFICIAL_APK_DOWNLOAD_URL;
  const releasePageUrl = getOfficialReleasePageUrl();
  const shareMessage = buildAppShareMessage({ lang, appUrl, apkUrl });
  const shareWhatsAppUrl = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setOpenGuide(true);
  };

  const handleCopyText = async (text: string) => {
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    }
  };

  const handleShareLink = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title:
            lang === 'bn'
              ? 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা অ্যাপ'
              : 'An-Nahda Global Model Madrasa App',
          text: shareMessage,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyText(shareMessage);
  };

  const handleDirectApkDownload = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const startingText = lang === 'bn' ? 'ডাউনলোড শুরু হচ্ছে…' : 'Starting download…';
    setDownloadNotice(startingText);
    await triggerOfficialApkDownload(lang, (msg) => {
      setDownloadNotice(msg);
      onNotify?.(msg);
    });
    window.setTimeout(() => {
      setDownloadNotice((prev) => (prev === startingText ? null : prev));
    }, 6000);
  };

  const handleExternalOpen = (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    e.preventDefault();
    void openExternalLink(url);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handlePrimaryClick()}
        className={`inline-flex items-center gap-1.5 font-semibold border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          darkSurface
            ? 'text-slate-100 bg-white/10 border-white/20 hover:bg-white/20'
            : 'text-[#092C44] bg-slate-50 border-slate-200 hover:bg-slate-100'
        } ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-1.5 text-xs'
        }`}
        title={
          lang === 'bn'
            ? 'মোবাইল বা কম্পিউটারে অ্যাপ হিসেবে ইনস্টল করুন'
            : 'Download / Install App on Mobile'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>
          {lang === 'bn' ? 'অ্যাপ ইনস্টল' : 'Install App'}
        </span>
      </button>

      {openGuide && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-2.5 sm:p-4 pt-safe pb-safe overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md max-h-[calc(100dvh-1.25rem)] sm:max-h-[90dvh] flex flex-col overflow-hidden shadow-xl my-auto">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 bg-white">
              <div className="flex items-center gap-2.5">
                <img
                  src={getAssetUrl('assets/madrasa-logo.png')}
                  alt="An-Nahda Logo"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 object-contain"
                />
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    {lang === 'bn'
                      ? 'যেকোনো মোবাইলে অ্যাপ ইনস্টল ও ব্যবহার'
                      : 'Install & Run on Any Mobile Phone'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {lang === 'bn'
                      ? 'প্লে স্টোর ছাড়াই সরাসরি হোমস্ক্রিনে অ্যাপ আইকন সেভ করুন'
                      : 'Add directly to Android or iPhone Home Screen'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenGuide(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 text-xs text-slate-700 overflow-y-auto flex-1">
              {isInstallable && (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {lang === 'bn'
                      ? 'এখনই ১-ক্লিকে অ্যাপ ইনস্টল করুন'
                      : 'Install App Now (1-Click)'}
                  </span>
                </button>
              )}

              {/* Primary 1-Click Direct APK Download */}
              <div className="space-y-2">
                <a
                  href={apkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => void handleDirectApkDownload(e)}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'Android APK সরাসরি ডাউনলোড'
                      : 'Direct Download Android APK'}
                  </span>
                </a>
                {downloadNotice && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-900"
                  >
                    {downloadNotice}
                  </div>
                )}
              </div>

              {/* Shareable Guide & Links Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2.5">
                <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-[#092C44] shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'ডাউনলোড ও ওয়েব লিংক শেয়ার করুন:'
                      : 'Share Direct Download & Web Link:'}
                  </span>
                </p>
                <p className="font-mono-tabular text-xs text-slate-600 bg-white border border-slate-200 rounded px-2.5 py-1.5 break-all">
                  {apkUrl}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyText(shareMessage)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copiedUrl ? <Check className="w-3.5 h-3.5 text-[#136F46]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>
                      {copiedUrl
                        ? lang === 'bn'
                          ? 'পূর্ণ গাইড কপি হয়েছে'
                          : 'Guide Copied'
                        : lang === 'bn'
                          ? 'পূর্ণ গাইড কপি'
                          : 'Copy Full Guide'}
                    </span>
                  </button>
                  <a
                    href={shareWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => handleExternalOpen(e, shareWhatsAppUrl)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#136F46] bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'WhatsApp-এ শেয়ার' : 'WhatsApp'}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleShareLink()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>{lang === 'bn' ? 'অন্য অ্যাপে শেয়ার' : 'Share'}</span>
                  </button>
                  <a
                    href={releasePageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => handleExternalOpen(e, releasePageUrl)}
                    className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'রিলিজ নোট' : 'Release Notes'}</span>
                  </a>
                </div>
              </div>

              {/* Login summary */}
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3 space-y-1 text-slate-800 leading-relaxed">
                <p className="font-bold text-slate-900">
                  {lang === 'bn' ? 'সহজ লগইন নিয়ম:' : 'Simple Sign-In Guide:'}
                </p>
                <p>
                  {lang === 'bn'
                    ? '• শিক্ষক/স্টাফ: অফিস থেকে দেওয়া ইমেইল ও পাসওয়ার্ড (অথবা Google) দিয়ে ঢুকুন।'
                    : '• Staff/Teachers: sign in with provided email & password (or Google).'}
                </p>
                <p>
                  {lang === 'bn'
                    ? '• অভিভাবক: কোনো পাসওয়ার্ড লাগবে না — মোবাইল নম্বর ও সন্তানের রোল নম্বর দিন।'
                    : '• Guardians: no password needed — enter mobile number + child’s roll.'}
                </p>
              </div>

              {/* Android Instructions */}
              {!isIOS && (
                <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                  <p className="font-bold text-slate-900">
                    {lang === 'bn'
                      ? 'Android (.APK) ইনস্টল ও সমস্যা সমাধান:'
                      : 'Android (.APK) Install & Help:'}
                  </p>
                  <ol className="list-decimal list-inside space-y-1 text-slate-600 leading-relaxed">
                    <li>
                      {lang === 'bn'
                        ? 'উপরের সবুজ "Android APK সরাসরি ডাউনলোড" বাটনে চাপ দিয়ে ফাইলটি নামান।'
                        : 'Tap the green direct download button above to download the APK.'}
                    </li>
                    <li>
                      {lang === 'bn'
                        ? 'Downloads ফোল্ডার থেকে ফাইলটি খুলে প্রয়োজন হলে "Install unknown apps" চালু করে Install দিন।'
                        : 'Open it from Downloads, allow "Install unknown apps" if asked, and tap Install.'}
                    </li>
                    <li>
                      {lang === 'bn'
                        ? 'ইনস্টল না হলে Chrome ব্রাউজারে খুলে আবার ডাউনলোড করুন এবং ফোনে খালি জায়গা দেখুন।'
                        : 'If blocked, retry in Google Chrome and check available storage space.'}
                    </li>
                  </ol>
                </div>
              )}

              {/* iOS Instructions */}
              <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                <p className="font-bold text-slate-900">
                  {lang === 'bn'
                    ? 'iPhone / কম্পিউটার (বিকল্প ওয়েব লিংক):'
                    : 'iPhone / Desktop (Web App Link):'}
                </p>
                <p className="font-mono-tabular text-xs text-slate-600 break-all">{appUrl}</p>
                <ol className="list-decimal list-inside space-y-1 text-slate-600 leading-relaxed">
                  <li>
                    {lang === 'bn'
                      ? 'Safari/Chrome-এ খুলে Share (↑) → "Add to Home Screen" সিলেক্ট করে Add দিন।'
                      : 'Open in Safari/Chrome, tap Share (↑), and choose "Add to Home Screen".'}
                  </li>
                </ol>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0 pb-safe">
              <button
                type="button"
                onClick={() => setOpenGuide(false)}
                className="min-h-[42px] px-5 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
              >
                {lang === 'bn' ? 'বুঝেছি' : 'Got it'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator({ lang }: { lang: LangMode }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-16 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg">
      <span>
        {lang === 'bn'
          ? 'অফলাইন মোড — সংরক্ষিত তথ্য দেখানো হচ্ছে'
          : 'Offline Mode — Showing cached data'}
      </span>
    </div>
  );
}
