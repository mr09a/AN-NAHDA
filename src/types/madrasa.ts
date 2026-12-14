import type { Timestamp } from 'firebase/firestore';

export type LangMode = 'bn' | 'en';

export type ClassLevel = 'pre_primary' | 'ebtedayee' | 'dakhil';

export type DocStatus = 'complete' | 'partial' | 'pending';

export type StudentType = 'existing' | 'new';

export type StaffRole = 'admin' | 'moderator' | 'teacher';

export type ActivePortalRole =
  | 'admin'
  | 'moderator'
  | 'class_teacher'
  | 'subject_teacher'
  | 'guardian'
  | 'viewer';

export type LetterGrade = 'A+' | 'A' | 'A-' | 'B' | 'C' | 'D' | 'F';

export type FeeType = 'monthly' | 'exam' | 'admission';

export type WeekdayKey = 'sat' | 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri';

export type HolidayCategory = 'govt' | 'islamic' | 'madrasa' | 'exam';

export type NoticeAudience = 'all' | 'teachers' | 'guardians';

export type ActiveTab =
  | 'overview'
  | 'routine'
  | 'holidays'
  | 'daily_log'
  | 'classes'
  | 'students'
  | 'missing_docs'
  | 'fees'
  | 'results'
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

export interface Workspace {
  id: string;
  madrasaNameBn: string;
  madrasaNameEn: string;
  academicYear: string;
  hijriOffsetDays?: number;
  staffPin?: string;
  adminPin?: string;
  staffPinHash?: string;
  adminPinHash?: string;
  githubRepo?: string;
  ownerId: string;
  ownerEmail: string;
  staffEmails: string[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface WorkspaceMember {
  id: string;
  email: string;
  displayName: string;
  role: StaffRole;
  assignedClassIds: string[];
  accessPin?: string;
  accessPinHash?: string;
  updatedAt: Timestamp | null;
}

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
  createdBy: string;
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
  updatedAt: Timestamp | null;
}

export interface SubjectMarkEntry {
  written: number;
  mcq: number;
  oral: number;
  total: number;
}

export interface ExamResult {
  id: string;
  examYear: string;
  examTitle: string;
  studentId: string;
  classId: string;
  marksBySubject: Record<string, SubjectMarkEntry>;
  totalObtained: number;
  totalFullMarks: number;
  gpa: number;
  letterGrade: LetterGrade;
  passed: boolean;
  updatedBy: string;
  updatedAt: Timestamp | null;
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
    | 'settings';
  classId: string;
  studentId: string;
  studentName: string;
  summaryBn: string;
  summaryEn: string;
  actorEmail: string;
  createdAt: Timestamp | null;
}

export interface FeePayment {
  id: string;
  studentId: string;
  classId: string;
  feeType: FeeType;
  periodKey: string;
  periodLabelBn: string;
  periodLabelEn: string;
  expectedAmount: number;
  paidAmount: number;
  receiptNo: string;
  dateKey: string;
  hijriDateLabel: string;
  collectedBy: string;
  notes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FeePaymentPayload {
  studentId: string;
  classId: string;
  feeType: FeeType;
  periodKey: string;
  periodLabelBn: string;
  periodLabelEn: string;
  expectedAmount: number;
  paidAmount: number;
  receiptNo: string;
  dateKey: string;
  notes: string;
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
