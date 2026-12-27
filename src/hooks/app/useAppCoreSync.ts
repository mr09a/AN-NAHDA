// এই ফাইলটি অ্যাপের প্রাথমিক পাবলিক ডাটা সিঙ্ক, অফলাইন আউটবক্স, সময় টিকার ও ম্যানুয়াল সিঙ্ক পরিচালনা করে।
import { useEffect } from 'react';
import { collection, getDocs, getDocsFromCache, limit, orderBy, query, type Query } from 'firebase/firestore';
import { checkAndRecordPostUpdate } from '../../lib/appVersion';
import { db } from '../../lib/firebase';
import { tabFromHash } from '../../lib/globalSearch';
import { recordUsageReads } from '../../lib/usageLog';
import {
  clearCollectionSyncTimestamps,
  LOW_CHURN_TTL_MS,
  MANUAL_SYNC_COOLDOWN_MS,
  markCollectionSynced,
  shouldRefreshFromServer,
} from '../../lib/v2/cachePolicy';
import { dedupeExamResults } from '../../lib/reportCard';
import { mergeExamResultRows } from '../../lib/examSync';
import { flushExamMarksOutbox } from '../../lib/v2/examMarksOutbox';
import { formatFirestoreLoadError } from '../../lib/v2/fastLoad';
import { flushFeeOutbox } from '../../lib/v2/feeOutbox';
import {
  getDefaultWorkspace,
  saveExamResultsBatch,
  saveFeePayment,
} from '../../lib/workspaceService';
import type {
  AcademicClass,
  ExamScheduleEntry,
  HolidayEntry,
  RoutineEntry,
} from '../../types/madrasa';
import type { AppStateBag } from './useAppState';

