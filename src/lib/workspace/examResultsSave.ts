// এই ফাইলটি একজন শিক্ষার্থীর পরীক্ষার নম্বর ট্রানজ্যাকশনসহ নিরাপদে সংরক্ষণ করে।
import {
  fsRunTransaction,
  recordUsageReads,
  recordUsageWrites,
} from './firestoreCounted';
import { doc, serverTimestamp } from 'firebase/firestore';
import { sanitizeText } from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import { buildExamResultPayload, isOfflineNetworkError } from './examResultHelpers';
import {
  averagePercent,
  diffExamMarks,
  examResultId,
  examTitleFor,
  normalizeExamYear,
  resultTerm,
} from '../reportCard';
import {
  areExamResultsEffectivelyEqual,
  mergeSubjectMarksMap,
  recalculateMergedExamSummary,
} from '../examSync';
import {
  buildExamMarkOutboxId,
  enqueueExamMarksOutbox,
  removeExamMarksOutboxForStudents,
} from '../v2/examMarksOutbox';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { type ExamResult, type ExamSubject } from '../../types/madrasa';

export async function saveExamResult(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  result: Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'>,
  studentName: string,
  audit?: {
    previousResult?: ExamResult | null;
    subjects?: ExamSubject[];
    changedSubjectIds?: string[];
    removedSubjectIds?: string[];
    allowOverridePublished?: boolean;
  }
): Promise<(ExamResult & { offlineQueued?: boolean }) | null> {
  const term = resultTerm(result);
  const examYear = normalizeExamYear(result.examYear);
  const resultId = examResultId(examYear, term, result.studentId);
  const path = `workspaces/${workspaceId}/examResults/${resultId}`;
  const docRef = doc(db, 'workspaces', workspaceId, 'examResults', resultId);
  const cleanActor = sanitizeText(actorName, 128) || 'স্টাফ';
  const classSubjects = (audit?.subjects || []).filter((s) => s.classId === result.classId);
  const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;

  const queueOfflineResult = (
    effectivePrev: ExamResult | null,
    reason?: string
  ): ExamResult & { offlineQueued?: boolean } => {
    const published = result.published === true;
    const mergedMarks = mergeSubjectMarksMap(
      effectivePrev?.marksBySubject,
      result.marksBySubject,
      {
        changedSubjectIds: audit?.changedSubjectIds,
        removedSubjectIds: audit?.removedSubjectIds,
        previousLocalMarks: effectivePrev?.marksBySubject || null,
      }
    );
    const summary =
      classSubjects.length > 0
        ? recalculateMergedExamSummary(classSubjects, mergedMarks)
        : {
            totalObtained: result.totalObtained,
            totalFullMarks: result.totalFullMarks,
            gpa: result.gpa,
            letterGrade: result.letterGrade,
            passed: result.passed,
          };
    const avg = averagePercent({
      totalObtained: summary.totalObtained,
      totalFullMarks: summary.totalFullMarks,
    });
    const examTitle = result.examTitle || examTitleFor(term, examYear);
    const meritPosition =
      typeof result.meritPosition === 'number' ? result.meritPosition : null;
    const subjectId = audit?.changedSubjectIds?.[0] || audit?.removedSubjectIds?.[0] || 'multi';
    const nowMs = Date.now();
    enqueueExamMarksOutbox([
      {
        id: buildExamMarkOutboxId({
          workspaceId,
          examYear,
          term,
          classId: result.classId,
          subjectId,
          studentId: result.studentId,
        }),
        workspaceId,
        actorName: cleanActor,
        hijriOffsetDays,
        classId: result.classId,
        subjectId,
        examYear,
        term,
        contextLabel: examTitle,
        studentId: result.studentId,
        studentRoll: null,
        studentName,
        result: {
          examYear,
          term,
          examTitle,
          studentId: result.studentId,
          classId: result.classId,
          marksBySubject: mergedMarks,
          totalObtained: summary.totalObtained,
          totalFullMarks: summary.totalFullMarks,
          averagePercent: avg,
          gpa: summary.gpa,
          letterGrade: summary.letterGrade,
          passed: summary.passed,
          published,
          meritPosition,
        },
        changedSubjectIds: audit?.changedSubjectIds,
        removedSubjectIds: audit?.removedSubjectIds,
        queuedAtMs: nowMs,
        ...(reason ? { lastError: reason } : {}),
      },
    ]);
    return {
      id: resultId,
      examYear,
      term,
      examTitle,
      studentId: result.studentId,
      classId: result.classId,
      marksBySubject: mergedMarks,
      totalObtained: summary.totalObtained,
      totalFullMarks: summary.totalFullMarks,
      averagePercent: avg,
      gpa: summary.gpa,
      letterGrade: summary.letterGrade,
      passed: summary.passed,
      published,
      meritPosition,
      updatedBy: cleanActor,
      updatedAt: null,
      localSavedAtMs: nowMs,
      offlineQueued: true,
    };
  };

  try {
    let didWrite = false;
    let offlineQueued = false;
    let effectivePrev: ExamResult | null = audit?.previousResult || null;
    let mergedResult: (ExamResult & { offlineQueued?: boolean }) | null = null;

    if (offlineNow) {
      mergedResult = queueOfflineResult(effectivePrev);
      offlineQueued = true;
    } else {
      try {
        const txResult = await fsRunTransaction(db, async (tx) => {
          const snap = await tx.get(docRef);
          recordUsageReads(1);
          const serverData = snap.exists()
            ? ({ id: snap.id, ...(snap.data() as Omit<ExamResult, 'id'>) } as ExamResult)
            : null;
          if (serverData?.published === true && !audit?.allowOverridePublished) {
            throw new Error(
              'এই ফলাফলটি ইতিমধ্যে প্রকাশিত ও তালাবদ্ধ। পরিবর্তন করতে অ্যাডমিন বা প্রধান শিক্ষকের অনুমতি প্রয়োজন।'
            );
          }
          const mergedMarks = mergeSubjectMarksMap(
            serverData?.marksBySubject,
            result.marksBySubject,
            {
              changedSubjectIds: audit?.changedSubjectIds,
              removedSubjectIds: audit?.removedSubjectIds,
              previousLocalMarks: audit?.previousResult?.marksBySubject || null,
            }
          );
          const summary =
            classSubjects.length > 0
              ? recalculateMergedExamSummary(classSubjects, mergedMarks)
              : {
                  totalObtained: result.totalObtained,
                  totalFullMarks: result.totalFullMarks,
                  gpa: result.gpa,
                  letterGrade: result.letterGrade,
                  passed: result.passed,
                };
          const avg = averagePercent({
            totalObtained: summary.totalObtained,
            totalFullMarks: summary.totalFullMarks,
          });
          const published = result.published === true || serverData?.published === true;
          const meritPosition =
            typeof result.meritPosition === 'number'
              ? result.meritPosition
              : typeof serverData?.meritPosition === 'number'
                ? serverData.meritPosition
                : null;
          const candidate = {
            examYear,
            term,
            classId: result.classId,
            marksBySubject: mergedMarks,
            totalObtained: summary.totalObtained,
            totalFullMarks: summary.totalFullMarks,
            averagePercent: avg,
            gpa: summary.gpa,
            letterGrade: summary.letterGrade,
            passed: summary.passed,
            published,
            meritPosition,
          };
          if (areExamResultsEffectivelyEqual(serverData, candidate)) {
            return {
              didWrite: false,
              serverData,
              merged: serverData!,
            };
          }
          const payload = buildExamResultPayload({
            ...candidate,
            examTitle: result.examTitle || serverData?.examTitle || examTitleFor(term, examYear),
            studentId: result.studentId,
            publishedAt: serverData?.publishedAt || null,
            actorName: cleanActor,
          });
          tx.set(docRef, payload);
          return {
            didWrite: true,
            serverData,
            merged: {
              id: resultId,
              examYear,
              term,
              examTitle: payload.examTitle,
              studentId: result.studentId,
              classId: result.classId,
              marksBySubject: mergedMarks,
              totalObtained: summary.totalObtained,
              totalFullMarks: summary.totalFullMarks,
              averagePercent: avg,
              gpa: summary.gpa,
              letterGrade: summary.letterGrade,
              passed: summary.passed,
              published,
              meritPosition,
              updatedBy: cleanActor,
              updatedAt: null,
              localSavedAtMs: Date.now(),
            } as ExamResult,
          };
        });
        didWrite = txResult.didWrite;
        if (txResult.didWrite) recordUsageWrites(1);
        effectivePrev = txResult.serverData || effectivePrev;
        mergedResult = txResult.merged;
        removeExamMarksOutboxForStudents({
          workspaceId,
          studentIds: [result.studentId],
          classId: result.classId,
          examYear,
          term,
        });
      } catch (txErr) {
        if (isOfflineNetworkError(txErr)) {
          mergedResult = queueOfflineResult(effectivePrev);
          offlineQueued = true;
        } else {
          throw txErr;
        }
      }
    }

    if (offlineQueued || !didWrite || !mergedResult) {
      return mergedResult;
    }

    try {
      const diff = diffExamMarks(effectivePrev, mergedResult, audit?.subjects || []);
      void logWorkspaceActivity(workspaceId, {
        moduleKey: 'results',
        locationBn: 'পরীক্ষা ও নম্বর এন্ট্রি',
        locationEn: 'Exams & Marks Entry',
        actionType: 'exam_marks',
        classId: result.classId,
        targetId: resultId,
        targetLabel: sanitizeText(studentName, 120),
        summaryBn: sanitizeText(
          `${studentName} (${mergedResult.examTitle}): ${diff.summaryBn}`,
          380
        ),
        summaryEn: sanitizeText(
          `${studentName} (${mergedResult.examTitle}): ${diff.summaryEn}`,
          380
        ),
        scope: 'academic',
        actorName: cleanActor,
        hijriOffsetDays,
      });
    } catch {
      // Non-fatal post-commit log failure must never undo or fail a saved mark.
    }
    return mergedResult;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return null;
  }
}


