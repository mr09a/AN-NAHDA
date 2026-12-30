// এই ফাইলটি হোম ওভারভিউ ট্যাবে ড্যাশবোর্ড, আজকের হিকমাহ, মাদ্রাসার তথ্য, ফি চার্ট, ভর্তি তথ্য এবং অ্যাডমিনের ৭টি রোল প্রিভিউ সরাসরি খোলা কার্ড-গ্রিডে প্রদর্শন করে।
import {
  ArchiveRestore,
  Award,
  Banknote,
  ClipboardCheck,
  Database,
  Eye,
  GraduationCap,
  History,
  PhoneOff,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { AppCtx } from '../../hooks/useAppController';
import {
  listArchivedStudents,
  listStudentsMissingGuardianPhone,
} from '../../lib/governance';
import { formatNumber } from '../../lib/i18n';
import { applyOutboxToExamResults } from '../../lib/v2/examMarksOutbox';
import { saveBatchExistingStudents, type BatchExistingStudentInput } from '../../lib/workspaceService';
import type { AcademicClass, ActivePortalRole } from '../../types/madrasa';
import {
  MadrasaFeaturesSection,
  PosterFeeStructureSection,
  PublicAdmissionInfoSection,
} from '../MadrasaInfoSections';
import { MadrasaWisdomBanner } from '../MadrasaWisdomBanner';
import { OverviewAndClassesView } from './lazyViews';

export function AppOverviewTab({ app }: { app: AppCtx }) {
  const {
    accessRequests,
    accountEntries,
    activeMember,
    activeTab,
    activityLogs,
    authUser,
    backupHealth,
    canAdmin,
    classes,
    dailyLogs,
    displayRole,
    docTypes,
    enrollmentHistory,
    examResults,
    examSubjects,
    feePayments,
    guardianLinks,
    guardianMessages,
    guardianStudents,
    handleDownloadFullBackup,
    handleOpenAddModal,
    handlePromoteAllClasses,
    handlePromoteStudents,
    hijriOffsetDays,
    holidays,
    isPreviewingOtherRole,
    lang,
    navigateTo,
    notices,
    openUnlockModal,
    portalRole,
    routines,
    setAndroidGuideOpen,
    setPreviewRole,
    showToast,
    solar,
    studentEntryClassIds,
    students,
    verifiedEmail,
    verifyUnlockOrPrompt,
    workspace,
  } = app;

  const bn = lang === 'bn';
  const isExecutive = displayRole === 'admin' || displayRole === 'head_teacher';
  const missingPhoneCount = isExecutive ? listStudentsMissingGuardianPhone(students).length : 0;
  const archivedCount = isExecutive ? listArchivedStudents(students).length : 0;
  const totalPendingAccountApprovals =
    accessRequests.filter((r) => r.status === 'pending').length +
    guardianLinks.filter((l) => l.status === 'pending').length;

  const rolePreviewOptions: Array<{
    id: ActivePortalRole;
    bn: string;
    en: string;
    descBn: string;
    descEn: string;
    icon: typeof ShieldCheck;
  }> = [
    {
      id: 'admin',
      bn: 'প্রধান অ্যাডমিন ড্যাশবোর্ড',
      en: 'Principal Admin Dashboard',
      descBn: 'সর্বময় নিয়ন্ত্রণ, ৩ বিভাগ, অনুমোদন ও সার্বিক হিসাব',
      descEn: 'Full institutional control across all departments',
      icon: ShieldCheck,
    },
    {
      id: 'head_teacher',
      bn: 'প্রধান শিক্ষক ড্যাশবোর্ড',
      en: 'Head Teacher Dashboard',
      descBn: 'একাডেমিক, শিক্ষার্থী, ফি আদায়, হিসাব ও সব শ্রেণি তদারকি',
      descEn: 'Academic, students, fees & daily accounts',
      icon: GraduationCap,
    },
    {
      id: 'moderator',
      bn: 'হিসাব ব্যবস্থাপক ড্যাশবোর্ড',
      en: 'Accounts Manager Dashboard',
      descBn: 'বেতন আদায়, রসিদ, বকেয়া ও আয়-ব্যয় খাতা',
      descEn: 'Fees, receipts, dues & ledger desk',
      icon: Banknote,
    },
    {
      id: 'class_teacher',
      bn: 'শ্রেণি শিক্ষক ড্যাশবোর্ড',
      en: 'Class Teacher Dashboard',
      descBn: 'নির্ধারিত শ্রেণির রোল, নথি ও ফলাফল প্রকাশ',
      descEn: 'Homeroom roster, docs & result publishing',
      icon: Users,
    },
    {
      id: 'subject_teacher',
      bn: 'বিষয় শিক্ষক ড্যাশবোর্ড',
      en: 'Subject Teacher Dashboard',
      descBn: 'ক্লাস রুটিন, পরীক্ষা মূল্যায়ন ও নম্বর এন্ট্রি',
      descEn: 'Class routine, exams & marks entry',
      icon: Award,
    },
    {
      id: 'guardian',
      bn: 'অভিভাবক ড্যাশবোর্ড',
      en: 'Guardian Dashboard',
      descBn: 'সন্তানের বেতন রসিদ, রুটিন ও রিপোর্ট কার্ড',
      descEn: 'Child receipts, routine & report cards',
      icon: GraduationCap,
    },
    {
      id: 'viewer',
      bn: 'সাধারণ তথ্য পোর্টাল',
      en: 'Public Portal',
      descBn: 'মাদ্রাসা পরিচিতি, ছুটি, নোটিশ ও লগইন',
      descEn: 'Madrasa overview, holidays & sign in',
      icon: Eye,
    },
  ];

  return (
    <OverviewAndClassesView
      mode={activeTab === 'classes' ? 'classes' : 'overview'}
      portalRole={displayRole}
      isPreviewMode={isPreviewingOtherRole}
      activeMember={activeMember}
      verifiedEmail={verifiedEmail}
      madrasaNameBn={workspace.madrasaNameBn}
      madrasaNameEn={workspace.madrasaNameEn}
      academicYear={workspace.academicYear}
      workspaceId={workspace.id}
      currentUserUid={authUser?.uid || ''}
      currentUserName={activeMember?.displayName || verifiedEmail || ''}
      onNotify={showToast}
      classes={classes}
      docTypes={docTypes}
      students={students}
      enrollmentHistory={enrollmentHistory}
      guardianStudents={guardianStudents}
      feePayments={feePayments}
      accountEntries={accountEntries}
      examSubjects={examSubjects}
      examResults={
        displayRole === 'guardian'
          ? examResults
          : applyOutboxToExamResults(workspace.id, examResults, examSubjects)
      }
      guardianMessages={guardianMessages}
      dailyLogs={dailyLogs}
      activityLogs={activityLogs}
      routines={routines}
      holidays={holidays}
      notices={notices}
      hijriOffsetDays={hijriOffsetDays}
      canEditClasses={
        displayRole === 'admin' ||
        displayRole === 'head_teacher' ||
        displayRole === 'moderator'
      }
      editableClassIds={studentEntryClassIds}
      lang={lang}
      onSelectClassForStudents={(classId, onlyMissing, missingDocId) => {
        navigateTo(onlyMissing ? 'missing_docs' : 'students', {
          classId,
          missingDocId: missingDocId || 'all',
          resetFilters: true,
        });
      }}
      onOpenClassesTab={() => navigateTo('classes')}
      onOpenDailyLog={() => navigateTo('daily_log')}
      onOpenRoutineTab={() => navigateTo('routine')}
      onOpenHolidaysTab={() => navigateTo('holidays')}
      onOpenResultsTab={(classId) => navigateTo('results', classId ? { classId } : undefined)}
      onQuickAddStudent={(classId) => handleOpenAddModal(classId)}
      onSaveBatchExistingStudents={async (
        cls: AcademicClass,
        rows: BatchExistingStudentInput[]
      ) => {
        if (!verifyUnlockOrPrompt('পূর্ববর্তী শিক্ষার্থী যুক্ত')) return 0;
        const inClass = students.filter((s) => s.classId === cls.id);
        const created = await saveBatchExistingStudents(
          workspace.id,
          verifiedEmail || 'স্টাফ (অফিস)',
          cls,
          inClass,
          rows,
          hijriOffsetDays,
          { academicYear: workspace.academicYear }
        );
        if (created > 0) {
          showToast(
            bn
              ? `${formatNumber(created, 'bn')} জন পূর্ববর্তী শিক্ষার্থীর পূর্ণ তথ্য সংরক্ষণ হয়েছে`
              : `Saved ${created} verified continuing students`
          );
        }
        return created;
      }}
      onPromoteStudents={handlePromoteStudents}
      onPromoteAllClasses={handlePromoteAllClasses}
      onOpenAndroidGuide={() => setAndroidGuideOpen(true)}
      onOpenFeesTab={() => navigateTo('fees')}
      onOpenAccountsTab={() => navigateTo('accounts')}
      onOpenReportsTab={() => navigateTo('reports')}
      onOpenMessagesTab={() => navigateTo('messages')}
      onOpenSettingsTab={() => navigateTo('settings', { settingsSec: 'general' })}
      onOpenApprovalsTab={() => navigateTo('settings', { settingsSec: 'roles' })}
      pendingAccessCount={accessRequests.filter((r) => r.status === 'pending').length}
      pendingGuardianLinkCount={guardianLinks.filter((l) => l.status === 'pending').length}
      onOpenLoginModal={(tab) => openUnlockModal(tab || 'guardian')}
      onSwitchRolePreview={(role) => {
        setPreviewRole(role === portalRole ? null : role);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      beforeDashboardSlot={
        activeTab === 'overview' ? (
          <div className="space-y-3">
            <MadrasaWisdomBanner solar={solar} lang={lang} />

            {isExecutive && backupHealth?.isEmergencyDue && (
              <div className="no-print rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Database className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-amber-950">
                      {bn ? 'ব্যাকআপ নেওয়ার সময় হয়েছে' : 'Backup Reminder'}
                    </p>
                    <p className="text-[11px] sm:text-xs text-amber-900">
                      {backupHealth.lastBackupAt && backupHealth.daysSinceBackup !== null
                        ? bn
                          ? `সর্বশেষ ব্যাকআপ ${formatNumber(backupHealth.daysSinceBackup, 'bn')} দিন আগে নেওয়া হয়েছিল — নিরাপদ রাখতে এখনই একটি কপি সংরক্ষণ করুন।`
                          : `Last backup was ${backupHealth.daysSinceBackup} days ago — download a fresh copy now.`
                        : bn
                          ? 'এখনো কোনো পূর্ণ ব্যাকআপ ডাউনলোড করা হয়নি। নিরাপদ রাখতে দ্রুত একটি ব্যাকআপ নিন।'
                          : 'No full backup has been downloaded yet. Save one now to stay protected.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadFullBackup()}
                  className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[#092C44] text-white text-xs font-bold hover:bg-[#0E3D5E] cursor-pointer shrink-0"
                >
                  {bn ? 'এখনই ব্যাকআপ নিন' : 'Backup Now'}
                </button>
              </div>
            )}

            {isExecutive && (
              <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => navigateTo('daily_log')}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left hover:border-[#092C44] transition-colors cursor-pointer flex items-center gap-2.5"
                >
                  <History className="w-4 h-4 text-[#092C44] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500 truncate">{bn ? 'কে কী বদলাল' : 'Audit Trail'}</p>
                    <p className="text-xs font-bold text-[#092C44] truncate">{bn ? 'পূর্ণ হিসাব দেখুন' : 'View Logs'}</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo('change_requests')}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left hover:border-[#136F46] transition-colors cursor-pointer flex items-center gap-2.5"
                >
                  <ClipboardCheck className="w-4 h-4 text-[#136F46] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500 truncate">{bn ? 'একীভূত অনুমোদন' : 'Unified Queue'}</p>
                    <p className="text-xs font-bold text-[#136F46] truncate font-mono-tabular">
                      {totalPendingAccountApprovals > 0
                        ? bn
                          ? `${formatNumber(totalPendingAccountApprovals, 'bn')}টি+ অপেক্ষমাণ`
                          : `${totalPendingAccountApprovals}+ pending`
                        : bn
                          ? 'সব এক জায়গায়'
                          : 'All queues'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo('students', { resetFilters: true })}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left hover:border-amber-400 transition-colors cursor-pointer flex items-center gap-2.5"
                >
                  <PhoneOff className="w-4 h-4 text-amber-700 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500 truncate">{bn ? 'মোবাইল নম্বর নেই' : 'Missing Phone'}</p>
                    <p className="text-xs font-bold text-amber-800 truncate font-mono-tabular">
                      {bn ? `${formatNumber(missingPhoneCount, 'bn')} জন শিক্ষার্থী` : `${missingPhoneCount} students`}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo('students', { resetFilters: true })}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left hover:border-slate-400 transition-colors cursor-pointer flex items-center gap-2.5"
                >
                  <ArchiveRestore className="w-4 h-4 text-slate-700 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500 truncate">{bn ? 'মুছে ফেলা ফেরত' : 'Archive Restore'}</p>
                    <p className="text-xs font-bold text-slate-800 truncate font-mono-tabular">
                      {bn ? `${formatNumber(archivedCount, 'bn')} জন আর্কাইভে` : `${archivedCount} archived`}
                    </p>
                  </div>
                </button>
              </div>
            )}

            {(displayRole === 'admin' ||
              displayRole === 'head_teacher' ||
              displayRole === 'class_teacher' ||
              displayRole === 'subject_teacher') && (
              <div className="no-print grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => navigateTo('change_requests')}
                  className="min-h-[58px] rounded-xl border border-[#092C44]/15 bg-white px-4 py-3 flex items-center justify-between gap-3 text-left shadow-xs hover:border-[#092C44] hover:bg-slate-50 transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="h-10 w-10 rounded-xl bg-[#092C44] text-[#E5A913] flex items-center justify-center shrink-0">
                      <ClipboardCheck className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[#092C44] truncate">
                        {bn ? 'পরিবর্তন আবেদন ও অনুমোদন' : 'Change Requests & Approvals'}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {bn
                          ? 'অন্য শ্রেণির তথ্য, ভর্তি বা নম্বরের আবেদন ও অনুমোদন'
                          : 'Request & approve cross-class updates live'}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold text-[#136F46] whitespace-nowrap shrink-0 group-hover:translate-x-0.5 transition-transform">
                    {bn ? 'খুলুন →' : 'Open →'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo('complaints')}
                  className="min-h-[58px] rounded-xl border border-[#136F46]/25 bg-white px-4 py-3 flex items-center justify-between gap-3 text-left shadow-xs hover:border-[#136F46] hover:bg-emerald-50/40 transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="h-10 w-10 rounded-xl bg-[#136F46] text-white flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[#092C44] truncate">
                        {bn ? 'শিক্ষক অভিযোগ কেন্দ্র (বেনামি)' : 'Anonymous Teacher Complaints'}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {bn
                          ? 'সম্পূর্ণ পরিচয় গোপন রেখে অভিযোগ জানান ও উত্তর দেখুন'
                          : 'Zero-identity complaint center & responses'}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold text-[#136F46] whitespace-nowrap shrink-0 group-hover:translate-x-0.5 transition-transform">
                    {bn ? 'খুলুন →' : 'Open →'}
                  </span>
                </button>
              </div>
            )}
          </div>
        ) : undefined
      }
      afterDashboardSlot={
        activeTab === 'overview' && displayRole !== 'viewer' ? (
          <div className="no-print space-y-5">
            <MadrasaFeaturesSection lang={lang} />
            <PosterFeeStructureSection classes={classes} lang={lang} />
            <PublicAdmissionInfoSection lang={lang} />

            {canAdmin && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
                      <Eye className="w-4 h-4 text-[#136F46]" />
                      <span>
                        {bn
                          ? 'ড্যাশবোর্ড প্রিভিউ (৭টি আলাদা স্টাইল)'
                          : 'Dashboard Preview (7 Styles)'}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {bn
                        ? 'যেকোনো রোলে ক্লিক করলে সেই রোলের ড্যাশবোর্ড তাৎক্ষণিক দেখতে পাবেন'
                        : 'Select any role to preview its dedicated dashboard'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                  {rolePreviewOptions.map((opt) => {
                    const Icon = opt.icon;
                    const active = displayRole === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setPreviewRole(opt.id === portalRole ? null : opt.id);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`min-h-[64px] px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer crest-card-hover flex items-start gap-3 ${
                          active
                            ? 'bg-[#092C44] text-white border-[#092C44] shadow-sm'
                            : 'bg-slate-50/70 border-slate-200 hover:border-[#092C44]/40'
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-[#E5A913] text-[#092C44]'
                              : 'bg-white border border-slate-200 text-[#092C44]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-xs sm:text-sm font-bold truncate ${
                              active ? 'text-white' : 'text-[#092C44]'
                            }`}
                          >
                            {bn ? opt.bn : opt.en}
                          </p>
                          <p
                            className={`text-xs line-clamp-2 mt-0.5 ${
                              active ? 'text-emerald-100/90' : 'text-slate-500'
                            }`}
                          >
                            {bn ? opt.descBn : opt.descEn}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        ) : undefined
      }
    />
  );
}
