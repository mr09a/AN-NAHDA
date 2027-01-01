import type { Timestamp } from 'firebase/firestore';

export type LangMode = 'bn' | 'en';

export type ClassLevel = 'pre_primary' | 'ebtedayee' | 'dakhil';

export type DocStatus = 'complete' | 'partial' | 'pending';

export type StudentType = 'existing' | 'new';

export type EnrollmentStatus =
  | 'active'
  | 'promoted'
  | 'repeated'
  | 'transferred'
  | 'dropped'
  | 'graduated'
  | 'archived';

export type EnrollmentEventType =
  | 'admission'
  | 'backfill'
  | 'class_change'
  | 'promoted'
  | 'repeated'
  | 'transferred'
  | 'dropped'
  | 'graduated'
  | 'archived'
  | 'restored';

// 'moderator' is the legacy stored value for the অর্থনৈতিক ব্যবস্থাপক
// (accountant) role; kept so existing members keep working.
export type StaffRole = 'admin' | 'head_teacher' | 'moderator' | 'class_teacher' | 'teacher';

export type ActivePortalRole =
  | 'admin'
  | 'head_teacher'
  | 'moderator'
  | 'class_teacher'
  | 'subject_teacher'
  | 'guardian'
  | 'viewer';

export type LetterGrade = 'A+' | 'A' | 'A-' | 'B' | 'C' | 'D' | 'F';

export type FeeType = 'monthly' | 'exam' | 'admission' | 'session' | 'development';

export type WeekdayKey = 'sat' | 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri';

export type HolidayCategory = 'govt' | 'islamic' | 'madrasa' | 'exam';

export type NoticeAudience = 'all' | 'teachers' | 'guardians';

/** Exam term within an academic year. Legacy results without a term are annual. */
export type ExamTerm = 'first' | 'second' | 'annual';

export type GuardianMessageType = 'notice' | 'dues' | 'result' | 'general';

export type ActiveTab =
  | 'overview'
  | 'routine'
  | 'holidays'
  | 'daily_log'
  | 'classes'
  | 'students'
  | 'missing_docs'
  | 'fees'
  | 'accounts'
  | 'reports'
  | 'results'
  | 'messages'
  | 'voice_alerts'
  | 'change_requests'
  | 'complaints'
  | 'settings';

export const FIELD_LIMITS = {
  MADRASA_NAME_MAX: 160,
  ACADEMIC_YEAR_MAX: 20,
  STAFF_EMAILS_MAX: 20,
  CLASS_NAME_MAX: 80,
  TARGET_SEATS_MAX: 1000,
  PREVIOUS_COUNT_MAX: 1000,
  DOC_NAME_MAX: 120,
  APPLICABLE_CLASSES_MAX: 20,
  ADMISSION_NO_MAX: 40,
  STUDENT_NAME_MAX: 120,
  FATHER_NAME_MAX: 120,
  MOTHER_NAME_MAX: 120,
  BIRTH_DATE_MAX: 30,
  BIRTH_REG_NO_MAX: 40,
  BLOOD_GROUP_MAX: 10,
  SECTION_MAX: 40,
  GUARDIAN_NAME_MAX: 120,
  GUARDIAN_RELATION_MAX: 60,
  GUARDIAN_PHONE_MAX: 25,
  ADDRESS_MAX: 300,
  ADMISSION_DATE_MAX: 30,
  SUBMITTED_DOCS_MAX: 40,
  NOTES_MAX: 500,
  SUBJECT_NAME_MAX: 120,
  SUBJECT_CODE_MAX: 20,
  FEE_MAX: 200000,
  RECEIPT_NO_MAX: 40,
  FEE_NOTES_MAX: 300,
  ROOM_MAX: 40,
  HOLIDAY_TITLE_MAX: 160,
  NOTICE_BODY_MAX: 1000,
} as const;

/**
 * Client-side workspace profile.
 *
 * Credential material deliberately does not belong in this model: there is
 * no staff/admin PIN, PIN hash, password, token, or update-source override
 * (such as a mutable GitHub repo) here. Firebase Auth proves identity and
 * Firestore Rules authorize by UID; legacy Firestore fields with those names
 * are stripped by the service layer when a record is read.
 */
