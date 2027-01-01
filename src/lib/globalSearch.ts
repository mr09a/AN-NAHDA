import { isPhoneLikeQuery, phoneMatchesQuery } from './i18n';
import type {
  AcademicClass,
  ActiveTab,
  LangMode,
  HolidayEntry,
  NoticeEntry,
  RoutineEntry,
  WeekdayKey,
  StudentAdmission,
} from '../types/madrasa';

export type GlobalSearchKind = 'student' | 'class' | 'routine' | 'notice' | 'holiday';

export interface GlobalSearchResult {
  id: string;
  kind: GlobalSearchKind;
  title: string;
  subtitle: string;
  tab: ActiveTab;
  classId?: string;
  studentId?: string;
  dayOfWeek?: WeekdayKey;
}

export interface GlobalSearchData {
  students: StudentAdmission[];
  classes: AcademicClass[];
  routines: RoutineEntry[];
  notices: NoticeEntry[];
  holidays?: HolidayEntry[];
  allowedTabs: ActiveTab[];
  lang: LangMode;
  /** Enabled only for Admin/Accountant who already hold private student records. */
  allowGuardianPhoneSearch?: boolean;
}

const bnDigits = '০১২৩৪৫৬৭৮৯';

export function normalizeSearchText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[০-৯]/g, (digit) => String(bnDigits.indexOf(digit)))
    .toLocaleLowerCase()
    .replace(/[\u200c\u200d]/g, '')
    .trim();
}

/**
 * খোঁজা শুরু করা যাবে কি না: সাধারণ শব্দে কমপক্ষে ২ অক্ষর, কিন্তু রোল
 * ১–৯ এক অঙ্কেই খোঁজা যাবে (বাংলা বা ইংরেজি অঙ্কে)।
 */
export function isSearchableQuery(rawQuery: string): boolean {
  const query = normalizeSearchText(rawQuery);
  return query.length >= 2 || /^\d$/.test(query);
}

function matchesTokens(tokens: string[], values: unknown[]): boolean {
  if (tokens.length === 0) return true;
  const haystack = normalizeSearchText(values.filter(Boolean).join(' '));
  return tokens.every((part) => haystack.includes(part));
}

/**
 * Search only data already loaded for the signed-in role. The caller must
 * pass role-scoped arrays; this helper never fetches data and never includes
 * guardian phone/address/birth-registration fields in results or matching.
 */
const DAY_LABELS: Record<string, { bn: string; en: string }> = {
  sat: { bn: 'শনিবার', en: 'Saturday' },
  sun: { bn: 'রবিবার', en: 'Sunday' },
  mon: { bn: 'সোমবার', en: 'Monday' },
  tue: { bn: 'মঙ্গলবার', en: 'Tuesday' },
  wed: { bn: 'বুধবার', en: 'Wednesday' },
  thu: { bn: 'বৃহস্পতিবার', en: 'Thursday' },
  fri: { bn: 'শুক্রবার', en: 'Friday' },
};

// ফলাফলের জায়গা ভাগ করা: রুটিনের অনেক পুনরাবৃত্তি যেন ছাত্র/নোটিশকে
// তালিকা থেকে ঠেলে বের করে না দেয়। প্রথমে প্রতিটি ধরনকে নিশ্চিত জায়গা
// দেওয়া হয়, তারপর খালি জায়গা বাকিদের দিয়ে ভরা হয় (সর্বোচ্চ সীমা মেনে)।
const BUCKET_GUARANTEED: Record<GlobalSearchKind, number> = {
  student: 5,
  class: 1,
  routine: 3,
  notice: 2,
  holiday: 1,
};
const BUCKET_MAX: Record<GlobalSearchKind, number> = {
  student: 8,
  class: 3,
  routine: 5,
  notice: 4,
  holiday: 3,
};
const BUCKET_ORDER: GlobalSearchKind[] = ['student', 'class', 'routine', 'notice', 'holiday'];

