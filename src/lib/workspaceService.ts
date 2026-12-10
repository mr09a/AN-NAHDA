import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { getDualCalendarSnapshot } from './calendar';
import { getBoardSubjectsForClass } from './curriculum';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  computeDocStatus,
  DEFAULT_ALIA_CLASSES,
  DEFAULT_DOCUMENTS,
  getApplicableDocs,
  getMissingDocs,
  toLatinDigits,
} from './i18n';
import {
  FIELD_LIMITS,
  type AcademicClass,
  type ClassLevel,
  type DailyLog,
  type DocumentType,
  type ExamResult,
  type ExamSubject,
  type LangMode,
  type StaffRole,
  type StudentAdmission,
  type StudentFormPayload,
  type Workspace,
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

export async function findUserWorkspaces(user: User): Promise<Workspace[]> {
  const workspacesCol = collection(db, 'workspaces');
  const results = new Map<string, Workspace>();

  try {
    const ownerQuery = query(
      workspacesCol,
      where('ownerId', '==', user.uid),
      limit(10)
    );
    const ownerSnap = await getDocs(ownerQuery);
    ownerSnap.forEach((d) => {
      results.set(d.id, { id: d.id, ...(d.data() as Omit<Workspace, 'id'>) });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'workspaces');
  }

  if (user.email) {
    try {
      const staffQuery = query(
        workspacesCol,
        where('staffEmails', 'array-contains', user.email.toLowerCase()),
        limit(10)
      );
      const staffSnap = await getDocs(staffQuery);
      staffSnap.forEach((d) => {
        results.set(d.id, { id: d.id, ...(d.data() as Omit<Workspace, 'id'>) });
      });
    } catch {
      // If email token casing differs or user has no shared workspace, keep owned workspaces intact
    }
  }

  return Array.from(results.values());
}

export async function createDefaultWorkspace(user: User): Promise<Workspace> {
  const workspaceId = `madrasa-${user.uid.slice(0, 16)}`.replace(/[^a-zA-Z0-9_\-]/g, '');
  const wsRef = doc(db, 'workspaces', workspaceId);
  const ownerEmail = (user.email || 'office@annahda.edu').toLowerCase().slice(0, 160);

  // Step 1: Create parent workspace doc FIRST so subcollection rules' exists() succeeds
  try {
    await setDoc(wsRef, {
      madrasaNameBn: 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা',
      madrasaNameEn: 'An-Nahda Global Model Madrasa',
      academicYear: String(new Date().getFullYear()),
      hijriOffsetDays: 0,
      ownerId: user.uid,
      ownerEmail,
      staffEmails: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaces/${workspaceId}`);
  }

  // Step 2: Seed classes, documents, and owner admin member in a batch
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
    displayName: sanitizeText(user.displayName || 'Principal / Admin', 120),
    role: 'admin',
    assignedClassIds: [],
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/seed`);
  }

  return {
    id: workspaceId,
    madrasaNameBn: 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা',
    madrasaNameEn: 'An-Nahda Global Model Madrasa',
    academicYear: String(new Date().getFullYear()),
    hijriOffsetDays: 0,
    ownerId: user.uid,
    ownerEmail,
    staffEmails: [],
    createdAt: null,
    updatedAt: null,
  };
}

export async function updateWorkspaceProfile(
  workspaceId: string,
  madrasaNameBn: string,
  madrasaNameEn: string,
  academicYear: string,
  hijriOffsetDays: number
): Promise<void> {
  const path = `workspaces/${workspaceId}`;
  const safeOffset = Math.max(-2, Math.min(2, Math.round(hijriOffsetDays)));
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId), {
      madrasaNameBn: sanitizeText(madrasaNameBn, FIELD_LIMITS.MADRASA_NAME_MAX) || 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা',
      madrasaNameEn: sanitizeText(madrasaNameEn, FIELD_LIMITS.MADRASA_NAME_MAX) || 'An-Nahda Global Model Madrasa',
      academicYear: sanitizeText(academicYear, FIELD_LIMITS.ACADEMIC_YEAR_MAX) || String(new Date().getFullYear()),
      hijriOffsetDays: safeOffset,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveWorkspaceMember(
  workspaceId: string,
  currentStaffEmails: string[],
  payload: {
    email: string;
    displayName: string;
    role: StaffRole;
    assignedClassIds: string[];
  }
): Promise<string[]> {
  const normalizedEmail = payload.email.trim().toLowerCase().slice(0, 160);
  const memberId = emailToMemberId(normalizedEmail);
  const memberPath = `workspaces/${workspaceId}/members/${memberId}`;

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'members', memberId), {
      email: normalizedEmail,
      displayName: sanitizeText(payload.displayName || normalizedEmail.split('@')[0], 120),
      role: payload.role,
      assignedClassIds: payload.role === 'teacher' ? payload.assignedClassIds.slice(0, 20) : [],
      updatedAt: serverTimestamp(),
    });

    const nextStaffEmails = Array.from(new Set([...currentStaffEmails, normalizedEmail])).slice(
      0,
      FIELD_LIMITS.STAFF_EMAILS_MAX
    );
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

export async function saveStudentAdmission(
  workspaceId: string,
  user: User,
  studentId: string | null,
  payload: StudentFormPayload,
  docTypes: DocumentType[],
  hijriOffsetDays: number
): Promise<void> {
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
    if (studentId) {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'students', id), baseData);
    } else {
      await setDoc(doc(db, 'workspaces', workspaceId, 'students', id), {
        ...baseData,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
    }

    await writeDailyLog(workspaceId, user.email || 'office', hijriOffsetDays, {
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

export async function generateExistingRollStudents(
  workspaceId: string,
  user: User,
  cls: AcademicClass,
  existingStudentsInClass: StudentAdmission[],
  count: number,
  hijriOffsetDays: number
): Promise<number> {
  const safeCount = Math.max(1, Math.min(200, Math.round(count)));
  const takenRolls = new Set(
    existingStudentsInClass.map((s) => s.classRoll).filter((r): r is number => typeof r === 'number')
  );
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const batch = writeBatch(db);
  let created = 0;

  for (let roll = 1; roll <= safeCount; roll += 1) {
    if (takenRolls.has(roll)) continue;
    const stuId = generateCleanId(`old-${cls.id}-r${roll}`);
    batch.set(doc(db, 'workspaces', workspaceId, 'students', stuId), {
      admissionNo: `OLD-${cls.order}-${String(roll).padStart(3, '0')}`,
      classRoll: roll,
      studentType: 'existing',
      nameBn: `পূর্ববর্তী শিক্ষার্থী (রোল ${roll})`,
      nameEn: `Continuing Student (Roll ${roll})`,
      fatherName: '',
      motherName: '',
      birthDate: '',
      birthRegNo: '',
      bloodGroup: '',
      classId: cls.id,
      section: '',
      guardianName: 'অভিভাবক (আপডেট করুন)',
      guardianRelation: 'পিতা',
      guardianPhone: '01700000000',
      guardianPhone2: '',
      address: '',
      admissionDate: cal.dateKey,
      hijriDateLabel: cal.hijri.fullBn,
      entryTime24: cal.time24,
      submittedDocIds: [],
      docStatus: 'complete',
      notes: 'পূর্ববর্তী শ্রেণি থেকে প্রমোশনপ্রাপ্ত',
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    created += 1;
  }

  try {
    if (created > 0) {
      batch.update(doc(db, 'workspaces', workspaceId, 'classes', cls.id), {
        previousCount: Math.max(cls.previousCount ?? 0, safeCount),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/students`);
  }

  return created;
}

export async function toggleStudentDocument(
  workspaceId: string,
  user: User,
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
    await writeDailyLog(workspaceId, user.email || 'office', hijriOffsetDays, {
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
  studentId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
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
  user: User,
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
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });

    await writeDailyLog(workspaceId, user.email || 'office', hijriOffsetDays, {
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
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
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
