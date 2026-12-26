// এই ফাইলটি সম্পূর্ণ ওয়ার্কস্পেসের ব্যাকআপ স্বাস্থ্য যাচাই, নিরাপদ এক্সপোর্ট ও পার্স করার কাজ করে।
import { logWorkspaceActivity } from './activityAndDailyLogs';
import { DEFAULT_WORKSPACE_ID } from './firestoreCounted';
import { downloadTextFile } from '../printDocument';
import { encryptBackupText } from '../backupCrypto';
import { stripCredentialFieldsDeep } from '../authAccess';

import {
  sanitizeBackupClass,
  sanitizeBackupDailyLog,
  sanitizeBackupDocType,
  sanitizeBackupFeePayment,
  sanitizeBackupHoliday,
  sanitizeBackupNotice,
  sanitizeBackupResult,
  sanitizeBackupRoutine,
  sanitizeBackupStudent,
  sanitizeBackupSubject,
  sanitizeCsvCell,
  sanitizePlainRecord,
} from '../security';
import {
  computeDocStatus,
  DEFAULT_2026_HOLIDAYS,
  DEFAULT_2027_HOLIDAYS,
  DEFAULT_ALIA_CLASSES,
  DEFAULT_ALIA_ROUTINE_TEMPLATE,
  DEFAULT_DOCUMENTS,
  getApplicableDocs,
  getMissingDocs,
  STANDARD_ROUTINE_TIME_SLOTS,
  toLatinDigits,
  WEEKDAY_OPTIONS,
} from '../i18n';
import { mapDailyLogMeta } from '../activityLog';
import {
  FIELD_LIMITS,
  type AcademicClass,
  type AccountEntry,
  type AccountEntryKind,
  type AccountEntryPayload,
  type ActivityActionType,
  type ActivityActorRole,
  type ActivityModuleKey,
  type ActivityScope,
  type ClassLevel,
  type DailyLog,
  type EnrollmentEventType,
  type EnrollmentStatus,
  type DocumentType,
  type ExamResult,
  type ExamSubject,
  type ExamTerm,
  type FeePayment,
  type FeePaymentPayload,
  type FeePaymentResult,
  type GuardianLink,
  type GuardianLinkStatus,
  type GuardianMessagePayload,
  type GuardianMessageType,
  type GuardianProfile,
  type GuardianStatus,
  type HolidayEntry,
  type HolidayEntryPayload,
  type LangMode,
  type MemberInvite,
  type MemberStatus,
  type NoticeEntry,
  type NoticeEntryPayload,
  type ResolvedAccess,
  type RoutineEntry,
  type RoutineEntryPayload,
  type StaffRole,
  type StudentAdmission,
  type StudentDirectoryEntry,
  type StudentEnrollmentHistory,
  type StudentFormPayload,
  type SubjectMarkEntry,
  type Workspace,
  type WorkspaceMember,
} from '../../types/madrasa';

export const BACKUP_STORAGE_KEY = 'annahda_last_backup_at';
export const BACKUP_OVERDUE_DAYS = 7;

export interface FullWorkspaceBackup {
  /** v2 adds guardians/guardianLinks; v1 files remain readable. */
  schemaVersion: 1 | 2;
  exportedAt: string;
  workspaceId: string;
  workspace: Record<string, unknown>;
  classes: Array<Record<string, unknown>>;
  docTypes: Array<Record<string, unknown>>;
  members: Array<Record<string, unknown>>;
  guardians: Array<Record<string, unknown>>;
  guardianLinks: Array<Record<string, unknown>>;
  students: Array<Record<string, unknown>>;
  examSubjects: Array<Record<string, unknown>>;
  examResults: Array<Record<string, unknown>>;
  feePayments: Array<Record<string, unknown>>;
  routines: Array<Record<string, unknown>>;
  holidays: Array<Record<string, unknown>>;
  notices: Array<Record<string, unknown>>;
  dailyLogs: Array<Record<string, unknown>>;
}

export interface RestoreBackupOptions {
  /**
   * Must be explicitly true (from an admin-only UI) to overwrite
   * members/guardians/guardianLinks. Default false: access records in the
   * backup file are ignored.
   */
  restoreAccessRecords?: boolean;
  /** Defaults to the signed-in user's UID for the admin guard. */
  actorUid?: string;
}

export function serializeFirestoreValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return null;
    }
  }
  if (Array.isArray(val)) return val.map(serializeFirestoreValue);
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializeFirestoreValue(v);
    }
    return out;
  }
  return val;
}

export function serializeBackupRecord(value: unknown): Record<string, unknown> {
  return stripCredentialFieldsDeep(
    serializeFirestoreValue(value)
  ) as Record<string, unknown>;
}

