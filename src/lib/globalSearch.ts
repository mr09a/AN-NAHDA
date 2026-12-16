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

function matches(query: string, values: unknown[]): boolean {
  const haystack = normalizeSearchText(values.filter(Boolean).join(' '));
  return query.split(/\s+/).every((part) => haystack.includes(part));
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

export function searchWorkspace(
  rawQuery: string,
  data: GlobalSearchData,
  limit = 12
): GlobalSearchResult[] {
  const query = normalizeSearchText(rawQuery);
  if (query.length < 2) return [];

  const allowed = new Set(data.allowedTabs);
  const classMap = new Map(data.classes.map((item) => [item.id, item]));
  const results: GlobalSearchResult[] = [];

  if (allowed.has('students') || allowed.has('overview')) {
    for (const student of data.students) {
      if (
        matches(query, [
          student.nameBn,
          student.nameEn,
          student.admissionNo,
          student.classRoll,
          classMap.get(student.classId)?.nameBn,
          classMap.get(student.classId)?.nameEn,
          student.section,
        ])
      ) {
        const cls = classMap.get(student.classId);
        results.push({
          id: `student:${student.id}`,
          kind: 'student',
          title: data.lang === 'bn' ? student.nameBn : student.nameEn || student.nameBn,
          subtitle:
            data.lang === 'bn'
              ? `${cls?.nameBn || 'শ্রেণি'} · রোল ${student.classRoll ?? '—'} · ভর্তি নম্বর ${student.admissionNo}`
              : `${cls?.nameEn || 'Class'} · Roll ${student.classRoll ?? '—'} · Admission ${student.admissionNo}`,
          tab: allowed.has('students') ? 'students' : 'overview',
          classId: student.classId,
        });
      }
    }
  }

  if (allowed.has('classes') || allowed.has('routine')) {
    for (const cls of data.classes) {
      if (matches(query, [cls.nameBn, cls.nameEn, cls.level])) {
        results.push({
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

  if (allowed.has('routine')) {
    for (const routine of data.routines) {
      const cls = classMap.get(routine.classId);
      if (
        matches(query, [
          routine.teacherName,
          routine.subjectBn,
          routine.subjectEn,
          routine.room,
          cls?.nameBn,
          cls?.nameEn,
        ])
      ) {
        results.push({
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

  if (allowed.has('holidays')) {
    for (const notice of data.notices) {
      if (matches(query, [notice.titleBn, notice.titleEn, notice.bodyBn])) {
        results.push({
          id: `notice:${notice.id}`,
          kind: 'notice',
          title: data.lang === 'bn' ? notice.titleBn : notice.titleEn || notice.titleBn,
          subtitle: data.lang === 'bn' ? 'নোটিশ দেখুন' : 'View notice',
          tab: 'holidays',
        });
      }
    }
  }

  if (allowed.has('holidays')) {
    for (const holiday of data.holidays || []) {
      if (matches(query, [holiday.titleBn, holiday.titleEn, holiday.notes, 'ছুটি holiday'])) {
        results.push({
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

  return results.slice(0, Math.max(1, limit));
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
    'settings',
  ];
  return tabs.includes(value as ActiveTab) ? (value as ActiveTab) : null;
}
