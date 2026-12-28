// এই ফাইলটি শিক্ষার্থীর তথ্য পরিবর্তন/সংযোজনের আবেদনের ফিল্ড তালিকা, বাংলা/ইংরেজি নাম, স্যানিটাইজেশন এবং আগের বনাম নতুন তথ্যের পার্থক্য (diff) তৈরি করে।
import type {
  SiblingFeeRole,
  StudentAdmission,
  StudentFormPayload,
  StudentType,
} from '../types/madrasa';

export const ALLOWED_STUDENT_CHANGE_KEYS = [
  'admissionNo',
  'classRoll',
  'studentType',
  'nameBn',
  'nameEn',
  'fatherName',
  'motherName',
  'birthDate',
  'birthRegNo',
  'bloodGroup',
  'classId',
  'section',
  'guardianName',
  'guardianRelation',
  'guardianPhone',
  'guardianPhone2',
  'siblingGroupId',
  'siblingFeeRole',
  'address',
  'admissionDate',
  'submittedDocIds',
  'notes',
] as const satisfies ReadonlyArray<keyof StudentFormPayload>;

export type StudentChangeFieldKey = (typeof ALLOWED_STUDENT_CHANGE_KEYS)[number];

export const STUDENT_CHANGE_FIELD_LABELS: Record<
  StudentChangeFieldKey,
  { bn: string; en: string }
> = {
  admissionNo: { bn: 'ভর্তি নং', en: 'Admission No' },
  classRoll: { bn: 'রোল নং', en: 'Roll No' },
  studentType: { bn: 'শিক্ষার্থীর ধরন', en: 'Student Type' },
  nameBn: { bn: 'নাম (বাংলা)', en: 'Name (Bangla)' },
  nameEn: { bn: 'নাম (ইংরেজি)', en: 'Name (English)' },
  fatherName: { bn: 'পিতার নাম', en: 'Father Name' },
  motherName: { bn: 'মাতার নাম', en: 'Mother Name' },
  birthDate: { bn: 'জন্ম তারিখ', en: 'Birth Date' },
  birthRegNo: { bn: 'জন্ম নিবন্ধন নং', en: 'Birth Reg No' },
  bloodGroup: { bn: 'রক্তের গ্রুপ', en: 'Blood Group' },
  classId: { bn: 'শ্রেণি', en: 'Class' },
  section: { bn: 'শাখা', en: 'Section' },
  guardianName: { bn: 'অভিভাবকের নাম', en: 'Guardian Name' },
  guardianRelation: { bn: 'অভিভাবকের সম্পর্ক', en: 'Guardian Relation' },
  guardianPhone: { bn: 'অভিভাবকের মোবাইল', en: 'Guardian Phone' },
  guardianPhone2: { bn: 'বিকল্প মোবাইল', en: 'Alternate Phone' },
  siblingGroupId: { bn: 'ভাই-বোন গ্রুপ আইডি', en: 'Sibling Group ID' },
  siblingFeeRole: { bn: 'ভাই-বোন ফি ধরন', en: 'Sibling Fee Role' },
  address: { bn: 'ঠিকানা', en: 'Address' },
  admissionDate: { bn: 'ভর্তির তারিখ', en: 'Admission Date' },
  submittedDocIds: { bn: 'জমাকৃত কাগজপত্র', en: 'Submitted Docs' },
  notes: { bn: 'মন্তব্য / নোট', en: 'Notes' },
};

function cleanStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function cleanClassId(value: unknown): string {
  return cleanStr(value, 64).replace(/[^a-zA-Z0-9_-]/g, '');
}

function cleanDocs(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const unique = new Set<string>();
  for (const item of value) {
    if (typeof item === 'string') {
      const trimmed = item.trim().slice(0, 64);
      if (trimmed) unique.add(trimmed);
    }
    if (unique.size >= 40) break;
  }
  return Array.from(unique).sort();
}

export function sanitizeProposedStudentPayload(
  raw: StudentFormPayload
): StudentFormPayload {
  const studentType: StudentType = raw.studentType === 'existing' ? 'existing' : 'new';
  const siblingFeeRole: SiblingFeeRole =
    raw.siblingFeeRole === 'full' || raw.siblingFeeRole === 'half'
      ? raw.siblingFeeRole
      : 'auto';
  const classRoll = Math.max(1, Math.min(5000, Math.round(Number(raw.classRoll) || 1)));

  // Strictly emit only the 22 editable student form keys allowed by firestore.rules isValidStudent.
  return {
    admissionNo: cleanStr(raw.admissionNo, 40) || '—',
    classRoll,
    studentType,
    nameBn: cleanStr(raw.nameBn, 120),
    nameEn: cleanStr(raw.nameEn, 120),
    fatherName: cleanStr(raw.fatherName, 120),
    motherName: cleanStr(raw.motherName, 120),
    birthDate: cleanStr(raw.birthDate, 30),
    birthRegNo: cleanStr(raw.birthRegNo, 40),
    bloodGroup: cleanStr(raw.bloodGroup, 10),
    classId: cleanClassId(raw.classId) || 'play',
    section: cleanStr(raw.section, 40) || 'ক',
    guardianName: cleanStr(raw.guardianName, 120),
    guardianRelation: cleanStr(raw.guardianRelation, 60),
    guardianPhone: cleanStr(raw.guardianPhone, 25),
    guardianPhone2: cleanStr(raw.guardianPhone2, 25),
    siblingGroupId: cleanStr(raw.siblingGroupId, 64),
    siblingFeeRole,
    address: cleanStr(raw.address, 300),
    admissionDate: cleanStr(raw.admissionDate, 30),
    submittedDocIds: cleanDocs(raw.submittedDocIds),
    notes: cleanStr(raw.notes, 500),
  };
}

