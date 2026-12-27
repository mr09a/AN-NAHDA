// এই ফাইলটি রোল-ভিত্তিক ও ট্যাব-ভিত্তিক Firestore ডাটা লোডিং পরিচালনা করে।
import { useEffect } from 'react';
import { getDocsFromCache, orderBy, query, where } from 'firebase/firestore';
import { sortActivityLogsNewestFirst } from '../../lib/activityLog';
import { mergeExamResultRows } from '../../lib/examSync';
import { dedupeExamResults } from '../../lib/reportCard';
import {
  LOW_CHURN_TTL_MS,
  MEDIUM_CHURN_TTL_MS,
  PUBLIC_NOTICE_TTL_MS,
  RESULTS_SYNC_TTL_MS,
  SUBJECTS_SYNC_TTL_MS,
  type DataScope,
} from '../../lib/v2/cachePolicy';
import { formatFirestoreLoadError } from '../../lib/v2/fastLoad';
import { sanitizeStudentDirectoryRecord, studentDirectoryToAdmission } from '../../lib/workspaceService';
import type {
  AccountCustomCategory,
  AccountEntry,
  ActivityLog,
  DailyLog,
  DocumentType,
  ExamResult,
  ExamSubject,
  FeePayment,
  GuardianLink,
  GuardianMessage,
  GuardianMessageRead,
  GuardianProfile,
  GuardianRequest,
  MemberInvite,
  NoticeEntry,
  StaffAccessRequest,
  StudentAdmission,
  StudentDirectoryEntry,
  StudentEnrollmentHistory,
  WorkspaceMember,
} from '../../types/madrasa';
import { loadGuardianScopedCollections } from './guardianScopedLoader';
import { createScopedLoaders, sortByOrder, sortNewestFirst } from './scopedLoaderHelpers';
import type { AppStateBag } from './useAppState';
import { useExamResultsLiveDelta } from './useExamResultsLiveDelta';

