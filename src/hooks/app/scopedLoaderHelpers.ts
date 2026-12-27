// এই ফাইলটি ক্যাশ-ফার্স্ট, TTL এবং ডেল্টা সিঙ্ক ভিত্তিক Firestore কালেকশন লোডার ফ্যাক্টরি প্রদান করে।
import type { MutableRefObject } from 'react';
import {
  collection,
  getDocs,
  getDocsFromCache,
  limit,
  query,
  startAfter,
  Timestamp,
  where,
  type Query,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { computeDeltaCursorSinceMs, computeMaxServerTimestampMs } from '../../lib/examSync';
import { db } from '../../lib/firebase';
import { recordUsageReads } from '../../lib/usageLog';
import {
  getLastCollectionSyncMs,
  getLastFullSyncMs,
  LOW_CHURN_TTL_MS,
  markCollectionSynced,
  markFullSynced,
  MEDIUM_CHURN_TTL_MS,
  mergeRowsById,
  needsFullSync,
  shouldRefreshFromServer,
} from '../../lib/v2/cachePolicy';

export interface LoadCachedOptions<T> {
  pageSize?: number;
  ttlMs?: number;
  paginate?: boolean;
  maxPages?: number;
  deltaCollection?: string;
  deltaField?: 'updatedAt' | 'createdAt';
  sortRows?: (rows: T[]) => T[];
  onLoaded?: () => void;
}

export const sortNewestFirst = <T extends { createdAt?: unknown }>(rows: T[]): T[] => {
  const tsMs = (v: unknown): number => {
    const obj = v as { toMillis?: () => number; seconds?: number; _seconds?: number } | null | undefined;
    if (obj && typeof obj.toMillis === 'function') return obj.toMillis();
    const sec = typeof obj?.seconds === 'number' ? obj.seconds : obj?._seconds;
    return typeof sec === 'number' ? sec * 1000 : 0;
  };
  return rows.slice().sort((a, b) => tsMs(b.createdAt) - tsMs(a.createdAt));
};

export const sortByOrder = <T extends { order?: number }>(rows: T[]): T[] =>
  rows.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

export function createScopedLoaders(params: {
  activeWorkspaceId: string;
  isDisposed: () => boolean;
  shouldForceScoped: boolean;
  unsubs: Array<() => void>;
  cacheRefreshersRef: MutableRefObject<Map<string, () => void>>;
  quotaExhaustedUntilRef: MutableRefObject<number>;
  markDataLoaded: () => void;
  setPagedDataNotice: (v: boolean) => void;
  setUsingPhoneCache: (v: boolean) => void;
  setExamResultsReadyNonce: (fn: (n: number) => number) => void;
  clearError: (path: string) => void;
  onErr: (path: string) => (err: unknown) => void;
}) {
  const {
    activeWorkspaceId,
    isDisposed,
    shouldForceScoped,
    unsubs,
    cacheRefreshersRef,
    quotaExhaustedUntilRef,
    markDataLoaded,
    setPagedDataNotice,
    setUsingPhoneCache,
    setExamResultsReadyNonce,
    clearError,
    onErr,
  } = params;

  const DEFAULT_PAGE_SIZE = 500;
  const DEFAULT_MAX_PAGES = 10;
  const col = (name: string) => collection(db, `workspaces/${activeWorkspaceId}/${name}`);

  const loadCachedFirst = <T extends { id: string }>(
    baseQuery: Query,
    path: string,
    setter: (rows: T[]) => void,
    options?: LoadCachedOptions<T>
  ) => {
    const pageSize = options?.pageSize ?? 200;
    const ttlMs = options?.ttlMs ?? LOW_CHURN_TTL_MS;
    const shouldPaginate = options?.paginate ?? false;
    const maxPages = options?.maxPages ?? DEFAULT_MAX_PAGES;
    const cacheQuery = shouldPaginate
      ? query(baseQuery, limit(pageSize * maxPages))
      : query(baseQuery, limit(pageSize));
    let cachedRows: T[] = [];
    let hasKnownCache = false;
    const applyRows = (rows: T[]) => {
      setter(options?.sortRows ? options.sortRows(rows) : rows);
    };
    const notifyLoaded = () => {
      if (!isDisposed()) options?.onLoaded?.();
    };
    const readCacheOnly = async (allowEmptyUpdate = false) => {
      try {
        const cachedSnap = await getDocsFromCache(cacheQuery);
        if (isDisposed()) return false;
        if (!cachedSnap.empty) {
          hasKnownCache = true;
          cachedRows = cachedSnap.docs.map(
            (d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T
          );
          if (shouldPaginate && cachedSnap.docs.length > pageSize) setPagedDataNotice(true);
          applyRows(cachedRows);
          markDataLoaded();
          return true;
        }
        if (allowEmptyUpdate && hasKnownCache) {
          cachedRows = [];
          applyRows([]);
          markDataLoaded();
          return true;
        }
      } catch {
        // cache miss
      }
      return false;
    };
    cacheRefreshersRef.current.set(path, () => {
      void readCacheOnly(true);
    });
    unsubs.push(() => {
      cacheRefreshersRef.current.delete(path);
    });

    void (async () => {
      const hasCached = await readCacheOnly();
      const canHitServer =
        (typeof navigator === 'undefined' || navigator.onLine !== false) &&
        Date.now() >= quotaExhaustedUntilRef.current;
      if (!canHitServer) {
        if (hasCached) setUsingPhoneCache(true);
        notifyLoaded();
        markDataLoaded();
        return;
      }
      const useServerCursor = options?.deltaCollection === 'examResults';
      const nextCursorFrom = (rows: Array<{ updatedAt?: unknown }>) => {
        if (!useServerCursor) return Date.now();
        const maxServer = computeMaxServerTimestampMs(rows);
        return maxServer > 0 ? maxServer : 0;
      };
      const markResultsReadyIfApplicable = () => {
        if (useServerCursor && !isDisposed()) {
          setExamResultsReadyNonce((n) => n + 1);
        }
      };
      if (!shouldForceScoped && !shouldRefreshFromServer(activeWorkspaceId, path, ttlMs, hasCached)) {
        markResultsReadyIfApplicable();
        notifyLoaded();
        markDataLoaded();
        return;
      }
      try {
        const lastFullMs = getLastFullSyncMs(activeWorkspaceId, path);
        const lastSyncMs = getLastCollectionSyncMs(activeWorkspaceId, path);
        const canDeltaSync =
          Boolean(options?.deltaCollection && options?.deltaField) &&
          hasCached &&
          cachedRows.length > 0 &&
          !shouldForceScoped &&
          !needsFullSync(lastFullMs, false) &&
          lastSyncMs > 0;

        if (canDeltaSync) {
          const sinceMs = useServerCursor
            ? computeDeltaCursorSinceMs(lastSyncMs)
            : Math.max(0, lastSyncMs - 120_000);
          const sinceTs = Timestamp.fromMillis(sinceMs);
          const deltaSnap = await getDocs(
            query(
              col(options!.deltaCollection!),
              where(options!.deltaField!, '>', sinceTs),
              limit(pageSize)
            )
          );
          recordUsageReads(Math.max(1, deltaSnap.size));
          if (isDisposed()) return;
          if (deltaSnap.size < pageSize) {
            clearError(path);
            if (!deltaSnap.empty) {
              const incoming = deltaSnap.docs.map(
                (d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T
              );
              cachedRows = mergeRowsById(cachedRows, incoming);
              applyRows(cachedRows);
              const serverMs = nextCursorFrom(incoming as Array<{ updatedAt?: unknown }>);
              if (serverMs > lastSyncMs) {
                markCollectionSynced(activeWorkspaceId, path, serverMs);
              } else if (!useServerCursor) {
                markCollectionSynced(activeWorkspaceId, path);
              }
            } else if (!useServerCursor) {
              markCollectionSynced(activeWorkspaceId, path);
            }
            markResultsReadyIfApplicable();
            notifyLoaded();
            setUsingPhoneCache(false);
            markDataLoaded();
            return;
          }
        }

        const firstSnap = await getDocs(query(baseQuery, limit(pageSize)));
        recordUsageReads(Math.max(1, firstSnap.size));
        if (isDisposed()) return;
        let docs: QueryDocumentSnapshot[] = [...firstSnap.docs];
        if (shouldPaginate && firstSnap.docs.length === pageSize) {
          let last = firstSnap.docs[firstSnap.docs.length - 1];
          let pageCount = 1;
          while (!isDisposed() && last && pageCount < maxPages && Date.now() >= quotaExhaustedUntilRef.current) {
            const next = await getDocs(query(baseQuery, startAfter(last), limit(pageSize)));
            recordUsageReads(Math.max(1, next.size));
            if (isDisposed() || next.empty) break;
            docs = docs.concat(next.docs);
            last = next.docs[next.docs.length - 1];
            pageCount += 1;
            if (next.size < pageSize) break;
          }
        }
        if (isDisposed()) return;
        clearError(path);
        if (shouldPaginate && docs.length > pageSize) setPagedDataNotice(true);
        cachedRows = docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
        hasKnownCache = true;
        applyRows(cachedRows);
        const serverMax = useServerCursor
          ? nextCursorFrom(cachedRows as Array<{ updatedAt?: unknown }>)
          : 0;
        const fullCursorMs = useServerCursor
          ? serverMax > 0
            ? serverMax
            : Math.max(1, Date.now() - 15 * 60_000)
          : Date.now();
        markFullSynced(activeWorkspaceId, path, fullCursorMs);
        markResultsReadyIfApplicable();
        notifyLoaded();
        setUsingPhoneCache(false);
        markDataLoaded();
      } catch (err) {
        notifyLoaded();
        if (!hasCached) onErr(path)(err);
        else setUsingPhoneCache(true);
      }
    })();
  };

  const loadPaged = <T extends { id: string }>(
    baseQuery: Query,
    path: string,
    setter: (rows: T[]) => void,
    options?: Omit<LoadCachedOptions<T>, 'paginate'>
  ) =>
    loadCachedFirst<T>(baseQuery, path, setter, {
      pageSize: options?.pageSize ?? DEFAULT_PAGE_SIZE,
      ttlMs: options?.ttlMs ?? MEDIUM_CHURN_TTL_MS,
      paginate: true,
      maxPages: options?.maxPages ?? DEFAULT_MAX_PAGES,
      deltaCollection: options?.deltaCollection,
      deltaField: options?.deltaField,
      sortRows: options?.sortRows,
      onLoaded: options?.onLoaded,
    });

  return { col, loadCachedFirst, loadPaged };
}
