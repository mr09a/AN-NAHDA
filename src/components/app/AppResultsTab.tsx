// এই ফাইলটি পরীক্ষা, রেজাল্ট এন্ট্রি, মার্কশীট প্রকাশ ও পরীক্ষার রুটিন ট্যাব পরিচালনা করে।
import type { AppCtx } from '../../hooks/useAppController';
import { dedupeExamResults, examResultId, normalizeExamYear, resultTerm } from '../../lib/reportCard';
import { applyOutboxToExamResults } from '../../lib/v2/examMarksOutbox';
import { withPendingWriteTracking } from '../../lib/v2/offlineQueue';
import { mergeExamResultRows } from '../../lib/examSync';
import { deleteExamScheduleEntry, saveExamScheduleEntry } from '../../lib/v2/v2Service';
import { formatNumber } from '../../lib/i18n';
import { canDirectEditClass } from '../../lib/classChangeAccess';
import {
  backfillExamResultTerms,
  logWorkspaceActivity,
  publishExamResults,
  saveExamResult,
  saveExamResultsBatch,
  saveStudentAdmission,
  seedBoardSubjectsForClass,
  submitClassChangeRequest,
  type BatchExamSaveOutcome,
} from '../../lib/workspaceService';
import type { StudentAdmission, StudentFormPayload } from '../../types/madrasa';
import { ExamResultsView } from './lazyViews';

