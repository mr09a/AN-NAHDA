import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  orderBy,
  where,
  writeBatch,
} from 'firebase/firestore';
import { normalizeGithubRepo } from './appVersion';
import { getDualCalendarSnapshot } from './calendar';
import { getBoardSubjectsForClass } from './curriculum';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  hashPin,
  sanitizeBackupClass,
  sanitizeBackupDailyLog,
  sanitizeBackupDocType,
  sanitizeBackupFeePayment,
  sanitizeBackupHoliday,
  sanitizeBackupMember,
  sanitizeBackupNotice,
  sanitizeBackupResult,
  sanitizeBackupRoutine,
  sanitizeBackupStudent,
  sanitizeBackupSubject,
  sanitizeCsvCell,
  sanitizePlainRecord,
} from './security';
import {
  computeDocStatus,
  DEFAULT_2026_HOLIDAYS,
  DEFAULT_ALIA_CLASSES,
  DEFAULT_ALIA_ROUTINE_TEMPLATE,
  DEFAULT_DOCUMENTS,
  getApplicableDocs,
  getMissingDocs,
  toLatinDigits,
  WEEKDAY_OPTIONS,
} from './i18n';
import {
  FIELD_LIMITS,
  type AcademicClass,
  type ClassLevel,
  type DailyLog,
  type DocumentType,
  type ExamResult,
  type ExamSubject,
  type FeePayment,
  type FeePaymentPayload,
  type HolidayEntry,
  type HolidayEntryPayload,
  type LangMode,
  type NoticeEntry,
  type NoticeEntryPayload,
  type RoutineEntry,
  type RoutineEntryPayload,
  type StaffRole,
  type StudentAdmission,
  type StudentFormPayload,
  type Workspace,
  type WorkspaceMember,
} from '../types/madrasa';

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function generateCleanId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export function emailToMemberId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
}

export const WORKSPACE_CACHE_KEY = 'annahda_workspace_cache_v1';

export function getCachedWorkspace(): Workspace | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(WORKSPACE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Workspace>;
    if (!parsed || typeof parsed.id !== 'string' || !parsed.madrasaNameBn) {
      return null;
    }
    return {
      id: parsed.id,
      madrasaNameBn: parsed.madrasaNameBn,
      madrasaNameEn: parsed.madrasaNameEn || 'An-Nahda Global Model Madrasa',
      academicYear: parsed.academicYear || String(new Date().getFullYear()),
      hijriOffsetDays: typeof parsed.hijriOffsetDays === 'number' ? parsed.hijriOffsetDays : 0,
      githubRepo: parsed.githubRepo,
      ownerId: parsed.ownerId || 'admin-system',
      ownerEmail: parsed.ownerEmail || 'aaalamin804@gmail.com',
      staffEmails: Array.isArray(parsed.staffEmails) ? parsed.staffEmails : ['aaalamin804@gmail.com'],
      createdAt: null,
      updatedAt: null,
    };
  } catch {
    return null;
  }
}

export function cacheWorkspace(ws: Workspace): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      WORKSPACE_CACHE_KEY,
      JSON.stringify({
        id: ws.id,
        madrasaNameBn: ws.madrasaNameBn,
        madrasaNameEn: ws.madrasaNameEn,
        academicYear: ws.academicYear,
        hijriOffsetDays: ws.hijriOffsetDays ?? 0,
        githubRepo: ws.githubRepo,
        ownerId: ws.ownerId,
        ownerEmail: ws.ownerEmail,
        staffEmails: ws.staffEmails,
      })
    );
  } catch {
    // ignore storage errors
  }
}

