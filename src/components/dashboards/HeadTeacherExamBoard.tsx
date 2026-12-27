// এই ফাইলটি প্রধান শিক্ষকের জন্য শ্রেণিভিত্তিক ফলাফল তদারকি বোর্ড দেখায়।
import { ArrowRight, Award, CheckCircle2, Clock } from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import type { RoleDashboardCtx } from './useRoleDashboardData';

export function HeadTeacherExamBoard({ ctx }: { ctx: RoleDashboardCtx }) {
  const { annualResultBoard, props } = ctx;
  const bn = props.lang === 'bn';

  return (
    <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-[#092C44]" />
          <h3 className="text-sm sm:text-base font-bold text-[#092C44]">
            {bn
              ? 'শ্রেণিভিত্তিক ফলাফল তদারকি বোর্ড'
              : 'Class-wise Result Supervision Board'}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => props.onOpenResultsTab()}
          className="inline-flex items-center gap-1 text-xs font-bold text-[#136F46] hover:underline cursor-pointer"
        >
          <span>{bn ? 'সব ফলাফল দেখুন' : 'View All Results'}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
            <tr>
              <th className="px-4 py-2.5 font-semibold">{bn ? 'শ্রেণি' : 'Class'}</th>
              <th className="px-3 py-2.5 font-semibold text-right">{bn ? 'শিক্ষার্থী' : 'Students'}</th>
              <th className="px-3 py-2.5 font-semibold text-right">{bn ? 'সম্পন্ন' : 'Complete'}</th>
              <th className="px-3 py-2.5 font-semibold text-right">{bn ? 'প্রকাশিত' : 'Published'}</th>
              <th className="px-3 py-2.5 font-semibold text-right">{bn ? 'অগ্রগতি' : 'Progress'}</th>
              <th className="px-4 py-2.5 font-semibold text-right">{bn ? 'অ্যাকশন' : 'Action'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {annualResultBoard.rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  {bn ? 'কোনো শ্রেণির তথ্য পাওয়া যায়নি' : 'No classes available'}
                </td>
              </tr>
            ) : (
              annualResultBoard.rows.map((row) => {
                const isReady = row.totalStudents > 0 && row.completeCount >= row.totalStudents;
                const pct = Math.round(row.completionPct || 0);
                return (
                  <tr key={row.classId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {bn ? row.classNameBn : row.classNameEn}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                      {formatNumber(row.totalStudents, props.lang)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-[#136F46] font-semibold">
                      {formatNumber(row.completeCount, props.lang)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-[#092C44] font-semibold">
                      {formatNumber(row.publishedCount, props.lang)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <span
                        className={`inline-flex items-center justify-end gap-1 text-xs font-bold tabular-nums ${
                          isReady
                            ? 'text-[#136F46]'
                            : pct > 0
                              ? 'text-amber-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {isReady ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                        )}
                        {formatNumber(pct, props.lang)}%
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => props.onOpenResultsTab(row.classId)}
                        className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#092C44] hover:bg-[#092C44] hover:text-white cursor-pointer transition-colors"
                      >
                        <span>{bn ? 'খুলুন' : 'Open'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
