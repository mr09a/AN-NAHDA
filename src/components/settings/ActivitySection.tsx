// এই ফাইলটি সেটিংস পেজে শিক্ষকদের বা অ্যাডমিনের অ্যাক্টিভিটি লগ প্রদর্শন করে।
import type { ActivePortalRole } from '../../types/madrasa';
import type { SettingsCtx } from './useSettingsController';
import { DailyLogView } from '../DailyLogView';

export function ActivitySection({ ctx }: { ctx: SettingsCtx }) {
  const {
    workspace, classes, students, dailyLogs = [], activityLogs = [],
    currentUserRole, currentUserUid, lang, hijriOffsetDays, onNotify,
  } = ctx;

  const isOffice = currentUserRole === 'admin' || currentUserRole === 'head_teacher';
  const filteredActivityLogs = isOffice
    ? activityLogs
    : activityLogs.filter((log) => log.actorUid && currentUserUid && log.actorUid === currentUserUid);
  const safePortalRole: ActivePortalRole | undefined =
    currentUserRole === 'admin' ||
    currentUserRole === 'head_teacher' ||
    currentUserRole === 'moderator' ||
    currentUserRole === 'class_teacher' ||
    currentUserRole === 'subject_teacher' ||
    currentUserRole === 'guardian' ||
    currentUserRole === 'viewer'
      ? currentUserRole
      : currentUserRole === 'teacher'
        ? 'subject_teacher'
        : undefined;

  return (
    <div className="space-y-4">
      <DailyLogView
        madrasaName={workspace.madrasaNameBn}
        classes={classes}
        students={students}
        dailyLogs={dailyLogs}
        activityLogs={filteredActivityLogs}
        portalRole={safePortalRole}
        currentUserUid={currentUserUid}
        isOfficeManager={isOffice}
        hijriOffsetDays={hijriOffsetDays}
        lang={lang}
        onNotify={onNotify}
      />
    </div>
  );
}
