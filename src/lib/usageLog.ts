/**
 * Read/write usage logbook (রিড-রাইট লগবুক).
 *
 * Counting happens on the phone only. Totals are accumulated in
 * localStorage and flushed as ONE summary document per user per day
 * (workspaces/{id}/usageLogs/{dateKey}_{uid}) at most once an hour
 * (FLUSH_INTERVAL_MS) — so the logbook itself costs ~1 write per
 * active user per hour and never a read. Counts are approximate: cache reads are
 * free and are not counted; server document reads/writes are.
 */
import { doc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export const DAILY_FREE_READ_LIMIT = 50000;
export const DAILY_FREE_WRITE_LIMIT = 20000;
export const FLUSH_INTERVAL_MS = 60 * 60_000; // ঘণ্টায় একবার
const QUEUE_KEY = 'annahda-usage-queue-v1';
const CACHE_KEY = 'annahda-usage-cache-v1';
const listeners = new Set<() => void>();
function notifyUsage(){ listeners.forEach(f=>{try{f()}catch{}}); }
export function subscribeUsage(fn:()=>void){ listeners.add(fn); return ()=>{listeners.delete(fn)}; }

export interface UsageIdentity {
  workspaceId: string;
  uid: string;
  name: string;
  role: string;
  /** Guardian only: the child's name, so admin sees whose guardian it is. */
  studentName?: string;
}

export interface UsageDayRow {
  dateKey: string;
  uid: string;
  name: string;
  role: string;
  studentName?: string;
  reads: number;
  writes: number;
}

interface QueuedUsage extends UsageDayRow {
  workspaceId: string;
}

/** Asia/Dhaka calendar date key (YYYY-MM-DD), matching quota reset day. */
export function usageDateKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function usageDocId(dateKey: string, uid: string): string {
  return `${dateKey}_${uid}`.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 160);
}

let identity: UsageIdentity | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;

function readQueue(): QueuedUsage[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(rows: QueuedUsage[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(rows.slice(-60)));
  } catch {
    // storage full/blocked: counting is best-effort, never break the app
  }
}

export function setUsageIdentity(next: UsageIdentity | null): void {
  identity = next && next.workspaceId && next.uid ? next : null;
  if (identity) scheduleFlush();
}

function scheduleFlush(): void {
  if (flushTimer || typeof window === 'undefined') return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushUsageLog();
  }, FLUSH_INTERVAL_MS);
}

function record(reads: number, writes: number): void {
  if (!identity || (reads <= 0 && writes <= 0)) return;
  const dateKey = usageDateKey();
  const queue = readQueue();
  const existing = queue.find(
    (r) => r.workspaceId === identity!.workspaceId && r.uid === identity!.uid && r.dateKey === dateKey
  );
  if (existing) {
    existing.reads += reads;
    existing.writes += writes;
    existing.name = identity.name || existing.name;
    existing.role = identity.role || existing.role;
    if (identity.studentName) existing.studentName = identity.studentName;
  } else {
    queue.push({
      workspaceId: identity.workspaceId,
      uid: identity.uid,
      dateKey,
      name: identity.name || 'ব্যবহারকারী',
      role: identity.role || 'viewer',
      ...(identity.studentName ? { studentName: identity.studentName } : {}),
      reads,
      writes,
    });
  }
  writeQueue(queue);
  notifyUsage();
  scheduleFlush();
}

export function recordUsageReads(count: number): void {
  if (Number.isFinite(count) && count > 0) record(Math.round(count), 0);
}

export function recordUsageWrites(count: number): void {
  if (Number.isFinite(count) && count > 0) record(0, Math.round(count));
}

