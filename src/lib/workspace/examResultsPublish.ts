// এই ফাইলটি শ্রেণির পরীক্ষার ফলাফল প্রকাশ/অপ্রকাশ ও মেধাক্রম আপডেট এবং পুরনো রেজাল্ট টার্ম ব্যাকফিল করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  averagePercent,
  examResultId,
  examTitleFor,
  isLegacyExamResult,
  meritRanks,
  normalizeExamYear,
  resultTerm,
} from '../reportCard';
import { recalculateMergedExamSummary } from '../examSync';
import {
  fsRunTransaction,
  recordUsageReads,
  recordUsageWrites,
  sanitizeText,
} from './firestoreCounted';
import { buildExamResultPayload } from './examResultHelpers';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type { ExamResult, ExamSubject, ExamTerm } from '../../types/madrasa';

export async function publishExamResults(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  input: {
    classId: string;
    examYear: string;
    term: ExamTerm;
    publish: boolean;
    results: ExamResult[];
    subjects?: ExamSubject[];
  }
): Promise<{ updatedCount: number; mergedResults: ExamResult[] }> {
  const path = `workspaces/${workspaceId}/examResults`;
  const cleanActor = sanitizeText(actorName, 128) || 'স্টাফ';
  const examYear = normalizeExamYear(input.examYear);
  const classSubjects = (input.subjects || []).filter((s) => s.classId === input.classId);
  const ranks = meritRanks(input.results);
  const mergedResults: ExamResult[] = [];
  let updatedCount = 0;

  try {
    const CHUNK = 8;
    for (let i = 0; i < input.results.length; i += CHUNK) {
      const slice = input.results.slice(i, i + CHUNK);
      const txOut = await fsRunTransaction(db, async (tx) => {
        const refs = slice.map((r) =>
          doc(db, path, examResultId(examYear, input.term, r.studentId))
        );
        const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));
        recordUsageReads(slice.length);
        const chunkMerged: ExamResult[] = [];
        let written = 0;

        for (let j = 0; j < slice.length; j += 1) {
          const base = slice[j];
          const snap = snaps[j];
          const serverData = snap.exists()
            ? ({ id: snap.id, ...(snap.data() as Omit<ExamResult, 'id'>) } as ExamResult)
            : base;
          const marks = serverData.marksBySubject || base.marksBySubject || {};
          const summary =
            classSubjects.length > 0
              ? recalculateMergedExamSummary(classSubjects, marks)
              : {
                  totalObtained: serverData.totalObtained,
                  totalFullMarks: serverData.totalFullMarks,
                  gpa: serverData.gpa,
                  letterGrade: serverData.letterGrade,
                  passed: serverData.passed,
                };
          const avg = averagePercent({
            totalObtained: summary.totalObtained,
            totalFullMarks: summary.totalFullMarks,
          });
          const meritPosition = ranks.get(base.studentId) ?? null;
          const resultId = examResultId(examYear, input.term, base.studentId);
          const payload = buildExamResultPayload({
            examYear,
            term: input.term,
            examTitle: serverData.examTitle || examTitleFor(input.term, examYear),
            studentId: base.studentId,
            classId: input.classId,
            marksBySubject: marks,
            totalObtained: summary.totalObtained,
            totalFullMarks: summary.totalFullMarks,
            averagePercent: avg,
            gpa: summary.gpa,
            letterGrade: summary.letterGrade,
            passed: summary.passed,
            published: input.publish,
            publishedAt: input.publish ? serverData.publishedAt || serverTimestamp() : null,
            meritPosition,
            actorName: cleanActor,
          });
          tx.set(refs[j], payload);
          written += 1;
          chunkMerged.push({
            id: resultId,
            examYear,
            term: input.term,
            examTitle: payload.examTitle,
            studentId: base.studentId,
            classId: input.classId,
            marksBySubject: marks,
            totalObtained: summary.totalObtained,
            totalFullMarks: summary.totalFullMarks,
            averagePercent: avg,
            gpa: summary.gpa,
            letterGrade: summary.letterGrade,
            passed: summary.passed,
            published: input.publish,
            meritPosition,
            updatedBy: cleanActor,
            updatedAt: null,
            localSavedAtMs: Date.now(),
          });
        }
        return { chunkMerged, written };
      });
      updatedCount += txOut.written;
      if (txOut.written > 0) recordUsageWrites(txOut.written);
      mergedResults.push(...txOut.chunkMerged);
    }

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'results',
      locationBn: input.publish ? 'ফলাফল প্রকাশ' : 'ফলাফল অপ্রকাশ',
      locationEn: input.publish ? 'Publish Results' : 'Unpublish Results',
      actionType: 'exam_publish',
      classId: input.classId,
      summaryBn: `${examTitleFor(input.term, examYear)} (${input.classId}): ${updatedCount} জনের ফলাফল ${input.publish ? 'প্রকাশিত' : 'অপ্রকাশিত'} করা হয়েছে`,
      summaryEn: `${input.publish ? 'Published' : 'Unpublished'} ${updatedCount} results for ${input.classId}`,
      scope: 'academic',
      actorName: cleanActor,
      hijriOffsetDays,
    });

    return { updatedCount, mergedResults };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return { updatedCount, mergedResults };
  }
}

export async function backfillExamResultTerms(
  workspaceId: string,
  actorName: string,
  existingResults: ExamResult[]
): Promise<number> {
  const path = `workspaces/${workspaceId}/examResults`;
  const cleanActor = sanitizeText(actorName, 128) || 'স্টাফ';
  const legacyRows = existingResults.filter(isLegacyExamResult);
  let migrated = 0;

  try {
    for (const row of legacyRows) {
      const term = resultTerm(row);
      const examYear = normalizeExamYear(row.examYear);
      const targetId = examResultId(examYear, term, row.studentId);
      const ref = doc(db, path, targetId);
      await fsRunTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        recordUsageReads(1);
        if (snap.exists()) return;
        const payload = buildExamResultPayload({
          examYear,
          term,
          examTitle: row.examTitle || examTitleFor(term, examYear),
          studentId: row.studentId,
          classId: row.classId,
          marksBySubject: row.marksBySubject || {},
          totalObtained: row.totalObtained || 0,
          totalFullMarks: row.totalFullMarks || 0,
          averagePercent: averagePercent(row),
          gpa: row.gpa || 0,
          letterGrade: row.letterGrade || 'F',
          passed: Boolean(row.passed),
          published: row.published !== false,
          publishedAt: row.published !== false ? serverTimestamp() : null,
          meritPosition: typeof row.meritPosition === 'number' ? row.meritPosition : null,
          actorName: cleanActor,
        });
        tx.set(ref, payload);
        migrated += 1;
        recordUsageWrites(1);
      });
    }
    return migrated;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return migrated;
  }
}
