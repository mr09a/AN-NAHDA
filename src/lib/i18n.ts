import { posterFeeRowForClass } from './madrasaInfo';
import { buildGuardianAppGuideBlock } from './v2/appShareGuide';
import type {
  AcademicClass,
  ActivePortalRole,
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
  sessionFee: number;
  developmentFee: number;
  examFee: number;
}> = [
  { id: 'play', nameBn: 'প্লে', nameEn: 'Play', level: 'pre_primary', order: 1, targetSeats: 35, previousCount: 0, monthlyFee: 600, admissionFee: 600, sessionFee: 500, developmentFee: 500, examFee: 300 },
  { id: 'nursery', nameBn: 'নার্সারি', nameEn: 'Nursery', level: 'pre_primary', order: 2, targetSeats: 35, previousCount: 0, monthlyFee: 600, admissionFee: 600, sessionFee: 500, developmentFee: 500, examFee: 300 },
  { id: 'class-1', nameBn: '১ম শ্রেণি (ইবতেদায়ী)', nameEn: 'Class 1 (Ebtedayee)', level: 'ebtedayee', order: 3, targetSeats: 40, previousCount: 0, monthlyFee: 650, admissionFee: 650, sessionFee: 500, developmentFee: 500, examFee: 400 },
  { id: 'class-2', nameBn: '২য় শ্রেণি (ইবতেদায়ী)', nameEn: 'Class 2 (Ebtedayee)', level: 'ebtedayee', order: 4, targetSeats: 40, previousCount: 0, monthlyFee: 650, admissionFee: 650, sessionFee: 500, developmentFee: 500, examFee: 400 },
  { id: 'class-3', nameBn: '৩য় শ্রেণি (ইবতেদায়ী)', nameEn: 'Class 3 (Ebtedayee)', level: 'ebtedayee', order: 5, targetSeats: 40, previousCount: 0, monthlyFee: 700, admissionFee: 700, sessionFee: 500, developmentFee: 500, examFee: 450 },
  { id: 'class-4', nameBn: '৪র্থ শ্রেণি (ইবতেদায়ী)', nameEn: 'Class 4 (Ebtedayee)', level: 'ebtedayee', order: 6, targetSeats: 40, previousCount: 0, monthlyFee: 700, admissionFee: 700, sessionFee: 500, developmentFee: 500, examFee: 450 },
  { id: 'class-5', nameBn: '৫ম শ্রেণি (ইবতেদায়ী)', nameEn: 'Class 5 (Ebtedayee)', level: 'ebtedayee', order: 7, targetSeats: 45, previousCount: 0, monthlyFee: 800, admissionFee: 800, sessionFee: 500, developmentFee: 500, examFee: 500 },
  { id: 'class-6', nameBn: '৬ষ্ঠ শ্রেণি (দাখিল)', nameEn: 'Class 6 (Dakhil)', level: 'dakhil', order: 8, targetSeats: 50, previousCount: 0, monthlyFee: 800, admissionFee: 800, sessionFee: 500, developmentFee: 500, examFee: 600 },
  { id: 'class-7', nameBn: '৭ম শ্রেণি (দাখিল)', nameEn: 'Class 7 (Dakhil)', level: 'dakhil', order: 9, targetSeats: 50, previousCount: 0, monthlyFee: 850, admissionFee: 850, sessionFee: 500, developmentFee: 500, examFee: 600 },
  { id: 'class-8', nameBn: '৮ম শ্রেণি (দাখিল)', nameEn: 'Class 8 (Dakhil)', level: 'dakhil', order: 10, targetSeats: 50, previousCount: 0, monthlyFee: 850, admissionFee: 850, sessionFee: 500, developmentFee: 500, examFee: 650 },
  { id: 'class-9', nameBn: '৯ম শ্রেণি (দাখিল)', nameEn: 'Class 9 (Dakhil)', level: 'dakhil', order: 11, targetSeats: 50, previousCount: 0, monthlyFee: 1000, admissionFee: 1000, sessionFee: 500, developmentFee: 500, examFee: 750 },
  { id: 'class-10', nameBn: '১০ম শ্রেণি (দাখিল)', nameEn: 'Class 10 (Dakhil)', level: 'dakhil', order: 12, targetSeats: 50, previousCount: 0, monthlyFee: 1000, admissionFee: 1000, sessionFee: 500, developmentFee: 500, examFee: 800 },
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
  lang: LangMode,
  options?: { includeAppGuide?: boolean; compactGuide?: boolean }
): string {
  const classLabel = madrasaClass
    ? lang === 'bn'
      ? madrasaClass.nameBn
      : madrasaClass.nameEn
    : student.classId;
  const guideSuffix = options?.includeAppGuide
    ? buildGuardianAppGuideBlock({ lang, compact: options.compactGuide })
    : '';

  if (lang === 'bn') {
    const docList = missingDocs.map((d, i) => `${formatNumber(i + 1, 'bn')}. ${d.nameBn}`).join('\n');
    return `আসসালামু আলাইকুম,\n${madrasaName}-এর অফিস থেকে জানানো যাচ্ছে যে, ${classLabel}-এর শিক্ষার্থী ${student.nameBn} (রোল: ${formatNumber(student.classRoll ?? student.admissionNo, 'bn')})-এর নিচের প্রয়োজনীয় কাগজপত্র এখনো অফিসে জমা হয়নি:\n${docList}\n\nঅনুগ্রহ করে দ্রুত অফিস কক্ষে ডকুমেন্টগুলো জমা দেওয়ার অনুরোধ করা হলো। জাযাকাল্লাহু খাইরান।${guideSuffix}`;
  }

  const docList = missingDocs.map((d, i) => `${i + 1}. ${d.nameEn}`).join('\n');
  return `Assalamu Alaikum,\nThis is from ${madrasaName} Office. For ${student.nameEn || student.nameBn} (Roll: ${student.classRoll ?? student.admissionNo}, ${classLabel}), the following documents are still pending:\n${docList}\n\nPlease submit these documents to the office at your earliest convenience. JazakAllahu Khairan.${guideSuffix}`;
}

export const LEVEL_LABELS: Record<ClassLevel, { bn: string; en: string }> = {
  pre_primary: { bn: 'প্রাক-প্রাথমিক (প্লে–নার্সারি)', en: 'Pre-Primary (Play–Nursery)' },
  ebtedayee: { bn: 'ইবতেদায়ী স্তর (১ম–৫ম)', en: 'Ebtedayee (Class 1–5)' },
  dakhil: { bn: 'দাখিল স্তর (৬ষ্ঠ–১০ম)', en: 'Dakhil (Class 6–10)' },
};

export const ROLE_LABELS: Record<StaffRole, { bn: string; en: string }> = {
  admin: { bn: 'অ্যাডমিন', en: 'Admin' },
  head_teacher: { bn: 'প্রধান শিক্ষক', en: 'Head Teacher' },
  moderator: { bn: 'অর্থনৈতিক ব্যবস্থাপক', en: 'Accountant' },
  class_teacher: { bn: 'শ্রেণী শিক্ষক', en: 'Class Teacher' },
  teacher: { bn: 'বিষয় শিক্ষক', en: 'Subject Teacher' },
};