export function AppResultsTab({ app }: { app: AppCtx }) {
  const {
    activeMember,
    activeTab,
    authUser,
    canManageSubjects,
    classes,
    displayRole,
    docTypes,
    editableClassIds,
    effectiveCanAdmin,
    effectiveGuardianStudentIdSet,
    effectiveGuardianStudents,
    effectiveIsOfficeManager,
    enrollmentHistory,
    examResults,
    examSchedules,
    examSubjects,
    examSubjectsLoaded,
    filterClassId,
    hijriOffsetDays,
    lang,
    navigateTo,
    portalRole,
    refreshCachedCollections,
    setExamResults,
    showToast,
    students,
    verifiedEmail,
    verifyUnlockOrPrompt,
    workspace,
  } = app;

  if (activeTab !== 'results') return null;

  const baseExamResults =
    displayRole === 'guardian'
      ? examResults.filter((r) => effectiveGuardianStudentIdSet.has(r.studentId))
      : examResults;
  const visibleExamResults =
    displayRole === 'guardian'
      ? baseExamResults
      : applyOutboxToExamResults(workspace.id, baseExamResults, examSubjects);

  return (
    <ExamResultsView
      workspaceId={workspace.id}
      madrasaNameBn={workspace.madrasaNameBn}
      madrasaNameEn={workspace.madrasaNameEn}
      academicYear={workspace.academicYear}
      hijriOffsetDays={hijriOffsetDays}
      classes={classes}
      students={displayRole === 'guardian' ? effectiveGuardianStudents : students}
      enrollmentHistory={displayRole === 'guardian' ? [] : enrollmentHistory}
      canAdminOverrideLock={
        displayRole === 'admin' || displayRole === 'head_teacher'
      }
      examSubjects={examSubjects}
      subjectsLoaded={examSubjectsLoaded}
      examResults={visibleExamResults}
      editableClassIds={
        displayRole === 'guardian' || displayRole === 'viewer'
          ? []
          : displayRole === 'admin' || displayRole === 'head_teacher'
            ? null
            : editableClassIds || []
      }
      defaultClassId={filterClassId !== 'all' ? filterClassId : undefined}
      canManageSubjects={
        effectiveCanAdmin || (displayRole === 'head_teacher' && canManageSubjects)
      }
      canPublish={
        displayRole === 'admin' ||
        displayRole === 'head_teacher' ||
        displayRole === 'class_teacher' ||
        displayRole === 'subject_teacher'
      }
      canManageSchedules={
        displayRole === 'admin' ||
        displayRole === 'head_teacher' ||
        (displayRole === 'class_teacher' && Array.isArray(editableClassIds) && editableClassIds.length > 0)
      }
      scheduleManageableClassIds={
        displayRole === 'admin' || displayRole === 'head_teacher'
          ? null
          : displayRole === 'class_teacher'
            ? (editableClassIds || [])
            : []
      }
      readOnlyGuardian={displayRole === 'guardian'}
      lang={lang}
      onSeedBoardSubjects={async (classId) => {
        if (!verifyUnlockOrPrompt('বোর্ড বিষয় লোড')) return;
        const existingIds = examSubjects
          .filter((s) => s.classId === classId)
          .map((s) => s.id);
        await seedBoardSubjectsForClass(workspace.id, classId, existingIds);
        refreshCachedCollections('examSubjects');
        showToast(
          lang === 'bn'
            ? 'আদর্শ বোর্ড বিষয় ও নম্বর বণ্টন হালনাগাদ হয়েছে'
            : 'Standard board subjects synced'
        );
      }}
      onSaveResult={async (result, studentName, meta) => {
        if (!verifyUnlockOrPrompt('রেজাল্ট সংরক্ষণ')) {
          throw new Error(
            lang === 'bn'
              ? 'নম্বর সংরক্ষণ করতে আপনার অ্যাকাউন্ট আনলক বা লগইন করুন।'
              : 'Please sign in or unlock your account before saving.'
          );
        }
        if (!canDirectEditClass(displayRole, editableClassIds, result.classId)) {
          await submitClassChangeRequest(workspace.id, {
            requestType: 'exam_result',
            targetClassId: result.classId,
            targetId: examResultId(
              normalizeExamYear(result.examYear),
              resultTerm(result),
              result.studentId
            ),
            targetLabel: studentName,
            reason:
              lang === 'bn'
                ? 'অন্য শ্রেণির ফলাফল/নম্বর পরিবর্তনের আবেদন'
                : 'Cross-class exam mark change request',
            changedFields: ['examResult'],
            beforeSnapshot: {},
            proposedPayload: { note: `${studentName} (${result.classId})` },
            requestedByUid: authUser?.uid || '',
            requestedByName: activeMember?.displayName || verifiedEmail || 'শিক্ষক',
            requestedByRole: displayRole,
          });
          showToast(
            lang === 'bn'
              ? `${studentName}-এর নম্বরের পরিবর্তনের আবেদন পাঠানো হয়েছে — শ্রেণি শিক্ষক, প্রধান শিক্ষক বা অ্যাডমিন অনুমোদন করলে আপডেট হবে।`
              : `Mark change request submitted for ${studentName}`
          );
          return;
        }
        const rTerm = resultTerm(result);
        const rYear = normalizeExamYear(result.examYear);
        const rId = examResultId(rYear, rTerm, result.studentId);
        const previousResult =
          examResults.find(
            (ex) =>
              examResultId(
                normalizeExamYear(ex.examYear),
                resultTerm(ex),
                ex.studentId
              ) === rId
          ) || null;
        const saved = await withPendingWriteTracking(
          `রেজাল্ট: ${studentName}`,
          `Exam mark: ${studentName}`,
          () =>
            saveExamResult(
              workspace.id,
              activeMember?.displayName || verifiedEmail || 'স্টাফ (অফিস)',
              hijriOffsetDays,
              result,
              studentName,
              {
                previousResult,
                subjects: examSubjects,
                changedSubjectIds: meta?.changedSubjectIds,
                removedSubjectIds: meta?.removedSubjectIds,
                allowOverridePublished:
                  displayRole === 'admin' || displayRole === 'head_teacher',
              }
            )
        );
        if (!saved) {
          throw new Error(
            lang === 'bn'
              ? `${studentName}-এর নম্বর সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।`
              : `Could not save marks for ${studentName}. Please try again.`
          );
        }
        setExamResults((prev) => dedupeExamResults(mergeExamResultRows(prev, [saved])));
        if (saved.offlineQueued) {
          showToast(
            lang === 'bn'
              ? `ইন্টারনেট নেই — ${studentName}-এর নম্বর ফোনে নিরাপদে জমা আছে, নেট এলেই অটো সেভ হবে`
              : `Offline — ${studentName}'s mark saved on device and will auto-sync online`
          );
        } else {
          showToast(
            lang === 'bn'
              ? `${studentName}-এর রেজাল্ট সংরক্ষণ হয়েছে`
              : `Result saved for ${studentName}`
          );
        }
      }}
      onSaveResultsBatch={async (entries, contextLabel, options) => {
        if (!verifyUnlockOrPrompt('রেজাল্ট সংরক্ষণ')) {
          throw new Error(
            lang === 'bn'
              ? 'নম্বর সংরক্ষণ করতে আপনার অ্যাকাউন্ট আনলক বা লগইন করুন।'
              : 'Please sign in or unlock your account before saving.'
          );
        }
        const blockedEntry = entries.find(
          (entry) => !canDirectEditClass(displayRole, editableClassIds, entry.result.classId)
        );
        if (blockedEntry) {
          throw new Error(
            lang === 'bn'
              ? 'অন্য শ্রেণির নম্বর সরাসরি বদলানো যাবে না। পরিবর্তনের আবেদন পেজ থেকে অনুমোদনের আবেদন করুন।'
              : 'Cross-class marks cannot be edited directly. Submit a request from Change Requests.'
          );
        }
        const outcome = await withPendingWriteTracking(
          `একসাথে নম্বর (${entries.length} জন)`,
          `Batch marks (${entries.length} students)`,
          () =>
            saveExamResultsBatch(
              workspace.id,
              activeMember?.displayName || verifiedEmail || 'স্টাফ (অফিস)',
              hijriOffsetDays,
              entries,
              contextLabel,
              {
                previousResults: examResults,
                subjects: examSubjects,
                allowOverridePublished:
                  displayRole === 'admin' || displayRole === 'head_teacher',
                onChunkSaved: (savedIds, chunkMerged) => {
                  if (chunkMerged.length > 0) {
                    setExamResults((prev) =>
                      dedupeExamResults(mergeExamResultRows(prev, chunkMerged))
                    );
                  }
                  options?.onChunkSaved?.(savedIds, chunkMerged);
                },
              }
            )
        );
        if (outcome?.mergedResults?.length) {
          setExamResults((prev) =>
            dedupeExamResults(mergeExamResultRows(prev, outcome.mergedResults))
          );
        }
        if (outcome?.failedEntries?.length) {
          const firstFail = outcome.failedEntries[0];
          const err = new Error(
            lang === 'bn'
              ? `${firstFail.studentName}${outcome.failedEntries.length > 1 ? ` ও আরও ${outcome.failedEntries.length - 1} জন` : ''}: ${firstFail.reason}`
              : `${firstFail.studentName}${outcome.failedEntries.length > 1 ? ` +${outcome.failedEntries.length - 1} more` : ''}: ${firstFail.reason}`
          ) as Error & { outcome?: BatchExamSaveOutcome };
          err.outcome = outcome;
          throw err;
        }
        return outcome;
      }}
      onQuickAddStudent={async (classId, nameBn) => {
        if (!verifyUnlockOrPrompt('নতুন ছাত্র যোগ')) return null;
        if (!canDirectEditClass(displayRole, editableClassIds, classId)) {
          await submitClassChangeRequest(workspace.id, {
            requestType: 'student_add',
            targetClassId: classId,
            targetLabel: nameBn.trim() || 'শিক্ষার্থী',
            reason:
              lang === 'bn'
                ? 'রেজাল্ট লিস্ট থেকে অন্য শ্রেণিতে নতুন শিক্ষার্থী যুক্তের আবেদন'
                : 'Cross-class student addition request',
            changedFields: ['nameBn', 'classId'],
            beforeSnapshot: {},
            proposedPayload: { classId, nameBn: nameBn.trim(), studentType: 'new', section: 'ক' },
            requestedByUid: authUser?.uid || '',
            requestedByName: activeMember?.displayName || verifiedEmail || 'শিক্ষক',
            requestedByRole: displayRole,
          });
          showToast(
            lang === 'bn'
              ? 'অন্য শ্রেণির শিক্ষার্থী যুক্তের আবেদন পাঠানো হয়েছে — অনুমোদনের পর সবাই দেখতে পাবেন।'
              : 'Student addition request submitted for approval.'
          );
          return null;
        }
        const trimmedName = nameBn.trim();
        if (!trimmedName) return null;
        const clsObj = classes.find((c) => c.id === classId);
        const maxRoll = students
          .filter(
            (s) =>
              s.classId === classId &&
              (!s.enrollmentStatus || s.enrollmentStatus === 'active')
          )
          .reduce((m, s) => Math.max(m, Number(s.classRoll) || 0), 0);
        const nextRoll = maxRoll + 1;
        const admissionNo = `${workspace.academicYear}-${String(clsObj?.order ?? 1).padStart(2, '0')}${String(nextRoll).padStart(3, '0')}`;
        const todayKey = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Dhaka',
        }).format(new Date());
        const payload: StudentFormPayload = {
          admissionNo,
          classRoll: nextRoll,
          studentType: 'existing',
          nameBn: trimmedName,
          nameEn: '',
          fatherName: '',
          motherName: '',
          birthDate: '',
          birthRegNo: '',
          bloodGroup: '',
          classId,
          section: 'ক',
          guardianName: '',
          guardianRelation: '',
          guardianPhone: '',
          guardianPhone2: '',
          address: '',
          admissionDate: todayKey,
          submittedDocIds: [],
          notes: 'রেজাল্ট লিস্ট থেকে দ্রুত যুক্ত (সম্পূর্ণ তথ্য পরে আপডেট করুন)',
        };
        const newId = await saveStudentAdmission(
          workspace.id,
          activeMember?.displayName || verifiedEmail || 'স্টাফ (অফিস)',
          null,
          payload,
          docTypes,
          hijriOffsetDays,
          {
            academicYear: workspace.academicYear,
            canEditSensitiveFields:
              portalRole === 'admin' ||
              portalRole === 'head_teacher' ||
              portalRole === 'moderator',
          }
        );
        refreshCachedCollections(
          'students',
          'studentDirectory',
          'enrollmentHistory',
          'classes'
        );
        showToast(
          lang === 'bn'
            ? `${trimmedName} (রোল ${formatNumber(nextRoll, 'bn')}) দ্রুত যুক্ত হয়েছে`
            : `Quick-added ${trimmedName} (Roll ${nextRoll})`
        );
        return {
          id: newId,
          ...payload,
          docStatus: 'complete',
          enrollmentStatus: 'active',
          createdBy: verifiedEmail || 'office',
          createdAt: null,
          updatedAt: null,
        } as StudentAdmission;
      }}
      onOpenSubjectSettings={() => {
        navigateTo('settings', { settingsSec: 'subjects' });
      }}
      onPublishResults={async (input) => {
        if (!verifyUnlockOrPrompt('ফলাফল প্রকাশ')) {
          throw new Error(
            lang === 'bn'
              ? 'ফলাফল প্রকাশ করতে আপনার অ্যাকাউন্ট আনলক বা লগইন করুন।'
              : 'Please sign in or unlock your account first.'
          );
        }
        if (!canDirectEditClass(displayRole, editableClassIds, input.classId)) {
          throw new Error(
            lang === 'bn'
              ? 'শুধু ওই শ্রেণির নির্ধারিত শ্রেণি শিক্ষক, প্রধান শিক্ষক বা অ্যাডমিন ফলাফল প্রকাশ করতে পারবেন।'
              : 'Only the assigned class teacher, head teacher, or admin can publish this class.'
          );
        }
        if (
          !input.published &&
          displayRole !== 'admin' &&
          displayRole !== 'head_teacher'
        ) {
          throw new Error(
            lang === 'bn'
              ? 'প্রকাশিত ফলাফল তালাবদ্ধ আছে — শুধু অ্যাডমিন বা প্রধান শিক্ষক আনলক (অপ্রকাশ) করতে পারবেন।'
              : 'Published results are locked. Only Admin or Head Teacher can unlock/unpublish them.'
          );
        }
        const outcome = await publishExamResults(
          workspace.id,
          activeMember?.displayName || verifiedEmail || 'স্টাফ (অফিস)',
          hijriOffsetDays,
          { ...input, publish: input.published, subjects: input.subjects ?? examSubjects }
        );
        if (outcome?.mergedResults?.length) {
          setExamResults((prev) =>
            dedupeExamResults(mergeExamResultRows(prev, outcome.mergedResults))
          );
        } else {
          refreshCachedCollections('examResults');
        }
      }}
      canBackfillLegacy={
        effectiveCanAdmin || (displayRole === 'head_teacher' && canManageSubjects)
      }
      onBackfillLegacy={async () => {
        if (!verifyUnlockOrPrompt('পুরনো রেজাল্ট আপডেট')) return;
        await backfillExamResultTerms(
          workspace.id,
          activeMember?.displayName || verifiedEmail || 'স্টাফ (অফিস)',
          examResults
        );
        refreshCachedCollections('examResults');
      }}
      examSchedules={examSchedules}
      showPrivateContact={effectiveIsOfficeManager}
      onSaveExamSchedule={async (payload) => {
        if (!verifyUnlockOrPrompt('পরীক্ষার রুটিন সংরক্ষণ')) return;
        await saveExamScheduleEntry(workspace.id, payload);
        refreshCachedCollections('examSchedules');
        showToast(lang === 'bn' ? 'পরীক্ষার রুটিন সংরক্ষিত হয়েছে' : 'Exam schedule saved');
      }}
      onDeleteExamSchedule={async (entry) => {
        if (!verifyUnlockOrPrompt('পরীক্ষার রুটিন মুছে ফেলা')) return;
        await deleteExamScheduleEntry(
          workspace.id,
          entry.id,
          entry.subjectBn,
          entry.classId
        );
        refreshCachedCollections('examSchedules');
        showToast(lang === 'bn' ? 'পরীক্ষার রুটিন মুছে ফেলা হয়েছে' : 'Exam schedule deleted');
      }}
      onNotify={showToast}
      onLogActivity={(entry) => {
        if (!authUser) return;
        void logWorkspaceActivity(workspace.id, {
          moduleKey: 'results',
          locationBn: 'পরীক্ষা ও একাডেমিক ট্রান্সক্রিপ্ট',
          locationEn: 'Exams & Transcripts',
          actionType: entry.actionType,
          summaryBn: entry.summaryBn,
          summaryEn: entry.summaryEn,
          classId: entry.classId,
          targetId: entry.targetId,
          targetLabel: entry.targetLabel,
          scope: 'academic',
        });
      }}
    />
  );
}
