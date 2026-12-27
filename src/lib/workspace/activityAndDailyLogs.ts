// এই ফাইলটি ওয়ার্কস্পেসের একীভূত অ্যাক্টিভিটি লগ (activityLogs) ও পুরনো ডেইলি লগ হেলপার পরিচালনা করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getDualCalendarSnapshot } from '../calendar';
import { mapDailyLogMeta } from '../activityLog';
import { fsSetDoc, generateCleanId, sanitizeText } from './firestoreCounted';
import type {
  ActivityActionType,
  ActivityActorRole,
  ActivityModuleKey,
  ActivityScope,
  DailyLog,
} from '../../types/madrasa';

export interface ActivityActorContext {
  uid: string;
  name: string;
  email: string;
  role: ActivityActorRole;
  hijriOffsetDays?: number;
}

let currentActorContext: ActivityActorContext | null = null;

export function setActivityActorContext(ctx: ActivityActorContext | null): void {
  currentActorContext = ctx;
}

export interface LogWorkspaceActivityInput {
  moduleKey: ActivityModuleKey;
  locationBn: string;
  locationEn: string;
  actionType: ActivityActionType;
  classId?: string;
  targetId?: string;
  targetLabel?: string;
  summaryBn: string;
  summaryEn: string;
  scope?: ActivityScope;
  actorUid?: string;
  actorName?: string;
  actorEmail?: string;
  actorRole?: ActivityActorRole;
  authMethod?: string;
  hijriOffsetDays?: number;
}

const recentActivityWriteTimestamps = new Map<string, number>();

export function clearRecentActivityLogGuardForTests(): void {
  recentActivityWriteTimestamps.clear();
}

export function shouldSkipDuplicateActivityWrite(
  workspaceId: string,
  uid: string,
  input: Pick<LogWorkspaceActivityInput, 'actionType' | 'classId' | 'targetId' | 'targetLabel' | 'summaryBn'>,
  nowMs: number = Date.now()
): boolean {
  // Prune stale entries lazily to keep memory bounded without timers.
  if (recentActivityWriteTimestamps.size > 120) {
    for (const [k, ts] of recentActivityWriteTimestamps.entries()) {
      if (nowMs - ts > 15_000) recentActivityWriteTimestamps.delete(k);
    }
  }
  const exactKey = `${workspaceId}|${uid}|${input.actionType}|${input.classId || ''}|${input.targetId || ''}|${sanitizeText(input.summaryBn, 160)}`;
  const lastExact = recentActivityWriteTimestamps.get(exactKey);
  if (lastExact !== undefined && nowMs - lastExact < 10_000) {
    return true;
  }
  if (input.actionType === 'exam_marks') {
    const pairKey = `${workspaceId}|${uid}|exam_marks|${input.classId || ''}|${input.targetId || input.targetLabel || ''}`;
    const lastPair = recentActivityWriteTimestamps.get(pairKey);
    if (lastPair !== undefined && nowMs - lastPair < 3_000) {
      return true;
    }
    recentActivityWriteTimestamps.set(pairKey, nowMs);
  }
  recentActivityWriteTimestamps.set(exactKey, nowMs);
  return false;
}

/**
 * Single authoritative audit log write to activityLogs.
 * Eliminates duplicate double-writes to dailyLogs and suppresses rapid duplicate bursts to save write quota.
 */
export async function logWorkspaceActivity(
  workspaceId: string,
  input: LogWorkspaceActivityInput
): Promise<void> {
  const user = auth.currentUser;
  const uid = sanitizeText(input.actorUid || currentActorContext?.uid || user?.uid || '', 128);
  if (!workspaceId || !uid) return;
  if (shouldSkipDuplicateActivityWrite(workspaceId, uid, input)) {
    return;
  }
  const hijriOffset = input.hijriOffsetDays ?? currentActorContext?.hijriOffsetDays ?? 0;
  const cal = getDualCalendarSnapshot(new Date(), hijriOffset);
  const id = generateCleanId('act');
  const ref = doc(db, 'workspaces', workspaceId, 'activityLogs', id);

  const actorRole: ActivityActorRole =
    input.actorRole || currentActorContext?.role || (user?.isAnonymous ? 'guardian' : 'teacher');
  const actorName =
    sanitizeText(
      input.actorName ||
        currentActorContext?.name ||
        user?.displayName ||
        user?.email ||
        'ব্যবহারকারী',
      120
    ) || 'ব্যবহারকারী';
  const actorEmail = sanitizeText(
    input.actorEmail || currentActorContext?.email || user?.email || '',
    160
  ).toLowerCase();
  const scope: ActivityScope =
    input.scope || (actorRole === 'guardian' ? 'self' : 'academic');

  try {
    await fsSetDoc(ref, {
      dateKey: cal.dateKey,
      time24: `${cal.time24}:00`.slice(0, 8),
      hijriDateLabel: sanitizeText(cal.hijri.fullBn, 120),
      weekdayBn: sanitizeText(cal.gregorian.weekdayBn, 40),
      actorUid: uid,
      actorName,
      actorEmail,
      actorRole,
      authMethod: sanitizeText(input.authMethod || '', 40),
      moduleKey: input.moduleKey,
      locationBn: sanitizeText(input.locationBn, 120) || 'মাদ্রাসা পোর্টাল',
      locationEn: sanitizeText(input.locationEn, 120) || 'Madrasa Portal',
      classId: sanitizeText(input.classId || '', 128),
      actionType: input.actionType,
      targetId: sanitizeText(input.targetId || '', 128),
      targetLabel: sanitizeText(input.targetLabel || '', 120),
      summaryBn: sanitizeText(input.summaryBn, 400),
      summaryEn: sanitizeText(input.summaryEn, 400),
      scope,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Activity log skipped:', err);
  }
}

export async function writeDailyLog(
  workspaceId: string,
  entry: Omit<DailyLog, 'id' | 'dateKey' | 'time24' | 'hijriDateLabel' | 'weekdayBn' | 'weekdayAr' | 'createdAt'>,
  hijriOffsetDays = 0
): Promise<void> {
  // Routed through single authoritative audit log write to activityLogs to avoid duplicate writes.
  const meta = mapDailyLogMeta(entry.actionType);
  await logWorkspaceActivity(workspaceId, {
    moduleKey: meta.moduleKey,
    locationBn: meta.locationBn,
    locationEn: meta.locationEn,
    actionType: meta.activityAction,
    classId: entry.classId,
    targetId: entry.studentId,
    targetLabel: entry.studentName,
    summaryBn: entry.summaryBn,
    summaryEn: entry.summaryEn,
    scope: meta.scope,
    actorUid: entry.actorUid,
    actorName: entry.actorEmail,
    actorEmail: entry.actorEmail,
    hijriOffsetDays,
  });
}
