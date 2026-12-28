// এই ফাইলটি শিক্ষার্থী ভর্তি/আর্কাইভ/প্রোমোশন, ডকুমেন্ট টগল ও ব্যাকআপ/রিস্টোর হ্যান্ডলার পরিচালনা করে।
import { todayLocalDateKey } from '../../lib/calendar';
import { formatNumber } from '../../lib/i18n';
import { downloadTextFile } from '../../lib/printDocument';
import { buildV2BackupCompanionJson } from '../../lib/v2/backupV2';
import { withPendingWriteTracking } from '../../lib/v2/offlineQueue';
import {
  archiveStudentAdmission,
  backfillEnrollmentHistory,
  backfillStudentDirectory,
  exportFullWorkspaceBackup,
  logWorkspaceActivity,
  promoteAllClassesAuto,
  promoteStudentsToClass,
  rollbackPromotedStudents,
  rebuildGuardianAccess,
  restoreFullWorkspaceBackup,
  restoreStudentAdmission,
  saveStudentAdmission,
  toggleStudentDocument,
  updateClassRollsAndPositions,
  type AutoClassPromotionBatch,
  type FullWorkspaceBackup,
} from '../../lib/workspaceService';
import type {
  AcademicClass,
  ActivePortalRole,
  StudentAdmission,
  StudentFormPayload,
} from '../../types/madrasa';
import type { AppStateBag } from './useAppState';

