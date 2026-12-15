import { History } from 'lucide-react';
import {
  enrollmentEventLabel,
  enrollmentStatusLabel,
  sortEnrollmentHistory,
} from '../lib/enrollmentHistory';
import { formatNumber } from '../lib/i18n';
import type {
  AcademicClass,
  LangMode,
  StudentEnrollmentHistory,
} from '../types/madrasa';

export function EnrollmentTimeline({
  history,
  classes,
  lang,
}: {
  history: StudentEnrollmentHistory[];
  classes: AcademicClass[];
  lang: LangMode;
}) {
  const rows = sortEnrollmentHistory(history);
  const classMap = new Map(classes.map((c) => [c.id, c]));
  return (
    <section className="space-y-3" aria-label={lang === 'bn' ? 'শিক্ষার্থীর বছরভিত্তিক ইতিহাস' : 'Student enrollment history'}>
      <h3 className="flex items-center gap-2 text-base font-bold text-[#092C44]">
        <History className="h-5 w-5" />
        {lang === 'bn' ? 'বছরভিত্তিক ইতিহাস' : 'Year-wise history'}
      </h3>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          {lang === 'bn'
            ? 'এখনো ইতিহাস তৈরি হয়নি। অ্যাডমিন Settings থেকে পুরোনো শিক্ষার্থীদের ইতিহাস তৈরি করতে পারবেন।'
            : 'No history yet. An admin can backfill existing students from Settings.'}
        </p>
      ) : (
        <ol className="space-y-2">
          {rows.map((row) => {
            const cls = classMap.get(row.classId);
            return (
              <li key={row.id} className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-[#092C44]">
                    {formatNumber(row.academicYear, lang)} · {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : row.classId}
                    {row.section ? ` (${row.section})` : ''}
                  </strong>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-800">
                    {enrollmentStatusLabel(row.status, lang)}
                  </span>
                </div>
                <p className="mt-1 text-slate-700">
                  {enrollmentEventLabel(row.eventType, lang)}
                  {row.classRoll ? ` · ${lang === 'bn' ? 'রোল' : 'Roll'} ${formatNumber(row.classRoll, lang)}` : ''}
                  {row.startDate ? ` · ${row.startDate}` : ''}
                  {row.endDate ? ` → ${row.endDate}` : ''}
                </p>
                {row.reason && <p className="mt-1 text-slate-500">{row.reason}</p>}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
