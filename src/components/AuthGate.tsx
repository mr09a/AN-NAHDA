import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  FileCheck2,
  LogIn,
  Users,
} from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import { UI_TEXT } from '../lib/i18n';
import type { LangMode } from '../types/madrasa';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallModal';

interface AuthGateProps {
  lang: LangMode;
  onToggleLang: () => void;
}

function detectRestrictedWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|WhatsApp|Messenger|Line\/|musical_ly|BytedanceWebview|;\s*wv\)/i.test(
    ua
  );
}

function formatAuthError(err: unknown, lang: LangMode): { message: string; showBrowserHint: boolean } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('popup-blocked') || raw.includes('operation-not-supported-in-this-environment')) {
    return {
      message:
        lang === 'bn'
          ? 'মোবাইল ব্রাউজার লগইন পপ-আপ ব্লক করেছে অথবা ইন-অ্যাপ ব্রাউজার থেকে খোলা হয়েছে। নিচের "লিংক কপি করুন" বাটনে চাপ দিয়ে সরাসরি Google Chrome (Android) বা Safari (iPhone)-এ খুলুন।'
          : 'Sign-in popup was blocked or opened in an in-app browser. Copy the link below and open directly in Google Chrome or Safari.',
      showBrowserHint: true,
    };
  }
  if (raw.includes('popup-closed-by-user') || raw.includes('cancelled-popup-request')) {
    return {
      message:
        lang === 'bn'
          ? 'লগইন উইন্ডো সম্পূর্ণ হওয়ার আগেই বন্ধ হয়েছে। প্রবেশ করতে আবার বাটনে চাপ দিন।'
          : 'Sign-in window closed before completing. Please tap Sign In again.',
      showBrowserHint: false,
    };
  }
  if (raw.includes('unauthorized-domain')) {
    return {
      message:
        lang === 'bn'
          ? 'এই ডোমেইন থেকে Google লগইন অনুমোদিত নয়। অনুগ্রহ করে মূল অ্যাপ লিংক থেকে চেষ্টা করুন।'
          : 'This domain is not authorized for Google Sign-In. Please open the official app URL.',
      showBrowserHint: true,
    };
  }
  if (raw.includes('network-request-failed')) {
    return {
      message:
        lang === 'bn'
          ? 'ইন্টারনেট সংযোগ পাওয়া যায়নি। মোবাইল ডাটা বা Wi-Fi চালু করে আবার চেষ্টা করুন।'
          : 'Network error. Please check your internet connection and retry.',
      showBrowserHint: false,
    };
  }
  return {
    message: lang === 'bn' ? `লগইন সম্পন্ন হয়নি: ${raw}` : `Could not sign in: ${raw}`,
    showBrowserHint: false,
  };
}

