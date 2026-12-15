import { describe, expect, test } from 'bun:test';
import { normalizeSearchText, searchWorkspace, tabFromHash } from '../src/lib/globalSearch';
import type { AcademicClass, NoticeEntry, RoutineEntry, StudentAdmission } from '../src/types/madrasa';

const classes = [{ id: 'c5', nameBn: 'পঞ্চম শ্রেণি', nameEn: 'Class Five', level: 'primary', order: 5, targetSeats: 40, updatedAt: null }] as AcademicClass[];
const students = [{
  id: 's1', admissionNo: 'A-101', classRoll: 3, nameBn: 'আরিফুল ইসলাম', nameEn: 'Ariful Islam',
  classId: 'c5', section: 'A', guardianName: 'গোপন অভিভাবক', guardianPhone: '01700000000',
  address: 'গোপন ঠিকানা', birthRegNo: 'SECRET123', admissionDate: '2026-01-01',
  submittedDocIds: [], docStatus: 'complete', notes: '', createdBy: 'admin', createdAt: null, updatedAt: null,
}] as StudentAdmission[];
const routines = [{
  id: 'r1', dayOfWeek: 'sun', periodOrder: 1, startTime: '09:00', endTime: '09:45', classId: 'c5',
  subjectBn: 'কুরআন', subjectEn: 'Quran', teacherName: 'মাওলানা রহিম', teacherEmail: 'secret@example.com',
  room: '২০১', updatedBy: 'admin', updatedAt: null,
}] as RoutineEntry[];
const notices = [{
  id: 'n1', titleBn: 'শীতকালীন ছুটি', titleEn: 'Winter holiday', bodyBn: 'ছুটির নোটিশ', audience: 'all',
  dateKey: '2026-12-15', isPinned: true, postedBy: 'admin', createdAt: null, updatedAt: null,
}] as NoticeEntry[];

const base = { students, classes, routines, notices, lang: 'bn' as const };

describe('global search', () => {
  test('finds student by Bengali name and Bengali-digit roll', () => {
    expect(searchWorkspace('আরিফুল', { ...base, allowedTabs: ['students'] })[0]?.kind).toBe('student');
    expect(searchWorkspace('৩', { ...base, allowedTabs: ['students'] })).toHaveLength(0); // minimum 2 chars
    expect(searchWorkspace('রোল ৩', { ...base, allowedTabs: ['students'] })).toHaveLength(0);
    expect(searchWorkspace('A-101', { ...base, allowedTabs: ['students'] })[0]?.title).toContain('আরিফুল');
  });

  test('does not match or reveal sensitive guardian fields', () => {
    const data = { ...base, allowedTabs: ['students', 'routine', 'holidays', 'classes'] as const };
    expect(searchWorkspace('01700000000', { ...data, allowedTabs: [...data.allowedTabs] })).toHaveLength(0);
    expect(searchWorkspace('SECRET123', { ...data, allowedTabs: [...data.allowedTabs] })).toHaveLength(0);
    expect(searchWorkspace('secret@example.com', { ...data, allowedTabs: [...data.allowedTabs] })).toHaveLength(0);
  });

  test('respects allowed tabs for viewer and guardian', () => {
    expect(searchWorkspace('আরিফুল', { ...base, students: [], allowedTabs: ['overview', 'routine', 'holidays'] })).toHaveLength(0);
    expect(searchWorkspace('আরিফুল', { ...base, allowedTabs: ['overview', 'fees', 'results', 'routine', 'holidays'] })[0]?.tab).toBe('overview');
    expect(searchWorkspace('কুরআন', { ...base, allowedTabs: ['overview', 'routine', 'holidays'] })[0]?.kind).toBe('routine');
    expect(searchWorkspace('ছুটি', { ...base, allowedTabs: ['overview', 'routine', 'holidays'] })[0]?.kind).toBe('notice');
  });

  test('normalizes digits and parses hash routes', () => {
    expect(normalizeSearchText(' রোল ১২৩ ')).toBe('রোল 123');
    expect(tabFromHash('#/students')).toBe('students');
    expect(tabFromHash('#/unknown')).toBeNull();
  });
});
