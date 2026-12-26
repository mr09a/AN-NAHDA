// এই ফাইলটি অভিভাবক পোর্টালের জন্য অনুমোদিত শিক্ষার্থীদের তথ্য, ফি, ফলাফল ও বার্তা নিরাপদভাবে লোড করে।
import type { MutableRefObject } from 'react';
import { doc, getDoc, getDocFromCache, orderBy, query, where, type CollectionReference, type Query } from 'firebase/firestore';
import type { AuthUser } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import { dedupeExamResults } from '../../lib/reportCard';
import { recordUsageReads } from '../../lib/usageLog';
import {
  LOW_CHURN_TTL_MS,
  markCollectionSynced,
  MEDIUM_CHURN_TTL_MS,
  shouldRefreshFromServer,
  SUBJECTS_SYNC_TTL_MS,
  type DataScope,
} from '../../lib/v2/cachePolicy';
import type {
  AccessProfile,
  ActivityLog,
  ExamResult,
  ExamSubject,
  FeePayment,
  GuardianMessage,
  GuardianMessageRead,
  GuardianRequest,
  StudentAdmission,
  StudentEnrollmentHistory,
} from '../../types/madrasa';
import { sortNewestFirst, sortByOrder, type LoadCachedOptions } from './scopedLoaderHelpers';
import type { AppStateBag } from './useAppState';

