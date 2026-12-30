// এই ফাইলটি হোম ওভারভিউ ও শ্রেণি তালিকা ট্যাব (হিকমাহ ব্যানার, ড্যাশবোর্ড ও কুইক অ্যাকশনসহ) দেখায়।
import type { AppCtx } from '../../hooks/useAppController';
import {
  Award,
  Banknote,
  Eye,
  GraduationCap,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { MadrasaWisdomBanner } from '../MadrasaWisdomBanner';
import type { SettingsSection } from '../SettingsView';
import { formatNumber } from '../../lib/i18n';
import { applyOutboxToExamResults } from '../../lib/v2/examMarksOutbox';
import { saveBatchExistingStudents, type BatchExistingStudentInput } from '../../lib/workspaceService';
import type {
  AcademicClass,
  AccessProfile,
  AccountCustomCategory,
  AccountEntry,
  ActivePortalRole,
  ActiveTab,
  ActivityActorRole,
  ActivityLog,
  DailyLog,
  DocumentType,
  ExamResult,
  ExamScheduleEntry,
  ExamSubject,
  FeePayment,
  GuardianLink,
  GuardianMessage,
  GuardianMessageRead,
  GuardianProfile,
  GuardianRequest,
  HolidayEntry,
  LangMode,
  MemberInvite,
  NoticeEntry,
  RoutineEntry,
  StaffAccessRequest,
  StaffRole,
  StudentAdmission,
  StudentDirectoryEntry,
  StudentEnrollmentHistory,
  StudentFormPayload,
  Workspace,
  WorkspaceMember,
} from '../../types/madrasa';
import { OverviewAndClassesView } from './lazyViews';

export function AppOverviewTab({ app }: { app: AppCtx }) {
  const {
    accessRequests, accountEntries, activeMember, activeTab, activityLogs, ambiencePrefs, authUser, canAdmin, classes, dailyLogs, displayRole, docTypes, editableClassIds, enrollmentHistory, examResults, examSubjects, feePayments, guardianLinks, guardianMessages, guardianStudents, handleOpenAddModal, handlePromoteAllClasses, handlePromoteStudents, hijriOffsetDays, holidays, isPreviewingOtherRole, lang, navItems, navigateTo, notices, openUnlockModal, portalRole, routines, setAndroidGuideOpen, setPreviewRole, showToast, solar, studentEntryClassIds, students, verifiedEmail, verifyUnlockOrPrompt, workspace,
  } = app;

  return (
    <>
            <>
              {activeTab === 'overview' && ambiencePrefs.showWisdomBanner && (
                <MadrasaWisdomBanner solar={solar} lang={lang} />
              )}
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
                    lang === 'bn'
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
              afterDashboardSlot={
                activeTab === 'overview' ? (
                  <div className="space-y-4">
                    {/* Compact 4-Tile Quick Actions ("আজকের কাজ") */}
                    <section
                      aria-label={lang === 'bn' ? 'দ্রুত কাজ' : 'Quick actions'}
                      className="no-print rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4"
                    >
                      <h2 className="text-sm font-bold text-[#092C44]">
                        {lang === 'bn' ? 'আজকের কাজ' : 'Quick actions'}
                      </h2>
                      <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {(displayRole === 'head_teacher' || displayRole === 'subject_teacher' || displayRole === 'class_teacher'
                          ? (displayRole === 'head_teacher'
                              ? (['results', 'students', 'fees', 'accounts'] as ActiveTab[])
                              : (['routine', 'results', 'students', 'messages'] as ActiveTab[]))
                              .map((id) => navItems.find((item) => item.id === id))
                              .filter((item): item is NonNullable<typeof item> => Boolean(item))
                          : navItems.filter((item) => item.id !== 'overview').slice(0, 4)
                        ).map((item) => {
                          const Icon = item.icon;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => navigateTo(item.id)}
                              className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs sm:text-sm font-bold text-slate-800 hover:bg-emerald-50 hover:border-[#136F46]/40 cursor-pointer transition-colors"
                            >
                              <Icon className="h-4 w-4 shrink-0 text-[#136F46]" aria-hidden="true" />
                              <span className="truncate">{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </section>

                    {/* 6 Distinct Role Dashboards Selector (Directly beneath Quick Actions) */}
                    {canAdmin && (
                      <section
                        aria-label={lang === 'bn' ? '৭টি মূল ড্যাশবোর্ড প্রিভিউ' : 'Seven Role Dashboards'}
                        className="no-print rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Eye className="w-4 h-4 text-[#092C44] shrink-0" />
                            <h2 className="text-sm font-bold text-[#092C44]">
                              {lang === 'bn' ? 'ড্যাশবোর্ড প্রিভিউ (৭টি আলাদা স্টাইল)' : 'Dashboard Preview (7 Styles)'}
                            </h2>
                          </div>
                          <span className="text-xs text-slate-500">
                            {lang === 'bn'
                              ? 'প্রতিটি রোলের আলাদা ডিজাইন ও ড্যাশবোর্ড দেখতে ক্লিক করুন'
                              : 'Select any role card to preview its dedicated dashboard'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {(
                            [
                              {
                                id: 'admin',
                                bn: 'প্রধান অ্যাডমিন ড্যাশবোর্ড',
                                en: 'Principal Admin Dashboard',
                                descBn: 'সর্বময় নিয়ন্ত্রণ, ৩ বিভাগ, অনুমোদন ও সার্বিক হিসাব',
                                descEn: 'Supreme institutional control & all 3 wings',
                                icon: ShieldCheck,
                                cardClass:
                                  'bg-gradient-to-br from-[#031322] via-[#07233B] to-[#0C3859] text-white border-[#D4AF37]/75',
                                activeRing: 'ring-2 ring-[#D4AF37]',
                                badgeClass: 'bg-[#F1D583] text-[#04182B]',
                                iconWrap: 'bg-[#04182B] border border-[#D4AF37]/50 text-[#F1D583]',
                                descClass: 'text-slate-200',
                              },
                              {
                                id: 'head_teacher',
                                bn: 'প্রধান শিক্ষক ড্যাশবোর্ড',
                                en: 'Head Teacher Dashboard',
                                descBn: 'একাডেমিক, শিক্ষার্থী, ফি আদায়, হিসাব ও সব শ্রেণি তদারকি',
                                descEn: 'Academic, students, fees & daily accounts',
                                icon: GraduationCap,
                                cardClass:
                                  'bg-gradient-to-br from-[#062438] via-[#0B3B49] to-[#0E5945] text-white border-[#D4AF37]/70',
                                activeRing: 'ring-2 ring-[#D4AF37]',
                                badgeClass: 'bg-[#F1D583] text-[#051F30]',
                                iconWrap: 'bg-[#041D2D] border border-[#D4AF37]/50 text-[#F1D583]',
                                descClass: 'text-emerald-100',
                              },
                              {
                                id: 'moderator',
                                bn: 'হিসাব ব্যবস্থাপক ড্যাশবোর্ড',
                                en: 'Accounts Manager Dashboard',
                                descBn: 'বেতন আদায়, রসিদ, বকেয়া ও আয়-ব্যয় খাতা',
                                descEn: 'Fees, receipts, dues & ledger desk',
                                icon: Banknote,
                                cardClass:
                                  'bg-gradient-to-br from-[#062B20] to-[#136F46] text-white border-[#C9A449]/60',
                                activeRing: 'ring-2 ring-[#136F46]',
                                badgeClass: 'bg-[#E8C97A] text-[#051829]',
                                iconWrap: 'bg-white/12 text-[#E8C97A]',
                                descClass: 'text-emerald-100',
                              },
                              {
                                id: 'class_teacher',
                                bn: 'শ্রেণি শিক্ষক ড্যাশবোর্ড',
                                en: 'Class Teacher Dashboard',
                                descBn: 'নির্ধারিত শ্রেণির রোল, নথি ও ফলাফল প্রকাশ',
                                descEn: 'Homeroom roster, docs & result publishing',
                                icon: Users,
                                cardClass:
                                  'bg-gradient-to-br from-[#093235] to-[#115E59] text-white border-teal-400/40',
                                activeRing: 'ring-2 ring-teal-500',
                                badgeClass: 'bg-[#E8C97A] text-[#093235]',
                                iconWrap: 'bg-white/12 text-[#5EEAD4]',
                                descClass: 'text-teal-100',
                              },
                              {
                                id: 'subject_teacher',
                                bn: 'বিষয় শিক্ষক ড্যাশবোর্ড',
                                en: 'Subject Teacher Dashboard',
                                descBn: 'ক্লাস রুটিন, পরীক্ষা মূল্যায়ন ও নম্বর এন্ট্রি',
                                descEn: 'Class routine, exams & marks entry',
                                icon: Award,
                                cardClass:
                                  'bg-gradient-to-br from-[#161542] to-[#2E2D7A] text-white border-indigo-400/40',
                                activeRing: 'ring-2 ring-indigo-500',
                                badgeClass: 'bg-[#E8C97A] text-[#161542]',
                                iconWrap: 'bg-white/12 text-[#E8C97A]',
                                descClass: 'text-indigo-100',
                              },
                              {
                                id: 'guardian',
                                bn: 'অভিভাবক ড্যাশবোর্ড',
                                en: 'Guardian Dashboard',
                                descBn: 'সন্তানের বেতন রসিদ, রুটিন ও রিপোর্ট কার্ড',
                                descEn: 'Child receipts, routine & report cards',
                                icon: GraduationCap,
                                cardClass:
                                  'bg-gradient-to-br from-[#FFFDF5] via-[#F7FBF8] to-[#ECFDF5] text-[#092C44] border-[#C59B38]/60',
                                activeRing: 'ring-2 ring-[#C59B38]',
                                badgeClass: 'bg-[#136F46] text-white',
                                iconWrap: 'bg-[#C59B38]/15 text-[#8A5E10]',
                                descClass: 'text-slate-600',
                              },
                              {
                                id: 'viewer',
                                bn: 'সাধারণ তথ্য পোর্টাল',
                                en: 'Public Portal',
                                descBn: 'মাদ্রাসা পরিচিতি, ছুটি, নোটিশ ও লগইন',
                                descEn: 'Madrasa overview, holidays & sign in',
                                icon: Eye,
                                cardClass:
                                  'bg-gradient-to-br from-slate-50 to-white text-slate-900 border-slate-300',
                                activeRing: 'ring-2 ring-[#092C44]',
                                badgeClass: 'bg-[#092C44] text-white',
                                iconWrap: 'bg-slate-200/80 text-slate-700',
                                descClass: 'text-slate-600',
                              },
                            ] as Array<{
                              id: ActivePortalRole;
                              bn: string;
                              en: string;
                              descBn: string;
                              descEn: string;
                              icon: typeof ShieldCheck;
                              cardClass: string;
                              activeRing: string;
                              badgeClass: string;
                              iconWrap: string;
                              descClass: string;
                            }>
                          ).map((opt) => {
                            const active = displayRole === opt.id;
                            const Icon = opt.icon;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setPreviewRole(opt.id === portalRole ? null : opt.id);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className={`crest-card-hover crest-press flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left cursor-pointer hover:opacity-95 ${opt.cardClass} ${
                                  active ? opt.activeRing : ''
                                }`}
                              >
                                <span
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${opt.iconWrap}`}
                                >
                                  <Icon className="w-4 h-4" aria-hidden="true" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-center justify-between gap-1.5">
                                    <span className="text-xs sm:text-sm font-bold truncate">
                                      {lang === 'bn' ? opt.bn : opt.en}
                                    </span>
                                    {active && (
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[11px] font-bold shrink-0 ${opt.badgeClass}`}
                                      >
                                        {lang === 'bn' ? 'সক্রিয়' : 'Active'}
                                      </span>
                                    )}
                                  </span>
                                  <span className={`block text-xs mt-0.5 line-clamp-1 ${opt.descClass}`}>
                                    {lang === 'bn' ? opt.descBn : opt.descEn}
                                  </span>
                                </span>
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
            </>
    </>
  );
}

