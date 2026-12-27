// এই ফাইলটি ডেস্কটপ সাইডবার এবং মোবাইল স্লাইড-আউট নেভিগেশন মেনু পরিচালনা করে।
import { useEffect } from 'react';
import { LogIn, LogOut, RefreshCw, Shield, X } from 'lucide-react';
import type { AppCtx } from '../../hooks/useAppController';
import { getAssetUrl } from '../../lib/appVersion';
import { PWAInstallButton } from '../PWAInstallModal';

export function AppSidebar({ app }: { app: AppCtx }) {
  const {
    activeTab,
    authUser,
    displayRole,
    displayRoleMeta,
    handleLockSession,
    handleManualSync,
    lang,
    madrasaTitle,
    manualSyncing,
    mobileMenuOpen,
    navItems,
    navigateTo,
    openUnlockModal,
    portalRole,
    setMobileMenuOpen,
    showToast,
    solar,
    verifiedEmail,
    workspace,
  } = app;

  const isSignedIn = Boolean(authUser) && portalRole !== 'viewer';

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyTouch = document.body.style.touchAction;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.touchAction = prevBodyTouch;
    };
  }, [mobileMenuOpen]);

  const renderSidebarBody = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-[#092C44] text-white">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-2.5 border-b border-white/10 px-4 py-4">
        <button
          type="button"
          onClick={() => navigateTo('overview')}
          className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
        >
          <img
            src={getAssetUrl('assets/madrasa-logo.png')}
            alt={madrasaTitle}
            decoding="async"
            className="h-10 w-10 rounded-full object-contain ring-2 ring-amber-300/40 shrink-0 bg-white p-0.5"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-snug text-white">
              {madrasaTitle}
            </p>
            <p className="truncate text-[11px] font-medium text-amber-200/90">
              {lang === 'bn'
                ? `শিক্ষাবর্ষ ${workspace.academicYear}`
                : `Session ${workspace.academicYear}`}
            </p>
          </div>
        </button>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 cursor-pointer"
            aria-label={lang === 'bn' ? 'মেনু বন্ধ করুন' : 'Close menu'}
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Role indicator */}
      <div className="px-4 py-3 border-b border-white/10 bg-white/5">
        <div className="flex items-center gap-2 text-xs">
          <Shield className="h-3.5 w-3.5 text-amber-300 shrink-0" />
          <span className="font-semibold text-amber-100 truncate">
            {displayRoleMeta.label}
          </span>
        </div>
        {verifiedEmail && (
          <p className="mt-0.5 truncate text-[11px] text-white/70">{verifiedEmail}</p>
        )}
        {displayRole !== portalRole && (
          <p className="mt-1 text-[10px] font-semibold text-amber-300">
            {lang === 'bn' ? 'প্রিভিউ মোড চালু আছে' : 'Role preview active'}
          </p>
        )}
      </div>

      {/* Navigation links */}
      <nav
        className="flex-1 overflow-y-auto px-3 py-3 space-y-1"
        aria-label={lang === 'bn' ? 'প্রধান নেভিগেশন' : 'Main navigation'}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`w-full min-h-[44px] flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-amber-400 text-[#092C44] shadow-sm'
                  : 'text-white/85 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    active
                      ? 'bg-[#092C44] text-amber-200'
                      : 'bg-amber-400/20 text-amber-200'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer actions */}
      <div className="border-t border-white/10 p-3 space-y-2 bg-[#072235]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleManualSync()}
            disabled={manualSyncing}
            className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${manualSyncing ? 'animate-spin' : ''}`} />
            <span>{lang === 'bn' ? 'সিঙ্ক করুন' : 'Sync'}</span>
          </button>
          <PWAInstallButton lang={lang} compact onNotify={showToast} />
        </div>

        {isSignedIn ? (
          <button
            type="button"
            onClick={() => void handleLockSession()}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-100 hover:bg-red-500/25 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{lang === 'bn' ? 'লগআউট / লক করুন' : 'Sign Out / Lock'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => openUnlockModal('staff')}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-[#092C44] hover:bg-amber-300 cursor-pointer"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>{lang === 'bn' ? 'লগইন করুন' : 'Sign In'}</span>
          </button>
        )}

        <p className="pt-0.5 text-center text-[10px] text-white/50">
          {lang === 'bn' ? solar.labelBn : solar.labelEn}
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-[100dvh] z-30 shadow-lg">
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="crest-modal-backdrop fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="crest-drawer-enter relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
}
