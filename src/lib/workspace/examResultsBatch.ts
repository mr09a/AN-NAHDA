// এই ফাইলটি একসাথে একাধিক শিক্ষার্থীর নম্বর ব্যাচ আকারে সংরক্ষণ ও সিঙ্ক করার কাজ করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import {
  fsRunTransaction,
  fsWriteBatch,
  recordUsageReads,
  recordUsageWrites,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import {
  buildExamResultPayload,
  buildOfflineMergedMarks,
  errorCodeOf,
  friendlyWriteError,
  isOfflineNetworkError,
  isTransientTxError,
} from './examResultHelpers';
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
import {
  db,
  handleFirestoreError,
  isQuotaExhaustedError,
  OperationType,
} from '../firebase';
import { type ExamResult, type ExamSubject, type ExamTerm } from '../../types/madrasa';

/** Direct writeBatch commit helper for pre-merged exam result records. */
export async function commitExamResultsBatchDirect(
  workspaceId: string,
  rows: Array<{ resultId: string; payload: Record<string, unknown> }>
): Promise<number> {
  if (!rows.length) return 0;
  const CHUNK = 350;
  let committed = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const slice = rows.slice(i, i + CHUNK);
    const batch = fsWriteBatch(db);
    for (const row of slice) {
      batch.set(doc(db, 'workspaces', workspaceId, 'examResults', row.resultId), row.payload, {
        merge: true,
      });
    }
    // প্যাকেট ব্যবস্থা: এক ক্লাসের সব নম্বর এক রেকর্ডেও রাখা হয়,
    // যাতে পড়ার সময় ১ রিডে পুরো ক্লাস আসে। পুরনো রেকর্ডও থাকে।
    const packetBatch = fsWriteBatch(db);
    const byClass = new Map<string, Record<string, unknown>>();
    for (const row of slice) {
      const classId = String((row.payload as { classId?: unknown }).classId || 'unknown');
      const term = String((row.payload as { term?: unknown }).term || 'annual');
      const year = String((row.payload as { examYear?: unknown }).examYear || '');
      const key = `${classId}_${year}_${term}`;
      const packet = byClass.get(key) || {};
      packet[row.resultId] = row.payload;
      byClass.set(key, packet);
    }
    for (const [key, packet] of byClass) {
      packetBatch.set(
        doc(db, 'workspaces', workspaceId, 'examResultPackets', key),
        { results: packet, updatedAt: serverTimestamp() },
        { merge: true }
      );
    }
    await batch.commit();
    try { await packetBatch.commit(); } catch { /* packet is extra, never block marks */ }
    recordUsageWrites(slice.length + byClass.size);
    committed += slice.length;
  }
  return committed;
}

export interface BatchExamSaveOutcome {
  writtenCount: number;
  skippedCount: number;
  confirmedStudentIds: string[];
  queuedStudentIds: string[];
  mergedResults: ExamResult[];
  failedEntries: Array<{ studentId: string; studentName: string; reason: string }>;
}

