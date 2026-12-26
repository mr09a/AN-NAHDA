import { describe, expect, test } from 'bun:test';

// Minimal localStorage stub for the policy module.
const store = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  key: (i: number) => Array.from(store.keys())[i] ?? null,
  get length() {
    return store.size;
  },
};

const {
  LOW_CHURN_TTL_MS,
  clearCollectionSyncTimestamps,
  getRequiredScopesForTab,
  markCollectionSynced,
  mergeActivatedScopes,
  readCachedDashboardSummary,
  shouldRefreshFromServer,
  writeCachedDashboardSummary,
} = await import('../src/lib/v2/cachePolicy');

describe('cache policy: refresh without change reads nothing', () => {
  test('first load with empty phone cache must fetch', () => {
    expect(shouldRefreshFromServer('ws', 'routines', LOW_CHURN_TTL_MS, false)).toBe(true);
  });

  test('cached rows inside TTL skip the server', () => {
    const now = 1_000_000_000;
    markCollectionSynced('ws', 'routines', now);
    expect(
      shouldRefreshFromServer('ws', 'routines', LOW_CHURN_TTL_MS, true, now + 60_000)
    ).toBe(false);
  });

  test('cached rows older than TTL refresh once', () => {
    const now = 1_000_000_000;
    markCollectionSynced('ws', 'holidays', now);
    expect(
      shouldRefreshFromServer('ws', 'holidays', LOW_CHURN_TTL_MS, true, now + LOW_CHURN_TTL_MS)
    ).toBe(true);
  });

  test('explicit sync clears timestamps so next load refetches', () => {
    const now = 1_000_000_000;
    markCollectionSynced('ws', 'classes', now);
    clearCollectionSyncTimestamps('ws');
    expect(shouldRefreshFromServer('ws', 'classes', LOW_CHURN_TTL_MS, true, now)).toBe(true);
  });
});

describe('tab scopes: only what the page needs', () => {
  test('students tab does not read routine, holidays, invites or exam schedules', () => {
    const scopes = getRequiredScopesForTab('students', 'admin');
    expect(scopes).toContain('students');
    expect(scopes).toEqual(['public_core', 'students', 'fees']);
    expect(scopes).not.toContain('routine');
    expect(scopes).not.toContain('holidays');
    expect(scopes).not.toContain('exam_schedules');
    expect(scopes).not.toContain('staff_admin');
  });

  test('dashboard does not activate staff admin or exam schedules', () => {
    const scopes = getRequiredScopesForTab('overview', 'admin');
    expect(scopes).not.toContain('staff_admin');
    expect(scopes).not.toContain('exam_schedules');
    expect(scopes).not.toContain('accounts');
    expect(scopes).not.toContain('logs');
  });

  test('guardian settings never activates staff admin', () => {
    expect(getRequiredScopesForTab('settings', 'guardian')).not.toContain('staff_admin');
    expect(getRequiredScopesForTab('settings', 'guardian')).not.toContain('accounts');
    expect(getRequiredScopesForTab('settings', 'guardian')).not.toContain('logs');
  });

  test('merge returns null when nothing new is needed', () => {
    const prev = new Set(getRequiredScopesForTab('students', 'admin'));
    expect(mergeActivatedScopes(prev, ['students'])).toBeNull();
    expect(mergeActivatedScopes(prev, ['routine'])?.has('routine')).toBe(true);
  });
});

describe('dashboard summary survives refresh', () => {
  test('write then read round-trips counts', () => {
    writeCachedDashboardSummary('ws', { totalStudents: 10, activeStudents: 9 });
    const read = readCachedDashboardSummary('ws');
    expect(read?.totalStudents).toBe(10);
    expect(read?.activeStudents).toBe(9);
  });
});

import {
  estimateDailyReads,
  getLastFullSyncMs,
  LOGIN_ACTIVITY_COOLDOWN_MS,
  markFullSynced,
  markPortalLoginLogged,
  mergeRowsById,
  needsFullSync,
  shouldLogPortalLogin,
} from '../src/lib/v2/cachePolicy';

