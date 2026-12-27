// এই ফাইলটি পরীক্ষার নম্বরের স্থায়ী অফলাইন আউটবক্স, রোল-আইডি যাচাই ও পুনরুদ্ধার পরিচালনা করে।
import { mergeSubjectMarksMap, recalculateMergedExamSummary } from '../examSync';
import { averagePercent, examResultId, normalizeExamYear, resultTerm } from '../reportCard';
import type { ExamResult, ExamSubject, ExamTerm } from '../../types/madrasa';

export interface QueuedExamMarkEntry {
  id: string;
  workspaceId: string;
  actorName: string;
  hijriOffsetDays: number;
  classId: string;
  subjectId: string;
  examYear: string;
  term: ExamTerm;
  contextLabel: string;
  studentId: string;
  studentRoll: number | null;
  studentName: string;
  result: Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'>;
  changedSubjectIds?: string[];
  removedSubjectIds?: string[];
  queuedAtMs: number;
  lastError?: string;
}

const OUTBOX_KEY = 'annahda_exam_marks_outbox_v1';
const outboxListeners = new Set<() => void>();

function notifyExamOutbox(): void {
  outboxListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeExamMarksOutbox(fn: () => void): () => void {
  outboxListeners.add(fn);
  return () => {
    outboxListeners.delete(fn);
  };
}

export function buildExamMarkOutboxId(params: {
  workspaceId: string;
  examYear: string;
  term: ExamTerm;
  classId: string;
  subjectId: string;
  studentId: string;
}): string {
  const year = normalizeExamYear(params.examYear);
  return `${params.workspaceId}::${year}::${params.term}::${params.classId}::${params.subjectId || 'multi'}::${params.studentId}`;
}

export function loadExamMarksOutbox(workspaceId?: string): QueuedExamMarkEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(OUTBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const rows = parsed.filter(
      (x): x is QueuedExamMarkEntry =>
        Boolean(x && typeof x.id === 'string' && typeof x.studentId === 'string' && x.result)
    );
    return workspaceId ? rows.filter((r) => r.workspaceId === workspaceId) : rows;
  } catch {
    return [];
  }
}

function saveExamMarksOutbox(items: QueuedExamMarkEntry[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (items.length > 0) {
      localStorage.setItem(OUTBOX_KEY, JSON.stringify(items));
    } else {
      localStorage.removeItem(OUTBOX_KEY);
    }
    notifyExamOutbox();
  } catch {
    // ignore storage quota errors; in-memory UI state still alerts user
  }
}

export function enqueueExamMarksOutbox(entries: QueuedExamMarkEntry[]): number {
  if (!entries.length) return loadExamMarksOutbox().length;
  const all = loadExamMarksOutbox();
  const byId = new Map<string, number>();
  all.forEach((item, idx) => byId.set(item.id, idx));
  for (const item of entries) {
    const idx = byId.get(item.id);
    if (idx !== undefined) {
      all[idx] = item;
    } else {
      byId.set(item.id, all.length);
      all.push(item);
    }
  }
  saveExamMarksOutbox(all);
  return all.length;
}

export function removeExamMarksOutboxByIds(workspaceId: string, entryIds: string[]): number {
  if (!entryIds.length) return loadExamMarksOutbox(workspaceId).length;
  const dropSet = new Set(entryIds);
  const all = loadExamMarksOutbox().filter(
    (item) => !(item.workspaceId === workspaceId && dropSet.has(item.id))
  );
  saveExamMarksOutbox(all);
  return workspaceId ? all.filter((x) => x.workspaceId === workspaceId).length : all.length;
}

export function removeExamMarksOutboxForStudents(params: {
  workspaceId: string;
  studentIds: string[];
  classId?: string;
  subjectId?: string;
  examYear?: string;
  term?: ExamTerm;
}): void {
  if (!params.studentIds.length) return;
  const stuSet = new Set(params.studentIds);
  const normYear = params.examYear ? normalizeExamYear(params.examYear) : '';
  const next = loadExamMarksOutbox().filter((item) => {
    if (item.workspaceId !== params.workspaceId) return true;
    if (!stuSet.has(item.studentId)) return true;
    if (params.classId && item.classId !== params.classId) return true;
    if (params.subjectId && item.subjectId !== params.subjectId) return true;
    if (normYear && normalizeExamYear(item.examYear) !== normYear) return true;
    if (params.term && item.term !== params.term) return true;
    return false;
  });
  saveExamMarksOutbox(next);
}

/**
 * Overlay any queued offline marks onto loaded server/cache ExamResult rows so
 * a page reload NEVER lets stale server/cache snapshots wipe unsent phone marks.
 */