export function getClassFeeRates(cls: AcademicClass | undefined): {
  monthlyFee: number;
  admissionFee: number;
  sessionFee: number;
  developmentFee: number;
  examFee: number;
} {
  const fallback = cls
    ? DEFAULT_ALIA_CLASSES.find((d) => d.id === cls.id)
    : undefined;
  const poster = posterFeeRowForClass(cls?.id);
  const levelDefault =
    cls?.level === 'pre_primary'
      ? { monthlyFee: 600, admissionFee: 600, sessionFee: 500, developmentFee: 500, examFee: 300 }
      : cls?.level === 'dakhil'
        ? { monthlyFee: 1000, admissionFee: 1000, sessionFee: 500, developmentFee: 500, examFee: 650 }
        : { monthlyFee: 700, admissionFee: 700, sessionFee: 500, developmentFee: 500, examFee: 450 };

  // Poster rates win over the old seeded defaults. Once an admin saves the
  // structure from the app, sessionFee/developmentFee are written too, and
  // from then on the admin-saved rates are used.
  const adminSaved =
    typeof cls?.sessionFee === 'number' || typeof cls?.developmentFee === 'number';
  const pick = (
    stored: number | undefined,
    posterValue: number | undefined,
    fallbackValue: number | undefined,
    levelValue: number
  ) =>
    adminSaved && typeof stored === 'number'
      ? stored
      : posterValue ?? (typeof stored === 'number' ? stored : fallbackValue ?? levelValue);

  return {
    monthlyFee: pick(cls?.monthlyFee, poster?.monthlyFee, fallback?.monthlyFee, levelDefault.monthlyFee),
    admissionFee: pick(cls?.admissionFee, poster?.admissionFee, fallback?.admissionFee, levelDefault.admissionFee),
    sessionFee: pick(cls?.sessionFee, poster?.sessionFee, fallback?.sessionFee, levelDefault.sessionFee),
    developmentFee: pick(cls?.developmentFee, poster?.developmentFee, fallback?.developmentFee, levelDefault.developmentFee),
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
    appTagline: 'আলিয়া মাদ্রাসা ব্যবস্থাপনা — রুটিন, বেতন, ছুটি, পরীক্ষা ও শিক্ষার্থী',
    navOverview: 'মূল ড্যাশবোর্ড',
    navRoutine: 'ক্লাস রুটিন',
    navHolidays: 'ছুটি ও নোটিশ',
    navDailyLog: 'দৈনিক রেজিস্টার',
    navClasses: 'শ্রেণি ও রোল',
    navStudents: 'শিক্ষার্থী তালিকা',
    navMissing: 'বাকি কাগজপত্র',
    navFees: 'বেতন ও ফি',
    navResults: 'পরীক্ষা ও রেজাল্ট',
    navSettings: 'অফিস সেটিংস',
    newAdmission: 'নতুন শিক্ষার্থী',
    printReport: 'প্রিন্ট করুন',
    exportCsv: 'CSV ডাউনলোড',
    signOut: 'লগআউট',
    signInTitle: 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা',
    signInSubtitle: 'সারা বছরের পাঠদান, বেতন রসিদ, রুটিন, ছুটি এবং বার্ষিক পরীক্ষার ফলাফল ব্যবস্থাপনা',
    signInBtn: 'Google দিয়ে প্রবেশ করুন',
    signInHelp: 'অ্যাডমিন, অ্যাকাউন্ট্যান্ট, শিক্ষক অথবা অভিভাবক হিসেবে আপনার ড্যাশবোর্ডে প্রবেশ করুন।',
    totalStudents: 'মোট শিক্ষার্থী',
    newAdmissionVsTarget: 'চলতি সেশনে ভর্তি',
    docsComplete: 'কাগজপত্র সম্পূর্ণ',
    docsIncomplete: 'কাগজপত্র বাকি',
    quickAnswerTitle: 'তাৎক্ষণিক অনুসন্ধান',
    quickAnswerSubtitle: 'যেকোনো শ্রেণি বা শিক্ষার্থীর তথ্য এক নজরে যাচাই করুন',
    qWhichClass: 'কোন শ্রেণি?',
    qWhichDoc: 'কোন কাগজ বাকি?',
    allClasses: 'সকল শ্রেণি (প্লে–১০ম)',
    anyMissingDoc: 'সব কাগজপত্র',
    searchPlaceholder: 'নাম, রোল, পিতা-মাতা বা মোবাইল লিখুন...',
    statusAll: 'সকল',
    statusComplete: 'সম্পূর্ণ জমা',
    statusIncomplete: 'কাগজ বাকি',
    colAdmissionNo: 'রোল / ভর্তি নং',
    colStudent: 'শিক্ষার্থীর নাম',
    colClass: 'শ্রেণি ও শাখা',
    colGuardian: 'অভিভাবক ও ঠিকানা',
    colDocsProgress: 'কাগজপত্রের অবস্থা',
    colMissingList: 'অবশিষ্ট কাগজপত্র',
    colActions: 'কার্যক্রম',
    completeLabel: 'সম্পূর্ণ',
    partialLabel: 'আংশিক জমা',
    pendingLabel: 'জমা বাকি',
    copyReminder: 'বার্তা কপি',
    copied: 'কপি হয়েছে',
    edit: 'সম্পাদনা',
    delete: 'মুছুন',
    save: 'সংরক্ষণ করুন',
    cancel: 'বাতিল',
    noStudentsTitle: 'কোনো শিক্ষার্থীর তথ্য পাওয়া যায়নি',
    noStudentsDesc: 'নতুন শিক্ষার্থী যুক্ত করতে "নতুন শিক্ষার্থী" বোতামে চাপ দিন।',
    allClearTitle: 'আলহামদুলিল্লাহ! এই তালিকায় কোনো কাগজ বাকি নেই',
    allClearDesc: 'সংশ্লিষ্ট সকল শিক্ষার্থীর প্রয়োজনীয় কাগজপত্র অফিসে জমা হয়েছে।',
    admissionTarget: 'আসন সংখ্যা',
    previousStudents: 'নিয়মিত শিক্ষার্থী',
    newAdmitted: 'নতুন ভর্তি',
    classRoll: 'শ্রেণি রোল',
    nextRollLabel: 'পরবর্তী রোল',
    incompleteCount: 'কাগজ বাকি',
    addNewDoc: 'নতুন ডকুমেন্ট যোগ করুন',
    addNewClass: 'নতুন শ্রেণি যোগ করুন',
    staffAccessTitle: 'ভূমিকা ও দায়িত্ব ব্যবস্থাপনা',
    staffAccessDesc: 'Admin, অর্থনৈতিক ব্যবস্থাপক, শ্রেণী শিক্ষক ও শিক্ষক নির্ধারণ করুন।',
    setupWorkspace: 'মাদ্রাসা পোর্টাল প্রস্তুত হচ্ছে...',
  },
  en: {
    appTagline: 'Alia Madrasa Portal — Routine, Tuition, Holidays, Exams & Students',
    navOverview: 'Dashboard',
    navRoutine: 'Class Routine',
    navHolidays: 'Holidays & Notices',
    navDailyLog: 'Daily Register',
    navClasses: 'Classes & Rolls',
    navStudents: 'Students',
    navMissing: 'Missing Docs',
    navFees: 'Tuition & Fees',
    navResults: 'Exams & Results',
    navSettings: 'Settings',
    newAdmission: 'Add Student',
    printReport: 'Print',
    exportCsv: 'Export CSV',
    signOut: 'Sign Out',
    signInTitle: 'An-Nahda Global Model Madrasa',
    signInSubtitle: 'Year-round academics, monthly tuition receipts, class routine, holidays, and exam results',
    signInBtn: 'Sign in with Google',
    signInHelp: 'Sign in as Admin, Accountant, Teacher, or Guardian to open your tailored dashboard.',
    totalStudents: 'Total Students',
    newAdmissionVsTarget: 'New Admissions',
    docsComplete: 'Docs Complete',
    docsIncomplete: 'Docs Pending',
    quickAnswerTitle: 'Quick Lookup',
    quickAnswerSubtitle: 'Filter and verify student or document records in seconds',
    qWhichClass: 'Filter by Class',
    qWhichDoc: 'Pending Document',
    allClasses: 'All Classes (Play–10)',
    anyMissingDoc: 'Any Pending Document',
    searchPlaceholder: 'Search by name, roll, parents, or phone...',
    statusAll: 'All',
    statusComplete: 'Complete',
    statusIncomplete: 'Pending Docs',
    colAdmissionNo: 'Roll / Adm. No',
    colStudent: 'Student Name',
    colClass: 'Class & Section',
    colGuardian: 'Guardian & Address',
    colDocsProgress: 'Document Status',
    colMissingList: 'Pending Documents',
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
    noStudentsDesc: 'Click "Add Student" above to register a student.',
    allClearTitle: 'All clear! No pending documents match this filter',
    allClearDesc: 'Every student in this filter has submitted all required documents.',
    admissionTarget: 'Seat Capacity',
    previousStudents: 'Continuing',
    newAdmitted: 'New Admitted',
    classRoll: 'Class Roll',
    nextRollLabel: 'Next Roll',
    incompleteCount: 'Docs Pending',
    addNewDoc: 'Add New Document Type',
    addNewClass: 'Add Custom Class',
    staffAccessTitle: 'Roles & Responsibilities',
    staffAccessDesc: 'Configure Admin, Accountant, Class Teacher and Teacher roles.',
    setupWorkspace: 'Opening madrasa portal...',
  },
} as const;

