import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  HardDrive,
  Pencil,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { formatNumber } from '../lib/i18n';
import {
  formatMegabytes,
  type NotificationPrefs,
  type StorageHealthSnapshot,
} from '../lib/notificationsAndStorage';
import type { ActiveTab, LangMode, StudentAdmission } from '../types/madrasa';
import type { SettingsSection } from './SettingsView';

export interface NotificationAlertItem {
  id: string;
  severity: 'warning' | 'info' | 'success';
  title: string;
  desc: string;
  targetTab?: ActiveTab;
  settingsSec?: SettingsSection;
}

export interface IncompleteProfileEntry {
  student: StudentAdmission;
  classLabel: string;
  coreMissing: string[];
  extraMissing: string[];
}

interface NotificationsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  lang: LangMode;
  isOfficeManager: boolean;
  canManageStudents: boolean;
  alerts: NotificationAlertItem[];
  dismissedAlertIds: string[];
  onDismissAlert: (id: string) => void;
  onMarkAllRead: () => void;
  onRestoreRead: () => void;
  incompleteProfiles: IncompleteProfileEntry[];
  storageHealth: StorageHealthSnapshot | null;
  notificationPermission: NotificationPermission | 'unsupported';
  notificationPrefs: NotificationPrefs;
  enablingNotifyStorage: boolean;
  onEnableNotificationsAndStorage: () => Promise<void>;
  onTestNotification: () => Promise<void>;
  onUpdatePrefs: (next: NotificationPrefs) => void;
  onNavigate: (tab: ActiveTab, opts?: { settingsSec?: SettingsSection }) => void;
  onEditStudent: (stu: StudentAdmission) => void;
}

function getCategoryLabel(
  alert: NotificationAlertItem,
  lang: LangMode
): { label: string; tone: string } {
  if (alert.id === 'app-update') {
    return {
      label: lang === 'bn' ? 'সিস্টেম হালনাগাদ' : 'App Update',
      tone: 'bg-emerald-100 text-[#136F46]',
    };
  }
  if (alert.id === 'emergency-backup' || alert.id === 'storage-guard') {
    return {
      label: lang === 'bn' ? 'ব্যাকআপ ও সংরক্ষণ' : 'Backup & Storage',
      tone: 'bg-amber-100 text-amber-900',
    };
  }
  if (alert.id === 'incomplete-students' || alert.id === 'missing-docs') {
    return {
      label: lang === 'bn' ? 'শিক্ষার্থী নথি' : 'Student Records',
      tone: 'bg-red-100 text-red-800',
    };
  }
  if (alert.id.startsWith('holiday-')) {
    return {
      label: lang === 'bn' ? 'সরকারি ও মাদ্রাসা ছুটি' : 'Holiday',
      tone: 'bg-[#092C44]/10 text-[#092C44]',
    };
  }
  if (alert.id.startsWith('notice-')) {
    return {
      label: lang === 'bn' ? 'অফিসিয়াল বিজ্ঞপ্তি' : 'Official Notice',
      tone: 'bg-[#092C44]/10 text-[#092C44]',
    };
  }
  return {
    label:
      alert.severity === 'warning'
        ? lang === 'bn'
          ? 'জরুরি'
          : 'Urgent'
        : lang === 'bn'
          ? 'কার্যক্রম'
          : 'Action',
    tone:
      alert.severity === 'warning'
        ? 'bg-amber-100 text-amber-900'
        : 'bg-slate-200/80 text-slate-700',
  };
}

