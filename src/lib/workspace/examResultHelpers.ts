// এই ফাইলটি পরীক্ষার ফলাফল সেভের পেলোড তৈরি, অফলাইন মার্জ, নেটওয়ার্ক এরর ও ট্রানজ্যাকশন রিট্রাই হেলপার সরবরাহ করে।
import { deleteField, serverTimestamp, type FieldValue } from 'firebase/firestore';
import { isQuotaExhaustedError } from '../firebase';
import { mergeSubjectMarksMap } from '../examSync';
import { sanitizeText } from './firestoreCounted';
import type { ExamResult, ExamTerm, LetterGrade, SubjectMarkEntry } from '../../types/madrasa';

export function buildRemovedSubjectDeletes(removedSubjectIds?: string[]): Record<string, FieldValue> {
  const deletes: Record<string, FieldValue> = {};
  for (const subjId of removedSubjectIds || []) {
    if (!subjId) continue;
    deletes[`marksBySubject.${subjId}`] = deleteField();
  }
  return deletes;
}

export function errorCodeOf(error: unknown): string {
  return String((error as { code?: string })?.code || '').toLowerCase();
}

export function isOfflineNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const code = errorCodeOf(error);
  const msg = String(error instanceof Error ? error.message : error || '').toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('unavailable') ||
    msg.includes('timeout')
  );
}

export function isTransientTxError(error: unknown): boolean {
  const code = errorCodeOf(error);
  const msg = String(error instanceof Error ? error.message : error || '').toLowerCase();
  return (
    code === 'aborted' ||
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'internal' ||
    msg.includes('aborted') ||
    msg.includes('contention') ||
    msg.includes('too much contention') ||
    msg.includes('retry')
  );
}

export function friendlyWriteError(error: unknown, _path?: string): string {
  const code = errorCodeOf(error);
  if (isQuotaExhaustedError(error)) {
    return 'আজকের ফ্রি ডাটাবেস সীমা শেষ হয়েছে। নম্বর ফোনে নিরাপদে জমা আছে।';
  }
  if (code === 'permission-denied') {
    return 'এই শ্রেণিতে নম্বর সংরক্ষণের অনুমতি নেই। অনুমোদিত অ্যাকাউন্টে লগইন করুন।';
  }
  if (code === 'unauthenticated') {
    return 'লগইন সেশন শেষ হয়ে গেছে। আবার লগইন করে সেভ করুন।';
  }
  if (isOfflineNetworkError(error)) {
    return 'ইন্টারনেট সংযোগ বিচ্ছিন্ন রয়েছে; ফোনে জমা থাকবে।';
  }
  return error instanceof Error && error.message
    ? error.message
    : 'সার্ভারে সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।';
}

export interface BuildExamResultPayloadInput {
  examYear: string;
  term: ExamTerm;
  examTitle: string;
  studentId: string;
  classId: string;
  marksBySubject: Record<string, SubjectMarkEntry>;
  totalObtained: number;
  totalFullMarks: number;
  averagePercent: number;
  gpa: number;
  letterGrade: LetterGrade;
  passed: boolean;
  published: boolean;
  publishedAt?: FieldValue | ExamResult['publishedAt'] | null;
  meritPosition?: number | null;
  actorName: string;
}

export function buildExamResultPayload(input: BuildExamResultPayloadInput) {
  const cleanedMarks: Record<string, SubjectMarkEntry> = {};
  for (const [subjId, mark] of Object.entries(input.marksBySubject || {})) {
    if (!subjId || !mark) continue;
    const entry: SubjectMarkEntry = {
      written: Number.isFinite(mark.written) ? Math.max(0, Math.round(mark.written * 100) / 100) : 0,
      mcq: Number.isFinite(mark.mcq) ? Math.max(0, Math.round(mark.mcq * 100) / 100) : 0,
      oral: Number.isFinite(mark.oral) ? Math.max(0, Math.round(mark.oral * 100) / 100) : 0,
      total: Number.isFinite(mark.total) ? Math.max(0, Math.round(mark.total * 100) / 100) : 0,
    };
    if (mark.directTotal) entry.directTotal = true;
    cleanedMarks[subjId] = entry;
  }
  return {
    examYear: sanitizeText(input.examYear, 20),
    term: input.term,
    examTitle: sanitizeText(input.examTitle, 160),
    studentId: sanitizeText(input.studentId, 128),
    classId: sanitizeText(input.classId, 128),
    marksBySubject: cleanedMarks,
    totalObtained: Number.isFinite(input.totalObtained) ? Math.max(0, input.totalObtained) : 0,
    totalFullMarks: Number.isFinite(input.totalFullMarks) ? Math.max(0, input.totalFullMarks) : 0,
    averagePercent: Number.isFinite(input.averagePercent)
      ? Math.max(0, Math.min(100, input.averagePercent))
      : 0,
    gpa: Number.isFinite(input.gpa) ? Math.max(0, Math.min(5, input.gpa)) : 0,
    letterGrade: input.letterGrade,
    passed: input.passed === true,
    published: input.published === true,
    publishedAt: input.publishedAt ?? null,
    meritPosition:
      typeof input.meritPosition === 'number' && Number.isFinite(input.meritPosition)
        ? Math.max(1, Math.round(input.meritPosition))
        : null,
    updatedBy: sanitizeText(input.actorName, 128) || 'স্টাফ',
    updatedAt: serverTimestamp(),
  };
}

export function buildOfflineMergedMarks(
  incomingMarks: Record<string, SubjectMarkEntry>,
  options: {
    changedSubjectIds?: string[];
    removedSubjectIds?: string[];
    previousResult?: ExamResult | null;
  }
): Record<string, SubjectMarkEntry> {
  return mergeSubjectMarksMap(options.previousResult?.marksBySubject, incomingMarks, {
    changedSubjectIds: options.changedSubjectIds,
    removedSubjectIds: options.removedSubjectIds,
    previousLocalMarks: options.previousResult?.marksBySubject || null,
  });
}