export interface AcademicSeasonPhase {
  key: 'admission' | 'regular_first' | 'mid_year' | 'annual_exam';
  badgeBn: string;
  badgeEn: string;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
  primaryAction: 'students' | 'fees' | 'results' | 'routine';
}

export function getAcademicSeasonPhase(date: Date = new Date()): AcademicSeasonPhase {
  const m = date.getMonth(); // 0 = Jan ... 11 = Dec
  if (m === 0 || m === 1) {
    return {
      key: 'admission',
      badgeBn: 'ভর্তি ও শিক্ষাবর্ষ সূচনা (জানুয়ারি–ফেব্রুয়ারি)',
      badgeEn: 'Admission & Session Start (Jan–Feb)',
      titleBn: 'নতুন সেশন ভর্তি ও শ্রেণি বিন্যাস',
      titleEn: 'New Session Enrollment & Class Setup',
      subtitleBn: 'নতুন ও নিয়মিত শিক্ষার্থীদের রোল নির্ধারণ, ভর্তি ফি ও ক্লাস রুটিন হালনাগাদ রাখুন।',
      subtitleEn: 'Manage new admissions, class rolls, session fees, and class routines.',
      primaryAction: 'students',
    };
  }
  if (m >= 2 && m <= 5) {
    return {
      key: 'regular_first',
      badgeBn: 'নিয়মিত পাঠদান ও ১ম অর্ধ-বার্ষিক পর্ব',
      badgeEn: 'Regular Classes & Monthly Tuition',
      titleBn: 'নিয়মিত ক্লাস, মাসিক বেতন ও কাগজপত্র যাচাই',
      titleEn: 'Daily Academics, Monthly Tuition & Document Check',
      subtitleBn: 'প্রতিদিনের ক্লাস রুটিন, মাসিক বেতন আদায় ও বাকি কাগজপত্র সংগ্রহ তদারকি করুন।',
      subtitleEn: 'Track daily schedules, monthly tuition collection, and document follow-ups.',
      primaryAction: 'fees',
    };
  }
  if (m >= 6 && m <= 9) {
    return {
      key: 'mid_year',
      badgeBn: 'মধ্য-বার্ষিক পাঠদান ও মূল্যায়ন পর্ব',
      badgeEn: 'Mid-Year Academic & Fee Cycle',
      titleBn: 'পাঠদান, মাসিক বেতন ও পরীক্ষা প্রস্তুতি',
      titleEn: 'Classroom Progress, Tuition & Exam Prep',
      subtitleBn: 'রুটিন অনুযায়ী নিয়মিত ক্লাস, মাসিক বেতন হিসাব ও সাময়িক পরীক্ষার প্রস্তুতি দেখুন।',
      subtitleEn: 'Monitor routine execution, monthly fees, and term assessments.',
      primaryAction: 'fees',
    };
  }
  return {
    key: 'annual_exam',
    badgeBn: 'বার্ষিক পরীক্ষা, ফলাফল ও প্রোমোশন পর্ব',
    badgeEn: 'Annual Exams, Results & Promotion',
    titleBn: 'বার্ষিক পরীক্ষা, নম্বর এন্ট্রি ও পরবর্তী শ্রেণি প্রস্তুতি',
    titleEn: 'Annual Exams, Marks Tabulation & Class Promotion',
    subtitleBn: 'বিষয়ভিত্তিক নম্বর এন্ট্রি, মার্কশিট, পরীক্ষা ফি সমন্বয় ও বার্ষিক প্রোমোশন সম্পন্ন করুন।',
    subtitleEn: 'Complete subject marks entry, exam fees, marksheets, and year-end promotions.',
    primaryAction: 'results',
  };
}

export function getPortalRoleMeta(
  role: ActivePortalRole,
  lang: LangMode
): { label: string; shortLabel: string; description: string } {
  switch (role) {
    case 'admin':
      return lang === 'bn'
        ? {
            label: 'অ্যাডমিন প্যানেল',
            shortLabel: 'অ্যাডমিন',
            description: 'মাদ্রাসার সার্বিক একাডেমিক, আর্থিক ও সিস্টেম নিয়ন্ত্রণ',
          }
        : {
            label: 'Admin Command',
            shortLabel: 'Admin',
            description: 'Full academic, financial, and staff system control',
          };
    case 'head_teacher':
      return lang === 'bn'
        ? {
            label: 'প্রধান শিক্ষক প্যানেল',
            shortLabel: 'প্রধান শিক্ষক',
            description: 'সকল শ্রেণির ফলাফল তদারকি, পরীক্ষা সূচি, রুটিন, শিক্ষার্থী ও নথি ঘাটতি ব্যবস্থাপনা',
          }
        : {
            label: 'Head Teacher Desk',
            shortLabel: 'Head Teacher',
            description: 'Academic supervision across all classes, results, schedules, routine, and documents',
          };
    case 'moderator':
      return lang === 'bn'
        ? {
            label: 'অর্থনৈতিক ব্যবস্থাপক (অ্যাকাউন্ট্যান্ট)',
            shortLabel: 'অ্যাকাউন্ট্যান্ট',
            description: 'সমস্ত হিসাব-নিকাশ: ফি আদায়, বকেয়া, আয়-ব্যয়, রসিদ ও মাসিক রিপোর্ট',
          }
        : {
            label: 'Accountant Desk',
            shortLabel: 'Accountant',
            description: 'All accounts: fee collection, dues, income-expense, receipts, monthly report',
          };
    case 'class_teacher':
      return lang === 'bn'
        ? {
            label: 'শ্রেণী শিক্ষক প্যানেল',
            shortLabel: 'শ্রেণী শিক্ষক',
            description: 'নিজের শ্রেণির শিক্ষার্থী ও বার্তা, সবার রুটিন, রেজাল্ট যাচাই করে প্রকাশ',
          }
        : {
            label: 'Class Teacher Desk',
            shortLabel: 'Class Teacher',
            description: 'Homeroom roster, docs, tuition overview, and exam marks',
          };
    case 'subject_teacher':
      return lang === 'bn'
        ? {
            label: 'বিষয় শিক্ষক প্যানেল',
            shortLabel: 'বিষয় শিক্ষক',
            description: 'সবার রুটিন ও শ্রেণি দেখা, নিজের বিষয়ের নম্বর দেওয়া',
          }
        : {
            label: 'Subject Teacher Portal',
            shortLabel: 'Subject Teacher',
            description: 'Teaching schedule, exam marks entry, and notices',
          };
    case 'guardian':
      return lang === 'bn'
        ? {
            label: 'অভিভাবক পোর্টাল',
            shortLabel: 'অভিভাবক',
            description: 'সন্তানের পড়াশোনা, ক্লাস রুটিন, বেতন রসিদ ও পরীক্ষার ফলাফল',
          }
        : {
            label: 'Guardian Portal',
            shortLabel: 'Guardian',
            description: 'Child profile, class routine, fee receipts, and exam results',
          };
    default:
      return lang === 'bn'
        ? {
            label: 'সাধারণ ব্যবহারকারী',
            shortLabel: 'সাধারণ',
            description: 'মাদ্রাসার ছুটির ক্যালেন্ডার, রুটিন ও সরকারি ঘোষণা দেখুন',
          }
        : {
            label: 'Public Information',
            shortLabel: 'Viewer',
            description: 'View official holidays, notices, and madrasa routine',
          };
  }
}

