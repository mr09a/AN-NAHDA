import { sanitizeCsvCell } from './security';
import type {
  ActivityActionType,
  ActivityActorRole,
  ActivityLog,
  ActivityModuleKey,
  ActivityScope,
  DailyLog,
  LangMode,
} from '../types/madrasa';

export const ACTIVITY_ROLE_LABELS: Record<
  ActivityActorRole,
  { bn: string; en: string }
> = {
  admin: { bn: 'প্রধান অ্যাডমিন', en: 'Principal Admin' },
  moderator: { bn: 'হিসাব ব্যবস্থাপক', en: 'Accounts Manager' },
  class_teacher: { bn: 'শ্রেণি শিক্ষক', en: 'Class Teacher' },
  teacher: { bn: 'বিষয় শিক্ষক', en: 'Subject Teacher' },
  guardian: { bn: 'অভিভাবক', en: 'Guardian' },
  viewer: { bn: 'ভিজিটর', en: 'Viewer' },
};

export const ACTIVITY_MODULE_LABELS: Record<
  ActivityModuleKey,
  { bn: string; en: string }
> = {
  auth: { bn: 'লগইন / অ্যাকাউন্ট', en: 'Auth & Account' },
  overview: { bn: 'ড্যাশবোর্ড', en: 'Dashboard' },
  classes: { bn: 'শ্রেণি ব্যবস্থাপনা', en: 'Classes' },
  students: { bn: 'শিক্ষার্থী তালিকা', en: 'Students' },
  missing_docs: { bn: 'বাকি ডকুমেন্ট', en: 'Documents' },
  results: { bn: 'পরীক্ষা ও ফলাফল', en: 'Exams & Results' },
  routine: { bn: 'ক্লাস রুটিন', en: 'Routine' },
  holidays: { bn: 'ছুটির তালিকা', en: 'Holidays' },
  notices: { bn: 'অফিসিয়াল নোটিশ', en: 'Notices' },
  messages: { bn: 'অভিভাবক বার্তা', en: 'Messages' },
  fees: { bn: 'বেতন ও ফি', en: 'Fees' },
  accounts: { bn: 'আয়-ব্যয় হিসাব', en: 'Accounts' },
  reports: { bn: 'রিপোর্ট ও প্রিন্ট', en: 'Reports' },
  cards: { bn: 'আইডি কার্ড ও সনদ', en: 'ID Cards & Certificates' },
  settings: { bn: 'সেটিংস ও ভূমিকা', en: 'Settings & Roles' },
  backup: { bn: 'ব্যাকআপ ও রিস্টোর', en: 'Backup & Restore' },
};

export const ACTIVITY_ACTION_LABELS: Record<
  ActivityActionType,
  { bn: string; en: string }
> = {
  login: { bn: 'পোর্টালে প্রবেশ', en: 'Sign In' },
  logout: { bn: 'লগআউট', en: 'Sign Out' },
  admission: { bn: 'নতুন ভর্তি', en: 'Admission' },
  student_edit: { bn: 'শিক্ষার্থী আপডেট', en: 'Student Update' },
  student_archive: { bn: 'আর্কাইভ / বিদায়', en: 'Archive Student' },
  student_restore: { bn: 'পুনরুদ্ধার', en: 'Restore Student' },
  promotion: { bn: 'শ্রেণি প্রোমোশন', en: 'Promotion' },
  document: { bn: 'কাগজপত্র যাচাই', en: 'Document Check' },
  exam_subject: { bn: 'বিষয় নির্ধারণ', en: 'Exam Subject' },
  exam_marks: { bn: 'নম্বর এন্ট্রি', en: 'Marks Entry' },
  exam_publish: { bn: 'ফলাফল প্রকাশ', en: 'Publish Result' },
  exam_schedule: { bn: 'পরীক্ষার রুটিন', en: 'Exam Schedule' },
  admit_print: { bn: 'প্রবেশপত্র প্রিন্ট', en: 'Admit Print' },
  marksheet_print: { bn: 'মার্কশিট প্রিন্ট', en: 'Marksheet Print' },
  routine: { bn: 'রুটিন পরিবর্তন', en: 'Routine Update' },
  holiday: { bn: 'ছুটি নির্ধারণ', en: 'Holiday Update' },
  notice: { bn: 'নোটিশ প্রকাশ', en: 'Notice' },
  message: { bn: 'অভিভাবক বার্তা', en: 'Message' },
  guardian_request: { bn: 'অভিভাবক আবেদন/মতামত', en: 'Guardian Request' },
  fee: { bn: 'বেতন / ফি লেনদেন', en: 'Fee Entry' },
  accounts: { bn: 'আয়-ব্যয় হিসাব', en: 'Accounts Entry' },
  member: { bn: 'স্টাফ ও দায়িত্ব', en: 'Member Access' },
  approval: { bn: 'অ্যাকাউন্ট অনুমোদন', en: 'Access Approval' },
  guardian_link: { bn: 'অভিভাবক সংযোগ', en: 'Guardian Link' },
  settings: { bn: 'মাদ্রাসা সেটিংস', en: 'Settings' },
  backup: { bn: 'ব্যাকআপ / রিস্টোর', en: 'Backup / Restore' },
  print: { bn: 'রিপোর্ট প্রিন্ট', en: 'Print Report' },
};

