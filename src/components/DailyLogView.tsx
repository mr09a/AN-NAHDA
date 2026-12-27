import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CalendarDays,
  Clock,
  Download,
  FileText,
  Filter,
  MapPin,
  Printer,
  RotateCcw,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  ACTIVITY_ACTION_LABELS,
  ACTIVITY_MODULE_LABELS,
  ACTIVITY_ROLE_LABELS,
  buildActivityLogsCsv,
  filterActivityLogs,
  getActivityYears,
  isSensitiveActivityAction,
} from '../lib/activityLog';
import { getAssetUrl } from '../lib/appVersion';
import {
  getDualCalendarSnapshot,
  parseDateKeyToLocalNoon,
} from '../lib/calendar';
import { formatNumber } from '../lib/i18n';
import {
  downloadTextFile,
  exportPrintablePdfFile,
  triggerSmartPrint,
} from '../lib/printDocument';
import type {
  AcademicClass,
  ActivePortalRole,
  ActivityActionType,
  ActivityActorRole,
  ActivityLog,
  ActivityModuleKey,
  DailyLog,
  LangMode,
  StudentAdmission,
} from '../types/madrasa';

interface DailyLogViewProps {
  madrasaName: string;
  classes: AcademicClass[];
  students: StudentAdmission[];
  dailyLogs: DailyLog[];
  activityLogs?: ActivityLog[];
  portalRole?: ActivePortalRole;
  currentUserUid?: string;
  isOfficeManager?: boolean;
  hijriOffsetDays: number;
  lang: LangMode;
  onNotify?: (msg: string) => void;
}

const DHAKA_TZ = 'Asia/Dhaka';

function isValidDateKey(value: string | undefined): boolean {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function dhakaWhen(date: Date): { dateKey: string; time24: string } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: DHAKA_TZ,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((x) => x.type === t)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return {
    dateKey: `${get('year')}-${get('month')}-${get('day')}`,
    time24: `${hour}:${get('minute')}:${get('second')}`,
  };
}