export interface Workspace {
  id: string;
  madrasaNameBn: string;
  madrasaNameEn: string;
  academicYear: string;
  hijriOffsetDays?: number;
  /** Firebase Auth UID of the workspace owner; the bootstrap-admin key. */
  ownerId: string;
  /** Display/migration aid only — never an authorization check by itself. */
  ownerEmail: string;
  /**
   * Legacy/display list kept for migration and older UI. Authorization must
   * come from members/{uid}, not from membership of this email list.
   */
  staffEmails: string[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type MemberStatus = 'active' | 'suspended';

export type GuardianStatus = 'active' | 'suspended';

export type GuardianLinkStatus = 'pending' | 'approved' | 'revoked';

export type MemberInviteStatus = 'pending' | 'claimed' | 'revoked';

/**
 * Staff authorization record. The Firestore document id is the member's
 * Firebase Auth UID (`workspaces/{workspaceId}/members/{uid}`), so `id`
 * and `uid` are the same value for every record written by the new service.
 * Legacy email-keyed documents are surfaced only so an admin can migrate
 * them; they grant nothing under UID-based rules.
 */
export interface WorkspaceMember {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: StaffRole;
  assignedClassIds: string[];
  status: MemberStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/**
 * Pending staff invitation, stored at memberInvites/{emailId} until the
 * invitee signs in with a verified email and claims it, at which point a
 * members/{uid} record is created. An invite alone grants no access.
 */
export interface MemberInvite {
  id: string;
  email: string;
  displayName: string;
  role: StaffRole;
  assignedClassIds: string[];
  status: MemberInviteStatus;
  invitedByUid: string;
  claimedByUid?: string;
  claimedAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type AccessRequestStatus = 'pending' | 'approved' | 'rejected';

/**
 * Self-service request created by a signed-in (non-anonymous) user awaiting
 * 1-tap Admin approval, stored at accessRequests/{uid}. Lets admins approve
 * new teachers/admins directly without email-verification deadlocks or UID copying.
 */
export interface StaffAccessRequest {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  requestedRole: StaffRole;
  note?: string;
  status: AccessRequestStatus;
  reviewedByUid?: string | null;
  reviewedAt?: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/** Guardian identity record at guardians/{uid} (document id === uid). */
export interface GuardianProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  status: GuardianStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/**
 * Guardian-to-student link at guardianLinks/{guardianUid}_{studentId}.
 * Only `status: 'approved'` links grant access to that student.
 */
export interface GuardianLink {
  id: string;
  guardianUid: string;
  studentId: string;
  relation: string;
  status: GuardianLinkStatus;
  /** Approving admin/staff UID; null unless status is 'approved'. */
  approvedBy: string | null;
  approvedAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/** Mobile+roll guardian access at guardianAccess/{sha256(phone|roll)}. */
export interface GuardianAccessRecord {
  id: string;
  studentIds: string[];
  students: Array<{ studentId: string; nameBn: string; nameEn: string; classId: string; classRoll: number }>;
  status: 'active';
  updatedByUid: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/** Anonymous guardian session bound to one guardianAccess document. */
export interface GuardianSession {
  id: string;
  uid: string;
  accessId: string;
  studentIds: string[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type AccessKind =
  | 'admin'
  | 'head_teacher'
  | 'moderator'
  | 'class_teacher'
  | 'teacher'
  | 'guardian'
  | 'none';

export type AccessStatus = 'active' | 'pending' | 'suspended' | 'none';

/**
 * Result of resolving a signed-in UID against member/guardian records.
 * Staff membership is checked first; an approved guardian link is only
 * considered when there is no staff member record for the UID.
 */
export interface AccessProfile {
  uid: string;
  email: string;
  displayName: string;
  kind: AccessKind;
  portalRole: ActivePortalRole;
  status: AccessStatus;
  member: WorkspaceMember | null;
  guardian: GuardianProfile | null;
  /** All links for the UID, including pending/revoked, for UI messaging. */
  guardianLinks: GuardianLink[];
  /** Student ids reachable through approved guardian links. */
  studentIds: string[];
  /**
   * Classes where a teacher may edit academic work (results/subjects).
   * This is an edit scope only: active teachers may read academic data for
   * every class. Empty for other kinds.
   */
  assignedClassIds: string[];
  isAdmin: boolean;
  isStaff: boolean;
  isGuardian: boolean;
  /** Machine-readable explanation when kind is 'none'. */
  reason?:
    | 'no_member_or_guardian_link'
    | 'member_suspended'
    | 'guardian_suspended'
    | 'guardian_link_pending'
    | 'guardian_link_revoked';
}

export type ResolvedAccess = AccessProfile;

export interface AcademicClass {
  id: string;
  nameBn: string;
  nameEn: string;
  level: ClassLevel;
  order: number;
  targetSeats: number;
  previousCount?: number;
  monthlyFee?: number;
  admissionFee?: number;
  sessionFee?: number;
  developmentFee?: number;
  examFee?: number;
  updatedAt: Timestamp | null;
}

export interface DocumentType {
  id: string;
  nameBn: string;
  nameEn: string;
  isRequired: boolean;
  applicableClassIds: string[];
  order: number;
  updatedAt: Timestamp | null;
}

export type SiblingFeeRole = 'auto' | 'full' | 'half';

export interface StudentAdmission {
  id: string;
  admissionNo: string;
  classRoll?: number;
  studentType?: StudentType;
  nameBn: string;
  nameEn: string;
  fatherName?: string;
  motherName?: string;
  birthDate?: string;
  birthRegNo?: string;
  bloodGroup?: string;
  classId: string;
  section: string;
  guardianName: string;
  guardianRelation?: string;
  guardianPhone: string;
  guardianPhone2?: string;
  siblingGroupId?: string;
  siblingFeeRole?: SiblingFeeRole;
  address?: string;
  admissionDate: string; // YYYY-MM-DD
  hijriDateLabel?: string;
  entryTime24?: string;
  submittedDocIds: string[];
  docStatus: DocStatus;
  notes: string;
  academicYear?: string;
  enrollmentStatus?: EnrollmentStatus;
  currentEnrollmentId?: string;
  /** Snapshot of prior class/year before promotion so historical records stay intact and rollback is exact. */
  promotedFromClassId?: string;
  promotedFromRoll?: number;
  promotedFromYear?: string;
  promotedToYear?: string;
  promotedAt?: string;
  promotedFromStudentType?: StudentType;
  previousEnrollmentId?: string;
  promotionBatchId?: string;
  /** When archived/deleted — restorable from Admin trash for 30 days. */
  archivedAt?: Timestamp | string | null;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/**
 * Teacher-safe student directory record at studentDirectory/{studentId}.
 *
 * Firestore Rules cannot hide individual fields inside a document, so the
 * full students/{studentId} record (guardian phone, address, birth
 * registration, parents, notes, sibling/fee hints) is never readable by
 * teachers. This denormalized record contains only basic academic fields
 * that every active teacher may read for every class. Office staff keep it
 * in sync whenever a student is created, updated, promoted, restored, or
 * removed; it grants no edit rights by itself.
 */
export interface StudentDirectoryEntry {
  id: string;
  studentId: string;
  admissionNo: string;
  classRoll?: number;
  studentType?: StudentType;
  nameBn: string;
  nameEn: string;
  classId: string;
  section: string;
  admissionDate: string;
  submittedDocIds: string[];
  docStatus: DocStatus;
  academicYear?: string;
  enrollmentStatus?: EnrollmentStatus;
  currentEnrollmentId?: string;
  promotedFromClassId?: string;
  promotedFromRoll?: number;
  promotedFromYear?: string;
  promotedToYear?: string;
  promotedAt?: string;
  promotedFromStudentType?: StudentType;
  previousEnrollmentId?: string;
  promotionBatchId?: string;
  updatedAt: Timestamp | null;
}

/**
 * Immutable academic-year enrollment segment/event. Corrections and later
 * years are new records; previousEnrollmentId links the chain. Basic fields
 * only, so teachers and linked guardians can read it safely.
 */
export interface StudentEnrollmentHistory {
  id: string;
  studentId: string;
  academicYear: string;
  classId: string;
  section: string;
  classRoll?: number;
  studentType: StudentType;
  status: EnrollmentStatus;
  eventType: EnrollmentEventType;
  startDate: string;
  endDate: string;
  previousEnrollmentId: string;
  changedByUid: string;
  reason: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface StudentFormPayload {
  admissionNo: string;
  classRoll: number;
  studentType: StudentType;
  nameBn: string;
  nameEn: string;
  fatherName: string;
  motherName: string;
  birthDate: string;
  birthRegNo: string;
  bloodGroup: string;
  classId: string;
  section: string;
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  guardianPhone2: string;
  siblingGroupId?: string;
  siblingFeeRole?: SiblingFeeRole;
  address: string;
  admissionDate: string;
  submittedDocIds: string[];
  notes: string;
}

export interface ExamSubject {
  id: string;
  classId: string;
  code: string;
  nameBn: string;
  nameEn: string;
  fullMarks: number;
  writtenMarks: number;
  mcqMarks: number;
  oralPracticalMarks: number;
  passMarks: number;
  order: number;
  isOptional?: boolean;
  updatedAt: Timestamp | null;
}

export interface SubjectMarkEntry {
  written: number;
  mcq: number;
  oral: number;
  total: number;
  /** True when the teacher entered the subject total directly in one
   * box instead of written/MCQ/oral parts; total is then the entered
   * value (clamped to full marks) and parts stay 0. Absent on legacy
   * part-based entries. */
  directTotal?: boolean;
}

export interface ExamResult {
  id: string;
  examYear: string;
  /** Missing on legacy records; treated as 'annual' (the only old exam). */
  term?: ExamTerm;
  examTitle: string;
  studentId: string;
  classId: string;
  marksBySubject: Record<string, SubjectMarkEntry>;
  totalObtained: number;
  totalFullMarks: number;
  /** totalObtained / totalFullMarks as a percentage, stored on save/publish. */
  averagePercent?: number;
  gpa: number;
  letterGrade: LetterGrade;
  passed: boolean;
  /**
   * Guardians may read a result only when published === true (enforced in
   * Firestore Rules). Legacy records have no flag; the one-tap backfill
   * copies them to the term-scoped id with published: true because they
   * were already guardian-visible before this field existed.
   */
  published?: boolean;
  publishedAt?: Timestamp | null;
  /** Class merit position stamped at publish time; null when not ranked. */
  meritPosition?: number | null;
  updatedBy: string;
  updatedAt: Timestamp | null;
  /** In-memory monotonic timestamp of a freshly saved optimistic/pending write (never persisted to Firestore). */
  localSavedAtMs?: number;
}

/**
 * One guardian message document per recipient student at
 * guardianMessages/{messageId}. Fan-out (instead of one broadcast doc) is
 * what lets Firestore Rules prove a guardian may read only their linked
 * child's copy, and lets dues/result bodies carry that child's own figures
 * without exposing them to anyone else. Messages are immutable; read state
 * lives in GuardianMessageRead receipts so several guardians of one child
 * each track their own unread state.
 */
export interface GuardianMessage {
  id: string;
  studentId: string;
  classId: string;
  type: GuardianMessageType;
  titleBn: string;
  bodyBn: string;
  /** Groups the per-student copies created by one send action. */
  batchId: string;
  senderUid: string;
  senderName: string;
  senderRole: StaffRole;
  dateKey: string; // YYYY-MM-DD
  createdAt: Timestamp | null;
}

export interface GuardianMessagePayload {
  studentId: string;
  classId: string;
  type: GuardianMessageType;
  titleBn: string;
  bodyBn: string;
}

/** Read receipt at guardianMessageReads/{messageId}_{guardianUid}. */
export interface GuardianMessageRead {
  id: string;
  messageId: string;
  studentId: string;
  guardianUid: string;
  readAt: Timestamp | null;
}

export interface DailyLog {
  id: string;
  dateKey: string; // YYYY-MM-DD
  time24: string; // HH:mm
  hijriDateLabel: string;
  weekdayBn: string;
  weekdayAr: string;
  actionType:
    | 'admission'
    | 'document'
    | 'exam'
    | 'fee'
    | 'routine'
    | 'holiday'
    | 'notice'
    | 'message'
    | 'accounts'
    | 'settings';
  classId: string;
  studentId: string;
  studentName: string;
  summaryBn: string;
  summaryEn: string;
  /** Display label kept for older records/UI; not an identity proof. */
  actorEmail: string;
  /** Firebase Auth UID of the actor, when the write was authenticated. */
  actorUid?: string;
  createdAt: Timestamp | null;
}

export type ActivityScope = 'academic' | 'office' | 'system' | 'self';

export type ActivityActorRole =
  | 'admin'
  | 'head_teacher'
  | 'moderator'
  | 'class_teacher'
  | 'teacher'
  | 'guardian'
  | 'viewer';

export type ActivityModuleKey =
  | 'auth'
  | 'overview'
  | 'classes'
  | 'students'
  | 'missing_docs'
  | 'results'
  | 'routine'
  | 'holidays'
  | 'notices'
  | 'messages'
  | 'fees'
  | 'accounts'
  | 'reports'
  | 'cards'
  | 'settings'
  | 'backup';

export type ActivityActionType =
  | 'login'
  | 'logout'
  | 'admission'
  | 'student_edit'
  | 'student_archive'
  | 'student_restore'
  | 'promotion'
  | 'document'
  | 'exam_subject'
  | 'exam_marks'
  | 'exam_publish'
  | 'exam_schedule'
  | 'admit_print'
  | 'marksheet_print'
  | 'routine'
  | 'holiday'
  | 'notice'
  | 'message'
  | 'guardian_request'
  | 'fee'
  | 'accounts'
  | 'member'
  | 'approval'
  | 'guardian_link'
  | 'settings'
  | 'backup'
  | 'print';

/**
 * Full multi-user audit activity log at workspaces/{wsId}/activityLogs/{logId}.
 * Captures WHO (actorUid/actorName/actorEmail/actorRole), WHEN (dateKey/time24/
 * hijriDateLabel/createdAt), WHERE (moduleKey/locationBn/locationEn/classId),
 * and WHAT (actionType/targetId/targetLabel/summaryBn/summaryEn).
 */
export interface ActivityLog {
  id: string;
  dateKey: string; // YYYY-MM-DD
  time24: string; // HH:mm:ss
  hijriDateLabel: string;
  weekdayBn: string;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  actorRole: ActivityActorRole;
  authMethod?: string;
  moduleKey: ActivityModuleKey;
  locationBn: string;
  locationEn: string;
  classId: string;
  actionType: ActivityActionType;
  targetId: string;
  targetLabel: string;
  summaryBn: string;
  summaryEn: string;
  scope: ActivityScope;
  createdAt: Timestamp | null;
}

export type FeeEntryType = 'payment' | 'void' | 'refund' | 'waiver' | 'adjustment';
export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'bank' | 'other';

export interface FeePayment {
  id: string;
  /** Ledger entry kind. Missing on legacy records means a normal payment. */
  entryType?: FeeEntryType;
  studentId: string;
  classId: string;
  feeType: FeeType;
  periodKey: string;
  periodLabelBn: string;
  periodLabelEn: string;
  /** Fee snapshot at entry time; later rate changes do not rewrite history. */
  expectedAmount: number;
  baseAmount?: number;
  discountAmount?: number;
  waiverAmount?: number;
  /** Signed: void/refund entries are negative, payments positive. */
  paidAmount: number;
  receiptNo: string;
  receiptNumber?: number;
  paymentMethod?: PaymentMethod;
  receivedByUid?: string;
  idempotencyKey?: string;
  originalPaymentId?: string;
  reason?: string;
  dateKey: string;
  hijriDateLabel: string;
  collectedBy: string;
  notes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FeePaymentPayload {
  entryType?: FeeEntryType;
  studentId: string;
  classId: string;
  feeType: FeeType;
  periodKey: string;
  periodLabelBn: string;
  periodLabelEn: string;
  expectedAmount: number;
  baseAmount?: number;
  discountAmount?: number;
  waiverAmount?: number;
  paidAmount: number;
  /** Ignored for new entries: the server transaction assigns a unique receipt. */
  receiptNo?: string;
  paymentMethod?: PaymentMethod;
  idempotencyKey?: string;
  originalPaymentId?: string;
  reason?: string;
  dateKey: string;
  notes: string;
}

export interface FeePaymentResult {
  id: string;
  receiptNo: string;
  duplicate: boolean;
  /** True when saved on-device offline, awaiting network replay. */
  queued?: boolean;
}

export interface RoutineEntry {
  id: string;
  dayOfWeek: WeekdayKey;
  periodOrder: number;
  startTime: string;
  endTime: string;
  classId: string;
  subjectBn: string;
  subjectEn: string;
  teacherName: string;
  teacherEmail: string;
  room: string;
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export interface RoutineEntryPayload {
  dayOfWeek: WeekdayKey;
  periodOrder: number;
  startTime: string;
  endTime: string;
  classId: string;
  subjectBn: string;
  subjectEn: string;
  teacherName: string;
  teacherEmail: string;
  room: string;
}

export interface HolidayEntry {
  id: string;
  titleBn: string;
  titleEn: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  category: HolidayCategory;
  notes: string;
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export interface HolidayEntryPayload {
  titleBn: string;
  titleEn: string;
  startDate: string;
  endDate: string;
  category: HolidayCategory;
  notes: string;
}

export interface NoticeEntry {
  id: string;
  titleBn: string;
  titleEn: string;
  bodyBn: string;
  audience: NoticeAudience;
  dateKey: string;
  isPinned: boolean;
  postedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface NoticeEntryPayload {
  titleBn: string;
  titleEn: string;
  bodyBn: string;
  audience: NoticeAudience;
  dateKey: string;
  isPinned: boolean;
}

// ---------- Madrasa income & expense (আয়-ব্যয়) ----------
export type AccountEntryKind = 'income' | 'expense';
/**
 * Built-in income/expense heads chosen by the madrasa. Legacy heads
 * (donation/zakat/salary/utilities/food/books/other_expense) stay in the
 * type only so old entries keep displaying and can still be voided; the
 * UI no longer offers them. Office-added heads use `custom:{id}` keys.
 */
export type AccountCategory =
  | 'tuition'
  | 'admission_fee'
  | 'annual_exam_fee'
  | 'term_exam_fee'
  | 'weekly_exam_fee'
  | 'other_income'
  | 'teacher_salary'
  | 'staff_salary'
  | 'electricity'
  | 'internet'
  | 'rent'
  | 'maintenance'
  | 'furniture'
  | 'books_stationery'
  | 'exam'
  | 'event'
  | 'donation'
  | 'zakat'
  | 'salary'
  | 'utilities'
  | 'food'
  | 'books'
  | 'other_expense'
  | (string & {});

/** Office-added income/expense head at accountCategories/{id}. */
export interface AccountCustomCategory {
  id: string;
  kind: AccountEntryKind;
  nameBn: string;
  createdByUid: string;
  createdAt: Timestamp | null;
}

/**
 * One immutable income/expense record at accountEntries/{id}. Mistakes are
 * corrected with a separate void entry (entryType 'void', originalEntryId
 * pointing back) — never by editing or deleting, so the monthly balance
 * always reconciles with the audit log.
 */
export interface AccountEntry {
  id: string;
  entryType: 'entry' | 'void';
  kind: AccountEntryKind;
  category: AccountCategory;
  /** Snapshot label so custom/legacy heads always display correctly. */
  categoryLabelBn?: string;
  amount: number;
  dateKey: string; // YYYY-MM-DD
  method: PaymentMethod;
  notes: string;
  recordedByUid: string;
  recordedByName: string;
  originalEntryId?: string;
  reason?: string;
  createdAt: Timestamp | null;
}

export interface AccountEntryPayload {
  kind: AccountEntryKind;
  category: AccountCategory;
  categoryLabelBn?: string;
  amount: number;
  dateKey: string;
  method: PaymentMethod;
  notes: string;
}

// ---------- v2.00 Exam Schedule & Guardian Request Box ----------
export interface ExamScheduleEntry {
  id: string;
  examYear: string;
  term: ExamTerm;
  classId: string;
  dateKey: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  subjectBn: string;
  subjectEn: string;
  room: string;
  updatedAt: Timestamp | null;
}

export interface ExamSchedulePayload {
  examYear: string;
  term: ExamTerm;
  classId: string;
  dateKey: string;
  startTime: string;
  endTime: string;
  subjectBn: string;
  subjectEn: string;
  room: string;
}

export type GuardianRequestType = 'feedback' | 'complaint' | 'inquiry' | 'document';
export type GuardianRequestStatus = 'pending' | 'reviewed' | 'resolved';

export interface GuardianRequest {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  guardianUid: string;
  guardianName: string;
  type: GuardianRequestType;
  subject: string;
  message: string;
  status: GuardianRequestStatus;
  replyText: string;
  repliedByName: string;
  repliedByUid: string;
  repliedAt: Timestamp | null;
  dateKey: string; // YYYY-MM-DD
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface GuardianRequestPayload {
  studentId: string;
  studentName: string;
  classId: string;
  guardianName: string;
  type: GuardianRequestType;
  subject: string;
  message: string;
}

// ---------- Teacher Panel & Round Meeting Board ----------
export interface TeacherProfile {
  id: string;
  name: string;
  duty: string;
  assignedClassLabel?: string;
  phone?: string;
  order: number;
  active: boolean;
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export interface TeacherProfilePayload {
  name: string;
  duty: string;
  assignedClassLabel?: string;
  phone?: string;
  order: number;
  active: boolean;
}

export type MeetingNoteCategory = 'discussion' | 'decision' | 'task';
export type MeetingNoteStatus = 'open' | 'done';

export interface MeetingNote {
  id: string;
  title: string;
  body: string;
  category: MeetingNoteCategory;
  status: MeetingNoteStatus;
  authorUid: string;
  authorName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface MeetingNotePayload {
  title: string;
  body: string;
  category: MeetingNoteCategory;
}

// ---------- Cross-Class Change Requests & Approvals ----------
export type ClassChangeRequestType =
  | 'student_add'
  | 'student_edit'
  | 'exam_result'
  | 'routine_note';

export type ClassChangeRequestStatus = 'pending' | 'approved' | 'rejected';

export interface ClassChangeRequest {
  id: string;
  requestType: ClassChangeRequestType;
  targetClassId: string;
  targetId: string;
  targetLabel: string;
  reason: string;
  changedFields: string[];
  beforeSnapshot: Record<string, unknown>;
  proposedPayload: Record<string, unknown>;
  requestedByUid: string;
  requestedByName: string;
  requestedByRole: string;
  status: ClassChangeRequestStatus;
  reviewedByUid: string;
  reviewedByName: string;
  reviewNote: string;
  reviewedAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ClassChangeRequestPayload {
  requestType: ClassChangeRequestType;
  targetClassId: string;
  targetId?: string;
  targetLabel: string;
  reason: string;
  changedFields: string[];
  beforeSnapshot: Record<string, unknown>;
  proposedPayload: Record<string, unknown>;
  requestedByUid: string;
  requestedByName: string;
  requestedByRole: string;
}

// ---------- Truly Anonymous Teacher Complaint Center ----------
export type TeacherComplaintCategory =
  | 'academic'
  | 'admin'
  | 'behavior'
  | 'environment'
  | 'other';

export type TeacherComplaintStatus = 'open' | 'reviewing' | 'resolved';

/**
 * Strictly zero-identity model: NO authorUid, authorName, authorEmail,
 * createdBy, updatedBy, or repliedBy fields are ever stored.
 */
export interface TeacherComplaint {
  id: string;
  category: TeacherComplaintCategory;
  subject: string;
  message: string;
  status: TeacherComplaintStatus;
  adminReply: string;
  dateKey: string; // YYYY-MM-DD only
  repliedAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface TeacherComplaintPayload {
  category: TeacherComplaintCategory;
  subject: string;
  message: string;
}

// ---------- Fee Discount / Waiver Approval Requests ----------
export type FeeDiscountRequestStatus = 'pending' | 'approved' | 'rejected';

export interface FeeDiscountRequest {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  feeType: FeeType;
  periodKey: string;
  periodLabelBn: string;
  periodLabelEn: string;
  baseAmount: number;
  requestedDiscount: number;
  reason: string;
  requestedByUid: string;
  requestedByName: string;
  requestedByRole: string;
  status: FeeDiscountRequestStatus;
  reviewedByUid: string;
  reviewedByName: string;
  reviewNote: string;
  approvedPaymentId: string;
  reviewedAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FeeDiscountRequestPayload {
  studentId: string;
  studentName: string;
  classId: string;
  feeType: FeeType;
  periodKey: string;
  periodLabelBn: string;
  periodLabelEn: string;
  baseAmount: number;
  requestedDiscount: number;
  reason: string;
  requestedByUid: string;
  requestedByName: string;
  requestedByRole: string;
}

