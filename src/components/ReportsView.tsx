import { useMemo, useRef, useState } from 'react';
import { Award, FileText, Printer } from 'lucide-react';
import { formatNumber } from '../lib/i18n';
import { buildMonthlyReport } from '../lib/monthlyReport';
import { triggerSmartPrint } from '../lib/printDocument';
import type {
  AcademicClass,
  AccountEntry,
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
  onNotify?: (msg: string) => void;
}

type DocKind = 'admission_receipt' | 'transfer' | 'testimonial';

const DOC_LABELS: Record<DocKind, { bn: string; en: string }> = {
  admission_receipt: { bn: 'ভর্তি নিশ্চিতকরণ রসিদ', en: 'Admission confirmation receipt' },
  transfer: { bn: 'ছাড়পত্র', en: 'Transfer certificate' },
  testimonial: { bn: 'প্রশংসাপত্র', en: 'Testimonial' },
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
  onNotify,
}: ReportsViewProps) {
  const bn = lang === 'bn';
  const [docKind, setDocKind] = useState<DocKind>('admission_receipt');
  const [studentId, setStudentId] = useState('');
  const [month, setMonth] = useState(todayKey().slice(0, 7));
  const docRef = useRef<HTMLDivElement>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  const activeStudents = useMemo(
    () =>
      students
        .filter((s) => s.enrollmentStatus !== 'archived')
        .sort((a, b) => a.nameBn.localeCompare(b.nameBn, 'bn')),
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

  const admissionPaid = useMemo(() => {
    if (!student) return 0;
    return feePayments
      .filter((p) => p.studentId === student.id && p.feeType === 'admission')
      .reduce((sum, p) => sum + Math.round(Number(p.paidAmount) || 0), 0);
  }, [student, feePayments]);
  const admissionFee = student ? classOf(student.classId)?.admissionFee || 0 : 0;

  const report = useMemo(
    () =>
      buildMonthlyReport({
        monthKey: month,
        students,
        classes,
        feePayments,
        accountEntries,
      }),
    [month, students, classes, feePayments, accountEntries]
  );

  const inputClass =
    'w-full min-h-[48px] px-3 py-2 text-base bg-slate-50 border border-slate-200 rounded-lg';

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
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
          <Award className="w-5 h-5 text-[#092C44]" />
          <span>{bn ? 'ভর্তি রসিদ ও সনদ' : 'Admission Receipt & Certificates'}</span>
        </h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-sm font-semibold text-slate-700 space-y-1 block">
            <span>{bn ? 'কাগজের ধরন' : 'Document type'}</span>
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
            <span>{bn ? 'শিক্ষার্থী বেছে নিন' : 'Student'}</span>
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className={inputClass}
            >
              <option value="">{bn ? '— শিক্ষার্থী বেছে নিন —' : '— Select student —'}</option>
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
                <p className="font-display text-2xl font-bold text-[#092C44]">
                  {bn ? madrasaNameBn : madrasaNameEn || madrasaNameBn}
                </p>
                <p className="text-sm text-slate-600 mt-1">
                  {bn ? 'শিক্ষাবর্ষ' : 'Academic year'}: {academicYear}
                </p>
                <p className="mt-3 inline-block px-4 py-1 rounded-full bg-[#092C44] text-white font-bold">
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
                  <dd className="font-semibold">{student.classRoll ? num(student.classRoll) : '—'}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">{bn ? 'ভর্তি নম্বর' : 'Admission no.'}</dt>
                  <dd className="font-semibold">{student.admissionNo || '—'}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">{bn ? 'ভর্তির তারিখ' : 'Admission date'}</dt>
                  <dd className="font-semibold">{student.admissionDate || '—'}</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">{bn ? 'অভিভাবক' : 'Guardian'}</dt>
                  <dd className="font-semibold">{student.guardianName || '—'}</dd>
                </div>
                {docKind === 'admission_receipt' && (admissionFee > 0 || admissionPaid > 0) && (
                  <>
                    <div className="flex justify-between border-b border-slate-100 py-1">
                      <dt className="text-slate-500">{bn ? 'ভর্তি ফি' : 'Admission fee'}</dt>
                      <dd className="font-semibold">{money(admissionFee)}</dd>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 py-1">
                      <dt className="text-slate-500">{bn ? 'পরিশোধিত' : 'Paid'}</dt>
                      <dd className="font-semibold">{money(admissionPaid)}</dd>
                    </div>
                  </>
                )}
              </dl>
              <div className="flex justify-between items-end mt-10 text-sm text-slate-600">
                <p>
                  {bn ? 'তারিখ' : 'Date'}: {todayKey()}
                </p>
                <p className="text-center">
                  <span className="block border-t border-slate-400 pt-1 px-6">
                    {bn ? 'অধ্যক্ষ / অফিসের স্বাক্ষর' : 'Principal / Office signature'}
                  </span>
                </p>
              </div>
            </div>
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
              className="min-h-[52px] w-full px-4 py-3 text-base font-bold rounded-lg bg-[#092C44] text-white cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <Printer className="w-5 h-5" />
              {bn ? 'ছাপান / PDF সেভ করুন' : 'Print / Save PDF'}
            </button>
          </>
        ) : (
          <p className="text-sm text-slate-500">
            {bn
              ? 'শিক্ষার্থী বেছে নিলে রসিদ/সনদ তৈরি হয়ে দেখা যাবে।'
              : 'Select a student to prepare the document.'}
          </p>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
          <FileText className="w-5 h-5 text-[#092C44]" />
          <span>{bn ? 'মাসিক রিপোর্ট' : 'Monthly Report'}</span>
        </h2>
        <label className="text-sm font-semibold text-slate-700 space-y-1 block max-w-xs">
          <span>{bn ? 'মাস বেছে নিন' : 'Month'}</span>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className={inputClass}
          />
        </label>

        <div ref={reportRef} className="print-clean-container bg-white text-slate-900">
          <p className="font-display text-xl font-bold text-[#092C44]">
            {bn ? madrasaNameBn : madrasaNameEn || madrasaNameBn}
          </p>
          <p className="text-sm text-slate-600">
            {bn ? 'মাসিক রিপোর্ট' : 'Monthly report'}: {month} · {bn ? 'শিক্ষাবর্ষ' : 'Academic year'}{' '}
            {academicYear}
          </p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
            {[
              [bn ? 'নতুন ভর্তি' : 'New admissions', num(report.newAdmissions)],
              [bn ? 'মোট শিক্ষার্থী' : 'Total students', num(report.totalStudents)],
              [bn ? 'বেতন আদায় (এই মাসে)' : 'Fees collected', money(report.feeCollected)],
              [bn ? 'মোট বকেয়া' : 'Dues outstanding', money(report.duesOutstanding)],
              [bn ? 'মোট আয়' : 'Income', money(report.income)],
              [bn ? 'মোট ব্যয়' : 'Expense', money(report.expense)],
              [bn ? 'জের (আয় − ব্যয়)' : 'Balance', money(report.balance)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-semibold text-slate-600">{label}</p>
                <p className="text-2xl font-bold text-[#092C44] mt-1">{value}</p>
              </div>
            ))}
          </div>

          {report.byClass.length > 0 && (
            <div className="overflow-x-auto mt-5">
              <table className="w-full text-base">
                <thead>
                  <tr className="border-b-2 border-slate-300 text-left">
                    <th className="py-2 pr-3">{bn ? 'শ্রেণি' : 'Class'}</th>
                    <th className="py-2 pr-3 text-right">{bn ? 'শিক্ষার্থী' : 'Students'}</th>
                    <th className="py-2 pr-3 text-right">{bn ? 'নতুন ভর্তি' : 'New'}</th>
                    <th className="py-2 pr-3 text-right">{bn ? 'আদায়' : 'Collected'}</th>
                    <th className="py-2 text-right">{bn ? 'বকেয়া' : 'Dues'}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.byClass.map((row) => (
                    <tr key={row.classId} className="border-b border-slate-100">
                      <td className="py-2 pr-3 font-semibold">{classLabel(row.classId)}</td>
                      <td className="py-2 pr-3 text-right">{num(row.students)}</td>
                      <td className="py-2 pr-3 text-right">{num(row.newAdmissions)}</td>
                      <td className="py-2 pr-3 text-right">{money(row.feeCollected)}</td>
                      <td className="py-2 text-right">{money(row.dues)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            triggerSmartPrint({
              targetElement: reportRef.current,
              title: `${bn ? 'মাসিক রিপোর্ট' : 'Monthly report'} ${month}`,
              lang,
              onNotify,
            })
          }
          className="min-h-[52px] w-full px-4 py-3 text-base font-bold rounded-lg bg-[#092C44] text-white cursor-pointer inline-flex items-center justify-center gap-2"
        >
          <Printer className="w-5 h-5" />
          {bn ? 'রিপোর্ট ছাপান / PDF সেভ করুন' : 'Print report / Save PDF'}
        </button>
      </section>
    </div>
  );
}
