// এই ফাইলটি অ্যাপের উপরের বার (মেনু বাটন, ব্যাক বাটন, ঘড়ি, সার্চ, নোটিফিকেশন, সিঙ্ক ও ভাষা পরিবর্তন) পরিচালনা করে।
import {
  ArrowLeft,
  Bell,
  Globe,
  LogIn,
  Menu,
  RefreshCw,
} from 'lucide-react';
import type { AppCtx } from '../../hooks/useAppController';
import { LiveHeaderClock } from '../LiveHeaderClock';
import { GlobalSearch } from '../GlobalSearch';
import { OfflineIndicator } from '../PWAInstallModal';

export function AppTopBar({ app }: { app: AppCtx }) {
  const {
    activeNavTitle,
    authUser,
    classes,
    dismissedAlertIds,
    effectiveIsOfficeManager,
    handleGlobalBack,
    handleManualSync,
    hijriOffsetDays,
    holidays,
    lang,
    manualSyncing,
    navItems,
    navigateTo,
    notices,
    notificationAlerts,
    openUnlockModal,
    portalRole,
    routines,
    setFocusedStudentId,
    setLang,
    setMobileMenuOpen,
    setNotificationsOpen,
    showGlobalBackButton,
    students,
  } = app;

  const isSignedIn = Boolean(authUser) && portalRole !== 'viewer';
  const unreadAlertsCount = notificationAlerts.filter((a) => !dismissedAlertIds.includes(a.id)).length;
  const allowedTabs = navItems.map((n) => n.id);

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/[0.98] lg:bg-white/95 lg:backdrop-blur-md shadow-[0_1px_2px_rgba(9,44,68,0.04)]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
            aria-label={lang === 'bn' ? 'মেনু খুলুন' : 'Open menu'}
          >
            <Menu className="h-5 w-5" />
          </button>

          {showGlobalBackButton && (
            <button
              type="button"
              onClick={() => handleGlobalBack(false, 'ui')}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#092C44] hover:bg-slate-50 shrink-0 cursor-pointer"
              aria-label={lang === 'bn' ? 'পিছনে যান' : 'Go back'}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}

          <div className="min-w-0">
            <h1 className="truncate text-base sm:text-lg font-bold text-[#092C44] leading-tight">
              {activeNavTitle}
            </h1>
            <div className="hidden sm:block">
              <LiveHeaderClock
                hijriOffsetDays={hijriOffsetDays}
                lang={lang}
                onClick={() =>
                  navigateTo(
                    portalRole === 'admin' ||
                      portalRole === 'moderator' ||
                      portalRole === 'head_teacher'
                      ? 'daily_log'
                      : 'routine'
                  )
                }
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <OfflineIndicator lang={lang} />

          <div className="hidden md:block">
            <GlobalSearch
              compact
              classes={classes}
              students={students}
              routines={routines}
              holidays={holidays}
              notices={notices}
              allowedTabs={allowedTabs}
              allowGuardianPhoneSearch={effectiveIsOfficeManager}
              lang={lang}
              onSelect={(result) => {
                if (result.kind === 'student' && result.studentId) {
                  setFocusedStudentId(result.studentId);
                  navigateTo('students', { classId: result.classId || 'all' });
                } else if (result.tab) {
                  navigateTo(result.tab, result.classId ? { classId: result.classId } : undefined);
                }
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => void handleManualSync()}
            disabled={manualSyncing}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            title={lang === 'bn' ? 'সিঙ্ক করুন' : 'Sync'}
            aria-label={lang === 'bn' ? 'সিঙ্ক করুন' : 'Sync'}
          >
            <RefreshCw className={`h-4 w-4 ${manualSyncing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
            aria-label={lang === 'bn' ? 'বিজ্ঞপ্তি' : 'Notifications'}
          >
            <Bell className="h-4 w-4" />
            {unreadAlertsCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white tabular-nums">
                {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
            className="hidden sm:inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            aria-label={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
          </button>

          {!isSignedIn && (
            <button
              type="button"
              onClick={() => openUnlockModal('staff')}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#092C44] px-3 text-xs font-semibold text-white hover:bg-[#0E3D5E] cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{lang === 'bn' ? 'লগইন' : 'Sign In'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Live Date, Hijri & Solar Timetable Strip (previously hidden below sm) */}
      <div className="sm:hidden border-t border-slate-200/70 bg-slate-50/75 px-3 py-1.5">
        <LiveHeaderClock
          hijriOffsetDays={hijriOffsetDays}
          lang={lang}
          onClick={() =>
            navigateTo(
              portalRole === 'admin' ||
                portalRole === 'moderator' ||
                portalRole === 'head_teacher'
                ? 'daily_log'
                : 'routine'
            )
          }
        />
      </div>
    </header>
  );
}
