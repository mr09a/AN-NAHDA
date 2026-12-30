// এই ফাইলটি ফি আদায়, আয়-ব্যয় হিসাব, রিপোর্ট এবং পরীক্ষা ও রেজাল্ট ট্যাবগুলো পরিচালনা করে।
import { useEffect, useState } from 'react';
import type { AppCtx } from '../../hooks/useAppController';
import { withPendingWriteTracking } from '../../lib/v2/offlineQueue';
import {
  reverseFeePayment,
  saveAccountCategory,
  saveAccountEntry,
  saveFeePayment,
  submitFeeDiscountRequest,
  subscribeFeeDiscountRequests,
  updateClassFeeStructure,
  voidAccountEntry,
} from '../../lib/workspaceService';
import { AccountsView, FeesView, ReportsView } from './lazyViews';
import { AppResultsTab } from './AppResultsTab';

export function AppFinanceAndResultsTabs({ app }: { app: AppCtx }) {
  const {
    accountCategories,
    accountEntries,
    activeMember,
    activeTab,
    authUser,
    canAdmin,
    classes,
    displayRole,
    editableClassIds,
    effectiveCanAdmin,
    effectiveCanAdminOrMod,
    effectiveGuardianStudentIdSet,
    effectiveGuardianStudents,
    effectiveIsOfficeManager,
    examSchedules,
    feePayments,
    hijriOffsetDays,
    lang,
    madrasaTitle,
    navigateTo,
    openUnlockModal,
    refreshCachedCollections,
    showToast,
    students,
    verifiedEmail,
    verifyAdminOrPrompt,
    verifyUnlockOrPrompt,
    workspace,
  } = app;

  const [pendingFeeDiscountCount, setPendingFeeDiscountCount] = useState(0);
  useEffect(() => {
    if (
      activeTab !== 'fees' ||
      !workspace.id ||
      !authUser?.uid ||
      !effectiveIsOfficeManager
    ) {
      setPendingFeeDiscountCount(0);
      return;
    }
    const unsub = subscribeFeeDiscountRequests(
      workspace.id,
      (rows) => {
        setPendingFeeDiscountCount(rows.filter((r) => r.status === 'pending').length);
      },
      () => setPendingFeeDiscountCount(0)
    );
    return () => {
      unsub();
    };
  }, [activeTab, workspace.id, authUser?.uid, effectiveIsOfficeManager]);

  return (
    <>
      {activeTab === 'fees' && (
        <FeesView
          madrasaName={madrasaTitle}
          academicYear={workspace.academicYear}
          classes={classes}
          students={displayRole === 'guardian' ? effectiveGuardianStudents : students}
          feePayments={
            displayRole === 'guardian'
              ? feePayments.filter((p) => effectiveGuardianStudentIdSet.has(p.studentId))
              : feePayments
          }
          canCollectFees={effectiveIsOfficeManager}
          canAdmin={effectiveCanAdmin}
          editableClassIds={effectiveCanAdminOrMod ? editableClassIds : []}
          readOnlyGuardian={displayRole === 'guardian'}
          lang={lang}
          onSaveFeePayment={async (payload, studentName) => {
            if (!verifyUnlockOrPrompt('বেতন / ফি আদায়')) throw new Error('ফি আদায়ের অনুমতি নেই।');
            const saved = await withPendingWriteTracking(
              `ফি আদায়: ${studentName}`,
              `Fee payment: ${studentName}`,
              () =>
                saveFeePayment(
                  workspace.id,
                  activeMember?.displayName || verifiedEmail || 'স্টাফ (অফিস)',
                  hijriOffsetDays,
                  payload,
                  studentName
                )
            );
            refreshCachedCollections('feePayments');
            showToast(
              saved.queued
                ? `${studentName}-এর ফি ফোনে জমা হয়েছে — নেট এলেই নিজে পাঠিয়ে রসিদ হবে, দ্বিগুণ হবে না`
                : saved.duplicate
                  ? `এই জমা আগেই সংরক্ষিত ছিল; রসিদ ${saved.receiptNo}`
                  : `${studentName}-এর ফি রসিদ সংরক্ষণ হয়েছে: ${saved.receiptNo}`
            );
            return saved;
          }}
          onReverseFeePayment={async (payment, entryType, amount, reason, studentName) => {
            if (!verifyAdminOrPrompt('ফি বাতিল/ফেরত/ছাড়')) return;
            await reverseFeePayment(
              workspace.id,
              effectiveCanAdmin && verifiedEmail ? verifiedEmail : 'অ্যাডমিন',
              hijriOffsetDays,
              payment,
              entryType,
              amount,
              reason,
              studentName
            );
            refreshCachedCollections('feePayments');
          }}
          onUpdateClassFees={async (classId, fees) => {
            if (!verifyAdminOrPrompt('শ্রেণিভিত্তিক বেতন ও পরীক্ষা ফি পরিবর্তন')) return;
            await updateClassFeeStructure(workspace.id, classId, fees);
            refreshCachedCollections('classes');
            showToast(
              lang === 'bn'
                ? 'শ্রেণির বেতন ও পরীক্ষা ফি আপডেট হয়েছে'
                : 'Class fee structure updated'
            );
          }}
          onOpenAdminLogin={() => openUnlockModal('staff')}
          onPromptUnlock={() => openUnlockModal('staff')}
          onNotify={showToast}
          pendingFeeDiscountCount={pendingFeeDiscountCount}
          onOpenApprovalsTab={() => navigateTo('change_requests')}
          onRequestFeeDiscount={async (input) => {
            if (!authUser) throw new Error('লগইন করুন');
            if (!verifyUnlockOrPrompt('ফি ছাড়ের আবেদন')) return;
            await submitFeeDiscountRequest(
              workspace.id,
              {
                studentId: input.student.id,
                studentName: input.student.nameBn,
                classId: input.classId,
                feeType: input.feeType,
                periodKey: input.periodKey,
                periodLabelBn: input.periodLabelBn,
                periodLabelEn: input.periodLabelEn,
                baseAmount: input.baseAmount,
                requestedDiscount: input.requestedDiscount,
                reason: input.reason,
                requestedByUid: authUser.uid,
                requestedByName: activeMember?.displayName || verifiedEmail || 'স্টাফ',
                requestedByRole: displayRole,
              },
              hijriOffsetDays
            );
            showToast(
              lang === 'bn'
                ? `${input.student.nameBn}-এর ৳${input.requestedDiscount} ছাড়ের আবেদন অ্যাডমিনের অনুমোদনের জন্য পাঠানো হয়েছে`
                : `Submitted waiver request for ${input.student.nameBn}`
            );
          }}
        />
      )}
      {activeTab === 'accounts' && (
        <AccountsView
          lang={lang}
          entries={accountEntries}
          feePayments={feePayments}
          customCategories={accountCategories}
          isAdmin={effectiveCanAdmin}
          onAddCategory={async (kind, nameBn) => {
            if (!authUser) throw new Error('লগইন করুন');
            if (!verifyUnlockOrPrompt('আয়-ব্যয়ের খাত যোগ')) throw new Error('অনুমতি নেই।');
            await saveAccountCategory(workspace.id, { uid: authUser.uid }, kind, nameBn);
            refreshCachedCollections('accountCategories');
          }}
          onSave={async (payload) => {
            if (!authUser) throw new Error('লগইন করুন');
            if (!verifyUnlockOrPrompt('মাদ্রাসার আয়-ব্যয়')) throw new Error('অনুমতি নেই।');
            await withPendingWriteTracking('আয়-ব্যয়ের হিসাব সংরক্ষণ', 'Save account entry', () =>
              saveAccountEntry(
                workspace.id,
                {
                  uid: authUser.uid,
                  name: activeMember?.displayName || verifiedEmail || 'মাদ্রাসা অফিস',
                  email: verifiedEmail || '',
                },
                hijriOffsetDays,
                payload
              )
            );
            refreshCachedCollections('accountEntries');
          }}
          onVoid={async (entry, reason) => {
            if (!authUser) throw new Error('লগইন করুন');
            if (!verifyAdminOrPrompt('আয়-ব্যয় বাতিল')) throw new Error('শুধু অ্যাডমিন বাতিল করতে পারবেন।');
            await voidAccountEntry(
              workspace.id,
              {
                uid: authUser.uid,
                name: activeMember?.displayName || verifiedEmail || 'অ্যাডমিন',
                email: verifiedEmail || '',
              },
              hijriOffsetDays,
              entry,
              reason
            );
            refreshCachedCollections('accountEntries');
          }}
          onNotify={showToast}
        />
      )}
      {activeTab === 'reports' && (
        <ReportsView
          lang={lang}
          madrasaNameBn={workspace.madrasaNameBn}
          madrasaNameEn={workspace.madrasaNameEn}
          academicYear={workspace.academicYear}
          classes={classes}
          students={students}
          feePayments={feePayments}
          accountEntries={accountEntries}
          examSchedules={examSchedules}
          onNotify={showToast}
        />
      )}
      <AppResultsTab app={app} />
    </>
  );
}
