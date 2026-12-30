// এই ফাইলটি সরকারি ও মাদ্রাসা ছুটিগুলোকে চলতি মাস, আসন্ন, পূর্ণ বছর এবং শেষ হওয়া ছুটিতে নিখুঁতভাবে ভাগ করে।
import type { HolidayCategory, HolidayEntry } from '../types/madrasa';

export type HolidayTimeScope = 'current_month' | 'upcoming' | 'all_year';

export interface PartitionedHolidays {
  monthPrefix: string;
  /** Primary rows to display immediately in the selected scope. */
  activeHolidays: HolidayEntry[];
  /** Holidays inside the current month that have already ended before today. */
  pastInCurrentMonth: HolidayEntry[];
  /** Total count of holidays matching the category filter across the whole year. */
  totalInCategory: number;
  /** Count of holidays overlapping the current month (active + ended). */
  currentMonthTotal: number;
  /** Count of holidays ending today or later across the year. */
  upcomingTotal: number;
}

export function getMonthRange(todayKey: string): {
  monthPrefix: string;
  monthStart: string;
  monthEnd: string;
} {
  const clean = /^\d{4}-\d{2}-\d{2}$/.test(todayKey) ? todayKey : '2026-01-01';
  const [yStr, mStr] = clean.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthPrefix = `${yStr}-${mStr}`;
  return {
    monthPrefix,
    monthStart: `${monthPrefix}-01`,
    monthEnd: `${monthPrefix}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function overlapsDateRange(
  h: Pick<HolidayEntry, 'startDate' | 'endDate'>,
  rangeStart: string,
  rangeEnd: string
): boolean {
  const end = h.endDate || h.startDate;
  return h.startDate <= rangeEnd && end >= rangeStart;
}

export function partitionHolidaysByScope(
  holidays: HolidayEntry[],
  options: {
    todayKey: string;
    timeScope: HolidayTimeScope;
    categoryFilter: HolidayCategory | 'all';
  }
): PartitionedHolidays {
  const { todayKey, timeScope, categoryFilter } = options;
  const { monthPrefix, monthStart, monthEnd } = getMonthRange(todayKey);

  const byCategory = holidays.filter(
    (h) => categoryFilter === 'all' || h.category === categoryFilter
  );

  const sortUpcomingFirst = (a: HolidayEntry, b: HolidayEntry) => {
    const aPast = (a.endDate || a.startDate) < todayKey ? 1 : 0;
    const bPast = (b.endDate || b.startDate) < todayKey ? 1 : 0;
    if (aPast !== bPast) return aPast - bPast;
    return a.startDate.localeCompare(b.startDate);
  };

  const monthRows = byCategory
    .filter((h) => overlapsDateRange(h, monthStart, monthEnd))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  const upcomingRows = byCategory
    .filter((h) => (h.endDate || h.startDate) >= todayKey)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  if (timeScope === 'current_month') {
    const activeHolidays = monthRows.filter((h) => (h.endDate || h.startDate) >= todayKey);
    const pastInCurrentMonth = monthRows.filter((h) => (h.endDate || h.startDate) < todayKey);
    return {
      monthPrefix,
      activeHolidays,
      pastInCurrentMonth,
      totalInCategory: byCategory.length,
      currentMonthTotal: monthRows.length,
      upcomingTotal: upcomingRows.length,
    };
  }

  if (timeScope === 'upcoming') {
    return {
      monthPrefix,
      activeHolidays: upcomingRows,
      pastInCurrentMonth: [],
      totalInCategory: byCategory.length,
      currentMonthTotal: monthRows.length,
      upcomingTotal: upcomingRows.length,
    };
  }

  return {
    monthPrefix,
    activeHolidays: [...byCategory].sort(sortUpcomingFirst),
    pastInCurrentMonth: [],
    totalInCategory: byCategory.length,
    currentMonthTotal: monthRows.length,
    upcomingTotal: upcomingRows.length,
  };
}

const MONTH_LABEL_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const MONTH_LABEL_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatMonthHeading(todayKey: string, lang: 'bn' | 'en'): string {
  const clean = /^\d{4}-\d{2}-\d{2}$/.test(todayKey) ? todayKey : '2026-01-01';
  const [yStr, mStr] = clean.split('-');
  const mIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
  if (lang === 'bn') {
    const bnYear = yStr.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
    return `${MONTH_LABEL_BN[mIdx]} ${bnYear}`;
  }
  return `${MONTH_LABEL_EN[mIdx]} ${yStr}`;
}
