import { describe, expect, test } from 'bun:test';
import {
  formatMonthHeading,
  getMonthRange,
  overlapsDateRange,
  partitionHolidaysByScope,
} from '../src/lib/holidayFilters';
import type { HolidayEntry } from '../src/types/madrasa';

const makeHoliday = (
  id: string,
  titleBn: string,
  startDate: string,
  endDate: string,
  category: HolidayEntry['category'] = 'govt'
): HolidayEntry => ({
  id,
  titleBn,
  titleEn: id,
  startDate,
  endDate,
  category,
  source: 'govt',
  notes: '',
  isVerified: true,
});

describe('holidayFilters', () => {
  const sampleHolidays: HolidayEntry[] = [
    makeHoliday('prev-month', 'আগের মাসের ছুটি', '2026-04-14', '2026-04-14', 'govt'),
    makeHoliday('ended-may', 'মে দিবসের ছুটি', '2026-05-01', '2026-05-01', 'govt'),
    makeHoliday('ongoing-may', 'চলমান পরীক্ষা ছুটি', '2026-05-08', '2026-05-12', 'exam'),
    makeHoliday('upcoming-may', 'ঈদের ছুটি', '2026-05-26', '2026-05-28', 'islamic'),
    makeHoliday('cross-month', 'মাস জুড়ে ছুটি', '2026-05-30', '2026-06-03', 'madrasa'),
    makeHoliday('future-month', 'আগামী মাসের ছুটি', '2026-07-10', '2026-07-10', 'govt'),
  ];

  test('getMonthRange handles leap and non-leap months accurately', () => {
    expect(getMonthRange('2026-02-15')).toEqual({
      monthPrefix: '2026-02',
      monthStart: '2026-02-01',
      monthEnd: '2026-02-28',
    });
    expect(getMonthRange('2028-02-10')).toEqual({
      monthPrefix: '2028-02',
      monthStart: '2028-02-01',
      monthEnd: '2028-02-29',
    });
    expect(getMonthRange('2026-05-10')).toEqual({
      monthPrefix: '2026-05',
      monthStart: '2026-05-01',
      monthEnd: '2026-05-31',
    });
  });

  test('overlapsDateRange matches single-day and boundary-crossing ranges', () => {
    expect(
      overlapsDateRange({ startDate: '2026-04-29', endDate: '2026-05-02' }, '2026-05-01', '2026-05-31')
    ).toBe(true);
    expect(
      overlapsDateRange({ startDate: '2026-05-31', endDate: '2026-06-02' }, '2026-05-01', '2026-05-31')
    ).toBe(true);
    expect(
      overlapsDateRange({ startDate: '2026-04-30', endDate: '2026-04-30' }, '2026-05-01', '2026-05-31')
    ).toBe(false);
    expect(
      overlapsDateRange({ startDate: '2026-06-01', endDate: '2026-06-01' }, '2026-05-01', '2026-05-31')
    ).toBe(false);
  });

  test('current_month separates active vs ended holidays and excludes other months', () => {
    const result = partitionHolidaysByScope(sampleHolidays, {
      todayKey: '2026-05-10',
      timeScope: 'current_month',
      categoryFilter: 'all',
    });

    expect(result.monthPrefix).toBe('2026-05');
    expect(result.activeHolidays.map((h) => h.id)).toEqual([
      'ongoing-may',
      'upcoming-may',
      'cross-month',
    ]);
    expect(result.pastInCurrentMonth.map((h) => h.id)).toEqual(['ended-may']);
    expect(result.currentMonthTotal).toBe(4);
    expect(result.upcomingTotal).toBe(4);
    expect(result.totalInCategory).toBe(6);
  });

  test('upcoming excludes all ended holidays across the year', () => {
    const result = partitionHolidaysByScope(sampleHolidays, {
      todayKey: '2026-05-10',
      timeScope: 'upcoming',
      categoryFilter: 'all',
    });

    expect(result.activeHolidays.map((h) => h.id)).toEqual([
      'ongoing-may',
      'upcoming-may',
      'cross-month',
      'future-month',
    ]);
    expect(result.pastInCurrentMonth).toEqual([]);
  });

  test('all_year sorts upcoming first then ended holidays', () => {
    const result = partitionHolidaysByScope(sampleHolidays, {
      todayKey: '2026-05-10',
      timeScope: 'all_year',
      categoryFilter: 'all',
    });

    expect(result.activeHolidays.map((h) => h.id)).toEqual([
      'ongoing-may',
      'upcoming-may',
      'cross-month',
      'future-month',
      'prev-month',
      'ended-may',
    ]);
  });

  test('categoryFilter restricts all counts and rows', () => {
    const result = partitionHolidaysByScope(sampleHolidays, {
      todayKey: '2026-05-10',
      timeScope: 'current_month',
      categoryFilter: 'govt',
    });

    expect(result.activeHolidays).toEqual([]);
    expect(result.pastInCurrentMonth.map((h) => h.id)).toEqual(['ended-may']);
    expect(result.currentMonthTotal).toBe(1);
    expect(result.upcomingTotal).toBe(1);
    expect(result.totalInCategory).toBe(3);
  });

  test('formatMonthHeading formats Bengali and English headings', () => {
    expect(formatMonthHeading('2026-05-10', 'bn')).toBe('মে ২০২৬');
    expect(formatMonthHeading('2026-05-10', 'en')).toBe('May 2026');
    expect(formatMonthHeading('2026-12-01', 'bn')).toBe('ডিসেম্বর ২০২৬');
  });
});
