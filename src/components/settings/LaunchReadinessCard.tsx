// এই ফাইলটি অ্যাডমিনের জন্য বাস্তব ডেটা-ভিত্তিক নিরাপত্তা ও চালু করার প্রস্তুতি (Launch Readiness & Weekly SOP) কার্ড প্রদর্শন করে।
import { useState } from 'react';
import { CheckCircle2, Circle, ShieldCheck } from 'lucide-react';
import {
  listArchivedStudents,
  listStudentsMissingGuardianPhone,
} from '../../lib/governance';
import { formatNumber } from '../../lib/i18n';
import type { SettingsCtx } from './useSettingsController';

const SOP_STORAGE_KEY = 'annahda_admin_sop_checks_v1';

type SopKey = 'offlineBackup' | 'restoreDrill' | 'suspendedReview' | 'pilotFeedback';

const SOP_ITEMS: Array<{ key: SopKey; bn: string; en: string }> = [
  {
    key: 'offlineBackup',
    bn: 'সাপ্তাহিক ব্যাকআপ ফাইল নিরাপদ স্থানে (Drive/পেনড্রাইভ) রাখা হয়েছে',
    en: 'Weekly backup saved safely offline (Drive / USB)',
  },
  {
    key: 'restoreDrill',
    bn: 'মাসিক রিস্টোর মহড়া (ব্যাকআপ ফাইল খুলে যাচাই) সম্পন্ন হয়েছে',
    en: 'Monthly backup restore drill verified',
  },
  {
    key: 'suspendedReview',
    bn: 'বিদায়ী বা পরিবর্তিত শিক্ষকদের অ্যাকাউন্ট suspended করা হয়েছে',
    en: 'Former staff accounts reviewed and suspended',
  },
  {
    key: 'pilotFeedback',
    bn: 'শিক্ষক ও অভিভাবকদের নিয়ে বাস্তব ফোনে মূল কাজ পরীক্ষা করা হয়েছে',
    en: 'Real-device flow verified with teachers & guardians',
  },
];