export function normalizePhoneDigits(phone: string): string {
  const digits = toLatinDigits(phone || '').replace(/\D/g, '');
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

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

export const DEFAULT_2027_HOLIDAYS: Array<{
  id: string;
  titleBn: string;
  titleEn: string;
  startDate: string;
  endDate: string;
  category: HolidayCategory;
  notes: string;
}> = [
  {
    id: 'hol-2027-shab-e-barat',
    titleBn: 'পবিত্র শবে বরাত',
    titleEn: 'Shab-e-Barat',
    startDate: '2027-01-24',
    endDate: '2027-01-24',
    category: 'islamic',
    notes: 'চাঁদ দেখার ওপর নির্ভরশীল (সরকারি ও মাদ্রাসা ছুটি)',
  },
  {
    id: 'hol-2027-martyrs-day',
    titleBn: 'শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস',
    titleEn: 'Shaheed Day & International Mother Language Day',
    startDate: '2027-02-21',
    endDate: '2027-02-21',
    category: 'govt',
    notes: 'জাতীয় ও সরকারি ছুটি',
  },
  {
    id: 'hol-2027-shab-e-qadr',
    titleBn: 'পবিত্র শবে কদর',
    titleEn: 'Shab-e-Qadr (Laylat al-Qadr)',
    startDate: '2027-03-07',
    endDate: '2027-03-07',
    category: 'islamic',
    notes: 'চাঁদ দেখার ওপর নির্ভরশীল (২৭ রমজান)',
  },
  {
    id: 'hol-2027-eid-ul-fitr',
    titleBn: 'পবিত্র ঈদুল ফিতর ছুটি',
    titleEn: 'Eid-ul-Fitr Vacation',
    startDate: '2027-03-08',
    endDate: '2027-03-12',
    category: 'islamic',
    notes: 'চাঁদ দেখার ওপর নির্ভরশীল (রমজান/মাদ্রাসার বাড়তি ছুটি সম্পাদনা করা যাবে)',
  },
  {
    id: 'hol-2027-independence',
    titleBn: 'স্বাধীনতা ও জাতীয় দিবস',
    titleEn: 'Independence & National Day',
    startDate: '2027-03-26',
    endDate: '2027-03-26',
    category: 'govt',
    notes: 'জাতীয় দিবস (সরকারি ছুটি)',
  },
  {
    id: 'hol-2027-nababorsho',
    titleBn: 'বাংলা নববর্ষ (পহেলা বৈশাখ)',
    titleEn: 'Bengali New Year (Pahela Baishakh)',
    startDate: '2027-04-14',
    endDate: '2027-04-14',
    category: 'govt',
    notes: 'সরকারি সাধারণ ছুটি',
  },
  {
    id: 'hol-2027-may-day',
    titleBn: 'মহান মে দিবস',
    titleEn: 'May Day',
    startDate: '2027-05-01',
    endDate: '2027-05-01',
    category: 'govt',
    notes: 'সরকারি সাধারণ ছুটি',
  },
  {
    id: 'hol-2027-eid-ul-adha',
    titleBn: 'পবিত্র ঈদুল আযহা ছুটি',
    titleEn: 'Eid-ul-Adha Vacation',
    startDate: '2027-05-15',
    endDate: '2027-05-20',
    category: 'islamic',
    notes: 'চাঁদ দেখার ওপর নির্ভরশীল (আরাফা ও ঈদুল আযহা)',
  },
  {
    id: 'hol-2027-ashura',
    titleBn: 'পবিত্র আশুরা (১০ মহররম)',
    titleEn: 'Holy Ashura (10 Muharram)',
    startDate: '2027-06-16',
    endDate: '2027-06-16',
    category: 'islamic',
    notes: 'চাঁদ দেখার ওপর নির্ভরশীল',
  },
  {
    id: 'hol-2027-eid-milad',
    titleBn: 'পবিত্র ঈদে মিলাদুন্নবী (সা.)',
    titleEn: 'Eid-e-Milad-un-Nabi (PBUH)',
    startDate: '2027-08-15',
    endDate: '2027-08-15',
    category: 'islamic',
    notes: '১২ রবিউল আউয়াল (চাঁদ দেখার ওপর নির্ভরশীল)',
  },
  {
    id: 'hol-2027-victory-day',
    titleBn: 'মহান বিজয় দিবস',
    titleEn: 'Victory Day',
    startDate: '2027-12-16',
    endDate: '2027-12-16',
    category: 'govt',
    notes: 'জাতীয় ও সরকারি ছুটি',
  },
];

// Madrasa day (user rule): classes 09:00-13:00, tiffin 13:00-14:00,
// classes 14:00-16:00. Morning five 45-min periods end 12:45.
export const STANDARD_ROUTINE_TIME_SLOTS: Record<number, [string, string]> = {
  1: ['09:00', '09:45'],
  2: ['09:45', '10:30'],
  3: ['10:30', '11:15'],
  4: ['11:15', '12:00'],
  5: ['12:00', '12:45'],
  6: ['14:00', '14:45'],
  7: ['14:45', '15:30'],
  8: ['15:30', '16:00'],
};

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
  { dayOfWeek: 'sat', periodOrder: 1, startTime: '09:00', endTime: '09:45', subjectBn: 'কুরআন মাজিদ ও তাজবিদ', subjectEn: 'Quran & Tajvid', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sat', periodOrder: 2, startTime: '09:45', endTime: '10:30', subjectBn: 'আরবি ১ম পত্র', subjectEn: 'Arabic 1st Paper', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sat', periodOrder: 3, startTime: '10:30', endTime: '11:15', subjectBn: 'বাংলা', subjectEn: 'Bangla', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sat', periodOrder: 4, startTime: '11:15', endTime: '12:00', subjectBn: 'গণিত', subjectEn: 'Mathematics', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sat', periodOrder: 5, startTime: '12:00', endTime: '12:45', subjectBn: 'ইংরেজি', subjectEn: 'English', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sat', periodOrder: 6, startTime: '14:00', endTime: '14:45', subjectBn: 'বিজ্ঞান', subjectEn: 'Science', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sat', periodOrder: 7, startTime: '14:45', endTime: '15:30', subjectBn: 'বাংলাদেশ ও বিশ্বপরিচয়', subjectEn: 'Bangladesh & Global Studies', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sat', periodOrder: 8, startTime: '15:30', endTime: '16:00', subjectBn: 'পুনরাবৃত্তি ও অনুশীলন', subjectEn: 'Revision & Practice', teacherName: 'নির্ধারিত নয়', room: '' },
  // Sunday
  { dayOfWeek: 'sun', periodOrder: 1, startTime: '09:00', endTime: '09:45', subjectBn: 'আকাইদ ও ফিকহ', subjectEn: 'Aqaid & Fiqh', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sun', periodOrder: 2, startTime: '09:45', endTime: '10:30', subjectBn: 'ইংরেজি', subjectEn: 'English', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sun', periodOrder: 3, startTime: '10:30', endTime: '11:15', subjectBn: 'গণিত', subjectEn: 'Mathematics', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sun', periodOrder: 4, startTime: '11:15', endTime: '12:00', subjectBn: 'বাংলা', subjectEn: 'Bangla', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sun', periodOrder: 5, startTime: '12:00', endTime: '12:45', subjectBn: 'বিজ্ঞান', subjectEn: 'Science', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sun', periodOrder: 6, startTime: '14:00', endTime: '14:45', subjectBn: 'কুরআন ও তাজবিদ চর্চা', subjectEn: 'Quran Practice', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sun', periodOrder: 7, startTime: '14:45', endTime: '15:30', subjectBn: 'আরবি ২য় পত্র', subjectEn: 'Arabic 2nd Paper', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'sun', periodOrder: 8, startTime: '15:30', endTime: '16:00', subjectBn: 'পুনরাবৃত্তি ও অনুশীলন', subjectEn: 'Revision & Practice', teacherName: 'নির্ধারিত নয়', room: '' },
  // Monday
  { dayOfWeek: 'mon', periodOrder: 1, startTime: '09:00', endTime: '09:45', subjectBn: 'কুরআন মাজিদ ও তাজবিদ', subjectEn: 'Quran & Tajvid', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'mon', periodOrder: 2, startTime: '09:45', endTime: '10:30', subjectBn: 'গণিত', subjectEn: 'Mathematics', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'mon', periodOrder: 3, startTime: '10:30', endTime: '11:15', subjectBn: 'আরবি ২য় পত্র', subjectEn: 'Arabic 2nd Paper', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'mon', periodOrder: 4, startTime: '11:15', endTime: '12:00', subjectBn: 'ইংরেজি', subjectEn: 'English', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'mon', periodOrder: 5, startTime: '12:00', endTime: '12:45', subjectBn: 'বাংলাদেশ ও বিশ্বপরিচয়', subjectEn: 'Bangladesh & Global Studies', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'mon', periodOrder: 6, startTime: '14:00', endTime: '14:45', subjectBn: 'বাংলা ২য় পত্র', subjectEn: 'Bangla 2nd Paper', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'mon', periodOrder: 7, startTime: '14:45', endTime: '15:30', subjectBn: 'তথ্য ও যোগাযোগ প্রযুক্তি (আইসিটি)', subjectEn: 'ICT', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'mon', periodOrder: 8, startTime: '15:30', endTime: '16:00', subjectBn: 'পুনরাবৃত্তি ও অনুশীলন', subjectEn: 'Revision & Practice', teacherName: 'নির্ধারিত নয়', room: '' },
  // Tuesday
  { dayOfWeek: 'tue', periodOrder: 1, startTime: '09:00', endTime: '09:45', subjectBn: 'আকাইদ ও ফিকহ', subjectEn: 'Aqaid & Fiqh', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'tue', periodOrder: 2, startTime: '09:45', endTime: '10:30', subjectBn: 'বাংলা', subjectEn: 'Bangla', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'tue', periodOrder: 3, startTime: '10:30', endTime: '11:15', subjectBn: 'গণিত', subjectEn: 'Mathematics', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'tue', periodOrder: 4, startTime: '11:15', endTime: '12:00', subjectBn: 'তথ্য ও যোগাযোগ প্রযুক্তি (আইসিটি)', subjectEn: 'ICT', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'tue', periodOrder: 5, startTime: '12:00', endTime: '12:45', subjectBn: 'ইংরেজি', subjectEn: 'English', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'tue', periodOrder: 6, startTime: '14:00', endTime: '14:45', subjectBn: 'কুরআন ও তাজবিদ', subjectEn: 'Quran & Tajvid', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'tue', periodOrder: 7, startTime: '14:45', endTime: '15:30', subjectBn: 'আরবি ১ম পত্র', subjectEn: 'Arabic 1st Paper', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'tue', periodOrder: 8, startTime: '15:30', endTime: '16:00', subjectBn: 'পুনরাবৃত্তি ও অনুশীলন', subjectEn: 'Revision & Practice', teacherName: 'নির্ধারিত নয়', room: '' },
  // Wednesday
  { dayOfWeek: 'wed', periodOrder: 1, startTime: '09:00', endTime: '09:45', subjectBn: 'কুরআন মাজিদ ও তাজবিদ', subjectEn: 'Quran Majid & Tajvid', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'wed', periodOrder: 2, startTime: '09:45', endTime: '10:30', subjectBn: 'আরবি ১ম পত্র', subjectEn: 'Arabic 1st Paper', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'wed', periodOrder: 3, startTime: '10:30', endTime: '11:15', subjectBn: 'বিজ্ঞান', subjectEn: 'Science', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'wed', periodOrder: 4, startTime: '11:15', endTime: '12:00', subjectBn: 'বাংলা', subjectEn: 'Bangla', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'wed', periodOrder: 5, startTime: '12:00', endTime: '12:45', subjectBn: 'গণিত', subjectEn: 'Mathematics', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'wed', periodOrder: 6, startTime: '14:00', endTime: '14:45', subjectBn: 'ইংরেজি ২য় পত্র', subjectEn: 'English 2nd Paper', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'wed', periodOrder: 7, startTime: '14:45', endTime: '15:30', subjectBn: 'আকাইদ ও ফিকহ', subjectEn: 'Aqaid & Fiqh', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'wed', periodOrder: 8, startTime: '15:30', endTime: '16:00', subjectBn: 'পুনরাবৃত্তি ও অনুশীলন', subjectEn: 'Revision & Practice', teacherName: 'নির্ধারিত নয়', room: '' },
  // Thursday
  { dayOfWeek: 'thu', periodOrder: 1, startTime: '09:00', endTime: '09:45', subjectBn: 'সাপ্তাহিক দোয়া ও তিলাওয়াত', subjectEn: 'Weekly Dua & Recitation', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'thu', periodOrder: 2, startTime: '09:45', endTime: '10:30', subjectBn: 'ইংরেজি', subjectEn: 'English', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'thu', periodOrder: 3, startTime: '10:30', endTime: '11:15', subjectBn: 'হাতের লেখা ও অনুশীলন', subjectEn: 'Handwriting & Practice', teacherName: 'নির্ধারিত নয়', room: '' },
  { dayOfWeek: 'thu', periodOrder: 4, startTime: '11:15', endTime: '12:00', subjectBn: 'সাপ্তাহিক মূল্যায়ন / কুইজ', subjectEn: 'Weekly Assessment', teacherName: 'নির্ধারিত নয়', room: '' },
];

// ---------- Amount in Words (Bengali & English) for Money Receipts ----------

const BN_NUMBERS_0_99: string[] = [
  'শূন্য', 'এক', 'দুই', 'তিন', 'চার', 'পাঁচ', 'ছয়', 'সাত', 'আট', 'নয়',
  'দশ', 'এগারো', 'বারো', 'তেরো', 'চৌদ্দ', 'পনেরো', 'ষোলো', 'সতেরো', 'আঠারো', 'উনিশ',
  'বিশ', 'একুশ', 'বাইশ', 'তেইশ', 'চব্বিশ', 'পঁচিশ', 'ছাব্বিশ', 'সাতাশ', 'আটাশ', 'উনত্রিশ',
  'ত্রিশ', 'একত্রিশ', 'বত্রিশ', 'তেত্রিশ', 'চৌত্রিশ', 'পঁয়ত্রিশ', 'ছত্রিশ', 'সাঁইত্রিশ', 'আটত্রিশ', 'উনচল্লিশ',
  'চল্লিশ', 'একচল্লিশ', 'বিয়াল্লিশ', 'তেতাল্লিশ', 'চুয়াল্লিশ', 'পঁয়তাল্লিশ', 'ছেচল্লিশ', 'সাতচল্লিশ', 'আটচল্লিশ', 'উনপঞ্চাশ',
  'পঞ্চাশ', 'একান্ন', 'বায়ান্ন', 'তিপ্পান্ন', 'চুয়ান্ন', 'পঞ্চান্ন', 'ছাপ্পান্ন', 'সাতান্ন', 'আটান্ন', 'উনষাট',
  'ষাট', 'একষট্টি', 'বাষট্টি', 'তেষট্টি', 'চৌষট্টি', 'পঁয়ষট্টি', 'ছেষট্টি', 'সাতষট্টি', 'আটষট্টি', 'উনসত্তর',
  'সত্তর', 'একাত্তর', 'বাহাত্তর', 'তিয়াত্তর', 'চুয়াত্তর', 'পঁচাত্তর', 'ছিয়াত্তর', 'সাতাত্তর', 'আটাত্তর', 'উনআশি',
  'আশি', 'একাশি', 'বিরাশি', 'তিরাশি', 'চুরাশি', 'পঁচাশি', 'ছিয়াশি', 'সাতাশি', 'আটাশি', 'উননব্বই',
  'নব্বই', 'একানব্বই', 'বিরানব্বই', 'তিরানব্বই', 'চুরানব্বই', 'পঁচানব্বই', 'ছিয়ানব্বই', 'সাতানব্বই', 'আটানব্বই', 'নিরানব্বই',
];

export function numberToBengaliWords(amount: number): string {
  const n = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  if (n === 0) return 'শূন্য টাকা মাত্র';

  const parts: string[] = [];
  let rem = n;

  const crore = Math.floor(rem / 10000000);
  if (crore > 0) {
    parts.push(`${crore < 100 ? BN_NUMBERS_0_99[crore] : String(crore)} কোটি`);
    rem %= 10000000;
  }

  const lakh = Math.floor(rem / 100000);
  if (lakh > 0) {
    parts.push(`${BN_NUMBERS_0_99[lakh] || String(lakh)} লক্ষ`);
    rem %= 100000;
  }

  const thousand = Math.floor(rem / 1000);
  if (thousand > 0) {
    parts.push(`${BN_NUMBERS_0_99[thousand] || String(thousand)} হাজার`);
    rem %= 1000;
  }

  const hundred = Math.floor(rem / 100);
  if (hundred > 0) {
    parts.push(`${BN_NUMBERS_0_99[hundred]} শত`);
    rem %= 100;
  }

  if (rem > 0) {
    parts.push(BN_NUMBERS_0_99[rem] || String(rem));
  }

  return `${parts.join(' ')} টাকা মাত্র`;
}

const EN_ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
];
const EN_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function enBelow100(n: number): string {
  if (n < 20) return EN_ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o > 0 ? `${EN_TENS[t]} ${EN_ONES[o]}` : EN_TENS[t];
}

