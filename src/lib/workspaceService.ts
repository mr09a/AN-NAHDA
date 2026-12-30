// এই ফাইলটি ওয়ার্কস্পেস সার্ভিসের মূল প্রবেশদ্বার (রি-এক্সপোর্ট ফ্যাসাড); আসল লজিক src/lib/workspace/ ফোল্ডারের ছোট এক-কাজ ফাইলগুলোতে ভাগ করা আছে।
export {
  emailToInviteId,
  guardianLinkId,
  isLegacyEmailMemberRecord,
  buildStudentDirectoryEntry,
  resolveAccessFromRecords,
  sanitizeGuardianLinkRecord,
  sanitizeGuardianProfileRecord,
  sanitizeAccessRequestRecord,
  sanitizeMemberInviteRecord,
  sanitizeMemberRecord,
  sanitizeStudentDirectoryRecord,
  sanitizeWorkspaceRecord,
  studentDirectoryToAdmission,
  teacherCanEditClass,
  teacherCanReadAllAcademicData,
} from './authAccess';
export type { AccessResolutionInput } from './authAccess';
export type { StudentDirectoryEntry } from '../types/madrasa';

export { sanitizeText, generateCleanId, emailToMemberId, DEFAULT_WORKSPACE_ID } from './workspace/firestoreCounted';
export {
  WORKSPACE_CACHE_KEY,
  getCachedWorkspace,
  cacheWorkspace,
  getWorkspaceById,
  getDefaultWorkspace,
  bootstrapDefaultWorkspace,
  findOrCreateDefaultWorkspace,
  updateWorkspaceProfile,
  requireWorkspaceAdmin,
  stripLegacyWorkspaceSecurityFields,
  stripLegacyMemberSecurityFields,
} from './workspace/workspaceProfile';
export {
  type SaveMemberPayload,
  getWorkspaceMemberByUid,
  listWorkspaceMembers,
  saveWorkspaceMemberByUid,
  createUidMemberRecord,
  saveWorkspaceMember,
  setWorkspaceMemberStatus,
  suspendWorkspaceMember,
  reactivateWorkspaceMember,
  removeWorkspaceMember,
  bootstrapFirstAdmin,
  ensureOwnerAdminMember,
  claimLegacyWorkspaceOwnership,
} from './workspace/members';
export {
  type InviteMemberPayload,
  inviteWorkspaceMember,
  listMemberInvites,
  revokeMemberInvite,
  claimWorkspaceMemberInvite,
} from './workspace/memberInvites';
export {
  LEGACY_WORKSPACE_ID,
  type MemberRepairDiagnostic,
  repairOwnMemberRecord,
  migrateLegacyEmailMemberToUid,
} from './workspace/memberRepair';
export {
  createStaffAccountWithMember,
  submitStaffAccessRequest,
  approveStaffAccessRequest,
  rejectStaffAccessRequest,
} from './workspace/staffAccountsAndRequests';
export {
  type SaveGuardianProfilePayload,
  getGuardianProfile,
  listGuardianProfiles,
  saveGuardianProfile,
  setGuardianProfileStatus,
  getGuardianLink,
  listGuardianLinks,
  requestGuardianLink,
  createGuardianLink,
  approveGuardianLink,
  revokeGuardianLink,
  approveGuardianLinkById,
  revokeGuardianLinkById,
} from './workspace/guardianProfiles';
export {
  createGuardianAccountWithProfile,
  registerGuardianAccount,
  rebuildGuardianAccess,
} from './workspace/guardianAccounts';
export {
  signInGuardianWithPhoneRoll,
  getGuardianSessionStudentIds,
  resolveWorkspaceAccess,
} from './workspace/guardianSessionAndAccess';
export {
  updateClassTargetsAndPrevious,
  updateClassFeeStructure,
  saveAcademicClass,
  removeAcademicClass,
  saveDocumentType,
  removeDocumentType,
} from './workspace/classesAndDocs';
export {
  type ActivityActorContext,
  setActivityActorContext,
  type LogWorkspaceActivityInput,
  logWorkspaceActivity,
  writeDailyLog,
} from './workspace/activityAndDailyLogs';
export {
  listStudentEnrollmentHistory,
  backfillEnrollmentHistory,
  backfillStudentDirectory,
} from './workspace/enrollmentAndDirectory';
export { saveStudentAdmission } from './workspace/studentSave';
export {
  ALLOWED_STUDENT_CHANGE_KEYS,
  STUDENT_CHANGE_FIELD_LABELS,
  sanitizeProposedStudentPayload,
  diffStudentFormChanges,
  formatStudentChangeFieldValue,
  type StudentChangeFieldKey,
  type StudentChangeDiffResult,
} from './studentChangeDiff';
export { type BatchExistingStudentInput, saveBatchExistingStudents } from './workspace/studentBatchSave';
export {
  toggleStudentDocument,
  archiveStudentAdmission,
  deleteStudentAdmission,
  restoreStudentAdmission,
  promoteStudentsToClass,
  promoteAllClassesAuto,
  updateClassRollsAndPositions,
  rollbackPromotedStudents,
  type AutoClassPromotionBatch,
} from './workspace/studentLifecycle';
export {
  seedBoardSubjectsForClass,
  saveExamSubject,
  removeExamSubject,
} from './workspace/examSubjects';
export { saveExamResult } from './workspace/examResultsSave';
export { saveExamResultsBatch, type BatchExamSaveOutcome } from './workspace/examResultsBatch';
export { publishExamResults, backfillExamResultTerms } from './workspace/examResultsPublish';
export {
  sendGuardianMessages,
  markGuardianMessageRead,
  deleteGuardianMessage,
  saveAccountEntry,
  voidAccountEntry,
  saveAccountCategory,
} from './workspace/messagesAndAccounts';
export {
  exportStudentsCsv,
  saveFeePayment,
  reverseFeePayment,
  exportFeePaymentsCsv,
} from './workspace/feesAndCsv';
export {
  saveRoutineEntry,
  deleteRoutineEntry,
  deleteAllRoutineEntriesBatch,
  seedDefaultRoutineForClass,
  standardizeAllRoutineTimes,
  exportRoutineCsv,
} from './workspace/routines';
export {
  DEFAULT_TEACHER_PROFILES,
  listTeacherProfiles,
  subscribeTeacherProfiles,
  seedDefaultTeacherProfiles,
  saveTeacherProfile,
  deleteTeacherProfile,
  listMeetingNotes,
  subscribeMeetingNotes,
  saveMeetingNote,
  toggleMeetingNoteStatus,
  deleteMeetingNote,
} from './workspace/teacherPanel';
export {
  subscribeClassChangeRequests,
  submitClassChangeRequest,
  approveClassChangeRequest,
  rejectClassChangeRequest,
  type ApproveClassChangeContext,
} from './workspace/classChangeRequests';
export {
  subscribeTeacherComplaints,
  submitAnonymousComplaint,
  respondTeacherComplaint,
} from './workspace/teacherComplaints';
export {
  subscribeFeeDiscountRequests,
  submitFeeDiscountRequest,
  approveFeeDiscountRequest,
  rejectFeeDiscountRequest,
} from './workspace/feeDiscountRequests';
export {
  saveHolidayEntry,
  deleteHolidayEntry,
  seedDefault2026Holidays,
  seedDefaultHolidays,
  saveNoticeEntry,
  deleteNoticeEntry,
} from './workspace/holidaysAndNotices';
export {
  BACKUP_STORAGE_KEY,
  BACKUP_OVERDUE_DAYS,
  type FullWorkspaceBackup,
  type RestoreBackupOptions,
  getLastBackupTimestamp,
  getBackupHealthStatus,
  exportFullWorkspaceBackup,
  parseFullWorkspaceBackup,
} from './workspace/backupExport';
export {
  restoreFullWorkspaceBackup,
  isIncompleteStudentRecord,
} from './workspace/backupRestore';
