import type { ActivePortalRole, ActiveTab } from '../../types/madrasa';

/**
 * Phone-first cache policy (user rule, 2026-12-23):
 * "Data stays saved on the phone; it loads once when it changes.
 *  Refreshing must not show a read/write when nothing changed."
 *
 * How it works:
 * - Firestore persistent local cache (IndexedDB) holds every document
 *   already read on this device. Screens render from that cache first.
 * - Low/medium-churn collections are only re-read from the server when
 *   their last successful sync is older than the TTL below, or when the
 *   user explicitly taps Sync. A refresh inside the TTL performs zero
 *   server reads for those collections.
 * - High-churn collections (students, fees, results, accounts) use
 *   listeners: with the persistent cache the server only sends (and
 *   bills) documents that actually changed since the last session.
 * - Only the scopes the current tab needs are activated, so opening the
 *   dashboard never reads staff invites, exam schedules, etc.
 */

export type DataScope =
  | 'notices'
  | 'students'
  | 'fees'
  | 'accounts'
  | 'results'
  | 'messages'
  | 'logs'
  | 'staff_admin'
  | 'routine'
  | 'holidays'
  | 'exam_schedules';

/** Rarely-changing lists: classes, routines, holidays, subjects, members. */
export const LOW_CHURN_TTL_MS = 24 * 60 * 60_000;
/** Lists that change a few times a day: notices, messages, logs. */
export const MEDIUM_CHURN_TTL_MS = 30 * 60_000;

const SYNC_TS_PREFIX = 'annahda_collection_sync_v1:';
const DASHBOARD_SUMMARY_PREFIX = 'annahda_dashboard_summary_v1:';

function syncKey(workspaceId: string, path: string): string {
  return `${SYNC_TS_PREFIX}${workspaceId}:${path}`;
}

function readSyncTimestamp(workspaceId: string, path: string): number {
  try {
    const raw = localStorage.getItem(syncKey(workspaceId, path));
    const ts = raw ? Number(raw) : 0;
    return Number.isFinite(ts) && ts > 0 ? ts : 0;
  } catch {
    return 0;
  }
}

/**
 * Decide whether a cache-first collection may hit the server now.
 * - No cached rows on this phone: yes (first load must fetch).
 * - Cached rows and last sync inside the TTL: no — refresh is free.
 * - Cached rows but sync older than the TTL: yes, once.
 */
export function shouldRefreshFromServer(
  workspaceId: string,
  path: string,
  ttlMs: number,
  hasCached: boolean,
  now: number = Date.now()
): boolean {
  if (!hasCached) return true;
  const last = readSyncTimestamp(workspaceId, path);
  if (!last) return true;
  return now - last >= ttlMs;
}

/** Record a successful server sync so refreshes inside the TTL stay free. */
export function markCollectionSynced(
  workspaceId: string,
  path: string,
  now: number = Date.now()
): void {
  try {
    localStorage.setItem(syncKey(workspaceId, path), String(now));
  } catch {
    // Storage full/blocked: worst case the next refresh re-reads once.
  }
}

/** Forget sync timestamps (explicit user Sync) so the next load refetches. */
export function clearCollectionSyncTimestamps(workspaceId?: string | null): void {
  try {
    const prefix = workspaceId ? `${SYNC_TS_PREFIX}${workspaceId}:` : SYNC_TS_PREFIX;
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix)) keys.push(key);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

/**
 * Firestore scopes each tab actually needs. Anything not listed here is
 * not read at all until its tab is opened. Staff-only scopes are never
 * activated for guardians/general users.
 */
export function getRequiredScopesForTab(
  tab: ActiveTab,
  portalRole: ActivePortalRole | null
): DataScope[] {
  const isGuardian = portalRole === 'guardian';
  switch (tab) {
    case 'overview':
      // Dashboard cards: students + fees for dues, notices, today's
      // routine/holiday strip. All cache-first with TTL, so a refresh
      // inside the TTL reads nothing from the server.
      return isGuardian
        ? ['students', 'fees', 'results', 'notices', 'routine', 'holidays']
        : ['students', 'fees', 'notices', 'routine', 'holidays'];
    case 'classes':
      return ['students', 'routine'];
    case 'students':
    case 'missing_docs':
      return ['students'];
    case 'fees':
      return ['students', 'fees'];
    case 'accounts':
      return ['students', 'fees', 'accounts'];
    case 'reports':
      return ['students', 'fees', 'accounts', 'results'];
    case 'results':
      return ['students', 'results', 'exam_schedules'];
    case 'routine':
      return ['routine', 'students'];
    case 'holidays':
      return ['holidays', 'notices'];
    case 'daily_log':
      return ['logs', 'students'];
    case 'messages':
      return ['messages', 'students'];
    case 'settings':
      return isGuardian ? ['students'] : ['staff_admin', 'students', 'logs'];
    default:
      return ['students'];
  }
}