export function numberToEnglishWords(amount: number): string {
  const n = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  if (n === 0) return 'Zero Taka Only';

  const parts: string[] = [];
  let rem = n;

  const crore = Math.floor(rem / 10000000);
  if (crore > 0) {
    parts.push(`${crore < 100 ? enBelow100(crore) : String(crore)} Crore`);
    rem %= 10000000;
  }

  const lakh = Math.floor(rem / 100000);
  if (lakh > 0) {
    parts.push(`${enBelow100(lakh)} Lakh`);
    rem %= 100000;
  }

  const thousand = Math.floor(rem / 1000);
  if (thousand > 0) {
    parts.push(`${enBelow100(thousand)} Thousand`);
    rem %= 1000;
  }

  const hundred = Math.floor(rem / 100);
  if (hundred > 0) {
    parts.push(`${EN_ONES[hundred]} Hundred`);
    rem %= 100;
  }

  if (rem > 0) {
    parts.push(enBelow100(rem));
  }

  return `${parts.join(' ')} Taka Only`;
}

// ---------- Sibling Sub-Linking: first child full fee, others 50% off ----------

export type SiblingMatchReason = 'manual' | 'phone' | 'father' | 'mixed' | 'solo';

export interface SiblingResolution {
  groupId: string;
  isLinked: boolean;
  matchReason: SiblingMatchReason;
  feeFactor: 1 | 0.5;
  effectiveRole: 'full' | 'half';
  fullPayerId: string;
  siblings: StudentAdmission[];
}

