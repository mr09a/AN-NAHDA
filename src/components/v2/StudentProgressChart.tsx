import { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import { buildStudentProgressComparison } from '../../lib/v2/examPlanner';
import { resolveCohortForClassYear } from '../../lib/promotionLifecycle';
import type {
  ExamResult,
  LangMode,
  StudentAdmission,
  StudentEnrollmentHistory,
} from '../../types/madrasa';

interface StudentProgressChartProps {
  lang: LangMode;
  classId: string;
  examYear: string;
  students: StudentAdmission[];
  enrollmentHistory?: StudentEnrollmentHistory[];
  examResults: ExamResult[];
}

export function StudentProgressChart({
  lang,
  classId,
  examYear,
  students,
  enrollmentHistory = [],
  examResults,
}: StudentProgressChartProps) {
  const bn = lang === 'bn';
  const classStudents = useMemo(
    () =>
      resolveCohortForClassYear({
        classId,
        academicYear: examYear,
        students,
        enrollmentHistory,
      }),
    [students, enrollmentHistory, classId, examYear]
  );

  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const activeStudentId = classStudents.some((s) => s.id === selectedStudentId)
    ? selectedStudentId
    : classStudents[0]?.id || '';

  const points = useMemo(
    () =>
      buildStudentProgressComparison({
        examResults,
        classId,
        examYear,
        studentId: activeStudentId || undefined,
      }),
    [examResults, classId, examYear, activeStudentId]
  );

  const hasAnyData = points.some((p) => p.classAveragePercent !== null || p.studentPercent !== null);

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base sm:text-lg font-bold text-[#092C44] flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[#136F46]" />
            <span>
              {bn
                ? 'টার্মভিত্তিক অগ্রগতি তুলনা (১ম · ২য় · বার্ষিক)'
                : 'Term-wise Progress Comparison (1st · 2nd · Annual)'}
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {bn
              ? 'শ্রেণির গড় নম্বরের সাথে শিক্ষার্থীর ধারাবাহিক অগ্রগতি তুলনা করুন'
              : 'Compare individual student percentage against the class average across terms'}
          </p>
        </div>

        {classStudents.length > 0 && (
          <select
            value={activeStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            aria-label={bn ? 'শিক্ষার্থী নির্বাচন করুন' : 'Select student'}
            className="min-h-[40px] px-3 py-1.5 text-xs sm:text-sm font-semibold bg-slate-50 border border-slate-200 rounded-xl"
          >
            {classStudents.map((stu) => (
              <option key={stu.id} value={stu.id}>
                {bn ? stu.nameBn : stu.nameEn || stu.nameBn}
                {stu.classRoll ? ` · ${bn ? 'রোল' : 'Roll'} ${formatNumber(stu.classRoll, lang)}` : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      {!hasAnyData ? (
        <p className="py-8 text-center text-xs sm:text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
          {bn
            ? 'এই শ্রেণিতে এখনো টার্মভিত্তিক ফলাফল সংরক্ষিত নেই।'
            : 'No term exam results recorded for this class yet.'}
        </p>
      ) : (
        <div className="space-y-4">
          {/* Responsive Print-Ready SVG Bar Chart */}
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 600 220"
              className="w-full min-w-[320px] max-w-[680px] mx-auto block"
              role="img"
              aria-label={bn ? 'টার্মভিত্তিক ফলাফল চার্ট' : 'Term comparison chart'}
            >
              {[0, 25, 50, 75, 100].map((tick) => {
                const y = 180 - (tick / 100) * 150;
                return (
                  <g key={tick}>
                    <line x1="50" x2="560" y1={y} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                    <text
                      x="42"
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#64748b"
                      className="font-mono-tabular"
                    >
                      {tick}%
                    </text>
                  </g>
                );
              })}

              {points.map((pt, idx) => {
                const cx = 140 + idx * 170;
                const stuVal = pt.studentPercent ?? 0;
                const clsVal = pt.classAveragePercent ?? 0;
                const stuH = (stuVal / 100) * 150;
                const clsH = (clsVal / 100) * 150;

                return (
                  <g key={pt.term}>
                    {/* Student bar */}
                    <rect
                      x={cx - 42}
                      y={180 - stuH}
                      width="36"
                      height={Math.max(0, stuH)}
                      rx="4"
                      fill="#092C44"
                    />
                    {pt.studentPercent !== null && (
                      <text
                        x={cx - 24}
                        y={Math.max(16, 174 - stuH)}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="#092C44"
                      >
                        {pt.studentPercent}%
                      </text>
                    )}

                    {/* Class average bar */}
                    <rect
                      x={cx + 6}
                      y={180 - clsH}
                      width="36"
                      height={Math.max(0, clsH)}
                      rx="4"
                      fill="#136F46"
                    />
                    {pt.classAveragePercent !== null && (
                      <text
                        x={cx + 24}
                        y={Math.max(16, 174 - clsH)}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="#136F46"
                      >
                        {pt.classAveragePercent}%
                      </text>
                    )}

                    <text
                      x={cx}
                      y="204"
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="600"
                      fill="#334155"
                    >
                      {bn ? pt.labelBn : pt.labelEn}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm bg-[#092C44] inline-block" aria-hidden="true" />
              {bn ? 'নির্বাচিত শিক্ষার্থী (%)' : 'Selected Student (%)'}
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm bg-[#136F46] inline-block" aria-hidden="true" />
              {bn ? 'শ্রেণির গড় (%)' : 'Class Average (%)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {points.map((pt) => (
              <div
                key={pt.term}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
              >
                <p className="font-bold text-[#092C44]">{bn ? pt.labelBn : pt.labelEn}</p>
                <p className="font-mono-tabular text-slate-700">
                  {bn ? 'শিক্ষার্থী:' : 'Student:'}{' '}
                  <strong>
                    {pt.studentPercent !== null
                      ? `${formatNumber(pt.studentPercent, lang)}% (${pt.studentGrade || '—'})`
                      : '—'}
                  </strong>
                </p>
                <p className="font-mono-tabular text-slate-600">
                  {bn ? 'শ্রেণির গড়:' : 'Class avg:'}{' '}
                  {pt.classAveragePercent !== null
                    ? `${formatNumber(pt.classAveragePercent, lang)}% · GPA ${formatNumber(pt.classAverageGpa ?? 0, lang)}`
                    : '—'}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
