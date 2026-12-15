import { describe, expect, test } from 'bun:test';
import {
  buildGuardianAccessDocs,
  filterAccessStudentsByName,
  guardianAccessId,
  normalizeGuardianPhone,
  normalizeRoll,
} from '../src/lib/guardianAccess';

describe('guardian mobile+roll access', () => {
  test('normalizes Bangladeshi mobiles and Bengali digits', () => {
    expect(normalizeGuardianPhone('+8801712345678')).toBe('01712345678');
    expect(normalizeGuardianPhone('০১৭১২৩৪৫৬৭৮')).toBe('01712345678');
    expect(normalizeGuardianPhone('1712345678')).toBe('01712345678');
    expect(normalizeGuardianPhone('12345')).toBe('');
    expect(normalizeRoll('৫')).toBe(5);
    expect(normalizeRoll('0')).toBe(0);
  });

  test('both guardian mobiles produce access docs without plaintext phone', async () => {
    const docs = await buildGuardianAccessDocs([
      {
        id: 'student-1', nameBn: 'আলী', nameEn: 'Ali', classId: 'class-5',
        classRoll: 5, guardianPhone: '01712345678', guardianPhone2: '+8801812345678',
      },
      {
        id: 'student-2', nameBn: 'বিলাল', nameEn: 'Bilal', classId: 'class-6',
        classRoll: 5, guardianPhone: '01712345678', guardianPhone2: '',
      },
      {
        id: 'student-3', nameBn: 'আর্কাইভ', nameEn: 'Archived', classId: 'class-5',
        classRoll: 5, guardianPhone: '01712345678', enrollmentStatus: 'archived',
      },
    ]);
    const first = docs.get(await guardianAccessId('01712345678', 5));
    const second = docs.get(await guardianAccessId('01812345678', 5));
    expect(first?.studentIds).toEqual(['student-1', 'student-2']);
    expect(second?.studentIds).toEqual(['student-1']);
    expect(JSON.stringify([...docs.values()])).not.toContain('01712345678');
  });

  test('optional name filters linked students', async () => {
    const docs = await buildGuardianAccessDocs([
      { id: 'student-1', nameBn: 'আলী হাসান', nameEn: 'Ali Hasan', classId: 'c1', classRoll: 5, guardianPhone: '01712345678' },
      { id: 'student-2', nameBn: 'বিলাল', nameEn: 'Bilal', classId: 'c2', classRoll: 5, guardianPhone: '01712345678' },
    ]);
    const students = [...docs.values()][0].students;
    expect(filterAccessStudentsByName(students, '').length).toBe(2);
    expect(filterAccessStudentsByName(students, 'আলী').map((s) => s.studentId)).toEqual(['student-1']);
    expect(filterAccessStudentsByName(students, 'nobody')).toEqual([]);
  });
});
