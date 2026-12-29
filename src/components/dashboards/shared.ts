// এই ফাইলটি সকল রোল ড্যাশবোর্ডের শেয়ার্ড টাইপ (RoleDashboardProps) ও বাংলা/ইংরেজি মাসের নাম সরবরাহ করে।
import type {
  AcademicClass,
  AccountEntry,
  ActivePortalRole,
  ActivityLog,
  DailyLog,
  DocumentType,
  ExamResult,
  ExamSubject,
  FeePayment,
  GuardianMessage,
  HolidayEntry,
  LangMode,
  NoticeEntry,
  RoutineEntry,
  StudentAdmission,
  StudentEnrollmentHistory,
  WorkspaceMember,
} from '../../types/madrasa';

export const MONTH_NAMES_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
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
] as const;

export const MONTH_NAMES_EN = [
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
] as const;

export interface RoleDashboardProps {
  portalRole: ActivePortalRole;
  activeMember: WorkspaceMember | null;
  verifiedEmail: string;
  madrasaNameBn: string;
  madrasaNameEn: string;
  academicYear: string;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  students: StudentAdmission[];
  guardianStudents: StudentAdmission[];
  enrollmentHistory?: StudentEnrollmentHistory[];
  feePayments: FeePayment[];
  accountEntries?: AccountEntry[];
  examSubjects?: ExamSubject[];
  examResults: ExamResult[];
  guardianMessages?: GuardianMessage[];
  dailyLogs: DailyLog[];
  activityLogs?: ActivityLog[];
  routines: RoutineEntry[];
  holidays: HolidayEntry[];
  notices: NoticeEntry[];
  hijriOffsetDays: number;
  editableClassIds: string[] | null;
  isPreviewMode?: boolean;
  lang: LangMode;
  onSelectClassForStudents: (classId: string, onlyMissing?: boolean, missingDocId?: string) => void;
  onOpenClassesTab: () => void;
  onOpenDailyLog: () => void;
  onOpenRoutineTab: () => void;
  onOpenHolidaysTab: () => void;
  onOpenResultsTab: (classId?: string) => void;
  onOpenFeesTab: () => void;
  onOpenAccountsTab: () => void;
  onOpenReportsTab: () => void;
  onOpenMessagesTab: () => void;
  onOpenSettingsTab: () => void;
  onOpenApprovalsTab?: () => void;
  pendingAccessCount?: number;
  pendingGuardianLinkCount?: number;
  onQuickAddStudent: (classId?: string) => void;
  onOpenBatchPrevModal: () => void;
  onOpenAndroidGuide: () => void;
  onOpenLoginModal: () => void;
  onSwitchRolePreview?: (role: ActivePortalRole) => void;
  workspaceId?: string;
  currentUserUid?: string;
  currentUserName?: string;
  onNotify?: (msg: string) => void;
}
