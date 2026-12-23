import { describe, expect, test } from 'bun:test';
import { isSearchableQuery, normalizeSearchText, searchWorkspace, tabFromHash } from '../src/lib/globalSearch';
import type { AcademicClass, NoticeEntry, RoutineEntry, StudentAdmission } from '../src/types/madrasa';

const classes = [{ id: 'c5', nameBn: 'পঞ্চম শ্রেণি', nameEn: 'Class Five', level: 'primary', order: 5, targetSeats: 40, updatedAt: null }] as AcademicClass[];
const mkStudent = (id: string, roll: number, nameBn: string, admissionNo: string) => ({
  id, admissionNo, classRoll: roll, nameBn, nameEn: '',
  classId: 'c5', section: 'A', guardianName: 'গোপন অভিভাবক', guardianPhone: '01700000000',
  address: 'গোপন ঠিকানা', birthRegNo: 'SECRET123', admissionDate: '2026-01-01',
  submittedDocIds: [], docStatus: 'complete', notes: '', createdBy: 'admin', createdAt: null, updatedAt: null,
}) as StudentAdmission;
const students = [
  mkStudent('s1', 3, 'আরিফুল ইসলাম', 'A-101'),
  mkStudent('s5', 5, 'রফিকুল ইসলাম', 'A-105'),
  mkStudent('s15', 15, 'শফিকুল ইসলাম', 'A-115'),
];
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
  test('finds student by Bengali name and admission number', () => {
    expect(searchWorkspace('আরিফুল', { ...base, allowedTabs: ['students'] })[0]?.kind).toBe('student');
    expect(searchWorkspace('A-101', { ...base, allowedTabs: ['students'] })[0]?.title).toContain('আরিফুল');
  });

  test('single-digit roll (1-9) is searchable in Bengali and Latin digits, exact only', () => {
    const byBn = searchWorkspace('৫', { ...base, allowedTabs: ['students', 'routine', 'holidays'] });
    expect(byBn.map((r) => r.id)).toEqual(['student:s5']); // রোল ১৫ আসবে না
    expect(searchWorkspace('5', { ...base, allowedTabs: ['students'] }).map((r) => r.id)).toEqual(['student:s5']);
    expect(searchWorkspace('৩', { ...base, allowedTabs: ['students'] }).map((r) => r.id)).toEqual(['student:s1']);
    expect(isSearchableQuery('৫')).toBe(true);
    expect(isSearchableQuery('5')).toBe(true);
    expect(isSearchableQuery('ক')).toBe(false);
    expect(searchWorkspace('ক', { ...base, allowedTabs: ['students'] })).toHaveLength(0);
  });

  test('"রোল ৫" / "রোল৫" / "roll 5" matches the exact roll', () => {
    for (const q of ['রোল ৫', 'রোল৫', 'roll 5', 'রোল ১৫']) {
      const expected = q.includes('১৫') ? ['student:s15'] : ['student:s5'];
      expect(searchWorkspace(q, { ...base, allowedTabs: ['students', 'routine', 'holidays'] }).map((r) => r.id)).toEqual(expected);
    }
    // নামের সাথে রোল মিলিয়ে খোঁজা
    expect(searchWorkspace('রফিকুল রোল ৫', { ...base, allowedTabs: ['students'] }).map((r) => r.id)).toEqual(['student:s5']);
    expect(searchWorkspace('রফিকুল রোল ৩', { ...base, allowedTabs: ['students'] })).toHaveLength(0);
  });

  test('routine duplicates are limited so notices and students are not pushed out', () => {
    // একই শ্রেণিতে একই বিষয়+শিক্ষক ২০ দিন/পিরিয়ডে, সাথে মিলতি নোটিশ ও ছাত্র।
    const manyRoutines = Array.from({ length: 20 }, (_, i) => ({
      id: `rd${i}`, dayOfWeek: 'sat', periodOrder: (i % 8) + 1, startTime: '09:00', endTime: '09:45',
      classId: 'c5', subjectBn: 'কুরআন', subjectEn: 'Quran', teacherName: 'মাওলানা রহিম',
      teacherEmail: '', room: '', updatedBy: 'admin', updatedAt: null,
    })) as RoutineEntry[];
    const quranNotice = [{
      id: 'nq', titleBn: 'কুরআন প্রতিযোগিতা', titleEn: '', bodyBn: 'কুরআন তিলাওয়াত', audience: 'all',
      dateKey: '2026-12-15', isPinned: false, postedBy: 'admin', createdAt: null, updatedAt: null,
    }] as NoticeEntry[];
    const quranStudent = [mkStudent('sq', 7, 'কুরআন হাফেজ', 'A-107')];
    const results = searchWorkspace('কুরআন', {
      students: quranStudent, classes, routines: manyRoutines, notices: quranNotice,
      allowedTabs: ['students', 'routine', 'holidays', 'classes'], lang: 'bn',
    });
    expect(results.filter((r) => r.kind === 'routine')).toHaveLength(1);
    expect(results.some((r) => r.kind === 'notice')).toBe(true);
    expect(results.some((r) => r.kind === 'student')).toBe(true);
  });

  test('many distinct routine matches still leave room for a notice', () => {
    const distinctRoutines = Array.from({ length: 20 }, (_, i) => ({
      id: `rx${i}`, dayOfWeek: 'sat', periodOrder: (i % 8) + 1, startTime: '09:00', endTime: '09:45',
      classId: 'c5', subjectBn: `কুরআন পাঠ ${i}`, subjectEn: 'Quran', teacherName: `শিক্ষক ${i}`,
      teacherEmail: '', room: '', updatedBy: 'admin', updatedAt: null,
    })) as RoutineEntry[];
    const quranNotice = [{
      id: 'nq', titleBn: 'কুরআন প্রতিযোগিতা', titleEn: '', bodyBn: 'কুরআন', audience: 'all',
      dateKey: '2026-12-15', isPinned: false, postedBy: 'admin', createdAt: null, updatedAt: null,
    }] as NoticeEntry[];
    const results = searchWorkspace('কুরআন', {
      students: [], classes, routines: distinctRoutines, notices: quranNotice,
      allowedTabs: ['routine', 'holidays'], lang: 'bn',
    });
    expect(results.length).toBeLessThanOrEqual(12);
    expect(results.filter((r) => r.kind === 'routine').length).toBeLessThanOrEqual(5);
    expect(results.some((r) => r.kind === 'notice')).toBe(true);
  });

  test('does not match or reveal sensitive guardian fields by default', () => {
    const data = { ...base, allowedTabs: ['students', 'routine', 'holidays', 'classes'] as const };
    expect(searchWorkspace('01700000000', { ...data, allowedTabs: [...data.allowedTabs] })).toHaveLength(0);
    expect(searchWorkspace('SECRET123', { ...data, allowedTabs: [...data.allowedTabs] })).toHaveLength(0);
    expect(searchWorkspace('secret@example.com', { ...data, allowedTabs: [...data.allowedTabs] })).toHaveLength(0);
  });

  test('office-scoped global search finds students by guardian mobile number', () => {
    const phoneStudents = [
      { ...mkStudent('s1', 3, 'আরিফুল ইসলাম', 'A-101'), guardianPhone: '01712345678' },
      { ...mkStudent('s2', 8, 'নাজমুল হাসান', 'A-102'), guardianPhone: '01899887766', guardianPhone2: '+8801712345678' },
    ];
    const officeData = {
      ...base,
      students: phoneStudents,
      allowedTabs: ['students', 'overview'] as ['students', 'overview'],
      allowGuardianPhoneSearch: true,
    };
    expect(searchWorkspace('01712345678', officeData).map((r) => r.id)).toEqual(['student:s1', 'student:s2']);
    expect(searchWorkspace('০১৭১২৩৪৫৬৭৮', officeData).map((r) => r.id)).toEqual(['student:s1', 'student:s2']);
    expect(searchWorkspace('+8801899887766', officeData).map((r) => r.id)).toEqual(['student:s2']);
    expect(searchWorkspace('12345678', officeData).map((r) => r.id)).toEqual(['student:s1', 'student:s2']);
    // Still does not expose birthRegNo or teacher email
    expect(searchWorkspace('SECRET123', officeData)).toHaveLength(0);
    expect(searchWorkspace('secret@example.com', officeData)).toHaveLength(0);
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
