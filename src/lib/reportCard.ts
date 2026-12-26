import type { ExamResult, ExamTerm } from '../types/madrasa';
import { timestampToMillis } from './calendar';

/**
 * Report-card identity and summary helpers.
 *
 * The old result document id was `${examYear}_${studentId}`, so entering a
 * second term in the same year overwrote the first. New ids include the
 * term: `${examYear}_${term}_${studentId}`. Legacy documents (no `term`,
 * no `published`) stay readable; they are treated as the annual exam and
 * are shadowed by a term-scoped copy once the office runs the backfill or
 * re-saves the result. Nothing is deleted by migration.
 */

export const EXAM_TERMS: Array<{ key: ExamTerm; bn: string; en: string }> = [
  { key: 'first', bn: 'প্রথম সাময়িক', en: 'First Term' },
  { key: 'second', bn: 'দ্বিতীয় সাময়িক', en: 'Second Term' },
  { key: 'annual', bn: 'বার্ষিক', en: 'Annual' },
];

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

export function latinDigits(value: string): string {
  return String(value ?? '').replace(/[০-৯]/g, (ch) => String(BN_DIGITS.indexOf(ch)));
}

/** Exam year as stored in documents/ids: latin digits, id-safe characters. */
export function normalizeExamYear(value: string): string {
  return latinDigits(value).replace(/[^a-zA-Z0-9_-]/g, '') || '2026';
}

export function isExamTerm(value: unknown): value is ExamTerm {
  return value === 'first' || value === 'second' || value === 'annual';
}

/** Term of a stored result; legacy records and unknown titles are annual. */
export function resultTerm(result: Pick<ExamResult, 'term' | 'examTitle'>): ExamTerm {
  if (isExamTerm(result.term)) return result.term;
  const title = result.examTitle || '';
  if (/প্রথম|first/i.test(title)) return 'first';
  if (/দ্বিতীয়|দ্বিতীয়|second/i.test(title)) return 'second';
  return 'annual';
}

export function examTermLabel(term: ExamTerm, lang: 'bn' | 'en'): string {
  const meta = EXAM_TERMS.find((t) => t.key === term) || EXAM_TERMS[2];
  return lang === 'bn' ? meta.bn : meta.en;
}

export function examTitleFor(term: ExamTerm, examYear: string): string {
  return `${examTermLabel(term, 'bn')} পরীক্ষা ${normalizeExamYear(examYear)}`;
}

/** Deterministic, term-scoped document id (one result per student/term/year). */
export function examResultId(examYear: string, term: ExamTerm, studentId: string): string {
  const safeStudent = String(studentId).replace(/[^a-zA-Z0-9_-]/g, '');
  return `${normalizeExamYear(examYear)}_${term}_${safeStudent}`;
}

/** Pre-term id shape, kept only to recognise legacy documents. */
export function legacyExamResultId(examYear: string, studentId: string): string {
  const safeStudent = String(studentId).replace(/[^a-zA-Z0-9_-]/g, '');
  return `${normalizeExamYear(examYear)}_${safeStudent}`;
}

export function isLegacyExamResult(result: ExamResult): boolean {
  return !isExamTerm(result.term) || typeof result.published !== 'boolean';
}

/** Guardians see a report only after publish; legacy docs need the backfill. */
export function isPublishedResult(result: Pick<ExamResult, 'published'>): boolean {
  return result.published === true;
}

/**
 * Full marks that can safely be printed / used in calculations.
 * A stored value that is missing, non-finite or <= 0 falls back to the
 * written+MCQ+oral split, and finally to the standard 100 — a marksheet
 * must never show a blank/0 "Full Marks" column.
 */
export function effectiveFullMarks(subject: {
  fullMarks?: number | null;
  writtenMarks?: number | null;
  mcqMarks?: number | null;
  oralPracticalMarks?: number | null;
}): number {
  const full = Number(subject?.fullMarks);
  if (Number.isFinite(full) && full > 0) return full;
  const parts =
    Math.max(0, Number(subject?.writtenMarks) || 0) +
    Math.max(0, Number(subject?.mcqMarks) || 0) +
    Math.max(0, Number(subject?.oralPracticalMarks) || 0);
  return parts > 0 ? parts : 100;
}

