import { describe, expect, test } from 'bun:test';
import { buildRoutineConflictMap, findRoutineConflictsForEntry } from '../src/lib/i18n';
import type { RoutineEntry } from '../src/types/madrasa';

const mk = (partial: Partial<RoutineEntry>): RoutineEntry =>
  ({
    id: 'r1',
    dayOfWeek: 'sat',
    periodOrder: 1,
    startTime: '09:00',
    endTime: '09:45',
    classId: 'class-6',
    subjectBn: 'গণিত',
    subjectEn: 'Math',
    teacherName: 'শিক্ষক ক',
    teacherEmail: '',
    room: '',
    updatedBy: 'admin',
    updatedAt: null,
    ...partial,
  }) as RoutineEntry;

describe('routine conflicts', () => {
  test('same class + day + period with two subjects is a class conflict', () => {
    const existing = [mk({ id: 'a', subjectBn: 'বাংলা', teacherName: 'শিক্ষক খ' })];
    const conflicts = findRoutineConflictsForEntry(
      {
        id: null,
        dayOfWeek: 'sat',
        periodOrder: 1,
        startTime: '09:00',
        endTime: '09:45',
        classId: 'class-6',
        teacherName: 'শিক্ষক গ',
        room: '',
        subjectBn: 'গণিত',
      },
      existing
    );
    expect(conflicts.map((c) => c.type)).toEqual(['class']);
    expect(conflicts[0]?.otherSubjectBn).toBe('বাংলা');
  });

  test('different period or different class is not a class conflict', () => {
    const existing = [mk({ id: 'a', subjectBn: 'বাংলা', teacherName: 'শিক্ষক খ' })];
    const base = {
      id: null,
      dayOfWeek: 'sat' as const,
      startTime: '09:45',
      endTime: '10:30',
      teacherName: 'শিক্ষক গ',
      room: '',
      subjectBn: 'গণিত',
    };
    expect(
      findRoutineConflictsForEntry({ ...base, periodOrder: 2, classId: 'class-6' }, existing)
    ).toHaveLength(0);
    expect(
      findRoutineConflictsForEntry(
        { ...base, periodOrder: 1, startTime: '09:00', endTime: '09:45', classId: 'class-7' },
        existing
      )
    ).toHaveLength(0);
  });

  test('editing an entry does not conflict with itself', () => {
    const entry = mk({ id: 'a' });
    expect(findRoutineConflictsForEntry(entry, [entry])).toHaveLength(0);
  });

  test('blank room never creates a room conflict', () => {
    const existing = [mk({ id: 'a', classId: 'class-7', teacherName: 'শিক্ষক খ', room: '' })];
    const conflicts = findRoutineConflictsForEntry(
      {
        id: null,
        dayOfWeek: 'sat',
        periodOrder: 1,
        startTime: '09:00',
        endTime: '09:45',
        classId: 'class-6',
        teacherName: 'শিক্ষক গ',
        room: '',
        subjectBn: 'গণিত',
      },
      existing
    );
    expect(conflicts).toHaveLength(0);
  });

  test('conflict map flags both entries of a same-period pair', () => {
    const map = buildRoutineConflictMap([
      mk({ id: 'a', subjectBn: 'বাংলা', teacherName: 'শিক্ষক খ' }),
      mk({ id: 'b', subjectBn: 'গণিত', teacherName: 'শিক্ষক গ' }),
      mk({ id: 'c', periodOrder: 2, startTime: '09:45', endTime: '10:30', teacherName: 'শিক্ষক ঘ' }),
    ]);
    expect(map.get('a')?.some((c) => c.type === 'class')).toBe(true);
    expect(map.get('b')?.some((c) => c.type === 'class')).toBe(true);
    expect(map.has('c')).toBe(false);
  });
});
