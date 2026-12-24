import { recomputeExamResultWithSubjects } from './curriculum';
import { isActiveStudent } from './i18n';
import type {
  AcademicClass,
  ExamResult,
  ExamSubject,
  LangMode,
  StudentAdmission,
} from '../types/madrasa';

export type IntegritySeverity = 'warning' | 'error';

export type IntegrityIssueCode =
  | 'duplicate_rolls'
  | 'orphan_students'
  | 'missing_phone'
  | 'invalid_subjects'
  | 'stale_results'
  | 'offline_fee_queue';

export interface IntegrityIssue {
  code: IntegrityIssueCode;
  severity: IntegritySeverity;
  count: number;
  titleBn: string;
  titleEn: string;
  detailBn: string;
  detailEn: string;
  samples: string[];
}

export interface WorkspaceIntegrityReport {
  checkedAtMs: number;
  activeStudentCount: number;
  classCount: number;
  subjectCount: number;
  resultCount: number;
  pendingOfflineCount: number;
  issues: IntegrityIssue[];
  healthy: boolean;
}

export function runWorkspaceIntegrityAudit(params: {
  students: StudentAdmission[];
  classes: AcademicClass[];
  examSubjects: ExamSubject[];
  examResults: ExamResult[];
  pendingOfflineCount?: number;
  lang?: LangMode;
}): WorkspaceIntegrityReport {
  const {
    students,
    classes,
    examSubjects,
    examResults,
    pendingOfflineCount = 0,
    lang = 'bn',
  } = params;

  const classMap = new Map(classes.map((c) => [c.id, c]));
  const activeStudents = students.filter((s) => isActiveStudent(s));
  const issues: IntegrityIssue[] = [];

  // 1. Duplicate class rolls among active students in same class & section
  const rollBuckets = new Map<string, StudentAdmission[]>();
  for (const stu of activeStudents) {
    const roll = Number(stu.classRoll || 0);
    if (!Number.isFinite(roll) || roll <= 0) continue;
    const sec = (stu.section || '').trim().toLowerCase();
    const key = `${stu.classId}::${sec}::${roll}`;
    const list = rollBuckets.get(key) || [];
    list.push(stu);
    rollBuckets.set(key, list);
  }
  const dupSamples: string[] = [];
  let dupGroups = 0;
  for (const list of rollBuckets.values()) {
    if (list.length > 1) {
      dupGroups += 1;
      if (dupSamples.length < 5) {
        const cls = classMap.get(list[0].classId);
        const clsName = cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : list[0].classId;
        dupSamples.push(
          `${clsName} — রোল ${list[0].classRoll}: ${list.map((s) => s.nameBn || s.nameEn).join(', ')}`
        );
      }
    }
  }
  if (dupGroups > 0) {
    issues.push({
      code: 'duplicate_rolls',
      severity: 'error',
      count: dupGroups,
      titleBn: 'একই শ্রেণিতে অভিন্ন রোল নম্বর',
      titleEn: 'Duplicate Class Rolls',
      detailBn: 'একই শ্রেণি ও শাখায় একাধিক সক্রিয় শিক্ষার্থীর রোল এক হয়ে গেছে। রোল ঠিক না করলে ফলাফল ও হাজিরায় ভুল হতে পারে।',
      detailEn: 'Multiple active students share the same roll in a class/section. Update duplicate rolls to keep reports accurate.',
      samples: dupSamples,
    });
  }

  // 2. Orphaned active students referencing non-existent classId
  const orphanStudents = activeStudents.filter((s) => !classMap.has(s.classId));
  if (orphanStudents.length > 0 && classes.length > 0) {
    issues.push({
      code: 'orphan_students',
      severity: 'error',
      count: orphanStudents.length,
      titleBn: 'শ্রেণিহীন শিক্ষার্থী রেকর্ড',
      titleEn: 'Students Without Valid Class',
      detailBn: 'কিছু শিক্ষার্থীর শ্রেণি মুছে ফেলা হয়েছে বা খুঁজে পাওয়া যাচ্ছে না। শিক্ষার্থীর প্রোফাইল থেকে সঠিক শ্রেণি নির্বাচন করুন।',
      detailEn: 'Some active students reference a removed class. Assign them to a valid class from their profile.',
      samples: orphanStudents.slice(0, 5).map((s) => s.nameBn || s.nameEn || s.id),
    });
  }

  // 3. Active students missing guardian mobile phone
  const missingPhones = activeStudents.filter(
    (s) => !(s.guardianPhone || '').trim() && !(s.guardianPhone2 || '').trim()
  );
  if (missingPhones.length > 0) {
    issues.push({
      code: 'missing_phone',
      severity: 'warning',
      count: missingPhones.length,
      titleBn: 'অভিভাবকের মোবাইল নম্বর নেই',
      titleEn: 'Missing Guardian Phone Numbers',
      detailBn: 'মোবাইল নম্বর না থাকলে অভিভাবক পোর্টালে লগইন বা বকেয়া/ফলাফল বার্তা পাঠানো যাবে না।',
      detailEn: 'Students without guardian phone numbers cannot receive portal access or fee/result alerts.',
      samples: missingPhones.slice(0, 5).map((s) => s.nameBn || s.nameEn || s.id),
    });
  }

  // 4. Subjects with invalid fullMarks or passMarks
  const invalidSubjects = examSubjects.filter((subj) => {
    const full = Number(subj.fullMarks);
    const pass = Number(subj.passMarks);
    return !Number.isFinite(full) || full <= 0 || !Number.isFinite(pass) || pass <= 0 || pass > full;
  });
  if (invalidSubjects.length > 0) {
    issues.push({
      code: 'invalid_subjects',
      severity: 'error',
      count: invalidSubjects.length,
      titleBn: 'বিষয়ের পূর্ণমান বা পাস মার্কস অসামঞ্জস্যপূর্ণ',
      titleEn: 'Invalid Subject Full or Pass Marks',
      detailBn: 'সেটিংস → বোর্ড বিষয় থেকে সংশ্লিষ্ট বিষয়ের পূর্ণমান ও পাস নম্বর ঠিক করুন (পাস নম্বর পূর্ণমানের বেশি হতে পারবে না)।',
      detailEn: 'Check Settings → Subjects to ensure full marks > 0 and pass marks ≤ full marks.',
      samples: invalidSubjects.slice(0, 5).map((s) => s.nameBn || s.nameEn || s.id),
    });
  }

  // 5. Saved results whose totals diverge from current subject definitions
  const subjectsByClass = new Map<string, ExamSubject[]>();
  for (const subj of examSubjects) {
    const list = subjectsByClass.get(subj.classId) || [];
    list.push(subj);
    subjectsByClass.set(subj.classId, list);
  }
  const staleResults: string[] = [];
  for (const res of examResults) {
    const clsSubjects = subjectsByClass.get(res.classId) || [];
    if (clsSubjects.length === 0) continue;
    const live = recomputeExamResultWithSubjects(res, clsSubjects);
    const fullMismatch = Math.round(Number(res.totalFullMarks) || 0) !== Math.round(live.totalFullMarks);
    const obtainedMismatch = live.isComplete && Math.round(Number(res.totalObtained) || 0) !== Math.round(live.totalObtained);
    if (fullMismatch || obtainedMismatch) {
      const stu = students.find((s) => s.id === res.studentId);
      staleResults.push(
        `${stu?.nameBn || res.studentId} (${res.examYear})`
      );
    }
  }
  if (staleResults.length > 0) {
    issues.push({
      code: 'stale_results',
      severity: 'warning',
      count: staleResults.length,
      titleBn: 'বিষয়ের নতুন পূর্ণমান অনুযায়ী ফলাফল সিঙ্ক প্রয়োজন',
      titleEn: 'Results Need Re-Save After Subject Update',
      detailBn: 'মার্কশীটে সঠিক লাইভ যোগফল দেখালেও পুরনো সেভ করা ফলাফল ডকুমেন্টগুলো এক ক্লিকে পুনরায় সংরক্ষণ করে নেওয়া ভালো।',
      detailEn: 'Marksheets show live totals, but saved result records still hold previous subject totals until re-saved.',
      samples: staleResults.slice(0, 5),
    });
  }

  // 6. Pending offline fee payments queued on this device
  if (pendingOfflineCount > 0) {
    issues.push({
      code: 'offline_fee_queue',
      severity: 'warning',
      count: pendingOfflineCount,
      titleBn: 'অফলাইনে অপেক্ষমাণ ফি রসিদ',
      titleEn: 'Queued Offline Fee Receipts',
      detailBn: 'ইন্টারনেট সংযোগ পেলে এই ডিভাইস থেকে অপেক্ষমাণ ফি রসিদগুলো স্বয়ংক্রিয়ভাবে সার্ভারে সিঙ্ক হয়ে যাবে।',
      detailEn: 'Queued receipts on this device will automatically sync once internet connectivity resumes.',
      samples: [],
    });
  }

  return {
    checkedAtMs: Date.now(),
    activeStudentCount: activeStudents.length,
    classCount: classes.length,
    subjectCount: examSubjects.length,
    resultCount: examResults.length,
    pendingOfflineCount,
    issues,
    healthy: issues.every((i) => i.severity !== 'error'),
  };
}