export function loadGuardianScopedCollections(params: {
  activeWorkspaceId: string;
  authUser: AuthUser | null;
  access: AccessProfile | null;
  approvedStudentIds: string[];
  hasScope: (s: DataScope) => boolean;
  col: (name: string) => CollectionReference;
  loadCachedFirst: <T extends { id: string }>(
    baseQuery: Query,
    path: string,
    setter: (rows: T[]) => void,
    options?: LoadCachedOptions<T>
  ) => void;
  isDisposed: () => boolean;
  shouldForceScoped: boolean;
  quotaExhaustedUntilRef: MutableRefObject<number>;
  markDataLoaded: () => void;
  onErr: (path: string) => (err: unknown) => void;
  state: AppStateBag;
}) {
  const {
    activeWorkspaceId,
    authUser,
    access,
    approvedStudentIds,
    hasScope,
    col,
    loadCachedFirst,
    isDisposed,
    shouldForceScoped,
    quotaExhaustedUntilRef,
    markDataLoaded,
    onErr,
    state,
  } = params;

  const {
    setMembers, setMemberInvites, setAccessRequests, setAccountEntries,
    setAccountCategories, setDailyLogs, setGuardians, setGuardianLinks,
    setActivityLogs, setGuardianRequests, setStudents, setEnrollmentHistory,
    setFeePayments, setExamResults, setGuardianMessages, setGuardianMessageReads,
    setExamSubjects, setUsingPhoneCache,
  } = state;

  setMembers([]);
  setMemberInvites([]);
  setAccessRequests([]);
  setAccountEntries([]);
  setAccountCategories([]);
  setDailyLogs([]);
  setGuardians(access?.guardian ? [access.guardian] : []);
  setGuardianLinks(access?.guardianLinks || []);

  if (authUser) {
    if (hasScope('logs')) {
      loadCachedFirst<ActivityLog>(
        query(col('activityLogs'), where('actorUid', '==', authUser.uid)),
        'activityLogs',
        (rows) => setActivityLogs(sortNewestFirst(rows)),
        { pageSize: 100, ttlMs: MEDIUM_CHURN_TTL_MS }
      );
    }
    if (hasScope('messages')) {
      loadCachedFirst<GuardianRequest>(
        query(col('guardianRequests'), where('guardianUid', '==', authUser.uid)),
        'guardianRequests',
        setGuardianRequests,
        { pageSize: 100, ttlMs: MEDIUM_CHURN_TTL_MS }
      );
    }
  } else {
    setActivityLogs([]);
    setGuardianRequests([]);
  }

  if (approvedStudentIds.length > 0) {
    const studentRows = new Map<string, StudentAdmission>();
    const feeRows = new Map<string, FeePayment>();
    const historyRows = new Map<string, StudentEnrollmentHistory>();
    const resultRows = new Map<string, ExamResult>();
    const messageRows = new Map<string, GuardianMessage>();

    for (const studentId of approvedStudentIds.slice(0, 30)) {
      if (hasScope('students')) {
        const stuCacheKey = `guardian-student-${studentId}`;
        const stuDocRef = doc(db, 'workspaces', activeWorkspaceId, 'students', studentId);
        const applyStudentSnap = (id: string, data: Omit<StudentAdmission, 'id'> | null) => {
          if (data) {
            const r = { id, ...data };
            studentRows.set(id, {
              ...r,
              guardianPhone: '',
              guardianPhone2: '',
              address: '',
              birthRegNo: '',
              fatherName: '',
              motherName: '',
              notes: '',
            });
          } else {
            studentRows.delete(id);
          }
          setStudents(Array.from(studentRows.values()));
          markDataLoaded();
        };
        void (async () => {
          let hasCachedDoc = false;
          try {
            const cachedDoc = await getDocFromCache(stuDocRef);
            if (isDisposed()) return;
            if (cachedDoc.exists()) {
              hasCachedDoc = true;
              applyStudentSnap(cachedDoc.id, cachedDoc.data() as Omit<StudentAdmission, 'id'>);
            }
          } catch {
            // cache miss
          }
          const canHitServer =
            (typeof navigator === 'undefined' || navigator.onLine !== false) &&
            Date.now() >= quotaExhaustedUntilRef.current;
          if (!canHitServer) {
            if (hasCachedDoc) setUsingPhoneCache(true);
            return;
          }
          if (!shouldForceScoped && !shouldRefreshFromServer(activeWorkspaceId, stuCacheKey, MEDIUM_CHURN_TTL_MS, hasCachedDoc)) {
            return;
          }
          try {
            const freshDoc = await getDoc(stuDocRef);
            recordUsageReads(1);
            if (isDisposed()) return;
            applyStudentSnap(studentId, freshDoc.exists() ? (freshDoc.data() as Omit<StudentAdmission, 'id'>) : null);
            markCollectionSynced(activeWorkspaceId, stuCacheKey);
          } catch (err) {
            if (!hasCachedDoc) onErr(`students/${studentId}`)(err);
            else setUsingPhoneCache(true);
          }
        })();
        loadCachedFirst<StudentEnrollmentHistory>(
          query(col('enrollmentHistory'), where('studentId', '==', studentId)),
          `enrollmentHistory-${studentId}`,
          (rows) => {
            rows.forEach((r) => historyRows.set(r.id, r));
            setEnrollmentHistory(Array.from(historyRows.values()));
          },
          { pageSize: 100, ttlMs: LOW_CHURN_TTL_MS }
        );
      }
      if (hasScope('fees')) {
        loadCachedFirst<FeePayment>(
          query(col('feePayments'), where('studentId', '==', studentId)),
          `feePayments-${studentId}`,
          (rows) => {
            rows.forEach((r) => feeRows.set(r.id, r));
            setFeePayments(Array.from(feeRows.values()));
          },
          { pageSize: 150, ttlMs: MEDIUM_CHURN_TTL_MS }
        );
      }
      if (hasScope('results')) {
        loadCachedFirst<ExamResult>(
          query(col('examResults'), where('studentId', '==', studentId), where('published', '==', true)),
          `examResults-${studentId}`,
          (rows) => {
            rows.forEach((r) => resultRows.set(r.id, r));
            setExamResults(dedupeExamResults(Array.from(resultRows.values())));
          },
          { pageSize: 150, ttlMs: MEDIUM_CHURN_TTL_MS }
        );
      }
      if (hasScope('messages')) {
        loadCachedFirst<GuardianMessage>(
          query(col('guardianMessages'), where('studentId', '==', studentId)),
          `guardianMessages-${studentId}`,
          (rows) => {
            rows.forEach((r) => messageRows.set(r.id, r));
            setGuardianMessages(Array.from(messageRows.values()));
          },
          { pageSize: 100, ttlMs: MEDIUM_CHURN_TTL_MS }
        );
      }
    }
    if (hasScope('messages') && authUser) {
      loadCachedFirst<GuardianMessageRead>(
        query(col('guardianMessageReads'), where('guardianUid', '==', authUser.uid)),
        'guardianMessageReads',
        setGuardianMessageReads,
        { pageSize: 100, ttlMs: MEDIUM_CHURN_TTL_MS }
      );
    }
    if (hasScope('results')) {
      loadCachedFirst<ExamSubject>(
        query(col('examSubjects'), orderBy('order', 'asc')),
        'examSubjects',
        setExamSubjects,
        {
          pageSize: 250,
          ttlMs: SUBJECTS_SYNC_TTL_MS,
          deltaCollection: 'examSubjects',
          deltaField: 'updatedAt',
          sortRows: sortByOrder,
        }
      );
    }
  } else {
    setStudents([]);
    setEnrollmentHistory([]);
    setFeePayments([]);
    setExamResults([]);
    setExamSubjects([]);
    setGuardianMessages([]);
    setGuardianMessageReads([]);
  }
}
