import type { ActiveTab } from '../../types/madrasa';

export type DataScope =
  | 'public_core'
  | 'routine'
  | 'holidays'
  | 'exam_schedules'
  | 'notices'
  | 'students'
  | 'fees'
  | 'accounts'
  | 'results'
  | 'messages'
  | 'logs'
  | 'own_logs'
  | 'staff_admin';

/**
 * Maps each tab to strictly the data scopes it needs.
 */
export const TAB_REQUIRED_SCOPES: Record<ActiveTab, readonly DataScope[]> = {
  overview: ['public_core', 'students', 'fees', 'notices'],
  routine: ['public_core', 'routine'],
  holidays: ['public_core', 'holidays', 'notices'],
  daily_log: ['public_core', 'logs', 'students'],
  classes: ['public_core', 'students'],
  students: ['public_core', 'students', 'fees'],
  missing_docs: ['public_core', 'students'],
  fees: ['public_core', 'students', 'fees'],
  accounts: ['public_core', 'accounts', 'fees'],
  reports: ['public_core', 'students', 'fees', 'accounts', 'results'],
  results: ['public_core', 'students', 'results', 'exam_schedules'],
  messages: ['public_core', 'students', 'fees', 'results', 'messages', 'notices'],
  voice_alerts: ['public_core', 'students', 'fees'],
  change_requests: ['public_core', 'students'],
  complaints: ['public_core'],
  settings: [
    'public_core',
    'students',
    'routine',
    'holidays',
    'exam_schedules',
    'notices',
    'results',
    'accounts',
    'logs',
    'own_logs',
    'staff_admin',
  ],
};

export function getRequiredScopesForTab(
  tab: ActiveTab,
  portalRole?: string | null,
  settingsSection?: string
): DataScope[] {
  const base = TAB_REQUIRED_SCOPES[tab] || ['public_core'];
  if (portalRole === 'guardian') {
    const filtered = base.filter(
      (scope) => scope !== 'staff_admin' && scope !== 'accounts' && scope !== 'logs' && scope !== 'own_logs'
    );
    if (tab === 'overview') {
      return Array.from(new Set([...filtered, 'messages']));
    }
    return filtered;
  }
  if (portalRole && portalRole !== 'admin') {
    if (tab === 'settings') {
      if (settingsSection === 'activity') {
        return portalRole === 'head_teacher'
          ? ['public_core', 'logs', 'own_logs']
          : ['public_core', 'own_logs'];
      }
      if (settingsSection === 'usage' || settingsSection === 'appearance' || settingsSection === 'profile') {
        return ['public_core'];
      }
    }
    return base.filter((scope) => scope !== 'staff_admin');
  }
  return [...base];
}

export function mergeActivatedScopes(
  prev: ReadonlySet<DataScope>,
  incoming: readonly DataScope[]
): Set<DataScope> | null {
  let changed = false;
  const next = new Set(prev);
  for (const scope of incoming) {
    if (!next.has(scope)) {
      next.add(scope);
      changed = true;
    }
  }
  return changed ? next : null;
}

const SYNC_TS_PREFIX = 'annahda_sync_ts_v1:';
const FULL_SYNC_TS_PREFIX = 'annahda_full_sync_ts_v1:';
const LOGIN_LOG_TS_PREFIX = 'annahda_login_log_ts_v1:';

export const LOW_CHURN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const MEDIUM_CHURN_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
export const PUBLIC_NOTICE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
export const SUBJECTS_SYNC_TTL_MS = 60 * 60 * 1000; // 60 minutes
export const RESULTS_SYNC_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const DEFAULT_SYNC_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const WEEKLY_FULL_SYNC_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const MANUAL_SYNC_COOLDOWN_MS = 10 * 1000; // 10 seconds debounce
export const LOGIN_ACTIVITY_COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12 hours per role/session

/** Returns true when a full collection sync is required (first time, forced, or weekly refresh). */
export function needsFullSync(
  lastSyncMs: number,
  force = false,
  nowMs = Date.now(),
  fullSyncIntervalMs = WEEKLY_FULL_SYNC_MS
): boolean {
  if (force || !lastSyncMs || lastSyncMs <= 0) return true;
  return nowMs - lastSyncMs >= fullSyncIntervalMs;
}

/** Merges changed/new records by id while preserving base array identity when nothing arrived. */
export function mergeRowsById<T extends { id: string }>(base: T[], incoming: T[]): T[] {
  if (!incoming || incoming.length === 0) return base;
  const byId = new Map<string, number>();
  const next = base.slice();
  for (let i = 0; i < next.length; i += 1) {
    byId.set(next[i].id, i);
  }
  for (const row of incoming) {
    const idx = byId.get(row.id);
    if (idx !== undefined) {
      next[idx] = row;
    } else {
      byId.set(row.id, next.length);
      next.push(row);
    }
  }
  return next;
}

export interface DailyReadEstimateInput {
  users: number;
  opensPerUser: number;
  changedDocsPerDay: number;
  firstLoadUsersPerDay: number;
  fullListDocs: number;
}

/** Estimates daily Firestore read units for a local-first cache + changed-only sync strategy. */
export function estimateDailyReads(input: DailyReadEstimateInput): number {
  const firstLoads = Math.max(0, input.firstLoadUsersPerDay) * Math.max(0, input.fullListDocs);
  const deltaPerOpen = Math.max(0, Math.min(input.changedDocsPerDay, 5));
  const returningOpens =
    Math.max(0, input.users) * Math.max(0, input.opensPerUser) * deltaPerOpen;
  return Math.round(firstLoads + returningOpens);
}

