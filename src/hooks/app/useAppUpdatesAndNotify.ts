// এই ফাইলটি স্থায়ী স্টোরেজ স্বাস্থ্য, নোটিফিকেশন অ্যালার্ট তালিকা ও ডিভাইস পুশ নোটিফিকেশন পরিচালনা করে।
import { useEffect, useMemo } from 'react';
import type { SettingsSection } from '../../components/SettingsView';
import { isNativeAndroidApp } from '../../lib/appVersion';
import { toLocalDateKey, todayLocalDateKey } from '../../lib/calendar';
import { formatNumber } from '../../lib/i18n';
import {
  getBrowserNotificationPermission,
  getStorageHealthSnapshot,
  requestNotificationAccess,
  requestPersistentStorage,
  saveNotificationPrefs,
  sendDeviceNotification,
  type NotificationPrefs,
} from '../../lib/notificationsAndStorage';
import type { ActivePortalRole, ActiveTab, StudentAdmission } from '../../types/madrasa';
import type { AppStateBag } from './useAppState';
import { useAppUpdateChecks } from './useAppUpdateChecks';

export function useAppUpdatesAndNotify(
  state: AppStateBag,
  deps: {
    portalRole: ActivePortalRole;
    canAdmin: boolean;
    isOfficeManager: boolean;
    canManageStudents: boolean;
    activeStudents: StudentAdmission[];
    missingDocsCount: number;
    backupHealth: {
      lastBackupAt: string | null;
      daysSinceBackup: number | null;
      isEmergencyDue: boolean;
    };
    incompleteStudentProfiles: Array<{
      student: StudentAdmission;
      classLabel: string;
      coreMissing: string[];
      extraMissing: string[];
    }>;
    pendingSetupItems: Array<{
      id: string;
      title: string;
      desc: string;
      targetTab: ActiveTab;
      settingsSec?: SettingsSection;
    }>;
  }
) {
  const updateChecks = useAppUpdateChecks(state);

  const {
    lang,
    now,
    workspace,
    students,
    feePayments,
    holidays,
    notices,
    dataLoading,
    releaseInfo,
    liveWebUpdate,
    commitInfo,
    dismissedCommitSha,
    backupHealthTick,
    notificationPrefs,
    setNotificationPrefs,
    notificationPermission,
    setNotificationPermission,
    storageHealth,
    setStorageHealth,
    setEnablingNotifyStorage,
    showToast,
  } = state;

  const {
    portalRole,
    canAdmin,
    isOfficeManager,
    canManageStudents,
    activeStudents,
    missingDocsCount,
    backupHealth,
    incompleteStudentProfiles,
    pendingSetupItems,
  } = deps;

  useEffect(() => {
    let active = true;
    void (async () => {
      const snap = await requestPersistentStorage(lang);
      if (active) {
        setStorageHealth(snap);
        setNotificationPermission(getBrowserNotificationPermission());
      }
    })();

    const refreshStorage = async () => {
      const snap = await getStorageHealthSnapshot(lang);
      if (active) {
        setStorageHealth(snap);
        setNotificationPermission(getBrowserNotificationPermission());
      }
    };
    window.addEventListener('focus', refreshStorage);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshStorage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, students.length, feePayments.length, backupHealthTick]);

  const notificationAlerts = useMemo(() => {
    const items: Array<{
      id: string;
      severity: 'warning' | 'info' | 'success';
      title: string;
      desc: string;
      targetTab?: ActiveTab;
      settingsSec?: SettingsSection;
    }> = [];

    if (
      isOfficeManager &&
      storageHealth &&
      (!storageHealth.persisted || storageHealth.isLowStorageWarning)
    ) {
      items.push({
        id: 'storage-guard',
        severity: storageHealth.isLowStorageWarning ? 'warning' : 'info',
        title: storageHealth.isLowStorageWarning
          ? lang === 'bn'
            ? `স্টোরেজ সতর্কতা (${formatNumber(storageHealth.usagePercent, 'bn')}% পূর্ণ)`
            : `Low Storage Warning (${storageHealth.usagePercent}% used)`
          : lang === 'bn'
            ? 'অফলাইন স্টোরেজ স্থায়ী করুন'
            : 'Protect Offline Cache Storage',
        desc: lang === 'bn'
          ? `ব্যবহৃত ${storageHealth.usageLabel} / ${storageHealth.quotaLabel} — সেটিংস থেকে স্থায়ী স্টোরেজ সক্রিয় রাখুন।`
          : `Using ${storageHealth.usageLabel} of ${storageHealth.quotaLabel}. Enable persistent storage.`,
        targetTab: canAdmin ? 'settings' : undefined,
        settingsSec: canAdmin ? 'general' : undefined,
      });
    }

    if (isOfficeManager && backupHealth.isEmergencyDue && !dataLoading) {
      items.push({
        id: 'emergency-backup',
        severity: 'warning',
        title:
          lang === 'bn'
            ? 'জরুরি ডেটা ব্যাকআপ নেওয়া বাকি'
            : 'Emergency Data Backup Due',
        desc:
          backupHealth.lastBackupAt === null
            ? lang === 'bn'
              ? `${formatNumber(activeStudents.length, 'bn')} জন শিক্ষার্থীর কোনো পূর্ণ ব্যাকআপ নেওয়া হয়নি।`
              : `No backup saved yet for ${activeStudents.length} students.`
            : lang === 'bn'
              ? `সর্বশেষ ব্যাকআপ ${formatNumber(backupHealth.daysSinceBackup ?? 7, 'bn')} দিন আগে নেওয়া হয়েছিল।`
              : `Last backup was ${backupHealth.daysSinceBackup ?? 7} days ago.`,
        targetTab: canAdmin ? 'settings' : undefined,
        settingsSec: canAdmin ? 'general' : undefined,
      });
    }

    if (canManageStudents && incompleteStudentProfiles.length > 0) {
      const coreCount = incompleteStudentProfiles.filter((x) => x.coreMissing.length > 0).length;
      items.push({
        id: 'incomplete-students',
        severity: coreCount > 0 ? 'warning' : 'info',
        title:
          lang === 'bn'
            ? `${formatNumber(incompleteStudentProfiles.length, 'bn')} জন শিক্ষার্থীর প্রোফাইল তথ্য অসম্পূর্ণ`
            : `${incompleteStudentProfiles.length} students have incomplete profile fields`,
        desc:
          lang === 'bn'
            ? coreCount > 0
              ? `${formatNumber(coreCount, 'bn')} জন শিক্ষার্থীর বাবা-মা, মোবাইল বা ঠিকানা ফাঁকা (এটি ভর্তির কাগজপত্র বাকির হিসাব থেকে আলাদা)।`
              : 'জন্ম তারিখ বা জন্ম নিবন্ধন নম্বর ফাঁকা (ভর্তির কাগজপত্রের হিসাব থেকে আলাদা)।'
            : 'Missing profile fields (separate from required admission documents).',
      });
    }

    for (const setup of pendingSetupItems) {
      items.push({
        id: setup.id,
        severity: 'info',
        title: setup.title,
        desc: setup.desc,
        targetTab: setup.targetTab,
        settingsSec: setup.settingsSec,
      });
    }

    const todayStr = todayLocalDateKey(now);
    const tomorrowStr = toLocalDateKey(new Date(now.getTime() + 86400_000));
    for (const h of holidays) {
      if (h.endDate >= todayStr && h.startDate <= tomorrowStr) {
        items.push({
          id: `holiday-${h.id}`,
          severity: 'info',
          title:
            lang === 'bn'
              ? `আসন্ন ছুটি: ${h.titleBn}`
              : `Upcoming Holiday: ${h.titleEn || h.titleBn}`,
          desc: `${h.startDate}${h.endDate !== h.startDate ? ` → ${h.endDate}` : ''}`,
          targetTab: 'holidays',
        });
      }
    }

    const scopedNotices =
      portalRole === 'guardian' || portalRole === 'viewer'
        ? notices.filter((n) => n.audience !== 'teachers')
        : notices;
    for (const n of scopedNotices.slice(0, 2)) {
      items.push({
        id: `notice-${n.id}`,
        severity: 'info',
        title:
          lang === 'bn'
            ? `নোটিশ: ${n.titleBn}`
            : `Notice: ${n.titleBn}`,
        desc: n.bodyBn.slice(0, 90),
        targetTab: 'holidays',
      });
    }

    if (canManageStudents && missingDocsCount > 0) {
      items.push({
        id: 'missing-docs',
        severity: 'warning',
        title:
          lang === 'bn'
            ? `${formatNumber(missingDocsCount, 'bn')} জন শিক্ষার্থীর কাগজপত্র বাকি`
            : `${missingDocsCount} students have missing docs`,
        desc:
          lang === 'bn'
            ? 'তালিকা দেখে জন্ম নিবন্ধন বা অন্যান্য কাগজপত্র সংগ্রহ করুন।'
            : 'Open missing documents checklist to follow up.',
        targetTab: 'missing_docs',
      });
    }

    if (
      liveWebUpdate?.hasNewerWebBuild ||
      (isNativeAndroidApp() && releaseInfo?.hasNewerBuild) ||
      (commitInfo?.hasNewerCommit && dismissedCommitSha !== commitInfo.sha)
    ) {
      items.push({
        id: 'app-update',
        severity: 'success',
        title:
          lang === 'bn'
            ? 'নতুন অ্যাপ / GitHub আপডেট পাওয়া গেছে'
            : 'New App / GitHub Update Available',
        desc: liveWebUpdate?.hasNewerWebBuild
          ? `Web v${liveWebUpdate.version}`
          : releaseInfo?.hasNewerBuild
            ? `APK v${releaseInfo.version}`
            : `Commit ${commitInfo?.shortSha}: ${commitInfo?.message || ''}`,
        targetTab: canAdmin ? 'settings' : 'overview',
        settingsSec: canAdmin ? 'general' : undefined,
      });
    }

    return items;
  }, [
    isOfficeManager,
    canAdmin,
    canManageStudents,
    portalRole,
    storageHealth,
    backupHealth,
    dataLoading,
    activeStudents.length,
    incompleteStudentProfiles,
    pendingSetupItems,
    now,
    holidays,
    notices,
    missingDocsCount,
    liveWebUpdate,
    releaseInfo,
    commitInfo,
    dismissedCommitSha,
    lang,
  ]);

  useEffect(() => {
    if (
      !workspace ||
      dataLoading ||
      notificationPermission !== 'granted' ||
      !notificationPrefs.enabled
    ) {
      return;
    }

    if (isOfficeManager && notificationPrefs.storageAndBackup) {
      if (storageHealth?.isLowStorageWarning) {
        void sendDeviceNotification(
          lang === 'bn'
            ? 'মাদ্রাসা পোর্টাল — স্টোরেজ সতর্কতা'
            : 'Madrasa Portal — Storage Alert',
          lang === 'bn'
            ? `ডিভাইস স্টোরেজ ${formatNumber(storageHealth.usagePercent, 'bn')}% পূর্ণ। অনুগ্রহ করে ব্যাকআপ ডাউনলোড করুন।`
            : `Device storage is ${storageHealth.usagePercent}% full. Download a backup now.`,
          { tag: 'low-storage-warning', cooldownMs: 12 * 3600_000 }
        );
      } else if (backupHealth.isEmergencyDue && activeStudents.length > 0) {
        void sendDeviceNotification(
          lang === 'bn'
            ? 'জরুরি ডেটা ব্যাকআপ সতর্কতা'
            : 'Emergency Data Backup Alert',
          lang === 'bn'
            ? `${formatNumber(activeStudents.length, 'bn')} জন শিক্ষার্থীর পূর্ণ ব্যাকআপ (.json) ডাউনলোড করে রাখুন।`
            : `Please download a fresh JSON backup for ${activeStudents.length} students.`,
          { tag: 'emergency-backup-due', cooldownMs: 24 * 3600_000 }
        );
      }
    }

    if (notificationPrefs.noticesAndHolidays) {
      const todayStr = todayLocalDateKey(now);
      const tomorrowStr = toLocalDateKey(new Date(now.getTime() + 86400_000));
      const upcoming = holidays.find(
        (h) => h.endDate >= todayStr && h.startDate <= tomorrowStr
      );
      if (upcoming) {
        void sendDeviceNotification(
          lang === 'bn'
            ? `আসন্ন ছুটি: ${upcoming.titleBn}`
            : `Upcoming Holiday: ${upcoming.titleEn || upcoming.titleBn}`,
          `${upcoming.startDate}${upcoming.endDate !== upcoming.startDate ? ` → ${upcoming.endDate}` : ''}`,
          { tag: `holiday-${upcoming.id}-${upcoming.startDate}`, cooldownMs: 24 * 3600_000 }
        );
      }

      const relevantNotices =
        portalRole === 'guardian' || portalRole === 'viewer'
          ? notices.filter((n) => n.audience !== 'teachers')
          : notices;
      const latestNotice = relevantNotices.find((n) => n.isPinned) || relevantNotices[0];
      if (latestNotice) {
        void sendDeviceNotification(
          lang === 'bn'
            ? `নতুন নোটিশ: ${latestNotice.titleBn}`
            : `Notice: ${latestNotice.titleBn}`,
          latestNotice.bodyBn.slice(0, 110),
          { tag: `notice-${latestNotice.id}`, cooldownMs: 24 * 3600_000 }
        );
      }
    }

    if (
      notificationPrefs.appUpdates &&
      (liveWebUpdate?.hasNewerWebBuild ||
        (isNativeAndroidApp() && releaseInfo?.hasNewerBuild))
    ) {
      const ver = liveWebUpdate?.hasNewerWebBuild
        ? `web-${liveWebUpdate.version}`
        : `apk-${releaseInfo?.version}`;
      void sendDeviceNotification(
        lang === 'bn'
          ? 'আন-নাহদা পোর্টালের নতুন আপডেট এসেছে'
          : 'New An-Nahda Portal Update Available',
        lang === 'bn'
          ? 'নতুন সংস্করণ প্রস্তুত হয়েছে।'
          : 'A newer version is ready.',
        { tag: `update-${ver}`, cooldownMs: 24 * 3600_000 }
      );
    }
  }, [
    workspace,
    dataLoading,
    notificationPermission,
    notificationPrefs,
    storageHealth,
    backupHealth.isEmergencyDue,
    activeStudents.length,
    holidays,
    notices,
    liveWebUpdate,
    releaseInfo,
    now,
    lang,
    isOfficeManager,
    portalRole,
  ]);

  const handleEnableNotificationsAndStorage = async () => {
    setEnablingNotifyStorage(true);
    try {
      const perm = await requestNotificationAccess();
      setNotificationPermission(perm);

      const snap = await requestPersistentStorage(lang);
      setStorageHealth(snap);

      if (perm === 'granted') {
        const nextPrefs = { ...notificationPrefs, enabled: true };
        saveNotificationPrefs(nextPrefs);
        setNotificationPrefs(nextPrefs);
        await sendDeviceNotification(
          lang === 'bn'
            ? 'আন-নাহদা মাদ্রাসা — অ্যালার্ট সক্রিয়'
            : 'An-Nahda Madrasa — Alerts Active',
          lang === 'bn'
            ? `নোটিফিকেশন এবং স্থায়ী অফলাইন স্টোরেজ (${snap.usageLabel}) সফলভাবে চালু হয়েছে।`
            : `Notifications and offline storage guard (${snap.usageLabel}) enabled.`,
          { force: true }
        );
        showToast(
          lang === 'bn'
            ? 'নোটিফিকেশন ও অফলাইন স্টোরেজ সুরক্ষা সক্রিয় হয়েছে'
            : 'Notifications & storage protection enabled'
        );
      } else {
        const nextPrefs = { ...notificationPrefs, enabled: false };
        saveNotificationPrefs(nextPrefs);
        setNotificationPrefs(nextPrefs);
        if (perm === 'denied') {
          showToast(
            lang === 'bn'
              ? 'চালু হয়নি: ব্রাউজার বা ফোনের সেটিংসে Notification বন্ধ (Blocked) করা আছে। সাইট সেটিংসে Allow করে আবার চেষ্টা করুন।'
              : 'Not enabled: Notifications are blocked in browser/device settings. Please allow them and retry.'
          );
        } else if (perm === 'unsupported') {
          showToast(
            lang === 'bn'
              ? 'চালু হয়নি: এই ব্রাউজার বা ডিভাইসে ডিভাইস নোটিফিকেশন সমর্থিত নয় (অ্যাপ ইনস্টল করে বা Chrome ব্যবহার করে চেষ্টা করুন)।'
              : 'Not enabled: Device notifications are not supported in this browser.'
          );
        } else {
          showToast(
            lang === 'bn'
              ? 'চালু হয়নি: অনুমতির পপআপে Allow চাপুন।'
              : 'Not enabled: Please tap Allow on the permission prompt.'
          );
        }
      }
    } finally {
      setEnablingNotifyStorage(false);
    }
  };

  const handleTestNotification = async () => {
    const sent = await sendDeviceNotification(
      lang === 'bn'
        ? 'আন-নাহদা পোর্টাল — টেস্ট নোটিফিকেশন'
        : 'An-Nahda Portal — Test Notification',
      lang === 'bn'
        ? 'সিস্টেম নোটিফিকেশন ও ব্যাকআপ অ্যালার্ট সঠিকভাবে কাজ করছে।'
        : 'System & storage alerts are working properly.',
      { force: true }
    );
    showToast(
      sent
        ? lang === 'bn'
          ? 'টেস্ট নোটিফিকেশন পাঠানো হয়েছে'
          : 'Test notification sent'
        : lang === 'bn'
          ? 'প্রথমে নোটিফিকেশন অনুমতি (Allow) চালু করুন'
          : 'Please allow notifications first'
    );
  };

  const handleUpdateNotificationPrefs = (next: NotificationPrefs) => {
    setNotificationPrefs(next);
    saveNotificationPrefs(next);
    showToast(
      lang === 'bn' ? 'নোটিফিকেশন সেটিংস সংরক্ষণ হয়েছে' : 'Notification preferences saved'
    );
  };

  return {
    ...updateChecks,
    notificationAlerts,
    handleEnableNotificationsAndStorage,
    handleTestNotification,
    handleUpdateNotificationPrefs,
  };
}
