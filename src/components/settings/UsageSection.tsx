// এই ফাইলটি Firebase ফ্রি-টিয়ার রিড/রাইট ব্যবহারের হিসাব দেখায়।
import type { SettingsCtx } from './useSettingsController';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Shield,
} from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import type {
  NotificationPrefs,
  StorageHealthSnapshot,
} from '../../lib/notificationsAndStorage';
import { runWorkspaceIntegrityAudit } from '../../lib/dataIntegrity';
import { loadFeeOutbox } from '../../lib/v2/feeOutbox';
import type { MadrasaAmbiencePrefs } from '../../lib/solarTheme';
import { UsageLogPanel } from '../UsageLogPanel';

export function UsageSection({ ctx }: { ctx: SettingsCtx }) {
  const {
    canAdmin, classes, examResults, examSubjects, lang, section, students, workspace,
  } = ctx;

  return (
    <>
      {section === 'usage' && canAdmin && (() => {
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
          <div className="space-y-4">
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

              {integrity.issues.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  {integrity.issues.map((issue) => (
                    <div
                      key={issue.code}
                      className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                        issue.severity === 'error'
                          ? 'bg-rose-50/80 border-rose-200 text-rose-950'
                          : 'bg-amber-50/80 border-amber-200 text-amber-950'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span>{lang === 'bn' ? issue.titleBn : issue.titleEn}</span>
                        <span className="px-2 py-0.5 rounded bg-white/80 text-[11px]">
                          {formatNumber(issue.count, lang)}
                        </span>
                      </div>
                      <p className="opacity-90 leading-relaxed">
                        {lang === 'bn' ? issue.detailBn : issue.detailEn}
                      </p>
                      {issue.samples.length > 0 && (
                        <p className="text-[11px] opacity-80 pt-0.5">
                          {issue.samples.join(' • ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-6">
              <details>
                <summary className="cursor-pointer text-sm font-semibold">{lang === 'bn' ? 'উন্নত সেটিংস' : 'Advanced settings'}</summary>
                <details className="mt-4 pl-4">
                  <summary className="cursor-pointer text-sm font-semibold">{lang === 'bn' ? 'আরও ভিতরে' : 'Deeper'}</summary>
                  <details className="mt-4 pl-4">
                    <summary className="cursor-pointer text-sm font-semibold">{lang === 'bn' ? 'তারও ভিতরে — রিড-রাইট লগবুক' : 'Even deeper — Read/Write Logbook'}</summary>
                    <div className="mt-4">
                      <UsageLogPanel workspaceId={workspace.id} lang={lang} />
                    </div>
                  </details>
                </details>
              </details>
            </section>
          </div>
        );
      })()}
    </>
  );
}

