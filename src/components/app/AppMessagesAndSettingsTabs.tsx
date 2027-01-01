// এই ফাইলটি অভিভাবক বার্তা কেন্দ্র এবং সেটিংস (প্রোফাইল, রোল, ব্যবহার ও অ্যাক্টিভিটি লগসহ) ট্যাব পরিচালনা করে।
import type { AppCtx } from '../../hooks/useAppController';
import {
  approveGuardianLinkById,
  approveStaffAccessRequest,
  createStaffAccountWithMember,
  deleteGuardianMessage,
  inviteWorkspaceMember,
  markGuardianMessageRead,
  rebuildGuardianAccess,
  rejectStaffAccessRequest,
  removeAcademicClass,
  removeDocumentType,
  removeExamSubject,
  removeWorkspaceMember,
  revokeGuardianLinkById,
  revokeMemberInvite,
  saveAcademicClass,
  saveDocumentType,
  saveExamSubject,
  saveWorkspaceMember,
  seedBoardSubjectsForClass,
  sendGuardianMessages,
  updateWorkspaceProfile,
} from '../../lib/workspaceService';
import { sendPasswordReset } from '../../lib/firebase';
import {
  deleteGuardianRequest,
  respondGuardianRequest,
  submitGuardianRequest,
} from '../../lib/v2/v2Service';
import {
  ClassChangeRequestsView,
  GuardianMessagesView,
  SettingsView,
  TeacherComplaintsView,
  VoiceAlertsView,
} from './lazyViews';