export async function findOrCreateDefaultWorkspace(): Promise<Workspace> {
  const workspaceId = 'madrasa-annahda-global';
  const wsRef = doc(db, 'workspaces', workspaceId);
  const ownerEmail = 'aaalamin804@gmail.com';

  try {
    const snap = await getDoc(wsRef);
    if (snap.exists()) {
      const ws = { id: snap.id, ...(snap.data() as Omit<Workspace, 'id'>) };
      cacheWorkspace(ws);
      return ws;
    }
  } catch {
    // If get fails, try query or create
  }

  try {
    const snap = await getDocs(query(collection(db, 'workspaces'), limit(5)));
    if (!snap.empty) {
      const d = snap.docs[0];
      const ws = { id: d.id, ...(d.data() as Omit<Workspace, 'id'>) };
      cacheWorkspace(ws);
      return ws;
    }
  } catch {
    // If list fails, create default
  }

  try {
    await setDoc(wsRef, {
      madrasaNameBn: 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা',
      madrasaNameEn: 'An-Nahda Global Model Madrasa',
      academicYear: String(new Date().getFullYear()),
      hijriOffsetDays: 0,
      ownerId: 'admin-system',
      ownerEmail,
      staffEmails: [ownerEmail, 'admin@annahda.edu'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaces/${workspaceId}`);
  }

  const batch = writeBatch(db);

  for (const cls of DEFAULT_ALIA_CLASSES) {
    const classRef = doc(db, 'workspaces', workspaceId, 'classes', cls.id);
    batch.set(classRef, {
      nameBn: cls.nameBn,
      nameEn: cls.nameEn,
      level: cls.level,
      order: cls.order,
      targetSeats: cls.targetSeats,
      previousCount: cls.previousCount,
      monthlyFee: cls.monthlyFee,
      admissionFee: cls.admissionFee,
      examFee: cls.examFee,
      updatedAt: serverTimestamp(),
    });
  }

  for (const docItem of DEFAULT_DOCUMENTS) {
    const docRef = doc(db, 'workspaces', workspaceId, 'documentTypes', docItem.id);
    batch.set(docRef, {
      nameBn: docItem.nameBn,
      nameEn: docItem.nameEn,
      isRequired: docItem.isRequired,
      applicableClassIds: docItem.applicableClassIds,
      order: docItem.order,
      updatedAt: serverTimestamp(),
    });
  }

  const ownerMemberId = emailToMemberId(ownerEmail);
  batch.set(doc(db, 'workspaces', workspaceId, 'members', ownerMemberId), {
    email: ownerEmail,
    displayName: 'প্রধান প্রিন্সিপাল / অ্যাডমিন',
    role: 'admin',
    assignedClassIds: [],
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/seed`);
  }

  const createdWs: Workspace = {
    id: workspaceId,
    madrasaNameBn: 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা',
    madrasaNameEn: 'An-Nahda Global Model Madrasa',
    academicYear: String(new Date().getFullYear()),
    hijriOffsetDays: 0,
    ownerId: 'admin-system',
    ownerEmail,
    staffEmails: [ownerEmail],
    createdAt: null,
    updatedAt: null,
  };
  cacheWorkspace(createdWs);
  return createdWs;
}

export async function updateWorkspaceProfile(
  workspaceId: string,
  madrasaNameBn: string,
  madrasaNameEn: string,
  academicYear: string,
  hijriOffsetDays: number,
  staffPin?: string,
  adminPin?: string,
  githubRepo?: string
): Promise<{ staffPinHash?: string; adminPinHash?: string }> {
  const path = `workspaces/${workspaceId}`;
  const safeOffset = Math.max(-2, Math.min(2, Math.round(hijriOffsetDays)));
  const payload: Record<string, unknown> = {
    madrasaNameBn: sanitizeText(madrasaNameBn, FIELD_LIMITS.MADRASA_NAME_MAX) || 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা',
    madrasaNameEn: sanitizeText(madrasaNameEn, FIELD_LIMITS.MADRASA_NAME_MAX) || 'An-Nahda Global Model Madrasa',
    academicYear: sanitizeText(academicYear, FIELD_LIMITS.ACADEMIC_YEAR_MAX) || String(new Date().getFullYear()),
    hijriOffsetDays: safeOffset,
    updatedAt: serverTimestamp(),
  };
  let staffPinHash: string | undefined;
  let adminPinHash: string | undefined;

  if (staffPin !== undefined && staffPin.trim().length > 0) {
    staffPinHash = await hashPin(workspaceId, sanitizeText(staffPin, 32));
    payload.staffPinHash = staffPinHash;
    payload.staffPin = deleteField();
  }
  if (adminPin !== undefined && adminPin.trim().length > 0) {
    adminPinHash = await hashPin(workspaceId, sanitizeText(adminPin, 32));
    payload.adminPinHash = adminPinHash;
    payload.adminPin = deleteField();
  }
  if (githubRepo !== undefined) {
    payload.githubRepo = normalizeGithubRepo(githubRepo);
  }
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return { staffPinHash, adminPinHash };
}

export async function saveWorkspaceMember(
  workspaceId: string,
  currentStaffEmails: string[],
  payload: {
    email: string;
    displayName: string;
    role: StaffRole;
    assignedClassIds: string[];
    accessPin?: string;
  }
): Promise<string[]> {
  const normalizedEmail = payload.email.trim().toLowerCase().slice(0, 160);
  const memberId = emailToMemberId(normalizedEmail);
  const memberPath = `workspaces/${workspaceId}/members/${memberId}`;
  const cleanPin = sanitizeText(payload.accessPin || '', 32);

  try {
    const memberData: Record<string, unknown> = {
      email: normalizedEmail,
      displayName: sanitizeText(payload.displayName || normalizedEmail.split('@')[0], 120),
      role: payload.role,
      assignedClassIds: payload.role === 'teacher' ? payload.assignedClassIds.slice(0, 20) : [],
      accessPin: deleteField(),
      updatedAt: serverTimestamp(),
    };
    if (cleanPin.length > 0) {
      memberData.accessPinHash = await hashPin(workspaceId, cleanPin);
    }

    await setDoc(doc(db, 'workspaces', workspaceId, 'members', memberId), memberData, {
      merge: true,
    });

    const nextStaffEmails = Array.from(
      new Set([...currentStaffEmails.map((e) => e.trim().toLowerCase()), normalizedEmail])
    ).slice(0, FIELD_LIMITS.STAFF_EMAILS_MAX);
    await updateDoc(doc(db, 'workspaces', workspaceId), {
      staffEmails: nextStaffEmails,
      updatedAt: serverTimestamp(),
    });
    return nextStaffEmails;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, memberPath);
  }
}

export async function removeWorkspaceMember(
  workspaceId: string,
  currentStaffEmails: string[],
  memberId: string,
  email: string
): Promise<string[]> {
  const memberPath = `workspaces/${workspaceId}/members/${memberId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'members', memberId));
    const normalized = email.trim().toLowerCase();
    const nextStaffEmails = currentStaffEmails.filter((e) => e.toLowerCase() !== normalized);
    await updateDoc(doc(db, 'workspaces', workspaceId), {
      staffEmails: nextStaffEmails,
      updatedAt: serverTimestamp(),
    });
    return nextStaffEmails;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, memberPath);
  }
}

export async function updateClassTargetsAndPrevious(
  workspaceId: string,
  classId: string,
  targetSeats: number,
  previousCount: number
): Promise<void> {
  const path = `workspaces/${workspaceId}/classes/${classId}`;
  const safeTarget = Math.max(0, Math.min(FIELD_LIMITS.TARGET_SEATS_MAX, Math.round(targetSeats)));
  const safePrev = Math.max(0, Math.min(FIELD_LIMITS.PREVIOUS_COUNT_MAX, Math.round(previousCount)));
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'classes', classId), {
      targetSeats: safeTarget,
      previousCount: safePrev,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateClassFeeStructure(
  workspaceId: string,
  classId: string,
  fees: {
    monthlyFee: number;
    admissionFee: number;
    examFee: number;
  }
): Promise<void> {
  const path = `workspaces/${workspaceId}/classes/${classId}`;
  const clampFee = (val: number) =>
    Math.max(0, Math.min(FIELD_LIMITS.FEE_MAX, Math.round(Number.isFinite(val) ? val : 0)));

  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'classes', classId), {
      monthlyFee: clampFee(fees.monthlyFee),
      admissionFee: clampFee(fees.admissionFee),
      examFee: clampFee(fees.examFee),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAcademicClass(
  workspaceId: string,
  classId: string | null,
  payload: {
    nameBn: string;
    nameEn: string;
    level: ClassLevel;
    order: number;
    targetSeats: number;
    previousCount: number;
  }
): Promise<void> {
  const id = classId || generateCleanId('cls');
  const path = `workspaces/${workspaceId}/classes/${id}`;
  const data = {
    nameBn: sanitizeText(payload.nameBn, FIELD_LIMITS.CLASS_NAME_MAX),
    nameEn: sanitizeText(payload.nameEn, FIELD_LIMITS.CLASS_NAME_MAX),
    level: payload.level,
    order: Math.max(1, Math.min(50, Math.round(payload.order))),
    targetSeats: Math.max(0, Math.min(FIELD_LIMITS.TARGET_SEATS_MAX, Math.round(payload.targetSeats))),
    previousCount: Math.max(0, Math.min(FIELD_LIMITS.PREVIOUS_COUNT_MAX, Math.round(payload.previousCount))),
    updatedAt: serverTimestamp(),
  };

  try {
    if (classId) {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'classes', id), data);
    } else {
      await setDoc(doc(db, 'workspaces', workspaceId, 'classes', id), data);
    }
  } catch (error) {
    handleFirestoreError(error, classId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeAcademicClass(
  workspaceId: string,
  classId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/classes/${classId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'classes', classId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveDocumentType(
  workspaceId: string,
  docId: string | null,
  payload: {
    nameBn: string;
    nameEn: string;
    isRequired: boolean;
    applicableClassIds: string[];
    order: number;
  }
): Promise<void> {
  const id = docId || generateCleanId('doc');
  const path = `workspaces/${workspaceId}/documentTypes/${id}`;
  const data = {
    nameBn: sanitizeText(payload.nameBn, FIELD_LIMITS.DOC_NAME_MAX),
    nameEn: sanitizeText(payload.nameEn, FIELD_LIMITS.DOC_NAME_MAX),
    isRequired: Boolean(payload.isRequired),
    applicableClassIds: payload.applicableClassIds.slice(0, FIELD_LIMITS.APPLICABLE_CLASSES_MAX),
    order: Math.max(1, Math.min(100, Math.round(payload.order))),
    updatedAt: serverTimestamp(),
  };

  try {
    if (docId) {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'documentTypes', id), data);
    } else {
      await setDoc(doc(db, 'workspaces', workspaceId, 'documentTypes', id), data);
    }
  } catch (error) {
    handleFirestoreError(error, docId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeDocumentType(
  workspaceId: string,
  docId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/documentTypes/${docId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'documentTypes', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function writeDailyLog(
  workspaceId: string,
  actorEmail: string,
  hijriOffsetDays: number,
  log: {
    actionType: DailyLog['actionType'];
    classId: string;
    studentId: string;
    studentName: string;
    summaryBn: string;
    summaryEn: string;
  }
): Promise<void> {
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const logId = generateCleanId('log');
  const path = `workspaces/${workspaceId}/dailyLogs/${logId}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'dailyLogs', logId), {
      dateKey: cal.dateKey,
      time24: cal.time24,
      hijriDateLabel: cal.hijri.fullBn,
      weekdayBn: cal.gregorian.weekdayBn,
      weekdayAr: cal.hijri.weekdayArBn,
      actionType: log.actionType,
      classId: sanitizeText(log.classId, 64),
      studentId: sanitizeText(log.studentId, 128),
      studentName: sanitizeText(log.studentName, 120),
      summaryBn: sanitizeText(log.summaryBn, 300),
      summaryEn: sanitizeText(log.summaryEn, 300),
      actorEmail: sanitizeText(actorEmail.toLowerCase(), 160),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function syncClassExistingCount(
  workspaceId: string,
  classId: string
): Promise<void> {
  if (!classId) return;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'workspaces', workspaceId, 'students'),
        where('classId', '==', classId),
        where('studentType', '==', 'existing'),
        limit(500)
      )
    );
    await updateDoc(doc(db, 'workspaces', workspaceId, 'classes', classId), {
      previousCount: snap.size,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal background sync
  }
}