function syncTsKey(workspaceId: string, collectionKey: string): string {
  return `${SYNC_TS_PREFIX}${workspaceId}:${collectionKey}`;
}

function fullSyncTsKey(workspaceId: string, collectionKey: string): string {
  return `${FULL_SYNC_TS_PREFIX}${workspaceId}:${collectionKey}`;
}

export function getLastCollectionSyncMs(
  workspaceId: string,
  collectionKey: string
): number {
  try {
    const raw = localStorage.getItem(syncTsKey(workspaceId, collectionKey));
    const parsed = Number(raw || 0);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function getLastFullSyncMs(
  workspaceId: string,
  collectionKey: string
): number {
  try {
    const raw = localStorage.getItem(fullSyncTsKey(workspaceId, collectionKey));
    const parsed = Number(raw || 0);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function markCollectionSynced(
  workspaceId: string,
  collectionKey: string,
  timestampMs = Date.now()
): void {
  try {
    localStorage.setItem(syncTsKey(workspaceId, collectionKey), String(timestampMs));
  } catch {
    // ignore storage quota / privacy restrictions
  }
}

export function markFullSynced(
  workspaceId: string,
  collectionKey: string,
  timestampMs = Date.now()
): void {
  try {
    localStorage.setItem(fullSyncTsKey(workspaceId, collectionKey), String(timestampMs));
    localStorage.setItem(syncTsKey(workspaceId, collectionKey), String(timestampMs));
  } catch {
    // ignore storage quota / privacy restrictions
  }
}

export function clearCollectionSyncTimestamps(workspaceId?: string): void {
  try {
    const syncPrefix = workspaceId ? `${SYNC_TS_PREFIX}${workspaceId}:` : SYNC_TS_PREFIX;
    const fullPrefix = workspaceId ? `${FULL_SYNC_TS_PREFIX}${workspaceId}:` : FULL_SYNC_TS_PREFIX;
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(syncPrefix) || k.startsWith(fullPrefix))) toRemove.push(k);
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export function shouldRefreshFromServer(
  workspaceId: string,
  collectionKey: string,
  ttlMs = DEFAULT_SYNC_TTL_MS,
  hasCachedDocs = false,
  nowMs = Date.now()
): boolean {
  if (!hasCachedDocs) return true;
  const lastMs = getLastCollectionSyncMs(workspaceId, collectionKey);
  if (!lastMs) return true;
  return nowMs - lastMs >= ttlMs;
}

/**
 * Prevents page reloads / PWA restarts from writing a new `login` entry to
 * Firestore activityLogs every time. Logs at most once per browser tab session
 * and within the 12-hour per-role cooldown window.
 */
export function shouldLogPortalLogin(
  workspaceId: string,
  uid: string,
  role: string,
  nowMs = Date.now(),
  cooldownMs = LOGIN_ACTIVITY_COOLDOWN_MS
): boolean {
  const key = `${LOGIN_LOG_TS_PREFIX}${workspaceId}:${uid}:${role}`;
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(key)) {
      return false;
    }
  } catch {
    // ignore sessionStorage error
  }
  try {
    const lastMs = Number(localStorage.getItem(key) || 0);
    if (Number.isFinite(lastMs) && lastMs > 0 && nowMs - lastMs < cooldownMs) {
      return false;
    }
  } catch {
    // ignore localStorage error
  }
  return true;
}

export function markPortalLoginLogged(
  workspaceId: string,
  uid: string,
  role: string,
  nowMs = Date.now()
): void {
  const key = `${LOGIN_LOG_TS_PREFIX}${workspaceId}:${uid}:${role}`;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(key, String(nowMs));
    }
  } catch {
    // ignore
  }
  try {
    localStorage.setItem(key, String(nowMs));
  } catch {
    // ignore
  }
}

const DASHBOARD_SUMMARY_PREFIX = 'annahda_dash_summary_v1:';

export interface CachedDashboardSummary {
  updatedAtMs: number;
  totalStudents: number;
  activeStudents: number;
  totalCollectedThisMonth?: number;
}

export function readCachedDashboardSummary(
  workspaceId: string
): CachedDashboardSummary | null {
  try {
    const raw = localStorage.getItem(`${DASHBOARD_SUMMARY_PREFIX}${workspaceId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedDashboardSummary;
    if (!parsed || typeof parsed.totalStudents !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCachedDashboardSummary(
  workspaceId: string,
  summary: Omit<CachedDashboardSummary, 'updatedAtMs'>
): void {
  try {
    localStorage.setItem(
      `${DASHBOARD_SUMMARY_PREFIX}${workspaceId}`,
      JSON.stringify({ ...summary, updatedAtMs: Date.now() })
    );
  } catch {
    // ignore
  }
}

/**
 * Deterministic fingerprint for a guardianAccess doc so rebuildGuardianAccess
 * skips writing documents whose phone/roll/name/student list did not change.
 */
export function guardianAccessContentSignature(data: {
  studentIds: string[];
  students: Array<{
    id?: string;
    studentId?: string;
    nameBn?: string;
    nameEn?: string;
    classId?: string;
    classRoll?: number;
  }>;
  status?: string;
}): string {
  const sortedIds = [...(data.studentIds || [])].map(String).sort();
  const sortedStudents = [...(data.students || [])]
    .map((s) => ({
      id: String(s.studentId || s.id || ''),
      nameBn: String(s.nameBn || ''),
      nameEn: String(s.nameEn || ''),
      classId: String(s.classId || ''),
      classRoll: typeof s.classRoll === 'number' ? s.classRoll : null,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
  return JSON.stringify({
    status: data.status || 'active',
    studentIds: sortedIds,
    students: sortedStudents,
  });
}
