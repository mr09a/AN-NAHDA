// এই ফাইলটি সেটিংস ভিউ ও তার সব সাব-কম্পোনেন্টের জন্য নির্ভুল টাইপ ও কলব্যাক ইন্টারফেস সংজ্ঞায়িত করে।
import type {
  AcademicClass,
  ActivityLog,
  DailyLog,
  DocumentType,
  ExamResult,
  ExamSubject,
  GuardianLink,
  GuardianProfile,
  LangMode,
  MemberInvite,
  StaffAccessRequest,
  StaffRole,
  StudentAdmission,
  Workspace,
  WorkspaceMember,
} from '../../types/madrasa';
import type { MadrasaAmbiencePrefs } from '../../lib/solarTheme';
import type { FullWorkspaceBackup } from '../../lib/workspaceService';
import type { NotificationPrefs, StorageHealthSnapshot } from '../../lib/notificationsAndStorage';
import type { GithubCommitUpdateInfo, GithubReleaseInfo, LiveWebUpdateInfo } from '../../lib/appVersion';

export type SettingsSection =
  | 'general'
  | 'roles'
  | 'teachers'
  | 'documents'
  | 'classes'
  | 'usage'
  | 'subjects'
  | 'activity';

export type MemberStatus = 'active' | 'suspended';

export interface SaveMemberInput {
  email: string;
  displayName: string;
  role: StaffRole;
  assignedClassIds: string[];
  uid?: string;
  status?: MemberStatus;
  inviteState?: 'linked' | 'pending';
}

export interface CreateDirectMemberInput {
  email: string;
  password: string;
  displayName: string;
  role: StaffRole;
  assignedClassIds: string[];
}

export interface ApproveAccessRequestInput {
  requestUid: string;
  email: string;
  displayName: string;
  role: StaffRole;
  assignedClassIds: string[];
}

export interface SettingsViewProps {
  workspace: Workspace;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  members: WorkspaceMember[];
  examSubjects: ExamSubject[];
  examResults?: ExamResult[];
  students?: StudentAdmission[];
  currentUserRole?: string | null;
  currentUserUid?: string;
  currentMemberCreatedAt?: unknown;
  isOwner?: boolean;
  lang: LangMode;
  initialSection?: SettingsSection;
  sectionNonce?: number;
  releaseInfo?: GithubReleaseInfo | null;
  liveWebUpdate?: LiveWebUpdateInfo | null;
  commitInfo?: GithubCommitUpdateInfo | null;
  checkingUpdate?: boolean;
  onCheckForUpdate?: () => void;
  onApplyLiveWebUpdate?: () => void;
  onMarkCommitSeen?: (sha: string) => void;
  onOpenAndroidGuide?: () => void;
  onOpenAdminLogin?: () => void;
  onManualSync?: () => void;
  onNotify?: (msg: string) => void;
  backupHealth?: {
    level?: 'fresh' | 'soon' | 'urgent';
    daysSinceBackup: number | null;
    daysSinceLastBackup?: number | null;
    lastBackupAt: string | number | null;
    lastBackupLabel?: string;
    isEmergencyDue?: boolean;
  } | null;
  backupCounts?: {
    classes: number;
    students: number;
    docTypes?: number;
    examSubjects?: number;
    examResults: number;
    feePayments: number;
    routines: number;
    holidays?: number;
    notices: number;
    members?: number;
  };
  onDownloadFullBackup?: () => void;
  onDownloadV2Backup?: () => void;
  onRestoreFullBackup?: (backup: FullWorkspaceBackup) => Promise<void>;
  onBackfillStudentDirectory?: () => Promise<void>;
  storageHealth?: StorageHealthSnapshot | null;
  notificationPrefs?: NotificationPrefs;
  notificationPermission?: NotificationPermission | 'unsupported';
  onEnableNotificationsAndStorage?: () => Promise<void>;
  onUpdateNotificationPrefs?: (next: NotificationPrefs) => void;
  onTestNotification?: () => void;
  ambiencePrefs?: MadrasaAmbiencePrefs;
  onUpdateAmbiencePrefs?: (next: MadrasaAmbiencePrefs) => void;
  onUpdateProfile?: (data: {
    madrasaNameBn: string;
    madrasaNameEn: string;
    academicYear: string;
    hijriOffsetDays: number;
  }) => Promise<void>;
  onSaveMember: (input: SaveMemberInput) => Promise<void>;
  onCreateDirectMember?: (input: CreateDirectMemberInput) => Promise<unknown>;
  memberInvites?: MemberInvite[];
  onRevokeMemberInvite?: (email: string) => Promise<void>;
  accessRequests?: StaffAccessRequest[];
  onApproveAccessRequest?: (input: ApproveAccessRequestInput) => Promise<void>;
  onRejectAccessRequest?: (uid: string) => Promise<void>;
  onSendStaffPasswordReset?: (email: string) => Promise<void>;
  onRebuildGuardianAccess?: () => Promise<void>;
  guardians?: GuardianProfile[];
  guardianLinks?: GuardianLink[];
  onApproveGuardianLink?: (linkId: string) => Promise<void>;
  onRevokeGuardianLink?: (linkId: string) => Promise<void>;
  onRemoveMember?: (email: string) => Promise<void>;
  onSaveDocType: (id: string | null, payload: Omit<DocumentType, 'id' | 'updatedAt'>) => Promise<void>;
  onDeleteDocType: (id: string) => Promise<void>;
  onSaveClass: (id: string | null, payload: Omit<AcademicClass, 'id' | 'updatedAt'>) => Promise<void>;
  onDeleteClass: (id: string) => Promise<void>;
  onSeedBoardSubjects?: (classId: string) => Promise<void>;
  onSaveSubject: (subjId: string | null, payload: Omit<ExamSubject, 'id' | 'updatedAt'>) => Promise<void>;
  onDeleteSubject: (subjId: string) => Promise<void>;
  activityLogs?: ActivityLog[];
  dailyLogs?: DailyLog[];
}
