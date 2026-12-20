import { useMemo, useRef, useState } from 'react';
import { CalendarDays, Clock, FileText, Printer, Users } from 'lucide-react';
import {
  getDualCalendarSnapshot,
  parseDateKeyToLocalNoon,
  toLocalDateKey,
} from '../lib/calendar';
import { formatNumber } from '../lib/i18n';
import { getAssetUrl } from '../lib/appVersion';
import { triggerSmartPrint } from '../lib/printDocument';
import type {
  AcademicClass,
  DailyLog,
  LangMode,
  StudentAdmission,
} from '../types/madrasa';

interface DailyLogViewProps {
  madrasaName: string;
  classes: AcademicClass[];
  students: StudentAdmission[];
  dailyLogs: DailyLog[];
  hijriOffsetDays: number;
  lang: LangMode;
  onNotify?: (msg: string) => void;
}

export function DailyLogView({
  madrasaName,
  classes,
  students,
  dailyLogs,
  hijriOffsetDays,
  lang,
  onNotify,
}: DailyLogViewProps) {
  const todayKey = toLocalDateKey(new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const dailyReportRef = useRef<HTMLDivElement | null>(null);

  const selectedSnapshot = useMemo(() => {
    const dt = parseDateKeyToLocalNoon(selectedDateKey);
    return getDualCalendarSnapshot(dt, hijriOffsetDays);
  }, [selectedDateKey, hijriOffsetDays]);

  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c])),
    [classes]
  );

  const recentActiveDates = useMemo(() => {
    const set = new Set<string>([todayKey]);
    for (const log of dailyLogs) set.add(log.dateKey);
    for (const stu of students) {
      if (stu.admissionDate) set.add(stu.admissionDate);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a)).slice(0, 12);
  }, [dailyLogs, students, todayKey]);

  const logsForDate = useMemo(
    () => dailyLogs.filter((l) => l.dateKey === selectedDateKey),
    [dailyLogs, selectedDateKey]
  );

  const admissionsForDate = useMemo(
    () =>
      students.filter(
        (s) => s.admissionDate === selectedDateKey && s.studentType !== 'existing'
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

  return (
    <div ref={dailyReportRef} className="space-y-6">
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
              {lang === 'bn' ? 'দৈনিক কার্যক্রম ও রেজিস্টার প্রতিবেদন' : 'Daily Activity & Register Report'} · {selectedDateKey}
            </p>
          </div>
        </div>
      </div>
      {/* Dual Calendar Date Selector Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {lang === 'bn'
                ? '২৪-ঘণ্টা ক্যালেন্ডার আদর্শ · ইংরেজি ও আরবি (হিজরি) দৈনিক হিসাব'
                : '24-Hour Calendar Standard · Gregorian & Hijri Daily Register'}
            </p>
            <h2 className="font-display text-lg font-bold text-slate-900 mt-1">
              {lang === 'bn'
                ? selectedSnapshot.gregorian.fullBn
                : selectedSnapshot.gregorian.fullEn}
            </h2>
            <p className="text-sm font-semibold text-[#092C44] mt-0.5">
              {lang === 'bn'
                ? selectedSnapshot.hijri.fullBn
                : selectedSnapshot.hijri.fullEn}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2.5">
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
            <button
              type="button"
              onClick={() =>
                triggerSmartPrint({
                  targetElement: dailyReportRef.current,
                  title: `${madrasaName} - Daily_Report_${selectedDateKey}`,
                  lang,
                  onNotify,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'দৈনিক রিপোর্ট প্রিন্ট' : 'Print Day'}</span>
            </button>
          </div>
        </div>

        {/* Quick Date Chips */}
        <div className="no-print pt-4 flex flex-wrap items-center gap-2">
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
            {lang === 'bn' ? selectedSnapshot.hijri.monthBn : selectedSnapshot.hijri.monthEn}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">
            {lang === 'bn' ? 'ডকুমেন্ট / রেজাল্ট আপডেট' : 'Doc & Exam Updates'}
          </p>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-emerald-700">
            {formatNumber(
              logsForDate.filter((l) => l.actionType === 'document' || l.actionType === 'exam')
                .length,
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
                  <th className="py-2.5 pl-6 pr-3">{lang === 'bn' ? 'সময় (২৪ ঘ.)' : 'Time (24h)'}</th>
                  <th className="py-2.5 px-3">{lang === 'bn' ? 'রোল' : 'Roll'}</th>
                  <th className="py-2.5 px-3">{lang === 'bn' ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                  <th className="py-2.5 px-3">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
                  <th className="py-2.5 pr-6 pl-3">{lang === 'bn' ? 'অভিভাবক, সম্পর্ক ও ঠিকানা' : 'Guardian & Address'}</th>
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
                          {s.guardianRelation ? ` (${s.guardianRelation})` : ''} ·{' '}
                          <span className="font-mono-tabular text-[#092C44]">{s.guardianPhone}</span>
                        </div>
                        {s.address && (
                          <div className="text-xs text-slate-500 mt-0.5">{s.address}</div>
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
                      {lang === 'bn' ? log.summaryBn : log.summaryEn}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {actionLabels[log.actionType][lang]} · {log.hijriDateLabel} ·{' '}
                      {log.actorEmail}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