export function AppMessagesAndSettingsTabs({ app }: { app: AppCtx }) {
  const {
    accessRequests,
    activeMember,
    activeTab,
    activityLogs,
    ambiencePrefs,
    authUser,
    backupHealth,
    checkingUpdate,
    classes,
    commitInfo,
    currentUserRole,
    dailyLogs,
    displayRole,
    docTypes,
    editableClassIds,
    effectiveCanAdmin,
    effectiveGuardianStudents,
    examResults,
    examSubjects,
    feePayments,
    guardianLinks,
    guardianMessageReads,
    guardianMessages,
    guardianRequests,
    guardians,
    handleApplyLiveWebUpdate,
    handleBackfillStudentDirectory,
    handleCheckGithubUpdate,
    handleDownloadFullBackup,
    handleDownloadV2Backup,
    handleEnableNotificationsAndStorage,
    handleManualSync,
    handleMarkCommitSeen,
    handleRestoreFullBackup,
    handleTestNotification,
    handleUpdateAmbiencePrefs,
    handleUpdateNotificationPrefs,
    hijriOffsetDays,
    lang,
    liveWebUpdate,
    memberInvites,
    members,
    notices,
    notificationPermission,
    notificationPrefs,
    openUnlockModal,
    refreshCachedCollections,
    releaseInfo,
    routines,
    setAndroidGuideOpen,
    settingsSection,
    settingsSectionNonce,
    showToast,
    storageHealth,
    students,
    verifiedEmail,
    verifyAdminOrPrompt,
    verifyUnlockOrPrompt,
    workspace,
  } = app;

  const isGuardian = displayRole === 'guardian';

  return (
    <>
      {activeTab === 'messages' && (
        <GuardianMessagesView
          lang={lang}
          academicYear={workspace.academicYear}
          madrasaNameBn={workspace.madrasaNameBn}
          classes={classes}
          students={isGuardian ? effectiveGuardianStudents : students}
          feePayments={feePayments}
          examResults={examResults}
          messages={guardianMessages}
          reads={guardianMessageReads}
          currentUid={authUser?.uid || ''}
          senderRole={isGuardian ? null : currentUserRole}
          assignedClassIds={editableClassIds}
          isAdmin={effectiveCanAdmin}
          isGuardian={isGuardian}
          onSend={async (recipients) => {
            if (!authUser) throw new Error('লগইন করুন');
            if (!verifyUnlockOrPrompt('বার্তা প্রেরণ')) return;
            for (const msg of recipients) {
              await sendGuardianMessages(
                workspace.id,
                {
                  uid: authUser.uid,
                  name: activeMember?.displayName || verifiedEmail || 'মাদ্রাসা অফিস',
                  email: verifiedEmail || '',
                },
                hijriOffsetDays,
                [msg.studentId],
                msg
              );
            }
            refreshCachedCollections('guardianMessages');
            showToast(lang === 'bn' ? 'বার্তা পাঠানো হয়েছে' : 'Message sent');
          }}
          onMarkRead={async (message) => {
            await markGuardianMessageRead(workspace.id, message.id);
            refreshCachedCollections('guardianMessages');
          }}
          onDelete={async (message) => {
            await deleteGuardianMessage(workspace.id, message.id);
            refreshCachedCollections('guardianMessages');
          }}
          onNotify={showToast}
          guardianRequests={guardianRequests}
          guardianDisplayName={activeMember?.displayName || ''}
          onSubmitGuardianRequest={async (payload) => {
            if (!authUser) throw new Error('লগইন করুন');
            await submitGuardianRequest(workspace.id, authUser.uid, payload);
            refreshCachedCollections('guardianRequests');
            showToast(lang === 'bn' ? 'আবেদন পাঠানো হয়েছে' : 'Request submitted');
          }}
          onRespondGuardianRequest={async (request, status, replyText) => {
            if (!authUser) throw new Error('লগইন করুন');
            await respondGuardianRequest(
              workspace.id,
              request.id,
              {
                uid: authUser.uid,
                name: activeMember?.displayName || verifiedEmail || 'মাদ্রাসা অফিস',
              },
              {
                status,
                replyText,
                subject: request.subject,
                classId: request.classId,
              }
            );
            refreshCachedCollections('guardianRequests');
          }}
          onDeleteGuardianRequest={async (request) => {
            await deleteGuardianRequest(workspace.id, request.id, request.subject);
            refreshCachedCollections('guardianRequests');
          }}
        />
      )}

      {activeTab === 'voice_alerts' && (
        <VoiceAlertsView
          workspaceId={workspace.id}
          madrasaNameBn={workspace.madrasaNameBn}
          madrasaNameEn={workspace.madrasaNameEn}
          academicYear={workspace.academicYear}
          classes={classes}
          students={students}
          feePayments={feePayments}
          displayRole={displayRole}
          currentUserUid={authUser?.uid || ''}
          currentUserName={activeMember?.displayName || verifiedEmail || 'মাদ্রাসা অফিস'}
          currentUserEmail={verifiedEmail || ''}
          hijriOffsetDays={hijriOffsetDays}
          lang={lang}
          initialCategory="due"
          onOpenMissingPhoneTab={() => app.navigateTo('students')}
          onNotify={showToast}
        />
      )}

      {activeTab === 'change_requests' && (
        <ClassChangeRequestsView
          workspaceId={workspace.id}
          classes={classes}
          docTypes={docTypes}
          students={students}
          academicYear={workspace.academicYear}
          hijriOffsetDays={hijriOffsetDays}
          displayRole={displayRole}
          assignedClassIds={editableClassIds || []}
          currentUserUid={authUser?.uid || ''}
          currentUserName={activeMember?.displayName || verifiedEmail || ''}
          lang={lang}
          pendingAccessCount={accessRequests.filter((r) => r.status === 'pending').length}
          pendingGuardianLinkCount={guardianLinks.filter((l) => l.status === 'pending').length}
          onOpenSettingsRolesTab={() => app.navigateTo('settings', { settingsSec: 'roles' })}
          onNotify={showToast}
          onRefreshData={() =>
            refreshCachedCollections('students', 'routines', 'examResults', 'feePayments', 'activityLogs-scope')
          }
        />
      )}

      {activeTab === 'complaints' && (
        <TeacherComplaintsView
          workspaceId={workspace.id}
          displayRole={displayRole}
          currentUserUid={authUser?.uid || ''}
          lang={lang}
          onNotify={showToast}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          workspace={workspace}
          classes={classes}
          docTypes={docTypes}
          members={members}
          examSubjects={examSubjects}
          examResults={examResults}
          students={students}
          activityLogs={activityLogs}
          dailyLogs={dailyLogs}
          currentUserRole={displayRole}
          currentUserUid={authUser?.uid || ''}
          currentMemberCreatedAt={activeMember?.createdAt}
          isOwner={Boolean(authUser?.uid && workspace.ownerId === authUser.uid && effectiveCanAdmin)}
          lang={lang}
          initialSection={settingsSection}
          sectionNonce={settingsSectionNonce}
          releaseInfo={releaseInfo}
          liveWebUpdate={liveWebUpdate}
          commitInfo={commitInfo}
          checkingUpdate={checkingUpdate}
          onCheckForUpdate={() => void handleCheckGithubUpdate()}
          onApplyLiveWebUpdate={() => void handleApplyLiveWebUpdate()}
          onMarkCommitSeen={handleMarkCommitSeen}
          onOpenAndroidGuide={() => setAndroidGuideOpen(true)}
          onOpenAdminLogin={() => openUnlockModal('staff')}
          onManualSync={() => void handleManualSync()}
          onNotify={showToast}
          backupHealth={backupHealth}
          backupCounts={{
            students: students.length,
            classes: classes.length,
            examResults: examResults.length,
            feePayments: feePayments.length,
            routines: routines.length,
            notices: notices.length,
          }}
          onDownloadFullBackup={() => void handleDownloadFullBackup()}
          onDownloadV2Backup={handleDownloadV2Backup}
          onRestoreFullBackup={async (backup) => {
            await handleRestoreFullBackup(backup);
          }}
          onBackfillStudentDirectory={async () => {
            await handleBackfillStudentDirectory();
          }}
          storageHealth={storageHealth}
          notificationPrefs={notificationPrefs}
          notificationPermission={notificationPermission}
          onEnableNotificationsAndStorage={handleEnableNotificationsAndStorage}
          onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
          onTestNotification={() => void handleTestNotification()}
          ambiencePrefs={ambiencePrefs}
          onUpdateAmbiencePrefs={handleUpdateAmbiencePrefs}
          onUpdateProfile={async (data) => {
            if (!verifyAdminOrPrompt('মাদ্রাসার সাধারণ তথ্য পরিবর্তন')) return;
            await updateWorkspaceProfile(workspace.id, data);
            showToast(lang === 'bn' ? 'মাদ্রাসার তথ্য সংরক্ষিত হয়েছে' : 'Profile saved');
          }}
          onSaveMember={async (input) => {
            if (!verifyAdminOrPrompt('সদস্য সংরক্ষণ')) return;
            const existing = members.find(
              (m) => m.email.toLowerCase() === input.email.toLowerCase()
            );
            if (existing) {
              await saveWorkspaceMember(workspace.id, {
                uid: input.uid || existing.uid,
                email: input.email,
                displayName: input.displayName || existing.displayName,
                role: input.role,
                assignedClassIds: input.assignedClassIds,
                status: input.status || existing.status,
              });
            } else {
              await inviteWorkspaceMember(workspace.id, {
                email: input.email,
                displayName: input.displayName || '',
                role: input.role,
                assignedClassIds: input.assignedClassIds,
                invitedByUid: authUser?.uid || '',
              });
            }
            refreshCachedCollections('members', 'memberInvites');
          }}
          onCreateDirectMember={async (input) => {
            if (!verifyAdminOrPrompt('সরাসরি স্টাফ অ্যাকাউন্ট তৈরি')) {
              throw new Error('শুধুমাত্র অ্যাডমিন অ্যাকাউন্ট তৈরি করতে পারবেন।');
            }
            const res = await createStaffAccountWithMember(workspace.id, input);
            refreshCachedCollections('members');
            return res.uid;
          }}
          memberInvites={memberInvites}
          onRevokeMemberInvite={async (email) => {
            if (!verifyAdminOrPrompt('আমন্ত্রণ বাতিল')) return;
            await revokeMemberInvite(workspace.id, email);
            refreshCachedCollections('memberInvites');
          }}
          accessRequests={accessRequests}
          onApproveAccessRequest={async (input) => {
            if (!verifyAdminOrPrompt('অ্যাক্সেস আবেদন অনুমোদন')) return;
            await approveStaffAccessRequest(workspace.id, authUser?.uid || '', input);
            refreshCachedCollections('accessRequests', 'members');
          }}
          onRejectAccessRequest={async (uid) => {
            if (!verifyAdminOrPrompt('অ্যাক্সেস আবেদন প্রত্যাখ্যান')) return;
            await rejectStaffAccessRequest(workspace.id, authUser?.uid || '', uid);
            refreshCachedCollections('accessRequests');
          }}
          onSendStaffPasswordReset={async (email) => {
            await sendPasswordReset(email, lang);
            showToast(lang === 'bn' ? 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে' : 'Reset email sent');
          }}
          onRebuildGuardianAccess={async () => {
            if (!verifyAdminOrPrompt('অভিভাবক অ্যাক্সেস পুনর্গঠন')) return;
            const n = await rebuildGuardianAccess(workspace.id, students);
            showToast(
              lang === 'bn'
                ? `${n}টি অভিভাবক মোবাইল লগইন তথ্য হালনাগাদ হয়েছে`
                : `Rebuilt ${n} guardian access docs`
            );
          }}
          guardians={guardians}
          guardianLinks={guardianLinks}
          onApproveGuardianLink={async (linkId) => {
            if (!verifyAdminOrPrompt('অভিভাবক লিংক অনুমোদন')) return;
            await approveGuardianLinkById(workspace.id, linkId, authUser?.uid || '');
            refreshCachedCollections('guardianLinks');
          }}
          onRevokeGuardianLink={async (linkId) => {
            if (!verifyAdminOrPrompt('অভিভাবক লিংক বাতিল')) return;
            await revokeGuardianLinkById(workspace.id, linkId);
            refreshCachedCollections('guardianLinks');
          }}
          onRemoveMember={async (email) => {
            if (!verifyAdminOrPrompt('সদস্য অপসারণ')) return;
            const target = members.find((m) => m.email.toLowerCase() === email.toLowerCase());
            if (target) {
              await removeWorkspaceMember(workspace.id, target.uid);
              refreshCachedCollections('members');
            }
          }}
          onSaveDocType={async (id, payload) => {
            if (!verifyUnlockOrPrompt('ডকুমেন্ট ধরন সংরক্ষণ')) return;
            await saveDocumentType(workspace.id, { ...payload, ...(id ? { id } : {}) });
            refreshCachedCollections('docTypes');
          }}
          onDeleteDocType={async (id) => {
            if (!verifyUnlockOrPrompt('ডকুমেন্ট ধরন মুছে ফেলা')) return;
            await removeDocumentType(workspace.id, id);
            refreshCachedCollections('docTypes');
          }}
          onSaveClass={async (id, payload) => {
            if (!verifyUnlockOrPrompt('শ্রেণি সংরক্ষণ')) return;
            await saveAcademicClass(workspace.id, { ...payload, ...(id ? { id } : {}) });
            refreshCachedCollections('classes');
          }}
          onDeleteClass={async (id) => {
            if (!verifyAdminOrPrompt('শ্রেণি মুছে ফেলা')) return;
            await removeAcademicClass(workspace.id, id);
            refreshCachedCollections('classes');
          }}
          onSeedBoardSubjects={async (classId) => {
            if (!verifyUnlockOrPrompt('বোর্ড বিষয় সিড')) return;
            const existingIds = examSubjects.filter((s) => s.classId === classId).map((s) => s.id);
            await seedBoardSubjectsForClass(workspace.id, classId, existingIds);
            refreshCachedCollections('examSubjects');
          }}
          onSaveSubject={async (subjId, payload) => {
            if (!verifyUnlockOrPrompt('বিষয় সংরক্ষণ')) return;
            await saveExamSubject(workspace.id, {
              ...payload,
              ...(subjId ? { id: subjId } : {}),
            });
            refreshCachedCollections('examSubjects');
          }}
          onDeleteSubject={async (subjId) => {
            if (!verifyUnlockOrPrompt('বিষয় মুছে ফেলা')) return;
            await removeExamSubject(workspace.id, subjId);
            refreshCachedCollections('examSubjects');
          }}
        />
      )}
    </>
  );
}
