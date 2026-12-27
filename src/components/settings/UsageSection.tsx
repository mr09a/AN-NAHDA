// এই ফাইলটি Firebase ফ্রি-টিয়ার রিড/রাইট ব্যবহারের হিসাব সরাসরি দেখায়।
import type { SettingsCtx } from './useSettingsController';
import {
  AlertTriangle,
  CheckCircle2,
  Shield,
} from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import { runWorkspaceIntegrityAudit } from '../../lib/dataIntegrity';
import { loadFeeOutbox } from '../../lib/v2/feeOutbox';
import { UsageLogPanel } from '../UsageLogPanel';

export function UsageSection({ ctx }: { ctx: SettingsCtx }) {
  const {
    canAdmin, classes, examResults, examSubjects, lang, section, students, workspace, currentUserUid,
  } = ctx;

  if (section !== 'usage') return null;

  const pendingOfflineCount = loadFeeOutbox().filter(
    (item) => item.workspaceId === workspace.id
  ).length;
  const integrity = runWorkspaceIntegrityAudit({
    students,
    classes,
    examSubjects,
    examResults,
    pendingOfflineCount,
    lang,
  });

  return (
    <div className="space-y-6">
      {canAdmin && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#092C44] flex items-center gap-2">
                <Shield className="w-5 h-5 text-[#136F46]" />
                <span>
                  {lang === 'bn'
                    ? 'অ্যাপ ও ডাটা স্বাস্থ্য পরীক্ষা'
                    : 'App & Data Health Check'}
                </span>
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                {lang === 'bn'
                  ? 'কোনো অতিরিক্ত সার্ভার খরচ ছাড়াই শিক্ষার্থী, শ্রেণি, বিষয়, ফলাফল ও অফলাইন রসিদের অসামঞ্জস্য তাৎক্ষণিক যাচাই।'
                  : 'Instant zero-read verification of students, classes, subjects, exam results, and offline queue consistency.'}
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                integrity.issues.length === 0
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : integrity.healthy
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {integrity.issues.length === 0 ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'সব ডাটা সুরক্ষিত ও সঠিক' : 'All Data Healthy'}</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn'
                      ? `${formatNumber(integrity.issues.length, 'bn')}টি বিষয় নজরে রাখুন`
                      : `${integrity.issues.length} item(s) need attention`}
                  </span>
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">{lang === 'bn' ? 'সক্রিয় শিক্ষার্থী' : 'Active Students'}</div>
              <div className="text-base font-bold text-slate-900 mt-0.5">
                {formatNumber(integrity.activeStudentCount, lang)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">{lang === 'bn' ? 'শ্রেণি ও বিষয়' : 'Classes & Subjects'}</div>
              <div className="text-base font-bold text-slate-900 mt-0.5">
                {formatNumber(integrity.classCount, lang)} / {formatNumber(integrity.subjectCount, lang)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">{lang === 'bn' ? 'সংরক্ষিত ফলাফল' : 'Saved Results'}</div>
              <div className="text-base font-bold text-slate-900 mt-0.5">
                {formatNumber(integrity.resultCount, lang)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">{lang === 'bn' ? 'অফলাইন অপেক্ষমাণ' : 'Offline Queue'}</div>
              <div className="text-base font-bold text-slate-900 mt-0.5">
                {formatNumber(integrity.pendingOfflineCount, lang)}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Live Read/Write Usage Logbook (No nested details walls) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <UsageLogPanel
          workspaceId={workspace.id}
          lang={lang}
          mode={canAdmin ? 'workspace' : 'self'}
          currentUserUid={currentUserUid}
        />
      </section>
    </div>
  );
}