export function NotificationsSheet({
  isOpen,
  onClose,
  lang,
  isOfficeManager,
  canManageStudents,
  alerts,
  dismissedAlertIds,
  onDismissAlert,
  onMarkAllRead,
  onRestoreRead,
  incompleteProfiles,
  storageHealth,
  notificationPermission,
  notificationPrefs,
  enablingNotifyStorage,
  onEnableNotificationsAndStorage,
  onTestNotification,
  onUpdatePrefs,
  onNavigate,
  onEditStudent,
}: NotificationsSheetProps) {
  const bn = lang === 'bn';
  const [activeSection, setActiveSection] = useState<'alerts' | 'missing' | 'prefs'>('alerts');
  const [filterChip, setFilterChip] = useState<'all' | 'warning' | 'info'>('all');
  const [missingQuery, setMissingQuery] = useState('');
  const [enableFeedback, setEnableFeedback] = useState<string | null>(null);
  const [enabling, setEnabling] = useState(false);

  const unreadAlerts = useMemo(
    () => alerts.filter((a) => !dismissedAlertIds.includes(a.id)),
    [alerts, dismissedAlertIds]
  );

  const urgentCount = useMemo(
    () => unreadAlerts.filter((a) => a.severity === 'warning').length,
    [unreadAlerts]
  );

  const visibleAlerts = useMemo(() => {
    const base =
      filterChip === 'all'
        ? unreadAlerts
        : filterChip === 'warning'
          ? unreadAlerts.filter((a) => a.severity === 'warning')
          : unreadAlerts.filter((a) => a.severity !== 'warning');
    const weight = (s: NotificationAlertItem['severity']) =>
      s === 'warning' ? 0 : s === 'success' ? 1 : 2;
    return [...base].sort((a, b) => weight(a.severity) - weight(b.severity));
  }, [unreadAlerts, filterChip]);

  // Single source of truth for every count shown in this sheet.
  const unreadCount = unreadAlerts.length;
  const incompleteCount = incompleteProfiles.length;

  // Reconcile "incomplete info" with the documents/profile rule: a blank
  // father, mother or date of birth must always be listed as missing here,
  // even if the caller only flagged other fields.
  const reconciledMissing = useMemo<IncompleteProfileEntry[]>(() => {
    const labels = {
      father: lang === 'bn' ? 'পিতার নাম' : "Father's Name",
      mother: lang === 'bn' ? 'মাতার নাম' : "Mother's Name",
      birth: lang === 'bn' ? 'জন্ম তারিখ' : 'Birth Date',
    };
    const known = {
      father: ['পিতার নাম', "Father's Name", 'Father'],
      mother: ['মাতার নাম', "Mother's Name", 'Mother'],
      birth: ['জন্ম তারিখ', 'Birth Date', 'DOB'],
    };
    return incompleteProfiles.map((entry) => {
      const coreMissing = [...entry.coreMissing];
      const extraMissing = [...entry.extraMissing];
      const has = (names: string[]) =>
        [...coreMissing, ...extraMissing].some((x) => names.includes(x));
      if (!entry.student.fatherName?.trim() && !has(known.father)) coreMissing.push(labels.father);
      if (!entry.student.motherName?.trim() && !has(known.mother)) coreMissing.push(labels.mother);
      if (!entry.student.birthDate?.trim() && !has(known.birth)) extraMissing.push(labels.birth);
      return { ...entry, coreMissing, extraMissing };
    });
  }, [incompleteProfiles, lang]);

  // Alert cards for incomplete students / missing docs must show the same
  // number as the "Incomplete" tab, so their text is rebuilt from it here.
  const displayAlerts = useMemo(
    () =>
      visibleAlerts.map((alert) => {
        if (alert.id !== 'incomplete-students' && alert.id !== 'missing-docs') return alert;
        if (incompleteCount === 0) return alert;
        return {
          ...alert,
          title:
            lang === 'bn'
              ? `${formatNumber(incompleteCount, 'bn')} জন শিক্ষার্থীর তথ্য অসম্পূর্ণ`
              : `${incompleteCount} students have incomplete information`,
          desc:
            lang === 'bn'
              ? 'বাবা-মা, জন্মতারিখ বা অন্য তথ্য ফাঁকা থাকলে “সম্পূর্ণ” ধরা হবে না। নাম চেপে তথ্য পূরণ করুন।'
              : 'A blank father, mother or date of birth is never counted as complete. Tap a name to fill it in.',
        };
      }),
    [visibleAlerts, incompleteCount, lang]
  );

  const filteredMissing = useMemo(() => {
    const q = missingQuery.trim().toLowerCase();
    if (!q) return reconciledMissing;
    return reconciledMissing.filter((entry) =>
      [entry.student.nameBn, entry.student.nameEn, entry.classLabel, String(entry.student.classRoll ?? '')]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [reconciledMissing, missingQuery]);

  if (!isOpen) return null;

  const hasMissing = canManageStudents && incompleteCount > 0;
  const resolvedSection =
    activeSection === 'missing' && !hasMissing ? 'alerts' : activeSection;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 crest-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={bn ? 'বিজ্ঞপ্তি ও সতর্কতা কেন্দ্র' : 'Notification Center'}
    >
      <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200 crest-sheet-enter sm:animate-modal-pop pb-safe">
        {/* Mobile Sheet Handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-[#092C44]">
          <span className="w-10 h-1 rounded-full bg-white/30" />
        </div>

        {/* Institutional Header */}
        <div className="px-5 py-3.5 bg-[#092C44] text-white flex items-center justify-between gap-3 border-b-2 border-[#E5A913]/65 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-[#E5A913]/40 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5 text-[#E5A913]" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-sm sm:text-base truncate flex items-center gap-2">
                <span>{bn ? 'বিজ্ঞপ্তি ও সতর্কতা কেন্দ্র' : 'Notifications & Alerts'}</span>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#E5A913] text-[#092C44] text-xs font-bold font-mono-tabular">
                    {formatNumber(unreadCount, lang)}
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-300 truncate">
                {urgentCount > 0
                  ? bn
                    ? `${formatNumber(urgentCount, 'bn')}টি জরুরি বিষয় ও কার্যক্রম পর্যালোচনার অপেক্ষায়`
                    : `${urgentCount} urgent items requiring attention`
                  : bn
                    ? 'মাদ্রাসার বিজ্ঞপ্তি, ছুটি ও জরুরি আপডেট'
                    : 'Institutional notices, holidays & updates'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {unreadCount > 0 && resolvedSection === 'alerts' && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-100 bg-white/10 hover:bg-white/20 rounded-xl cursor-pointer transition-colors"
                title={bn ? 'সব পড়া হিসেবে চিহ্নিত করুন' : 'Mark all read'}
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {bn ? 'সব পড়া হয়েছে' : 'Mark all read'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={bn ? 'বন্ধ করুন' : 'Close'}
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-white bg-white/10 hover:bg-white/20 rounded-full cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 3 Primary Navigation Tabs inside Panel */}
        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveSection('alerts')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
              resolvedSection === 'alerts'
                ? 'bg-[#092C44] text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>
              {bn
                ? `আপডেট (${formatNumber(unreadCount, 'bn')})`
                : `Alerts (${unreadCount})`}
            </span>
          </button>

          {hasMissing && (
            <button
              type="button"
              onClick={() => setActiveSection('missing')}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                resolvedSection === 'missing'
                  ? 'bg-[#092C44] text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>
                {bn
                  ? `অসম্পূর্ণ তথ্য (${formatNumber(incompleteCount, 'bn')})`
                  : `Incomplete (${incompleteCount})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveSection('prefs')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
              resolvedSection === 'prefs'
                ? 'bg-[#092C44] text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{bn ? 'সেটিংস ও পুশ অ্যালার্ট' : 'Preferences'}</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5 overflow-y-auto flex-1">
          {resolvedSection === 'alerts' && (
            <>
              {/* Device storage meter: always visible at the top of the
                  notification area for Admin/accountant. This is this
                  device's local offline storage (navigator.storage),
                  not Firestore server usage. */}
              {isOfficeManager && storageHealth && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                      <HardDrive className="w-4 h-4 text-[#092C44]" />
                      <span>
                        {bn
                          ? 'ডিভাইসের লোকাল স্টোরেজ ব্যবহৃত'
                          : 'Device Local Storage Used'}
                      </span>
                    </span>
                    <span className="font-mono-tabular font-bold text-[#092C44]">
                      {formatMegabytes(storageHealth.usageBytes)}
                      {storageHealth.quotaBytes > 0
                        ? ` / ${formatMegabytes(storageHealth.quotaBytes)}`
                        : ''}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        storageHealth.isLowStorageWarning ? 'bg-red-600' : 'bg-[#136F46]'
                      }`}
                      style={{ width: `${Math.max(4, Math.min(100, storageHealth.usagePercent))}%` }}
                    />
                  </div>
                  <p className="text-slate-500 leading-relaxed">
                    {bn
                      ? `এই ডিভাইসের অফলাইন ক্যাশের হিসাব (${formatNumber(storageHealth.usagePercent, 'bn')}%)। Firestore সার্ভারের ফ্রি সীমা ১ GB — সেটা সার্ভারের হিসাব, অ্যাপ থেকে মাপা যায় না।`
                      : `This device's offline cache (${storageHealth.usagePercent}%). Firestore's free server limit is 1 GB; server usage cannot be measured from the app.`}
                  </p>
                </div>
              )}

              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'all', bn: 'সব বিজ্ঞপ্তি', en: 'All' },
                      { id: 'warning', bn: `জরুরি (${formatNumber(urgentCount, 'bn')})`, en: `Urgent (${urgentCount})` },
                      { id: 'info', bn: 'সাধারণ ও নোটিশ', en: 'General' },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setFilterChip(chip.id)}
                      className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        filterChip === chip.id
                          ? 'bg-[#136F46] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {bn ? chip.bn : chip.en}
                    </button>
                  ))}
                </div>

                {dismissedAlertIds.length > 0 && (
                  <button
                    type="button"
                    onClick={onRestoreRead}
                    className="text-xs font-semibold text-[#136F46] hover:underline cursor-pointer"
                  >
                    {bn ? 'পড়া বিজ্ঞপ্তি ফিরিয়ে আনুন' : 'Restore read'}
                  </button>
                )}
              </div>

              {displayAlerts.length === 0 ? (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-6 text-center space-y-2.5">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 text-[#136F46] flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-[#092C44]">
                    {bn ? 'সব বিজ্ঞপ্তি পর্যালোচিত হয়েছে' : 'All notifications reviewed'}
                  </p>
                  <p className="text-xs text-slate-600">
                    {bn
                      ? 'এই মুহূর্তে কোনো অপঠিত জরুরি সতর্কতা বা বিজ্ঞপ্তি নেই।'
                      : 'There are no unread alerts or notices right now.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {displayAlerts.map((alert) => {
                    const isWarn = alert.severity === 'warning';
                    const isOk = alert.severity === 'success';
                    const cat = getCategoryLabel(alert, lang);
                    return (
                      <div
                        key={alert.id}
                        className={`rounded-2xl border p-3.5 transition-all flex items-start gap-3 ${
                          isWarn
                            ? 'bg-amber-50/75 border-amber-200'
                            : isOk
                              ? 'bg-emerald-50/75 border-emerald-200'
                              : 'bg-white border-slate-200 shadow-2xs'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                            isWarn
                              ? 'bg-amber-100 text-amber-800'
                              : isOk
                                ? 'bg-emerald-100 text-[#136F46]'
                                : 'bg-[#092C44]/8 text-[#092C44]'
                          }`}
                        >
                          {isWarn ? (
                            <AlertTriangle className="w-4 h-4" />
                          ) : isOk ? (
                            <Sparkles className="w-4 h-4" />
                          ) : (
                            <Bell className="w-4 h-4" />
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (alert.id === 'incomplete-students') {
                              if (hasMissing) {
                                setActiveSection('missing');
                                return;
                              }
                            }
                            onClose();
                            if (alert.targetTab) {
                              onNavigate(alert.targetTab, {
                                settingsSec: alert.settingsSec,
                              });
                            }
                          }}
                          className="min-w-0 flex-1 text-left cursor-pointer group"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className={`px-2 py-0.5 rounded-md text-xs font-bold ${cat.tone}`}>
                              {cat.label}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm font-bold text-slate-900 leading-snug group-hover:text-[#092C44]">
                            {alert.title}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">
                            {alert.desc}
                          </p>
                          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#136F46] mt-1.5">
                            <span>{bn ? 'বিস্তারিত দেখুন' : 'Open details'}</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDismissAlert(alert.id)}
                          aria-label={bn ? 'পড়া হিসেবে সরান' : 'Dismiss'}
                          title={bn ? 'পড়া হিসেবে চিহ্নিত করুন' : 'Mark as read'}
                          className="min-h-[30px] min-w-[30px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 shrink-0 cursor-pointer transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {resolvedSection === 'missing' && hasMissing && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#092C44]">
                  {bn
                    ? `তথ্য অসম্পূর্ণ রয়েছে: ${formatNumber(incompleteCount, 'bn')} জন শিক্ষার্থী`
                    : `${incompleteCount} students need details`}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('students');
                  }}
                  className="text-xs font-bold text-[#136F46] hover:underline cursor-pointer"
                >
                  {bn ? 'শিক্ষার্থী তালিকায় যান →' : 'Open Students →'}
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={missingQuery}
                  onChange={(e) => setMissingQuery(e.target.value)}
                  placeholder={bn ? 'নাম বা রোল দিয়ে খুঁজুন...' : 'Search name or roll...'}
                  className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#092C44]"
                />
              </div>

              <div className="space-y-2">
                {filteredMissing.slice(0, 100).map((entry) => (
                  <div
                    key={entry.student.id}
                    className="bg-amber-50/40 border border-amber-200 rounded-xl p-3 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          {bn ? entry.student.nameBn : entry.student.nameEn || entry.student.nameBn}
                        </span>
                        <span className="text-xs font-mono-tabular font-semibold px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                          {entry.classLabel} · {bn ? 'রোল' : 'Roll'}{' '}
                          {formatNumber(entry.student.classRoll ?? '-', lang)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {entry.coreMissing.map((fieldLabel) => (
                          <span
                            key={fieldLabel}
                            className="text-xs font-semibold px-1.5 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200"
                          >
                            {fieldLabel}
                          </span>
                        ))}
                        {entry.extraMissing.map((fieldLabel) => (
                          <span
                            key={fieldLabel}
                            className="text-xs font-medium px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200"
                          >
                            {fieldLabel}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onEditStudent(entry.student);
                      }}
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] shrink-0 cursor-pointer active:scale-95 transition-all"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>{bn ? 'সম্পূর্ণ করুন' : 'Complete'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {resolvedSection === 'prefs' && (
            <div className="space-y-4">
              {/* Device Push Status Card */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#092C44] inline-flex items-center gap-1.5">
                    <BellRing className="w-4 h-4 text-[#136F46]" />
                    <span>{bn ? 'ডিভাইস পুশ নোটিফিকেশন' : 'Device Push Alerts'}</span>
                  </span>
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                      notificationPermission === 'granted'
                        ? 'bg-emerald-50 text-[#136F46] border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {notificationPermission === 'granted'
                      ? bn ? 'অনুমোদিত ও সক্রিয়' : 'Active'
                      : notificationPermission === 'denied'
                        ? bn ? 'ব্রাউজারে বন্ধ (Blocked)' : 'Blocked'
                        : notificationPermission === 'unsupported'
                          ? bn ? 'সমর্থিত নয়' : 'Unsupported'
                          : bn ? 'চালু করা বাকি' : 'Pending'}
                  </span>
                </div>
                {notificationPermission === 'denied' && (
                  <p className="text-[11px] font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-2">
                    {bn
                      ? 'ব্রাউজার বা ফোনের সাইট সেটিংসে Notifications বন্ধ আছে। সেটিংসে গিয়ে Allow করুন, তারপর নিচের বাটনে আবার চাপুন।'
                      : 'Notifications are blocked in your browser/device settings. Enable Allow there, then retry.'}
                  </p>
                )}
                {notificationPermission === 'unsupported' && (
                  <p className="text-[11px] font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                    {bn
                      ? 'এই ব্রাউজার বা ওয়েবভিউতে ডিভাইস পুশ নোটিফিকেশন সমর্থিত নয় (ইন-অ্যাপ নোটিফিকেশন তবু কাজ করবে)।'
                      : 'Device push alerts are not supported in this browser/WebView (in-app alerts still work).'}
                  </p>
                )}

                {enableFeedback && (
                  <p className="text-[11px] font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2" role="status">
                    {enableFeedback}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {(notificationPermission !== 'granted' || (isOfficeManager && !storageHealth?.persisted)) && (
                    <button
                      type="button"
                      disabled={enablingNotifyStorage || enabling}
                      onClick={async () => {
                        setEnabling(true);
                        setEnableFeedback(null);
                        try {
                          await onEnableNotificationsAndStorage();
                          const perm =
                            typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
                          if (perm !== 'granted') {
                            setEnableFeedback(
                              perm === 'denied'
                                ? bn
                                  ? 'অনুমতি পাওয়া যায়নি — ব্রাউজার/ফোনের সাইট সেটিংসে Notifications বন্ধ (Blocked) আছে। সেখানে Allow করে আবার চাপুন।'
                                  : 'Permission was not granted — notifications are blocked in browser/device site settings. Allow them there, then retry.'
                                : perm === 'unsupported'
                                  ? bn
                                    ? 'এই ব্রাউজার/ওয়েবভিউতে পুশ নোটিফিকেশন সমর্থিত নয়, তাই চালু হয়নি। ইন-অ্যাপ নোটিফিকেশন কাজ করবে।'
                                    : 'Push notifications are not supported in this browser/WebView, so they were not enabled. In-app alerts still work.'
                                  : bn
                                    ? 'অনুমতি এখনো পাওয়া যায়নি — অনুমতির জানালায় Allow চাপুন, তারপর আবার চেষ্টা করুন।'
                                    : 'Permission is still pending — tap Allow in the permission prompt, then try again.'
                            );
                          }
                        } catch (err) {
                          setEnableFeedback(
                            err instanceof Error
                              ? err.message
                              : bn
                                ? 'নোটিফিকেশন চালু করা যায়নি। আবার চেষ্টা করুন।'
                                : 'Could not enable notifications. Please try again.'
                          );
                        } finally {
                          setEnabling(false);
                        }
                      }}
                      className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] disabled:opacity-60 cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>
                        {enablingNotifyStorage || enabling
                          ? '...'
                          : bn
                            ? 'নোটিফিকেশন ও স্টোরেজ সক্রিয় করুন'
                            : 'Enable Push & Storage'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void onTestNotification()}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{bn ? 'পরীক্ষামূলক বার্তা' : 'Send Test'}</span>
                  </button>
                </div>
              </div>

              {/* Preference Switches */}
              <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                {(
                  [
                    {
                      key: 'enabled',
                      bn: 'সকল নোটিফিকেশন চালু রাখুন',
                      en: 'Enable All Notifications',
                    },
                    {
                      key: 'noticesAndHolidays',
                      bn: 'অফিসিয়াল বিজ্ঞপ্তি ও ছুটির সতর্কতা',
                      en: 'Official Notices & Holidays',
                    },
                    {
                      key: 'feesAndDocs',
                      bn: 'বেতন বকেয়া ও নথি সংক্রান্ত সতর্কতা',
                      en: 'Fees & Document Alerts',
                    },
                    {
                      key: 'storageAndBackup',
                      bn: 'ডেটা ব্যাকআপ ও স্টোরেজ অনুস্মারক',
                      en: 'Backup & Storage Reminders',
                    },
                    {
                      key: 'appUpdates',
                      bn: 'নতুন সংস্করণ ও হালনাগাদ বার্তা',
                      en: 'New Version Updates',
                    },
                  ] as const
                ).map((item) => {
                  const checked = notificationPrefs[item.key];
                  return (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-3 px-4 py-3 cursor-pointer hover:bg-slate-50/70"
                    >
                      <span className="text-xs sm:text-sm font-semibold text-slate-800">
                        {bn ? item.bn : item.en}
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          onUpdatePrefs({
                            ...notificationPrefs,
                            [item.key]: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#136F46] rounded cursor-pointer"
                      />
                    </label>
                  );
                })}
              </div>

              {/* Office Storage Meter */}
              {isOfficeManager && storageHealth && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                      <HardDrive className="w-4 h-4 text-[#092C44]" />
                      <span>{bn ? 'ডিভাইস অফলাইন স্টোরেজ' : 'Offline Storage Quota'}</span>
                    </span>
                    <span className="font-mono-tabular font-semibold text-slate-600">
                      {storageHealth.usageLabel} / {storageHealth.quotaLabel}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        storageHealth.isLowStorageWarning ? 'bg-red-600' : 'bg-[#136F46]'
                      }`}
                      style={{ width: `${Math.max(4, Math.min(100, storageHealth.usagePercent))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
