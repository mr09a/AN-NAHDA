// এই ফাইলটি সব ড্যাশবোর্ডে গত শিক্ষাবর্ষের ফলাফল ও মেধা তালিকায় দ্রুত যাওয়ার ছোট, পরিচ্ছন্ন লিংক কার্ড তৈরি করে।
import { ArrowRight, Award, CheckCircle2, Clock } from 'lucide-react';
import { formatNumber, type AcademicSeasonPhase } from '../../lib/i18n';
import type { ActivePortalRole, LangMode } from '../../types/madrasa';
import type { computeAnnualResultBoard } from './roleDashboardComputations';

type AnnualBoard = ReturnType<typeof computeAnnualResultBoard>;

export function createDecemberResultCommandCard(
  lang: LangMode,
  board: AnnualBoard,
  onOpenResultsTab: (classId?: string) => void,
  _season: AcademicSeasonPhase
) {
  return function renderDecemberResultCommandCard(role: ActivePortalRole) {
    const bn = lang === 'bn';
    const pct = Math.max(0, Math.min(100, Math.round(board.overallPct || 0)));
    const readyClasses = board.rows.filter(
      (r) => r.totalStudents > 0 && r.completeCount >= r.totalStudents
    ).length;
    const isAdminOrHead = role === 'admin' || role === 'head_teacher';

    return (
      <section className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#092C44]/8 text-[#092C44]">
              <Award className="h-5 w-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h3 className="text-sm font-bold text-[#092C44]">
                  {bn ? 'ফলাফল ও মেধা তালিকা' : 'Results & Merit List'}
                </h3>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#136F46] tabular-nums">
                  {pct >= 100 ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                  )}
                  <span>{formatNumber(pct, lang)}%</span>
                </span>
              </div>
              <p className="text-xs text-slate-600 tabular-nums leading-relaxed">
                {bn
                  ? `সম্পূর্ণ: ${formatNumber(board.totalComplete, 'bn')}/${formatNumber(board.totalStudents, 'bn')} জন · প্রকাশিত: ${formatNumber(board.totalPublished, 'bn')} · প্রস্তুত শ্রেণি: ${formatNumber(readyClasses, 'bn')}/${formatNumber(board.rows.length, 'bn')}`
                  : `Complete: ${board.totalComplete}/${board.totalStudents} · Published: ${board.totalPublished} · Classes ready: ${readyClasses}/${board.rows.length}`}
              </p>
              <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#136F46] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenResultsTab()}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#092C44]/20 bg-[#092C44] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#0E3D5E] transition-colors shrink-0 whitespace-nowrap cursor-pointer"
          >
            <span>
              {isAdminOrHead
                ? bn
                  ? 'ফলাফল দেখুন'
                  : 'Open Results'
                : bn
                  ? 'নম্বর ও মেধা তালিকা'
                  : 'Marks & Merit'}
            </span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>
        </div>
      </section>
    );
  };
}