export interface SiblingFamilyGroup {
  groupId: string;
  matchReason: SiblingMatchReason;
  label: string;
  members: StudentAdmission[];
  fullPayerId: string;
}

export function normalizePhoneForMatch(raw?: string): string {
  if (!raw) return '';
  const digits = toLatinDigits(raw).replace(/\D/g, '');
  if (digits.length < 10) return '';
  const tail10 = digits.slice(-10);
  if (tail10 === '1700000000' || tail10 === '0000000000') return '';
  return tail10;
}

function stripBdPhonePrefix(digits: string): string {
  if (digits.startsWith('880') && digits.length >= 11) return digits.slice(3);
  if (digits.startsWith('0') && digits.length === 11) return digits.slice(1);
  return digits;
}

export function isPhoneLikeQuery(rawQuery: string): boolean {
  const clean = toLatinDigits(rawQuery || '').trim();
  if (!clean) return false;
  const digits = clean.replace(/\D/g, '');
  return (digits.length >= 4 || clean.startsWith('01') || clean.startsWith('+88')) && /^[\d+\-\s()]+$/.test(clean);
}

export function phoneMatchesQuery(rawPhone: string | undefined, rawQuery: string): boolean {
  if (!rawPhone || !rawQuery) return false;
  const qClean = toLatinDigits(rawQuery).trim().toLowerCase();
  if (!qClean) return false;
  const qDigits = qClean.replace(/\D/g, '');
  if (!qDigits) return false;
  // Require 4+ digits (or explicit BD mobile prefix like 01 / +88) so short roll numbers don't match every phone.
  if (qDigits.length < 4 && !qClean.startsWith('01') && !qClean.startsWith('+88')) return false;

  const pDigits = toLatinDigits(rawPhone).replace(/\D/g, '');
  if (!pDigits) return false;

  if (pDigits.includes(qDigits)) return true;

  const pNorm = stripBdPhonePrefix(pDigits);
  const qNorm = stripBdPhonePrefix(qDigits);
  if (qNorm.length >= 3 && pNorm.includes(qNorm)) return true;
  if (qDigits.length >= 10 && pDigits.length >= 10 && pDigits.slice(-10) === qDigits.slice(-10)) {
    return true;
  }
  return false;
}