export function useAppCoreSync(state: AppStateBag) {
  const {
    lang,
    setNow,
    workspace,
    setWorkspace,
    authUser,
    access,
    dataLoading,
    setDataLoading,
    setLoadErrors,
    loadErrorsCountRef,
    setUsingPhoneCache,
    listenerRetryNonce,
    setListenerRetryNonce,
    manualSyncNonce,
    setManualSyncNonce,
    setManualSyncing,
    setActiveTab,
    activatedScopes,
    setIsOnline,
    setIsPageVisible,
    setPostUpdatedVersion,
    hasLoadedDataRef,
    workspaceInitStarted,
    quotaExhaustedUntilRef,
    lastForcedPublicNonceRef,
    lastManualSyncAtRef,
    suppressHashChangeRef,
    cacheRefreshersRef,
    refreshCachedCollections,
    showToast,
    setClasses,
    setRoutines,
    setHolidays,
    setExamSchedules,
    setExamResults,
    examSubjects,
    examResults,
  } = state;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => {
      setIsPageVisible(document.visibilityState !== 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const updateOnline = () => {
      const online = navigator.onLine;
      setIsOnline(online);
      if (
        online &&
        Date.now() >= quotaExhaustedUntilRef.current &&
        (!hasLoadedDataRef.current || loadErrorsCountRef.current > 0)
      ) {
        setListenerRetryNonce((n) => n + 1);
      }
    };
    const updateTab = () => {
      if (suppressHashChangeRef.current) return;
      const tab = tabFromHash(window.location.hash);
      if (tab) setActiveTab(tab);
    };
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    window.addEventListener('hashchange', updateTab);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      window.removeEventListener('hashchange', updateTab);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const flush = () => {
      void flushFeeOutbox((item) =>
        saveFeePayment(item.workspaceId, item.actorName, item.hijriOffsetDays, item.payload, item.studentName)
      ).then(({ sent, remaining }) => {
        if (sent > 0) {
          refreshCachedCollections('feePayments');
          showToast(`অফলাইনে জমা ${sent}টি ফি পাঠানো হয়েছে${remaining ? `, ${remaining}টি বাকি` : ''}`);
        }
      }).catch(() => undefined);

      if (authUser && workspace?.id) {
        void flushExamMarksOutbox(workspace.id, async (items) => {
          const first = items[0];
          const outcome = await saveExamResultsBatch(
            first.workspaceId,
            first.actorName,
            first.hijriOffsetDays,
            items.map((x) => ({
              result: x.result,
              studentName: x.studentName,
              studentRoll: x.studentRoll,
              changedSubjectIds: x.changedSubjectIds,
              removedSubjectIds: x.removedSubjectIds,
            })),
            first.contextLabel,
            {
              previousResults: examResults,
              subjects: examSubjects,
            }
          );
          return {
            confirmedStudentIds: outcome.confirmedStudentIds,
            mergedResults: outcome.mergedResults,
            failedEntries: outcome.failedEntries,
          };
        })
          .then(({ sent, remaining, mergedResults }) => {
            if (mergedResults.length > 0) {
              setExamResults((prev) =>
                dedupeExamResults(mergeExamResultRows(prev, mergedResults))
              );
            }
            if (sent > 0) {
              showToast(
                lang === 'bn'
                  ? `অফলাইনে জমা ${sent}টি পরীক্ষার নম্বর সার্ভারে পাঠানো হয়েছে${remaining ? ` (${remaining}টি বাকি)` : ''}`
                  : `Synced ${sent} queued exam mark(s)${remaining ? ` (${remaining} remaining)` : ''}`
              );
            }
          })
          .catch(() => undefined);
      }
    };
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.id, authUser?.uid]);

  const handleManualSync = () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showToast(
        lang === 'bn'
          ? 'ইন্টারনেট নেই — ফোনে জমা তথ্য দেখানো হচ্ছে'
          : 'Offline — showing cached data saved on this device'
      );
      return;
    }
    const nowMs = Date.now();
    if (nowMs - lastManualSyncAtRef.current < MANUAL_SYNC_COOLDOWN_MS) {
      showToast(
        lang === 'bn'
          ? 'তথ্য সবেমাত্র হালনাগাদ হয়েছে'
          : 'Data was just refreshed'
      );
      return;
    }
    lastManualSyncAtRef.current = nowMs;
    quotaExhaustedUntilRef.current = 0;
    clearCollectionSyncTimestamps(workspace?.id);
    setUsingPhoneCache(false);
    setLoadErrors((prev) => prev.filter((e) => e.code !== 'resource-exhausted'));
    setManualSyncing(true);
    setManualSyncNonce((n) => n + 1);
    setListenerRetryNonce((n) => n + 1);
    showToast(
      lang === 'bn'
        ? 'অনলাইন থেকে নতুন তথ্য আনা হচ্ছে…'
        : 'Refreshing latest data from server…'
    );
    window.setTimeout(() => setManualSyncing(false), 1800);
  };

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!authUser || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    if (workspaceInitStarted.current && workspace?.ownerId) return;
    workspaceInitStarted.current = true;

    let cancelled = false;
    void (async () => {
      try {
        const ws = await getDefaultWorkspace({ preferCache: true });
        if (!cancelled && ws) {
          setWorkspace(ws);
        }
      } catch {
        // Keep cached/default shell silently when offline or restricted.
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser, access?.kind, workspace?.ownerId]);

  useEffect(() => {
    const result = checkAndRecordPostUpdate();
    if (result?.updatedToVersion) {
      setPostUpdatedVersion(result.updatedToVersion);
      showToast(
        lang === 'bn'
          ? `সফলভাবে নতুন সংস্করণে (v${result.updatedToVersion}) আপডেট সম্পন্ন হয়েছে`
          : `Successfully updated to v${result.updatedToVersion}`
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!workspace) return;
    const activeWorkspaceId = workspace.id;
    let disposed = false;
    const unsubs: Array<() => void> = [];
    if (!hasLoadedDataRef.current) {
      setDataLoading(true);
    }

    const markDataLoaded = () => {
      hasLoadedDataRef.current = true;
      setDataLoading(false);
    };

    const recordError = (path: string, err: unknown) => {
      if (disposed) return;
      const formatted = formatFirestoreLoadError(err, path, lang);
      if (formatted.code === 'resource-exhausted' || formatted.code === 'unavailable') {
        if (formatted.code === 'resource-exhausted') {
          quotaExhaustedUntilRef.current = Date.now() + 5 * 60_000;
        }
        setUsingPhoneCache(true);
        markDataLoaded();
        return;
      }
      setLoadErrors((prev) => [
        ...prev.filter((e) => e.path !== path),
        formatted,
      ]);
      markDataLoaded();
    };
    const clearError = (path: string) => {
      if (disposed) return;
      setLoadErrors((prev) =>
        prev.some((e) => e.path === path) ? prev.filter((e) => e.path !== path) : prev
      );
    };

    const safetyTimer = window.setTimeout(() => {
      if (!disposed && !hasLoadedDataRef.current) {
        markDataLoaded();
        setUsingPhoneCache(true);
      }
    }, 4_500);

    const col = (name: string) => collection(db, `workspaces/${activeWorkspaceId}/${name}`);
    const loadPublicCachedFirst = <T,>(
      baseQuery: Query,
      path: string,
      setter: (rows: T[]) => void,
      maxDocs = 250,
      ttlMs = LOW_CHURN_TTL_MS
    ) => {
      const q = query(baseQuery, limit(maxDocs));
      const readCacheOnly = async () => {
        try {
          const cachedSnap = await getDocsFromCache(q);
          if (disposed) return false;
          if (!cachedSnap.empty) {
            window.clearTimeout(safetyTimer);
            setter(cachedSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T));
            markDataLoaded();
            return true;
          }
        } catch {
          // cache miss
        }
        return false;
      };
      cacheRefreshersRef.current.set(path, () => {
        void readCacheOnly();
      });
      unsubs.push(() => {
        cacheRefreshersRef.current.delete(path);
      });

      const shouldForcePublic = manualSyncNonce > lastForcedPublicNonceRef.current;
      void (async () => {
        const hasCached = await readCacheOnly();
        const canHitServer =
          (typeof navigator === 'undefined' || navigator.onLine !== false) &&
          Date.now() >= quotaExhaustedUntilRef.current;
        if (!canHitServer) {
          if (hasCached) setUsingPhoneCache(true);
          return;
        }
        if (!shouldForcePublic && !shouldRefreshFromServer(activeWorkspaceId, path, ttlMs, hasCached)) {
          return;
        }
        try {
          const serverSnap = await getDocs(q);
          recordUsageReads(Math.max(1, serverSnap.size));
          if (disposed) return;
          window.clearTimeout(safetyTimer);
          clearError(path);
          setter(serverSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T));
          markCollectionSynced(activeWorkspaceId, path);
          setUsingPhoneCache(false);
          markDataLoaded();
        } catch (err) {
          console.warn('Public loader unavailable', path, err);
          if (!hasCached) recordError(path, err);
          else setUsingPhoneCache(true);
        }
      })();
    };

    loadPublicCachedFirst<AcademicClass>(query(col('classes'), orderBy('order', 'asc')), 'classes', setClasses, 100);
    if (activatedScopes.has('routine')) {
      loadPublicCachedFirst<RoutineEntry>(query(col('routines')), 'routines', setRoutines, 250);
    }
    if (activatedScopes.has('holidays')) {
      loadPublicCachedFirst<HolidayEntry>(query(col('holidays'), orderBy('startDate', 'asc')), 'holidays', setHolidays, 150);
    }
    if (activatedScopes.has('exam_schedules')) {
      loadPublicCachedFirst<ExamScheduleEntry>(query(col('examSchedules'), orderBy('dateKey', 'asc')), 'examSchedules', setExamSchedules, 200);
    }

    if (manualSyncNonce > lastForcedPublicNonceRef.current) {
      lastForcedPublicNonceRef.current = manualSyncNonce;
    }

    return () => {
      disposed = true;
      window.clearTimeout(safetyTimer);
      unsubs.forEach((u) => u());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    workspace?.id,
    listenerRetryNonce,
    manualSyncNonce,
    activatedScopes.has('routine'),
    activatedScopes.has('holidays'),
    activatedScopes.has('exam_schedules'),
  ]);

  useEffect(() => {
    // Preload overview chunk immediately so dashboard renders without waterfall delay once data settles
    void import('../../components/OverviewAndClassesView');
  }, []);

  useEffect(() => {
    if (dataLoading) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;

    const prefetchQueue: Array<() => Promise<unknown>> = [
      () => import('../../components/StudentsAndMissingView'),
      () => import('../../components/FeesView'),
      () => import('../../components/ExamResultsView'),
    ];
    let cancelled = false;
    let timerId: number | undefined;
    let idx = 0;

    const scheduleNext = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (cancelled || idx >= prefetchQueue.length) return;
        const loader = prefetchQueue[idx++];
        const run = () => {
          if (cancelled) return;
          void loader().catch(() => undefined);
          if (idx < prefetchQueue.length) {
            scheduleNext(1400);
          }
        };
        const ric = (window as Window & {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        }).requestIdleCallback;
        if (typeof ric === 'function') {
          ric(run, { timeout: 2500 });
        } else {
          run();
        }
      }, delayMs);
    };

    scheduleNext(1600);
    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [dataLoading]);

  return { handleManualSync };
}