const SENSITIVE_ACTIONS = new Set<ActivityActionType>([
  'student_archive',
  'promotion',
  'exam_publish',
  'fee',
  'accounts',
  'member',
  'approval',
  'backup',
  'settings',
]);

export function isSensitiveActivityAction(actionType: ActivityActionType): boolean {
  return SENSITIVE_ACTIONS.has(actionType);
}

export function getActivityYears(logs: ActivityLog[]): string[] {
  const years = new Set<string>();
  for (const l of logs) {
    if (l.dateKey && /^\d{4}/.test(l.dateKey)) years.add(l.dateKey.slice(0, 4));
  }
  return Array.from(years).sort((a, b) => b.localeCompare(a));
}

export function mapDailyLogMeta(actionType: DailyLog['actionType']): {
  moduleKey: ActivityModuleKey;
  activityAction: ActivityActionType;
  scope: ActivityScope;
  locationBn: string;
  locationEn: string;
} {
  switch (actionType) {
    case 'admission':
      return {
        moduleKey: 'students',
        activityAction: 'admission',
        scope: 'academic',
        locationBn: 'ভর্তি ও শিক্ষার্থী তালিকা',
        locationEn: 'Admissions & Students',
      };
    case 'document':
      return {
        moduleKey: 'missing_docs',
        activityAction: 'document',
        scope: 'academic',
        locationBn: 'ডকুমেন্ট তালিকা',
        locationEn: 'Document Checklist',
      };
    case 'exam':
      return {
        moduleKey: 'results',
        activityAction: 'exam_marks',
        scope: 'academic',
        locationBn: 'পরীক্ষা ও ফলাফল',
        locationEn: 'Exams & Results',
      };
    case 'routine':
      return {
        moduleKey: 'routine',
        activityAction: 'routine',
        scope: 'academic',
        locationBn: 'ক্লাস রুটিন',
        locationEn: 'Class Routine',
      };
    case 'holiday':
      return {
        moduleKey: 'holidays',
        activityAction: 'holiday',
        scope: 'academic',
        locationBn: 'ছুটির ক্যালেন্ডার',
        locationEn: 'Holiday Calendar',
      };
    case 'notice':
      return {
        moduleKey: 'notices',
        activityAction: 'notice',
        scope: 'academic',
        locationBn: 'নোটিশ বোর্ড',
        locationEn: 'Notice Board',
      };
    case 'message':
      return {
        moduleKey: 'messages',
        activityAction: 'message',
        scope: 'academic',
        locationBn: 'অভিভাবক বার্তা',
        locationEn: 'Guardian Messages',
      };
    case 'fee':
      return {
        moduleKey: 'fees',
        activityAction: 'fee',
        scope: 'office',
        locationBn: 'ফি ও রসিদ কাউন্টার',
        locationEn: 'Fees & Receipts',
      };
    case 'accounts':
      return {
        moduleKey: 'accounts',
        activityAction: 'accounts',
        scope: 'office',
        locationBn: 'আয়-ব্যয় হিসাব খাতা',
        locationEn: 'Accounts Ledger',
      };
    case 'settings':
    default:
      return {
        moduleKey: 'settings',
        activityAction: 'settings',
        scope: 'system',
        locationBn: 'মাদ্রাসা সেটিংস',
        locationEn: 'Workspace Settings',
      };
  }
}

