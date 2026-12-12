import type {
  AcademicClass,
  ClassLevel,
  DocStatus,
  DocumentType,
  HolidayCategory,
  LangMode,
  NoticeAudience,
  StaffRole,
  StudentAdmission,
  WeekdayKey,
} from '../types/madrasa';

export const DEFAULT_ALIA_CLASSES: Array<{
  id: string;
  nameBn: string;
  nameEn: string;
  level: ClassLevel;
  order: number;
  targetSeats: number;
  previousCount: number;
  monthlyFee: number;
  admissionFee: number;
  examFee: number;
}> = [
  { id: 'play', nameBn: 'প্লে', nameEn: 'Play', level: 'pre_primary', order: 1, targetSeats: 35, previousCount: 0, monthlyFee: 500, admissionFee: 1500, examFee: 300 },
  { id: 'nursery', nameBn: 'নার্সারি', nameEn: 'Nursery', level: 'pre_primary', order: 2, targetSeats: 35, previousCount: 0, monthlyFee: 500, admissionFee: 1500, examFee: 300 },
  { id: 'class-1', nameBn: '১ম শ্রেণি (ইবতেদায়ী)', nameEn: 'Class 1 (Ebtedayee)', level: 'ebtedayee', order: 3, targetSeats: 40, previousCount: 0, monthlyFee: 600, admissionFee: 1800, examFee: 400 },
  { id: 'class-2', nameBn: '২য় শ্রেণি (ইবতেদায়ী)', nameEn: 'Class 2 (Ebtedayee)', level: 'ebtedayee', order: 4, targetSeats: 40, previousCount: 0, monthlyFee: 600, admissionFee: 1800, examFee: 400 },
  { id: 'class-3', nameBn: '৩য় শ্রেণি (ইবতেদায়ী)', nameEn: 'Class 3 (Ebtedayee)', level: 'ebtedayee', order: 5, targetSeats: 40, previousCount: 0, monthlyFee: 700, admissionFee: 2000, examFee: 450 },
  { id: 'class-4', nameBn: '৪র্থ শ্রেণি (ইবতেদায়ী)', nameEn: 'Class 4 (Ebtedayee)', level: 'ebtedayee', order: 6, targetSeats: 40, previousCount: 0, monthlyFee: 700, admissionFee: 2000, examFee: 450 },
  { id: 'class-5', nameBn: '৫ম শ্রেণি (ইবতেদায়ী)', nameEn: 'Class 5 (Ebtedayee)', level: 'ebtedayee', order: 7, targetSeats: 45, previousCount: 0, monthlyFee: 800, admissionFee: 2200, examFee: 500 },
  { id: 'class-6', nameBn: '৬ষ্ঠ শ্রেণি (দাখিল)', nameEn: 'Class 6 (Dakhil)', level: 'dakhil', order: 8, targetSeats: 50, previousCount: 0, monthlyFee: 900, admissionFee: 2500, examFee: 600 },
  { id: 'class-7', nameBn: '৭ম শ্রেণি (দাখিল)', nameEn: 'Class 7 (Dakhil)', level: 'dakhil', order: 9, targetSeats: 50, previousCount: 0, monthlyFee: 900, admissionFee: 2500, examFee: 600 },
  { id: 'class-8', nameBn: '৮ম শ্রেণি (দাখিল)', nameEn: 'Class 8 (Dakhil)', level: 'dakhil', order: 10, targetSeats: 50, previousCount: 0, monthlyFee: 1000, admissionFee: 2800, examFee: 650 },
  { id: 'class-9', nameBn: '৯ম শ্রেণি (দাখিল)', nameEn: 'Class 9 (Dakhil)', level: 'dakhil', order: 11, targetSeats: 50, previousCount: 0, monthlyFee: 1100, admissionFee: 3000, examFee: 750 },
  { id: 'class-10', nameBn: '১০ম শ্রেণি (দাখিল)', nameEn: 'Class 10 (Dakhil)', level: 'dakhil', order: 12, targetSeats: 50, previousCount: 0, monthlyFee: 1200, admissionFee: 3000, examFee: 800 },
];

const UPPER_CLASS_IDS = [
  'class-2',
  'class-3',
  'class-4',
  'class-5',
  'class-6',
  'class-7',
  'class-8',
  'class-9',
  'class-10',
];