function loadSopChecks(): Record<SopKey, boolean> {
  try {
    const raw = localStorage.getItem(SOP_STORAGE_KEY);
    if (!raw) {
      return {
        offlineBackup: false,
        restoreDrill: false,
        suspendedReview: false,
        pilotFeedback: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<Record<SopKey, boolean>>;
    return {
      offlineBackup: Boolean(parsed.offlineBackup),
      restoreDrill: Boolean(parsed.restoreDrill),
      suspendedReview: Boolean(parsed.suspendedReview),
      pilotFeedback: Boolean(parsed.pilotFeedback),
    };
  } catch {
    return {
      offlineBackup: false,
      restoreDrill: false,
      suspendedReview: false,
      pilotFeedback: false,
    };
  }
}

export function LaunchReadinessCard({ ctx }: { ctx: SettingsCtx }) {
  const {
    accessRequests,
    backupHealth,
    guardianLinks,
    lang,
    students,
  } = ctx;
  const bn = lang === 'bn';
  const [sopChecks, setSopChecks] = useState<Record<SopKey, boolean>>(loadSopChecks);

  const missingPhoneCount = listStudentsMissingGuardianPhone(students).length;
  const archivedCount = listArchivedStudents(students).length;
  const pendingAccessCount = accessRequests.filter((r) => r.status === 'pending').length;
  const pendingLinksCount = guardianLinks.filter((l) => l.status === 'pending').length;
  const pendingTotal = pendingAccessCount + pendingLinksCount;

  const autoChecks = [
    {
      ok: Boolean(backupHealth && !backupHealth.isEmergencyDue),
      label: bn ? 'সর্বশেষ ব্যাকআপ আপ-টু-ডেট' : 'Recent backup healthy',
      detail:
        backupHealth && !backupHealth.isEmergencyDue
          ? bn
            ? 'নিরাপদ (৭ দিনের মধ্যে নেওয়া হয়েছে)'
            : 'Safe (taken within 7 days)'
          : bn
            ? 'বাকি — নতুন ব্যাকআপ ডাউনলোড করুন'
            : 'Due — download a fresh backup',
    },
    {
      ok: missingPhoneCount === 0,
      label: bn ? 'অভিভাবকের মোবাইল নম্বর পূর্ণতা' : 'Guardian mobile numbers complete',
      detail:
        missingPhoneCount === 0
          ? bn
            ? 'সবার নম্বর সংরক্ষিত আছে'
            : 'All active students reachable'
          : bn
            ? `${formatNumber(missingPhoneCount, 'bn')} জন শিক্ষার্থীর নম্বর নেই`
            : `${missingPhoneCount} student(s) missing phone`,
    },
    {
      ok: pendingTotal === 0,
      label: bn ? 'অপেক্ষমাণ স্টাফ ও অভিভাবক আবেদন' : 'Pending staff & guardian approvals',
      detail:
        pendingTotal === 0
          ? bn
            ? 'কোনো আবেদন অপেক্ষমাণ নেই'
            : 'Queue is clear'
          : bn
            ? `${formatNumber(pendingTotal, 'bn')}টি আবেদন পর্যালোচনার অপেক্ষায়`
            : `${pendingTotal} pending review`,
    },
    {
      ok: true,
      label: bn ? 'আর্কাইভ / মুছে ফেলা শিক্ষার্থী' : 'Archived students tracked',
      detail: bn
        ? `${formatNumber(archivedCount, 'bn')} জন (৩০ দিনের মধ্যে ফেরত আনা যাবে)`
        : `${archivedCount} archived (30-day restore)`,
    },
  ];

  const toggleSop = (key: SopKey) => {
    setSopChecks((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(SOP_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const doneCount =
    autoChecks.filter((c) => c.ok).length + SOP_ITEMS.filter((i) => sopChecks[i.key]).length;
  const totalCount = autoChecks.length + SOP_ITEMS.length;
  const readinessPercent = Math.round((doneCount / totalCount) * 100);

  return (
    <section className="lg:col-span-12 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#136F46]" />
          <div>
            <h2 className="text-base font-bold text-[#092C44]">
              {bn ? 'নিরাপত্তা ও চালু করার প্রস্তুতি (SOP চেকলিস্ট)' : 'Security & Launch Readiness Checklist'}
            </h2>
            <p className="text-xs text-slate-500">
              {bn
                ? 'মাদ্রাসার কার্যক্রম নিরাপদ রাখতে স্বয়ংক্রিয় যাচাই ও সাপ্তাহিক করণীয় তালিকা'
                : 'Automated health checks and weekly admin SOP'}
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#092C44] text-[#E5A913] px-3 py-1 text-xs font-bold font-mono-tabular">
          {bn ? `প্রস্তুতি: ${formatNumber(readinessPercent, 'bn')}%` : `Readiness: ${readinessPercent}%`}
        </span>
      </div>

      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
        <div
          className="h-full rounded-full bg-[#136F46] transition-all"
          style={{ width: `${readinessPercent}%` }}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#092C44]">
            {bn ? 'স্বয়ংক্রিয় স্বাস্থ্য যাচাই' : 'Live Automated Checks'}
          </p>
          {autoChecks.map((item) => (
            <div
              key={item.label}
              className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs ${
                item.ok
                  ? 'border-emerald-200 bg-emerald-50/60 text-emerald-950'
                  : 'border-amber-200 bg-amber-50/70 text-amber-950'
              }`}
            >
              <CheckCircle2
                className={`w-4 h-4 shrink-0 mt-0.5 ${item.ok ? 'text-[#136F46]' : 'text-amber-600'}`}
              />
              <div>
                <p className="font-bold">{item.label}</p>
                <p className="text-[11px] opacity-85">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold text-[#092C44]">
            {bn ? 'সাপ্তাহিক / মাসিক অ্যাডমিন রুটিন (নিজে টিক দিন)' : 'Weekly / Monthly Admin SOP'}
          </p>
          {SOP_ITEMS.map((item) => {
            const checked = sopChecks[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleSop(item.key)}
                className={`w-full text-left rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs transition-colors cursor-pointer ${
                  checked
                    ? 'border-emerald-200 bg-emerald-50/50 text-[#092C44]'
                    : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:border-slate-300'
                }`}
              >
                {checked ? (
                  <CheckCircle2 className="w-4 h-4 text-[#136F46] shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                )}
                <span className={checked ? 'font-semibold line-through opacity-80' : 'font-medium'}>
                  {bn ? item.bn : item.en}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
