// এই ফাইলটি শিক্ষার্থী ফর্ম মডাল, নোটিফিকেশন ড্রয়ার, অ্যান্ড্রয়েড গাইড মডাল ও টোস্ট মেসেজ পরিচালনা করে।
import type { AppCtx } from '../../hooks/useAppController';
import { AndroidAppGuideModal } from '../AndroidAppGuideModal';
import { NotificationsSheet } from '../NotificationsSheet';
import { StudentModal } from '../StudentModal';

export function AppOverlays({ app }: { app: AppCtx }) {
  const {
    androidGuideOpen,
    classes,
    dismissedAlertIds,
    docTypes,
    editingStudent,
    effectiveCanAdmin,
    effectiveCanManageStudents,
    effectiveIsOfficeManager,
    enablingNotifyStorage,
    handleDeleteStudent,
    handleEnableNotificationsAndStorage,
    handleOpenEditStudentModal,
    handleSaveStudent,
    handleTestNotification,
    handleUpdateNotificationPrefs,
    incompleteStudentProfiles,
    lang,
    modalDefaultClassId,
    modalOpen,
    navigateTo,
    notificationAlerts,
    notificationPermission,
    notificationPrefs,
    notificationsOpen,
    setAndroidGuideOpen,
    setDismissedAlertIds,
    setModalOpen,
    setNotificationsOpen,
    setEditingStudent,
    showToast,
    storageHealth,
    studentEntryClassIds,
    students,
    toastMsg,
    workspace,
  } = app;

  const dismissAlert = (id: string) => {
    setDismissedAlertIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };
  const markAllRead = () => {
    setDismissedAlertIds((prev) =>
      Array.from(new Set([...prev, ...notificationAlerts.map((a) => a.id)]))
    );
  };
  const restoreAlerts = () => setDismissedAlertIds([]);

  return (
    <>
      <StudentModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingStudent(null);
        }}
        onSave={handleSaveStudent}
        onDelete={async (studentId) => {
          await handleDeleteStudent(studentId);
        }}
        canDelete={effectiveCanAdmin}
        studentToEdit={editingStudent}
        classes={classes}
        editableClassIds={effectiveCanManageStudents ? studentEntryClassIds : []}
        allStudents={students}
        docTypes={docTypes}
        academicYear={workspace.academicYear}
        defaultClassId={modalDefaultClassId}
        lang={lang}
      />

      <NotificationsSheet
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        lang={lang}
        isOfficeManager={effectiveIsOfficeManager}
        canManageStudents={effectiveCanManageStudents}
        alerts={notificationAlerts}
        dismissedAlertIds={dismissedAlertIds}
        onDismissAlert={dismissAlert}
        onMarkAllRead={markAllRead}
        onRestoreRead={restoreAlerts}
        incompleteProfiles={incompleteStudentProfiles}
        storageHealth={storageHealth}
        notificationPermission={notificationPermission}
        notificationPrefs={notificationPrefs}
        enablingNotifyStorage={enablingNotifyStorage}
        onEnableNotificationsAndStorage={handleEnableNotificationsAndStorage}
        onTestNotification={handleTestNotification}
        onUpdatePrefs={handleUpdateNotificationPrefs}
        onNavigate={(tab, opts) => {
          setNotificationsOpen(false);
          navigateTo(tab, opts);
        }}
        onEditStudent={(stu) => {
          setNotificationsOpen(false);
          handleOpenEditStudentModal(stu);
        }}
      />

      <AndroidAppGuideModal
        isOpen={androidGuideOpen}
        onClose={() => setAndroidGuideOpen(false)}
        lang={lang}
        onNotify={showToast}
      />

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 z-[60] -translate-x-1/2 max-w-[92vw] rounded-xl bg-[#092C44] px-4 py-2.5 text-center text-xs sm:text-sm font-semibold text-white shadow-2xl border border-amber-300/30"
        >
          {toastMsg}
        </div>
      )}
    </>
  );
}