export function studentMatchesSearch(
  student: Pick<
    StudentAdmission,
    | 'classRoll'
    | 'admissionNo'
    | 'nameBn'
    | 'nameEn'
    | 'fatherName'
    | 'motherName'
    | 'birthRegNo'
    | 'bloodGroup'
    | 'guardianName'
    | 'guardianRelation'
    | 'guardianPhone'
    | 'guardianPhone2'
    | 'address'
  >,
  rawQuery: string
): boolean {
  const q = toLatinDigits(rawQuery || '').trim().toLowerCase();
  if (!q) return true;

  if (
    phoneMatchesQuery(student.guardianPhone, rawQuery) ||
    phoneMatchesQuery(student.guardianPhone2, rawQuery)
  ) {
    return true;
  }

  const qDigits = q.replace(/\D/g, '');
  if (isPhoneLikeQuery(rawQuery) && qDigits.length >= 4) {
    const admDigits = toLatinDigits(student.admissionNo || '').replace(/\D/g, '');
    const brDigits = toLatinDigits(student.birthRegNo || '').replace(/\D/g, '');
    if (admDigits.includes(qDigits) || brDigits.includes(qDigits)) return true;
  }

  const isShortNumeric = qDigits.length > 0 && qDigits.length < 4 && /^\d+$/.test(q);
  if (isShortNumeric) {
    if (String(student.classRoll ?? '') === qDigits) return true;
    const admLower = toLatinDigits(student.admissionNo || '').toLowerCase();
    if (admLower.includes(q)) return true;
    return false;
  }

  const hay = toLatinDigits(
    [
      student.classRoll ?? '',
      student.admissionNo || '',
      student.nameBn || '',
      student.nameEn || '',
      student.fatherName || '',
      student.motherName || '',
      student.birthRegNo || '',
      student.bloodGroup || '',
      student.guardianName || '',
      student.guardianRelation || '',
      student.address || '',
    ].join(' ')
  ).toLowerCase();

  return hay.includes(q);
}