function timestampToDate(value: unknown): Date | null {
  if (!value) return null;
  const v = value as { toDate?: () => Date; seconds?: number; _seconds?: number };
  if (typeof v.toDate === 'function') {
    const d = v.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const secs = typeof v.seconds === 'number' ? v.seconds : v._seconds;
  if (typeof secs === 'number' && secs > 0) return new Date(secs * 1000);
  return null;
}

/** Align a log's date/time to Asia/Dhaka from its real timestamp, so the
 *  register and the activity log never disagree by timezone. Logs with a
 *  fake/invalid stored date and no timestamp are dropped. */
function normalizeWhen<T extends { dateKey: string; time24: string; createdAt: unknown }>(
  rows: T[]
): T[] {
  const out: T[] = [];
  for (const row of rows) {
    const dt = timestampToDate(row.createdAt);
    if (dt) {
      const when = dhakaWhen(dt);
      out.push({ ...row, dateKey: when.dateKey, time24: when.time24 });
    } else if (isValidDateKey(row.dateKey)) {
      out.push(row);
    }
  }
  return out;
}

function actorKeyOf(log: ActivityLog): string {
  const name = (log.actorName || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (name && name !== 'ব্যবহারকারী') return `name:${name}`;
  const email = (log.actorEmail || '').trim().toLowerCase();
  return email ? `email:${email}` : `uid:${log.actorUid}`;
}

function relationEn(relation: string | undefined, lang: LangMode): string {
  if (!relation) return '';
  if (lang === 'bn') return relation;
  const map: Record<string, string> = {
    'পিতা': 'Father', 'মাতা': 'Mother', 'ভাই': 'Brother', 'বোন': 'Sister',
    'চাচা': 'Uncle', 'মামা': 'Maternal Uncle', 'দাদা': 'Grandfather',
    'নানা': 'Maternal Grandfather', 'খালা': 'Aunt', 'ফুফু': 'Aunt', 'অন্যান্য': 'Other',
  };
  return map[relation.trim()] || relation;
}

export function DailyLogView({
  madrasaName,
  classes,
  students,
  dailyLogs: rawDailyLogs,
  activityLogs: rawActivityLogs = [],
  portalRole = 'admin',
  currentUserUid = '',
  isOfficeManager = true,
  hijriOffsetDays,
  lang,
  onNotify,
}: DailyLogViewProps) {
  const todayKey = dhakaWhen(new Date()).dateKey;
  const dailyLogs = useMemo(() => normalizeWhen(rawDailyLogs), [rawDailyLogs]);
  const activityLogs = useMemo(() => {
    const normalized = normalizeWhen(rawActivityLogs);
    const detailedKeys = new Set<string>();
    for (const log of normalized) {
      if (
        log.actionType === 'exam_marks' &&
        typeof log.summaryBn === 'string' &&
        !log.summaryBn.includes('একসাথে সংরক্ষণ')
      ) {
        detailedKeys.add(
          `${log.dateKey}|${(log.time24 || '').slice(0, 8)}|${log.actorUid || ''}|${log.classId || ''}`
        );
      }
    }
    return normalized.filter((log) => {
      if (
        log.actionType === 'exam_marks' &&
        typeof log.summaryBn === 'string' &&
        log.summaryBn.includes('একসাথে সংরক্ষণ') &&
        log.locationBn === 'পরীক্ষা ও ফলাফল'
      ) {
        const key = `${log.dateKey}|${(log.time24 || '').slice(0, 8)}|${log.actorUid || ''}|${log.classId || ''}`;
        if (detailedKeys.has(key)) return false;
      }
      return true;
    });
  }, [rawActivityLogs]);
  const canViewOfficeRegister = isOfficeManager !== false;
  const [viewMode, setViewMode] = useState<'activity' | 'register'>('activity');

  // Office Daily Register state
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const dailyReportRef = useRef<HTMLDivElement | null>(null);

  // Full Activity Log filter state (v2.00 adds year archive & pagination)
  const [actYearFilter, setActYearFilter] = useState<string>('all');
  const [actDateFilter, setActDateFilter] = useState<string>('all');
  const [actActorUid, setActActorUid] = useState<string>('all');
  const [actRoleFilter, setActRoleFilter] = useState<string>('all');
  const [actModuleFilter, setActModuleFilter] = useState<string>('all');
  const [actActionFilter, setActActionFilter] = useState<string>('all');
  const [actSearch, setActSearch] = useState<string>('');
  const deferredActSearch = useDeferredValue(actSearch);
  const [actSensitiveOnly, setActSensitiveOnly] = useState<boolean>(false);
  const [actPageLimit, setActPageLimit] = useState<number>(50);

  const selectedSnapshot = useMemo(() => {
    const dt = parseDateKeyToLocalNoon(
      actDateFilter !== 'all' ? actDateFilter : selectedDateKey
    );
    return getDualCalendarSnapshot(dt, hijriOffsetDays);
  }, [actDateFilter, selectedDateKey, hijriOffsetDays]);

  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c])),
    [classes]
  );

  // Activity Log computations (deduplicated by email/name so same person never appears twice)
  const uniqueActors = useMemo(() => {
    const map = new Map<
      string,
      { uid: string; name: string; email: string; role: ActivityActorRole; count: number }
    >();
    for (const log of activityLogs) {
      const dedupeKey = actorKeyOf(log);
      const existing = map.get(dedupeKey);
      if (existing) {
        existing.count += 1;
      } else {
        const displayName =
          (log.actorName && log.actorName.trim() !== 'ব্যবহারকারী'
            ? log.actorName.trim()
            : '') ||
          log.actorEmail?.trim() ||
          (log.actorRole === 'guardian'
            ? lang === 'bn' ? 'অভিভাবক' : 'Guardian'
            : lang === 'bn' ? 'স্টাফ / ব্যবহারকারী' : 'Staff / User');
        map.set(dedupeKey, {
          uid: dedupeKey,
          name: displayName,
          email: log.actorEmail || '',
          role: log.actorRole,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [activityLogs, lang]);

  const activityYears = useMemo(() => getActivityYears(activityLogs), [activityLogs]);

  const filteredActivityLogs = useMemo(() => {
    const base = filterActivityLogs(activityLogs, {
      dateKey: actDateFilter,
      actorUid: 'all',
      actorRole: actRoleFilter,
      moduleKey: actModuleFilter,
      actionType: actActionFilter,
      search: deferredActSearch,
    });
    return base.filter((l) => {
      if (actActorUid !== 'all') {
        const matchesActor =
          actActorUid === currentUserUid
            ? l.actorUid === currentUserUid
            : actorKeyOf(l) === actActorUid || l.actorUid === actActorUid;
        if (!matchesActor) return false;
      }
      if (actYearFilter !== 'all' && !(l.dateKey || '').startsWith(actYearFilter)) return false;
      if (actSensitiveOnly && !isSensitiveActivityAction(l.actionType)) return false;
      return true;
    });
  }, [
    activityLogs,
    actYearFilter,
    actDateFilter,
    actActorUid,
    actRoleFilter,
    actModuleFilter,
    actActionFilter,
    deferredActSearch,
    actSensitiveOnly,
    currentUserUid,
  ]);

  useEffect(() => {
    setActPageLimit(50);
  }, [actYearFilter, actDateFilter, actActorUid, actRoleFilter, actModuleFilter, actActionFilter, deferredActSearch, actSensitiveOnly]);

  const paginatedActivityLogs = useMemo(
    () => filteredActivityLogs.slice(0, actPageLimit),
    [filteredActivityLogs, actPageLimit]
  );

  const todayActivityCount = useMemo(
    () => activityLogs.filter((l) => l.dateKey === todayKey).length,
    [activityLogs, todayKey]
  );

  const myActivityCount = useMemo(
    () =>
      currentUserUid
        ? activityLogs.filter((l) => l.actorUid === currentUserUid).length
        : 0,
    [activityLogs, currentUserUid]
  );

  const hasActiveActivityFilter =
    actYearFilter !== 'all' ||
    actDateFilter !== 'all' ||
    actActorUid !== 'all' ||
    actRoleFilter !== 'all' ||
    actModuleFilter !== 'all' ||
    actActionFilter !== 'all' ||
    actSensitiveOnly ||
    actSearch.trim().length > 0;

  const resetActivityFilters = () => {
    setActYearFilter('all');
    setActDateFilter('all');
    setActActorUid('all');
    setActRoleFilter('all');
    setActModuleFilter('all');
    setActActionFilter('all');
    setActSensitiveOnly(false);
    setActSearch('');
    setActPageLimit(100);
  };

  const handleDownloadCsv = () => {
    if (filteredActivityLogs.length === 0) {
      onNotify?.(
        lang === 'bn'
          ? 'এক্সপোর্ট করার মতো কোনো অ্যাক্টিভিটি লগ নেই।'
          : 'No activity logs available to export.'
      );
      return;
    }
    const csvBody = buildActivityLogsCsv(filteredActivityLogs, lang);
    const filename = `annahda-activity-log-${actDateFilter === 'all' ? todayKey : actDateFilter}.csv`;
    downloadTextFile({
      content: csvBody,
      filename,
      mimeType: 'text/csv;charset=utf-8;',
      lang,
      onNotify,
      successMessageBn: `${formatNumber(filteredActivityLogs.length, 'bn')}টি অ্যাক্টিভিটি লগ (.csv) ডাউনলোড হয়েছে`,
      successMessageEn: `Exported ${filteredActivityLogs.length} activity records (.csv)`,
    });
  };

  // Office Register computations (exclude default admissionDate 2026-01-01 placeholders)
  const recentActiveDates = useMemo(() => {
    const set = new Set<string>([todayKey]);
    for (const log of dailyLogs) {
      if (isValidDateKey(log.dateKey)) set.add(log.dateKey);
    }
    for (const act of activityLogs) {
      if (isValidDateKey(act.dateKey)) set.add(act.dateKey);
    }
    return Array.from(set)
      .sort((a, b) => b.localeCompare(a))
      .slice(0, 14);
  }, [dailyLogs, activityLogs, todayKey]);

  const logsForDate = useMemo(() => {
    const mapActionType = (action: ActivityActionType): DailyLog['actionType'] => {
      switch (action) {
        case 'admission':
        case 'student_edit':
        case 'student_archive':
        case 'promotion':
          return 'admission';
        case 'document':
          return 'document';
        case 'exam_marks':
        case 'exam_publish':
          return 'exam';
        case 'fee':
          return 'fee';
        case 'accounts':
          return 'accounts';
        case 'routine':
          return 'routine';
        case 'holiday':
          return 'holiday';
        case 'notice':
          return 'notice';
        case 'message':
          return 'message';
        default:
          return 'settings';
      }
    };
    const combined: DailyLog[] = [];
    const seen = new Set<string>();
    for (const l of dailyLogs) {
      if (l.dateKey !== selectedDateKey) continue;
      const sig = `${(l.time24 || '').slice(0, 5)}|${(l.summaryBn || '').trim()}`;
      seen.add(sig);
      combined.push(l);
    }
    for (const act of activityLogs) {
      if (act.dateKey !== selectedDateKey || act.actionType === 'login') continue;
      const sig = `${(act.time24 || '').slice(0, 5)}|${(act.summaryBn || '').trim()}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      combined.push({
        id: act.id,
        dateKey: act.dateKey,
        time24: act.time24,
        hijriDateLabel: act.hijriDateLabel,
        weekdayBn: act.weekdayBn,
        weekdayAr: '',
        actionType: mapActionType(act.actionType),
        classId: act.classId || '',
        studentId: act.targetId || '',
        studentName: act.targetLabel || '',
        summaryBn: act.summaryBn,
        summaryEn: act.summaryEn,
        actorEmail: act.actorEmail || act.actorName || '',
        createdAt: act.createdAt,
      });
    }
    return combined.sort((a, b) => (b.time24 || '').localeCompare(a.time24 || ''));
  }, [dailyLogs, activityLogs, selectedDateKey]);

  const admissionsForDate = useMemo(
    () =>
      students.filter(
        (s) =>
          s.admissionDate === selectedDateKey &&
          // 2026-01-01 is the bulk-entry placeholder, not a real admission day.
          s.admissionDate !== '2026-01-01' &&
          isValidDateKey(s.admissionDate) &&
          s.studentType !== 'existing'
      ),
    [students, selectedDateKey]
  );

  const actionLabels: Record<DailyLog['actionType'], { bn: string; en: string }> = {
    admission: { bn: 'ভর্তি / তালিকা', en: 'Admission' },
    document: { bn: 'ডকুমেন্ট জমা', en: 'Document' },
    exam: { bn: 'পরীক্ষার রেজাল্ট', en: 'Exam Result' },
    fee: { bn: 'বেতন / পরীক্ষা ফি', en: 'Tuition / Exam Fee' },
    routine: { bn: 'ক্লাস রুটিন ও শিক্ষক', en: 'Class Routine' },
    holiday: { bn: 'সরকারি / মাদ্রাসা ছুটি', en: 'Holiday Calendar' },
    notice: { bn: 'অফিসিয়াল নোটিশ', en: 'Official Notice' },
    message: { bn: 'অভিভাবক বার্তা', en: 'Guardian Message' },
    accounts: { bn: 'আয়-ব্যয়', en: 'Income & Expense' },
    settings: { bn: 'সেটিংস', en: 'Settings' },
  };

  const activeModuleKeys = useMemo(() => {
    const present = new Set<ActivityModuleKey>(activityLogs.map((l) => l.moduleKey));
    return (Object.keys(ACTIVITY_MODULE_LABELS) as ActivityModuleKey[]).filter(
      (k) => present.size === 0 || present.has(k)
    );
  }, [activityLogs]);

  const activeActionTypes = useMemo(() => {
    const present = new Set<ActivityActionType>(activityLogs.map((l) => l.actionType));
    return (Object.keys(ACTIVITY_ACTION_LABELS) as ActivityActionType[]).filter(
      (k) => present.size === 0 || present.has(k)
    );
  }, [activityLogs]);

  return (
    <div ref={dailyReportRef} className="space-y-5">
      {/* Print Header */}
      <div className="hidden print-only pb-3 border-b border-slate-300">
        <div className="flex items-center gap-3">
          <img
            src={getAssetUrl('assets/madrasa-logo.png')}
            alt={madrasaName}
            referrerPolicy="no-referrer"
            className="w-11 h-11 object-contain shrink-0"
          />
          <div>
            <h1 className="text-lg font-bold text-[#092C44]">{madrasaName}</h1>
            <p className="text-xs text-slate-600">
              {viewMode === 'activity' || !canViewOfficeRegister
                ? lang === 'bn'
                  ? 'পূর্ণ ব্যবহারকারী ও শিক্ষক অ্যাক্টিভিটি লগ (কে, কখন, কোথায়, কি)'
                  : 'Full User & Teacher Activity Audit Log (Who, When, Where, What)'
                : lang === 'bn'
                  ? 'দৈনিক কার্যক্রম ও রেজিস্টার প্রতিবেদন'
                  : 'Daily Activity & Register Report'}{' '}
              · {viewMode === 'activity' && actDateFilter !== 'all' ? actDateFilter : selectedDateKey}
            </p>
          </div>
        </div>
      </div>

      {/* Mode Switcher (Admin/Moderator see both Activity Log & Daily Register; Teachers see Activity Log) */}
      <section className="no-print bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#136F46]">
              {lang === 'bn'
                ? '২৪-ঘণ্টা রিয়েল-টাইম অডিট · কে, কখন, কোথায় ও কি করেছেন তার পূর্ণ বিবরণ'
                : '24-Hour Real-Time Audit · Who, When, Where & What'}
            </p>
            <h2 className="font-display text-lg font-bold text-[#092C44] mt-0.5">
              {lang === 'bn'
                ? selectedSnapshot.gregorian.fullBn
                : selectedSnapshot.gregorian.fullEn}
            </h2>
            <p className="text-xs sm:text-sm font-medium text-slate-600 mt-0.5">
              {lang === 'bn'
                ? selectedSnapshot.hijri.fullBn
                : selectedSnapshot.hijri.fullEn}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canViewOfficeRegister && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('activity')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    viewMode === 'activity'
                      ? 'bg-[#092C44] text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn' ? 'পূর্ণ অ্যাক্টিভিটি লগ' : 'Full Activity Log'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('register')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    viewMode === 'register'
                      ? 'bg-[#092C44] text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn' ? 'দৈনিক ভর্তি ও অফিস রেজিস্টার' : 'Daily Office Register'}
                  </span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                exportPrintablePdfFile(
                  dailyReportRef.current,
                  `${madrasaName} - Activity_Log_${todayKey}`,
                  lang,
                  onNotify
                )
              }
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'ফাইল' : 'File'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerSmartPrint({
                  targetElement: dailyReportRef.current,
                  title: `${madrasaName} - Activity_Log_${todayKey}`,
                  lang,
                  onNotify,
                })
              }
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
            </button>
          </div>
        </div>
      </section>

      {viewMode === 'activity' || !canViewOfficeRegister ? (
        <>
          {(portalRole === 'class_teacher' || portalRole === 'subject_teacher') && currentUserUid && (
            <section className="no-print bg-gradient-to-r from-[#EEF4FA] via-white to-[#ECFDF5] border border-[#092C44]/20 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#092C44]">
                  {lang === 'bn'
                    ? 'শিক্ষকের স্থায়ী অ্যাক্টিভিটি লগ (Immutable Cloud Audit)'
                    : 'Teacher Permanent Activity Log'}
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {lang === 'bn'
                    ? 'লগইন, নম্বর এন্ট্রি, মার্কশিট ডাউনলোড ও সকল একাডেমিক কাজ স্থায়ীভাবে সংরক্ষিত থাকে।'
                    : 'Sign-ins, marks entry, transcript downloads, and academic updates are permanently recorded.'}
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setActActorUid('all')}
                  className={`min-h-[34px] px-3 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    actActorUid !== currentUserUid
                      ? 'bg-[#092C44] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {lang === 'bn'
                    ? `সব একাডেমিক লগ (${formatNumber(activityLogs.length, 'bn')})`
                    : `All Academic (${activityLogs.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setActActorUid(currentUserUid)}
                  className={`min-h-[34px] px-3 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    actActorUid === currentUserUid
                      ? 'bg-[#136F46] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {lang === 'bn'
                    ? `আমার অ্যাক্টিভিটি (${formatNumber(myActivityCount, 'bn')})`
                    : `My Activity (${myActivityCount})`}
                </button>
              </div>
            </section>
          )}

          {/* Summary Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-500">
                  {lang === 'bn' ? 'প্রদর্শিত অ্যাক্টিভিটি' : 'Showing Records'}
                </p>
                <Activity className="w-4 h-4 text-[#092C44]" />
              </div>
              <p className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold text-[#092C44]">
                {formatNumber(filteredActivityLogs.length, lang)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {lang === 'bn'
                  ? `মোট ${formatNumber(activityLogs.length, 'bn')}টি রেকর্ড`
                  : `${activityLogs.length} total records`}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-500">
                  {lang === 'bn' ? 'সক্রিয় ব্যবহারকারী / শিক্ষক' : 'Active Users & Teachers'}
                </p>
                <Users className="w-4 h-4 text-[#136F46]" />
              </div>
              <p className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold text-[#136F46]">
                {formatNumber(uniqueActors.length, lang)}
              </p>
              <p className="mt-1 text-xs text-slate-500 truncate">
                {uniqueActors[0]
                  ? `${uniqueActors[0].name}`
                  : lang === 'bn'
                    ? 'কোনো রেকর্ড নেই'
                    : 'No actors yet'}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-500">
                  {lang === 'bn' ? 'আজকের কার্যক্রম' : "Today's Activity"}
                </p>
                <Clock className="w-4 h-4 text-[#B45309]" />
              </div>
              <p className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900">
                {formatNumber(todayActivityCount, lang)}
              </p>
              <p className="mt-1 text-xs text-slate-500 font-mono-tabular">{todayKey}</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-500">
                  {lang === 'bn' ? 'আমার নিজস্ব লগ' : 'My Activity'}
                </p>
                <UserCheck className="w-4 h-4 text-indigo-700" />
              </div>
              <p className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold text-indigo-900">
                {formatNumber(myActivityCount, lang)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {portalRole === 'class_teacher' || portalRole === 'subject_teacher'
                  ? lang === 'bn'
                    ? 'একাডেমিক ও নিজস্ব লগ'
                    : 'Academic & personal scope'
                  : lang === 'bn'
                    ? 'সম্পূর্ণ অফিস অডিট'
                    : 'Full workspace audit'}
              </p>
            </div>
          </section>

          {/* Interactive Filters & CSV Export */}
          <section className="no-print bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#092C44]">
                <Filter className="w-4 h-4 text-[#136F46]" />
                <span>
                  {lang === 'bn'
                    ? 'কে, কখন, কোথায় ও কি — ফিল্টার ও এক্সপোর্ট'
                    : 'Filter by Who, When, Where & What'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {currentUserUid && (
                  <button
                    type="button"
                    onClick={() =>
                      setActActorUid((cur) =>
                        cur === currentUserUid ? 'all' : currentUserUid
                      )
                    }
                    className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                      actActorUid === currentUserUid
                        ? 'bg-indigo-700 text-white border-indigo-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {lang === 'bn' ? 'শুধু আমার কার্যক্রম' : 'My Actions Only'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActSensitiveOnly((v) => !v)}
                  className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                    actSensitiveOnly
                      ? 'bg-amber-700 text-white border-amber-700'
                      : 'bg-slate-50 text-amber-800 border-amber-200 hover:bg-amber-50'
                  }`}
                >
                  {lang === 'bn' ? 'গুরুত্বপূর্ণ পরিবর্তন' : 'Sensitive Only'}
                </button>
                {activityYears.length > 0 && (
                  <select
                    value={actYearFilter}
                    onChange={(e) => setActYearFilter(e.target.value)}
                    aria-label={lang === 'bn' ? 'বছর আর্কাইভ' : 'Year Archive'}
                    className="min-h-[34px] px-2.5 py-1 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="all">{lang === 'bn' ? 'সব বছর' : 'All Years'}</option>
                    {activityYears.map((y) => (
                      <option key={y} value={y}>
                        {lang === 'bn' ? `${formatNumber(y, 'bn')} সাল` : y}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setActDateFilter((cur) => (cur === todayKey ? 'all' : todayKey))
                  }
                  className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                    actDateFilter === todayKey
                      ? 'bg-[#092C44] text-white border-[#092C44]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {lang === 'bn' ? 'শুধু আজ' : 'Today Only'}
                </button>
                {hasActiveActivityFilter && (
                  <button
                    type="button"
                    onClick={resetActivityFilters}
                    className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0f5838] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'CSV ডাউনলোড' : 'Export CSV'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              {/* Keyword Search */}
              <div className="relative lg:col-span-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={actSearch}
                  onChange={(e) => setActSearch(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'নাম, ইমেইল, শ্রেণি বা বিবরণ খুঁজুন...'
                      : 'Search actor, location, summary...'
                  }
                  className="w-full min-h-[38px] pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#092C44]"
                />
              </div>

              {/* When (Date) */}
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={actDateFilter === 'all' ? '' : actDateFilter}
                  onChange={(e) => setActDateFilter(e.target.value || 'all')}
                  aria-label={lang === 'bn' ? 'তারিখ' : 'Date'}
                  className="w-full min-h-[38px] px-2.5 py-2 text-xs font-mono-tabular bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#092C44]"
                />
              </div>

              {/* Who (User) */}
              <select
                value={actActorUid}
                onChange={(e) => setActActorUid(e.target.value)}
                aria-label={lang === 'bn' ? 'কে (ব্যবহারকারী)' : 'Who'}
                className="min-h-[38px] px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#092C44]"
              >
                <option value="all">
                  {lang === 'bn' ? 'সকল ব্যবহারকারী (কে)' : 'All Users (Who)'}
                </option>
                {currentUserUid && actActorUid === currentUserUid && (
                  <option value={currentUserUid}>
                    {lang === 'bn' ? 'শুধু আমার কার্যক্রম' : 'My Actions Only'}
                  </option>
                )}
                {uniqueActors.map((actor) => (
                  <option key={actor.uid} value={actor.uid}>
                    {actor.name} ({formatNumber(actor.count, lang)})
                  </option>
                ))}
              </select>

              {/* Where (Module) */}
              <select
                value={actModuleFilter}
                onChange={(e) => setActModuleFilter(e.target.value)}
                aria-label={lang === 'bn' ? 'কোথায় (বিভাগ)' : 'Where'}
                className="min-h-[38px] px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#092C44]"
              >
                <option value="all">
                  {lang === 'bn' ? 'সব স্থান / বিভাগ (কোথায়)' : 'All Modules (Where)'}
                </option>
                {activeModuleKeys.map((key) => (
                  <option key={key} value={key}>
                    {ACTIVITY_MODULE_LABELS[key][lang]}
                  </option>
                ))}
              </select>

              {/* What (Action Type) & Role */}
              <div className="flex gap-1.5">
                <select
                  value={actActionFilter}
                  onChange={(e) => setActActionFilter(e.target.value)}
                  aria-label={lang === 'bn' ? 'কাজের ধরন' : 'Action'}
                  className="w-full min-h-[38px] px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#092C44]"
                >
                  <option value="all">
                    {lang === 'bn' ? 'সব কাজ (কি)' : 'All Actions (What)'}
                  </option>
                  {activeActionTypes.map((key) => (
                    <option key={key} value={key}>
                      {ACTIVITY_ACTION_LABELS[key][lang]}
                    </option>
                  ))}
                </select>
                <select
                  value={actRoleFilter}
                  onChange={(e) => setActRoleFilter(e.target.value)}
                  aria-label={lang === 'bn' ? 'ভূমিকা / রোল' : 'Role'}
                  className="w-full min-h-[38px] px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#092C44]"
                >
                  <option value="all">
                    {lang === 'bn' ? 'সব রোল' : 'All Roles'}
                  </option>
                  {(Object.keys(ACTIVITY_ROLE_LABELS) as ActivityActorRole[])
                    .filter((r) => r !== 'viewer')
                    .map((r) => (
                      <option key={r} value={r}>
                        {ACTIVITY_ROLE_LABELS[r][lang]}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          </section>

          {/* Activity Audit Table & Cards */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden print-clean-container">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#136F46]" />
                <span>
                  {lang === 'bn'
                    ? 'পূর্ণ অ্যাক্টিভিটি অডিট — কে, কখন, কোথায়, কি করেছেন'
                    : 'Complete Activity Audit — Who, When, Where, What'}
                </span>
              </h3>
              <span className="text-xs font-mono-tabular text-slate-500">
                {formatNumber(filteredActivityLogs.length, lang)}{' '}
                {lang === 'bn' ? 'টি এন্ট্রি' : 'entries'}
              </span>
            </div>

            {filteredActivityLogs.length === 0 ? (
              <div className="p-8 text-center text-xs sm:text-sm text-slate-500 space-y-2">
                <p>
                  {activityLogs.length === 0
                    ? lang === 'bn'
                      ? 'এখনো কোনো অ্যাক্টিভিটি রেকর্ড তৈরি হয়নি। লগইন, নম্বর এন্ট্রি, ভর্তি বা যেকোনো কাজের সাথে সাথে স্বয়ংক্রিয়ভাবে এখানে তালিকা যুক্ত হবে।'
                      : 'No activity recorded yet. Actions like sign-in, marks entry, admissions, and updates appear here automatically.'
                    : lang === 'bn'
                      ? 'নির্বাচিত ফিল্টারে কোনো অ্যাক্টিভিটি লগ পাওয়া যায়নি।'
                      : 'No matching activity records for your selected filters.'}
                </p>
                {hasActiveActivityFilter && (
                  <button
                    type="button"
                    onClick={resetActivityFilters}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'সব ফিল্টার মুছুন' : 'Clear filters'}</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Desktop Structured Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                        <th className="py-3 pl-5 pr-3 whitespace-nowrap">
                          {lang === 'bn' ? 'কখন (তারিখ ও সময়)' : 'When (Date & Time)'}
                        </th>
                        <th className="py-3 px-3 whitespace-nowrap">
                          {lang === 'bn' ? 'কে (নাম, রোল ও ইমেইল)' : 'Who (User & Role)'}
                        </th>
                        <th className="py-3 px-3 whitespace-nowrap">
                          {lang === 'bn' ? 'কোথায় (বিভাগ / শ্রেণি)' : 'Where (Location)'}
                        </th>
                        <th className="py-3 pr-5 pl-3">
                          {lang === 'bn' ? 'কি (কাজ ও বিস্তারিত বিবরণ)' : 'What (Action & Summary)'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedActivityLogs.map((log) => {
                        const cls = log.classId ? classMap.get(log.classId) : undefined;
                        const roleText =
                          ACTIVITY_ROLE_LABELS[log.actorRole]?.[lang] || log.actorRole;
                        const actionText =
                          ACTIVITY_ACTION_LABELS[log.actionType]?.[lang] || log.actionType;
                        const moduleText =
                          ACTIVITY_MODULE_LABELS[log.moduleKey]?.[lang] || log.moduleKey;
                        const locText =
                          lang === 'bn'
                            ? log.locationBn
                            : log.locationEn || log.locationBn;
                        const sensitive = isSensitiveActivityAction(log.actionType);
                        return (
                          <tr key={log.id} className={`hover:bg-slate-50/70 align-top ${sensitive ? 'bg-amber-50/35' : ''}`}>
                            <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                              <p className="font-mono-tabular font-bold text-[#092C44]">
                                {log.dateKey} · {log.time24}
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {lang === 'bn'
                                  ? `${log.weekdayBn} · ${log.hijriDateLabel}`
                                  : parseDateKeyToLocalNoon(log.dateKey).toLocaleDateString('en-GB', { weekday: 'long' })}
                              </p>
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-bold text-slate-900">
                                {log.actorName}
                              </p>
                              <p className="text-[11px] text-slate-600 mt-0.5">
                                <span className="font-semibold text-indigo-800">
                                  {roleText}
                                </span>
                                {log.actorEmail ? ` · ${log.actorEmail}` : ''}
                              </p>
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-semibold text-slate-800 flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-[#136F46] shrink-0" />
                                <span>{locText || moduleText}</span>
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {moduleText}
                                {cls
                                  ? ` · ${lang === 'bn' ? cls.nameBn : cls.nameEn}`
                                  : ''}
                              </p>
                            </td>
                            <td className="py-3 pr-5 pl-3">
                              <p className={`font-semibold ${sensitive ? 'text-amber-800' : 'text-[#136F46]'}`}>
                                {actionText}
                                {sensitive ? (lang === 'bn' ? ' · গুরুত্বপূর্ণ' : ' · Sensitive') : ''}
                                {log.targetLabel ? ` — ${log.targetLabel}` : ''}
                              </p>
                              <p className="text-slate-700 mt-0.5 leading-relaxed">
                                {lang === 'bn'
                                  ? log.summaryBn
                                  : log.summaryEn || log.summaryBn}
                              </p>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Clean Card List */}
                <div className="md:hidden divide-y divide-slate-100">
                  {paginatedActivityLogs.map((log) => {
                    const cls = log.classId ? classMap.get(log.classId) : undefined;
                    const roleText =
                      ACTIVITY_ROLE_LABELS[log.actorRole]?.[lang] || log.actorRole;
                    const actionText =
                      ACTIVITY_ACTION_LABELS[log.actionType]?.[lang] || log.actionType;
                    const moduleText =
                      ACTIVITY_MODULE_LABELS[log.moduleKey]?.[lang] || log.moduleKey;
                    const locText =
                      lang === 'bn'
                        ? log.locationBn
                        : log.locationEn || log.locationBn;
                    const sensitive = isSensitiveActivityAction(log.actionType);
                    return (
                      <div key={log.id} className={`p-4 space-y-1.5 text-xs ${sensitive ? 'bg-amber-50/40' : ''}`}>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 font-mono-tabular">
                          <span className="font-bold text-[#092C44]">
                            {log.dateKey} · {log.time24}
                          </span>
                          <span>{roleText}</span>
                        </div>
                        <p className="font-bold text-slate-900 text-sm">
                          {log.actorName}
                          {log.actorEmail ? (
                            <span className="ml-1.5 text-xs font-normal text-slate-500">
                              ({log.actorEmail})
                            </span>
                          ) : null}
                        </p>
                        <p className={`text-xs font-semibold ${sensitive ? 'text-amber-800' : 'text-[#136F46]'}`}>
                          {locText || moduleText}
                          {cls ? ` · ${lang === 'bn' ? cls.nameBn : cls.nameEn}` : ''} —{' '}
                          {actionText}
                          {sensitive ? (lang === 'bn' ? ' · গুরুত্বপূর্ণ' : ' · Sensitive') : ''}
                        </p>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {lang === 'bn'
                            ? log.summaryBn
                            : log.summaryEn || log.summaryBn}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {filteredActivityLogs.length > actPageLimit && (
                  <div className="no-print p-4 border-t border-slate-100 text-center flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActPageLimit((cur) => cur + 50)}
                      className="min-h-[38px] px-5 py-2 text-xs font-bold text-[#092C44] bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200 cursor-pointer"
                    >
                      {lang === 'bn'
                        ? `আরও ৫০টি দেখুন (দেখানো হচ্ছে ${formatNumber(paginatedActivityLogs.length, 'bn')} / ${formatNumber(filteredActivityLogs.length, 'bn')})`
                        : `Load 50 more (${paginatedActivityLogs.length} / ${filteredActivityLogs.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActPageLimit(filteredActivityLogs.length)}
                      className="min-h-[38px] px-5 py-2 text-xs font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] cursor-pointer"
                    >
                      {lang === 'bn'
                        ? `সব ${formatNumber(filteredActivityLogs.length, 'bn')}টি দেখুন`
                        : `Show all ${filteredActivityLogs.length}`}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </>
      ) : (
        <>
          {/* Office Daily Register Controls */}
          <section className="no-print bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={selectedDateKey}
                  onChange={(e) => setSelectedDateKey(e.target.value || todayKey)}
                  className="px-3 py-2 text-xs font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(todayKey)}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    selectedDateKey === todayKey
                      ? 'bg-[#092C44] text-white border-[#092C44]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {lang === 'bn' ? 'আজকের তারিখ' : 'Today'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-500 mr-1">
                  {lang === 'bn' ? 'সক্রিয় তারিখসমূহ:' : 'Active Dates:'}
                </span>
                {recentActiveDates.map((dKey) => (
                  <button
                    key={dKey}
                    type="button"
                    onClick={() => setSelectedDateKey(dKey)}
                    className={`px-2.5 py-1 text-xs font-mono-tabular border rounded-md transition-colors cursor-pointer ${
                      selectedDateKey === dKey
                        ? 'bg-[#092C44] text-white border-[#092C44]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {dKey === todayKey
                      ? lang === 'bn'
                        ? `আজ (${dKey})`
                        : `Today (${dKey})`
                      : dKey}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Day Summary Metrics */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'bn' ? 'এই তারিখে নতুন ভর্তি' : 'New Admissions on Date'}
              </p>
              <p className="mt-2 font-mono-tabular text-3xl font-bold text-[#092C44]">
                {formatNumber(admissionsForDate.length, lang)}
              </p>
              <p className="mt-1 text-xs text-slate-500">{selectedDateKey}</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'bn' ? 'মোট অফিসিয়াল কার্যক্রম' : 'Total Logged Actions'}
              </p>
              <p className="mt-2 font-mono-tabular text-3xl font-bold text-slate-900">
                {formatNumber(logsForDate.length, lang)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {lang === 'bn'
                  ? selectedSnapshot.hijri.monthBn
                  : selectedSnapshot.hijri.monthEn}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'bn' ? 'ডকুমেন্ট / রেজাল্ট আপডেট' : 'Doc & Exam Updates'}
              </p>
              <p className="mt-2 font-mono-tabular text-3xl font-bold text-emerald-700">
                {formatNumber(
                  logsForDate.filter(
                    (l) => l.actionType === 'document' || l.actionType === 'exam'
                  ).length,
                  lang
                )}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {lang === 'bn' ? madrasaName : '24h Verified Log'}
              </p>
            </div>
          </section>

          {/* Admissions on Selected Date */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#092C44]" />
                <span>
                  {lang === 'bn'
                    ? `${selectedDateKey} তারিখে নতুন ভর্তিকৃত শিক্ষার্থী (${formatNumber(admissionsForDate.length, 'bn')} জন)`
                    : `Students Admitted on ${selectedDateKey} (${admissionsForDate.length})`}
                </span>
              </h3>
            </div>

            {admissionsForDate.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {lang === 'bn'
                  ? 'এই তারিখে কোনো নতুন শিক্ষার্থী ভর্তি নথিভুক্ত হয়নি।'
                  : 'No new student admissions recorded on this date.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pl-6 pr-3">
                        {lang === 'bn' ? 'সময় (২৪ ঘ.)' : 'Time (24h)'}
                      </th>
                      <th className="py-2.5 px-3">{lang === 'bn' ? 'রোল' : 'Roll'}</th>
                      <th className="py-2.5 px-3">
                        {lang === 'bn' ? 'শিক্ষার্থীর নাম' : 'Student Name'}
                      </th>
                      <th className="py-2.5 px-3">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
                      <th className="py-2.5 pr-6 pl-3">
                        {lang === 'bn'
                          ? 'অভিভাবক, সম্পর্ক ও ঠিকানা'
                          : 'Guardian & Address'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {admissionsForDate.map((s) => {
                      const cls = classMap.get(s.classId);
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pl-6 pr-3 font-mono-tabular text-slate-600">
                            {s.entryTime24 || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#092C44]">
                            {formatNumber(s.classRoll ?? s.admissionNo, lang)}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {lang === 'bn' ? s.nameBn : s.nameEn || s.nameBn}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : s.classId}
                          </td>
                          <td className="py-2.5 pr-6 pl-3 text-slate-600">
                            <div>
                              {s.guardianName}
                              {s.guardianRelation ? ` (${relationEn(s.guardianRelation, lang)})` : ''} ·{' '}
                              <span className="font-mono-tabular text-[#092C44]">
                                {s.guardianPhone?.trim() || (lang === 'bn' ? 'মোবাইল নেই' : 'No mobile')}
                              </span>
                            </div>
                            {s.address && (
                              <div className="text-xs text-slate-500 mt-0.5">
                                {s.address}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Chronological 24-hour Office Log */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#092C44]" />
                <span>
                  {lang === 'bn'
                    ? '২৪-ঘণ্টা অফিসিয়াল কার্যক্রমের ধারাবাহিক লগ'
                    : '24-Hour Chronological Activity Log'}
                </span>
              </h3>
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <CalendarDays className="w-3.5 h-3.5" />
                <span>{selectedDateKey}</span>
              </span>
            </div>

            {logsForDate.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {lang === 'bn'
                  ? 'এই তারিখে কোনো অফিসিয়াল এন্ট্রি বা আপডেট লগ নেই।'
                  : 'No office actions logged for this date.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {logsForDate.map((log) => (
                  <div
                    key={log.id}
                    className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-start gap-3">
                      <span className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-[#092C44] shrink-0 mt-0.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{log.time24}</span>
                      </span>
                      <div>
                        <p className="font-semibold text-slate-900">
                          {lang === 'bn' ? log.summaryBn : log.summaryEn || log.summaryBn}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {actionLabels[log.actionType][lang]}{lang === 'bn' && log.hijriDateLabel ? ` · ${log.hijriDateLabel}` : ''} ·{' '}
                          {log.actorEmail}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
