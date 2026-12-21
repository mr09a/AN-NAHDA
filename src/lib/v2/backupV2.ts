import type {
  ActivityLog,
  ExamScheduleEntry,
  GuardianRequest,
} from '../../types/madrasa';

export const BACKUP_V2_KEY = 'annahda_last_backup_at';
export const BACKUP_REMINDER_DAYS = 7;

export interface BackupV2Extensions {
  schemaVersion: '2.00';
  examSchedules: Array<Record<string, unknown>>;
  guardianRequests: Array<Record<string, unknown>>;
  activityLogsSnapshot: Array<Record<string, unknown>>;
}

function serializePlain(item: unknown): Record<string, unknown> {
  if (!item || typeof item !== 'object') return {};
  const copy: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
    if (v && typeof v === 'object' && 'toDate' in v && typeof (v as { toDate: () => Date }).toDate === 'function') {
      copy[k] = (v as { toDate: () => Date }).toDate().toISOString();
    } else {
      copy[k] = v;
    }
  }
  return copy;
}

export function buildV2BackupCompanionJson(input: {
  workspaceId: string;
  examSchedules: ExamScheduleEntry[];
  guardianRequests: GuardianRequest[];
  activityLogs: ActivityLog[];
}): string {
  const payload = {
    schemaVersion: '2.00',
    exportedAt: new Date().toISOString(),
    workspaceId: input.workspaceId,
    counts: {
      examSchedules: input.examSchedules.length,
      guardianRequests: input.guardianRequests.length,
      activityLogs: input.activityLogs.length,
    },
    examSchedules: input.examSchedules.map(serializePlain),
    guardianRequests: input.guardianRequests.map(serializePlain),
    activityLogsSnapshot: input.activityLogs.map(serializePlain),
  };
  return JSON.stringify(payload, null, 2);
}

export function getBackupReminderState(): {
  lastBackupAt: string | null;
  daysSinceBackup: number | null;
  needsReminder: boolean;
} {
  try {
    const raw = localStorage.getItem(BACKUP_V2_KEY);
    if (!raw) return { lastBackupAt: null, daysSinceBackup: null, needsReminder: true };
    const ms = Date.now() - new Date(raw).getTime();
    if (!Number.isFinite(ms)) return { lastBackupAt: raw, daysSinceBackup: null, needsReminder: true };
    const days = Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
    return { lastBackupAt: raw, daysSinceBackup: days, needsReminder: days >= BACKUP_REMINDER_DAYS };
  } catch {
    return { lastBackupAt: null, daysSinceBackup: null, needsReminder: false };
  }
}