/**
 * Union of already-activated scopes with newly needed ones.
 * Returns null when nothing new is needed so React state (and therefore
 * the loaders) does not churn on every tab switch.
 */
export function mergeActivatedScopes(
  prev: Set<DataScope>,
  needed: DataScope[]
): Set<DataScope> | null {
  const missing = needed.filter((s) => !prev.has(s));
  if (missing.length === 0) return null;
  const next = new Set(prev);
  missing.forEach((s) => next.add(s));
  return next;
}

export interface CachedDashboardSummary {
  totalStudents: number;
  activeStudents: number;
  savedAt: number;
}

/** Persist tiny dashboard counts so they survive refresh/app restart. */
export function writeCachedDashboardSummary(
  workspaceId: string,
  summary: { totalStudents: number; activeStudents: number }
): void {
  try {
    const payload: CachedDashboardSummary = { ...summary, savedAt: Date.now() };
    localStorage.setItem(
      `${DASHBOARD_SUMMARY_PREFIX}${workspaceId}`,
      JSON.stringify(payload)
    );
  } catch {
    // ignore
  }
}

export function readCachedDashboardSummary(
  workspaceId: string
): CachedDashboardSummary | null {
  try {
    const raw = localStorage.getItem(`${DASHBOARD_SUMMARY_PREFIX}${workspaceId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedDashboardSummary;
    if (
      !parsed ||
      typeof parsed.totalStudents !== 'number' ||
      typeof parsed.activeStudents !== 'number'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Delta sync for large collections (students, fees, results, accounts,
 * enrollment history, student directory).
 *
 * Why: a full-collection Firestore listener is re-billed for the whole
 * result set when it reconnects after being disconnected for more than
 * 30 minutes. With 100 users opening the app a few times a day that
 * alone can exhaust the free 50k reads/day. Instead:
 * - The phone cache (IndexedDB) holds the full list; screens render it
 *   instantly with zero server reads.
 * - A delta listener only asks for documents whose updatedAt/createdAt
 *   is newer than the last successful sync on this phone, so the server
 *   sends (and bills) only documents that actually changed. While the
 *   app stays open, other users' changes arrive through the same delta
 *   listener as single documents — combined online update, no reload.
 * - A full re-read happens only on first load, on explicit user Sync,
 *   or once a week as a safety reconcile (covers hard deletes, which
 *   these collections do not use: students are soft-archived and fee /
 *   result / account records are never hard-deleted).
 */
export const DELTA_FULL_SYNC_INTERVAL_MS = 7 * 24 * 60 * 60_000;
/** Small overlap so clock skew can never hide a change. */
export const DELTA_OVERLAP_MS = 5 * 60_000;

const DELTA_SYNC_PREFIX = 'annahda_delta_sync_v1:';

function deltaKey(workspaceId: string, path: string): string {
  return `${DELTA_SYNC_PREFIX}${workspaceId}:${path}`;
}

export function readDeltaSyncTimestamp(workspaceId: string, path: string): number {
  try {
    const ts = Number(localStorage.getItem(deltaKey(workspaceId, path)) || 0);
    return Number.isFinite(ts) && ts > 0 ? ts : 0;
  } catch {
    return 0;
  }
}

export function writeDeltaSyncTimestamp(
  workspaceId: string,
  path: string,
  now: number = Date.now()
): void {
  try {
    localStorage.setItem(deltaKey(workspaceId, path), String(now));
  } catch {
    // ignore: worst case the next open delta-reads a few extra docs
  }
}

/** Full read only when never synced, forced, or the weekly reconcile is due. */
export function needsFullSync(
  lastSyncTs: number,
  force: boolean,
  now: number = Date.now()
): boolean {
  if (force) return true;
  if (!lastSyncTs) return true;
  return now - lastSyncTs >= DELTA_FULL_SYNC_INTERVAL_MS;
}

/** Merge changed rows into the cached list by id; returns a new array. */
export function mergeRowsById<T extends { id: string }>(base: T[], changed: T[]): T[] {
  if (changed.length === 0) return base;
  const byId = new Map(base.map((row) => [row.id, row]));
  for (const row of changed) byId.set(row.id, row);
  return Array.from(byId.values());
}

/**
 * Rough daily-read estimate for the report/tests: each user opening the
 * app reads the access doc + workspace (cache-first, ~0-2), low-churn
 * lists 0 inside TTL, and delta listeners only deliver documents that
 * changed that day. Even if every change is delivered to every user,
 * reads stay orders of magnitude below the free 50k/day.
 */
export function estimateDailyReads(input: {
  users: number;
  opensPerUser: number;
  changedDocsPerDay: number;
  firstLoadUsersPerDay: number;
  fullListDocs: number;
}): number {
  const perOpen = 2; // access/workspace cache-first worst case
  return (
    input.users * input.opensPerUser * perOpen +
    input.users * input.changedDocsPerDay +
    input.firstLoadUsersPerDay * input.fullListDocs
  );
}
