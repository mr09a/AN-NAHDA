// এই ফাইলটি বার্ষিক পরীক্ষার ফলাফল প্রস্তুতি ও প্রকাশের অগ্রগতি দেখানোর কমান্ড কার্ড তৈরি করে।
import { ArrowRight, Award, CheckCircle2, Clock } from 'lucide-react';
import { formatNumber, type AcademicSeasonPhase } from '../../lib/i18n';
import type { ActivePortalRole, LangMode } from '../../types/madrasa';
import type { computeAnnualResultBoard } from './roleDashboardComputations';

type AnnualBoard = ReturnType<typeof computeAnnualResultBoard>;

export function createDecemberResultCommandCard(
  lang: LangMode,
  board: AnnualBoard,
  onOpenResultsTab: (classId?: string) => void,
  season: AcademicSeasonPhase
) {
  return function renderDecemberResultCommandCard(role: ActivePortalRole) {
    const bn = lang === 'bn';
    const pct = Math.max(0, Math.min(100, Math.round(board.overallPct || 0)));
    const readyClasses = board.rows.filter((r) => r.totalStudents > 0 && r.completeCount >= r.totalStudents).length;
    const isAdminOrHead = role === 'admin' || role === 'head_teacher';

    return (
      <section className="rounded-2xl border border-[#092C44]/15 bg-gradient-to-br from-[#092C44] via-[#0E3D5E] to-[#0D553C] p-4 sm:p-5 text-white shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 border border-amber-300/30">
              <Award className="h-3.5 w-3.5" />
              <span>
                {bn
                  ? season.badgeBn || 'বার্ষিক ফলাফল তদারকি'
                  : season.badgeEn || 'Annual Result Command'}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-bold">
              {bn
                ? 'বার্ষিক পরীক্ষা ও ফলাফল প্রস্তুতির অবস্থা'
                : 'Annual Exam & Result Readiness'}
            </h3>
            <p className="text-xs sm:text-sm text-white/80">
              {bn
                ? `মোট ${formatNumber(board.totalStudents, 'bn')} জন শিক্ষার্থীর মধ্যে ${formatNumber(board.totalComplete, 'bn')} জনের সব বিষয়ের নম্বর সম্পন্ন এবং ${formatNumber(board.totalPublished, 'bn')} জনের ফল প্রকাশিত।`
                : `${board.totalComplete} of ${board.totalStudents} students completed, ${board.totalPublished} published.`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenResultsTab()}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-[#092C44] hover:bg-amber-300 shrink-0 cursor-pointer"
          >
            <span>
              {isAdminOrHead
                ? bn ? 'ফলাফল তদারকি করুন' : 'Review Results'
                : bn ? 'নম্বর এন্ট্রি করুন' : 'Enter Marks'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-white/90">
            <span className="inline-flex items-center gap-1.5">
              {pct >= 100 ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <Clock className="h-3.5 w-3.5 text-amber-300" />
              )}
              {bn
                ? `প্রস্তুত শ্রেণি: ${formatNumber(readyClasses, 'bn')} / ${formatNumber(board.rows.length, 'bn')}`
                : `Ready classes: ${readyClasses} / ${board.rows.length}`}
            </span>
            <span className="tabular-nums text-amber-200">
              {bn ? `${formatNumber(pct, 'bn')}%` : `${pct}%`}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-400 transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </section>
    );
  };
}
