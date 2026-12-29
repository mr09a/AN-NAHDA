// এই ফাইলটি অ্যাপের উপরের বার (মেনু বাটন, ব্যাক বাটন, ঘড়ি, সার্চ, নোটিফিকেশন, সিঙ্ক ও ভাষা পরিবর্তন) পরিচালনা করে।
import {
  ArrowLeft,
  Bell,
  Globe,
  LogIn,
  Menu,
  RefreshCw,
} from 'lucide-react';
import { useState } from 'react';
import type { AppCtx } from '../../hooks/useAppController';
import { LiveHeaderClock } from '../LiveHeaderClock';
import { GlobalSearch } from '../GlobalSearch';
import { OfflineIndicator } from '../PWAInstallModal';
import { ConfirmActionModal } from '../v2/ConfirmActionModal';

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
    solar,
    students,
  } = app;

  const [syncConfirmOpen, setSyncConfirmOpen] = useState(false);
  const isSignedIn = Boolean(authUser) && portalRole !== 'viewer';
  const totalSyncRecords =
    students.length + classes.length + routines.length + holidays.length + notices.length;
  const unreadAlertsCount = notificationAlerts.filter((a) => !dismissedAlertIds.includes(a.id)).length;
  const allowedTabs = navItems.map((n) => n.id);
  const darkHeader = solar.headerDarkSurface;
  const iconBtnCls = darkHeader
    ? 'border-white/15 bg-white/10 text-slate-100 hover:bg-white/20'
    : 'border-slate-200/80 bg-white/85 text-[#092C44] hover:bg-white';

  const openClockTarget = () =>
    navigateTo(
      portalRole === 'admin' ||
        portalRole === 'moderator' ||
        portalRole === 'head_teacher'
        ? 'daily_log'
        : 'routine'
    );

  return (
    <>
      <header
        className={`sticky top-0 z-20 border-b lg:backdrop-blur-md shadow-[0_1px_2px_rgba(9,44,68,0.06)] transition-colors duration-500 ${solar.headerBarClass}`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-1.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className={`lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-xl border shrink-0 cursor-pointer ${iconBtnCls}`}
              aria-label={lang === 'bn' ? 'মেনু খুলুন' : 'Open menu'}
            >
              <Menu className="h-4.5 w-4.5" />
            </button>

            {showGlobalBackButton && (
              <button
                type="button"
                onClick={() => handleGlobalBack(false, 'ui')}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border shrink-0 cursor-pointer ${iconBtnCls}`}
                aria-label={lang === 'bn' ? 'পিছনে যান' : 'Go back'}
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}

            <div className="min-w-0">
              <h1
                className={`truncate text-sm sm:text-lg font-bold leading-tight ${
                  darkHeader ? 'text-white' : 'text-[#092C44]'
                }`}
              >
                {activeNavTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <OfflineIndicator lang={lang} />

            <div className="hidden md:block">
              <GlobalSearch
                compact
                darkSurface={darkHeader}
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
              onClick={() => setSyncConfirmOpen(true)}
              disabled={manualSyncing}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border disabled:opacity-60 cursor-pointer ${iconBtnCls}`}
              title={lang === 'bn' ? 'সিঙ্ক করুন' : 'Sync'}
              aria-label={lang === 'bn' ? 'সিঙ্ক করুন' : 'Sync'}
            >
              <RefreshCw className={`h-4 w-4 ${manualSyncing ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl border cursor-pointer ${iconBtnCls}`}
              aria-label={lang === 'bn' ? 'বিজ্ঞপ্তি' : 'Notifications'}
            >
              <Bell className="h-4 w-4" />
              {unreadAlertsCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              className={`hidden sm:inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold cursor-pointer ${iconBtnCls}`}
              aria-label={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
            </button>

            {!isSignedIn && (
              <button
                type="button"
                onClick={() => openUnlockModal('staff')}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold cursor-pointer ${
                  darkHeader
                    ? 'bg-amber-400 text-[#092C44] hover:bg-amber-300'
                    : 'bg-[#092C44] text-white hover:bg-[#0E3D5E]'
                }`}
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{lang === 'bn' ? 'লগইন' : 'Sign In'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Full-width 24h Solar-Synced Timetable & Dual-Calendar Strip (scrolls smoothly, never crowds dashboard) */}
      <div className={`no-print transition-colors duration-500 ${solar.solarStripClass}`}>
        <div className="mx-auto max-w-7xl px-3 py-1 sm:px-6 lg:px-8">
          <LiveHeaderClock
            hijriOffsetDays={hijriOffsetDays}
            lang={lang}
            onClick={openClockTarget}
          />
        </div>
      </div>

      <ConfirmActionModal
        open={syncConfirmOpen}
        lang={lang}
        title={lang === 'bn' ? 'সর্বশেষ তথ্য সিঙ্ক করবেন?' : 'Sync latest data?'}
        description={
          lang === 'bn'
            ? `শুধু বদলানো অংশগুলো আনা হবে। হিসাব: ছাত্র ${students.length} + শ্রেণি ${classes.length} + রুটিন ${routines.length} + ছুটি ${holidays.length} + নোটিশ ${notices.length} = মোট ${totalSyncRecords}টি রেকর্ড যাচাই হবে। কোনো পরিবর্তন না থাকলে রিড খরচ হবে ০।`
            : `Only changed records will be fetched (${totalSyncRecords} checked: students ${students.length}, classes ${classes.length}, routines ${routines.length}, holidays ${holidays.length}, notices ${notices.length}). 0 reads if unchanged.`
        }
        confirmLabel={lang === 'bn' ? 'সিঙ্ক করুন' : 'Sync Now'}
        danger={false}
        busy={manualSyncing}
        onCancel={() => setSyncConfirmOpen(false)}
        onConfirm={async () => {
          setSyncConfirmOpen(false);
          await handleManualSync();
        }}
      />
    </>
  );
}