/**
 * Pass marks that can safely be printed / used in calculations.
 *
 * Stored pass marks are sometimes copied from a 100-mark subject onto a
 * 50-mark one (pass 33/50), left at 0, or set above the full marks.
 * Anything missing/invalid, or outside a sane 25%–50% band of the full
 * marks, is replaced by the board standard: ceil(33% of full marks)
 * (full 50 -> pass 17, full 100 -> pass 33). A deliberately configured
 * pass mark inside that band (e.g. 40/100) is kept as-is.
 */
export function effectivePassMarks(
  fullMarks: number,
  passMarks?: number | null
): number {
  const full = Number.isFinite(fullMarks) && fullMarks > 0 ? fullMarks : 100;
  const standard = Math.ceil(full * 0.33);
  const pass = Number(passMarks);
  if (!Number.isFinite(pass) || pass <= 0 || pass > full) return standard;
  const ratio = pass / full;
  if (ratio < 0.25 || ratio > 0.5) return standard;
  return Math.round(pass);
}

/** Average as a percentage of full marks (0 when there are no full marks). */
export function averagePercent(
  result: Pick<ExamResult, 'totalObtained' | 'totalFullMarks' | 'averagePercent'>
): number {
  if (typeof result.averagePercent === 'number' && Number.isFinite(result.averagePercent)) {
    return Math.round(result.averagePercent * 10) / 10;
  }
  if (!result.totalFullMarks) return 0;
  return Math.round((result.totalObtained / result.totalFullMarks) * 1000) / 10;
}

function updatedMillis(result: ExamResult): number {
  const serverMs = timestampToMillis(result.updatedAt);
  if (serverMs > 0) return serverMs;
  if (typeof result.localSavedAtMs === 'number' && Number.isFinite(result.localSavedAtMs) && result.localSavedAtMs > 0) {
    return result.localSavedAtMs;
  }
  return 0;
}

/**
 * Collapse duplicates for the same student/year/term — e.g. a legacy
 * `${year}_${studentId}` document next to its term-scoped copy. The
 * canonical term-scoped, explicitly-published-flagged, most recently
 * updated (including fresh pending local saves) record wins; legacy
 * documents are never modified or deleted here.
 */
export function dedupeExamResults(results: ExamResult[]): ExamResult[] {
  const byKey = new Map<string, ExamResult>();
  for (const result of results) {
    if (!result.studentId) continue;
    const normYear = normalizeExamYear(result.examYear);
    const term = resultTerm(result);
    const key = `${normYear}_${term}_${result.studentId}`;
    const current = byKey.get(key);
    if (!current) {
      byKey.set(key, result);
      continue;
    }
    const canonicalId = examResultId(normYear, term, result.studentId);
    const score = (r: ExamResult) =>
      (r.id === canonicalId ? 4 : 0) +
      (isExamTerm(r.term) ? 2 : 0) +
      (typeof r.published === 'boolean' ? 1 : 0);
    const sRes = score(result);
    const sCur = score(current);
    if (sRes > sCur) {
      byKey.set(key, result);
      continue;
    }
    if (sRes < sCur) continue;

    const msRes = updatedMillis(result);
    const msCur = updatedMillis(current);
    // A confirmed timestamp vs an in-flight local pending write that has neither
    // server updatedAt nor localSavedAtMs: prefer later array item if same timestamp,
    // and never let an older record beat a newer local save.
    if (msRes > msCur) {
      byKey.set(key, result);
    } else if (msRes === msCur) {
      const countRes = Object.keys(result.marksBySubject || {}).length;
      const countCur = Object.keys(current.marksBySubject || {}).length;
      if (countRes >= countCur) {
        byKey.set(key, result);
      }
    }
  }
  return Array.from(byKey.values());
}

/**
 * Merit ranks for one class/term/year set. Only passed students are ranked;
 * ordering is GPA, then total marks, then average. Equal GPA+total share a
 * rank (competition ranking: 1, 2, 2, 4). Failed students get no rank.
 */
export function meritRanks(results: ExamResult[]): Map<string, number> {
  const ranked = results
    .filter((r) => r.passed)
    .sort((a, b) => {
      if (b.gpa !== a.gpa) return b.gpa - a.gpa;
      if (b.totalObtained !== a.totalObtained) return b.totalObtained - a.totalObtained;
      return averagePercent(b) - averagePercent(a);
    });
  const ranks = new Map<string, number>();
  ranked.forEach((result, index) => {
    const prev = ranked[index - 1];
    if (prev && prev.gpa === result.gpa && prev.totalObtained === result.totalObtained) {
      ranks.set(result.studentId, ranks.get(prev.studentId) || index);
    } else {
      ranks.set(result.studentId, index + 1);
    }
  });
  return ranks;
}

