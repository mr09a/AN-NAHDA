import { normalizeExamYear, resultTerm } from '../reportCard';
import type {
  AcademicClass,
  ExamResult,
  ExamScheduleEntry,
  ExamTerm,
  StudentAdmission,
} from '../../types/madrasa';

export interface SeatAllocationCell {
  seatNo: number;
  benchNo: number;
  position: 'left' | 'right';
  studentId: string;
  nameBn: string;
  nameEn: string;
  classId: string;
  classRoll: number | null;
}

export interface RoomSeatPlan {
  roomName: string;
  capacity: number;
  seats: SeatAllocationCell[];
  classCounts: Record<string, number>;
}

/** Sort exam routine chronologically by dateKey, startTime, then classId. */
export function sortExamSchedules(entries: ExamScheduleEntry[]): ExamScheduleEntry[] {
  return [...entries].sort((a, b) => {
    const dateDiff = (a.dateKey || '').localeCompare(b.dateKey || '');
    if (dateDiff !== 0) return dateDiff;
    const timeDiff = (a.startTime || '').localeCompare(b.startTime || '');
    if (timeDiff !== 0) return timeDiff;
    return (a.classId || '').localeCompare(b.classId || '');
  });
}

export function filterExamSchedules(
  entries: ExamScheduleEntry[],
  opts: { examYear?: string; term?: ExamTerm | 'all'; classId?: string }
): ExamScheduleEntry[] {
  const year = opts.examYear ? normalizeExamYear(opts.examYear) : '';
  return sortExamSchedules(entries).filter((item) => {
    if (year && normalizeExamYear(item.examYear) !== year) return false;
    if (opts.term && opts.term !== 'all' && item.term !== opts.term) return false;
    if (opts.classId && opts.classId !== 'all' && item.classId !== opts.classId) return false;
    return true;
  });
}

/**
 * Generates an automatic room-wise exam seat plan that interleaves students
 * from different classes so students of the same class rarely share a bench.
 */
export function generateSeatPlan(input: {
  students: StudentAdmission[];
  selectedClassIds: string[];
  rooms: Array<{ name: string; capacity: number }>;
}): RoomSeatPlan[] {
  const classSet = new Set(input.selectedClassIds);
  const buckets = new Map<string, StudentAdmission[]>();

  for (const stu of input.students) {
    if (
      stu.enrollmentStatus === 'archived' ||
      stu.enrollmentStatus === 'dropped' ||
      stu.enrollmentStatus === 'transferred'
    ) {
      continue;
    }
    if (!classSet.has(stu.classId)) continue;
    const list = buckets.get(stu.classId) || [];
    list.push(stu);
    buckets.set(stu.classId, list);
  }

  for (const list of buckets.values()) {
    list.sort((a, b) => (a.classRoll ?? 9999) - (b.classRoll ?? 9999));
  }

  // Interleave classes by picking from the largest remaining bucket that differs from previous class
  const interleaved: StudentAdmission[] = [];
  let prevClassId = '';
  for (;;) {
    const remaining = Array.from(buckets.entries()).filter(([, list]) => list.length > 0);
    if (remaining.length === 0) break;
    remaining.sort((a, b) => b[1].length - a[1].length);
    const chosen = remaining.find(([cid]) => cid !== prevClassId) || remaining[0];
    const nextStudent = chosen[1].shift();
    if (nextStudent) {
      interleaved.push(nextStudent);
      prevClassId = nextStudent.classId;
    }
  }

  const normalizedRooms = input.rooms
    .map((r) => ({
      name: r.name.trim(),
      capacity: Math.max(1, Math.min(200, Math.floor(Number(r.capacity) || 0))),
    }))
    .filter((r) => r.name.length > 0);

  if (normalizedRooms.length === 0) return [];

  const plans: RoomSeatPlan[] = [];
  let cursor = 0;

  for (const room of normalizedRooms) {
    const seats: SeatAllocationCell[] = [];
    const classCounts: Record<string, number> = {};
    for (let i = 0; i < room.capacity && cursor < interleaved.length; i += 1) {
      const stu = interleaved[cursor];
      cursor += 1;
      seats.push({
        seatNo: i + 1,
        benchNo: Math.floor(i / 2) + 1,
        position: i % 2 === 0 ? 'left' : 'right',
        studentId: stu.id,
        nameBn: stu.nameBn,
        nameEn: stu.nameEn || stu.nameBn,
        classId: stu.classId,
        classRoll: stu.classRoll ?? null,
      });
      classCounts[stu.classId] = (classCounts[stu.classId] || 0) + 1;
    }
    plans.push({
      roomName: room.name,
      capacity: room.capacity,
      seats,
      classCounts,
    });
  }

  return plans;
}

export interface TermProgressPoint {
  term: ExamTerm;
  labelBn: string;
  labelEn: string;
  studentPercent: number | null;
  studentGpa: number | null;
  studentGrade: string | null;
  classAveragePercent: number | null;
  classAverageGpa: number | null;
  classCount: number;
}

const TERM_ORDER: Array<{ term: ExamTerm; bn: string; en: string }> = [
  { term: 'first', bn: '১ম সাময়িক', en: '1st Term' },
  { term: 'second', bn: '২য় সাময়িক', en: '2nd Term' },
  { term: 'annual', bn: 'বার্ষিক', en: 'Annual' },
];

export function buildStudentProgressComparison(input: {
  examResults: ExamResult[];
  classId: string;
  examYear: string;
  studentId?: string;
}): TermProgressPoint[] {
  const year = normalizeExamYear(input.examYear);
  const classYearResults = input.examResults.filter(
    (r) => r.classId === input.classId && normalizeExamYear(r.examYear) === year
  );

  return TERM_ORDER.map(({ term, bn, en }) => {
    const termResults = classYearResults.filter((r) => resultTerm(r) === term);
    const percents = termResults
      .map((r) => {
        if (typeof r.averagePercent === 'number' && Number.isFinite(r.averagePercent)) {
          return r.averagePercent;
        }
        return r.totalFullMarks > 0 ? (r.totalObtained / r.totalFullMarks) * 100 : 0;
      })
      .filter((v) => Number.isFinite(v));

    const classAveragePercent =
      percents.length > 0
        ? Math.round((percents.reduce((a, b) => a + b, 0) / percents.length) * 10) / 10
        : null;
    const classAverageGpa =
      termResults.length > 0
        ? Math.round((termResults.reduce((a, r) => a + (Number(r.gpa) || 0), 0) / termResults.length) * 100) / 100
        : null;

    const studentRes = input.studentId
      ? termResults.find((r) => r.studentId === input.studentId)
      : undefined;
    const studentPercent = studentRes
      ? Math.round(
          (typeof studentRes.averagePercent === 'number' && Number.isFinite(studentRes.averagePercent)
            ? studentRes.averagePercent
            : studentRes.totalFullMarks > 0
              ? (studentRes.totalObtained / studentRes.totalFullMarks) * 100
              : 0) * 10
        ) / 10
      : null;

    return {
      term,
      labelBn: bn,
      labelEn: en,
      studentPercent,
      studentGpa: studentRes ? studentRes.gpa : null,
      studentGrade: studentRes ? studentRes.letterGrade : null,
      classAveragePercent,
      classAverageGpa,
      classCount: termResults.length,
    };
  });
}

export function formatClassLabel(classes: AcademicClass[], classId: string, lang: 'bn' | 'en'): string {
  const cls = classes.find((c) => c.id === classId);
  return cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn || cls.nameBn) : classId;
}
