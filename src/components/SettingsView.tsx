// এই ফাইলটি সেটিংস পেজের মূল শেল ও ট্যাব নেভিগেশন পরিচালনা করে; সব স্টেট ও প্রতিটি সেকশন src/components/settings/ ফোল্ডারের ছোট ফাইলে ভাগ করা আছে।
import { AlertCircle, Shield, X } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallModal';
import { MadrasaAppearanceCard } from './MadrasaAppearanceCard';
import { GeneralProfileCard } from './settings/GeneralProfileCard';
import { AppUpdateCard } from './settings/AppUpdateCard';
import { NotificationsStorageCard } from './settings/NotificationsStorageCard';
import { BackupRestoreCard } from './settings/BackupRestoreCard';
import { LaunchReadinessCard } from './settings/LaunchReadinessCard';
import { RolesSection } from './settings/RolesSection';
import { TeacherRosterManager } from './settings/TeacherRosterManager';
import { DocumentsSection } from './settings/DocumentsSection';
import { ClassesSection } from './settings/ClassesSection';
import { UsageSection } from './settings/UsageSection';
import { ActivitySection } from './settings/ActivitySection';
import { SubjectsSection } from './settings/SubjectsSection';
import { useSettingsController } from './settings/useSettingsController';
import type { SettingsViewProps } from './settings/settingsTypes';

export type {
  SettingsSection,
  MemberStatus,
} from './settings/settingsTypes';

export function SettingsView(props: SettingsViewProps) {
  const ctx = useSettingsController(props);
  const {
    lang, section, setSection, setConfirmDeleteKey, setActionError, canAdmin,
    canManageAcademicSettings, canManageSubjects, canViewStaffActivity, actionError, tabs,
    onOpenAdminLogin, onNotify, ambiencePrefs, onUpdateAmbiencePrefs, currentUserRole,
  } = ctx;

  if (!canViewStaffActivity) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <Shield className="w-8 h-8 text-slate-400 mx-auto" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {lang === 'bn'
                ? 'সেটিংস শুধুমাত্র অ্যাডমিনের জন্য'
                : 'Settings Are Restricted to Admins'}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2 leading-relaxed">
              {lang === 'bn'
                ? 'নতুন অ্যাডমিন বা শিক্ষক যোগ করা এবং মাদ্রাসার তথ্য বদলাতে নিজের অনুমোদিত Google / ইমেইল-পাসওয়ার্ড অ্যাডমিন অ্যাকাউন্ট দিয়ে লগইন করুন। পাসওয়ার্ড কাউকে দেবেন না।'
                : 'Sign in with your own authorized Google / email-password admin account to add staff or edit madrasa settings. Never share your password.'}
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-center gap-2.5">
            {onOpenAdminLogin && (
              <button
                type="button"
                onClick={onOpenAdminLogin}
                className="min-h-[48px] px-5 py-2.5 text-sm font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
              >
                {lang === 'bn' ? 'অ্যাডমিন অ্যাকাউন্টে লগইন' : 'Admin Account Sign In'}
              </button>
            )}
            <PWAInstallButton lang={lang} onNotify={onNotify} />
          </div>
        </div>
        {ambiencePrefs && onUpdateAmbiencePrefs && (
          <MadrasaAppearanceCard
            prefs={ambiencePrefs}
            onChange={onUpdateAmbiencePrefs}
            lang={lang}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Sub-navigation Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap gap-1.5">
        {tabs
          .filter((tab) => tab.visible)
          .map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSection(tab.id);
                  setConfirmDeleteKey(null);
                  setActionError(null);
                }}
                className={`min-h-[48px] inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#092C44] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
      </div>

      {!canAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <p className="text-amber-900 font-medium leading-relaxed">
            {currentUserRole === 'head_teacher'
              ? lang === 'bn'
                ? 'প্রধান শিক্ষক হিসেবে আপনি শ্রেণি, বিষয়, ডকুমেন্ট তালিকা, রুটিন, শিক্ষার্থী, ফি আদায় এবং হিসাব সম্পূর্ণ পরিচালনা করতে পারেন। স্টাফ ভূমিকা ও পূর্ণ ব্যাকআপ রিস্টোর কেবল অ্যাডমিনের জন্য।'
                : 'As Head Teacher you manage classes, subjects, documents, students, fees, and daily accounts. Staff role assignment & system backups remain Admin-only.'
              : lang === 'bn'
                ? 'আপনি অর্থনৈতিক ব্যবস্থাপক হিসেবে আছেন। নতুন অ্যাডমিন/শিক্ষক যোগ করা বা দায়িত্ব বদলাতে অ্যাডমিনের নিজের Google / ইমেইল-পাসওয়ার্ড অ্যাকাউন্ট লাগবে।'
                : 'Staff role management requires an admin signed in with their own Google / email-password account.'}
          </p>
          {onOpenAdminLogin && (
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="min-h-[48px] px-4 py-2 text-sm font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] shrink-0 cursor-pointer"
            >
              {lang === 'bn' ? 'অ্যাডমিন লগইন' : 'Admin Sign In'}
            </button>
          )}
        </div>
      )}

      {actionError && (
        <div className="flex items-center justify-between gap-3 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="p-1 hover:bg-red-100 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* SECTION 1: General, Hijri Offset & Mobile App Install */}
      {section === 'general' && canAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <GeneralProfileCard ctx={ctx} />
          <AppUpdateCard ctx={ctx} />
          <NotificationsStorageCard ctx={ctx} />
          <BackupRestoreCard ctx={ctx} />
          <LaunchReadinessCard ctx={ctx} />
        </div>
      )}

      {/* SECTION 2: Staff invite/UID roles + guardian approval */}
      {section === 'roles' && canAdmin && (
        <RolesSection ctx={ctx} />
      )}

      {/* SECTION 2B: Guarded Teacher Roster Manager (Admin-only) */}
      {section === 'teachers' && canAdmin && (
        <TeacherRosterManager ctx={ctx} />
      )}

      {/* SECTION 3: Document Types Manager */}
      {section === 'documents' && canManageAcademicSettings && (
        <DocumentsSection ctx={ctx} />
      )}

      {/* SECTION 4: Classes (Verified Previous Counts Only) */}
      {section === 'classes' && canManageAcademicSettings && (
        <ClassesSection ctx={ctx} />
      )}

      {/* SECTION 5: Usage, Activity Log & Board Exam Subjects */}
      {section === 'usage' && canViewStaffActivity && (
        <UsageSection ctx={ctx} />
      )}

      {section === 'activity' && canViewStaffActivity && (
        <ActivitySection ctx={ctx} />
      )}

      {section === 'subjects' && canManageSubjects && (
        <SubjectsSection ctx={ctx} />
      )}
    </div>
  );
}