/** Results for one class + year + term, from an already role-scoped list. */
export function resultsForClassTerm(
  results: ExamResult[],
  classId: string,
  examYear: string,
  term: ExamTerm
): ExamResult[] {
  const year = normalizeExamYear(examYear);
  return results.filter(
    (r) => r.classId === classId && normalizeExamYear(r.examYear) === year && resultTerm(r) === term
  );
}

export interface ExamMarkDiffItem {
  subjectId: string;
  subjectLabelBn: string;
  subjectLabelEn: string;
  before: number | null;
  after: number | null;
}

export interface ExamMarkDiffSummary {
  wasPublished: boolean;
  isNew: boolean;
  changedCount: number;
  items: ExamMarkDiffItem[];
  summaryBn: string;
  summaryEn: string;
}

function numericMarkValue(entry: unknown): number | null {
  if (typeof entry === 'number') return Number.isFinite(entry) ? entry : null;
  if (entry && typeof entry === 'object') {
    const obj = entry as {
      total?: number;
      written?: number;
      mcq?: number;
      oralPractical?: number;
    };
    if (typeof obj.total === 'number' && Number.isFinite(obj.total)) return obj.total;
    const sum =
      (Number(obj.written) || 0) +
      (Number(obj.mcq) || 0) +
      (Number(obj.oralPractical) || 0);
    if (Number.isFinite(sum) && (obj.written !== undefined || obj.mcq !== undefined || obj.oralPractical !== undefined)) {
      return sum;
    }
  }
  return null;
}

/**
 * Pure zero-read diff of subject marks between a previous and next ExamResult.
 * Highlights edits to already-published results so admins can audit changes.
 */
export function diffExamMarks(
  previous: Pick<ExamResult, 'marksBySubject' | 'published'> | null | undefined,
  next: Pick<ExamResult, 'marksBySubject' | 'published'>,
  subjects: Array<{ id: string; nameBn: string; nameEn?: string }>
): ExamMarkDiffSummary {
  const prevMarks = (previous?.marksBySubject || {}) as Record<string, unknown>;
  const nextMarks = (next?.marksBySubject || {}) as Record<string, unknown>;
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const keys = Array.from(new Set([...Object.keys(prevMarks), ...Object.keys(nextMarks)]));
  const items: ExamMarkDiffItem[] = [];

  for (const subjectId of keys) {
    const before = numericMarkValue(prevMarks[subjectId]);
    const after = numericMarkValue(nextMarks[subjectId]);
    if (before === after) continue;
    const subj = subjectMap.get(subjectId);
    items.push({
      subjectId,
      subjectLabelBn: subj?.nameBn || subjectId,
      subjectLabelEn: subj?.nameEn || subj?.nameBn || subjectId,
      before,
      after,
    });
  }

  const wasPublished = previous?.published === true;
  const isNew = !previous;
  const formatValBn = (v: number | null) =>
    v === null ? '—' : String(v).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
  const formatValEn = (v: number | null) => (v === null ? '—' : String(v));

  const previewBn = items
    .slice(0, 4)
    .map((it) => `${it.subjectLabelBn} ${formatValBn(it.before)}→${formatValBn(it.after)}`)
    .join(', ');
  const moreBn = items.length > 4 ? ` (+${formatValBn(items.length - 4)})` : '';
  const previewEn = items
    .slice(0, 4)
    .map((it) => `${it.subjectLabelEn} ${formatValEn(it.before)}→${formatValEn(it.after)}`)
    .join(', ');
  const moreEn = items.length > 4 ? ` (+${items.length - 4})` : '';

  const tagBn = wasPublished ? '[প্রকাশিত ফল পরিবর্তন] ' : isNew ? '[নতুন এন্ট্রি] ' : '';
  const tagEn = wasPublished ? '[Published result edited] ' : isNew ? '[New entry] ' : '';

  return {
    wasPublished,
    isNew,
    changedCount: items.length,
    items,
    summaryBn:
      items.length > 0
        ? `${tagBn}${previewBn}${moreBn}`
        : `${tagBn}মোট/স্ট্যাটাস হালনাগাদ হয়েছে`,
    summaryEn:
      items.length > 0
        ? `${tagEn}${previewEn}${moreEn}`
        : `${tagEn}Result metadata updated`,
  };
}

