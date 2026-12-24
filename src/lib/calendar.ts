import { formatNumber } from './i18n';

export interface DualCalendarSnapshot {
  dateKey: string; // YYYY-MM-DD (24h local calendar standard)
  time24: string; // HH:mm
  time24WithSeconds: string; // HH:mm:ss
  gregorian: {
    day: number;
    monthIndex: number;
    monthBn: string;
    monthEn: string;
    year: number;
    weekdayBn: string;
    weekdayEn: string;
    fullBn: string;
    fullEn: string;
  };
  hijri: {
    day: number;
    dayAr: string;
    monthIndex: number; // 0-11
    monthBn: string;
    monthAr: string;
    monthEn: string;
    year: number;
    yearAr: string;
    weekdayArBn: string;
    weekdayArScript: string;
    fullBn: string;
    fullEn: string;
    fullArScript: string;
  };
}

const AR_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

function toArabicIndicDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => AR_INDIC_DIGITS[Number(d)] ?? d);
}

const GREGORIAN_MONTHS_BN = [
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

const GREGORIAN_MONTHS_EN = [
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

const WEEKDAYS_BN = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];

const WEEKDAYS_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const WEEKDAYS_AR_BN = [
  'ইয়াওমুল আহাদ',
  'ইয়াওমুল ইসনাইন',
  'ইয়াওমুস সুলাসা',
  'ইয়াওমুল আরবিআ',
  'ইয়াওমুল খামিস',
  'ইয়াওমুল জুমুআহ',
  'ইয়াওমুস সাবত',
];

const WEEKDAYS_AR_SCRIPT = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

const HIJRI_MONTHS = [
  { bn: 'মুহাররম', en: 'Muharram', ar: 'محرم' },
  { bn: 'সফর', en: 'Safar', ar: 'صفر' },
  { bn: 'রবিউল আউয়াল', en: "Rabi' al-Awwal", ar: 'ربيع الأول' },
  { bn: 'রবিউস সানি', en: "Rabi' al-Thani", ar: 'ربيع الآخر' },
  { bn: 'জমাদিউল আউয়াল', en: 'Jumada al-Awwal', ar: 'جمادى الأولى' },
  { bn: 'জমাদিউস সানি', en: 'Jumada al-Thani', ar: 'جمادى الآخرة' },
  { bn: 'রজব', en: 'Rajab', ar: 'رجب' },
  { bn: 'শাবান', en: "Sha'ban", ar: 'شعبان' },
  { bn: 'রমজান', en: 'Ramadan', ar: 'رمضان' },
  { bn: 'শাওয়াল', en: 'Shawwal', ar: 'شوال' },
  { bn: 'জিলকদ', en: "Dhu al-Qi'dah", ar: 'ذو القعدة' },
  { bn: 'জিলহজ', en: 'Dhu al-Hijjah', ar: 'ذو الحجة' },
];

export function format24HourTime(date: Date): { hm: string; hms: string } {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return { hm: `${hh}:${mm}`, hms: `${hh}:${mm}:${ss}` };
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayLocalDateKey(date: Date = new Date()): string {
  return toLocalDateKey(date);
}

/**
 * Safely converts live Firestore Timestamps, serialized cache/backup
 * `{ seconds, nanoseconds }` / `{ _seconds }`, Date instances, epoch numbers,
 * or ISO strings into epoch milliseconds (0 when absent/invalid).
 */
export function timestampToMillis(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const obj = value as {
    toMillis?: () => number;
    toDate?: () => Date;
    seconds?: number;
    _seconds?: number;
    nanoseconds?: number;
    _nanoseconds?: number;
  };
  if (typeof obj.toMillis === 'function') {
    const ms = obj.toMillis();
    if (Number.isFinite(ms)) return ms;
  }
  if (typeof obj.toDate === 'function') {
    const d = obj.toDate();
    const ms = d instanceof Date ? d.getTime() : NaN;
    if (Number.isFinite(ms)) return ms;
  }
  const secs = typeof obj.seconds === 'number' ? obj.seconds : obj._seconds;
  if (typeof secs === 'number' && Number.isFinite(secs)) {
    const nanos = typeof obj.nanoseconds === 'number' ? obj.nanoseconds : (obj._nanoseconds ?? 0);
    return Math.round(secs * 1000 + (Number.isFinite(nanos) ? nanos / 1_000_000 : 0));
  }
  return 0;
}

export function parseDateKeyToLocalNoon(dateKey: string): Date {
  const parts = dateKey.split('-').map((p) => parseInt(p, 10));
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  }
  return new Date();
}

function extractHijriNumericParts(
  date: Date
): { day: number; month: number; year: number } {
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    const parts = fmt.formatToParts(date);
    const day = parseInt(parts.find((p) => p.type === 'day')?.value || '1', 10);
    const month = parseInt(parts.find((p) => p.type === 'month')?.value || '1', 10);
    const year = parseInt(parts.find((p) => p.type === 'year')?.value || '1448', 10);
    return {
      day: Number.isNaN(day) ? 1 : day,
      month: Number.isNaN(month) ? 1 : Math.min(12, Math.max(1, month)),
      year: Number.isNaN(year) ? 1448 : year,
    };
  } catch {
    return { day: 1, month: 1, year: 1448 };
  }
}

