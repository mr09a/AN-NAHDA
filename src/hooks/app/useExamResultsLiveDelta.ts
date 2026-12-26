// এই ফাইলটি পরীক্ষার ফলাফলের রিয়েল-টাইম ডেল্টা (onSnapshot) লিসেনার ও লোকাল কার্সার সিঙ্ক পরিচালনা করে।
import { useEffect } from 'react';
import { collection, limit, onSnapshot, query, Timestamp, where } from 'firebase/firestore';
import {
  computeDeltaCursorSinceMs,
  computeMaxServerTimestampMs,
  mergeExamResultRows,
} from '../../lib/examSync';
import { db } from '../../lib/firebase';
import { dedupeExamResults } from '../../lib/reportCard';
import { recordUsageReads } from '../../lib/usageLog';
import {
  getLastCollectionSyncMs,
  getLastFullSyncMs,
  markCollectionSynced,
  needsFullSync,
} from '../../lib/v2/cachePolicy';
import type { ExamResult } from '../../types/madrasa';
import type { AppStateBag } from './useAppState';

export function useExamResultsLiveDelta(state: AppStateBag) {
  const {
    workspace,
    authUser,
    access,
    setExamResults,
    activatedScopes,
    isOnline,
    isPageVisible,
    examResultsReadyNonce,
    quotaExhaustedUntilRef,
  } = state;

  useEffect(() => {
    if (!workspace || !authUser || !isOnline || !isPageVisible) return;
    if (!activatedScopes.has('results')) return;
    const kind = access?.kind || 'none';
    if (kind !== 'admin' && kind !== 'head_teacher' && kind !== 'teacher' && kind !== 'class_teacher') return;
    if (Date.now() < quotaExhaustedUntilRef.current) return;

    const activeWorkspaceId = workspace.id;
    const lastSyncMs = getLastCollectionSyncMs(activeWorkspaceId, 'examResults');
    const lastFullMs = getLastFullSyncMs(activeWorkspaceId, 'examResults');
    if (examResultsReadyNonce === 0 || lastSyncMs <= 0 || needsFullSync(lastFullMs, false)) {
      return;
    }

    const sinceTs = Timestamp.fromMillis(computeDeltaCursorSinceMs(lastSyncMs));
    const deltaQuery = query(
      collection(db, `workspaces/${activeWorkspaceId}/examResults`),
      where('updatedAt', '>', sinceTs),
      limit(250)
    );
    let isFirstPush = true;
    let highestConfirmedCursorMs = lastSyncMs;

    const unsub = onSnapshot(
      deltaQuery,
      (snap) => {
        if (isFirstPush) {
          isFirstPush = false;
          recordUsageReads(Math.max(1, snap.size));
        } else {
          const changeCount = snap.docChanges().length;
          if (changeCount > 0) recordUsageReads(changeCount);
        }
        if (snap.empty) return;

        const incoming: ExamResult[] = [];
        const confirmedServerRows: Array<{ updatedAt?: unknown }> = [];
        for (const docSnap of snap.docs) {
          const raw = docSnap.data() as Omit<ExamResult, 'id'>;
          const data = {
            id: docSnap.id,
            ...raw,
            ...(docSnap.metadata.hasPendingWrites && !raw.updatedAt
              ? { localSavedAtMs: Date.now() }
              : {}),
          } as ExamResult;
          incoming.push(data);
          if (!docSnap.metadata.hasPendingWrites && data.updatedAt) {
            confirmedServerRows.push(data);
          }
        }
        if (incoming.length > 0) {
          setExamResults((prev) => dedupeExamResults(mergeExamResultRows(prev, incoming)));
        }
        const serverMax = computeMaxServerTimestampMs(confirmedServerRows);
        if (serverMax > highestConfirmedCursorMs) {
          highestConfirmedCursorMs = serverMax;
          markCollectionSynced(activeWorkspaceId, 'examResults', serverMax);
        }
      },
      (err) => {
        console.warn('Live examResults delta listener paused', err);
      }
    );

    return () => {
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    workspace?.id,
    authUser?.uid,
    access?.kind,
    isOnline,
    isPageVisible,
    examResultsReadyNonce,
    activatedScopes.has('results'),
  ]);
}