export function useAppScopedSync(state: AppStateBag) {
  const {
    lang,
    workspace,
    authUser,
    access,
    setDocTypes, setStudents, setEnrollmentHistory,
    setMembers, setMemberInvites, setAccessRequests,
    setGuardians, setGuardianLinks,
    setExamSubjects, setExamSubjectsLoaded, setExamResults,
    setFeePayments, setAccountEntries, setAccountCategories,
    setNotices, setGuardianMessages, setGuardianMessageReads,
    setGuardianRequests, setDailyLogs, setActivityLogs,
    setDataLoading, setLoadErrors, setUsingPhoneCache,
    listenerRetryNonce, manualSyncNonce, setPagedDataNotice,
    activatedScopes,
    hasLoadedDataRef, quotaExhaustedUntilRef, lastForcedScopedNonceRef,
    cacheRefreshersRef,
  } = state;

  useEffect(() => {
    if (!workspace) return;
    const activeWorkspaceId = workspace.id;
    let disposed = false;
    const unsubs: Array<() => void> = [];
    const hasScope = (s: DataScope) => activatedScopes.has(s);

    const markDataLoaded = () => {
      hasLoadedDataRef.current = true;
      setDataLoading(false);
    };

    const clearError = (path: string) => {
      if (disposed) return;
      setLoadErrors((prev) =>
        prev.some((e) => e.path === path) ? prev.filter((e) => e.path !== path) : prev
      );
    };

    const onErr = (path: string) => (err: unknown) => {
      if (disposed) return;
      console.warn('Scoped listener unavailable', path, err);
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

    const shouldForceScoped = manualSyncNonce > lastForcedScopedNonceRef.current;

    const { col, loadCachedFirst, loadPaged } = createScopedLoaders({
      activeWorkspaceId,
      isDisposed: () => disposed,
      shouldForceScoped,
      unsubs,
      cacheRefreshersRef,
      quotaExhaustedUntilRef,
      markDataLoaded,
      setPagedDataNotice,
      setUsingPhoneCache,
      setExamResultsReadyNonce: state.setExamResultsReadyNonce,
      clearError,
      onErr,
    });

    const kind = access?.kind || 'none';
    const isStaff =
      kind === 'admin' ||
      kind === 'head_teacher' ||
      kind === 'moderator' ||
      kind === 'teacher' ||
      kind === 'class_teacher';
    const isOffice = kind === 'admin' || kind === 'head_teacher' || kind === 'moderator';
    const approvedStudentIds = access?.studentIds || [];

    if (hasScope('notices')) {
      const noticeAudiences =
        kind === 'guardian'
          ? ['all', 'guardians']
          : isStaff
            ? ['all', 'teachers', 'guardians']
            : ['all'];
      loadCachedFirst<NoticeEntry>(
        query(col('notices'), where('audience', 'in', noticeAudiences)),
        'notices',
        setNotices,
        { pageSize: 100, ttlMs: PUBLIC_NOTICE_TTL_MS }
      );
    }

    if (!authUser || kind === 'none') {
      setDocTypes([]); setStudents([]); setEnrollmentHistory([]); setMembers([]); setMemberInvites([]); setAccessRequests([]); setGuardians([]); setGuardianLinks([]);
      setExamSubjects([]); setExamResults([]); setFeePayments([]); setAccountEntries([]); setAccountCategories([]); setDailyLogs([]); setActivityLogs([]);
      setGuardianMessages([]); setGuardianMessageReads([]); setGuardianRequests([]);
      markDataLoaded();
      return () => unsubs.forEach((u) => u());
    }

    if ((isStaff || kind === 'guardian') && hasScope('students')) {
      loadCachedFirst<DocumentType>(
        query(col('documentTypes'), orderBy('order', 'asc')),
        'documentTypes',
        setDocTypes,
        { pageSize: 100, ttlMs: LOW_CHURN_TTL_MS }
      );
    }

    if (isOffice) {
      if (hasScope('students')) {
        loadPaged<StudentAdmission>(query(col('students')), 'students', setStudents, {
          ttlMs: MEDIUM_CHURN_TTL_MS,
          deltaCollection: 'students',
          deltaField: 'updatedAt',
        });
        loadPaged<StudentEnrollmentHistory>(
          query(col('enrollmentHistory')),
          'enrollmentHistory',
          setEnrollmentHistory,
          {
            ttlMs: LOW_CHURN_TTL_MS,
            deltaCollection: 'enrollmentHistory',
            deltaField: 'updatedAt',
          }
        );
      }
      if (hasScope('results')) {
        loadCachedFirst<ExamSubject>(
          query(col('examSubjects'), orderBy('order', 'asc')),
          'examSubjects',
          setExamSubjects,
          {
            pageSize: 350,
            ttlMs: SUBJECTS_SYNC_TTL_MS,
            deltaCollection: 'examSubjects',
            deltaField: 'updatedAt',
            sortRows: sortByOrder,
            onLoaded: () => setExamSubjectsLoaded(true),
          }
        );
        if (kind === 'admin' || kind === 'head_teacher') {
          loadPaged<ExamResult>(
            query(col('examResults')),
            'examResults',
            (rows) => setExamResults((prev) => dedupeExamResults(mergeExamResultRows(prev, rows))),
            {
              ttlMs: RESULTS_SYNC_TTL_MS,
              deltaCollection: 'examResults',
              deltaField: 'updatedAt',
            }
          );
        } else {
          setExamResults([]);
        }
      } else if (kind === 'admin' || kind === 'head_teacher') {
        // Zero-read device cache hydration so Dashboard displays accurate
        // result percentage & published counts before opening the Results tab.
        void getDocsFromCache(query(col('examSubjects'), orderBy('order', 'asc')))
          .then((snap) => {
            if (disposed || snap.empty) return;
            const rows = snap.docs.map(
              (d) => ({ id: d.id, ...(d.data() as Omit<ExamSubject, 'id'>) }) as ExamSubject
            );
            setExamSubjects((prev) => (prev.length > 0 ? prev : sortByOrder(rows)));
          })
          .catch(() => undefined);
        void getDocsFromCache(query(col('examResults')))
          .then((snap) => {
            if (disposed || snap.empty) return;
            const rows = snap.docs.map(
              (d) => ({ id: d.id, ...(d.data() as Omit<ExamResult, 'id'>) }) as ExamResult
            );
            setExamResults((prev) =>
              prev.length > 0 ? prev : dedupeExamResults(rows)
            );
          })
          .catch(() => undefined);
      }
      if (hasScope('messages')) {
        loadCachedFirst<GuardianMessage>(
          query(col('guardianMessages'), orderBy('createdAt', 'desc')),
          'guardianMessages',
          setGuardianMessages,
          {
            pageSize: 150,
            ttlMs: MEDIUM_CHURN_TTL_MS,
            deltaCollection: 'guardianMessages',
            deltaField: 'createdAt',
            sortRows: sortNewestFirst,
          }
        );
        loadCachedFirst<GuardianMessageRead>(
          query(col('guardianMessageReads')),
          'guardianMessageReads',
          setGuardianMessageReads,
          { pageSize: 150, ttlMs: MEDIUM_CHURN_TTL_MS }
        );
        loadCachedFirst<GuardianRequest>(
          query(col('guardianRequests'), orderBy('createdAt', 'desc')),
          'guardianRequests',
          setGuardianRequests,
          {
            pageSize: 100,
            ttlMs: MEDIUM_CHURN_TTL_MS,
            deltaCollection: 'guardianRequests',
            deltaField: 'updatedAt',
            sortRows: sortNewestFirst,
          }
        );
      }
      if (hasScope('fees')) {
        loadPaged<FeePayment>(
          query(col('feePayments'), orderBy('createdAt', 'desc')),
          'feePayments',
          setFeePayments,
          {
            ttlMs: MEDIUM_CHURN_TTL_MS,
            deltaCollection: 'feePayments',
            deltaField: 'createdAt',
            sortRows: sortNewestFirst,
          }
        );
      }
      if (hasScope('accounts')) {
        loadPaged<AccountEntry>(
          query(col('accountEntries'), orderBy('createdAt', 'desc')),
          'accountEntries',
          setAccountEntries,
          {
            ttlMs: MEDIUM_CHURN_TTL_MS,
            deltaCollection: 'accountEntries',
            deltaField: 'createdAt',
            sortRows: sortNewestFirst,
          }
        );
        loadCachedFirst<AccountCustomCategory>(
          query(col('accountCategories')),
          'accountCategories',
          setAccountCategories,
          { pageSize: 100, ttlMs: LOW_CHURN_TTL_MS }
        );
      }
      if (hasScope('logs')) {
        loadCachedFirst<DailyLog>(
          query(col('dailyLogs'), orderBy('createdAt', 'desc')),
          'dailyLogs',
          setDailyLogs,
          {
            pageSize: 200,
            ttlMs: LOW_CHURN_TTL_MS,
            deltaCollection: 'dailyLogs',
            deltaField: 'createdAt',
            sortRows: sortNewestFirst,
          }
        );
        loadCachedFirst<ActivityLog>(
          query(col('activityLogs'), orderBy('createdAt', 'desc')),
          'activityLogs',
          (rows) => setActivityLogs(sortActivityLogsNewestFirst(rows)),
          {
            pageSize: 250,
            ttlMs: MEDIUM_CHURN_TTL_MS,
            deltaCollection: 'activityLogs',
            deltaField: 'createdAt',
          }
        );
      }
      if (hasScope('staff_admin')) {
        if (kind === 'admin' || kind === 'moderator') {
          loadPaged<GuardianProfile>(query(col('guardians')), 'guardians', setGuardians, { pageSize: 250, ttlMs: LOW_CHURN_TTL_MS });
          loadPaged<GuardianLink>(query(col('guardianLinks')), 'guardianLinks', setGuardianLinks, { pageSize: 300, ttlMs: LOW_CHURN_TTL_MS });
        } else {
          setGuardians([]);
          setGuardianLinks([]);
        }
        if (kind === 'admin') {
          loadCachedFirst<WorkspaceMember>(query(col('members')), 'members', setMembers, { pageSize: 100, ttlMs: LOW_CHURN_TTL_MS });
          loadCachedFirst<MemberInvite>(query(col('memberInvites')), 'memberInvites', setMemberInvites, { pageSize: 100, ttlMs: LOW_CHURN_TTL_MS });
          loadCachedFirst<StaffAccessRequest>(query(col('accessRequests')), 'accessRequests', setAccessRequests, { pageSize: 100, ttlMs: MEDIUM_CHURN_TTL_MS });
        } else {
          setMembers(access?.member ? [access.member] : []);
          setMemberInvites([]);
          setAccessRequests([]);
        }
      }
    } else if (kind === 'teacher' || kind === 'class_teacher') {
      setFeePayments([]); setAccountEntries([]); setAccountCategories([]); setGuardians([]); setGuardianLinks([]); setMemberInvites([]); setAccessRequests([]);
      setGuardianMessageReads([]); setGuardianRequests([]); setDailyLogs([]);
      setMembers(access?.member ? [access.member] : []);

      if (hasScope('logs')) {
        const teacherActivityScopeRows = new Map<string, ActivityLog>();
        const teacherActivityOwnRows = new Map<string, ActivityLog>();
        const syncTeacherActivityLogs = () => {
          const merged = new Map<string, ActivityLog>();
          teacherActivityScopeRows.forEach((v, k) => merged.set(k, v));
          teacherActivityOwnRows.forEach((v, k) => merged.set(k, v));
          setActivityLogs(sortActivityLogsNewestFirst(Array.from(merged.values())));
        };
        loadCachedFirst<ActivityLog>(
          query(col('activityLogs'), where('scope', 'in', ['academic', 'system'])),
          'activityLogs-scope',
          (rows) => {
            teacherActivityScopeRows.clear();
            rows.forEach((r) => teacherActivityScopeRows.set(r.id, r));
            syncTeacherActivityLogs();
          },
          { pageSize: 60, ttlMs: MEDIUM_CHURN_TTL_MS }
        );
        if (authUser) {
          loadCachedFirst<ActivityLog>(
            query(col('activityLogs'), where('actorUid', '==', authUser.uid)),
            'activityLogs-own',
            (rows) => {
              teacherActivityOwnRows.clear();
              rows.forEach((r) => teacherActivityOwnRows.set(r.id, r));
              syncTeacherActivityLogs();
            },
            { pageSize: 60, ttlMs: MEDIUM_CHURN_TTL_MS }
          );
        }
      }
      if (hasScope('messages') && authUser) {
        loadCachedFirst<GuardianMessage>(
          query(col('guardianMessages'), where('senderUid', '==', authUser.uid)),
          'guardianMessages',
          setGuardianMessages,
          { pageSize: 100, ttlMs: MEDIUM_CHURN_TTL_MS }
        );
      }
      if (hasScope('students')) {
        loadPaged<StudentDirectoryEntry>(
          query(col('studentDirectory')),
          'studentDirectory',
          (rows) =>
            setStudents(
              rows.map((row) =>
                studentDirectoryToAdmission(
                  sanitizeStudentDirectoryRecord(row.id, row)
                )
              )
            ),
          {
            ttlMs: MEDIUM_CHURN_TTL_MS,
            deltaCollection: 'studentDirectory',
            deltaField: 'updatedAt',
          }
        );
        loadPaged<StudentEnrollmentHistory>(
          query(col('enrollmentHistory')),
          'enrollmentHistory',
          setEnrollmentHistory,
          {
            ttlMs: LOW_CHURN_TTL_MS,
            deltaCollection: 'enrollmentHistory',
            deltaField: 'updatedAt',
          }
        );
      }
      if (hasScope('results')) {
        loadCachedFirst<ExamSubject>(
          query(col('examSubjects'), orderBy('order', 'asc')),
          'examSubjects',
          setExamSubjects,
          {
            pageSize: 350,
            ttlMs: SUBJECTS_SYNC_TTL_MS,
            deltaCollection: 'examSubjects',
            deltaField: 'updatedAt',
            sortRows: sortByOrder,
            onLoaded: () => setExamSubjectsLoaded(true),
          }
        );
        loadPaged<ExamResult>(
          query(col('examResults')),
          'examResults',
          (rows) => setExamResults((prev) => dedupeExamResults(mergeExamResultRows(prev, rows))),
          {
            ttlMs: RESULTS_SYNC_TTL_MS,
            deltaCollection: 'examResults',
            deltaField: 'updatedAt',
          }
        );
      }
    } else if (kind === 'guardian') {
      loadGuardianScopedCollections({
        activeWorkspaceId,
        authUser,
        access,
        approvedStudentIds,
        hasScope,
        col,
        loadCachedFirst,
        isDisposed: () => disposed,
        shouldForceScoped,
        quotaExhaustedUntilRef,
        markDataLoaded,
        onErr,
        state,
      });
    }

    if (manualSyncNonce > lastForcedScopedNonceRef.current) {
      lastForcedScopedNonceRef.current = manualSyncNonce;
    }

    return () => {
      disposed = true;
      unsubs.forEach((u) => u());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    workspace?.id,
    authUser?.uid,
    access?.kind,
    access?.studentIds.join(','),
    access?.assignedClassIds.join(','),
    listenerRetryNonce,
    manualSyncNonce,
    activatedScopes.has('notices'),
    activatedScopes.has('students'),
    activatedScopes.has('fees'),
    activatedScopes.has('accounts'),
    activatedScopes.has('results'),
    activatedScopes.has('messages'),
    activatedScopes.has('logs'),
    activatedScopes.has('staff_admin'),
  ]);

  useExamResultsLiveDelta(state);
}