function normalizeExistingValue(
  existing: StudentAdmission,
  key: StudentChangeFieldKey
): string | number | string[] {
  if (key === 'classRoll') return Math.max(1, Math.min(5000, Math.round(Number(existing.classRoll) || 1)));
  if (key === 'studentType') return existing.studentType === 'existing' ? 'existing' : 'new';
  if (key === 'siblingFeeRole') {
    return existing.siblingFeeRole === 'full' || existing.siblingFeeRole === 'half'
      ? existing.siblingFeeRole
      : 'auto';
  }
  if (key === 'submittedDocIds') return cleanDocs(existing.submittedDocIds);
  const val = existing[key];
  return typeof val === 'string' ? val.trim() : '';
}

function valuesEqual(
  a: string | number | string[] | undefined,
  b: string | number | string[] | undefined
): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    const arrA = Array.isArray(a) ? a : [];
    const arrB = Array.isArray(b) ? b : [];
    if (arrA.length !== arrB.length) return false;
    return arrA.every((item, idx) => item === arrB[idx]);
  }
  return (a ?? '') === (b ?? '');
}

export interface StudentChangeDiffResult {
  changedFields: StudentChangeFieldKey[];
  beforeSnapshot: Record<string, string | number | string[]>;
  sanitizedProposed: StudentFormPayload;
}

export function diffStudentFormChanges(
  existing: StudentAdmission | null,
  proposed: StudentFormPayload
): StudentChangeDiffResult {
  const sanitizedProposed = sanitizeProposedStudentPayload(proposed);
  const changedFields: StudentChangeFieldKey[] = [];
  const beforeSnapshot: Record<string, string | number | string[]> = {};

  if (!existing) {
    for (const key of ALLOWED_STUDENT_CHANGE_KEYS) {
      const nextVal = sanitizedProposed[key];
      const hasValue = Array.isArray(nextVal)
        ? nextVal.length > 0
        : typeof nextVal === 'number'
          ? true
          : Boolean(nextVal && String(nextVal).trim() !== '' && !(key === 'admissionNo' && nextVal === '—'));
      if (hasValue) {
        changedFields.push(key);
      }
    }
    return { changedFields, beforeSnapshot, sanitizedProposed };
  }

  for (const key of ALLOWED_STUDENT_CHANGE_KEYS) {
    const beforeVal = normalizeExistingValue(existing, key);
    const nextVal = sanitizedProposed[key] as string | number | string[];
    if (!valuesEqual(beforeVal, nextVal)) {
      changedFields.push(key);
      beforeSnapshot[key] = beforeVal;
    }
  }

  return { changedFields, beforeSnapshot, sanitizedProposed };
}

export function formatStudentChangeFieldValue(
  key: StudentChangeFieldKey,
  value: unknown,
  lang: 'bn' | 'en',
  options?: {
    classNameMap?: Map<string, { nameBn: string; nameEn: string }>;
    docNameMap?: Map<string, { nameBn: string; nameEn: string }>;
  }
): string {
  if (value === undefined || value === null || value === '') return '—';
  if (key === 'classId' && typeof value === 'string') {
    const cls = options?.classNameMap?.get(value);
    return cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : value;
  }
  if (key === 'studentType') {
    if (value === 'existing') return lang === 'bn' ? 'পুরোনো শিক্ষার্থী' : 'Existing';
    if (value === 'new') return lang === 'bn' ? 'নতুন শিক্ষার্থী' : 'New';
  }
  if (key === 'siblingFeeRole') {
    if (value === 'full') return lang === 'bn' ? 'পূর্ণ ফি' : 'Full fee';
    if (value === 'half') return lang === 'bn' ? 'অর্ধেক ফি' : 'Half fee';
    if (value === 'auto') return lang === 'bn' ? 'স্বয়ংক্রিয়' : 'Auto';
  }
  if (key === 'submittedDocIds' && Array.isArray(value)) {
    if (value.length === 0) return '—';
    return value
      .map((id) => {
        const docItem = options?.docNameMap?.get(String(id));
        return docItem ? (lang === 'bn' ? docItem.nameBn : docItem.nameEn) : String(id);
      })
      .join(', ');
  }
  return String(value);
}