export function normalizeNameForSiblingMatch(raw?: string): string {
  if (!raw) return '';
  let clean = raw
    .trim()
    .toLowerCase()
    .replace(/[.,:;'"()\-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Strip common honorific prefixes so "মোঃ করিম" and "মো. করিম" match cleanly
  clean = clean.replace(/^(মোঃ|মোঃ|মোহাম্মদ|মুহাম্মদ|মুহাম্মাদ|মো|md|muhammad|mohammad|mr|hajji|haji)\s+/i, '').trim();
  if (clean.length < 3 || clean === 'n/a' || clean === 'na' || clean === '---') return '';
  return clean;
}

export function isActiveStudent(
  student: Pick<StudentAdmission, 'enrollmentStatus'>
): boolean {
  return !student.enrollmentStatus || student.enrollmentStatus === 'active';
}

export function resolveSiblingFeePlan(
  students: StudentAdmission[],
  classes: AcademicClass[]
): {
  byStudentId: Map<string, SiblingResolution>;
  groups: SiblingFamilyGroup[];
} {
  const byStudentId = new Map<string, SiblingResolution>();
  const groups: SiblingFamilyGroup[] = [];
  if (students.length === 0) return { byStudentId, groups };

  const activeStudents: StudentAdmission[] = [];
  for (const stu of students) {
    if (isActiveStudent(stu)) {
      activeStudents.push(stu);
    } else {
      const explicitHalf = stu.siblingFeeRole === 'half';
      byStudentId.set(stu.id, {
        groupId: `solo-${stu.id}`,
        isLinked: false,
        matchReason: 'solo',
        feeFactor: explicitHalf ? 0.5 : 1,
        effectiveRole: explicitHalf ? 'half' : 'full',
        fullPayerId: stu.id,
        siblings: [stu],
      });
    }
  }
  if (activeStudents.length === 0) return { byStudentId, groups };

  const classOrderMap = new Map(classes.map((c) => [c.id, c.order]));

  // Union-Find parent array over active students only
  const parent = activeStudents.map((_, idx) => idx);
  const find = (x: number): number => {
    let root = x;
    while (parent[root] !== root) root = parent[root];
    let cur = x;
    while (cur !== root) {
      const nxt = parent[cur];
      parent[cur] = root;
      cur = nxt;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const manualBuckets = new Map<string, number[]>();
  const phoneBuckets = new Map<string, number[]>();
  const fatherBuckets = new Map<string, number[]>();

  const manualLinkedPairs = new Set<number>();
  const phoneLinkedPairs = new Set<number>();
  const fatherLinkedPairs = new Set<number>();

  activeStudents.forEach((stu, idx) => {
    const gid = (stu.siblingGroupId || '').trim();
    const isOptOutSolo = gid.startsWith('solo-') || gid === 'none';

    if (gid && !isOptOutSolo) {
      const list = manualBuckets.get(gid) || [];
      list.push(idx);
      manualBuckets.set(gid, list);
    }

    if (isOptOutSolo) return;

    const p1 = normalizePhoneForMatch(stu.guardianPhone);
    const p2 = normalizePhoneForMatch(stu.guardianPhone2);
    for (const phoneKey of new Set([p1, p2].filter(Boolean))) {
      const list = phoneBuckets.get(phoneKey) || [];
      list.push(idx);
      phoneBuckets.set(phoneKey, list);
    }

    const fatherKey = normalizeNameForSiblingMatch(
      stu.fatherName || (stu.guardianRelation === 'পিতা' || stu.guardianRelation === 'Father' ? stu.guardianName : '')
    );
    if (fatherKey) {
      const list = fatherBuckets.get(fatherKey) || [];
      list.push(idx);
      fatherBuckets.set(fatherKey, list);
    }
  });

  manualBuckets.forEach((indices) => {
    if (indices.length > 1) {
      indices.forEach((i) => manualLinkedPairs.add(i));
      for (let i = 1; i < indices.length; i += 1) union(indices[0], indices[i]);
    }
  });
  phoneBuckets.forEach((indices) => {
    if (indices.length > 1) {
      indices.forEach((i) => phoneLinkedPairs.add(i));
      for (let i = 1; i < indices.length; i += 1) union(indices[0], indices[i]);
    }
  });
  fatherBuckets.forEach((indices) => {
    if (indices.length > 1) {
      indices.forEach((i) => fatherLinkedPairs.add(i));
      for (let i = 1; i < indices.length; i += 1) union(indices[0], indices[i]);
    }
  });

  const componentMap = new Map<number, number[]>();
  activeStudents.forEach((_, idx) => {
    const root = find(idx);
    const arr = componentMap.get(root) || [];
    arr.push(idx);
    componentMap.set(root, arr);
  });

  componentMap.forEach((memberIndices) => {
    const members = memberIndices
      .map((i) => activeStudents[i])
      .sort((a, b) => {
        const orderA = classOrderMap.get(a.classId) ?? 0;
        const orderB = classOrderMap.get(b.classId) ?? 0;
        if (orderB !== orderA) return orderB - orderA; // Higher class pays full
        const rollA = a.classRoll ?? 9999;
        const rollB = b.classRoll ?? 9999;
        if (rollA !== rollB) return rollA - rollB;
        return a.admissionNo.localeCompare(b.admissionNo);
      });

    if (members.length === 1) {
      const stu = members[0];
      const explicitHalf = stu.siblingFeeRole === 'half';
      byStudentId.set(stu.id, {
        groupId: `solo-${stu.id}`,
        isLinked: false,
        matchReason: 'solo',
        feeFactor: explicitHalf ? 0.5 : 1,
        effectiveRole: explicitHalf ? 'half' : 'full',
        fullPayerId: stu.id,
        siblings: [stu],
      });
      return;
    }

    const hasManual = memberIndices.some((i) => manualLinkedPairs.has(i));
    const hasPhone = memberIndices.some((i) => phoneLinkedPairs.has(i));
    const hasFather = memberIndices.some((i) => fatherLinkedPairs.has(i));
    const reasons = [hasManual, hasPhone, hasFather].filter(Boolean).length;
    const matchReason: SiblingMatchReason =
      reasons > 1 ? 'mixed' : hasManual ? 'manual' : hasPhone ? 'phone' : hasFather ? 'father' : 'mixed';

    // Determine the single full-fee payer (unless staff explicitly marks someone full)
    const explicitFull = members.find((m) => m.siblingFeeRole === 'full');
    const autoCandidate = members.find((m) => m.siblingFeeRole !== 'half') || members[0];
    const fullPayerId = explicitFull ? explicitFull.id : autoCandidate.id;

    const firstWithName = members.find((m) => m.fatherName?.trim()) || members[0];
    const groupLabel = firstWithName.fatherName?.trim()
      ? `${firstWithName.fatherName.trim()} (${firstWithName.guardianPhone})`
      : `${firstWithName.guardianName} (${firstWithName.guardianPhone})`;
    const groupId = members[0].siblingGroupId?.trim() || `sib-${members.map((m) => m.id).sort()[0]}`;

    groups.push({
      groupId,
      matchReason,
      label: groupLabel,
      members,
      fullPayerId,
    });

    members.forEach((stu) => {
      let effectiveRole: 'full' | 'half';
      if (stu.siblingFeeRole === 'full') {
        effectiveRole = 'full';
      } else if (stu.siblingFeeRole === 'half') {
        effectiveRole = 'half';
      } else {
        effectiveRole = stu.id === fullPayerId ? 'full' : 'half';
      }
      byStudentId.set(stu.id, {
        groupId,
        isLinked: true,
        matchReason,
        feeFactor: effectiveRole === 'full' ? 1 : 0.5,
        effectiveRole,
        fullPayerId,
        siblings: members,
      });
    });
  });

  return { byStudentId, groups };
}

// ---------- Routine Teacher & Room Conflict Detector ----------

export interface RoutineConflictItem {
  entryId: string;
  otherEntryId: string;
  otherClassId: string;
  otherSubjectBn: string;
  otherSubjectEn: string;
  otherTimeRange: string;
  otherPeriodOrder: number;
  // 'class' = একই শ্রেণি + একই দিন + একই পিরিয়ডে দুটি বিষয় বসানো হয়েছে।
  type: 'teacher' | 'room' | 'class';
  matchedValue: string;
}

function parseTimeToMinutes(hhmm: string): number {
  const m = toLatinDigits(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return -1;
  return Number(m[1]) * 60 + Number(m[2]);
}

function routinesOverlap(
  a: Pick<import('../types/madrasa').RoutineEntry, 'dayOfWeek' | 'periodOrder' | 'startTime' | 'endTime'>,
  b: Pick<import('../types/madrasa').RoutineEntry, 'dayOfWeek' | 'periodOrder' | 'startTime' | 'endTime'>
): boolean {
  if (a.dayOfWeek !== b.dayOfWeek) return false;
  if (a.periodOrder === b.periodOrder) return true;
  const aStart = parseTimeToMinutes(a.startTime);
  const aEnd = parseTimeToMinutes(a.endTime);
  const bStart = parseTimeToMinutes(b.startTime);
  const bEnd = parseTimeToMinutes(b.endTime);
  if (aStart >= 0 && aEnd > aStart && bStart >= 0 && bEnd > bStart) {
    return aStart < bEnd && bStart < aEnd;
  }
  return false;
}

function normalizeRoutineToken(val: string): string {
  return val.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function findRoutineConflictsForEntry(
  candidate: {
    id?: string | null;
    dayOfWeek: WeekdayKey;
    periodOrder: number;
    startTime: string;
    endTime: string;
    classId: string;
    teacherName: string;
    room: string;
    subjectBn?: string;
  },
  allRoutines: import('../types/madrasa').RoutineEntry[]
): RoutineConflictItem[] {
  const conflicts: RoutineConflictItem[] = [];
  const normTeacher = normalizeRoutineToken(candidate.teacherName || '');
  const ignoreTeacher =
    !normTeacher || normTeacher === 'সকল শ্রেণি শিক্ষক' || normTeacher === 'all class teachers';
  const normRoom = normalizeRoutineToken(candidate.room || '');
  const ignoreRoom = !normRoom || normRoom === '-' || normRoom === 'n/a';

  for (const other of allRoutines) {
    if (candidate.id && other.id === candidate.id) continue;
    if (!routinesOverlap(candidate, other)) continue;

    if (!ignoreTeacher && normalizeRoutineToken(other.teacherName || '') === normTeacher) {
      conflicts.push({
        entryId: candidate.id || 'draft',
        otherEntryId: other.id,
        otherClassId: other.classId,
        otherSubjectBn: other.subjectBn,
        otherSubjectEn: other.subjectEn,
        otherTimeRange: `${other.startTime}-${other.endTime}`,
        otherPeriodOrder: other.periodOrder,
        type: 'teacher',
        matchedValue: candidate.teacherName.trim(),
      });
    }

    if (!ignoreRoom && normalizeRoutineToken(other.room || '') === normRoom) {
      conflicts.push({
        entryId: candidate.id || 'draft',
        otherEntryId: other.id,
        otherClassId: other.classId,
        otherSubjectBn: other.subjectBn,
        otherSubjectEn: other.subjectEn,
        otherTimeRange: `${other.startTime}-${other.endTime}`,
        otherPeriodOrder: other.periodOrder,
        type: 'room',
        matchedValue: candidate.room.trim(),
      });
    }

    // একই শ্রেণির একই দিনের একই পিরিয়ডে আরেকটি বিষয় থাকলে সেটাও সংঘর্ষ,
    // শিক্ষক/কক্ষ আলাদা হলেও। (শুধু হুবহু একই পিরিয়ড নম্বর; সময় মিললেই নয়।)
    if (
      candidate.classId &&
      other.classId === candidate.classId &&
      other.dayOfWeek === candidate.dayOfWeek &&
      other.periodOrder === candidate.periodOrder
    ) {
      conflicts.push({
        entryId: candidate.id || 'draft',
        otherEntryId: other.id,
        otherClassId: other.classId,
        otherSubjectBn: other.subjectBn,
        otherSubjectEn: other.subjectEn,
        otherTimeRange: `${other.startTime}-${other.endTime}`,
        otherPeriodOrder: other.periodOrder,
        type: 'class',
        matchedValue: (candidate.subjectBn || '').trim() || other.subjectBn,
      });
    }
  }
  return conflicts;
}

export function buildRoutineConflictMap(
  routines: import('../types/madrasa').RoutineEntry[]
): Map<string, RoutineConflictItem[]> {
  const map = new Map<string, RoutineConflictItem[]>();
  for (const entry of routines) {
    const conflicts = findRoutineConflictsForEntry(entry, routines);
    if (conflicts.length > 0) {
      map.set(entry.id, conflicts);
    }
  }
  return map;
}