/** Send queued daily summaries. Failures keep the queue for a later retry. */
export async function flushUsageLog(): Promise<void> {
  if (flushing || typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const queue = readQueue();
  if (queue.length === 0) return;
  flushing = true;
  const sent: QueuedUsage[] = [];
  try {
    for (const row of queue) {
      await setDoc(
        doc(db, 'workspaces', row.workspaceId, 'usageLogs', usageDocId(row.dateKey, row.uid)),
        {
          dateKey: row.dateKey,
          uid: row.uid,
          name: row.name.slice(0, 120),
          role: row.role.slice(0, 40),
          studentName: (row.studentName || '').slice(0, 120),
          reads: increment(row.reads),
          writes: increment(row.writes),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      sent.push(row);
    }
  } catch {
    // Rules not published yet / offline / quota: keep unsent rows queued.
  } finally {
    flushing = false;
    if (sent.length > 0) {
      // Rows that grew during flush keep only the unsent remainder.
      const adjusted = readQueue().flatMap((r) => {
        const s = sent.find((x) => x.workspaceId === r.workspaceId && x.uid === r.uid && x.dateKey === r.dateKey);
        if (!s) return [r];
        const reads = r.reads - s.reads;
        const writes = r.writes - s.writes;
        return reads > 0 || writes > 0 ? [{ ...r, reads: Math.max(0, reads), writes: Math.max(0, writes) }] : [];
      });
      writeQueue(adjusted);
      for(const row of sent){ const c=getCachedUsageRows(row.workspaceId);
        if(c.rows.length) setCachedUsageRows(row.workspaceId, mergeUsageRows(c.rows,[row])); }
      notifyUsage();
      // The flush itself was one write per summary; count it honestly
      // into the next batch instead of recursing.
      if (identity) record(0, sent.length);
    }
  }
}



/* ---------- phone-side live view: cached server rows + unsent queue ---------- */
export function pendingUsageRows(workspaceId: string): UsageDayRow[] {
  return readQueue().filter(r=>r.workspaceId===workspaceId).map(({workspaceId:_w,...r})=>r);
}
export function getCachedUsageRows(workspaceId: string): {rows: UsageDayRow[]; at: number} {
  try{ const v=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');
    if(v && v.workspaceId===workspaceId && Array.isArray(v.rows)) return {rows:v.rows, at:Number(v.at)||0};
  }catch{}
  return {rows:[], at:0};
}
export function setCachedUsageRows(workspaceId: string, rows: UsageDayRow[]): void {
  try{ localStorage.setItem(CACHE_KEY, JSON.stringify({workspaceId, rows, at:Date.now()})); }catch{}
  notifyUsage();
}
/** Server rows + this phone's unsent counts = exact live total, no double count. */
export function mergeUsageRows(server: UsageDayRow[], pending: UsageDayRow[]): UsageDayRow[] {
  const map=new Map<string,UsageDayRow>();
  for(const r of [...server,...pending]){
    const k=`${r.dateKey}_${r.uid}`; const cur=map.get(k);
    if(cur){ cur.reads+=Number(r.reads)||0; cur.writes+=Number(r.writes)||0; if(r.name)cur.name=r.name; if(r.studentName)cur.studentName=r.studentName; }
    else map.set(k,{...r, reads:Number(r.reads)||0, writes:Number(r.writes)||0});
  }
  return [...map.values()];
}

/* ---------- pure aggregation for the admin panel (unit-tested) ---------- */

export type UsageRange = 'today' | 'week' | 'month';

export function usageRangeStart(range: UsageRange, todayKey: string): string {
  const [y, m, d] = todayKey.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  if (range === 'week') base.setUTCDate(base.getUTCDate() - 6);
  if (range === 'month') base.setUTCDate(base.getUTCDate() - 29);
  return base.toISOString().slice(0, 10);
}

export interface UsageUserSummary {
  uid: string;
  name: string;
  role: string;
  studentName?: string;
  reads: number;
  writes: number;
  total: number;
}

export function summarizeUsage(rows: UsageDayRow[], range: UsageRange, todayKey: string) {
  const start = usageRangeStart(range, todayKey);
  const inRange = rows.filter((r) => r.dateKey >= start && r.dateKey <= todayKey);
  const byUser = new Map<string, UsageUserSummary>();
  for (const row of inRange) {
    const cur = byUser.get(row.uid) || {
      uid: row.uid, name: row.name, role: row.role,
      studentName: row.studentName, reads: 0, writes: 0, total: 0,
    };
    cur.reads += Number(row.reads) || 0;
    cur.writes += Number(row.writes) || 0;
    cur.total = cur.reads + cur.writes;
    if (row.name) cur.name = row.name;
    if (row.studentName) cur.studentName = row.studentName;
    byUser.set(row.uid, cur);
  }
  const users = [...byUser.values()].sort((a, b) => b.total - a.total);
  const todayRows = rows.filter((r) => r.dateKey === todayKey);
  const todayReads = todayRows.reduce((s, r) => s + (Number(r.reads) || 0), 0);
  const todayWrites = todayRows.reduce((s, r) => s + (Number(r.writes) || 0), 0);
  return {
    users,
    totalReads: users.reduce((s, u) => s + u.reads, 0),
    totalWrites: users.reduce((s, u) => s + u.writes, 0),
    todayReads,
    todayWrites,
    todayReadPercent: Math.round((todayReads / DAILY_FREE_READ_LIMIT) * 1000) / 10,
    todayWritePercent: Math.round((todayWrites / DAILY_FREE_WRITE_LIMIT) * 1000) / 10,
    warning: todayReads >= DAILY_FREE_READ_LIMIT * 0.7 || todayWrites >= DAILY_FREE_WRITE_LIMIT * 0.7,
    danger: todayReads >= DAILY_FREE_READ_LIMIT * 0.9 || todayWrites >= DAILY_FREE_WRITE_LIMIT * 0.9,
  };
}
