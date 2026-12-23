import { describe, expect, test } from 'bun:test';
import {
  MAX_GUARDIAN_ACCESS_STUDENTS,
  buildGuardianAccessDocs,
  extractGuardianPhones,
  filterAccessStudentsByName,
  filterAccessStudentsByRoll,
  guardianAccessId,
  guardianPhoneAccessId,
  normalizeGuardianPhone,
  normalizeRoll,
} from '../src/lib/guardianAccess';

describe('guardian mobile-only access', () => {
  test('normalizes Bangladeshi mobiles and Bengali digits', () => {
    expect(normalizeGuardianPhone('+8801712345678')).toBe('01712345678');
    expect(normalizeGuardianPhone('008801712345678')).toBe('01712345678');
    expect(normalizeGuardianPhone('০১৭১২৩৪৫৬৭৮')).toBe('01712345678');
    expect(normalizeGuardianPhone('1712345678')).toBe('01712345678');
    expect(normalizeGuardianPhone('12345')).toBe('');
    expect(extractGuardianPhones('01712345678 / ০১৮১২৩৪৫৬৭৮')).toEqual([
      '01712345678',
      '01812345678',
    ]);
    expect(normalizeRoll('৫')).toBe(5);
    expect(normalizeRoll('0')).toBe(0);
  });

  test('phone-only doc groups all active siblings across classes & rolls without plaintext phone', async () => {
    const docs = await buildGuardianAccessDocs([
      {
        id: 'student-1', nameBn: 'আলী', nameEn: 'Ali', classId: 'class-5',
        classRoll: 5, guardianPhone: '01712345678', guardianPhone2: '+8801812345678',
      },
      {
        id: 'student-2', nameBn: 'বিলাল', nameEn: 'Bilal', classId: 'class-6',
        classRoll: 12, guardianPhone: '০১৭১২৩৪৫৬৭৮', guardianPhone2: '',
      },
      {
        id: 'student-no-roll', nameBn: 'ওমর', nameEn: 'Omar', classId: 'class-1',
        guardianPhone: '01712345678',
      },
      {
        id: 'student-archived', nameBn: 'আর্কাইভ', nameEn: 'Archived', classId: 'class-5',
        classRoll: 5, guardianPhone: '01712345678', enrollmentStatus: 'archived',
      },
    ]);
    const phoneOnlyId = await guardianPhoneAccessId('01712345678');
    expect(phoneOnlyId).toMatch(/^[a-f0-9]{64}$/);
    const phoneOnlyDoc = docs.get(phoneOnlyId);
    expect(phoneOnlyDoc?.studentIds).toEqual(['student-1', 'student-2', 'student-no-roll']);

    const secondaryPhoneDoc = docs.get(await guardianPhoneAccessId('01812345678'));
    expect(secondaryPhoneDoc?.studentIds).toEqual(['student-1']);

    // Legacy mobile+roll docs still built for students with roll > 0
    const legacy1 = docs.get(await guardianAccessId('01712345678', 5));
    const legacy2 = docs.get(await guardianAccessId('01812345678', 5));
    expect(legacy1?.studentIds).toEqual(['student-1']);
    expect(legacy2?.studentIds).toEqual(['student-1']);
    expect(await guardianAccessId('01712345678', 5)).not.toBe(phoneOnlyId);

    // Never store plaintext phone in any doc payload
    expect(JSON.stringify([...docs.values()])).not.toContain('01712345678');
    expect(JSON.stringify([...docs.values()])).not.toContain('01812345678');
  });

  test('omits oversized buckets (> 30) so Firestore rules never reject sync', async () => {
    const oversized = Array.from({ length: MAX_GUARDIAN_ACCESS_STUDENTS + 1 }, (_, i) => ({
      id: `s-${i}`,
      nameBn: `শিক্ষার্থী ${i}`,
      classId: 'c1',
      classRoll: i + 1,
      guardianPhone: '01799999999',
    }));
    const docs = await buildGuardianAccessDocs(oversized);
    expect(docs.has(await guardianPhoneAccessId('01799999999'))).toBe(false);
    // Individual legacy phone+roll docs still stay valid (size 1)
    expect(docs.has(await guardianAccessId('01799999999', 1))).toBe(true);
  });

  test('optional roll and name filters narrow linked siblings', async () => {
    const docs = await buildGuardianAccessDocs([
      { id: 'student-1', nameBn: 'আলী হাসান', nameEn: 'Ali Hasan', classId: 'c1', classRoll: 5, guardianPhone: '01712345678' },
      { id: 'student-2', nameBn: 'বিলাল', nameEn: 'Bilal', classId: 'c2', classRoll: 12, guardianPhone: '01712345678' },
    ]);
    const students = docs.get(await guardianPhoneAccessId('01712345678'))?.students || [];
    expect(filterAccessStudentsByRoll(students, '').length).toBe(2);
    expect(filterAccessStudentsByRoll(students, '১২').map((s) => s.studentId)).toEqual(['student-2']);
    expect(filterAccessStudentsByRoll(students, '99')).toEqual([]);
    expect(filterAccessStudentsByName(students, '').length).toBe(2);
    expect(filterAccessStudentsByName(students, 'আলী').map((s) => s.studentId)).toEqual(['student-1']);
    expect(filterAccessStudentsByName(students, 'nobody')).toEqual([]);
  });

  test('links a student with slash-separated numbers to both phone-only access docs', async () => {
    const docs = await buildGuardianAccessDocs([
      {
        id: 'student-multi',
        nameBn: 'রাফি',
        nameEn: 'Rafi',
        classId: 'c3',
        classRoll: 4,
        guardianPhone: '01712345678 / ০১৮১২৩৪৫৬৭৮',
      },
    ]);
    const doc1 = docs.get(await guardianPhoneAccessId('01712345678'));
    const doc2 = docs.get(await guardianPhoneAccessId('01812345678'));
    expect(doc1?.studentIds).toEqual(['student-multi']);
    expect(doc2?.studentIds).toEqual(['student-multi']);
  });
});
