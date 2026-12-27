// এই ফাইলটি শিক্ষার্থী ফর্ম মডাল, নোটিফিকেশন ড্রয়ার, অ্যান্ড্রয়েড গাইড মডাল ও টোস্ট মেসেজ পরিচালনা করে।
import { Suspense, lazy, useEffect, useState } from 'react';
import { FileDown, X } from 'lucide-react';
import type { AppCtx } from '../../hooks/useAppController';
import {
  openSavedDocument,
  setSavedDocumentListener,
  type SavedDocumentInfo,
} from '../../lib/printDocument';
import { LazyChunkErrorBoundary } from './LazyChunkErrorBoundary';

const AndroidAppGuideModal = lazy(() =>
  import('../AndroidAppGuideModal').then((m) => ({ default: m.AndroidAppGuideModal }))
);
const NotificationsSheet = lazy(() =>
  import('../NotificationsSheet').then((m) => ({ default: m.NotificationsSheet }))
);
const StudentModal = lazy(() =>
  import('../StudentModal').then((m) => ({ default: m.StudentModal }))
);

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

  const [savedDoc, setSavedDoc] = useState<SavedDocumentInfo | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    setSavedDocumentListener((info) => {
      setSavedDoc(info);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setSavedDoc(null), 12000);
    });
    return () => {
      setSavedDocumentListener(null);
      if (timer) clearTimeout(timer);
    };
  }, []);

  const dismissAlert = (id: string) => {
    setDismissedAlertIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };
  const markAllRead = () => {
    setDismissedAlertIds((prev) =>
      Array.from(new Set([...prev, ...notificationAlerts.map((a) => a.id)]))
    );
  };
  const restoreAlerts = () => setDismissedAlertIds([]);

  const handleOpenSavedDoc = () => {
    if (!savedDoc) return;
    if (savedDoc.uri) {
      void openSavedDocument(savedDoc.uri, savedDoc.mimeType);
      setSavedDoc(null);
      return;
    }
    if (savedDoc.blobUrl) {
      const link = document.createElement('a');
      link.href = savedDoc.blobUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setSavedDoc(null);
    }
  };

  return (
    <>
      {modalOpen && (
        <LazyChunkErrorBoundary lang={lang} resetKey="student-modal">
          <Suspense fallback={null}>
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
          </Suspense>
        </LazyChunkErrorBoundary>
      )}

      {notificationsOpen && (
        <LazyChunkErrorBoundary lang={lang} resetKey="notifications-sheet">
          <Suspense fallback={null}>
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
          </Suspense>
        </LazyChunkErrorBoundary>
      )}

      {androidGuideOpen && (
        <LazyChunkErrorBoundary lang={lang} resetKey="android-guide">
          <Suspense fallback={null}>
            <AndroidAppGuideModal
              isOpen={androidGuideOpen}
              onClose={() => setAndroidGuideOpen(false)}
              lang={lang}
              onNotify={showToast}
            />
          </Suspense>
        </LazyChunkErrorBoundary>
      )}

      {savedDoc ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 z-[60] -translate-x-1/2 max-w-[94vw] flex items-center gap-2 rounded-xl bg-[#136F46] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-2xl border border-emerald-200/40"
        >
          <button
            type="button"
            onClick={handleOpenSavedDoc}
            className="flex items-center gap-2 text-left cursor-pointer min-w-0"
          >
            <FileDown className="h-4 w-4 shrink-0 text-amber-200" />
            <span className="truncate">
              {lang === 'bn'
                ? `ডাউনলোড হয়েছে: ${savedDoc.filename} (খুলতে চাপ দিন)`
                : `Downloaded: ${savedDoc.filename} (Tap to open)`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSavedDoc(null)}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Dismiss'}
            className="p-0.5 rounded hover:bg-white/15 shrink-0 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : toastMsg ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 z-[60] -translate-x-1/2 max-w-[92vw] rounded-xl bg-[#092C44] px-4 py-2.5 text-center text-xs sm:text-sm font-semibold text-white shadow-2xl border border-amber-300/30"
        >
          {toastMsg}
        </div>
      ) : null}
    </>
  );
}