export function searchWorkspace(
  rawQuery: string,
  data: GlobalSearchData,
  limit = 12
): GlobalSearchResult[] {
  const query = normalizeSearchText(rawQuery);
  if (!isSearchableQuery(rawQuery)) return [];

  // "রোল ৫" / "রোল৫" / "roll 5" — রোল শব্দটা আলাদা করে সংখ্যাটাকে
  // হুবহু রোল হিসেবে ধরো (রোল ১৫ যেন "৫" খুঁজলেই না আসে)।
  let explicitRoll: number | null = null;
  const withoutRollWord = query.replace(/(?:রোল|roll)\s*[-:]?\s*(\d+)/g, (_m, num: string) => {
    if (explicitRoll === null) explicitRoll = Number(num);
    return ' ';
  });
  const tokens = withoutRollWord.split(/\s+/).filter(Boolean);
  // শুধু একটা সংখ্যা লিখলেও (যেমন "৫" বা "১৫") সেটা রোল হিসেবেই ধরো।
  const bareNumber =
    explicitRoll === null && tokens.length === 1 && /^\d+$/.test(tokens[0])
      ? Number(tokens[0])
      : null;
  const rollWanted = explicitRoll ?? bareNumber;
  // রোল-খোঁজা হলে শুধু ছাত্রই দেখাও; বাকি ধরন মিলিয়ে ভিড় করো না।
  const rollOnlySearch = rollWanted !== null && tokens.every((t) => /^\d+$/.test(t));
  const textTokens = rollOnlySearch ? [] : tokens;

  const allowed = new Set(data.allowedTabs);
  const classMap = new Map(data.classes.map((item) => [item.id, item]));
  const buckets: Record<GlobalSearchKind, GlobalSearchResult[]> = {
    student: [],
    class: [],
    routine: [],
    notice: [],
    holiday: [],
  };

  const phoneQuery = Boolean(data.allowGuardianPhoneSearch && isPhoneLikeQuery(rawQuery));

  if (allowed.has('students') || allowed.has('overview')) {
    for (const student of data.students) {
      const cls = classMap.get(student.classId);

      // Office-only guardian mobile number lookup (finds all siblings sharing the number).
      if (phoneQuery) {
        const p1Match = phoneMatchesQuery(student.guardianPhone, rawQuery);
        const p2Match = phoneMatchesQuery(student.guardianPhone2, rawQuery);
        if (p1Match || p2Match) {
          const matchedPhone = p1Match ? student.guardianPhone : student.guardianPhone2;
          buckets.student.push({
            id: `student:${student.id}`,
            kind: 'student',
            title: data.lang === 'bn' ? student.nameBn : student.nameEn || student.nameBn,
            subtitle:
              (data.lang === 'bn'
                ? `${cls?.nameBn || 'শ্রেণি'} · রোল ${student.classRoll ?? '—'} · ${matchedPhone} · প্রোফাইল খুলুন`
                : `${cls?.nameEn || 'Class'} · Roll ${student.classRoll ?? '—'} · ${matchedPhone} · Open profile`) +
              (student.enrollmentStatus && student.enrollmentStatus !== 'active'
                ? data.lang === 'bn' ? ' · আর্কাইভ' : ' · Archived'
                : ''),
            tab: allowed.has('students') ? 'students' : 'overview',
            classId: student.classId,
            studentId: student.id,
          });
          continue;
        }
      }

      // সংখ্যা-টোকেন: হুবহু রোল মিললে, অথবা ভর্তি নম্বর/শ্রেণির নামে থাকলে মিলবে।
      const numericTokens = textTokens.filter((t) => /^\d+$/.test(t));
      const wordTokens = textTokens.filter((t) => !/^\d+$/.test(t));
      const rollOk =
        rollWanted === null ||
        student.classRoll === rollWanted ||
        // "১০১" জাতীয় সংখ্যা ভর্তি নম্বরেও মিলতে পারে (এক অঙ্কে নয়)।
        (bareNumber !== null &&
          String(bareNumber).length >= 2 &&
          normalizeSearchText(student.admissionNo).includes(String(bareNumber)));
      if (!rollOk) continue;
      const numericOk = numericTokens.every(
        (t) =>
          student.classRoll === Number(t) ||
          matchesTokens([t], [student.admissionNo, cls?.nameBn, cls?.nameEn, student.section])
      );
      if (!numericOk) continue;
      if (
        matchesTokens(wordTokens, [
          student.nameBn,
          student.nameEn,
          student.admissionNo,
          cls?.nameBn,
          cls?.nameEn,
          student.section,
        ])
      ) {
        buckets.student.push({
          id: `student:${student.id}`,
          kind: 'student',
          title: data.lang === 'bn' ? student.nameBn : student.nameEn || student.nameBn,
          subtitle:
            (data.lang === 'bn'
              ? `${cls?.nameBn || 'শ্রেণি'} · রোল ${student.classRoll ?? '—'} · ভর্তি নম্বর ${student.admissionNo} · প্রোফাইল খুলুন`
              : `${cls?.nameEn || 'Class'} · Roll ${student.classRoll ?? '—'} · Admission ${student.admissionNo} · Open profile`) +
            (student.enrollmentStatus && student.enrollmentStatus !== 'active'
              ? data.lang === 'bn' ? ' · আর্কাইভ' : ' · Archived'
              : ''),
          tab: allowed.has('students') ? 'students' : 'overview',
          classId: student.classId,
          studentId: student.id,
        });
      }
    }
  }

  if (!rollOnlySearch && (allowed.has('classes') || allowed.has('routine'))) {
    for (const cls of data.classes) {
      if (matchesTokens(tokens, [cls.nameBn, cls.nameEn, cls.level])) {
        buckets.class.push({
          id: `class:${cls.id}`,
          kind: 'class',
          title: data.lang === 'bn' ? cls.nameBn : cls.nameEn,
          subtitle: data.lang === 'bn' ? 'শ্রেণির তথ্য দেখুন' : 'View class information',
          tab: allowed.has('classes') ? 'classes' : 'routine',
          classId: cls.id,
        });
      }
    }
  }

  if (!rollOnlySearch && allowed.has('routine')) {
    // একই শ্রেণিতে একই বিষয়+শিক্ষক সপ্তাহে অনেক দিন থাকলেও ফলাফলে একবারই
    // দেখাও — নেভিগেশনের জন্য একটাই যথেষ্ট, বাকিগুলো রুটিন পাতায় আছে।
    const seenRoutineKeys = new Set<string>();
    for (const routine of data.routines) {
      const cls = classMap.get(routine.classId);
      if (
        matchesTokens(tokens, [
          routine.teacherName,
          routine.subjectBn,
          routine.subjectEn,
          routine.room,
          cls?.nameBn,
          cls?.nameEn,
        ])
      ) {
        const dedupeKey = normalizeSearchText(
          `${routine.classId}|${routine.subjectBn}|${routine.teacherName}`
        );
        if (seenRoutineKeys.has(dedupeKey)) continue;
        seenRoutineKeys.add(dedupeKey);
        buckets.routine.push({
          id: `routine:${routine.id}`,
          kind: 'routine',
          title:
            data.lang === 'bn'
              ? `${routine.subjectBn} · ${cls?.nameBn || ''}`
              : `${routine.subjectEn} · ${cls?.nameEn || ''}`,
          subtitle: `${DAY_LABELS[routine.dayOfWeek]?.[data.lang] || routine.dayOfWeek} · ${routine.teacherName} · ${routine.startTime}–${routine.endTime}${routine.room ? ` · ${routine.room}` : ''}`,
          tab: 'routine',
          classId: routine.classId,
          dayOfWeek: routine.dayOfWeek,
        });
      }
    }
  }

  if (!rollOnlySearch && allowed.has('holidays')) {
    for (const notice of data.notices) {
      if (matchesTokens(tokens, [notice.titleBn, notice.titleEn, notice.bodyBn])) {
        buckets.notice.push({
          id: `notice:${notice.id}`,
          kind: 'notice',
          title: data.lang === 'bn' ? notice.titleBn : notice.titleEn || notice.titleBn,
          subtitle: data.lang === 'bn' ? 'নোটিশ দেখুন' : 'View notice',
          tab: 'holidays',
        });
      }
    }
  }

  if (!rollOnlySearch && allowed.has('holidays')) {
    for (const holiday of data.holidays || []) {
      if (matchesTokens(tokens, [holiday.titleBn, holiday.titleEn, holiday.notes, 'ছুটি holiday'])) {
        buckets.holiday.push({
          id: `holiday:${holiday.id}`,
          kind: 'holiday',
          title: data.lang === 'bn' ? holiday.titleBn : holiday.titleEn || holiday.titleBn,
          subtitle:
            data.lang === 'bn'
              ? `ছুটি · ${holiday.startDate}${holiday.endDate !== holiday.startDate ? ` – ${holiday.endDate}` : ''}`
              : `Holiday · ${holiday.startDate}`,
          tab: 'holidays',
        });
      }
    }
  }

  const cap = Math.max(1, limit);
  const results: GlobalSearchResult[] = [];
  const taken: Record<GlobalSearchKind, number> = {
    student: 0,
    class: 0,
    routine: 0,
    notice: 0,
    holiday: 0,
  };
  // ১) প্রতিটি ধরনের নিশ্চিত জায়গা আগে নাও, যাতে কোনোটাই হারিয়ে না যায়।
  for (const kind of BUCKET_ORDER) {
    const take = Math.min(BUCKET_GUARANTEED[kind], buckets[kind].length, cap - results.length);
    for (let i = 0; i < take; i += 1) results.push(buckets[kind][i]);
    taken[kind] = Math.max(0, take);
  }
  // ২) বাকি জায়গা ধরন অনুযায়ী সর্বোচ্চ সীমা মেনে ভরো।
  for (const kind of BUCKET_ORDER) {
    while (
      results.length < cap &&
      taken[kind] < Math.min(BUCKET_MAX[kind], buckets[kind].length)
    ) {
      results.push(buckets[kind][taken[kind]]);
      taken[kind] += 1;
    }
  }
  // ছাত্রের ক্ষেত্রে সীমার বাইরেও জায়গা থাকলে দেখাও (রোল খুঁজলে অনেক শ্রেণিতে মিলতে পারে)।
  while (results.length < cap && taken.student < buckets.student.length) {
    results.push(buckets.student[taken.student]);
    taken.student += 1;
  }
  // ধরন অনুযায়ী সাজিয়ে দাও (ছাত্র → শ্রেণি → রুটিন → নোটিশ → ছুটি)।
  return results.sort(
    (a, b) => BUCKET_ORDER.indexOf(a.kind) - BUCKET_ORDER.indexOf(b.kind)
  );
}

export function tabFromHash(hash: string): ActiveTab | null {
  const value = hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  const tabs: ActiveTab[] = [
    'overview',
    'routine',
    'holidays',
    'daily_log',
    'classes',
    'students',
    'missing_docs',
    'fees',
    'accounts',
    'reports',
    'results',
    'messages',
    'voice_alerts',
    'change_requests',
    'complaints',
    'settings',
  ];
  return tabs.includes(value as ActiveTab) ? (value as ActiveTab) : null;
}