export function getDualCalendarSnapshot(
  inputDate: Date = new Date(),
  hijriOffsetDays: number = 0
): DualCalendarSnapshot {
  const dateKey = toLocalDateKey(inputDate);
  const { hm, hms } = format24HourTime(inputDate);

  const weekdayIdx = inputDate.getDay();
  const gDay = inputDate.getDate();
  const gMonthIdx = inputDate.getMonth();
  const gYear = inputDate.getFullYear();

  const gMonthBn = GREGORIAN_MONTHS_BN[gMonthIdx] || '';
  const gMonthEn = GREGORIAN_MONTHS_EN[gMonthIdx] || '';
  const gWeekdayBn = WEEKDAYS_BN[weekdayIdx] || '';
  const gWeekdayEn = WEEKDAYS_EN[weekdayIdx] || '';

  const shiftedForHijri = new Date(inputDate);
  if (hijriOffsetDays !== 0) {
    shiftedForHijri.setDate(shiftedForHijri.getDate() + hijriOffsetDays);
  }
  const hParts = extractHijriNumericParts(shiftedForHijri);
  const hMonthInfo = HIJRI_MONTHS[hParts.month - 1] || HIJRI_MONTHS[0];
  const weekdayArBn = WEEKDAYS_AR_BN[weekdayIdx] || '';
  const weekdayArScript = WEEKDAYS_AR_SCRIPT[weekdayIdx] || '';

  const fullGregorianBn = `${gWeekdayBn}, ${formatNumber(gDay, 'bn')} ${gMonthBn} ${formatNumber(gYear, 'bn')}`;
  const fullGregorianEn = `${gWeekdayEn}, ${gDay} ${gMonthEn} ${gYear}`;

  const dayAr = toArabicIndicDigits(hParts.day);
  const yearAr = toArabicIndicDigits(hParts.year);
  const fullHijriBn = `${weekdayArBn} (${weekdayArScript}), ${formatNumber(hParts.day, 'bn')} ${hMonthInfo.bn} ${formatNumber(hParts.year, 'bn')} হিজরি`;
  const fullHijriEn = `${weekdayArScript}, ${hParts.day} ${hMonthInfo.en} ${hParts.year} AH`;
  const fullHijriArScript = `${weekdayArScript}، ${dayAr} ${hMonthInfo.ar} ${yearAr} هـ`;

  return {
    dateKey,
    time24: hm,
    time24WithSeconds: hms,
    gregorian: {
      day: gDay,
      monthIndex: gMonthIdx,
      monthBn: gMonthBn,
      monthEn: gMonthEn,
      year: gYear,
      weekdayBn: gWeekdayBn,
      weekdayEn: gWeekdayEn,
      fullBn: fullGregorianBn,
      fullEn: fullGregorianEn,
    },
    hijri: {
      day: hParts.day,
      dayAr,
      monthIndex: hParts.month - 1,
      monthBn: hMonthInfo.bn,
      monthAr: hMonthInfo.ar,
      monthEn: hMonthInfo.en,
      year: hParts.year,
      yearAr,
      weekdayArBn,
      weekdayArScript,
      fullBn: fullHijriBn,
      fullEn: fullHijriEn,
      fullArScript: fullHijriArScript,
    },
  };
}