export function applyOutboxToExamResults(
  workspaceId: string,
  baseResults: ExamResult[],
  subjects: ExamSubject[] = []
): ExamResult[] {
  const queued = loadExamMarksOutbox(workspaceId);
  if (!queued.length) return baseResults;

  const subjectsByClass = new Map<string, ExamSubject[]>();
  for (const s of subjects) {
    const arr = subjectsByClass.get(s.classId) || [];
    arr.push(s);
    subjectsByClass.set(s.classId, arr);
  }

  const next = baseResults.slice();
  const byResultId = new Map<string, number>();
  next.forEach((r, i) => {
    const rId = examResultId(normalizeExamYear(r.examYear), resultTerm(r), r.studentId);
    byResultId.set(rId, i);
  });

  for (const q of queued) {
    const examYear = normalizeExamYear(q.result.examYear || q.examYear);
    const term = resultTerm(q.result);
    const rId = examResultId(examYear, term, q.studentId);
    const existingIdx = byResultId.get(rId);
    const existing = existingIdx !== undefined ? next[existingIdx] : null;
    const mergedMarks = mergeSubjectMarksMap(
      existing?.marksBySubject,
      q.result.marksBySubject,
      {
        changedSubjectIds: q.changedSubjectIds,
        removedSubjectIds: q.removedSubjectIds,
        previousLocalMarks: existing?.marksBySubject || null,
      }
    );
    const classSubjs = subjectsByClass.get(q.classId) || [];
    const summary =
      classSubjs.length > 0
        ? recalculateMergedExamSummary(classSubjs, mergedMarks)
        : {
            totalObtained: q.result.totalObtained,
            totalFullMarks: q.result.totalFullMarks,
            gpa: q.result.gpa,
            letterGrade: q.result.letterGrade,
            passed: q.result.passed,
          };
    const mergedRow: ExamResult = {
      id: rId,
      examYear,
      term,
      examTitle: q.result.examTitle || existing?.examTitle || '',
      studentId: q.studentId,
      classId: q.classId,
      marksBySubject: mergedMarks,
      totalObtained: summary.totalObtained,
      totalFullMarks: summary.totalFullMarks,
      averagePercent: averagePercent({
        totalObtained: summary.totalObtained,
        totalFullMarks: summary.totalFullMarks,
      }),
      gpa: summary.gpa,
      letterGrade: summary.letterGrade,
      passed: summary.passed,
      published: Boolean(existing?.published || q.result.published),
      meritPosition: existing?.meritPosition ?? q.result.meritPosition ?? null,
      updatedBy: q.actorName,
      updatedAt: existing?.updatedAt ?? null,
      localSavedAtMs: Math.max(existing?.localSavedAtMs || 0, q.queuedAtMs),
    };
    if (existingIdx !== undefined) {
      next[existingIdx] = mergedRow;
    } else {
      byResultId.set(rId, next.length);
      next.push(mergedRow);
    }
  }
  return next;
}

let examFlushInFlight = false;

export async function flushExamMarksOutbox(
  workspaceId: string,
  sendGroup: (items: QueuedExamMarkEntry[]) => Promise<{
    confirmedStudentIds: string[];
    mergedResults: ExamResult[];
    failedEntries: Array<{ studentId: string; studentName: string; reason: string }>;
  }>
): Promise<{
  sent: number;
  remaining: number;
  mergedResults: ExamResult[];
}> {
  if (examFlushInFlight) {
    return { sent: 0, remaining: loadExamMarksOutbox(workspaceId).length, mergedResults: [] };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { sent: 0, remaining: loadExamMarksOutbox(workspaceId).length, mergedResults: [] };
  }
  const items = loadExamMarksOutbox(workspaceId);
  if (!items.length) {
    return { sent: 0, remaining: 0, mergedResults: [] };
  }

  examFlushInFlight = true;
  let sent = 0;
  const mergedResults: ExamResult[] = [];
  try {
    const grouped = new Map<string, QueuedExamMarkEntry[]>();
    for (const item of items) {
      const gKey = `${item.examYear}|${item.term}|${item.classId}|${item.subjectId}`;
      const list = grouped.get(gKey) || [];
      list.push(item);
      grouped.set(gKey, list);
    }

    for (const groupItems of grouped.values()) {
      try {
        const outcome = await sendGroup(groupItems);
        if (outcome.mergedResults.length > 0) {
          mergedResults.push(...outcome.mergedResults);
        }
        const confirmedSet = new Set(outcome.confirmedStudentIds);
        const confirmedOutboxIds = groupItems
          .filter((x) => confirmedSet.has(x.studentId))
          .map((x) => x.id);
        if (confirmedOutboxIds.length > 0) {
          removeExamMarksOutboxByIds(workspaceId, confirmedOutboxIds);
          sent += confirmedOutboxIds.length;
        }
        if (outcome.failedEntries.length > 0) {
          const reasonByStu = new Map(outcome.failedEntries.map((f) => [f.studentId, f.reason]));
          const updated = groupItems
            .filter((x) => reasonByStu.has(x.studentId))
            .map((x) => ({ ...x, lastError: reasonByStu.get(x.studentId) }));
          if (updated.length > 0) enqueueExamMarksOutbox(updated);
        }
      } catch {
        // Keep remaining groups queued safely for the next reconnect
        break;
      }
    }
  } finally {
    examFlushInFlight = false;
  }

  return {
    sent,
    remaining: loadExamMarksOutbox(workspaceId).length,
    mergedResults,
  };
}
