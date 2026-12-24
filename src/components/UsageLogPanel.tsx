import { useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { db } from '../lib/firebase';
import {
  DAILY_FREE_READ_LIMIT,
  DAILY_FREE_WRITE_LIMIT,
  flushUsageLog,
  recordUsageReads,
  summarizeUsage,
  usageDateKey,
  usageRangeStart,
  type UsageDayRow,
  type UsageRange,
} from '../lib/usageLog';
import type { LangMode } from '../types/madrasa';

const ROLE_BN: Record<string, string> = {
  admin: 'অ্যাডমিন',
  moderator: 'হিসাবরক্ষক',
  class_teacher: 'শ্রেণি শিক্ষক',
  teacher: 'শিক্ষক',
  guardian: 'অভিভাবক',
  viewer: 'সাধারণ',
};

export function UsageLogPanel({ workspaceId, lang }: { workspaceId: string; lang: LangMode }) {
  const bn = lang === 'bn';
  const [range, setRange] = useState<UsageRange>('today');
  const [rows, setRows] = useState<UsageDayRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const todayKey = usageDateKey();

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      await flushUsageLog(); setLoaded(true);
      const start = usageRangeStart('month', todayKey);
      const snap = await getDocs(
        query(
          collection(db, 'workspaces', workspaceId, 'usageLogs'),
          where('dateKey', '>=', start),
          orderBy('dateKey', 'desc'),
          limit(500)
        )
      );
      recordUsageReads(Math.max(1, snap.size));
      setRows(
        snap.docs.map((d) => {
          const v = d.data() as Record<string, unknown>;
          return {
            dateKey: String(v.dateKey || ''),
            uid: String(v.uid || d.id),
            name: String(v.name || 'ব্যবহারকারী'),
            role: String(v.role || 'viewer'),
            studentName: v.studentName ? String(v.studentName) : undefined,
            reads: Number(v.reads) || 0,
            writes: Number(v.writes) || 0,
          };
        })
      );
    } catch {
      setError(
        bn
          ? 'লগবুকের তথ্য আনা যায়নি। নতুন অনুমতির নিয়ম প্রকাশ না হলে এমন হতে পারে — তথ্য ফোনে জমা থাকবে, নিয়ম প্রকাশের পর নিজে পাঠিয়ে দেবে।'
          : 'Could not load the logbook. If the new permission rules are not published yet, data stays queued on phones and will send itself later.'
      );
    } finally {
      setLoading(false);
    }
  };

  const [loaded, setLoaded] = useState(false);

  const summary = useMemo(() => summarizeUsage(rows, range, todayKey), [rows, range, todayKey]);
  const num = (n: number) => n.toLocaleString(bn ? 'bn-BD' : 'en-US');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold">{bn ? 'রিড-রাইট লগবুক' : 'Read/Write Logbook'}</h3>
          <p className="text-xs opacity-70">
            {bn
              ? 'কে কত রিড-রাইট করছে তার আনুমানিক হিসাব। ফোনে গুনে জমিয়ে অল্পবারে পাঠায়, তাই লগবুক নিজে খরচ বাড়ায় না।'
              : 'Approximate per-user read/write counts, batched from phones so the logbook itself stays cheap.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          {bn ? (loaded ? 'হালনাগাদ' : 'লগবুক লোড করুন') : (loaded ? 'Refresh' : 'Load logbook')}
        </button>
      </div>

      {(summary.warning || summary.danger) && (
        <div className={`flex items-start gap-2 rounded-xl border p-3 text-sm font-semibold ${summary.danger ? 'border-red-300 bg-red-50 text-red-800' : 'border-amber-300 bg-amber-50 text-amber-800'}`}>
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>
            {bn
              ? `সতর্কবার্তা: আজকের রিড/রাইট ফ্রি সীমার ${summary.danger ? '৯০%' : '৭০%'} পেরিয়েছে। সীমা শেষ হলে অ্যাপ কিছুক্ষণ থামতে পারে, বিল আসবে না।`
              : `Warning: today's usage passed ${summary.danger ? '90%' : '70%'} of the free limit. The app may pause briefly at the limit; no bill is charged.`}
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border p-3">
          <div className="text-xs opacity-70">{bn ? 'আজকের রিড' : "Today's reads"}</div>
          <div className="text-xl font-bold">{num(summary.todayReads)}</div>
          <div className="text-xs opacity-70">
            {bn ? `ফ্রি সীমা ${num(DAILY_FREE_READ_LIMIT)}-এর ${num(summary.todayReadPercent)}%` : `${summary.todayReadPercent}% of ${num(DAILY_FREE_READ_LIMIT)} free`}
          </div>
          <div className="mt-2 h-2 rounded-full bg-black/10">
            <div className="h-2 rounded-full bg-emerald-600" style={{ width: `${Math.min(100, summary.todayReadPercent)}%` }} />
          </div>
        </div>
        <div className="rounded-xl border p-3">
          <div className="text-xs opacity-70">{bn ? 'আজকের রাইট' : "Today's writes"}</div>
          <div className="text-xl font-bold">{num(summary.todayWrites)}</div>
          <div className="text-xs opacity-70">
            {bn ? `ফ্রি সীমা ${num(DAILY_FREE_WRITE_LIMIT)}-এর ${num(summary.todayWritePercent)}%` : `${summary.todayWritePercent}% of ${num(DAILY_FREE_WRITE_LIMIT)} free`}
          </div>
          <div className="mt-2 h-2 rounded-full bg-black/10">
            <div className="h-2 rounded-full bg-sky-600" style={{ width: `${Math.min(100, summary.todayWritePercent)}%` }} />
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        {(['today', 'week', 'month'] as UsageRange[]).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRange(r)}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold ${range === r ? 'bg-emerald-700 text-white' : 'border'}`}
          >
            {bn ? (r === 'today' ? 'আজ' : r === 'week' ? 'এই সপ্তাহ' : 'এই মাস') : r}
          </button>
        ))}
        <span className="ml-auto text-xs opacity-70">
          {bn ? `মোট রিড ${num(summary.totalReads)} · রাইট ${num(summary.totalWrites)}` : `Reads ${num(summary.totalReads)} · Writes ${num(summary.totalWrites)}`}
        </span>
      </div>

      {error && <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{error}</div>}
      {loading && <div className="text-sm opacity-70">{bn ? 'লোড হচ্ছে…' : 'Loading…'}</div>}
      {loaded && !loading && !error && summary.users.length === 0 && (
        <div className="rounded-xl border p-4 text-sm opacity-80">
          {bn ? 'এখনো কোনো হিসাব জমা হয়নি। ব্যবহারকারীরা অ্যাপ খুললে এখানে নাম অনুযায়ী হিসাব আসবে।' : 'No usage recorded yet. It will appear here per user as people use the app.'}
        </div>
      )}

      {summary.users.length > 0 && (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs opacity-70">
                <th className="p-2">{bn ? 'ব্যবহারকারী' : 'User'}</th>
                <th className="p-2">{bn ? 'রোল' : 'Role'}</th>
                <th className="p-2 text-right">{bn ? 'রিড' : 'Reads'}</th>
                <th className="p-2 text-right">{bn ? 'রাইট' : 'Writes'}</th>
                <th className="p-2 text-right">{bn ? 'মোট' : 'Total'}</th>
              </tr>
            </thead>
            <tbody>
              {summary.users.map((u) => (
                <tr key={u.uid} className="border-b last:border-0">
                  <td className="p-2 font-semibold">
                    {u.name}
                    {u.studentName ? <span className="block text-xs font-normal opacity-70">{bn ? `শিক্ষার্থী: ${u.studentName}` : `Student: ${u.studentName}`}</span> : null}
                  </td>
                  <td className="p-2">{bn ? ROLE_BN[u.role] || u.role : u.role}</td>
                  <td className="p-2 text-right">{num(u.reads)}</td>
                  <td className="p-2 text-right">{num(u.writes)}</td>
                  <td className="p-2 text-right font-bold">{num(u.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