export function activityTimestampMillis(entry: Pick<ActivityLog, 'createdAt' | 'dateKey' | 'time24'>): number {
  const ts = entry.createdAt as { toMillis?: () => number } | null | undefined;
  if (typeof ts?.toMillis === 'function') {
    const ms = ts.toMillis();
    if (Number.isFinite(ms) && ms > 0) return ms;
  }
  const dk = entry.dateKey || '1970-01-01';
  const t = (entry.time24 || '00:00:00').slice(0, 8);
  const parsed = Date.parse(`${dk}T${t.length === 5 ? `${t}:00` : t}`);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function sortActivityLogsNewestFirst(logs: ActivityLog[]): ActivityLog[] {
  return [...logs].sort((a, b) => {
    const diff = activityTimestampMillis(b) - activityTimestampMillis(a);
    if (diff !== 0) return diff;
    const dkDiff = (b.dateKey || '').localeCompare(a.dateKey || '');
    if (dkDiff !== 0) return dkDiff;
    return (b.time24 || '').localeCompare(a.time24 || '');
  });
}

export interface ActivityFilterCriteria {
  dateKey?: string; // 'all' or YYYY-MM-DD
  actorUid?: string; // 'all' or uid
  actorRole?: string; // 'all' or ActivityActorRole
  moduleKey?: string; // 'all' or ActivityModuleKey
  actionType?: string; // 'all' or ActivityActionType
  search?: string;
}

export function filterActivityLogs(
  logs: ActivityLog[],
  criteria: ActivityFilterCriteria
): ActivityLog[] {
  const needle = (criteria.search || '').trim().toLowerCase();
  return sortActivityLogsNewestFirst(logs).filter((log) => {
    if (criteria.dateKey && criteria.dateKey !== 'all' && log.dateKey !== criteria.dateKey) {
      return false;
    }
    if (criteria.actorUid && criteria.actorUid !== 'all' && log.actorUid !== criteria.actorUid) {
      return false;
    }
    if (criteria.actorRole && criteria.actorRole !== 'all' && log.actorRole !== criteria.actorRole) {
      return false;
    }
    if (criteria.moduleKey && criteria.moduleKey !== 'all' && log.moduleKey !== criteria.moduleKey) {
      return false;
    }
    if (criteria.actionType && criteria.actionType !== 'all' && log.actionType !== criteria.actionType) {
      return false;
    }
    if (needle) {
      const hay = [
        log.actorName,
        log.actorEmail,
        log.locationBn,
        log.locationEn,
        log.targetLabel,
        log.summaryBn,
        log.summaryEn,
        log.dateKey,
        log.time24,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
}

export function buildActivityLogsCsv(logs: ActivityLog[], lang: LangMode): string {
  const headers =
    lang === 'bn'
      ? ['তারিখ', 'সময়', 'হিজরি তারিখ', 'কে (নাম)', 'ইমেইল', 'রোল', 'কোথায় (বিভাগ/শ্রেণি)', 'কাজ', 'বিবরণ']
      : ['Date', 'Time (24h)', 'Hijri Date', 'Who (Name)', 'Email', 'Role', 'Where (Location)', 'Action', 'Summary'];
  const rows = sortActivityLogsNewestFirst(logs).map((log) => [
    log.dateKey,
    log.time24,
    log.hijriDateLabel,
    log.actorName,
    log.actorEmail,
    ACTIVITY_ROLE_LABELS[log.actorRole]?.[lang] || log.actorRole,
    lang === 'bn' ? log.locationBn : log.locationEn || log.locationBn,
    ACTIVITY_ACTION_LABELS[log.actionType]?.[lang] || log.actionType,
    lang === 'bn' ? log.summaryBn : log.summaryEn || log.summaryBn,
  ]);
  return [headers, ...rows]
    .map((cols) => cols.map((cell) => sanitizeCsvCell(String(cell ?? ''))).join(','))
    .join('\n');
}
