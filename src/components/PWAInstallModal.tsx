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
import { getAssetUrl } from '../lib/appVersion';
import { useBackLayer } from '../lib/backNavigation';
import { useOnlineStatus, usePWAInstall } from '../lib/usePWAInstall';
import type { LangMode } from '../types/madrasa';

interface PWAInstallButtonProps {
  lang: LangMode;
  compact?: boolean;
}

export function PWAInstallButton({ lang, compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [openGuide, setOpenGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useBackLayer(openGuide, 'pwa-install-guide-modal', () => setOpenGuide(false));

  if (isInstalled) {
    return null;
  }

  const rawOrigin =
    typeof window !== 'undefined' ? window.location.origin : '';
  // Include the app base path (e.g. /AN-NAHDA/ on GitHub Pages), not just
  // the origin, so copied/shared links open this app.
  const basePath = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  const appUrl = /ais-dev-/i.test(rawOrigin)
    ? 'https://ais-pre-5eu26d6nma2aolibuxjdea-542796225198.asia-southeast1.run.app'
    : rawOrigin
      ? `${rawOrigin}${basePath}`
      : 'https://mr09a.github.io/AN-NAHDA/';

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setOpenGuide(true);
  };

  const handleCopyLink = async () => {
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(appUrl);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = appUrl;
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
              ? 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা অফিস'
              : 'An-Nahda Global Model Madrasa Office',
          url: appUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyLink();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handlePrimaryClick()}
        className={`inline-flex items-center gap-1.5 font-semibold border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact
            ? 'px-2.5 py-1.5 text-xs text-[#092C44] bg-slate-50 hover:bg-slate-100'
            : 'px-3 py-1.5 text-xs text-[#092C44] bg-slate-50 hover:bg-slate-100'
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
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src={getAssetUrl('assets/aistudio/favicon_dab5621c.png')}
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

            <div className="p-5 space-y-4 text-xs text-slate-700">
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

              {/* Shareable App URL Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-[#092C44]" />
                  <span>
                    {lang === 'bn'
                      ? 'মোবাইলে খোলার সরাসরি লিংক:'
                      : 'Direct Mobile App Link:'}
                  </span>
                </p>
                <p className="font-mono-tabular text-xs text-slate-600 bg-white border border-slate-200 rounded px-2.5 py-1.5 break-all">
                  {appUrl}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>
                      {copiedUrl
                        ? lang === 'bn'
                          ? 'লিংক কপি হয়েছে'
                          : 'Copied'
                        : lang === 'bn'
                          ? 'লিংক কপি করুন'
                          : 'Copy Link'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareLink()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'হোয়াটসঅ্যাপে শেয়ার' : 'Share'}</span>
                  </button>
                  <a
                    href={appUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'নতুন ট্যাবে খুলুন' : 'Open Tab'}</span>
                  </a>
                </div>
              </div>

              {/* Android Instructions */}
              {!isIOS && (
                <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                  <p className="font-bold text-slate-900">
                    {lang === 'bn'
                      ? 'Android (অ্যান্ড্রয়েড) মোবাইলে ইনস্টল নিয়ম:'
                      : 'Android Chrome Installation:'}
                  </p>
                  <ol className="list-decimal list-inside space-y-1 text-slate-600 leading-relaxed">
                    <li>
                      {lang === 'bn'
                        ? 'উপরের লিংকটি Google Chrome ব্রাউজারে খুলুন।'
                        : 'Open the link above in Google Chrome.'}
                    </li>
                    <li>
                      {lang === 'bn'
                        ? 'ব্রাউজারের ডান দিকের উপরের ৩-ডট (⋮) মেনুতে ট্যাপ করুন।'
                        : 'Tap the 3-dot menu (⋮) in the top right corner.'}
                    </li>
                    <li>
                      {lang === 'bn'
                        ? '"Install app" বা "Add to Home screen" এ ক্লিক করে Install চাপুন।'
                        : 'Tap "Install app" or "Add to Home screen" and confirm.'}
                    </li>
                  </ol>
                </div>
              )}

              {/* iOS Instructions */}
              <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                <p className="font-bold text-slate-900">
                  {lang === 'bn'
                    ? 'iPhone / iPad (আইফোন Safari) ইনস্টল নিয়ম:'
                    : 'iPhone / iPad Safari Installation:'}
                </p>
                <ol className="list-decimal list-inside space-y-1 text-slate-600 leading-relaxed">
                  <li>
                    {lang === 'bn'
                      ? 'লিংকটি Safari ব্রাউজারে খুলুন এবং নিচের Share (↑) আইকনে ট্যাপ করুন।'
                      : 'Open in Safari and tap the Share (↑) button in the toolbar.'}
                  </li>
                  <li>
                    {lang === 'bn'
                      ? 'নিচে স্ক্রল করে "Add to Home Screen" সিলেক্ট করে Add দিন।'
                      : 'Scroll down and tap "Add to Home Screen", then tap Add.'}
                  </li>
                </ol>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setOpenGuide(false)}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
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