export async function saveExamResultsBatch(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  entries: Array<{
    result: Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'>;
    studentName: string;
    studentRoll?: number | null;
    changedSubjectIds?: string[];
    removedSubjectIds?: string[];
  }>,
  contextLabel?: string,
  audit?: {
    previousResults?: ExamResult[];
    subjects?: ExamSubject[];
    changedSubjectIds?: string[];
    removedSubjectIds?: string[];
    allowOverridePublished?: boolean;
    onChunkSaved?: (savedStudentIds: string[], chunkMerged: ExamResult[]) => void;
  }
): Promise<BatchExamSaveOutcome> {
  if (!entries.length) {
    return {
      writtenCount: 0,
      skippedCount: 0,
      confirmedStudentIds: [],
      queuedStudentIds: [],
      mergedResults: [],
      failedEntries: [],
    };
  }
  const path = `workspaces/${workspaceId}/examResults`;
  const cleanActor = sanitizeText(actorName, 128) || 'স্টাফ';
  const prevById = new Map<string, ExamResult>();
  for (const prev of audit?.previousResults || []) {
    const pTerm = resultTerm(prev);
    const pYear = normalizeExamYear(prev.examYear);
    prevById.set(examResultId(pYear, pTerm, prev.studentId), prev);
  }
  const subjectsByClass = new Map<string, ExamSubject[]>();
  for (const subj of audit?.subjects || []) {
    const list = subjectsByClass.get(subj.classId) || [];
    list.push(subj);
    subjectsByClass.set(subj.classId, list);
  }

  const diffSnippetsBn: string[] = [];
  const diffSnippetsEn: string[] = [];
  let editedPublishedCount = 0;
  let writtenCount = 0;
  let skippedCount = 0;
  const confirmedStudentIds: string[] = [];
  const queuedStudentIds: string[] = [];
  const mergedResults: ExamResult[] = [];
  const failedEntries: Array<{ studentId: string; studentName: string; reason: string }> = [];
  const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;

  const prepareOfflineWrite = (item: (typeof entries)[number]) => {
    const res = item.result;
    const term = resultTerm(res);
    const examYear = normalizeExamYear(res.examYear);
    const resultId = examResultId(examYear, term, res.studentId);
    const published = res.published === true;
    const prev = prevById.get(resultId) || null;
    const changedIds = item.changedSubjectIds ?? audit?.changedSubjectIds;
    const removedIds = item.removedSubjectIds ?? audit?.removedSubjectIds;
    const mergedMarks = mergeSubjectMarksMap(prev?.marksBySubject, res.marksBySubject, {
      changedSubjectIds: changedIds,
      removedSubjectIds: removedIds,
      previousLocalMarks: prev?.marksBySubject || null,
    });
    const classSubjects = subjectsByClass.get(res.classId) || [];
    const summary =
      classSubjects.length > 0
        ? recalculateMergedExamSummary(classSubjects, mergedMarks)
        : {
            totalObtained: res.totalObtained,
            totalFullMarks: res.totalFullMarks,
            gpa: res.gpa,
            letterGrade: res.letterGrade,
            passed: res.passed,
          };
    const avg = averagePercent({
      totalObtained: summary.totalObtained,
      totalFullMarks: summary.totalFullMarks,
    });
    const marksForOfflineWrite = buildOfflineMergedMarks(res.marksBySubject, {
      changedSubjectIds: changedIds,
      removedSubjectIds: removedIds,
      previousResult: prev,
    });
    const subjectId = changedIds?.[0] || removedIds?.[0] || 'multi';
    const ref = doc(db, 'workspaces', workspaceId, 'examResults', resultId);
    const payload = buildExamResultPayload({
      examYear,
      term,
      examTitle: res.examTitle || examTitleFor(term, examYear),
      studentId: res.studentId,
      classId: res.classId,
      marksBySubject: marksForOfflineWrite,
      totalObtained: summary.totalObtained,
      totalFullMarks: summary.totalFullMarks,
      averagePercent: avg,
      gpa: summary.gpa,
      letterGrade: summary.letterGrade,
      passed: summary.passed,
      published,
      publishedAt: published ? serverTimestamp() : null,
      meritPosition: typeof res.meritPosition === 'number' ? res.meritPosition : null,
      actorName: cleanActor,
    });
    const mergedRow: ExamResult = {
      id: resultId,
      examYear,
      term,
      examTitle: payload.examTitle,
      studentId: res.studentId,
      classId: res.classId,
      marksBySubject: mergedMarks,
      totalObtained: summary.totalObtained,
      totalFullMarks: summary.totalFullMarks,
      averagePercent: avg,
      gpa: summary.gpa,
      letterGrade: summary.letterGrade,
      passed: summary.passed,
      published,
      meritPosition: payload.meritPosition,
      updatedBy: cleanActor,
      updatedAt: null,
      localSavedAtMs: Date.now(),
    };
    const outboxItem = {
      id: buildExamMarkOutboxId({
        workspaceId,
        examYear,
        term,
        classId: res.classId,
        subjectId,
        studentId: res.studentId,
      }),
      workspaceId,
      actorName: cleanActor,
      hijriOffsetDays,
      classId: res.classId,
      subjectId,
      examYear,
      term,
      contextLabel: contextLabel || payload.examTitle,
      studentId: res.studentId,
      studentRoll: typeof item.studentRoll === 'number' ? item.studentRoll : null,
      studentName: item.studentName,
      result: {
        examYear,
        term,
        examTitle: payload.examTitle,
        studentId: res.studentId,
        classId: res.classId,
        marksBySubject: mergedMarks,
        totalObtained: summary.totalObtained,
        totalFullMarks: summary.totalFullMarks,
        averagePercent: avg,
        gpa: summary.gpa,
        letterGrade: summary.letterGrade,
        passed: summary.passed,
        published,
        meritPosition: payload.meritPosition,
      },
      changedSubjectIds: changedIds,
      removedSubjectIds: removedIds,
      queuedAtMs: Date.now(),
    };
    return { ref, payload, mergedRow, outboxItem };
  };

  try {
    if (offlineNow) {
      const queuedItems = entries.map((item) => {
        const prepared = prepareOfflineWrite(item);
        queuedStudentIds.push(item.result.studentId);
        mergedResults.push(prepared.mergedRow);
        return prepared.outboxItem;
      });
      enqueueExamMarksOutbox(queuedItems);
    } else {
      const CHUNK_SIZE = 8;
      type ChunkItem = {
        item: (typeof entries)[number];
        term: ExamTerm;
        examYear: string;
        resultId: string;
        ref: ReturnType<typeof doc>;
      };

      const runChunkTx = async (chunk: ChunkItem[]) => {
        const retryDelays = [150, 400];
        let lastErr: unknown = null;
        for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
          try {
            return await fsRunTransaction(db, async (tx) => {
              const snaps = await Promise.all(chunk.map((c) => tx.get(c.ref)));
              recordUsageReads(chunk.length);

              let chunkWritten = 0;
              let chunkSkipped = 0;
              const chunkMerged: ExamResult[] = [];
              const chunkDiffs: Array<{
                studentName: string;
                wasPublished: boolean;
                changedCount: number;
                summaryBn: string;
                summaryEn: string;
              }> = [];

              for (let j = 0; j < chunk.length; j += 1) {
                const c = chunk[j];
                const res = c.item.result;
                const snap = snaps[j];
                const serverData = snap.exists()
                  ? ({ id: snap.id, ...(snap.data() as Omit<ExamResult, 'id'>) } as ExamResult)
                  : null;
                if (serverData?.published === true && !audit?.allowOverridePublished) {
                  throw new Error(
                    'প্রকাশিত ফলাফল তালাবদ্ধ আছে — পরিবর্তন করতে অ্যাডমিন বা প্রধান শিক্ষক আনলক করবেন।'
                  );
                }
                const prevLocal = prevById.get(c.resultId) || null;
                const mergedMarks = mergeSubjectMarksMap(
                  serverData?.marksBySubject,
                  res.marksBySubject,
                  {
                    changedSubjectIds: c.item.changedSubjectIds ?? audit?.changedSubjectIds,
                    removedSubjectIds: c.item.removedSubjectIds ?? audit?.removedSubjectIds,
                    previousLocalMarks: prevLocal?.marksBySubject || null,
                  }
                );
                const classSubjects = subjectsByClass.get(res.classId) || [];
                const summary =
                  classSubjects.length > 0
                    ? recalculateMergedExamSummary(classSubjects, mergedMarks)
                    : {
                        totalObtained: res.totalObtained,
                        totalFullMarks: res.totalFullMarks,
                        gpa: res.gpa,
                        letterGrade: res.letterGrade,
                        passed: res.passed,
                      };
                const avg = averagePercent({
                  totalObtained: summary.totalObtained,
                  totalFullMarks: summary.totalFullMarks,
                });
                const published = res.published === true || serverData?.published === true;
                const meritPosition =
                  typeof res.meritPosition === 'number'
                    ? res.meritPosition
                    : typeof serverData?.meritPosition === 'number'
                      ? serverData.meritPosition
                      : null;
                const candidate = {
                  examYear: c.examYear,
                  term: c.term,
                  classId: res.classId,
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
                  chunkSkipped += 1;
                  if (serverData) chunkMerged.push(serverData);
                  continue;
                }

                const payload = buildExamResultPayload({
                  ...candidate,
                  examTitle:
                    res.examTitle || serverData?.examTitle || examTitleFor(c.term, c.examYear),
                  studentId: res.studentId,
                  publishedAt: serverData?.publishedAt || null,
                  actorName: cleanActor,
                });
                tx.set(c.ref, payload);
                chunkWritten += 1;

                const mergedRow: ExamResult = {
                  id: c.resultId,
                  examYear: c.examYear,
                  term: c.term,
                  examTitle: payload.examTitle,
                  studentId: res.studentId,
                  classId: res.classId,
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
                };
                chunkMerged.push(mergedRow);

                const diff = diffExamMarks(
                  serverData || prevLocal,
                  mergedRow,
                  audit?.subjects || []
                );
                chunkDiffs.push({
                  studentName: c.item.studentName,
                  wasPublished: diff.wasPublished,
                  changedCount: diff.changedCount,
                  summaryBn: diff.summaryBn,
                  summaryEn: diff.summaryEn,
                });
              }

              return { chunkWritten, chunkSkipped, chunkMerged, chunkDiffs };
            });
          } catch (err) {
            lastErr = err;
            if (attempt < retryDelays.length && isTransientTxError(err)) {
              await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
              continue;
            }
            throw err;
          }
        }
        throw lastErr;
      };

      const recordTxSuccess = (
        chunk: ChunkItem[],
        txOut: Awaited<ReturnType<typeof runChunkTx>>
      ) => {
        if (txOut.chunkWritten > 0) recordUsageWrites(txOut.chunkWritten);
        writtenCount += txOut.chunkWritten;
        skippedCount += txOut.chunkSkipped;
        mergedResults.push(...txOut.chunkMerged);
        const chunkIds = chunk.map((c) => c.item.result.studentId);
        confirmedStudentIds.push(...chunkIds);
        const firstChunk = chunk[0];
        if (firstChunk) {
          removeExamMarksOutboxForStudents({
            workspaceId,
            studentIds: chunkIds,
            classId: firstChunk.item.result.classId,
            examYear: firstChunk.examYear,
            term: firstChunk.term,
          });
        }
        audit?.onChunkSaved?.(chunkIds, txOut.chunkMerged);
        for (const d of txOut.chunkDiffs) {
          if (d.wasPublished && d.changedCount > 0) editedPublishedCount += 1;
          if (d.changedCount > 0 && diffSnippetsBn.length < 3) {
            diffSnippetsBn.push(`${d.studentName}: ${d.summaryBn}`);
            diffSnippetsEn.push(`${d.studentName}: ${d.summaryEn}`);
          }
        }
      };

      for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
        const chunk: ChunkItem[] = entries.slice(i, i + CHUNK_SIZE).map((item) => {
          const term = resultTerm(item.result);
          const examYear = normalizeExamYear(item.result.examYear);
          const resultId = examResultId(examYear, term, item.result.studentId);
          return {
            item,
            term,
            examYear,
            resultId,
            ref: doc(db, 'workspaces', workspaceId, 'examResults', resultId),
          };
        });

        try {
          const txOut = await runChunkTx(chunk);
          recordTxSuccess(chunk, txOut);
        } catch (chunkErr) {
          if (isQuotaExhaustedError(chunkErr) || errorCodeOf(chunkErr) === 'unauthenticated') {
            const reason = friendlyWriteError(chunkErr, path);
            for (const c of chunk) {
              failedEntries.push({
                studentId: c.item.result.studentId,
                studentName: c.item.studentName,
                reason,
              });
            }
            continue;
          }

          // Chunk failed: fall back to per-student transactions so unaffected students save immediately.
          for (const single of chunk) {
            try {
              const singleOut = await runChunkTx([single]);
              recordTxSuccess([single], singleOut);
            } catch (singleErr) {
              if (isOfflineNetworkError(singleErr)) {
                const prepared = prepareOfflineWrite(single.item);
                enqueueExamMarksOutbox([prepared.outboxItem]);
                queuedStudentIds.push(single.item.result.studentId);
                mergedResults.push(prepared.mergedRow);
              } else {
                failedEntries.push({
                  studentId: single.item.result.studentId,
                  studentName: single.item.studentName,
                  reason: friendlyWriteError(singleErr, path),
                });
              }
            }
          }
        }
      }
    }

    if (writtenCount === 0) {
      return {
        writtenCount: 0,
        skippedCount,
        confirmedStudentIds,
        queuedStudentIds,
        mergedResults,
        failedEntries,
      };
    }

    try {
      const first = entries[0]?.result;
      const label = sanitizeText(
        contextLabel || first?.examTitle || 'বাল্ক নম্বর এন্ট্রি',
        120
      );
      const pubPrefixBn =
        editedPublishedCount > 0 ? `[প্রকাশিত ফল পরিবর্তন: ${editedPublishedCount} জন] ` : '';
      const pubPrefixEn =
        editedPublishedCount > 0 ? `[Published edited: ${editedPublishedCount}] ` : '';
      const tailBn = diffSnippetsBn.length > 0 ? ` — ${diffSnippetsBn.join(' | ')}` : '';
      const tailEn = diffSnippetsEn.length > 0 ? ` — ${diffSnippetsEn.join(' | ')}` : '';
      void logWorkspaceActivity(workspaceId, {
        moduleKey: 'results',
        locationBn: 'পরীক্ষা ও নম্বর এন্ট্রি',
        locationEn: 'Exams & Marks Entry',
        actionType: 'exam_marks',
        classId: first?.classId || '',
        targetId: first?.studentId || label,
        targetLabel: label,
        summaryBn: sanitizeText(
          `${pubPrefixBn}${label}: ${writtenCount} জন শিক্ষার্থীর নম্বর সংরক্ষণ হয়েছে${tailBn}`,
          380
        ),
        summaryEn: sanitizeText(
          `${pubPrefixEn}Batch saved ${writtenCount} exam results (${label})${tailEn}`,
          380
        ),
        scope: 'academic',
        actorName: cleanActor,
        hijriOffsetDays,
      });
    } catch {
      // Non-fatal post-commit logging errors must never invalidate saved marks.
    }
    return {
      writtenCount,
      skippedCount,
      confirmedStudentIds,
      queuedStudentIds,
      mergedResults,
      failedEntries,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return {
      writtenCount,
      skippedCount,
      confirmedStudentIds,
      queuedStudentIds,
      mergedResults,
      failedEntries,
    };
  }
}

/**
 * Publish (or unpublish) every result of one class/year/term and stamp the
 * class merit position + average on each record, so a guardian — who may
 * read only their own child's document — still sees the true merit rank.
 * Reads live server docs inside transactions so publishing NEVER wipes a
 * teacher's just-saved marks. Returns updated count and merged records.
 */

