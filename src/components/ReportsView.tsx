import { useMemo, useRef, useState } from 'react';
import { Award, BarChart3, Copy, Download, FileText, MessageCircle, Printer, QrCode, Receipt, Users } from 'lucide-react';
import { formatNumber } from '../lib/i18n';
import { getFeeHeadLabel } from '../lib/feeLedger';
import { buildPeriodReport, type ReportPeriodMode } from '../lib/monthlyReport';
import { formatReceiptNo } from '../lib/accounts';
import { getAssetUrl } from '../lib/appVersion';
import { exportPrintableHtmlFile, triggerSmartPrint } from '../lib/printDocument';
import {
  buildFeeReminderText,
  buildSmsReminderUrl,
  buildWhatsAppReminderUrl,
} from '../lib/v2/annualAudit';
import { AnnualAuditPanel } from './v2/AnnualAuditPanel';
import { DigitalCardsHub } from './v2/DigitalCardsHub';
import type {
  AcademicClass,
  AccountEntry,
  ExamScheduleEntry,
  FeePayment,
  LangMode,
  StudentAdmission,
} from '../types/madrasa';

interface ReportsViewProps {
  lang: LangMode;
  madrasaNameBn: string;
  madrasaNameEn: string;
  academicYear: string;
  classes: AcademicClass[];
  students: StudentAdmission[];
  feePayments: FeePayment[];
  accountEntries: AccountEntry[];
  examSchedules?: ExamScheduleEntry[];
  onNotify?: (msg: string) => void;
}

type DocKind = 'admission_receipt' | 'transfer' | 'testimonial';
type ReportTab = 'summary' | 'annual_audit' | 'dues' | 'receipts' | 'cards';

const DOC_LABELS: Record<DocKind, { bn: string; en: string }> = {
  admission_receipt: { bn: 'ভর্তি নিশ্চিতকরণ রসিদ', en: 'Admission confirmation receipt' },
  transfer: { bn: 'ছাড়পত্র', en: 'Transfer certificate' },
  testimonial: { bn: 'প্রশংসাপত্র', en: 'Testimonial' },
};

const FEE_TYPE_LABELS: Record<string, { bn: string; en: string }> = {
  monthly: { bn: 'মাসিক বেতন', en: 'Monthly Tuition' },
  admission: { bn: 'ভর্তি ফি', en: 'Admission Fee' },
  session: { bn: 'সেশন ফি', en: 'Session Fee' },
  development: { bn: 'উন্নয়ন ফি', en: 'Development Fee' },
  exam: { bn: 'পরীক্ষা ফি', en: 'Exam Fee' },
  other: { bn: 'অন্যান্য ফি', en: 'Other' },
};

const todayKey = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

