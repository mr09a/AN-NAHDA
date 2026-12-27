import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { db } from '../lib/firebase';
import {
  DAILY_FREE_READ_LIMIT,
  DAILY_FREE_WRITE_LIMIT,
  flushUsageLog,
  getCachedUsageRows,
  mergeUsageRows,
  pendingUsageRows,
  recordUsageReads,
  setCachedUsageRows,
  subscribeUsage,
  summarizeUsage,
  usageDateKey,
  usageRangeStart,
  type UsageDayRow,
  type UsageRange,
} from '../lib/usageLog';
import type { LangMode } from '../types/madrasa';

const ROLE_BN: Record<string, string> = {
  admin: 'অ্যাডমিন',
  head_teacher: 'প্রধান শিক্ষক',
  moderator: 'হিসাবরক্ষক',
  class_teacher: 'শ্রেণি শিক্ষক',
  teacher: 'বিষয় শিক্ষক',
  guardian: 'অভিভাবক',
  viewer: 'সাধারণ',
};

export function UsageLogPanel({
  workspaceId,
  lang,
  mode = 'workspace',
  currentUserUid,
}: {
  workspaceId: string;
  lang: LangMode;
  mode?: 'workspace' | 'self';
  currentUserUid?: string;
}) {
  const bn = lang === 'bn';
  const isSelf = mode === 'self';
  const [range, setRange] = useState<UsageRange>('today');
  const [rows, setRows] = useState<UsageDayRow[]>(() => getCachedUsageRows(workspaceId).rows);
  const [pending, setPending] = useState<UsageDayRow[]>(() => pendingUsageRows(workspaceId));
  const loadingRef = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(() => getCachedUsageRows(workspaceId).rows.length > 0);
  const todayKey = usageDateKey();

  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      setLoaded(true);
      const start = usageRangeStart('month', todayKey);
      const colRef = collection(db, 'workspaces', workspaceId, 'usageLogs');
      const q =
        isSelf && currentUserUid
          ? query(
              colRef,
              where('uid', '==', currentUserUid),
              where('dateKey', '>=', start),
              orderBy('dateKey', 'desc'),
              limit(100)
            )
          : query(
              colRef,
              where('dateKey', '>=', start),
              orderBy('dateKey', 'desc'),
              limit(500)
            );
      const snap = await getDocs(q);
      recordUsageReads(Math.max(1, snap.size));
      const fresh = snap.docs.map((d) => {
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
      });
      if (isSelf) {
        setRows((prev) => {
          const others = prev.filter((r) => r.uid !== currentUserUid);
          return [...others, ...fresh];
        });
      } else {
        setRows(fresh);
        setCachedUsageRows(workspaceId, fresh);
      }
    } catch {
      setError(
        bn
          ? 'লগবুকের তথ্য আনা যায়নি। নতুন অনুমতির নিয়ম প্রকাশ না হলে এমন হতে পারে — তথ্য ফোনে জমা থাকবে, নিয়ম প্রকাশের পর নিজে পাঠিয়ে দেবে।'
          : 'Could not load the logbook. If the new permission rules are not published yet, data stays queued on phones and will send itself later.'
      );
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [workspaceId, todayKey, bn, isSelf, currentUserUid]);

  // Number always visible: cached server total + this phone's unsent counts,
  // increasing instantly on every read/write; server refresh hourly, no button needed.
  useEffect(() => subscribeUsage(() => {
    setPending(pendingUsageRows(workspaceId));
    const c = getCachedUsageRows(workspaceId);
    if (c.rows.length) setRows(c.rows);
  }), [workspaceId]);
  useEffect(() => {
    const c = getCachedUsageRows(workspaceId);
    if (!c.rows.length || Date.now() - c.at > 60 * 60_000) void load();
    const t = setInterval(() => { void flushUsageLog().then(() => load()); }, 60 * 60_000);
    return () => clearInterval(t);
  }, [workspaceId, load]);

  const mergedRows = useMemo(() => {
    const all = mergeUsageRows(rows, pending);
    return isSelf && currentUserUid ? all.filter((r) => r.uid === currentUserUid) : all;
  }, [rows, pending, isSelf, currentUserUid]);

  const summary = useMemo(() => summarizeUsage(mergedRows, range, todayKey), [mergedRows, range, todayKey]);
  const num = (n: number) => n.toLocaleString(bn ? 'bn-BD' : 'en-US');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold">{bn ? 'রিড-রাইট লগবুক' : 'Read/Write Logbook'}</h3>
          <p className="text-xs opacity-70">
            {bn
              ? 'সংখ্যা সঙ্গে সঙ্গে বাড়ে, সার্ভারে পাঠায় ঘণ্টায় একবার, তখন প্রকৃত মোট মিলে যায়।'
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
        <>
          <div className="md:hidden space-y-2">
            {summary.users.map((u) => (
              <div key={u.uid} className="rounded-xl border border-slate-200 p-3 space-y-1.5 min-w-0">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{u.name}</p>
                    {u.studentName ? (
                      <p className="text-xs opacity-70 truncate">
                        {bn ? `শিক্ষার্থী: ${u.studentName}` : `Student: ${u.studentName}`}
                      </p>
                    ) : null}
                  </div>
                  <span className="text-xs font-medium opacity-75 shrink-0">
                    {bn ? ROLE_BN[u.role] || u.role : u.role}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-100 text-xs font-mono-tabular">
                  <div>
                    <span className="block opacity-60 font-sans">{bn ? 'রিড' : 'Reads'}</span>
                    <span className="font-semibold">{num(u.reads)}</span>
                  </div>
                  <div className="text-center">
                    <span className="block opacity-60 font-sans">{bn ? 'রাইট' : 'Writes'}</span>
                    <span className="font-semibold">{num(u.writes)}</span>
                  </div>
                  <div className="text-right">
                    <span className="block opacity-60 font-sans">{bn ? 'মোট' : 'Total'}</span>
                    <span className="font-bold">{num(u.total)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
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
        </>
      )}
    </div>
  );
}