export async function saveStudentAdmission(
  workspaceId: string,
  actorName: string,
  studentId: string | null,
  payload: StudentFormPayload,
  docTypes: DocumentType[],
  hijriOffsetDays: number
): Promise<void> {
  const cleanPhone = toLatinDigits(payload.guardianPhone).replace(/\D/g, '');
  if (
    !payload.admissionNo.trim() ||
    !payload.nameBn.trim() ||
    !payload.fatherName.trim() ||
    !payload.motherName.trim() ||
    !payload.classId ||
    !payload.guardianName.trim() ||
    !payload.guardianRelation.trim() ||
    cleanPhone.length < 10 ||
    cleanPhone === '01700000000' ||
    !payload.address.trim()
  ) {
    throw new Error(
      'শিক্ষার্থীর নাম, রোল, ভর্তি নং, পিতা-মাতার নাম, অভিভাবকের নাম-সম্পর্ক, সঠিক মোবাইল নম্বর ও পূর্ণ ঠিকানা বাধ্যতামূলক।'
    );
  }

  const id = studentId || generateCleanId('stu');
  const path = `workspaces/${workspaceId}/students/${id}`;
  const applicableDocs = getApplicableDocs(docTypes, payload.classId);
  const validSubmitted = payload.submittedDocIds
    .filter((dId) => applicableDocs.some((d) => d.id === dId))
    .slice(0, FIELD_LIMITS.SUBMITTED_DOCS_MAX);

  const docStatus = computeDocStatus(validSubmitted, applicableDocs, payload.studentType);
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);

  const baseData = {
    admissionNo: sanitizeText(payload.admissionNo, FIELD_LIMITS.ADMISSION_NO_MAX),
    classRoll: Math.max(1, Math.min(5000, Math.round(payload.classRoll))),
    studentType: payload.studentType,
    nameBn: sanitizeText(payload.nameBn, FIELD_LIMITS.STUDENT_NAME_MAX),
    nameEn: sanitizeText(payload.nameEn, FIELD_LIMITS.STUDENT_NAME_MAX),
    fatherName: sanitizeText(payload.fatherName, FIELD_LIMITS.FATHER_NAME_MAX),
    motherName: sanitizeText(payload.motherName, FIELD_LIMITS.MOTHER_NAME_MAX),
    birthDate: sanitizeText(payload.birthDate, FIELD_LIMITS.BIRTH_DATE_MAX),
    birthRegNo: sanitizeText(toLatinDigits(payload.birthRegNo), FIELD_LIMITS.BIRTH_REG_NO_MAX),
    bloodGroup: sanitizeText(payload.bloodGroup, FIELD_LIMITS.BLOOD_GROUP_MAX),
    classId: payload.classId,
    section: sanitizeText(payload.section, FIELD_LIMITS.SECTION_MAX),
    guardianName: sanitizeText(payload.guardianName, FIELD_LIMITS.GUARDIAN_NAME_MAX),
    guardianRelation: sanitizeText(payload.guardianRelation, FIELD_LIMITS.GUARDIAN_RELATION_MAX) || 'পিতা',
    guardianPhone: sanitizeText(toLatinDigits(payload.guardianPhone), FIELD_LIMITS.GUARDIAN_PHONE_MAX),
    guardianPhone2: sanitizeText(toLatinDigits(payload.guardianPhone2), FIELD_LIMITS.GUARDIAN_PHONE_MAX),
    siblingGroupId: sanitizeText(payload.siblingGroupId || '', 64),
    siblingFeeRole:
      payload.siblingFeeRole === 'full' || payload.siblingFeeRole === 'half'
        ? payload.siblingFeeRole
        : ('auto' as const),
    address: sanitizeText(payload.address, FIELD_LIMITS.ADDRESS_MAX),
    admissionDate: sanitizeText(payload.admissionDate, FIELD_LIMITS.ADMISSION_DATE_MAX) || cal.dateKey,
    hijriDateLabel: cal.hijri.fullBn,
    entryTime24: cal.time24,
    submittedDocIds: validSubmitted,
    docStatus,
    notes: sanitizeText(payload.notes, FIELD_LIMITS.NOTES_MAX),
    updatedAt: serverTimestamp(),
  };

  try {
    let previousClassId: string | null = null;
    const stuRef = doc(db, 'workspaces', workspaceId, 'students', id);

    if (studentId) {
      const existingSnap = await getDoc(stuRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as Partial<StudentAdmission>;
        previousClassId = existingData.classId || null;
        if (existingData.createdAt && existingData.createdBy) {
          await updateDoc(stuRef, baseData);
        } else {
          await setDoc(stuRef, {
            ...baseData,
            createdBy: existingData.createdBy || sanitizeText(actorName, 128) || 'office',
            createdAt: existingData.createdAt || serverTimestamp(),
          });
        }
      } else {
        await setDoc(stuRef, {
          ...baseData,
          createdBy: sanitizeText(actorName, 128) || 'office',
          createdAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(stuRef, {
        ...baseData,
        createdBy: sanitizeText(actorName, 128) || 'office',
        createdAt: serverTimestamp(),
      });
    }

    await syncClassExistingCount(workspaceId, payload.classId);
    if (previousClassId && previousClassId !== payload.classId) {
      await syncClassExistingCount(workspaceId, previousClassId);
    }

    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'admission',
      classId: payload.classId,
      studentId: id,
      studentName: baseData.nameBn,
      summaryBn: studentId
        ? `${baseData.nameBn} (রোল ${baseData.classRoll})-এর তথ্য আপডেট করা হয়েছে`
        : `${baseData.nameBn} (রোল ${baseData.classRoll}) — ${payload.studentType === 'new' ? 'নতুন ভর্তি' : 'পূর্ববর্তী শিক্ষার্থী'} যুক্ত হয়েছে`,
      summaryEn: studentId
        ? `Updated ${baseData.nameEn || baseData.nameBn} (Roll ${baseData.classRoll})`
        : `Added ${baseData.nameEn || baseData.nameBn} (Roll ${baseData.classRoll})`,
    });
  } catch (error) {
    handleFirestoreError(error, studentId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export interface BatchExistingStudentInput {
  classRoll: number;
  nameBn: string;
  fatherName: string;
  motherName: string;
  birthDate?: string;
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  address: string;
}

export async function saveBatchExistingStudents(
  workspaceId: string,
  actorName: string,
  cls: AcademicClass,
  existingStudentsInClass: StudentAdmission[],
  rows: BatchExistingStudentInput[],
  hijriOffsetDays: number
): Promise<number> {
  if (rows.length === 0) return 0;

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const cleanPhone = toLatinDigits(r.guardianPhone).replace(/\D/g, '');
    if (
      !r.nameBn.trim() ||
      !r.fatherName.trim() ||
      !r.motherName.trim() ||
      !r.guardianName.trim() ||
      !r.guardianRelation.trim() ||
      cleanPhone.length < 10 ||
      cleanPhone === '01700000000' ||
      !r.address.trim()
    ) {
      throw new Error(
        `সারি #${i + 1} (রোল ${r.classRoll}): শিক্ষার্থীর নাম, পিতা-মাতার নাম, অভিভাবকের নাম, সঠিক মোবাইল নম্বর ও পূর্ণ ঠিকানা দেওয়া বাধ্যতামূলক।`
      );
    }
  }

  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const batch = writeBatch(db);
  let savedCount = 0;

  const existingMap = new Map<number, StudentAdmission>();
  for (const s of existingStudentsInClass) {
    if (typeof s.classRoll === 'number') {
      existingMap.set(s.classRoll, s);
    }
  }

  // Deduplicate incoming rows by classRoll (latest row wins)
  const dedupedRowsMap = new Map<number, BatchExistingStudentInput>();
  for (const r of rows) {
    const roll = Math.max(1, Math.min(5000, Math.round(r.classRoll)));
    dedupedRowsMap.set(roll, { ...r, classRoll: roll });
  }

  for (const r of dedupedRowsMap.values()) {
    const roll = r.classRoll;
    const matchedExisting = existingMap.get(roll);
    const stuId = matchedExisting ? matchedExisting.id : generateCleanId(`old-${cls.id}-r${roll}`);
    const stuRef = doc(db, 'workspaces', workspaceId, 'students', stuId);

    const recordFields = {
      admissionNo: matchedExisting?.admissionNo || `OLD-${cls.order}-${String(roll).padStart(3, '0')}`,
      classRoll: roll,
      studentType: 'existing' as const,
      nameBn: sanitizeText(r.nameBn, FIELD_LIMITS.STUDENT_NAME_MAX),
      nameEn: sanitizeText(r.nameBn, FIELD_LIMITS.STUDENT_NAME_MAX),
      fatherName: sanitizeText(r.fatherName, FIELD_LIMITS.FATHER_NAME_MAX),
      motherName: sanitizeText(r.motherName, FIELD_LIMITS.MOTHER_NAME_MAX),
      birthDate: sanitizeText(r.birthDate || '', FIELD_LIMITS.BIRTH_DATE_MAX),
      birthRegNo: matchedExisting?.birthRegNo || '',
      bloodGroup: matchedExisting?.bloodGroup || '',
      classId: cls.id,
      section: matchedExisting?.section || '',
      guardianName: sanitizeText(r.guardianName, FIELD_LIMITS.GUARDIAN_NAME_MAX),
      guardianRelation: sanitizeText(r.guardianRelation, FIELD_LIMITS.GUARDIAN_RELATION_MAX) || 'পিতা',
      guardianPhone: sanitizeText(toLatinDigits(r.guardianPhone), FIELD_LIMITS.GUARDIAN_PHONE_MAX),
      guardianPhone2: matchedExisting?.guardianPhone2 || '',
      address: sanitizeText(r.address, FIELD_LIMITS.ADDRESS_MAX),
      admissionDate: matchedExisting?.admissionDate || cal.dateKey,
      hijriDateLabel: matchedExisting?.hijriDateLabel || cal.hijri.fullBn,
      entryTime24: matchedExisting?.entryTime24 || cal.time24,
      submittedDocIds: matchedExisting?.submittedDocIds || [],
      docStatus: 'complete' as const,
      notes: matchedExisting?.notes || 'পূর্ববর্তী শ্রেণির যাচাইকৃত শিক্ষার্থী',
      updatedAt: serverTimestamp(),
    };

    if (matchedExisting && matchedExisting.createdAt && matchedExisting.createdBy) {
      batch.update(stuRef, recordFields);
    } else if (!matchedExisting) {
      batch.set(stuRef, {
        ...recordFields,
        createdBy: sanitizeText(actorName, 128) || 'office',
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(stuRef, recordFields);
    }
    savedCount += 1;
  }

  try {
    await batch.commit();
    await syncClassExistingCount(workspaceId, cls.id);

    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'admission',
      classId: cls.id,
      studentId: cls.id,
      studentName: cls.nameBn,
      summaryBn: `${cls.nameBn}-এ ${savedCount} জন পূর্ববর্তী শিক্ষার্থীর তথ্য সংরক্ষণ করা হয়েছে`,
      summaryEn: `Saved ${savedCount} continuing students in ${cls.nameEn}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/students`);
  }

  return savedCount;
}

export async function toggleStudentDocument(
  workspaceId: string,
  actorName: string,
  student: StudentAdmission,
  docId: string,
  docTypes: DocumentType[],
  hijriOffsetDays: number
): Promise<void> {
  const path = `workspaces/${workspaceId}/students/${student.id}`;
  const exists = student.submittedDocIds.includes(docId);
  const nextSubmitted = exists
    ? student.submittedDocIds.filter((id) => id !== docId)
    : [...student.submittedDocIds, docId].slice(0, FIELD_LIMITS.SUBMITTED_DOCS_MAX);

  const applicableDocs = getApplicableDocs(docTypes, student.classId);
  const docStatus = computeDocStatus(
    nextSubmitted,
    applicableDocs,
    student.studentType || 'new'
  );

  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'students', student.id), {
      submittedDocIds: nextSubmitted,
      docStatus,
      updatedAt: serverTimestamp(),
    });

    const docLabel = docTypes.find((d) => d.id === docId);
    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'document',
      classId: student.classId,
      studentId: student.id,
      studentName: student.nameBn,
      summaryBn: `${student.nameBn}: "${docLabel?.nameBn || docId}" ${exists ? 'বাতিল করা হয়েছে' : 'জমা নেওয়া হয়েছে'}`,
      summaryEn: `${student.nameEn || student.nameBn}: "${docLabel?.nameEn || docId}" ${exists ? 'unchecked' : 'submitted'}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudentAdmission(
  workspaceId: string,
  studentId: string,
  classId?: string,
  logInfo?: {
    actorName: string;
    hijriOffsetDays: number;
    studentName: string;
    reasonBn?: string;
  }
): Promise<void> {
  const path = `workspaces/${workspaceId}/students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'students', studentId));
    if (classId) {
      await syncClassExistingCount(workspaceId, classId);
    }
    if (logInfo) {
      const reasonText = logInfo.reasonBn?.trim() ? ` (${logInfo.reasonBn.trim()})` : '';
      await writeDailyLog(workspaceId, logInfo.actorName, logInfo.hijriOffsetDays, {
        actionType: 'admission',
        classId: classId || '',
        studentId,
        studentName: logInfo.studentName,
        summaryBn: `${logInfo.studentName} — তালিকা থেকে বিদায়/মাইনাস করা হয়েছে${reasonText}`,
        summaryEn: `${logInfo.studentName} removed / transferred out from active roster`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function promoteStudentsToClass(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  fromClass: AcademicClass,
  toClass: AcademicClass,
  items: Array<{
    student: StudentAdmission;
    newRoll: number;
    markAsExisting: boolean;
  }>
): Promise<number> {
  if (items.length === 0) return 0;
  const CHUNK_SIZE = 320;
  try {
    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      const slice = items.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of slice) {
        const stuRef = doc(db, 'workspaces', workspaceId, 'students', item.student.id);
        const nextType = item.markAsExisting ? ('existing' as const) : item.student.studentType || ('existing' as const);
        batch.update(stuRef, {
          classId: toClass.id,
          classRoll: Math.max(1, Math.min(5000, Math.round(item.newRoll))),
          studentType: nextType,
          docStatus: item.markAsExisting ? ('complete' as const) : item.student.docStatus,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    await syncClassExistingCount(workspaceId, fromClass.id);
    if (toClass.id !== fromClass.id) {
      await syncClassExistingCount(workspaceId, toClass.id);
    }

    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'admission',
      classId: toClass.id,
      studentId: toClass.id,
      studentName: `${fromClass.nameBn} → ${toClass.nameBn}`,
      summaryBn: `বার্ষিক প্রোমোশন: ${fromClass.nameBn} থেকে ${items.length} জন শিক্ষার্থী ${toClass.nameBn}-তে উত্তীর্ণ হয়েছে`,
      summaryEn: `Promoted ${items.length} students from ${fromClass.nameEn} to ${toClass.nameEn}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}/students`);
  }
  return items.length;
}

export async function seedBoardSubjectsForClass(
  workspaceId: string,
  classId: string
): Promise<void> {
  const templates = getBoardSubjectsForClass(classId);
  const batch = writeBatch(db);
  templates.forEach((tpl, idx) => {
    const subjId = `${classId}-subj-${idx + 1}`.replace(/[^a-zA-Z0-9_\-]/g, '');
    batch.set(doc(db, 'workspaces', workspaceId, 'examSubjects', subjId), {
      classId,
      code: tpl.code,
      nameBn: tpl.nameBn,
      nameEn: tpl.nameEn,
      fullMarks: tpl.fullMarks,
      writtenMarks: tpl.writtenMarks,
      mcqMarks: tpl.mcqMarks,
      oralPracticalMarks: tpl.oralPracticalMarks,
      passMarks: tpl.passMarks,
      order: idx + 1,
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/examSubjects`);
  }
}

export async function saveExamSubject(
  workspaceId: string,
  subjectId: string | null,
  payload: Omit<ExamSubject, 'id' | 'updatedAt'>
): Promise<void> {
  const id = subjectId || generateCleanId('subj');
  const path = `workspaces/${workspaceId}/examSubjects/${id}`;
  const data = {
    classId: payload.classId,
    code: sanitizeText(payload.code, FIELD_LIMITS.SUBJECT_CODE_MAX),
    nameBn: sanitizeText(payload.nameBn, FIELD_LIMITS.SUBJECT_NAME_MAX),
    nameEn: sanitizeText(payload.nameEn, FIELD_LIMITS.SUBJECT_NAME_MAX),
    fullMarks: Math.max(10, Math.min(200, Math.round(payload.fullMarks))),
    writtenMarks: Math.max(0, Math.min(200, Math.round(payload.writtenMarks))),
    mcqMarks: Math.max(0, Math.min(100, Math.round(payload.mcqMarks))),
    oralPracticalMarks: Math.max(0, Math.min(100, Math.round(payload.oralPracticalMarks))),
    passMarks: Math.max(1, Math.min(100, Math.round(payload.passMarks))),
    order: Math.max(1, Math.min(50, Math.round(payload.order))),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'examSubjects', id), data);
  } catch (error) {
    handleFirestoreError(error, subjectId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeExamSubject(
  workspaceId: string,
  subjectId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/examSubjects/${subjectId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'examSubjects', subjectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveExamResult(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  result: Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'>,
  studentName: string
): Promise<void> {
  const safeYearId = toLatinDigits(result.examYear).replace(/[^a-zA-Z0-9_\-]/g, '') || '2026';
  const resultId = `${safeYearId}_${result.studentId}`.replace(/[^a-zA-Z0-9_\-]/g, '');
  const path = `workspaces/${workspaceId}/examResults/${resultId}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'examResults', resultId), {
      ...result,
      updatedBy: actorName,
      updatedAt: serverTimestamp(),
    });

    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'exam',
      classId: result.classId,
      studentId: result.studentId,
      studentName,
      summaryBn: `${studentName}-এর ${result.examTitle} রেজাল্ট সেভ হয়েছে (${result.letterGrade} · GPA ${result.gpa.toFixed(2)})`,
      summaryEn: `Saved ${result.examTitle} result for ${studentName} (${result.letterGrade} · GPA ${result.gpa.toFixed(2)})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function exportStudentsCsv(
  students: StudentAdmission[],
  classes: AcademicClass[],
  docTypes: DocumentType[],
  lang: LangMode
): void {
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const headers =
    lang === 'bn'
      ? ['রোল', 'ধরন', 'ভর্তি নং', 'শিক্ষার্থীর নাম', 'পিতার নাম', 'মাতার নাম', 'জন্ম তারিখ', 'জন্ম নিবন্ধন নং', 'রক্তের গ্রুপ', 'শ্রেণি', 'শাখা', 'অভিভাবক', 'সম্পর্ক', 'মোবাইল', 'বিকল্প মোবাইল', 'ঠিকানা', 'ইংরেজি তারিখ', 'আরবি তারিখ', 'ডকুমেন্ট অবস্থা', 'বাকি ডকুমেন্ট', 'মন্তব্য']
      : ['Class Roll', 'Type', 'Admission No', 'Student Name', 'Father Name', 'Mother Name', 'Birth Date', 'Birth Reg No', 'Blood Group', 'Class', 'Section', 'Guardian', 'Relation', 'Phone', 'Alt Phone', 'Address', 'Date', 'Hijri Date', 'Doc Status', 'Missing Documents', 'Notes'];

  const rows = students.map((s) => {
    const cls = classMap.get(s.classId);
    const className = cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : s.classId;
    const { missingRequired, missingOptional } = getMissingDocs(s, docTypes);
    const missingNames = [...missingRequired, ...missingOptional]
      .map((d) => (lang === 'bn' ? d.nameBn : d.nameEn))
      .join('; ');

    return [
      s.classRoll ?? '-',
      s.studentType === 'existing' ? (lang === 'bn' ? 'পূর্ববর্তী' : 'Existing') : (lang === 'bn' ? 'নতুন ভর্তি' : 'New'),
      s.admissionNo,
      lang === 'bn' ? s.nameBn : s.nameEn || s.nameBn,
      s.fatherName || '-',
      s.motherName || '-',
      s.birthDate || '-',
      s.birthRegNo || '-',
      s.bloodGroup || '-',
      className,
      s.section || '-',
      s.guardianName,
      s.guardianRelation || '-',
      s.guardianPhone,
      s.guardianPhone2 || '-',
      s.address || '-',
      s.admissionDate,
      s.hijriDateLabel || '-',
      s.docStatus,
      missingNames || (lang === 'bn' ? 'সব জমা হয়েছে' : 'All submitted'),
      s.notes || '',
    ];
  });

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `annahda-students-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function saveFeePayment(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  payload: FeePaymentPayload,
  studentName: string
): Promise<void> {
  const id = generateCleanId('pay');
  const path = `workspaces/${workspaceId}/feePayments/${id}`;
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const clampFee = (val: number) =>
    Math.max(0, Math.min(FIELD_LIMITS.FEE_MAX, Math.round(Number.isFinite(val) ? val : 0)));

  const expectedAmount = clampFee(payload.expectedAmount);
  const paidAmount = clampFee(payload.paidAmount);
  const receiptNo =
    sanitizeText(payload.receiptNo, FIELD_LIMITS.RECEIPT_NO_MAX) ||
    `REC-${cal.dateKey.replace(/-/g, '').slice(2)}-${Math.floor(100 + Math.random() * 900)}`;

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'feePayments', id), {
      studentId: payload.studentId,
      classId: payload.classId,
      feeType: payload.feeType,
      periodKey: sanitizeText(payload.periodKey, 64),
      periodLabelBn: sanitizeText(payload.periodLabelBn, 120),
      periodLabelEn: sanitizeText(payload.periodLabelEn, 120),
      expectedAmount,
      paidAmount,
      receiptNo,
      dateKey: sanitizeText(payload.dateKey, 20) || cal.dateKey,
      hijriDateLabel: cal.hijri.fullBn,
      collectedBy: sanitizeText(actorName, 160),
      notes: sanitizeText(payload.notes, FIELD_LIMITS.FEE_NOTES_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const feeTypeBn =
      payload.feeType === 'monthly'
        ? 'মাসিক বেতন'
        : payload.feeType === 'exam'
          ? 'পরীক্ষা ফি'
          : 'ভর্তি/সেশন ফি';
    const feeTypeEn =
      payload.feeType === 'monthly'
        ? 'Monthly Tuition'
        : payload.feeType === 'exam'
          ? 'Exam Fee'
          : 'Admission Fee';

    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'fee',
      classId: payload.classId,
      studentId: payload.studentId,
      studentName,
      summaryBn: `${studentName} — ${feeTypeBn} (${payload.periodLabelBn}) ৳${paidAmount} আদায় (রসিদ: ${receiptNo})`,
      summaryEn: `${studentName} — ${feeTypeEn} (${payload.periodLabelEn}) BDT ${paidAmount} collected (Receipt: ${receiptNo})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFeePayment(
  workspaceId: string,
  paymentId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/feePayments/${paymentId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'feePayments', paymentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function exportFeePaymentsCsv(
  payments: FeePayment[],
  students: StudentAdmission[],
  classes: AcademicClass[],
  lang: LangMode
): void {
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const headers =
    lang === 'bn'
      ? ['তারিখ', 'রসিদ নং', 'রোল', 'শিক্ষার্থীর নাম', 'শ্রেণি', 'ফি ধরন', 'মাস / পরীক্ষা', 'নির্ধারিত (৳)', 'জমা (৳)', 'আদায়কারী', 'মন্তব্য']
      : ['Date', 'Receipt No', 'Roll', 'Student Name', 'Class', 'Fee Type', 'Period', 'Expected (BDT)', 'Paid (BDT)', 'Collected By', 'Notes'];

  const rows = payments.map((p) => {
    const stu = studentMap.get(p.studentId);
    const cls = classMap.get(p.classId);
    const typeLabel =
      p.feeType === 'monthly'
        ? lang === 'bn'
          ? 'মাসিক বেতন'
          : 'Monthly Tuition'
        : p.feeType === 'exam'
          ? lang === 'bn'
            ? 'পরীক্ষা ফি'
            : 'Exam Fee'
          : lang === 'bn'
            ? 'ভর্তি/সেশন ফি'
            : 'Admission Fee';

    return [
      p.dateKey,
      p.receiptNo,
      stu?.classRoll ?? stu?.admissionNo ?? '-',
      stu ? (lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn) : p.studentId,
      cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : p.classId,
      typeLabel,
      lang === 'bn' ? p.periodLabelBn : p.periodLabelEn,
      p.expectedAmount,
      p.paidAmount,
      p.collectedBy,
      p.notes || '',
    ];
  });

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `annahda-fees-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ---------- Class Routine & Teacher Schedule ----------

export async function saveRoutineEntry(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  routineId: string | null,
  payload: RoutineEntryPayload
): Promise<void> {
  const id = routineId || generateCleanId('rtn');
  const path = `workspaces/${workspaceId}/routines/${id}`;
  const data = {
    dayOfWeek: payload.dayOfWeek,
    periodOrder: Math.max(1, Math.min(20, Math.round(payload.periodOrder))),
    startTime: sanitizeText(payload.startTime, 10) || '08:30',
    endTime: sanitizeText(payload.endTime, 10) || '09:15',
    classId: payload.classId,
    subjectBn: sanitizeText(payload.subjectBn, FIELD_LIMITS.SUBJECT_NAME_MAX),
    subjectEn: sanitizeText(payload.subjectEn || payload.subjectBn, FIELD_LIMITS.SUBJECT_NAME_MAX),
    teacherName: sanitizeText(payload.teacherName, FIELD_LIMITS.STUDENT_NAME_MAX),
    teacherEmail: sanitizeText(payload.teacherEmail.toLowerCase(), 160),
    room: sanitizeText(payload.room, FIELD_LIMITS.ROOM_MAX),
    updatedBy: sanitizeText(actorName, 160),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'routines', id), data);
    const dayObj = WEEKDAY_OPTIONS.find((w) => w.key === payload.dayOfWeek);
    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'routine',
      classId: payload.classId,
      studentId: id,
      studentName: data.teacherName,
      summaryBn: `রুটিন ${routineId ? 'আপডেট' : 'যুক্ত'}: ${dayObj?.bn || payload.dayOfWeek} · ${data.periodOrder}ম পিরিয়ড (${data.subjectBn} — ${data.teacherName})`,
      summaryEn: `Routine ${routineId ? 'updated' : 'added'}: ${dayObj?.en || payload.dayOfWeek} P${data.periodOrder} (${data.subjectEn} — ${data.teacherName})`,
    });
  } catch (error) {
    handleFirestoreError(error, routineId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteRoutineEntry(
  workspaceId: string,
  routineId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/routines/${routineId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'routines', routineId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDefaultRoutineForClass(
  workspaceId: string,
  actorName: string,
  classId: string
): Promise<number> {
  const batch = writeBatch(db);
  let count = 0;
  DEFAULT_ALIA_ROUTINE_TEMPLATE.forEach((tpl) => {
    const docId = `${classId}-${tpl.dayOfWeek}-p${tpl.periodOrder}`.replace(/[^a-zA-Z0-9_\-]/g, '');
    batch.set(doc(db, 'workspaces', workspaceId, 'routines', docId), {
      dayOfWeek: tpl.dayOfWeek,
      periodOrder: tpl.periodOrder,
      startTime: tpl.startTime,
      endTime: tpl.endTime,
      classId,
      subjectBn: tpl.subjectBn,
      subjectEn: tpl.subjectEn,
      teacherName: tpl.teacherName,
      teacherEmail: '',
      room: tpl.room,
      updatedBy: sanitizeText(actorName, 160),
      updatedAt: serverTimestamp(),
    });
    count += 1;
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/routines`);
  }
  return count;
}

export function exportRoutineCsv(
  routines: RoutineEntry[],
  classes: AcademicClass[],
  lang: LangMode
): void {
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const dayMap = new Map(WEEKDAY_OPTIONS.map((w) => [w.key, w]));
  const headers =
    lang === 'bn'
      ? ['দিন', 'পিরিয়ড', 'সময়', 'শ্রেণি', 'বিষয়', 'শিক্ষকের নাম', 'কক্ষ']
      : ['Day', 'Period', 'Time', 'Class', 'Subject', 'Teacher Name', 'Room'];

  const dayOrder = new Map(WEEKDAY_OPTIONS.map((w, i) => [w.key, i]));
  const sorted = [...routines].sort((a, b) => {
    const dDiff = (dayOrder.get(a.dayOfWeek) ?? 9) - (dayOrder.get(b.dayOfWeek) ?? 9);
    if (dDiff !== 0) return dDiff;
    return a.periodOrder - b.periodOrder;
  });

  const rows = sorted.map((r) => {
    const cls = classMap.get(r.classId);
    const dayObj = dayMap.get(r.dayOfWeek);
    return [
      dayObj ? (lang === 'bn' ? dayObj.bn : dayObj.en) : r.dayOfWeek,
      r.periodOrder,
      `${r.startTime} - ${r.endTime}`,
      cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : r.classId,
      lang === 'bn' ? r.subjectBn : r.subjectEn || r.subjectBn,
      r.teacherName,
      r.room || '-',
    ];
  });

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `annahda-routine-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ---------- Official Holidays & Notice Board ----------

export async function saveHolidayEntry(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  holidayId: string | null,
  payload: HolidayEntryPayload
): Promise<void> {
  const id = holidayId || generateCleanId('hol');
  const path = `workspaces/${workspaceId}/holidays/${id}`;
  const start = sanitizeText(payload.startDate, 20);
  const end = sanitizeText(payload.endDate, 20) || start;
  const data = {
    titleBn: sanitizeText(payload.titleBn, FIELD_LIMITS.HOLIDAY_TITLE_MAX),
    titleEn: sanitizeText(payload.titleEn || payload.titleBn, FIELD_LIMITS.HOLIDAY_TITLE_MAX),
    startDate: start,
    endDate: end < start ? start : end,
    category: payload.category,
    notes: sanitizeText(payload.notes, 300),
    updatedBy: sanitizeText(actorName, 160),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'holidays', id), data);
    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'holiday',
      classId: '',
      studentId: id,
      studentName: data.titleBn,
      summaryBn: `সরকারি/মাদ্রাসা ছুটি ${holidayId ? 'আপডেট' : 'যুক্ত'}: ${data.titleBn} (${data.startDate})`,
      summaryEn: `Holiday ${holidayId ? 'updated' : 'added'}: ${data.titleEn} (${data.startDate})`,
    });
  } catch (error) {
    handleFirestoreError(error, holidayId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteHolidayEntry(
  workspaceId: string,
  holidayId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/holidays/${holidayId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'holidays', holidayId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDefault2026Holidays(
  workspaceId: string,
  actorName: string
): Promise<number> {
  const batch = writeBatch(db);
  for (const h of DEFAULT_2026_HOLIDAYS) {
    batch.set(doc(db, 'workspaces', workspaceId, 'holidays', h.id), {
      titleBn: h.titleBn,
      titleEn: h.titleEn,
      startDate: h.startDate,
      endDate: h.endDate,
      category: h.category,
      notes: h.notes,
      updatedBy: sanitizeText(actorName, 160),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/holidays`);
  }
  return DEFAULT_2026_HOLIDAYS.length;
}

export async function saveNoticeEntry(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  noticeId: string | null,
  payload: NoticeEntryPayload
): Promise<void> {
  const id = noticeId || generateCleanId('ntc');
  const path = `workspaces/${workspaceId}/notices/${id}`;
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const baseData = {
    titleBn: sanitizeText(payload.titleBn, FIELD_LIMITS.HOLIDAY_TITLE_MAX),
    titleEn: sanitizeText(payload.titleEn || payload.titleBn, FIELD_LIMITS.HOLIDAY_TITLE_MAX),
    bodyBn: sanitizeText(payload.bodyBn, FIELD_LIMITS.NOTICE_BODY_MAX),
    audience: payload.audience,
    dateKey: sanitizeText(payload.dateKey, 20) || cal.dateKey,
    isPinned: Boolean(payload.isPinned),
    postedBy: sanitizeText(actorName, 160),
    updatedAt: serverTimestamp(),
  };

  try {
    if (noticeId) {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'notices', id), baseData);
    } else {
      await setDoc(doc(db, 'workspaces', workspaceId, 'notices', id), {
        ...baseData,
        createdAt: serverTimestamp(),
      });
    }
    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'notice',
      classId: '',
      studentId: id,
      studentName: baseData.titleBn,
      summaryBn: `অফিসিয়াল নোটিশ ${noticeId ? 'আপডেট' : 'প্রকাশিত'}: ${baseData.titleBn}`,
      summaryEn: `Notice ${noticeId ? 'updated' : 'published'}: ${baseData.titleEn}`,
    });
  } catch (error) {
    handleFirestoreError(error, noticeId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteNoticeEntry(
  workspaceId: string,
  noticeId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/notices/${noticeId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'notices', noticeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Full Workspace Data Backup & Emergency Restore ----------

export const BACKUP_STORAGE_KEY = 'annahda_last_backup_at';
export const BACKUP_OVERDUE_DAYS = 7;

export interface FullWorkspaceBackup {
  schemaVersion: 1;
  exportedAt: string;
  workspaceId: string;
  workspace: Record<string, unknown>;
  classes: Array<Record<string, unknown>>;
  docTypes: Array<Record<string, unknown>>;
  members: Array<Record<string, unknown>>;
  students: Array<Record<string, unknown>>;
  examSubjects: Array<Record<string, unknown>>;
  examResults: Array<Record<string, unknown>>;
  feePayments: Array<Record<string, unknown>>;
  routines: Array<Record<string, unknown>>;
  holidays: Array<Record<string, unknown>>;
  notices: Array<Record<string, unknown>>;
  dailyLogs: Array<Record<string, unknown>>;
}

function serializeFirestoreValue(val: unknown): unknown {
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

export function exportFullWorkspaceBackup(data: {
  workspace: Workspace;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  members: WorkspaceMember[];
  students: StudentAdmission[];
  examSubjects: ExamSubject[];
  examResults: ExamResult[];
  feePayments: FeePayment[];
  routines: RoutineEntry[];
  holidays: HolidayEntry[];
  notices: NoticeEntry[];
  dailyLogs: DailyLog[];
}): string {
  const nowIso = new Date().toISOString();
  const safeWsExport = { ...(serializeFirestoreValue(data.workspace) as Record<string, unknown>) };
  delete safeWsExport.staffPin;
  delete safeWsExport.adminPin;

  const backup: FullWorkspaceBackup = {
    schemaVersion: 1,
    exportedAt: nowIso,
    workspaceId: data.workspace.id,
    workspace: safeWsExport,
    classes: data.classes.map((x) => serializeFirestoreValue(x) as Record<string, unknown>),
    docTypes: data.docTypes.map((x) => serializeFirestoreValue(x) as Record<string, unknown>),
    members: data.members.map((x) => {
      const m = { ...(serializeFirestoreValue(x) as Record<string, unknown>) };
      delete m.accessPin;
      return m;
    }),
    students: data.students.map((x) => serializeFirestoreValue(x) as Record<string, unknown>),
    examSubjects: data.examSubjects.map((x) => serializeFirestoreValue(x) as Record<string, unknown>),
    examResults: data.examResults.map((x) => serializeFirestoreValue(x) as Record<string, unknown>),
    feePayments: data.feePayments.map((x) => serializeFirestoreValue(x) as Record<string, unknown>),
    routines: data.routines.map((x) => serializeFirestoreValue(x) as Record<string, unknown>),
    holidays: data.holidays.map((x) => serializeFirestoreValue(x) as Record<string, unknown>),
    notices: data.notices.map((x) => serializeFirestoreValue(x) as Record<string, unknown>),
    dailyLogs: data.dailyLogs.map((x) => serializeFirestoreValue(x) as Record<string, unknown>),
  };

  const json = JSON.stringify(backup, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const stamp = nowIso.slice(0, 16).replace(/[:T]/g, '-');
  link.download = `annahda-full-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  try {
    localStorage.setItem(BACKUP_STORAGE_KEY, nowIso);
  } catch {
    // ignore storage errors
  }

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
    Array.isArray(arr) ? arr.slice(0, 2000).map((item) => sanitizePlainRecord(item)) : [];

  return {
    schemaVersion: 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt.slice(0, 64) : new Date().toISOString(),
    workspaceId: typeof obj.workspaceId === 'string' ? obj.workspaceId.slice(0, 128) : 'madrasa-annahda-global',
    workspace: sanitizePlainRecord(obj.workspace),
    classes: cleanArray(obj.classes),
    docTypes: cleanArray(obj.docTypes),
    members: cleanArray(obj.members),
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

export async function restoreFullWorkspaceBackup(
  workspaceId: string,
  actorName: string,
  backup: FullWorkspaceBackup,
  existingIds: {
    students: Set<string>;
    feePayments: Set<string>;
    notices: Set<string>;
    dailyLogs: Set<string>;
  }
): Promise<number> {
  let restoredCount = 0;

  try {
    // 1. Restore workspace profile settings safely (strictly allowlisted, no plaintext PIN restore)
    const ws = sanitizePlainRecord(backup.workspace);
    const wsUpdate: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof ws.madrasaNameBn === 'string' && ws.madrasaNameBn.trim()) {
      wsUpdate.madrasaNameBn = sanitizeText(ws.madrasaNameBn, FIELD_LIMITS.MADRASA_NAME_MAX);
    }
    if (typeof ws.madrasaNameEn === 'string' && ws.madrasaNameEn.trim()) {
      wsUpdate.madrasaNameEn = sanitizeText(ws.madrasaNameEn, FIELD_LIMITS.MADRASA_NAME_MAX);
    }
    if (typeof ws.academicYear === 'string' && ws.academicYear.trim()) {
      wsUpdate.academicYear = sanitizeText(ws.academicYear, FIELD_LIMITS.ACADEMIC_YEAR_MAX);
    }
    if (typeof ws.hijriOffsetDays === 'number' && Number.isFinite(ws.hijriOffsetDays)) {
      wsUpdate.hijriOffsetDays = Math.max(-2, Math.min(2, Math.round(ws.hijriOffsetDays)));
    }
    if (typeof ws.githubRepo === 'string') {
      wsUpdate.githubRepo = normalizeGithubRepo(ws.githubRepo);
    }
    await updateDoc(doc(db, 'workspaces', workspaceId), wsUpdate);

    // 2. Collect schema-validated writes (structural classes/documentTypes written first)
    type Op = { refPath: [string, string]; mode: 'set' | 'update'; data: Record<string, unknown> };
    const priorityOps: Op[] = [];
    const ops: Op[] = [];
    const cleanActor = sanitizeText(actorName, 128) || 'office';

    const cleanDocId = (rawId: unknown, prefix: string): string => {
      const s = String(rawId || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
      return s || generateCleanId(prefix);
    };

    for (const item of backup.classes) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'cls');
      priorityOps.push({
        refPath: ['classes', id],
        mode: 'set',
        data: { ...sanitizeBackupClass(rec), updatedAt: serverTimestamp() },
      });
    }

    for (const item of backup.docTypes) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'doc');
      priorityOps.push({
        refPath: ['documentTypes', id],
        mode: 'set',
        data: { ...sanitizeBackupDocType(rec), updatedAt: serverTimestamp() },
      });
    }

    for (const item of backup.members) {
      const rec = sanitizePlainRecord(item);
      const cleanMem = sanitizeBackupMember(rec);
      if (!cleanMem.email || typeof cleanMem.email !== 'string' || !cleanMem.email.includes('@')) continue;
      const id = cleanDocId(rec.id, 'mem');
      ops.push({
        refPath: ['members', id],
        mode: 'set',
        data: { ...cleanMem, updatedAt: serverTimestamp() },
      });
    }

    for (const item of backup.students) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'stu');
      const cleanStu = sanitizeBackupStudent(rec, cleanActor);
      if (existingIds.students.has(id)) {
        const { createdBy: _cb, ...updateFields } = cleanStu;
        void _cb;
        ops.push({
          refPath: ['students', id],
          mode: 'update',
          data: { ...updateFields, updatedAt: serverTimestamp() },
        });
      } else {
        ops.push({
          refPath: ['students', id],
          mode: 'set',
          data: {
            ...cleanStu,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }

    for (const item of backup.examSubjects) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'subj');
      ops.push({
        refPath: ['examSubjects', id],
        mode: 'set',
        data: { ...sanitizeBackupSubject(rec), updatedAt: serverTimestamp() },
      });
    }

    for (const item of backup.examResults) {
      const rec = sanitizePlainRecord(item);
      const cleanRes = sanitizeBackupResult(rec, cleanActor);
      if (!cleanRes.studentId || !cleanRes.classId) continue;
      const id = cleanDocId(rec.id, 'res');
      ops.push({
        refPath: ['examResults', id],
        mode: 'set',
        data: { ...cleanRes, updatedAt: serverTimestamp() },
      });
    }

    for (const item of backup.feePayments) {
      const rec = sanitizePlainRecord(item);
      const cleanPay = sanitizeBackupFeePayment(rec, cleanActor);
      if (!cleanPay.studentId || !cleanPay.classId) continue;
      const id = cleanDocId(rec.id, 'pay');
      if (existingIds.feePayments.has(id)) {
        ops.push({
          refPath: ['feePayments', id],
          mode: 'update',
          data: { ...cleanPay, updatedAt: serverTimestamp() },
        });
      } else {
        ops.push({
          refPath: ['feePayments', id],
          mode: 'set',
          data: { ...cleanPay, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        });
      }
    }

    for (const item of backup.routines) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'rtn');
      ops.push({
        refPath: ['routines', id],
        mode: 'set',
        data: { ...sanitizeBackupRoutine(rec, cleanActor), updatedAt: serverTimestamp() },
      });
    }

    for (const item of backup.holidays) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'hol');
      ops.push({
        refPath: ['holidays', id],
        mode: 'set',
        data: { ...sanitizeBackupHoliday(rec, cleanActor), updatedAt: serverTimestamp() },
      });
    }

    for (const item of backup.notices) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'ntc');
      const cleanNotice = sanitizeBackupNotice(rec, cleanActor);
      if (existingIds.notices.has(id)) {
        ops.push({
          refPath: ['notices', id],
          mode: 'update',
          data: { ...cleanNotice, updatedAt: serverTimestamp() },
        });
      } else {
        ops.push({
          refPath: ['notices', id],
          mode: 'set',
          data: { ...cleanNotice, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        });
      }
    }

    for (const item of backup.dailyLogs) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'log');
      if (existingIds.dailyLogs.has(id)) continue;
      ops.push({
        refPath: ['dailyLogs', id],
        mode: 'set',
        data: { ...sanitizeBackupDailyLog(rec, cleanActor), createdAt: serverTimestamp() },
      });
    }

    const commitOps = async (queue: Op[]) => {
      const CHUNK = 300;
      for (let i = 0; i < queue.length; i += CHUNK) {
        const slice = queue.slice(i, i + CHUNK);
        const batch = writeBatch(db);
        for (const op of slice) {
          const ref = doc(db, 'workspaces', workspaceId, op.refPath[0], op.refPath[1]);
          if (op.mode === 'update') {
            batch.update(ref, op.data);
          } else {
            batch.set(ref, op.data);
          }
          restoredCount += 1;
        }
        await batch.commit();
      }
    };

    await commitOps(priorityOps);
    await commitOps(ops);

    try {
      localStorage.setItem(BACKUP_STORAGE_KEY, new Date().toISOString());
    } catch {
      // ignore
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/restore`);
  }

  return restoredCount;
}

export function isIncompleteStudentRecord(s: StudentAdmission): boolean {
  const cleanPhone = toLatinDigits(s.guardianPhone || '').replace(/\D/g, '');
  const validPhone = cleanPhone.length >= 10 && cleanPhone !== '01700000000';
  return (
    !(s.nameBn || '').trim() ||
    !(s.fatherName || '').trim() ||
    !(s.motherName || '').trim() ||
    !(s.guardianName || '').trim() ||
    !validPhone ||
    !(s.address || '').trim()
  );
}
