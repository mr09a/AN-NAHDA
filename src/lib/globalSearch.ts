import type {
  AcademicClass,
  ActiveTab,
  LangMode,
  NoticeEntry,
  RoutineEntry,
  StudentAdmission,
} from '../types/madrasa';

export type GlobalSearchKind = 'student' | 'class' | 'routine' | 'notice';

export interface GlobalSearchResult {
  id: string;
  kind: GlobalSearchKind;
  title: string;
  subtitle: string;
  tab: ActiveTab;
  classId?: string;
}

export interface GlobalSearchData {
  students: StudentAdmission[];
  classes: AcademicClass[];
  routines: RoutineEntry[];
  notices: NoticeEntry[];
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
          subtitle: `${routine.teacherName} · ${routine.startTime}–${routine.endTime}${routine.room ? ` · ${routine.room}` : ''}`,
          tab: 'routine',
          classId: routine.classId,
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