describe('delta sync policy', () => {
  test('full sync only first time, forced, or weekly', () => {
    const now = 1_000_000_000_000;
    expect(needsFullSync(0, false, now)).toBe(true);
    expect(needsFullSync(now - 60_000, false, now)).toBe(false);
    expect(needsFullSync(now - 60_000, true, now)).toBe(true);
    expect(needsFullSync(now - 8 * 24 * 60 * 60_000, false, now)).toBe(true);
  });

  test('markFullSynced tracks both collection and weekly full sync timestamps', () => {
    const now = 1_700_000_000_000;
    markFullSynced('ws', 'students', now);
    expect(getLastFullSyncMs('ws', 'students')).toBe(now);
    clearCollectionSyncTimestamps('ws');
    expect(getLastFullSyncMs('ws', 'students')).toBe(0);
  });

  test('login activity cooldown suppresses reload log spam', () => {
    const now = 1_700_000_000_000;
    expect(shouldLogPortalLogin('ws', 'u1', 'admin', now)).toBe(true);
    markPortalLoginLogged('ws', 'u1', 'admin', now);
    expect(shouldLogPortalLogin('ws', 'u1', 'admin', now + 60_000)).toBe(false);
    expect(shouldLogPortalLogin('ws', 'u1', 'teacher', now + 60_000)).toBe(true);
    expect(
      shouldLogPortalLogin('ws', 'u1', 'admin', now + LOGIN_ACTIVITY_COOLDOWN_MS + 1)
    ).toBe(true);
  });

  test('merge replaces changed rows and appends new ones', () => {
    const base = [{ id: 'a', v: 1 }, { id: 'b', v: 2 }];
    const merged = mergeRowsById(base, [{ id: 'b', v: 20 }, { id: 'c', v: 3 }]);
    expect(merged).toEqual([{ id: 'a', v: 1 }, { id: 'b', v: 20 }, { id: 'c', v: 3 }]);
    expect(mergeRowsById(base, [])).toBe(base);
  });

  test('100 users stay far below the free 50k reads/day', () => {
    const reads = estimateDailyReads({
      users: 100,
      opensPerUser: 5,
      changedDocsPerDay: 50,
      firstLoadUsersPerDay: 5,
      fullListDocs: 600,
    });
    expect(reads).toBeLessThan(10_000);
  });
});

describe('cache-first bounded query shape (Rules listLimitOk)', () => {
  test('app queries stay bounded with limit(pageSize) / DEFAULT_PAGE_SIZE = 500, including delta queries', async () => {
    const loader = await Bun.file(new URL('../src/hooks/app/scopedLoaderHelpers.ts', import.meta.url)).text();
    expect(loader).toContain('DEFAULT_PAGE_SIZE = 500');
    expect(loader).toContain('limit(pageSize)');
    expect(loader).toContain('canDeltaSync');
    expect(loader).toContain('mergeRowsById(cachedRows, incoming)');
    expect(loader).not.toContain("query(colRef, where(deltaField, '>', since))");
  });
  test('workspaceService uses cache-first lookups and single-write audit logs', async () => {
    const profileSvc = await Bun.file(new URL('../src/lib/workspace/workspaceProfile.ts', import.meta.url)).text();
    const auditSvc = await Bun.file(new URL('../src/lib/workspace/activityAndDailyLogs.ts', import.meta.url)).text();
    const studentSaveSvc = await Bun.file(new URL('../src/lib/workspace/studentSave.ts', import.meta.url)).text();
    expect(profileSvc).toContain('if (options?.preferCache)');
    expect(auditSvc).toContain('Single authoritative audit log write to activityLogs');
    expect(studentSaveSvc).toContain('if (directoryChanged)');
  });
  test('refresh shows loading instead of 0 students / general user', async () => {
    const app = await Bun.file(new URL('../src/App.tsx', import.meta.url)).text();
    expect(app).toContain('bootResolving');
  });
});