export function ReportsView({
  lang,
  madrasaNameBn,
  madrasaNameEn,
  academicYear,
  classes,
  students,
  feePayments,
  accountEntries,
  examSchedules = [],
  onNotify,
}: ReportsViewProps) {
  const bn = lang === 'bn';
  const today = todayKey();
  const [docKind, setDocKind] = useState<DocKind>('admission_receipt');
  const [studentId, setStudentId] = useState('');
  const [periodMode, setPeriodMode] = useState<ReportPeriodMode>('month');
  const [selectedDay, setSelectedDay] = useState(today);
  const [selectedMonth, setSelectedMonth] = useState(today.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(today.slice(0, 4));
  const [reportTab, setReportTab] = useState<ReportTab>('summary');
  const [dueClassFilter, setDueClassFilter] = useState<string>('all');
  const [includeAppGuide, setIncludeAppGuide] = useState(true);

  const docRef = useRef<HTMLDivElement>(null);
  const reportRef = useRef<HTMLDivElement>(null);
  const duesRef = useRef<HTMLDivElement>(null);
  const receiptsRef = useRef<HTMLDivElement>(null);

  const activeStudents = useMemo(
    () =>
      students
        .filter(
          (s) =>
            s.enrollmentStatus !== 'archived' &&
            s.enrollmentStatus !== 'dropped' &&
            s.enrollmentStatus !== 'transferred'
        )
        .sort((a, b) => a.nameBn.localeCompare(b.nameBn, 'bn')),
    [students]
  );
  const studentMap = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students]
  );
  const student = activeStudents.find((s) => s.id === studentId) || null;
  const classOf = (classId: string) => classes.find((c) => c.id === classId);
  const classLabel = (classId: string) => {
    const cls = classOf(classId);
    return cls ? (bn ? cls.nameBn : cls.nameEn || cls.nameBn) : classId;
  };
  const money = (value: number) => `৳${formatNumber(Math.round(value), lang)}`;
  const num = (value: number) => formatNumber(value, lang);

  const periodKey =
    periodMode === 'day'
      ? selectedDay
      : periodMode === 'year'
        ? selectedYear
        : selectedMonth;

  const periodTitle =
    periodMode === 'day'
      ? bn
        ? `দৈনিক রিপোর্ট (${selectedDay})`
        : `Daily Report (${selectedDay})`
      : periodMode === 'year'
        ? bn
          ? `বার্ষিক রিপোর্ট (${formatNumber(selectedYear, 'bn')})`
          : `Annual Report (${selectedYear})`
        : bn
          ? `মাসিক রিপোর্ট (${selectedMonth})`
          : `Monthly Report (${selectedMonth})`;

  const admissionPaid = useMemo(() => {
    if (!student) return 0;
    return feePayments
      .filter((p) => p.studentId === student.id && p.feeType === 'admission')
      .reduce((sum, p) => sum + Math.round(Number(p.paidAmount) || 0), 0);
  }, [student, feePayments]);
  const admissionFee = student ? classOf(student.classId)?.admissionFee || 0 : 0;

  const report = useMemo(
    () =>
      buildPeriodReport({
        periodMode,
        periodKey,
        academicYear: periodMode === 'year' ? selectedYear : academicYear,
        students,
        classes,
        feePayments,
        accountEntries,
      }),
    [periodMode, periodKey, selectedYear, academicYear, students, classes, feePayments, accountEntries]
  );

  const filteredDueStudents = useMemo(() => {
    if (dueClassFilter === 'all') return report.dueStudents;
    return report.dueStudents.filter((row) => row.classId === dueClassFilter);
  }, [report.dueStudents, dueClassFilter]);

  const filteredDueTotal = useMemo(
    () => filteredDueStudents.reduce((sum, row) => sum + row.dueAmount, 0),
    [filteredDueStudents]
  );

  const chartMax = useMemo(() => {
    let maxVal = 0;
    for (const row of report.byClass) {
      maxVal = Math.max(maxVal, row.feeCollected, row.dues);
    }
    return maxVal > 0 ? maxVal : 1;
  }, [report.byClass]);

  const yearOptions = useMemo(() => {
    const set = new Set<string>([
      today.slice(0, 4),
      String(Number(today.slice(0, 4)) - 1),
      String(Number(today.slice(0, 4)) + 1),
    ]);
    if (academicYear && /^\d{4}/.test(academicYear)) set.add(academicYear.slice(0, 4));
    for (const p of feePayments) {
      if (p.dateKey && /^\d{4}/.test(p.dateKey)) set.add(p.dateKey.slice(0, 4));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [today, academicYear, feePayments]);

  const inputClass =
    'w-full min-h-[46px] px-3 py-2 text-base bg-slate-50 border border-slate-200 rounded-lg focus:border-[#092C44] focus:outline-none';

  const docBody = () => {
    if (!student) return '';
    const name = bn ? student.nameBn : student.nameEn || student.nameBn;
    const cls = classLabel(student.classId);
    if (docKind === 'admission_receipt') {
      return bn
        ? `এতদ্বারা নিশ্চিত করা যাচ্ছে যে, ${name} ${academicYear} শিক্ষাবর্ষে ${cls} শ্রেণিতে ভর্তি হয়েছে।`
        : `This confirms that ${name} has been admitted to ${cls} for the ${academicYear} academic year.`;
    }
    if (docKind === 'transfer') {
      return bn
        ? `এতদ্বারা প্রত্যয়ন করা যাচ্ছে যে, ${name} অত্র মাদ্রাসার ${cls} শ্রেণির শিক্ষার্থী ছিল। তাকে ছাড়পত্র প্রদান করা হলো।`
        : `This certifies that ${name} was a student of ${cls} at this madrasa and is hereby granted transfer.`;
    }
    return bn
      ? `এতদ্বারা প্রত্যয়ন করা যাচ্ছে যে, ${name} অত্র মাদ্রাসার ${cls} শ্রেণির শিক্ষার্থী। তার আচরণ ও চরিত্র সন্তোষজনক। তার উজ্জ্বল ভবিষ্যৎ কামনা করি।`
      : `This certifies that ${name} is a student of ${cls} at this madrasa. Their conduct and character are satisfactory. We wish them a bright future.`;
  };

  return (
    <div className="space-y-6">
      {/* Main Period Report Section: Day / Month / Year + Class Chart + Due List + Receipt History */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#092C44] flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#136F46]" />
              <span>{bn ? 'আর্থিক প্রতিবেদন, বকেয়া তালিকা ও রসিদ নিবন্ধন' : 'Financial Reports, Dues & Receipt Register'}</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              {bn
                ? 'দৈনিক, মাসিক ও বার্ষিক আয়-ব্যয় প্রতিবেদন, শ্রেণিভিত্তিক তুলনামূলক চিত্র ও মুদ্রণযোগ্য তালিকা'
                : 'Daily, monthly, and annual collection reports, class-wise chart, and printable lists'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Day / Month / Year Segmented Control */}
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80">
              {(
                [
                  { id: 'day', bn: 'দৈনিক', en: 'Day' },
                  { id: 'month', bn: 'মাসিক', en: 'Month' },
                  { id: 'year', bn: 'বার্ষিক', en: 'Year' },
                ] as Array<{ id: ReportPeriodMode; bn: string; en: string }>
              ).map((opt) => {
                const active = periodMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPeriodMode(opt.id)}
                    className={`min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#092C44] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#092C44]'
                    }`}
                  >
                    {bn ? opt.bn : opt.en}
                  </button>
                );
              })}
            </div>

            {periodMode === 'day' && (
              <input
                type="date"
                value={selectedDay}
                onChange={(e) => setSelectedDay(e.target.value)}
                aria-label={bn ? 'তারিখ নির্বাচন করুন' : 'Select date'}
                className="min-h-[42px] px-3 py-1.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl"
              />
            )}
            {periodMode === 'month' && (
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label={bn ? 'মাস নির্বাচন করুন' : 'Select month'}
                className="min-h-[42px] px-3 py-1.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl"
              />
            )}
            {periodMode === 'year' && (
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                aria-label={bn ? 'বছর নির্বাচন করুন' : 'Select year'}
                className="min-h-[42px] px-3 py-1.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {bn ? `${formatNumber(y, 'bn')} শিক্ষাবর্ষ` : y}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Report Sub-tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'summary', icon: BarChart3, label: bn ? 'সারসংক্ষেপ ও পরিসংখ্যান' : 'Summary & Chart' },
              { id: 'annual_audit', icon: FileText, label: bn ? 'বার্ষিক হিসাব অডিট' : 'Annual Audit' },
              {
                id: 'dues',
                icon: Users,
                label: bn
                  ? `বকেয়া তালিকা (${formatNumber(report.dueStudents.length, 'bn')})`
                  : `Due List (${report.dueStudents.length})`,
              },
              {
                id: 'receipts',
                icon: Receipt,
                label: bn
                  ? `রসিদ নিবন্ধন (${formatNumber(report.receipts.length, 'bn')})`
                  : `Receipts (${report.receipts.length})`,
              },
              { id: 'cards', icon: QrCode, label: bn ? 'আইডি কার্ড ও কিউআর সনদ' : 'ID Cards & QR' },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = reportTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setReportTab(t.id)}
                className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl border transition-colors cursor-pointer whitespace-nowrap crest-press ${
                  active
                    ? 'bg-[#136F46] text-white border-[#136F46]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: SUMMARY & CLASS-WISE CHART */}
        {reportTab === 'summary' && (
          <div className="space-y-4">
            <div ref={reportRef} className="print-clean-container bg-white text-slate-900 space-y-5">
              <div className="border-b border-slate-200 pb-3 flex items-center gap-3">
                <img
                  src={getAssetUrl('assets/madrasa-logo.png')}
                  alt={madrasaNameBn}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 object-contain shrink-0"
                />
                <div>
                  <p className="font-display text-lg sm:text-xl font-bold text-[#092C44]">
                    {bn ? madrasaNameBn : madrasaNameEn || madrasaNameBn}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-600">
                    {periodTitle} · {bn ? 'শিক্ষাবর্ষ' : 'Academic year'} {bn ? formatNumber(academicYear, 'bn') : academicYear}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: bn ? 'বেতন ও ফি আদায়' : 'Fees Collected', value: money(report.feeCollected), tone: 'text-[#136F46]' },
                  { label: bn ? 'খাতার আয় (ফি ছাড়া)' : 'Ledger Income (excl. fees)', value: money(report.otherIncome), tone: 'text-[#092C44]' },
                  { label: bn ? 'মোট আয় (ফি + খাতার আয়, একবার)' : 'Total Income (fees + ledger, once)', value: money(report.income), tone: 'text-[#092C44]' },
                  { label: bn ? 'মোট ছাড় (আদায় নয়)' : 'Total Waiver (not collected)', value: money(report.feeWaiver), tone: 'text-[#092C44]' },
                  { label: bn ? (periodMode === 'year' ? 'অনাদায়ী বকেয়া (নথিভুক্ত)' : 'অনাদায়ী বকেয়া (চলতি মাসসহ)') : periodMode === 'year' ? 'Dues Outstanding (recorded)' : 'Dues Outstanding (incl. current month)', value: money(report.duesOutstanding), tone: 'text-amber-700' },
                  { label: bn ? 'মোট ব্যয়' : 'Expense', value: money(report.expense), tone: 'text-red-700' },
                  { label: bn ? 'নিট স্থিতি (আয় − ব্যয়)' : 'Net Balance', value: money(report.balance), tone: report.balance >= 0 ? 'text-[#136F46]' : 'text-red-700' },
                  { label: bn ? 'নতুন ভর্তি' : 'New Admissions', value: num(report.newAdmissions), tone: 'text-[#092C44]' },
                  { label: bn ? 'মোট নিয়মিত শিক্ষার্থী' : 'Active Students', value: num(report.totalStudents), tone: 'text-[#092C44]' },
                  { label: bn ? 'ইস্যুকৃত রসিদ সংখ্যা' : 'Receipts Issued', value: num(report.receipts.length), tone: 'text-[#092C44]' },
                ].map((card) => (
                  <div key={card.label} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <p className="text-xs sm:text-sm font-semibold text-slate-600">{card.label}</p>
                    <p className={`text-xl sm:text-2xl font-mono-tabular font-bold mt-1 ${card.tone}`}>{card.value}</p>
                  </div>
                ))}
              </div>

              {/* Class-wise Fee Collection vs Dues Bar Chart */}
              {report.byClass.length > 0 && (
                <div className="rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-sm sm:text-base font-bold text-[#092C44]">
                      {bn ? 'ক্লাসভিত্তিক ফি আদায় ও বকেয়ার গ্রাফ' : 'Class-wise Collection vs Dues Chart'}
                    </h3>
                    <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-sm bg-[#136F46] inline-block" aria-hidden="true" />
                        {bn ? 'আদায়' : 'Collected'}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-sm bg-[#E5A913] inline-block" aria-hidden="true" />
                        {bn ? 'বকেয়া' : 'Dues'}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {report.byClass.map((row) => {
                      const collectedPct = Math.max(0, Math.min(100, Math.round((Math.max(0, row.feeCollected) / chartMax) * 100)));
                      const duesPct = Math.max(0, Math.min(100, Math.round((Math.max(0, row.dues) / chartMax) * 100)));
                      return (
                        <div key={row.classId} className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="font-bold text-[#092C44]">
                              {classLabel(row.classId)}{' '}
                              <span className="font-normal text-slate-500">
                                ({num(row.students)} {bn ? 'জন' : 'stu'})
                              </span>
                            </span>
                            <span className="font-mono-tabular text-xs sm:text-sm text-slate-700">
                              <span className="text-[#136F46] font-bold">{money(row.feeCollected)}</span>
                              {' · '}
                              <span className="text-amber-700 font-semibold">{money(row.dues)}</span>
                            </span>
                          </div>
                          <div className="space-y-1">
                            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#136F46] rounded-full transition-all duration-300"
                                style={{ width: `${row.feeCollected > 0 ? Math.max(3, collectedPct) : 0}%` }}
                              />
                            </div>
                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#E5A913] rounded-full transition-all duration-300"
                                style={{ width: `${row.dues > 0 ? Math.max(3, duesPct) : 0}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {report.byClass.length > 0 && (
                <>
                  <div className="md:hidden print:hidden divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                    {report.byClass.map((row) => (
                      <div key={row.classId} className="p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900">{classLabel(row.classId)}</span>
                          <span className="text-xs font-mono-tabular text-slate-500">
                            {num(row.students)} {bn ? 'জন' : 'stu'} · {bn ? 'নতুন' : 'new'} {num(row.newAdmissions)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs font-mono-tabular">
                          <div className="rounded bg-emerald-50 border border-emerald-200 px-2 py-1 flex items-center justify-between gap-1">
                            <span className="font-sans text-[#0F5A38]">{bn ? 'আদায়' : 'Collected'}</span>
                            <span className="font-bold text-[#136F46]">{money(row.feeCollected)}</span>
                          </div>
                          <div className="rounded bg-amber-50 border border-amber-200 px-2 py-1 flex items-center justify-between gap-1">
                            <span className="font-sans text-amber-900">{bn ? 'বকেয়া' : 'Dues'}</span>
                            <span className="font-bold text-amber-800">{money(row.dues)}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="hidden md:block print:block overflow-x-auto">
                    <table className="w-full text-xs sm:text-base">
                      <thead>
                        <tr className="border-b-2 border-slate-300 text-left text-[#092C44]">
                          <th className="py-2 pr-3">{bn ? 'শ্রেণি' : 'Class'}</th>
                          <th className="py-2 pr-3 text-right">{bn ? 'শিক্ষার্থী' : 'Students'}</th>
                          <th className="py-2 pr-3 text-right">{bn ? 'নতুন ভর্তি' : 'New'}</th>
                          <th className="py-2 pr-3 text-right">{bn ? 'আদায়' : 'Collected'}</th>
                          <th className="py-2 text-right">{bn ? 'বকেয়া' : 'Dues'}</th>
                        </tr>
                      </thead>
                      <tbody className="font-mono-tabular">
                        {report.byClass.map((row) => (
                          <tr key={row.classId} className="border-b border-slate-100 hover:bg-slate-50/70">
                            <td className="py-2 pr-3 font-sans font-semibold text-slate-900">{classLabel(row.classId)}</td>
                            <td className="py-2 pr-3 text-right">{num(row.students)}</td>
                            <td className="py-2 pr-3 text-right">{num(row.newAdmissions)}</td>
                            <td className="py-2 pr-3 text-right text-[#136F46] font-semibold">{money(row.feeCollected)}</td>
                            <td className="py-2 text-right text-amber-700 font-semibold">{money(row.dues)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  exportPrintableHtmlFile(
                    reportRef.current,
                    periodTitle,
                    lang,
                    onNotify
                  )
                }
                className="min-h-[50px] px-4 py-3 text-base font-bold rounded-xl bg-white border border-slate-300 text-[#092C44] hover:bg-slate-50 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Download className="w-5 h-5" />
                {bn ? 'ফাইল ডাউনলোড (.html / PDF)' : 'Download Document'}
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSmartPrint({
                    targetElement: reportRef.current,
                    title: periodTitle,
                    lang,
                    onNotify,
                  })
                }
                className="min-h-[50px] px-4 py-3 text-base font-bold rounded-xl bg-[#092C44] text-white hover:bg-[#0E3D5E] cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Printer className="w-5 h-5" />
                {bn ? 'আর্থিক প্রতিবেদন মুদ্রণ / PDF' : 'Print Report / Save PDF'}
              </button>
            </div>
          </div>
        )}

        {/* TAB: ANNUAL FINANCIAL AUDIT (v2.00) */}
        {reportTab === 'annual_audit' && (
          <AnnualAuditPanel
            lang={lang}
            madrasaName={bn ? madrasaNameBn : madrasaNameEn || madrasaNameBn}
            academicYear={academicYear}
            feePayments={feePayments}
            accountEntries={accountEntries}
            onNotify={onNotify}
          />
        )}

        {/* TAB: DIGITAL CARDS & QR CERTIFICATES (v2.00) */}
        {reportTab === 'cards' && (
          <DigitalCardsHub
            lang={lang}
            madrasaNameBn={madrasaNameBn}
            madrasaNameEn={madrasaNameEn}
            academicYear={academicYear}
            classes={classes}
            students={students}
            examSchedules={examSchedules}
            showPrivateContact={true}
            onNotify={onNotify}
          />
        )}

        {/* TAB 2: PRINTABLE DUE LIST */}
        {reportTab === 'dues' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={dueClassFilter}
                  onChange={(e) => setDueClassFilter(e.target.value)}
                  aria-label={bn ? 'শ্রেণি অনুযায়ী বাছাই করুন' : 'Filter by class'}
                  className="min-h-[44px] px-3 py-2 text-sm font-semibold bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="all">{bn ? 'সকল শ্রেণি' : 'All Classes'}</option>
                  {[...classes].sort((a, b) => a.order - b.order).map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {bn ? cls.nameBn : cls.nameEn || cls.nameBn}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeAppGuide}
                    onChange={(e) => setIncludeAppGuide(e.target.checked)}
                    className="w-4 h-4 accent-[#136F46] cursor-pointer"
                  />
                  <span>
                    {bn ? 'বার্তায় অ্যাপ ডাউনলোড গাইড যুক্ত করুন' : 'Include app download guide'}
                  </span>
                </label>
              </div>
              <p className="text-sm font-bold text-amber-800 font-mono-tabular">
                {bn
                  ? `মোট ${num(filteredDueStudents.length)} জন · সর্বমোট বকেয়া: ${money(filteredDueTotal)}`
                  : `${filteredDueStudents.length} students · Total Due: ${money(filteredDueTotal)}`}
              </p>
            </div>

            <div ref={duesRef} className="print-clean-container bg-white text-slate-900 space-y-3">
              <div className="border-b border-slate-200 pb-2.5 flex items-center gap-3">
                <img
                  src={getAssetUrl('assets/madrasa-logo.png')}
                  alt={madrasaNameBn}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 object-contain shrink-0"
                />
                <div>
                  <p className="font-display text-base sm:text-lg font-bold text-[#092C44]">
                    {bn ? madrasaNameBn : madrasaNameEn || madrasaNameBn}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-600">
                    {bn ? 'অফিসিয়াল বকেয়া ফি তালিকা' : 'Outstanding Dues List'} ·{' '}
                    {dueClassFilter === 'all' ? (bn ? 'সকল শ্রেণি' : 'All Classes') : classLabel(dueClassFilter)} ·{' '}
                    {today}
                  </p>
                </div>
              </div>
              {filteredDueStudents.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  {bn ? 'নির্বাচিত শ্রেণিতে কোনো শিক্ষার্থীর বকেয়া নেই।' : 'No students with outstanding dues.'}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-base">
                    <thead>
                      <tr className="border-b-2 border-slate-300 text-left text-[#092C44]">
                        <th className="py-2 pr-3">{bn ? 'নাম' : 'Name'}</th>
                        <th className="py-2 pr-3">{bn ? 'শ্রেণি' : 'Class'}</th>
                        <th className="py-2 pr-3 text-right">{bn ? 'রোল' : 'Roll'}</th>
                        <th className="py-2 pr-3">{bn ? 'মোবাইল' : 'Phone'}</th>
                        <th className="py-2 pr-3 text-right">{bn ? 'বকেয়া' : 'Due'}</th>
                        <th className="no-print py-2 text-right">{bn ? 'তাগাদা' : 'Remind'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDueStudents.map((row) => {
                        const msgText = buildFeeReminderText({
                          madrasaName: bn ? madrasaNameBn : madrasaNameEn || madrasaNameBn,
                          studentName: bn ? row.nameBn : row.nameEn,
                          className: classLabel(row.classId),
                          roll: row.classRoll,
                          dueAmount: row.dueAmount,
                          lang,
                          includeAppGuide,
                        });
                        const smsText = buildFeeReminderText({
                          madrasaName: bn ? madrasaNameBn : madrasaNameEn || madrasaNameBn,
                          studentName: bn ? row.nameBn : row.nameEn,
                          className: classLabel(row.classId),
                          roll: row.classRoll,
                          dueAmount: row.dueAmount,
                          lang,
                          includeAppGuide,
                          compactGuide: true,
                        });
                        const waUrl = buildWhatsAppReminderUrl(row.guardianPhone, msgText);
                        const smsUrl = buildSmsReminderUrl(row.guardianPhone, smsText);
                        return (
                          <tr key={row.studentId} className="border-b border-slate-100">
                            <td className="py-2 pr-3 font-semibold text-slate-900">{bn ? row.nameBn : row.nameEn}</td>
                            <td className="py-2 pr-3">{classLabel(row.classId)}</td>
                            <td className="py-2 pr-3 text-right font-mono-tabular">{row.classRoll ? num(row.classRoll) : '—'}</td>
                            <td className="py-2 pr-3 font-mono-tabular text-slate-700">{row.guardianPhone || '—'}</td>
                            <td className="py-2 pr-3 text-right font-mono-tabular font-bold text-amber-800">{money(row.dueAmount)}</td>
                            <td className="no-print py-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {waUrl && (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2 py-1 text-[11px] font-bold text-white bg-[#136F46] rounded-md hover:bg-[#0f5838]"
                                    title="WhatsApp"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5 inline-block" />
                                  </a>
                                )}
                                {smsUrl && (
                                  <a
                                    href={smsUrl}
                                    className="px-2 py-1 text-[11px] font-bold text-[#092C44] bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200"
                                    title="SMS"
                                  >
                                    SMS
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(msgText).catch(() => undefined);
                                    onNotify?.(bn ? 'বকেয়া তাগাদা মেসেজ কপি হয়েছে' : 'Reminder message copied');
                                  }}
                                  className="p-1 text-slate-600 hover:text-[#092C44] rounded-md cursor-pointer"
                                  title={bn ? 'মেসেজ কপি' : 'Copy text'}
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  exportPrintableHtmlFile(
                    duesRef.current,
                    bn ? `বকেয়া তালিকা - ${today}` : `Dues List - ${today}`,
                    lang,
                    onNotify
                  )
                }
                className="min-h-[50px] px-4 py-3 text-base font-bold rounded-xl bg-white border border-slate-300 text-[#092C44] hover:bg-slate-50 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Download className="w-5 h-5" />
                {bn ? 'ফাইল ডাউনলোড' : 'Download File'}
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSmartPrint({
                    targetElement: duesRef.current,
                    title: bn ? `বকেয়া তালিকা - ${today}` : `Dues List - ${today}`,
                    lang,
                    onNotify,
                  })
                }
                className="min-h-[50px] px-4 py-3 text-base font-bold rounded-xl bg-[#092C44] text-white hover:bg-[#0E3D5E] cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Printer className="w-5 h-5" />
                {bn ? 'বকেয়া তালিকা মুদ্রণ / PDF' : 'Print Due List / Save PDF'}
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: PRINTABLE RECEIPT HISTORY */}
        {reportTab === 'receipts' && (
          <div className="space-y-4">
            <div ref={receiptsRef} className="print-clean-container bg-white text-slate-900 space-y-3">
              <div className="border-b border-slate-200 pb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <img
                    src={getAssetUrl('assets/madrasa-logo.png')}
                    alt={madrasaNameBn}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 object-contain shrink-0"
                  />
                  <div>
                    <p className="font-display text-base sm:text-lg font-bold text-[#092C44]">
                      {bn ? madrasaNameBn : madrasaNameEn || madrasaNameBn}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-600">
                      {periodMode === 'day'
                        ? bn
                          ? `আজকের / নির্বাচিত দিনের রসিদ (${periodKey})`
                          : `Receipts for day (${periodKey})`
                        : periodMode === 'year'
                          ? bn
                            ? `বার্ষিক রসিদ তালিকা (${formatNumber(periodKey, 'bn')})`
                            : `Annual receipts (${periodKey})`
                          : bn
                            ? `মাসিক রসিদ তালিকা (${periodKey})`
                            : `Monthly receipts (${periodKey})`}
                    </p>
                  </div>
                </div>
                <p className="text-sm font-bold text-[#136F46] font-mono-tabular">
                  {bn ? `মোট আদায়: ${money(report.feeCollected)} (${num(report.receipts.length)}টি রসিদ)` : `Total Collected: ${money(report.feeCollected)} (${report.receipts.length} receipts)`}
                </p>
              </div>
              {report.receipts.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  {bn ? 'নির্বাচিত সময়ে কোনো রসিদ পাওয়া যায়নি।' : 'No receipts found for the selected period.'}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-base">
                    <thead>
                      <tr className="border-b-2 border-slate-300 text-left text-[#092C44]">
                        <th className="py-2 pr-3">{bn ? 'রসিদ নং' : 'Receipt No.'}</th>
                        <th className="py-2 pr-3">{bn ? 'তারিখ' : 'Date'}</th>
                        <th className="py-2 pr-3">{bn ? 'শিক্ষার্থী' : 'Student'}</th>
                        <th className="py-2 pr-3">{bn ? 'আদায়ের খাত' : 'Fee Head'}</th>
                        <th className="py-2 pr-3">{bn ? 'মাস / সময়কাল' : 'Month / Period'}</th>
                        <th className="py-2 pr-3 text-right">{bn ? 'পরিমাণ (৳)' : 'Amount'}</th>
                        <th className="no-print py-2 text-right">{bn ? 'পাঠান' : 'Share'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.receipts.map((p) => {
                        const stu = studentMap.get(p.studentId);
                        const ftFallback = FEE_TYPE_LABELS[p.feeType] || { bn: p.feeType, en: p.feeType };
                        const feeHeadText =
                          p.feeType === 'monthly' || p.feeType === 'exam' || p.feeType === 'admission'
                            ? getFeeHeadLabel(
                                {
                                  feeType: p.feeType,
                                  periodKey: p.periodKey,
                                  periodLabelBn: p.periodLabelBn,
                                },
                                lang
                              )
                            : bn
                              ? ftFallback.bn
                              : ftFallback.en;
                        const receiptCode = formatReceiptNo(p);
                        const stuDisplayName = stu ? (bn ? stu.nameBn : stu.nameEn || stu.nameBn) : p.studentId;
                        const shareText = bn
                          ? `আসসালামু আলাইকুম। ${madrasaNameBn} — রসিদ নং: ${receiptCode}\nশিক্ষার্থী: ${stuDisplayName} (${classLabel(p.classId)})\nখাত: ${feeHeadText}\nতারিখ: ${p.dateKey || '—'}\nপরিশোধিত: ৳${formatNumber(Math.round(p.paidAmount || 0), 'bn')}। জাযাকাল্লাহু খাইরান।`
                          : `Assalamu Alaikum. ${madrasaNameEn || madrasaNameBn} — Receipt: ${receiptCode}\nStudent: ${stuDisplayName} (${classLabel(p.classId)})\nHead: ${feeHeadText}\nDate: ${p.dateKey || '—'}\nPaid: BDT ${Math.round(p.paidAmount || 0)}. JazakAllah Khair.`;
                        const waReceiptUrl = buildWhatsAppReminderUrl(stu?.guardianPhone, shareText);
                        const smsReceiptUrl = buildSmsReminderUrl(stu?.guardianPhone, shareText);
                        return (
                          <tr key={p.id} className="border-b border-slate-100">
                            <td className="py-2 pr-3 font-mono-tabular font-semibold text-[#092C44] whitespace-nowrap">
                              {receiptCode}
                            </td>
                            <td className="py-2 pr-3 font-mono-tabular text-slate-600 whitespace-nowrap">{p.dateKey || '—'}</td>
                            <td className="py-2 pr-3 font-semibold text-slate-900">
                              {stuDisplayName}
                              <span className="ml-1.5 text-xs font-normal text-slate-500">
                                ({classLabel(p.classId)})
                              </span>
                            </td>
                            <td className="py-2 pr-3 font-semibold text-[#092C44]">{feeHeadText}</td>
                            <td className="py-2 pr-3 text-slate-700">
                              {(bn ? p.periodLabelBn : p.periodLabelEn) || '—'}
                            </td>
                            <td className="py-2 pr-3 text-right font-mono-tabular font-bold text-[#136F46] whitespace-nowrap">
                              {money(p.paidAmount)}
                            </td>
                            <td className="no-print py-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {waReceiptUrl && (
                                  <a
                                    href={waReceiptUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2 py-1 text-[11px] font-bold text-white bg-[#136F46] rounded-md hover:bg-[#0f5838]"
                                    title="WhatsApp"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5 inline-block" />
                                  </a>
                                )}
                                {smsReceiptUrl && (
                                  <a
                                    href={smsReceiptUrl}
                                    className="px-2 py-1 text-[11px] font-bold text-[#092C44] bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200"
                                    title="SMS"
                                  >
                                    SMS
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(shareText).catch(() => undefined);
                                    onNotify?.(bn ? 'রসিদের তথ্য কপি হয়েছে' : 'Receipt details copied');
                                  }}
                                  className="p-1.5 text-slate-600 hover:text-[#092C44] rounded-md cursor-pointer"
                                  title={bn ? 'রসিদ কপি' : 'Copy receipt'}
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  exportPrintableHtmlFile(
                    receiptsRef.current,
                    bn ? `রসিদ নিবন্ধন - ${periodKey}` : `Receipt Register - ${periodKey}`,
                    lang,
                    onNotify
                  )
                }
                className="min-h-[50px] px-4 py-3 text-base font-bold rounded-xl bg-white border border-slate-300 text-[#092C44] hover:bg-slate-50 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Download className="w-5 h-5" />
                {bn ? 'ফাইল ডাউনলোড' : 'Download File'}
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSmartPrint({
                    targetElement: receiptsRef.current,
                    title: bn ? `রসিদ নিবন্ধন - ${periodKey}` : `Receipt Register - ${periodKey}`,
                    lang,
                    onNotify,
                  })
                }
                className="min-h-[50px] px-4 py-3 text-base font-bold rounded-xl bg-[#092C44] text-white hover:bg-[#0E3D5E] cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Printer className="w-5 h-5" />
                {bn ? 'রসিদ নিবন্ধন মুদ্রণ / PDF' : 'Print Receipt Register / Save PDF'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Admission Receipt & Certificates Section */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-[#092C44] flex items-center gap-2">
          <Award className="w-5 h-5 text-[#092C44]" />
          <span>{bn ? 'ভর্তি রসিদ ও অফিসিয়াল সনদপত্র' : 'Admission Receipt & Certificates'}</span>
        </h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-sm font-semibold text-slate-700 space-y-1 block">
            <span>{bn ? 'প্রত্যয়নপত্র / রসিদের ধরন' : 'Document type'}</span>
            <select
              value={docKind}
              onChange={(e) => setDocKind(e.target.value as DocKind)}
              className={inputClass}
            >
              {(Object.keys(DOC_LABELS) as DocKind[]).map((key) => (
                <option key={key} value={key}>
                  {bn ? DOC_LABELS[key].bn : DOC_LABELS[key].en}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-700 space-y-1 block">
            <span>{bn ? 'শিক্ষার্থী নির্বাচন করুন' : 'Student'}</span>
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className={inputClass}
            >
              <option value="">{bn ? '— শিক্ষার্থী নির্বাচন করুন —' : '— Select student —'}</option>
              {activeStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {(bn ? s.nameBn : s.nameEn || s.nameBn)} · {classLabel(s.classId)}
                  {s.classRoll ? ` · ${bn ? 'রোল' : 'Roll'} ${num(s.classRoll)}` : ''}
                </option>
              ))}
            </select>
          </label>
        </div>

        {student ? (
          <>
            <div
              ref={docRef}
              className="print-clean-container border-2 border-[#092C44] rounded-xl p-6 bg-white text-slate-900"
            >
              <div className="text-center border-b border-slate-300 pb-4">
                <img
                  src={getAssetUrl('assets/madrasa-logo.png')}
                  alt={madrasaNameBn}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 object-contain mx-auto mb-2"
                />
                <p className="font-display text-xl sm:text-2xl font-bold text-[#092C44]">
                  {bn ? madrasaNameBn : madrasaNameEn || madrasaNameBn}
                </p>
                <p className="text-sm text-slate-600 mt-1">
                  {bn ? 'শিক্ষাবর্ষ' : 'Academic year'}: {academicYear}
                </p>
                <p className="mt-3 inline-block px-4 py-1 rounded-lg bg-[#092C44] text-white font-bold">
                  {bn ? DOC_LABELS[docKind].bn : DOC_LABELS[docKind].en}
                </p>
              </div>
              <p className="text-base leading-8 mt-5">{docBody()}</p>
              <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 mt-5 text-base">
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">{bn ? 'শিক্ষার্থীর নাম' : 'Student name'}</dt>
                  <dd className="font-semibold">{bn ? student.nameBn : student.nameEn || student.nameBn}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">{bn ? 'শ্রেণি' : 'Class'}</dt>
                  <dd className="font-semibold">
                    {classLabel(student.classId)}
                    {student.section ? ` (${student.section})` : ''}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">{bn ? 'রোল' : 'Roll'}</dt>
                  <dd className="font-semibold font-mono-tabular">{student.classRoll ? num(student.classRoll) : '—'}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">{bn ? 'ভর্তি নম্বর' : 'Admission no.'}</dt>
                  <dd className="font-semibold font-mono-tabular">{student.admissionNo || '—'}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">{bn ? 'ভর্তির তারিখ' : 'Admission date'}</dt>
                  <dd className="font-semibold font-mono-tabular">{student.admissionDate || '—'}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">{bn ? 'অভিভাবক' : 'Guardian'}</dt>
                  <dd className="font-semibold">
                    {student.guardianName?.trim() ||
                      student.fatherName?.trim() ||
                      student.motherName?.trim() ||
                      '—'}
                  </dd>
                </div>
                {docKind === 'admission_receipt' && (admissionFee > 0 || admissionPaid > 0) && (
                  <>
                    <div className="flex justify-between border-b border-slate-100 py-1">
                      <dt className="text-slate-500">{bn ? 'ভর্তি ফি' : 'Admission fee'}</dt>
                      <dd className="font-semibold font-mono-tabular">{money(admissionFee)}</dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 py-1">
                      <dt className="text-slate-500">{bn ? 'পরিশোধিত' : 'Paid'}</dt>
                      <dd className="font-semibold font-mono-tabular text-[#136F46]">
                        {money(admissionPaid)}
                        {admissionPaid === 0 && admissionFee > 0
                          ? bn
                            ? ' (পরিশোধ বাকি)'
                            : ' (Unpaid)'
                          : ''}
                      </dd>
                    </div>
                    {admissionFee > admissionPaid && (
                      <div className="flex justify-between border-b border-slate-100 py-1">
                        <dt className="text-slate-500">{bn ? 'ভর্তি ফি বকেয়া' : 'Admission due'}</dt>
                        <dd className="font-semibold font-mono-tabular text-amber-700">
                          {money(Math.max(0, admissionFee - admissionPaid))}
                        </dd>
                      </div>
                    )}
                  </>
                )}
              </dl>
              <div className="flex justify-between items-end mt-10 text-sm text-slate-600">
                <p>
                  {bn ? 'তারিখ' : 'Date'}: {today}
                </p>
                <p className="text-center">
                  <span className="block border-t border-slate-400 pt-1 px-6">
                    {bn ? 'অধ্যক্ষ / অফিসের স্বাক্ষর' : 'Principal / Office signature'}
                  </span>
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  exportPrintableHtmlFile(
                    docRef.current,
                    `${bn ? DOC_LABELS[docKind].bn : DOC_LABELS[docKind].en} - ${student.nameBn}`,
                    lang,
                    onNotify
                  )
                }
                className="min-h-[50px] px-4 py-3 text-base font-bold rounded-xl bg-white border border-slate-300 text-[#092C44] hover:bg-slate-50 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Download className="w-5 h-5" />
                {bn ? 'ফাইল ডাউনলোড' : 'Download File'}
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSmartPrint({
                    targetElement: docRef.current,
                    title: `${bn ? DOC_LABELS[docKind].bn : DOC_LABELS[docKind].en} - ${student.nameBn}`,
                    lang,
                    onNotify,
                  })
                }
                className="min-h-[50px] px-4 py-3 text-base font-bold rounded-xl bg-[#092C44] text-white hover:bg-[#0E3D5E] cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Printer className="w-5 h-5" />
                {bn ? 'ছাপান / PDF সেভ করুন' : 'Print / Save PDF'}
              </button>
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-500">
            {bn
              ? 'শিক্ষার্থী বেছে নিলে রসিদ/সনদ তৈরি হয়ে দেখা যাবে।'
              : 'Select a student to prepare the document.'}
          </p>
        )}
      </section>
    </div>
  );
}