export function getLastBackupTimestamp(): string | null {
  try {
    return localStorage.getItem(BACKUP_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getBackupHealthStatus(studentCount: number): {
  lastBackupAt: string | null;
  daysSinceBackup: number | null;
  isEmergencyDue: boolean;
} {
  const lastBackupAt = getLastBackupTimestamp();
  if (studentCount === 0) {
    return { lastBackupAt, daysSinceBackup: null, isEmergencyDue: false };
  }
  if (!lastBackupAt) {
    return { lastBackupAt: null, daysSinceBackup: null, isEmergencyDue: true };
  }
  const ms = Date.now() - new Date(lastBackupAt).getTime();
  if (!Number.isFinite(ms)) {
    return { lastBackupAt, daysSinceBackup: null, isEmergencyDue: true };
  }
  const daysSinceBackup = Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
  return {
    lastBackupAt,
    daysSinceBackup,
    isEmergencyDue: daysSinceBackup >= BACKUP_OVERDUE_DAYS,
  };
}

export async function exportFullWorkspaceBackup(data: {
  workspace: Workspace;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  members: WorkspaceMember[];
  guardians?: GuardianProfile[];
  guardianLinks?: GuardianLink[];
  students: StudentAdmission[];
  examSubjects: ExamSubject[];
  examResults: ExamResult[];
  feePayments: FeePayment[];
  routines: RoutineEntry[];
  holidays: HolidayEntry[];
  notices: NoticeEntry[];
  dailyLogs: DailyLog[];
  lang?: LangMode;
  onNotify?: (msg: string) => void;
  /** When set, the backup file is AES-GCM encrypted with this password. */
  password?: string;
}): Promise<string> {
  const nowIso = new Date().toISOString();

  const backup: FullWorkspaceBackup = {
    schemaVersion: 2,
    exportedAt: nowIso,
    workspaceId: data.workspace.id,
    workspace: serializeBackupRecord(data.workspace),
    classes: data.classes.map(serializeBackupRecord),
    docTypes: data.docTypes.map(serializeBackupRecord),
    members: data.members.map(serializeBackupRecord),
    guardians: (data.guardians ?? []).map(serializeBackupRecord),
    guardianLinks: (data.guardianLinks ?? []).map(serializeBackupRecord),
    students: data.students.map(serializeBackupRecord),
    examSubjects: data.examSubjects.map(serializeBackupRecord),
    examResults: data.examResults.map(serializeBackupRecord),
    feePayments: data.feePayments.map(serializeBackupRecord),
    routines: data.routines.map(serializeBackupRecord),
    holidays: data.holidays.map(serializeBackupRecord),
    notices: data.notices.map(serializeBackupRecord),
    dailyLogs: data.dailyLogs.map(serializeBackupRecord),
  };

  const plainJson = JSON.stringify(backup, null, 2);
  const locked = Boolean(data.password);
  const json = locked
    ? await encryptBackupText(plainJson, data.password as string)
    : plainJson;
  const stamp = nowIso.slice(0, 16).replace(/[:T]/g, '-');
  downloadTextFile({
    content: json,
    filename: locked
      ? `annahda-full-backup-locked-${stamp}.json`
      : `annahda-full-backup-${stamp}.json`,
    mimeType: 'application/json',
    lang: data.lang || 'bn',
    onNotify: data.onNotify,
    prependUtf8Bom: false,
    successMessageBn: locked
      ? 'পাসওয়ার্ড-তালা ব্যাকআপ ডাউনলোড হয়েছে — পাসওয়ার্ড মনে রাখুন, হারালে ফাইল খুলবে না'
      : 'সম্পূর্ণ মাদ্রাসা ডেটা ব্যাকআপ (.json) ডাউনলোড সম্পন্ন হয়েছে',
    successMessageEn: 'Full madrasa backup (.json) downloaded',
  });

  try {
    localStorage.setItem(BACKUP_STORAGE_KEY, nowIso);
  } catch {
    // ignore storage errors
  }

  void logWorkspaceActivity(data.workspace.id, {
    moduleKey: 'backup',
    locationBn: 'পূর্ণ ব্যাকআপ ডাউনলোড',
    locationEn: 'Full Workspace Backup',
    actionType: 'backup',
    targetId: data.workspace.id,
    targetLabel: stamp,
    summaryBn: `পূর্ণ মাদ্রাসা ডেটা ব্যাকআপ ডাউনলোড করা হয়েছে (${data.students.length} শিক্ষার্থী)`,
    summaryEn: `Downloaded full workspace JSON backup (${data.students.length} students)`,
    scope: 'system',
  });

  return nowIso;
}

export function parseFullWorkspaceBackup(jsonText: string): FullWorkspaceBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error('ফাইলটি সঠিক JSON ব্যাকআপ ফরম্যাটে নেই।');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('ব্যাকআপ ফাইলের গঠন সঠিক নয়।');
  }
  const obj = sanitizePlainRecord(raw);
  if (!Array.isArray(obj.students) || !Array.isArray(obj.classes)) {
    throw new Error('এই ফাইলে শ্রেণি বা শিক্ষার্থীর ব্যাকআপ ডেটা পাওয়া যায়নি।');
  }
  const cleanArray = (arr: unknown): Array<Record<string, unknown>> =>
    Array.isArray(arr)
      ? arr
          .slice(0, 2000)
          .map(
            (item) =>
              stripCredentialFieldsDeep(
                sanitizePlainRecord(item)
              ) as Record<string, unknown>
          )
      : [];

  return {
    schemaVersion: obj.schemaVersion === 2 ? 2 : 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt.slice(0, 64) : new Date().toISOString(),
    workspaceId: typeof obj.workspaceId === 'string' ? obj.workspaceId.slice(0, 128) : DEFAULT_WORKSPACE_ID,
    workspace: stripCredentialFieldsDeep(
      sanitizePlainRecord(obj.workspace)
    ) as Record<string, unknown>,
    classes: cleanArray(obj.classes),
    docTypes: cleanArray(obj.docTypes),
    members: cleanArray(obj.members),
    guardians: cleanArray(obj.guardians),
    guardianLinks: cleanArray(obj.guardianLinks),
    students: cleanArray(obj.students),
    examSubjects: cleanArray(obj.examSubjects),
    examResults: cleanArray(obj.examResults),
    feePayments: cleanArray(obj.feePayments),
    routines: cleanArray(obj.routines),
    holidays: cleanArray(obj.holidays),
    notices: cleanArray(obj.notices),
    dailyLogs: cleanArray(obj.dailyLogs),
  };
}