export function useAppStudentAndBackupHandlers(
  state: AppStateBag,
  deps: {
    portalRole: ActivePortalRole;
    editableClassIds: string[] | null;
    hijriOffsetDays: number;
    verifiedEmail: string | null;
    verifyUnlockOrPrompt: (actionTitleBn: string) => boolean;
    verifyAdminOrPrompt: (actionTitleBn: string) => boolean;
    verifyAcademicLeaderOrPrompt: (actionTitleBn: string) => boolean;
  }
) {
  const {
    lang,
    workspace,
    classes,
    docTypes,
    members,
    students,
    examSubjects,
    examResults,
    examSchedules,
    feePayments,
    routines,
    holidays,
    notices,
    guardianRequests,
    dailyLogs,
    activityLogs,
    isOnline,
    setModalOpen,
    setEditingStudent,
    setModalDefaultClassId,
    setBackupHealthTick,
    setEmergencyBackupDismissed,
    refreshCachedCollections,
    showToast,
  } = state;

  const {
    portalRole,
    editableClassIds,
    hijriOffsetDays,
    verifiedEmail,
    verifyUnlockOrPrompt,
    verifyAdminOrPrompt,
    verifyAcademicLeaderOrPrompt,
  } = deps;

  const handleOpenAddModal = (classId?: string) => {
    if (!verifyUnlockOrPrompt('নতুন ভর্তি')) return;
    setEditingStudent(null);
    setModalDefaultClassId(classId || undefined);
    setModalOpen(true);
  };

  const handleOpenEditStudentModal = (stu: StudentAdmission) => {
    if (!verifyUnlockOrPrompt('শিক্ষার্থীর তথ্য এডিট')) return;
    setEditingStudent(stu);
    setModalDefaultClassId(undefined);
    setModalOpen(true);
  };

  const handleSaveStudent = async (
    payload: StudentFormPayload,
    existingId: string | null
  ) => {
    if (!workspace) return;
    await withPendingWriteTracking(
      payload.nameBn ? `শিক্ষার্থী: ${payload.nameBn}` : 'শিক্ষার্থীর তথ্য সংরক্ষণ',
      payload.nameEn ? `Student: ${payload.nameEn}` : 'Save student record',
      () =>
        saveStudentAdmission(
          workspace.id,
          verifiedEmail || 'স্টাফ (অফিস)',
          existingId,
          payload,
          docTypes,
          hijriOffsetDays,
          {
            academicYear: workspace.academicYear,
            canEditSensitiveFields:
              portalRole === 'admin' || portalRole === 'head_teacher' || portalRole === 'moderator',
          }
        )
    );
    refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
    showToast(
      lang === 'bn'
        ? isOnline
          ? 'শিক্ষার্থীর তথ্য ও রোল ক্লাউডে সংরক্ষণ হয়েছে'
          : 'শিক্ষার্থীর তথ্য ফোনে জমা হয়েছে — নেট এলেই অনলাইনে যাবে'
        : isOnline
          ? 'Student record & roll saved'
          : 'Student record queued offline — will sync when online'
    );
  };

  const handleDeleteStudent = async (studentId: string) => {
    if (!workspace) return;
    if (!verifyUnlockOrPrompt('শিক্ষার্থী তালিকা থেকে মাইনাস')) return;
    const target = students.find((s) => s.id === studentId);
    if (target && editableClassIds && !editableClassIds.includes(target.classId)) {
      showToast(
        lang === 'bn'
          ? 'আপনার অনুমোদিত শ্রেণির শিক্ষার্থী ছাড়া অপসারণ করা যাবে না'
          : 'You can only remove students in your assigned classes'
      );
      return;
    }
    await archiveStudentAdmission(
      workspace.id,
      studentId,
      target?.classId,
      target
        ? {
            actorName: verifiedEmail || 'স্টাফ (অফিস)',
            hijriOffsetDays,
            studentName: target.nameBn,
            enrollmentStatus: 'archived',
            academicYear: workspace.academicYear,
          }
        : undefined
    );
    refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
    showToast(
      lang === 'bn' ? 'শিক্ষার্থী আর্কাইভ হয়েছে; ইতিহাস সংরক্ষিত আছে' : 'Student archived; history preserved'
    );
  };

  const handleRemoveStudent = async (
    student: StudentAdmission,
    reasonBn?: string,
    enrollmentStatus: 'transferred' | 'dropped' | 'graduated' | 'archived' = 'transferred'
  ) => {
    if (!workspace) return;
    if (!verifyUnlockOrPrompt('শিক্ষার্থী তালিকা থেকে মাইনাস')) return;
    if (editableClassIds && !editableClassIds.includes(student.classId)) {
      showToast(
        lang === 'bn'
          ? 'এই শ্রেণির শিক্ষার্থী তালিকা থেকে বাদ দেওয়ার অনুমতি নেই'
          : 'Permission denied for this class'
      );
      return;
    }
    await archiveStudentAdmission(workspace.id, student.id, student.classId, {
      actorName: verifiedEmail || 'স্টাফ (অফিস)',
      hijriOffsetDays,
      studentName: student.nameBn,
      reasonBn,
      enrollmentStatus,
      academicYear: workspace.academicYear,
    });
    refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
    showToast(
      lang === 'bn'
        ? `${student.nameBn}-কে সক্রিয় তালিকা থেকে আর্কাইভ করা হয়েছে; ইতিহাস থাকবে`
        : `${student.nameBn} removed from active roster`,
      {
        label: lang === 'bn' ? 'ফিরিয়ে আনুন' : 'Undo',
        onUndo: async () => {
          await restoreStudentAdmission(workspace.id, student.id, {
            academicYear: workspace.academicYear,
          });
          refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
          showToast(
            lang === 'bn'
              ? `${student.nameBn}-কে আবার সক্রিয় তালিকায় ফিরিয়ে আনা হয়েছে`
              : `${student.nameBn} restored`
          );
        },
      }
    );
  };

  const handleRestoreStudent = async (student: StudentAdmission) => {
    if (!workspace) return;
    if (!verifyAcademicLeaderOrPrompt('শিক্ষার্থী আবার সক্রিয় করা')) return;
    await restoreStudentAdmission(workspace.id, student.id, {
      academicYear: workspace.academicYear,
    });
    refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
    showToast(lang === 'bn' ? `${student.nameBn} আবার সক্রিয় হয়েছে` : `${student.nameBn} restored`);
  };

  const handlePromoteStudents = async (
    fromClass: AcademicClass,
    toClass: AcademicClass,
    items: Array<{ student: StudentAdmission; newRoll: number; markAsExisting: boolean }>
  ): Promise<number> => {
    if (!workspace) return 0;
    if (!verifyUnlockOrPrompt('বার্ষিক শ্রেণি প্রোমোশন')) return 0;
    const count = await promoteStudentsToClass(
      workspace.id,
      verifiedEmail || 'স্টাফ (অফিস)',
      hijriOffsetDays,
      fromClass,
      toClass,
      items,
      { academicYear: workspace.academicYear }
    );
    if (count > 0) {
      refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
      showToast(
        lang === 'bn'
          ? `${fromClass.nameBn} থেকে ${formatNumber(count, 'bn')} জন শিক্ষার্থী ${toClass.nameBn}-তে উত্তীর্ণ হয়েছে`
          : `Promoted ${count} students from ${fromClass.nameEn} to ${toClass.nameEn}`
      );
    }
    return count;
  };

  const handlePromoteAllClasses = async (
    batches: AutoClassPromotionBatch[]
  ): Promise<number> => {
    if (!workspace) return 0;
    if (!verifyUnlockOrPrompt('সকল শ্রেণি অটো প্রোমোশন')) return 0;
    const count = await promoteAllClassesAuto(
      workspace.id,
      verifiedEmail || 'স্টাফ (অফিস)',
      hijriOffsetDays,
      batches,
      { academicYear: workspace.academicYear }
    );
    if (count > 0) {
      refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
      const clsCount = batches.filter((b) => b.items.length > 0).length;
      showToast(
        lang === 'bn'
          ? `${formatNumber(clsCount, 'bn')}টি শ্রেণির মোট ${formatNumber(count, 'bn')} জন শিক্ষার্থীর প্রোমোশন সম্পন্ন হয়েছে`
          : `Promoted ${count} students across ${clsCount} classes`
      );
    }
    return count;
  };

  const handleUpdateClassRolls = async (
    cls: AcademicClass,
    changes: Array<{ student: StudentAdmission; newRoll: number }>
  ): Promise<number> => {
    if (!workspace) return 0;
    if (!verifyUnlockOrPrompt('রোল ও পজিশন বিন্যাস')) return 0;
    const updated = await updateClassRollsAndPositions(
      workspace.id,
      verifiedEmail || 'স্টাফ (অফিস)',
      hijriOffsetDays,
      cls,
      changes
    );
    if (updated > 0) {
      refreshCachedCollections('students', 'studentDirectory', 'classes');
      showToast(
        lang === 'bn'
          ? `${cls.nameBn}-তে ${formatNumber(updated, 'bn')} জন শিক্ষার্থীর রোল সংরক্ষণ হয়েছে`
          : `Saved updated rolls for ${updated} students in ${cls.nameEn}`
      );
    } else {
      showToast(
        lang === 'bn'
          ? 'কোনো রোলে পরিবর্তন করা হয়নি'
          : 'No roll changes detected'
      );
    }
    return updated;
  };

  const handleDownloadFullBackup = async (password?: string) => {
    if (!workspace) return;
    try {
      await exportFullWorkspaceBackup({
        workspace,
        classes,
        docTypes,
        members,
        students,
        examSubjects,
        examResults,
        feePayments,
        routines,
        holidays,
        notices,
        dailyLogs,
        lang,
        onNotify: showToast,
        password: password || undefined,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ব্যাকআপ তৈরি হয়নি');
      return;
    }
    setBackupHealthTick((n) => n + 1);
    setEmergencyBackupDismissed(false);
  };

  const handleDownloadV2Backup = () => {
    if (!workspace) return;
    const json = buildV2BackupCompanionJson({
      workspaceId: workspace.id,
      examSchedules,
      guardianRequests,
      activityLogs,
    });
    const stamp = todayLocalDateKey();
    downloadTextFile({
      content: json,
      filename: `annahda-v2-backup-logs-${stamp}.json`,
      mimeType: 'application/json',
      lang,
      onNotify: showToast,
      prependUtf8Bom: false,
      successMessageBn: 'লগ ও ২.০০ ব্যাকআপ ফাইল (.json) ডাউনলোড সম্পন্ন হয়েছে',
      successMessageEn: 'Logs & v2.00 companion backup (.json) downloaded',
    });
  };

  const handleBackfillStudentDirectory = async (): Promise<number> => {
    if (!workspace) return 0;
    if (!verifyAdminOrPrompt('শিক্ষকদের শিক্ষার্থী তালিকা তৈরি')) return 0;
    const count = await backfillStudentDirectory(workspace.id);
    const historyCount = await backfillEnrollmentHistory(workspace.id, workspace.academicYear);
    await rebuildGuardianAccess(workspace.id);
    void logWorkspaceActivity(workspace.id, {
      moduleKey: 'settings',
      locationBn: 'শিক্ষার্থী ডিরেক্টরি ও ইতিহাস সিঙ্ক',
      locationEn: 'Student Directory & History Sync',
      actionType: 'settings',
      summaryBn: `${formatNumber(count, 'bn')} জন শিক্ষার্থীর ডিরেক্টরি ও ${formatNumber(historyCount, 'bn')}টি ইতিহাস হালনাগাদ হয়েছে`,
      summaryEn: `Synced directory for ${count} students and ${historyCount} history records`,
      scope: 'system',
    });
    showToast(
      lang === 'bn'
        ? `${formatNumber(count, 'bn')} জন শিক্ষার্থীর নিরাপদ তালিকা ও ${formatNumber(historyCount, 'bn')}টি নতুন ইতিহাস তৈরি হয়েছে`
        : `Directory prepared for ${count} students; ${historyCount} history records created`
    );
    return count;
  };

  const handleRestoreFullBackup = async (backup: FullWorkspaceBackup): Promise<number> => {
    if (!workspace) return 0;
    if (!verifyAdminOrPrompt('ব্যাকআপ থেকে ডেটা রিস্টোর')) return 0;
    const restoredCount = await restoreFullWorkspaceBackup(
      workspace.id,
      verifiedEmail || 'অ্যাডমিন',
      backup,
      {
        students: new Set(students.map((s) => s.id)),
        feePayments: new Set(feePayments.map((p) => p.id)),
        notices: new Set(notices.map((n) => n.id)),
        dailyLogs: new Set(dailyLogs.map((l) => l.id)),
      }
    );
    setBackupHealthTick((n) => n + 1);
    showToast(
      lang === 'bn'
        ? `ব্যাকআপ থেকে ${formatNumber(restoredCount, 'bn')}টি রেকর্ড পুনরুদ্ধার হয়েছে`
        : `Restored ${restoredCount} records from backup`
    );
    return restoredCount;
  };

  const handleRollbackPromotion = async (
    targetStudents: StudentAdmission[],
    reasonBn?: string
  ): Promise<number> => {
    if (!workspace) return 0;
    if (!verifyAcademicLeaderOrPrompt('প্রোমোশন রোলব্যাক (পূর্বের শ্রেণিতে ফেরানো)')) return 0;
    const count = await rollbackPromotedStudents(
      workspace.id,
      verifiedEmail || 'স্টাফ (অফিস)',
      hijriOffsetDays,
      targetStudents,
      { reasonBn }
    );
    if (count > 0) {
      refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
      showToast(
        lang === 'bn'
          ? `${formatNumber(count, 'bn')} জন শিক্ষার্থীর প্রোমোশন রোলব্যাক করা হয়েছে`
          : `Rolled back promotion for ${count} student(s)`
      );
    }
    return count;
  };

  const handleToggleDoc = async (student: StudentAdmission, docId: string) => {
    if (!workspace) return;
    if (!verifyUnlockOrPrompt('ডকুমেন্ট আপডেট')) return;
    await toggleStudentDocument(
      workspace.id,
      verifiedEmail || 'স্টাফ (অফিস)',
      student,
      docId,
      docTypes,
      hijriOffsetDays
    );
    refreshCachedCollections('students', 'studentDirectory');
    showToast(
      lang === 'bn' ? 'ডকুমেন্ট অবস্থা আপডেট হয়েছে' : 'Document checklist updated'
    );
  };

  return {
    handleOpenAddModal,
    handleOpenEditStudentModal,
    handleSaveStudent,
    handleDeleteStudent,
    handleRemoveStudent,
    handleRestoreStudent,
    handlePromoteStudents,
    handlePromoteAllClasses,
    handleUpdateClassRolls,
    handleRollbackPromotion,
    handleDownloadFullBackup,
    handleDownloadV2Backup,
    handleBackfillStudentDirectory,
    handleRestoreFullBackup,
    handleToggleDoc,
  };
}
