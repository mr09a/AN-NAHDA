import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ALLOWED_STUDENT_CHANGE_KEYS,
  diffStudentFormChanges,
  sanitizeProposedStudentPayload,
} from '../src/lib/studentChangeDiff';
import type { StudentAdmission, StudentFormPayload } from '../src/types/madrasa';

function makeStudent(overrides?: Partial<StudentAdmission>): StudentAdmission {
  return {
    id: 'stu-1',
    admissionNo: 'ADM-001',
    classRoll: 5,
    studentType: 'new',
    nameBn: 'আব্দুল্লাহ আল মামুন',
    nameEn: 'Abdullah Al Mamun',
    fatherName: 'মো. করিম',
    motherName: 'ফাতেমা বেগম',
    birthDate: '2015-03-10',
    birthRegNo: '20151234567890123',
    bloodGroup: 'A+',
    classId: 'class-5',
    section: 'ক',
    guardianName: 'মো. করিম',
    guardianRelation: 'পিতা',
    guardianPhone: '01700000000',
    guardianPhone2: '',
    siblingGroupId: '',
    siblingFeeRole: 'auto',
    address: 'ঢাকা',
    admissionDate: '2026-01-10',
    submittedDocIds: ['doc-a'],
    docStatus: 'partial',
    notes: '',
    createdBy: 'admin',
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

function makePayload(overrides?: Partial<StudentFormPayload>): StudentFormPayload {
  return {
    admissionNo: 'ADM-001',
    classRoll: 5,
    studentType: 'new',
    nameBn: 'আব্দুল্লাহ আল মামুন',
    nameEn: 'Abdullah Al Mamun',
    fatherName: 'মো. করিম',
    motherName: 'ফাতেমা বেগম',
    birthDate: '2015-03-10',
    birthRegNo: '20151234567890123',
    bloodGroup: 'A+',
    classId: 'class-5',
    section: 'ক',
    guardianName: 'মো. করিম',
    guardianRelation: 'পিতা',
    guardianPhone: '01700000000',
    guardianPhone2: '',
    siblingGroupId: '',
    siblingFeeRole: 'auto',
    address: 'ঢাকা',
    admissionDate: '2026-01-10',
    submittedDocIds: ['doc-a'],
    notes: '',
    ...overrides,
  };
}

describe('studentChangeDiff', () => {
  test('ALLOWED_STUDENT_CHANGE_KEYS are all permitted in firestore.rules isValidStudent allowlist', () => {
    const rules = readFileSync(join(import.meta.dir, '..', 'firestore.rules'), 'utf8');
    const fnStart = rules.indexOf('function isValidStudent(data)');
    expect(fnStart).toBeGreaterThan(-1);
    const fnSlice = rules.slice(fnStart, rules.indexOf('&& data.admissionNo is string', fnStart));
    const match = fnSlice.match(/hasOnly\(\[([\s\S]*?)\]\)/);
    expect(match).not.toBeNull();
    const ruleKeys = new Set([...match![1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
    for (const key of ALLOWED_STUDENT_CHANGE_KEYS) {
      expect(ruleKeys.has(key)).toBe(true);
    }
  });

  test('sanitizeProposedStudentPayload strips extra keys and avoids undefined', () => {
    const dirty = {
      ...makePayload({
        nameBn: '  নতুন নাম  ',
        guardianPhone: '  01811111111  ',
        submittedDocIds: ['doc-b', 'doc-a', 'doc-a'],
        siblingGroupId: undefined,
        siblingFeeRole: undefined,
      }),
      extraEvilField: 'hack',
    } as StudentFormPayload;

    const clean = sanitizeProposedStudentPayload(dirty);
    expect(Object.keys(clean).sort()).toEqual([...ALLOWED_STUDENT_CHANGE_KEYS].sort());
    expect((clean as unknown as Record<string, unknown>).extraEvilField).toBeUndefined();
    expect(clean.nameBn).toBe('নতুন নাম');
    expect(clean.guardianPhone).toBe('01811111111');
    expect(clean.submittedDocIds).toEqual(['doc-a', 'doc-b']);
    expect(clean.siblingGroupId).toBe('');
    expect(clean.siblingFeeRole).toBe('auto');
    for (const val of Object.values(clean)) {
      expect(val).not.toBeUndefined();
    }
  });

  test('diffStudentFormChanges detects only modified fields and records beforeSnapshot', () => {
    const stu = makeStudent();
    const proposed = makePayload({
      guardianPhone: '01999999999',
      address: 'চট্টগ্রাম',
      classRoll: 7,
    });
    const res = diffStudentFormChanges(stu, proposed);
    expect(res.changedFields).toEqual(['classRoll', 'guardianPhone', 'address']);
    expect(res.beforeSnapshot).toEqual({
      classRoll: 5,
      guardianPhone: '01700000000',
      address: 'ঢাকা',
    });
  });

  test('diffStudentFormChanges returns empty changedFields for no-op edit', () => {
    const stu = makeStudent();
    const proposed = makePayload({ nameBn: '  আব্দুল্লাহ আল মামুন  ' });
    const res = diffStudentFormChanges(stu, proposed);
    expect(res.changedFields).toEqual([]);
    expect(res.beforeSnapshot).toEqual({});
  });

  test('diffStudentFormChanges handles add requests with empty beforeSnapshot', () => {
    const proposed = makePayload({
      admissionNo: '',
      nameBn: 'নতুন শিক্ষার্থী',
      guardianName: 'মো. রহমান',
      submittedDocIds: [],
    });
    const res = diffStudentFormChanges(null, proposed);
    expect(res.beforeSnapshot).toEqual({});
    expect(res.changedFields).toContain('nameBn');
    expect(res.changedFields).toContain('guardianName');
    expect(res.changedFields).not.toContain('admissionNo');
    expect(res.changedFields).not.toContain('submittedDocIds');
  });
});