export function AuthGate({ lang, onToggleLang }: AuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showBrowserHint, setShowBrowserHint] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const t = UI_TEXT[lang];
  const isInAppWebView = useMemo(() => detectRestrictedWebView(), []);

  const handleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const formatted = formatAuthError(err, lang);
      setErrorMsg(formatted.message);
      if (formatted.showBrowserHint) setShowBrowserHint(true);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyAppUrl = async () => {
    const url = typeof window !== 'undefined' ? window.location.origin : '';
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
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
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-slate-50 flex flex-col">
      <header className="w-full border-b border-slate-200 bg-white pt-safe">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/aistudio/favicon_dab5621c.png"
              alt="An-Nahda Global Model Madrasa Logo"
              referrerPolicy="no-referrer"
              className="w-10 h-10 object-contain shrink-0"
            />
            <div className="min-w-0">
              <span className="block font-display font-bold text-[#0B2545] text-sm sm:text-lg truncate">
                {t.signInTitle}
              </span>
              <span className="hidden sm:block text-[11px] text-slate-500 truncate">
                An-Nahda Global Model Madrasa · {t.appTagline}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton lang={lang} compact />
            <button
              type="button"
              onClick={onToggleLang}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'bn' ? 'English' : 'বাংলা'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-200">
            <div>
              <p className="text-xs font-semibold text-[#0B2545] mb-2">
                {t.appTagline} · {lang === 'bn' ? 'প্লে থেকে দাখিল ১০ম শ্রেণি' : 'Play to Dakhil 10'}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-snug mb-3">
                {t.signInTitle}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-7">
                {t.signInSubtitle}
              </p>

              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <Users className="w-5 h-5 text-[#0B2545] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {lang === 'bn'
                        ? 'মোট শিক্ষার্থী, পূর্ববর্তী ও ধারাবাহিক নতুন ভর্তি রোল'
                        : 'Total Students, Previous Roster & Sequential Roll Numbers'}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      {lang === 'bn'
                        ? 'পূর্ববর্তী ২০ জন শিক্ষার্থী থাকলে নতুন ভর্তি স্বয়ংক্রিয়ভাবে রোল ২১ থেকে শুরু হবে এবং ভর্তির লক্ষ্যমাত্রার হিসাব থাকবে।'
                        : 'If 20 previous students exist, new admissions automatically begin at Roll 21 alongside class admission targets.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <FileCheck2 className="w-5 h-5 text-[#0B2545] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {lang === 'bn'
                        ? 'অভিভাবকের সম্পর্ক, মোবাইল, ঠিকানা ও ডকুমেন্ট ট্র্যাকার'
                        : 'Guardian Details, Address & Missing Document Tracker'}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      {lang === 'bn'
                        ? 'প্রতিটি শিক্ষার্থীর অভিভাবকের মোবাইল নম্বর, সম্পর্ক ও পূর্ণ ঠিকানাসহ কে কোন ডকুমেন্ট দেয়নি তা ১ ক্লিকেই দেখুন।'
                        : 'Store guardian relation, phone, and address, and find missing Birth Certificates, Photos, NIDs, or TC instantly.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <CalendarDays className="w-5 h-5 text-[#0B2545] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {lang === 'bn'
                        ? '২৪ ঘণ্টা ইংরেজি-আরবি ক্যালেন্ডার ও ২০২৬ বোর্ড রেজাল্ট'
                        : '24h Gregorian-Hijri Register & 2026 Board Exam Results'}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      {lang === 'bn'
                        ? 'প্রতিদিনকার ভর্তি ও ডকুমেন্ট হিসাব তারিখ অনুযায়ী সংরক্ষণ এবং আলিয়া মাদ্রাসা বোর্ড ভিত্তিক মার্কশিট প্রিন্ট।'
                        : 'Date-wise daily activity logs in Gregorian & Hijri dates plus BMEB-aligned GPA and marksheets.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 p-6 sm:p-10 bg-slate-50/80 flex flex-col items-center justify-center text-center">
            <img
              src="/assets/aistudio/favicon_dab5621c.png"
              alt="Madrasa Emblem"
              referrerPolicy="no-referrer"
              className="w-24 h-24 object-contain mb-4"
            />
            <p className="font-display text-sm font-bold text-[#0B2545]">
              {t.signInTitle}
            </p>
            <h2 className="text-base font-semibold text-slate-900 mt-1 mb-2">
              {lang === 'bn' ? 'অফিস প্যানেলে প্রবেশ করুন' : 'Access Office Dashboard'}
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed mb-5 max-w-xs">
              {t.signInHelp}
            </p>

            {(isInAppWebView || showBrowserHint) && (
              <div className="w-full text-left text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4 space-y-2 leading-relaxed">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    {lang === 'bn'
                      ? 'মেসেঞ্জার, হোয়াটসঅ্যাপ বা ইন-অ্যাপ ব্রাউজার থেকে Google লগইন ব্লক হতে পারে।'
                      : 'Google Sign-In may be blocked inside Messenger/WhatsApp/in-app browsers.'}
                  </span>
                </div>
                <p className="text-[11px] text-amber-800">
                  {lang === 'bn'
                    ? 'সমাধান: লিংকটি কপি করে সরাসরি Google Chrome (Android) বা Safari (iPhone)-এ খুলুন।'
                    : 'Fix: Copy the link and open directly in Google Chrome or Safari.'}
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyAppUrl()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B2545] bg-white border border-amber-300 rounded-md hover:bg-amber-100 cursor-pointer"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedLink
                      ? lang === 'bn'
                        ? 'লিংক কপি হয়েছে'
                        : 'Link Copied'
                      : lang === 'bn'
                        ? 'লিংক কপি করুন (Chrome/Safari-তে খুলতে)'
                        : 'Copy App Link for Chrome/Safari'}
                  </span>
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="w-full text-left text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3 mb-4 leading-relaxed">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              onClick={handleSignIn}
              disabled={loading}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap active:scale-[0.99]"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>
                {loading
                  ? lang === 'bn'
                    ? 'প্রবেশ করা হচ্ছে...'
                    : 'Signing in...'
                  : t.signInBtn}
              </span>
            </button>

            <div className="w-full mt-4 pt-4 border-t border-slate-200 flex flex-col items-center gap-2.5">
              <p className="text-[11px] font-medium text-slate-600">
                {lang === 'bn'
                  ? 'যেকোনো Android বা iPhone মোবাইলে অ্যাপ হিসেবে চালাতে:'
                  : 'To install & run on any mobile phone:'}
              </p>
              <PWAInstallButton lang={lang} />
            </div>

            <div className="mt-5 flex items-center gap-1.5 text-xs text-slate-500">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>
                {lang === 'bn' ? 'সুরক্ষিত ক্লাউড ব্যাকআপ সক্রিয়' : 'Secured Cloud Backup Enabled'}
              </span>
            </div>
          </div>
        </div>
      </main>
      <OfflineIndicator lang={lang} />
    </div>
  );
}