export const DEFAULT_DOCUMENTS: Array<{
  id: string;
  nameBn: string;
  nameEn: string;
  isRequired: boolean;
  applicableClassIds: string[];
  order: number;
}> = [
  {
    id: 'doc-birth-cert',
    nameBn: 'শিক্ষার্থীর জন্ম নিবন্ধন (অনলাইন কপি)',
    nameEn: 'Student Birth Certificate (Online Copy)',
    isRequired: true,
    applicableClassIds: [],
    order: 1,
  },
  {
    id: 'doc-student-photo',
    nameBn: 'পাসপোর্ট সাইজের ছবি (৪ কপি)',
    nameEn: 'Passport Size Photos (4 Copies)',
    isRequired: true,
    applicableClassIds: [],
    order: 2,
  },
  {
    id: 'doc-parent-nid',
    nameBn: 'পিতা-মাতার এনআইডি কার্ডের কপি',
    nameEn: "Parents' NID Photocopy",
    isRequired: true,
    applicableClassIds: [],
    order: 3,
  },
  {
    id: 'doc-admission-form',
    nameBn: 'স্বাক্ষরিত ভর্তি ফরম ও অঙ্গীকারনামা',
    nameEn: 'Signed Admission Form & Undertaking',
    isRequired: true,
    applicableClassIds: [],
    order: 4,
  },
  {
    id: 'doc-tc',
    nameBn: 'পূর্ববর্তী প্রতিষ্ঠানের ছাড়পত্র (টিসি)',
    nameEn: 'Transfer Certificate (TC)',
    isRequired: true,
    applicableClassIds: UPPER_CLASS_IDS,
    order: 5,
  },
  {
    id: 'doc-marksheet',
    nameBn: 'পূর্ববর্তী শ্রেণির নম্বরপত্র / প্রশংসাপত্র',
    nameEn: 'Previous Marksheet / Testimonial',
    isRequired: true,
    applicableClassIds: UPPER_CLASS_IDS,
    order: 6,
  },
  {
    id: 'doc-blood-vaccine',
    nameBn: 'টিকা কার্ড ও রক্তের গ্রুপ রিপোর্ট',
    nameEn: 'Vaccine Card & Blood Group Report',
    isRequired: false,
    applicableClassIds: [],
    order: 7,
  },
];

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function formatNumber(val: number | string, lang: LangMode): string {
  const str = String(val);
  if (lang === 'en') return str;
  return str.replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function toLatinDigits(val: string): string {
  return val.replace(/[০-৯]/g, (ch) => {
    const idx = BN_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

export const GUARDIAN_RELATION_OPTIONS: Array<{ bn: string; en: string }> = [
  { bn: 'পিতা', en: 'Father' },
  { bn: 'মাতা', en: 'Mother' },
  { bn: 'বড় ভাই', en: 'Elder Brother' },
  { bn: 'চাচা', en: 'Uncle (Paternal)' },
  { bn: 'মামা', en: 'Uncle (Maternal)' },
  { bn: 'দাদা / নানা', en: 'Grandfather' },
  { bn: 'বোন / ফুফু / খালা', en: 'Sister / Aunt' },
  { bn: 'আইনগত অভিভাবক', en: 'Legal Guardian' },
];

export const BLOOD_GROUP_OPTIONS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

export function getNextClassRoll(
  _cls: AcademicClass | undefined,
  classStudents: StudentAdmission[]
): number {
  const existingCount = classStudents.filter((s) => s.studentType === 'existing').length;
  let maxRoll = existingCount;
  for (const s of classStudents) {
    if (typeof s.classRoll === 'number' && s.classRoll > maxRoll) {
      maxRoll = s.classRoll;
    }
  }
  return maxRoll + 1;
}

export function getClassCounts(
  cls: AcademicClass,
  classStudents: StudentAdmission[]
): {
  previousCount: number;
  newAdmittedCount: number;
  totalStudents: number;
  nextRoll: number;
  target: number;
  pct: number;
} {
  const existingRows = classStudents.filter((s) => s.studentType === 'existing');
  const newRows = classStudents.filter((s) => s.studentType !== 'existing');
  const previousCount = existingRows.length;
  const newAdmittedCount = newRows.length;
  const totalStudents = previousCount + newAdmittedCount;
  const nextRoll = getNextClassRoll(cls, classStudents);
  const target = cls.targetSeats;
  const pct = target > 0 ? Math.round((newAdmittedCount / target) * 100) : 100;

  return {
    previousCount,
    newAdmittedCount,
    totalStudents,
    nextRoll,
    target,
    pct,
  };
}

export function getApplicableDocs(
  docTypes: DocumentType[],
  classId: string
): DocumentType[] {
  return docTypes
    .filter(
      (docType) =>
        docType.applicableClassIds.length === 0 ||
        docType.applicableClassIds.includes(classId)
    )
    .sort((a, b) => a.order - b.order);
}

export function computeDocStatus(
  submittedDocIds: string[],
  applicableDocs: DocumentType[],
  studentType: 'existing' | 'new' = 'new'
): DocStatus {
  if (studentType === 'existing') return 'complete';
  const requiredDocs = applicableDocs.filter((d) => d.isRequired);
  const checkDocs = requiredDocs.length > 0 ? requiredDocs : applicableDocs;
  if (checkDocs.length === 0) return 'complete';

  const submittedSet = new Set(submittedDocIds);
  const submittedRequiredCount = checkDocs.filter((d) => submittedSet.has(d.id)).length;

  if (submittedRequiredCount === 0) {
    const anySubmitted = applicableDocs.some((d) => submittedSet.has(d.id));
    return anySubmitted ? 'partial' : 'pending';
  }
  if (submittedRequiredCount >= checkDocs.length) return 'complete';
  return 'partial';
}

export function getMissingDocs(
  student: StudentAdmission,
  docTypes: DocumentType[]
): { missingRequired: DocumentType[]; missingOptional: DocumentType[] } {
  if (student.studentType === 'existing') {
    return { missingRequired: [], missingOptional: [] };
  }
  const applicable = getApplicableDocs(docTypes, student.classId);
  const submittedSet = new Set(student.submittedDocIds);
  const missingRequired: DocumentType[] = [];
  const missingOptional: DocumentType[] = [];

  for (const d of applicable) {
    if (!submittedSet.has(d.id)) {
      if (d.isRequired) missingRequired.push(d);
      else missingOptional.push(d);
    }
  }
  return { missingRequired, missingOptional };
}

export function buildGuardianReminderText(
  student: StudentAdmission,
  madrasaClass: AcademicClass | undefined,
  missingDocs: DocumentType[],
  madrasaName: string,
  lang: LangMode
): string {
  const classLabel = madrasaClass
    ? lang === 'bn'
      ? madrasaClass.nameBn
      : madrasaClass.nameEn
    : student.classId;

  if (lang === 'bn') {
    const docList = missingDocs.map((d, i) => `${formatNumber(i + 1, 'bn')}. ${d.nameBn}`).join('\n');
    return `আসসালামু আলাইকুম,\n${madrasaName}-এর অফিস থেকে জানানো যাচ্ছে যে, ${classLabel}-এর শিক্ষার্থী ${student.nameBn} (রোল: ${formatNumber(student.classRoll ?? student.admissionNo, 'bn')})-এর নিচের প্রয়োজনীয় কাগজপত্র এখনো অফিসে জমা হয়নি:\n${docList}\n\nঅনুগ্রহ করে দ্রুত অফিস কক্ষে ডকুমেন্টগুলো জমা দেওয়ার অনুরোধ করা হলো। জাযাকাল্লাহু খাইরান।`;
  }

  const docList = missingDocs.map((d, i) => `${i + 1}. ${d.nameEn}`).join('\n');
  return `Assalamu Alaikum,\nThis is from ${madrasaName} Office. For ${student.nameEn || student.nameBn} (Roll: ${student.classRoll ?? student.admissionNo}, ${classLabel}), the following documents are still pending:\n${docList}\n\nPlease submit these documents to the office at your earliest convenience. JazakAllahu Khairan.`;
}

export const LEVEL_LABELS: Record<ClassLevel, { bn: string; en: string }> = {
  pre_primary: { bn: 'প্রাক-প্রাথমিক (প্লে–নার্সারি)', en: 'Pre-Primary (Play–Nursery)' },
  ebtedayee: { bn: 'ইবতেদায়ী স্তর (১ম–৫ম)', en: 'Ebtedayee (Class 1–5)' },
  dakhil: { bn: 'দাখিল স্তর (৬ষ্ঠ–১০ম)', en: 'Dakhil (Class 6–10)' },
};

export const ROLE_LABELS: Record<StaffRole, { bn: string; en: string }> = {
  admin: { bn: 'অ্যাডমিন', en: 'Admin' },
  moderator: { bn: 'মডারেটর', en: 'Moderator' },
  teacher: { bn: 'শ্রেণি শিক্ষক', en: 'Class Teacher' },
};

export function getClassFeeRates(cls: AcademicClass | undefined): {
  monthlyFee: number;
  admissionFee: number;
  examFee: number;
} {
  const fallback = cls
    ? DEFAULT_ALIA_CLASSES.find((d) => d.id === cls.id)
    : undefined;
  const levelDefault =
    cls?.level === 'pre_primary'
      ? { monthlyFee: 500, admissionFee: 1500, examFee: 300 }
      : cls?.level === 'dakhil'
        ? { monthlyFee: 1000, admissionFee: 2500, examFee: 650 }
        : { monthlyFee: 700, admissionFee: 2000, examFee: 450 };

  return {
    monthlyFee:
      typeof cls?.monthlyFee === 'number'
        ? cls.monthlyFee
        : fallback?.monthlyFee ?? levelDefault.monthlyFee,
    admissionFee:
      typeof cls?.admissionFee === 'number'
        ? cls.admissionFee
        : fallback?.admissionFee ?? levelDefault.admissionFee,
    examFee:
      typeof cls?.examFee === 'number'
        ? cls.examFee
        : fallback?.examFee ?? levelDefault.examFee,
  };
}

export const FEE_MONTH_OPTIONS: Array<{ key: string; bn: string; en: string }> = [
  { key: '01', bn: 'জানুয়ারি', en: 'January' },
  { key: '02', bn: 'ফেব্রুয়ারি', en: 'February' },
  { key: '03', bn: 'মার্চ', en: 'March' },
  { key: '04', bn: 'এপ্রিল', en: 'April' },
  { key: '05', bn: 'মে', en: 'May' },
  { key: '06', bn: 'জুন', en: 'June' },
  { key: '07', bn: 'জুলাই', en: 'July' },
  { key: '08', bn: 'আগস্ট', en: 'August' },
  { key: '09', bn: 'সেপ্টেম্বর', en: 'September' },
  { key: '10', bn: 'অক্টোবর', en: 'October' },
  { key: '11', bn: 'নভেম্বর', en: 'November' },
  { key: '12', bn: 'ডিসেম্বর', en: 'December' },
];

export const EXAM_FEE_TERMS: Array<{ key: string; bn: string; en: string }> = [
  { key: 'first-term', bn: '১ম সাময়িক পরীক্ষা', en: '1st Term Exam' },
  { key: 'half-yearly', bn: 'অর্ধ-বার্ষিক পরীক্ষা', en: 'Half-Yearly Exam' },
  { key: 'annual', bn: 'বার্ষিক পরীক্ষা', en: 'Annual Exam' },
  { key: 'pre-test', bn: 'প্রাক-নির্বাচনী / মডেল টেস্ট', en: 'Pre-Test / Model Test' },
];

export const UI_TEXT = {
  bn: {
    appTagline: 'পূর্ণাঙ্গ আলিয়া মাদ্রাসা ব্যবস্থাপনা — রুটিন, ছুটি, বেতন, ভর্তি ও রেজাল্ট',
    navOverview: 'মাদ্রাসা ড্যাশবোর্ড',
    navRoutine: 'রুটিন ও শিক্ষক',
    navHolidays: 'সরকারি ছুটি ও নোটিশ',
    navDailyLog: 'দৈনিক হিসাব (তারিখ)',
    navClasses: 'শ্রেণি ও রোল',
    navStudents: 'শিক্ষার্থী ও রোল',
    navMissing: 'বাকি ডকুমেন্ট',
    navFees: 'বেতন ও পরীক্ষা ফি',
    navResults: 'বার্ষিক পরীক্ষা ২০২৬',
    navSettings: 'সেটিংস ও রোল',
    newAdmission: 'ভর্তি কার্যক্রম',
    printReport: 'প্রিন্ট রিপোর্ট',
    exportCsv: 'CSV ডাউনলোড',
    signOut: 'লগআউট',
    signInTitle: 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা',
    signInSubtitle: 'মোট শিক্ষার্থী, ধারাবাহিক রোল, দৈনিক ইংরেজি-আরবি হিসাব ও ২০২৬ বার্ষিক পরীক্ষার পূর্ণাঙ্গ ডিজিটাল অফিস',
    signInBtn: 'Google দিয়ে অফিসে প্রবেশ করুন',
    signInHelp: 'অ্যাডমিন, মডারেটর বা শ্রেণি শিক্ষক হিসেবে যেকোনো মোবাইল বা কম্পিউটার থেকে লগইন করুন।',
    totalStudents: 'মোট শিক্ষার্থী',
    newAdmissionVsTarget: 'নতুন ভর্তি (চলমান)',
    docsComplete: 'ডকুমেন্ট সম্পূর্ণ',
    docsIncomplete: 'নতুন ভর্তির ডকুমেন্ট বাকি',
    quickAnswerTitle: 'তাৎক্ষণিক প্রশ্নোত্তর (Instant Office Briefing)',
    quickAnswerSubtitle: 'কর্তৃপক্ষ কোনো প্রশ্ন করলে এখান থেকেই ২ সেকেন্ডে উত্তর দিন',
    qWhichClass: 'কোন শ্রেণির হিসাব?',
    qWhichDoc: 'কোন ডকুমেন্ট বাকি?',
    allClasses: 'সকল শ্রেণি (প্লে–১০ম)',
    anyMissingDoc: 'যেকোনো বাকি ডকুমেন্ট',
    searchPlaceholder: 'নাম, রোল, পিতা/মাতা, জন্ম নিবন্ধন বা মোবাইল লিখুন...',
    statusAll: 'সবাই (মোট)',
    statusComplete: 'সম্পূর্ণ জমা',
    statusIncomplete: 'ডকুমেন্ট বাকি',
    colAdmissionNo: 'রোল / ভর্তি নং',
    colStudent: 'শিক্ষার্থীর নাম',
    colClass: 'শ্রেণি ও শাখা',
    colGuardian: 'অভিভাবক, সম্পর্ক ও ঠিকানা',
    colDocsProgress: 'ডকুমেন্ট অবস্থা',
    colMissingList: 'কোন ডকুমেন্ট বাকি',
    colActions: 'কার্যক্রম',
    completeLabel: 'সম্পূর্ণ',
    partialLabel: 'আংশিক জমা',
    pendingLabel: 'বাকি আছে',
    copyReminder: 'মেসেজ কপি',
    copied: 'কপি হয়েছে',
    edit: 'সম্পাদনা',
    delete: 'মুছুন',
    save: 'সংরক্ষণ করুন',
    cancel: 'বাতিল',
    noStudentsTitle: 'কোনো শিক্ষার্থীর তথ্য পাওয়া যায়নি',
    noStudentsDesc: 'নতুন শিক্ষার্থী ভর্তি করতে "নতুন শিক্ষার্থী ভর্তি করুন" বোতামে ক্লিক করুন অথবা পূর্ণ তথ্যসহ পূর্ববর্তী শিক্ষার্থী যুক্ত করুন।',
    allClearTitle: 'মাশাআল্লাহ! এই ফিল্টারে কারো ডকুমেন্ট বাকি নেই',
    allClearDesc: 'নতুন ভর্তিকৃত সকল শিক্ষার্থীর প্রয়োজনীয় কাগজপত্র অফিসে জমা হয়েছে।',
    admissionTarget: 'ভর্তির লক্ষ্যমাত্রা',
    previousStudents: 'পূর্ববর্তী শিক্ষার্থী',
    newAdmitted: 'নতুন ভর্তি',
    classRoll: 'শ্রেণি রোল',
    nextRollLabel: 'পরবর্তী নতুন রোল',
    incompleteCount: 'ডকুমেন্ট বাকি',
    addNewDoc: 'নতুন ডকুমেন্ট যোগ করুন',
    addNewClass: 'নতুন শ্রেণি যোগ করুন',
    staffAccessTitle: 'অ্যাডমিন, মডারেটর ও শ্রেণি শিক্ষক ব্যবস্থাপনা',
    staffAccessDesc: 'কাউকে অ্যাডমিন, কাউকে মডারেটর অথবা নির্দিষ্ট শ্রেণির দায়িত্ব দিয়ে শিক্ষক হিসেবে যুক্ত করুন। শিক্ষকরা কেবল নির্ধারিত শ্রেণি এডিট করতে পারবেন।',
    setupWorkspace: 'মাদ্রাসার অফিস ওয়ার্কস্পেস প্রস্তুত হচ্ছে...',
  },
  en: {
    appTagline: 'Complete Alia Madrasa Management — Routine, Holidays, Fees, Admissions & Results',
    navOverview: 'Madrasa Dashboard',
    navRoutine: 'Routine & Teachers',
    navHolidays: 'Holidays & Notices',
    navDailyLog: 'Daily Log (Date)',
    navClasses: 'Classes & Rolls',
    navStudents: 'Students & Rolls',
    navMissing: 'Missing Docs',
    navFees: 'Tuition & Exam Fees',
    navResults: 'Annual Exam 2026',
    navSettings: 'Settings & Roles',
    newAdmission: 'Admissions',
    printReport: 'Print Report',
    exportCsv: 'Export CSV',
    signOut: 'Sign Out',
    signInTitle: 'An-Nahda Global Model Madrasa',
    signInSubtitle: 'Total students, sequential roll numbering, 24h Gregorian & Hijri daily register, and 2026 BMEB exam results',
    signInBtn: 'Sign in with Google',
    signInHelp: 'Sign in as Admin, Moderator, or Class Teacher from any mobile or computer.',
    totalStudents: 'Total Students',
    newAdmissionVsTarget: 'New Admissions',
    docsComplete: 'Docs Complete',
    docsIncomplete: 'New Docs Pending',
    quickAnswerTitle: 'Instant Office Q&A Briefing',
    quickAnswerSubtitle: 'Answer management questions in seconds without digging through paper registers',
    qWhichClass: 'Filter by Class',
    qWhichDoc: 'Who has not submitted?',
    allClasses: 'All Classes (Play–10)',
    anyMissingDoc: 'Any Missing Document',
    searchPlaceholder: 'Search by name, roll, parents, birth reg, or phone...',
    statusAll: 'All',
    statusComplete: 'Complete',
    statusIncomplete: 'Incomplete',
    colAdmissionNo: 'Roll / Adm. No',
    colStudent: 'Student Name',
    colClass: 'Class & Section',
    colGuardian: 'Guardian, Relation & Address',
    colDocsProgress: 'Doc Progress',
    colMissingList: 'Missing Documents',
    colActions: 'Actions',
    completeLabel: 'Complete',
    partialLabel: 'Partial',
    pendingLabel: 'Pending',
    copyReminder: 'Copy Notice',
    copied: 'Copied',
    edit: 'Edit',
    delete: 'Delete',
    save: 'Save Record',
    cancel: 'Cancel',
    noStudentsTitle: 'No student records found',
    noStudentsDesc: 'Click "New Admission" above or add continuing students with complete records.',
    allClearTitle: 'All clear! No missing documents match this filter',
    allClearDesc: 'Every newly admitted student has submitted the required documents.',
    admissionTarget: 'Admission Target',
    previousStudents: 'Previous Students',
    newAdmitted: 'New Admitted',
    classRoll: 'Class Roll',
    nextRollLabel: 'Next New Roll',
    incompleteCount: 'Docs Pending',
    addNewDoc: 'Add New Document Type',
    addNewClass: 'Add Custom Class',
    staffAccessTitle: 'Admin, Moderator & Class Teacher Access',
    staffAccessDesc: 'Assign Admin, Moderator, or Teacher roles with specific assigned classes.',
    setupWorkspace: 'Preparing your madrasa workspace...',
  },
} as const;

export const WEEKDAY_OPTIONS: Array<{
  key: WeekdayKey;
  bn: string;
  en: string;
  arBn: string;
  isWeekend?: boolean;
}> = [
  { key: 'sat', bn: 'শনিবার', en: 'Saturday', arBn: 'ইয়াওমুস সাবত' },
  { key: 'sun', bn: 'রবিবার', en: 'Sunday', arBn: 'ইয়াওমুল আহাদ' },
  { key: 'mon', bn: 'সোমবার', en: 'Monday', arBn: 'ইয়াওমুল ইছনাইন' },
  { key: 'tue', bn: 'মঙ্গলবার', en: 'Tuesday', arBn: 'ইয়াওমুছ ছুলাছা' },
  { key: 'wed', bn: 'বুধবার', en: 'Wednesday', arBn: 'ইয়াওমুল আরবিআ' },
  { key: 'thu', bn: 'বৃহস্পতিবার', en: 'Thursday', arBn: 'ইয়াওমুল খামীস' },
  { key: 'fri', bn: 'শুক্রবার (সাপ্তাহিক ছুটি)', en: 'Friday (Weekend)', arBn: 'ইয়াওমুল জুমুআ', isWeekend: true },
];

export function getTodayWeekdayKey(date: Date = new Date()): WeekdayKey {
  const day = date.getDay(); // 0=Sun .. 6=Sat
  const map: WeekdayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[day] ?? 'sat';
}

export const HOLIDAY_CATEGORY_LABELS: Record<HolidayCategory, { bn: string; en: string }> = {
  govt: { bn: 'সরকারি ছুটি', en: 'Govt Holiday' },
  islamic: { bn: 'ইসলামী / ধর্মীয় ছুটি', en: 'Islamic Holiday' },
  madrasa: { bn: 'মাদ্রাসা ছুটি', en: 'Madrasa Holiday' },
  exam: { bn: 'পরীক্ষা বিরতি', en: 'Exam Break' },
};

export const NOTICE_AUDIENCE_LABELS: Record<NoticeAudience, { bn: string; en: string }> = {
  all: { bn: 'সবার জন্য', en: 'Everyone' },
  teachers: { bn: 'শিক্ষক ও স্টাফ', en: 'Teachers & Staff' },
  guardians: { bn: 'অভিভাবক ও শিক্ষার্থী', en: 'Guardians & Students' },
};

export const DEFAULT_2026_HOLIDAYS: Array<{
  id: string;
  titleBn: string;
  titleEn: string;
  startDate: string;
  endDate: string;
  category: HolidayCategory;
  notes: string;
}> = [
  {
    id: 'hol-2026-shab-e-barat',
    titleBn: 'পবিত্র শবে বরাত',
    titleEn: 'Shab-e-Barat',
    startDate: '2026-02-04',
    endDate: '2026-02-04',
    category: 'islamic',
    notes: 'চাঁদ দেখার ওপর নির্ভরশীল (সরকারি ও মাদ্রাসা ছুটি)',
  },
  {
    id: 'hol-2026-martyrs-day',
    titleBn: 'শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস',
    titleEn: 'Shaheed Day & International Mother Language Day',
    startDate: '2026-02-21',
    endDate: '2026-02-21',
    category: 'govt',
    notes: 'জাতীয় ও সরকারি ছুটি',
  },
  {
    id: 'hol-2026-eid-ul-fitr',
    titleBn: 'পবিত্র রমজান ও ঈদুল ফিতর ছুটি',
    titleEn: 'Ramadan & Eid-ul-Fitr Vacation',
    startDate: '2026-03-17',
    endDate: '2026-03-26',
    category: 'islamic',
    notes: 'শবে কদর, জুমাতুল বিদা ও ঈদুল ফিতর উপলক্ষে ছুটি',
  },
  {
    id: 'hol-2026-independence',
    titleBn: 'স্বাধীনতা ও জাতীয় দিবস',
    titleEn: 'Independence & National Day',
    startDate: '2026-03-26',
    endDate: '2026-03-26',
    category: 'govt',
    notes: 'জাতীয় দিবস (সরকারি ছুটি)',
  },
  {
    id: 'hol-2026-nababorsho',
    titleBn: 'বাংলা নববর্ষ (পহেলা বৈশাখ)',
    titleEn: 'Bengali New Year (Pahela Baishakh)',
    startDate: '2026-04-14',
    endDate: '2026-04-14',
    category: 'govt',
    notes: 'সরকারি সাধারণ ছুটি',
  },
  {
    id: 'hol-2026-may-day',
    titleBn: 'মহান মে দিবস',
    titleEn: 'May Day',
    startDate: '2026-05-01',
    endDate: '2026-05-01',
    category: 'govt',
    notes: 'সরকারি সাধারণ ছুটি',
  },
  {
    id: 'hol-2026-eid-ul-adha',
    titleBn: 'পবিত্র ঈদুল আযহা ও গ্রীষ্মকালীন ছুটি',
    titleEn: 'Eid-ul-Adha & Summer Vacation',
    startDate: '2026-05-24',
    endDate: '2026-06-02',
    category: 'islamic',
    notes: 'চাঁদ দেখার ওপর নির্ভরশীল (আরাফা ও ঈদুল আযহা)',
  },
  {
    id: 'hol-2026-ashura',
    titleBn: 'পবিত্র আশুরা (১০ মহররম)',
    titleEn: 'Holy Ashura (10 Muharram)',
    startDate: '2026-06-26',
    endDate: '2026-06-26',
    category: 'islamic',
    notes: 'চাঁদ দেখার ওপর নির্ভরশীল',
  },
  {
    id: 'hol-2026-eid-milad',
    titleBn: 'পবিত্র ঈদে মিলাদুন্নবী (সা.)',
    titleEn: 'Eid-e-Milad-un-Nabi (PBUH)',
    startDate: '2026-08-26',
    endDate: '2026-08-26',
    category: 'islamic',
    notes: '১২ রবিউল আউয়াল (চাঁদ দেখার ওপর নির্ভরশীল)',
  },
  {
    id: 'hol-2026-victory-day',
    titleBn: 'মহান বিজয় দিবস',
    titleEn: 'Victory Day',
    startDate: '2026-12-16',
    endDate: '2026-12-16',
    category: 'govt',
    notes: 'জাতীয় ও সরকারি ছুটি',
  },
];

export const DEFAULT_ALIA_ROUTINE_TEMPLATE: Array<{
  dayOfWeek: WeekdayKey;
  periodOrder: number;
  startTime: string;
  endTime: string;
  subjectBn: string;
  subjectEn: string;
  teacherName: string;
  room: string;
}> = [
  // Saturday
  { dayOfWeek: 'sat', periodOrder: 1, startTime: '08:30', endTime: '09:15', subjectBn: 'কুরআন মাজিদ ও তাজভিদ', subjectEn: 'Quran & Tajweed', teacherName: 'মাওলানা আবুল কালাম', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'sat', periodOrder: 2, startTime: '09:15', endTime: '10:00', subjectBn: 'আরবি ১ম ও ২য় পত্র', subjectEn: 'Arabic', teacherName: 'মুফতি রাশেদুল ইসলাম', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'sat', periodOrder: 3, startTime: '10:00', endTime: '10:45', subjectBn: 'বাংলা', subjectEn: 'Bangla', teacherName: 'মোঃ সাইফুল ইসলাম', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'sat', periodOrder: 4, startTime: '11:15', endTime: '12:00', subjectBn: 'গণিত', subjectEn: 'Mathematics', teacherName: 'মোঃ তানভীর আহমেদ', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'sat', periodOrder: 5, startTime: '12:00', endTime: '12:45', subjectBn: 'ইংরেজি', subjectEn: 'English', teacherName: 'মোঃ নাজমুল হাসান', room: 'কক্ষ-১০১' },
  // Sunday
  { dayOfWeek: 'sun', periodOrder: 1, startTime: '08:30', endTime: '09:15', subjectBn: 'হাদিস ও ফিকহ', subjectEn: 'Hadith & Fiqh', teacherName: 'মুফতি রাশেদুল ইসলাম', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'sun', periodOrder: 2, startTime: '09:15', endTime: '10:00', subjectBn: 'ইংরেজি', subjectEn: 'English', teacherName: 'মোঃ নাজমুল হাসান', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'sun', periodOrder: 3, startTime: '10:00', endTime: '10:45', subjectBn: 'গণিত', subjectEn: 'Mathematics', teacherName: 'মোঃ তানভীর আহমেদ', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'sun', periodOrder: 4, startTime: '11:15', endTime: '12:00', subjectBn: 'বাংলা', subjectEn: 'Bangla', teacherName: 'মোঃ সাইফুল ইসলাম', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'sun', periodOrder: 5, startTime: '12:00', endTime: '12:45', subjectBn: 'সাধারণ বিজ্ঞান / সমাজ', subjectEn: 'General Science', teacherName: 'মোঃ কামরুল হাসান', room: 'কক্ষ-১০১' },
  // Monday
  { dayOfWeek: 'mon', periodOrder: 1, startTime: '08:30', endTime: '09:15', subjectBn: 'কুরআন মাজিদ ও তাজভিদ', subjectEn: 'Quran & Tajweed', teacherName: 'মাওলানা আবুল কালাম', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'mon', periodOrder: 2, startTime: '09:15', endTime: '10:00', subjectBn: 'গণিত', subjectEn: 'Mathematics', teacherName: 'মোঃ তানভীর আহমেদ', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'mon', periodOrder: 3, startTime: '10:00', endTime: '10:45', subjectBn: 'আরবি ব্যাকরণ (নাহু-সরফ)', subjectEn: 'Arabic Grammar', teacherName: 'মুফতি রাশেদুল ইসলাম', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'mon', periodOrder: 4, startTime: '11:15', endTime: '12:00', subjectBn: 'ইংরেজি', subjectEn: 'English', teacherName: 'মোঃ নাজমুল হাসান', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'mon', periodOrder: 5, startTime: '12:00', endTime: '12:45', subjectBn: 'ইসলামের ইতিহাস', subjectEn: 'Islamic History', teacherName: 'মাওলানা মাহমুদুল হক', room: 'কক্ষ-১০১' },
  // Tuesday
  { dayOfWeek: 'tue', periodOrder: 1, startTime: '08:30', endTime: '09:15', subjectBn: 'আকাঈদ ও ফিকহ', subjectEn: 'Aqaid & Fiqh', teacherName: 'মুফতি রাশেদুল ইসলাম', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'tue', periodOrder: 2, startTime: '09:15', endTime: '10:00', subjectBn: 'বাংলা', subjectEn: 'Bangla', teacherName: 'মোঃ সাইফুল ইসলাম', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'tue', periodOrder: 3, startTime: '10:00', endTime: '10:45', subjectBn: 'গণিত', subjectEn: 'Mathematics', teacherName: 'মোঃ তানভীর আহমেদ', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'tue', periodOrder: 4, startTime: '11:15', endTime: '12:00', subjectBn: 'তথ্য ও যোগাযোগ প্রযুক্তি', subjectEn: 'ICT', teacherName: 'মোঃ কামরুল হাসান', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'tue', periodOrder: 5, startTime: '12:00', endTime: '12:45', subjectBn: 'ইংরেজি', subjectEn: 'English', teacherName: 'মোঃ নাজমুল হাসান', room: 'কক্ষ-১০১' },
  // Wednesday
  { dayOfWeek: 'wed', periodOrder: 1, startTime: '08:30', endTime: '09:15', subjectBn: 'কুরআন মাজিদ ও হিফজ', subjectEn: 'Quran & Hifz', teacherName: 'মাওলানা আবুল কালাম', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'wed', periodOrder: 2, startTime: '09:15', endTime: '10:00', subjectBn: 'আরবি কথোপকথন', subjectEn: 'Arabic Conversation', teacherName: 'মুফতি রাশেদুল ইসলাম', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'wed', periodOrder: 3, startTime: '10:00', endTime: '10:45', subjectBn: 'সাধারণ বিজ্ঞান', subjectEn: 'General Science', teacherName: 'মোঃ কামরুল হাসান', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'wed', periodOrder: 4, startTime: '11:15', endTime: '12:00', subjectBn: 'বাংলা', subjectEn: 'Bangla', teacherName: 'মোঃ সাইফুল ইসলাম', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'wed', periodOrder: 5, startTime: '12:00', endTime: '12:45', subjectBn: 'গণিত', subjectEn: 'Mathematics', teacherName: 'মোঃ তানভীর আহমেদ', room: 'কক্ষ-১০১' },
  // Thursday
  { dayOfWeek: 'thu', periodOrder: 1, startTime: '08:30', endTime: '09:15', subjectBn: 'সাপ্তাহিক দোয়া ও তিলাওয়াত', subjectEn: 'Weekly Dua & Recitation', teacherName: 'মাওলানা আবুল কালাম', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'thu', periodOrder: 2, startTime: '09:15', endTime: '10:00', subjectBn: 'ইংরেজি গ্রামার', subjectEn: 'English Grammar', teacherName: 'মোঃ নাজমুল হাসান', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'thu', periodOrder: 3, startTime: '10:00', endTime: '10:45', subjectBn: 'সীরাত ও আদব', subjectEn: 'Seerah & Adab', teacherName: 'মাওলানা মাহমুদুল হক', room: 'কক্ষ-১০১' },
  { dayOfWeek: 'thu', periodOrder: 4, startTime: '11:15', endTime: '12:00', subjectBn: 'সাপ্তাহিক মূল্যায়ন / কুইজ', subjectEn: 'Weekly Assessment', teacherName: 'সকল শ্রেণি শিক্ষক', room: 'কক্ষ-১০১' },
];

