// এই ফাইলটি বাল্ক নম্বর এন্ট্রির স্থায়ী খসড়া, ক্লিপবোর্ড কপি-ব্যাকআপ ও রোল-লক রিস্টোর পরিচালনা করে।
import { toLatinDigits } from '../i18n';
import type { AcademicClass, ExamSubject, ExamTerm, LangMode, StudentAdmission } from '../../types/madrasa';

export interface BulkMarkDraftRow {
  mode: 'total' | 'parts';
  totalStr: string;
  writtenStr: string;
  mcqStr: string;
  oralStr: string;
  dirty: boolean;
}

export interface PersistedBulkDraftEntry {
  studentId: string;
  classRoll?: number | null;
  studentName?: string;
  totalStr: string;
  writtenStr: string;
  mcqStr: string;
  oralStr: string;
  updatedAtMs?: number;
}

export type PersistedBulkDraftMap = Record<string, PersistedBulkDraftEntry>;

export function readDurableBulkDrafts(key: string): PersistedBulkDraftMap {
  if (!key || typeof window === 'undefined') return {};
  const result: PersistedBulkDraftMap = {};
  const parseInto = (raw: string | null) => {
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      for (const [stuId, val] of Object.entries(parsed as Record<string, unknown>)) {
        if (!val || typeof val !== 'object') continue;
        const entry = val as Partial<PersistedBulkDraftEntry>;
        if (entry.studentId && entry.studentId !== stuId) continue;
        result[stuId] = {
          studentId: stuId,
          classRoll: typeof entry.classRoll === 'number' ? entry.classRoll : null,
          studentName: typeof entry.studentName === 'string' ? entry.studentName : undefined,
          totalStr: String(entry.totalStr ?? ''),
          writtenStr: String(entry.writtenStr ?? ''),
          mcqStr: String(entry.mcqStr ?? ''),
          oralStr: String(entry.oralStr ?? ''),
          updatedAtMs: typeof entry.updatedAtMs === 'number' ? entry.updatedAtMs : undefined,
        };
      }
    } catch {
      // ignore corrupted draft payload
    }
  };
  try {
    parseInto(window.localStorage.getItem(key));
    parseInto(window.sessionStorage.getItem(key));
  } catch {
    // ignore storage access issues
  }
  return result;
}

export function writeDurableBulkDrafts(
  key: string,
  drafts: Record<string, BulkMarkDraftRow>,
  students: ReadonlyArray<StudentAdmission>
): void {
  if (!key || typeof window === 'undefined') return;
  const studentById = new Map(students.map((s) => [s.id, s]));
  const dirtyMap: PersistedBulkDraftMap = {};
  let count = 0;
  for (const [stuId, row] of Object.entries(drafts)) {
    if (!row?.dirty) continue;
    const stu = studentById.get(stuId);
    dirtyMap[stuId] = {
      studentId: stuId,
      classRoll: stu?.classRoll ?? null,
      studentName: stu?.nameBn,
      totalStr: row.totalStr,
      writtenStr: row.writtenStr,
      mcqStr: row.mcqStr,
      oralStr: row.oralStr,
      updatedAtMs: Date.now(),
    };
    count += 1;
  }
  try {
    if (count === 0) {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    } else {
      const serialized = JSON.stringify(dirtyMap);
      window.localStorage.setItem(key, serialized);
      window.sessionStorage.setItem(key, serialized);
    }
  } catch {
    // ignore quota errors
  }
}

export function formatBulkMarksCopyText(params: {
  classObj?: AcademicClass;
  subject: ExamSubject;
  examTitle: string;
  students: ReadonlyArray<StudentAdmission>;
  drafts: Record<string, BulkMarkDraftRow>;
  lang: LangMode;
}): string {
  const { classObj, subject, examTitle, students, drafts, lang } = params;
  const headerLines = [
    `${classObj ? (lang === 'bn' ? classObj.nameBn : classObj.nameEn) : ''} | ${examTitle}`,
    `${subject.nameBn}`,
  ];
  const rowLines = students.map((stu, idx) => {
    const roll = stu.classRoll ?? idx + 1;
    const markText = (drafts[stu.id]?.totalStr || '').trim();
    return `${roll}। ${stu.nameBn} — ${markText || '-'}`;
  });
  return [...headerLines, ...rowLines].join('\n');
}

export function parseBulkMarksCopyText(
  rawText: string,
  students: ReadonlyArray<StudentAdmission>
): Array<{ studentId: string; totalStr: string }> {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const byRoll = new Map<number, StudentAdmission>();
  const byName = new Map<string, StudentAdmission>();
  for (const stu of students) {
    if (typeof stu.classRoll === 'number') byRoll.set(stu.classRoll, stu);
    const norm = stu.nameBn.trim().replace(/\s+/g, ' ');
    if (norm) byName.set(norm, stu);
  }

  const matched = new Map<string, string>();
  for (const line of lines) {
    const latin = toLatinDigits(line);
    // Pattern 1: "12। Name — 85" or "12: 85" or "12 - 85" or "12. Name - 85"
    const rollStart = latin.match(/^(\d{1,4})\s*[।.):\-–—\s]+(.+)$/);
    if (rollStart) {
      const roll = Number(rollStart[1]);
      const tail = rollStart[2].trim();
      const markMatch = tail.match(/(\d+(?:\.\d+)?)\s*$/);
      const stu = byRoll.get(roll);
      if (stu && markMatch) {
        matched.set(stu.id, markMatch[1]);
        continue;
      }
    }
    // Pattern 2: "Student Name — 85"
    const sepMatch = latin.match(/^(.+?)\s*[—–\-:]+\s*(\d+(?:\.\d+)?)\s*$/);
    if (sepMatch) {
      const nameCandidate = sepMatch[1].trim().replace(/\s+/g, ' ');
      const stu = byName.get(nameCandidate);
      if (stu) {
        matched.set(stu.id, sepMatch[2]);
      }
    }
  }

  return Array.from(matched.entries()).map(([studentId, totalStr]) => ({
    studentId,
    totalStr,
  }));
}

export interface BulkMarksJsonBackup {
  version: 1;
  savedAtIso: string;
  classId: string;
  classNameBn: string;
  subjectId: string;
  subjectNameBn: string;
  examYear: string;
  term: ExamTerm;
  rows: Array<{
    studentId: string;
    classRoll: number | null;
    nameBn: string;
    totalStr: string;
  }>;
}

export function buildBulkMarksJsonBackup(params: {
  classObj: AcademicClass;
  subject: ExamSubject;
  examYear: string;
  term: ExamTerm;
  students: ReadonlyArray<StudentAdmission>;
  drafts: Record<string, BulkMarkDraftRow>;
}): BulkMarksJsonBackup {
  return {
    version: 1,
    savedAtIso: new Date().toISOString(),
    classId: params.classObj.id,
    classNameBn: params.classObj.nameBn,
    subjectId: params.subject.id,
    subjectNameBn: params.subject.nameBn,
    examYear: params.examYear,
    term: params.term,
    rows: params.students.map((stu) => ({
      studentId: stu.id,
      classRoll: typeof stu.classRoll === 'number' ? stu.classRoll : null,
      nameBn: stu.nameBn,
      totalStr: (params.drafts[stu.id]?.totalStr || '').trim(),
    })),
  };
}
