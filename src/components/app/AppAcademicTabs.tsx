// এই ফাইলটি শিক্ষার্থী তালিকা, অসম্পূর্ণ ডকুমেন্ট, রুটিন, ছুটি/নোটিশ এবং দৈনিক কার্যক্রম ট্যাবগুলো পরিচালনা করে।
import type { AppCtx } from '../../hooks/useAppController';
import { canDirectEditClass } from '../../lib/classChangeAccess';
import {
  deleteAllRoutineEntriesBatch,
  deleteHolidayEntry,
  deleteNoticeEntry,
  deleteRoutineEntry,
  diffStudentFormChanges,
  saveHolidayEntry,
  saveNoticeEntry,
  saveRoutineEntry,
  saveStudentAdmission,
  seedDefaultHolidays,
  seedDefaultRoutineForClass,
  standardizeAllRoutineTimes,
  submitClassChangeRequest,
} from '../../lib/workspaceService';
import {
  DailyLogView,
  HolidaysAndNoticesView,
  RoutineView,
  StudentsAndMissingView,
} from './lazyViews';

export function AppAcademicTabs({ app }: { app: AppCtx }) {
  const {
    activeMember,
    activeTab,
    activityLogs,
    classes,
    dailyLogs,
    displayRole,
    docTypes,
    editableClassIds,
    effectiveCanAdmin,
    effectiveCanManageStudents,
    effectiveIsOfficeManager,
    enrollmentHistory,
    examResults,
    feePayments,
    filterClassId,
    filterMissingDocId,
    filterResetNonce,
    focusedStudentId,
    handleOpenAddModal,
    handleOpenEditStudentModal,
    handleRemoveStudent,
    handleRestoreStudent,
    handleRollbackPromotion,
    handleToggleDoc,
    handleUpdateClassRolls,
    hijriOffsetDays,
    holidays,
    isPreviewingOtherRole,
    lang,
    madrasaTitle,
    members,
    notices,
    openUnlockModal,
    refreshCachedCollections,
    routines,
    setFilterClassId,
    setFilterMissingDocId,
    setFocusedStudentId,
    showToast,
    studentEntryClassIds,
    students,
    verifiedEmail,
    verifyUnlockOrPrompt,
    workspace,
    authUser,
  } = app;

  const isTeacherReadOnly =
    displayRole === 'subject_teacher' || displayRole === 'class_teacher';

  return (
    <>
      {(activeTab === 'students' || activeTab === 'missing_docs') && (
        <StudentsAndMissingView
          mode={activeTab === 'missing_docs' ? 'missing_docs' : 'students'}
          madrasaName={madrasaTitle}
          classes={classes}
          docTypes={docTypes}
          students={students}
          enrollmentHistory={enrollmentHistory}
          examResults={examResults}
          feePayments={feePayments}
          academicYear={workspace.academicYear}
          canArchive={effectiveCanAdmin || displayRole === 'head_teacher'}
          canRollbackPromotion={effectiveCanAdmin || displayRole === 'head_teacher'}
          onRestoreStudent={handleRestoreStudent}
          onRollbackPromotion={handleRollbackPromotion}
          onUpdateClassRolls={
            effectiveCanAdmin || displayRole === 'head_teacher' || displayRole === 'moderator'
              ? handleUpdateClassRolls
              : undefined
          }
          editableClassIds={effectiveCanManageStudents ? studentEntryClassIds : []}
          readOnly={isPreviewingOtherRole || (isTeacherReadOnly && !effectiveIsOfficeManager)}
          canViewFullDetails={true}
          directEditMode={!isPreviewingOtherRole && isTeacherReadOnly && !effectiveIsOfficeManager}
          onDirectSaveStudent={async ({ mode: editMode, existingStudent, payload }) => {
            if (!authUser?.uid) {
              throw new Error(lang === 'bn' ? 'তথ্য সেভ করতে লগইন করুন।' : 'Please sign in first.');
            }
            const targetClassId =
              editMode === 'edit' && existingStudent ? existingStudent.classId : payload.classId;
            const allowedDirect = canDirectEditClass(
              displayRole,
              editableClassIds,
              targetClassId
            );
            if (!allowedDirect) {
              const diff = diffStudentFormChanges(
                editMode === 'edit' ? existingStudent : null,
                payload
              );
              await submitClassChangeRequest(workspace.id, {
                requestType: editMode === 'add' ? 'student_add' : 'student_edit',
                targetClassId,
                targetId: editMode === 'edit' && existingStudent ? existingStudent.id : '',
                targetLabel: payload.nameBn || payload.nameEn || 'শিক্ষার্থী',
                reason:
                  lang === 'bn'
                    ? 'অন্য শ্রেণির শিক্ষক কর্তৃক পরিবর্তনের আবেদন'
                    : 'Cross-class teacher change request',
                changedFields: diff.changedFields,
                beforeSnapshot: diff.beforeSnapshot,
                proposedPayload: diff.sanitizedProposed as unknown as Record<string, unknown>,
                requestedByUid: authUser.uid,
                requestedByName: activeMember?.displayName || verifiedEmail || 'শিক্ষক',
                requestedByRole: displayRole,
              });
              showToast(
                lang === 'bn'
                  ? `“${payload.nameBn}”-এর পরিবর্তনের আবেদন পাঠানো হয়েছে — শ্রেণি শিক্ষক, প্রধান শিক্ষক বা অ্যাডমিন অনুমোদন করলে সাথে সাথে সবার পর্দায় দেখাবে।`
                  : `Change request submitted for ${payload.nameEn || payload.nameBn}`
              );
              return;
            }
            await saveStudentAdmission(
              workspace.id,
              activeMember?.displayName || verifiedEmail || 'শিক্ষক',
              editMode === 'edit' ? existingStudent : null,
              payload,
              docTypes,
              hijriOffsetDays,
              {
                academicYear: workspace.academicYear,
                canEditSensitiveFields: true,
              }
            );
            refreshCachedCollections('students', 'enrollmentHistory', 'activityLogs-own', 'activityLogs-scope');
            showToast(
              lang === 'bn'
                ? editMode === 'add'
                  ? `“${payload.nameBn}” যুক্ত হয়েছে`
                  : `“${payload.nameBn}”-এর তথ্য হালনাগাদ হয়েছে`
                : editMode === 'add'
                  ? `Added ${payload.nameEn || payload.nameBn}`
                  : `Updated ${payload.nameEn || payload.nameBn}`
            );
          }}
          lang={lang}
          selectedClassId={filterClassId}
          onClassFilterChange={setFilterClassId}
          selectedMissingDocId={filterMissingDocId}
          onMissingDocFilterChange={setFilterMissingDocId}
          filterResetNonce={filterResetNonce}
          onAddStudent={(classId) => handleOpenAddModal(classId)}
          onEditStudent={handleOpenEditStudentModal}
          onToggleDoc={handleToggleDoc}
          onRemoveStudent={handleRemoveStudent}
          focusedStudentId={focusedStudentId}
          onClearFocusedStudent={() => setFocusedStudentId(null)}
          onNotify={showToast}
        />
      )}

      {activeTab === 'routine' && (
        <RoutineView
          madrasaName={madrasaTitle}
          classes={classes}
          routines={routines}
          members={members}
          canEdit={!isPreviewingOtherRole && (effectiveCanAdmin || displayRole === 'head_teacher')}
          canDelete={!isPreviewingOtherRole && (effectiveCanAdmin || displayRole === 'head_teacher')}
          readOnly={isPreviewingOtherRole}
          isPreviewMode={isPreviewingOtherRole}
          editableClassIds={editableClassIds}
          currentUserName={activeMember?.displayName || ''}
          currentUserEmail={verifiedEmail || ''}
          lang={lang}
          onSaveRoutine={async (routineId, payload) => {
            if (!verifyUnlockOrPrompt('রুটিন সংরক্ষণ')) return;
            await saveRoutineEntry(workspace.id, {
              ...payload,
              ...(routineId ? { id: routineId } : {}),
            });
            refreshCachedCollections('routines');
            showToast(lang === 'bn' ? 'ক্লাস রুটিন সংরক্ষিত হয়েছে' : 'Routine saved');
          }}
          onDeleteRoutine={async (routineId) => {
            if (!verifyUnlockOrPrompt('রুটিন মুছে ফেলা')) return;
            await deleteRoutineEntry(workspace.id, routineId);
            refreshCachedCollections('routines');
            showToast(lang === 'bn' ? 'রুটিন মুছে ফেলা হয়েছে' : 'Routine deleted');
          }}
          onDeleteAllRoutines={async (routineIds) => {
            if (!verifyUnlockOrPrompt('পুরনো সব রুটিন মুছে ফেলা')) return 0;
            const deleted = await deleteAllRoutineEntriesBatch(workspace.id, routineIds);
            refreshCachedCollections('routines');
            showToast(
              lang === 'bn'
                ? `পুরনো রুটিনের ${deleted}টি পিরিয়ড ব্যাচ আকারে মুছে ফেলা হয়েছে`
                : `Deleted ${deleted} routine periods`
            );
            return deleted;
          }}
          onSeedDefaultRoutine={async (classId) => {
            if (!verifyUnlockOrPrompt('ডিফল্ট রুটিন যোগ')) return;
            await seedDefaultRoutineForClass(workspace.id, classId);
            refreshCachedCollections('routines');
            showToast(lang === 'bn' ? 'আদর্শ রুটিন যুক্ত হয়েছে' : 'Default routine seeded');
          }}
          onStandardizeTimes={async () => {
            if (!verifyUnlockOrPrompt('রুটিনের সময় মানসম্মতকরণ')) return;
            await standardizeAllRoutineTimes(workspace.id, routines);
            refreshCachedCollections('routines');
            showToast(lang === 'bn' ? 'সকল রুটিনের সময় হালনাগাদ হয়েছে' : 'Routine times standardized');
          }}
          onPromptUnlock={() => openUnlockModal('staff')}
          onNotify={showToast}
        />
      )}

      {activeTab === 'holidays' && (
        <HolidaysAndNoticesView
          madrasaName={madrasaTitle}
          academicYear={workspace.academicYear}
          holidays={holidays}
          notices={notices}
          canEdit={!isPreviewingOtherRole && (effectiveCanAdmin || displayRole === 'head_teacher')}
          canDelete={!isPreviewingOtherRole && (effectiveCanAdmin || displayRole === 'head_teacher')}
          portalRole={displayRole}
          lang={lang}
          onSaveHoliday={async (holidayId, payload) => {
            if (!verifyUnlockOrPrompt('ছুটি সংরক্ষণ')) return;
            await saveHolidayEntry(workspace.id, {
              ...payload,
              ...(holidayId ? { id: holidayId } : {}),
            });
            refreshCachedCollections('holidays');
            showToast(lang === 'bn' ? 'ছুটির তথ্য সংরক্ষিত হয়েছে' : 'Holiday saved');
          }}
          onDeleteHoliday={async (holidayId) => {
            if (!verifyUnlockOrPrompt('ছুটি মুছে ফেলা')) return;
            await deleteHolidayEntry(workspace.id, holidayId);
            refreshCachedCollections('holidays');
          }}
          onSeedDefaultHolidays={async () => {
            if (!verifyUnlockOrPrompt('ডিফল্ট ছুটি যোগ')) return;
            const yr = workspace.academicYear === '2027' ? '2027' : '2026';
            await seedDefaultHolidays(workspace.id, yr);
            refreshCachedCollections('holidays');
            showToast(lang === 'bn' ? 'বার্ষিক ছুটির তালিকা যুক্ত হয়েছে' : 'Holidays seeded');
          }}
          onSaveNotice={async (noticeId, payload) => {
            if (!verifyUnlockOrPrompt('নোটিশ প্রকাশ')) return;
            await saveNoticeEntry(workspace.id, {
              ...payload,
              ...(noticeId ? { id: noticeId } : {}),
            });
            refreshCachedCollections('notices');
            showToast(lang === 'bn' ? 'নোটিশ প্রকাশিত হয়েছে' : 'Notice posted');
          }}
          onDeleteNotice={async (noticeId) => {
            if (!verifyUnlockOrPrompt('নোটিশ মুছে ফেলা')) return;
            await deleteNoticeEntry(workspace.id, noticeId);
            refreshCachedCollections('notices');
          }}
          onPromptUnlock={() => openUnlockModal('staff')}
          onNotify={showToast}
        />
      )}

      {activeTab === 'daily_log' && (
        <DailyLogView
          madrasaName={madrasaTitle}
          classes={classes}
          students={students}
          dailyLogs={dailyLogs}
          activityLogs={activityLogs}
          portalRole={displayRole}
          currentUserUid={authUser?.uid || ''}
          isOfficeManager={effectiveIsOfficeManager}
          hijriOffsetDays={hijriOffsetDays}
          lang={lang}
          onNotify={showToast}
        />
      )}
    </>
  );
}
