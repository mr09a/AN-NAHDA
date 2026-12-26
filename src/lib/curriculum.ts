import { effectiveFullMarks, effectivePassMarks } from './reportCard';
import type {
  ExamResult,
  ExamSubject,
  LetterGrade,
  SubjectMarkEntry,
} from '../types/madrasa';

export type SubjectCodeSource = 'bmeb' | 'none';

export interface SubjectTemplate {
  /** Official 3-digit BMEB code for Junior/Senior Dakhil, or '' where no official board code exists (Play–Class 5). */
  code: string;
  codeSource: SubjectCodeSource;
  nameBn: string;
  nameEn: string;
  fullMarks: number;
  writtenMarks: number;
  mcqMarks: number;
  oralPracticalMarks: number;
  passMarks: number;
  isOptional?: boolean;
}

export interface CurriculumMeta {
  levelKey: 'pre_primary' | 'ebtedayee_lower' | 'ebtedayee_upper' | 'dakhil_junior' | 'dakhil_senior';
  labelBn: string;
  labelEn: string;
  sourceTitleBn: string;
  sourceTitleEn: string;
  isBoardCoded: boolean;
  totalSubjects: number;
  totalFullMarks: number;
  noteBn: string;
  noteEn: string;
}

/**
 * প্রাক-প্রাথমিক (প্লে ও নার্সারি) — প্রাতিষ্ঠানিক আদর্শ পাঠ্যক্রম।
 * বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড প্রাক-প্রাথমিক স্তরের জন্য কোনো ৩-অঙ্কের বিষয় কোড নির্ধারণ করে না।
 * মোট ৫টি বিষয় · পূর্ণমান ৫০০
 */
const PLAY_NURSERY_SUBJECTS: SubjectTemplate[] = [
  { code: '', codeSource: 'none', nameBn: 'কুরআন ও কায়দা', nameEn: 'Quran & Qaida', fullMarks: 100, writtenMarks: 50, mcqMarks: 0, oralPracticalMarks: 50, passMarks: 33 },
  { code: '', codeSource: 'none', nameBn: 'আরবি ও দোয়া-আদব', nameEn: 'Arabic & Dua-Adab', fullMarks: 100, writtenMarks: 50, mcqMarks: 0, oralPracticalMarks: 50, passMarks: 33 },
  { code: '', codeSource: 'none', nameBn: 'বাংলা', nameEn: 'Bangla', fullMarks: 100, writtenMarks: 70, mcqMarks: 0, oralPracticalMarks: 30, passMarks: 33 },
  { code: '', codeSource: 'none', nameBn: 'ইংরেজি', nameEn: 'English', fullMarks: 100, writtenMarks: 70, mcqMarks: 0, oralPracticalMarks: 30, passMarks: 33 },
  { code: '', codeSource: 'none', nameBn: 'গণিত', nameEn: 'Mathematics', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
];

/**
 * ইবতেদায়ী ১ম ও ২য় শ্রেণি — NCTB ও মাদ্রাসা শিক্ষা বোর্ড (BMEB) ইবতেদায়ী বিষয় কোড ও পাঠ্যক্রম।
 * মোট ৬টি বিষয় · পূর্ণমান ৬০০
 */
const EBTEDAYEE_LOWER_SUBJECTS: SubjectTemplate[] = [
  { code: '301', codeSource: 'bmeb', nameBn: 'কুরআন মাজিদ ও তাজবিদ', nameEn: 'Quran Majid & Tajvid', fullMarks: 100, writtenMarks: 70, mcqMarks: 0, oralPracticalMarks: 30, passMarks: 33 },
  { code: '302', codeSource: 'bmeb', nameBn: 'আকাইদ ও ফিকহ', nameEn: 'Aqaid & Fiqh', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
  { code: '303', codeSource: 'bmeb', nameBn: 'আদ-দুরুসুল আরাবিয়্যাহ (আরবি)', nameEn: 'Ad-Durusul Arabiyyah (Arabic)', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
  { code: '306', codeSource: 'bmeb', nameBn: 'আমার বাংলা বই (বাংলা)', nameEn: 'Bangla', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
  { code: '307', codeSource: 'bmeb', nameBn: 'ইংরেজি (English For Today)', nameEn: 'English', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
  { code: '308', codeSource: 'bmeb', nameBn: 'প্রাথমিক গণিত', nameEn: 'Elementary Mathematics', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
];

/**
 * ইবতেদায়ী ৩য় ও ৪র্থ শ্রেণি — NCTB ও মাদ্রাসা শিক্ষা বোর্ড (BMEB) ইবতেদায়ী বিষয় কোড ও পাঠ্যক্রম।
 * মোট ৮টি বিষয় · পূর্ণমান ৮০০
 */
const EBTEDAYEE_UPPER_SUBJECTS: SubjectTemplate[] = [
  ...EBTEDAYEE_LOWER_SUBJECTS,
  { code: '317', codeSource: 'bmeb', nameBn: 'প্রাথমিক বিজ্ঞান', nameEn: 'Elementary Science', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '318', codeSource: 'bmeb', nameBn: 'বাংলাদেশ ও বিশ্বপরিচয়', nameEn: 'Bangladesh & Global Studies', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
];

/**
 * ইবতেদায়ী ৫ম শ্রেণি — NCTB ও বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড (BMEB) অনুমোদিত ৮টি পাঠ্যপুস্তক ও বিষয় কোড।
 * মোট ৮টি বিষয় · পূর্ণমান ৮০০
 */
const EBTEDAYEE_FIVE_SUBJECTS: SubjectTemplate[] = [
  { code: '301', codeSource: 'bmeb', nameBn: 'কুরআন মাজিদ ও তাজবিদ', nameEn: 'Quran Majid & Tajvid', fullMarks: 100, writtenMarks: 70, mcqMarks: 0, oralPracticalMarks: 30, passMarks: 33 },
  { code: '302', codeSource: 'bmeb', nameBn: 'আকাইদ ও ফিকহ', nameEn: 'Aqaid & Fiqh', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
  { code: '303', codeSource: 'bmeb', nameBn: 'আদ-দুরুসুল আরাবিয়্যাহ ওয়াল কাওয়াইদ (আরবি)', nameEn: 'Ad-Durusul Arabiyyah wal Qawaid', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
  { code: '306', codeSource: 'bmeb', nameBn: 'আমার বাংলা বই (বাংলা)', nameEn: 'Bangla', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
  { code: '307', codeSource: 'bmeb', nameBn: 'ইংরেজি (English For Today)', nameEn: 'English', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
  { code: '308', codeSource: 'bmeb', nameBn: 'প্রাথমিক গণিত', nameEn: 'Elementary Mathematics', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
  { code: '317', codeSource: 'bmeb', nameBn: 'বিজ্ঞান', nameEn: 'Science', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '318', codeSource: 'bmeb', nameBn: 'বাংলাদেশ ও বিশ্বপরিচয়', nameEn: 'Bangladesh & Global Studies', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
];

/**
 * দাখিল জুনিয়র স্তর (৬ষ্ঠ, ৭ম ও ৮ম শ্রেণি) — মাদ্রাসার নির্ধারিত ১৪টি বিষয় ও পূর্ণমান ১২০০।
 * অফিশিয়াল BMEB বিষয় কোডসমূহ যাচাইকৃত (কুরআন ১০১, আরবি ১০৩/১০৪, আকাইদ ১৩৩, গণিত ১০৮, বিজ্ঞান ১১৭,
 * বাংলা ১৩৪/১৩৫, ইংরেজি ১৩৬/১৩৭, BGS ১৪৩, আইসিটি ১৪০, কৃষিশিক্ষা ১১৩)।
 * বাংলা ২য়, ইংরেজি ২য়, আইসিটি ও সাধারণ জ্ঞান ৫০ করে, বাকি ১০টি বিষয় ১০০ করে (মোট ১২০০)।
 * ‘সাধারণ জ্ঞান’-এর কোনো অফিশিয়াল ৩-অঙ্কের বোর্ড কোড না থাকায় কোড ফাঁকা রাখা হয়েছে।
 */
const DAKHIL_JUNIOR_SUBJECTS: SubjectTemplate[] = [
  { code: '101', codeSource: 'bmeb', nameBn: 'কুরআন মাজিদ ও তাজবিদ', nameEn: 'Quran Majid & Tajweed', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '103', codeSource: 'bmeb', nameBn: 'আরবি ১ম পত্র', nameEn: 'Arabic 1st Paper', fullMarks: 100, writtenMarks: 90, mcqMarks: 0, oralPracticalMarks: 10, passMarks: 33 },
  { code: '104', codeSource: 'bmeb', nameBn: 'আরবি ২য় পত্র', nameEn: 'Arabic 2nd Paper', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
  { code: '133', codeSource: 'bmeb', nameBn: 'আকাইদ ও ফিকহ', nameEn: 'Akaid wal Fiqh', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '108', codeSource: 'bmeb', nameBn: 'গণিত', nameEn: 'Mathematics', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '117', codeSource: 'bmeb', nameBn: 'বিজ্ঞান', nameEn: 'Science', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '134', codeSource: 'bmeb', nameBn: 'বাংলা ১ম পত্র', nameEn: 'Bangla 1st Paper', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '135', codeSource: 'bmeb', nameBn: 'বাংলা ২য় পত্র', nameEn: 'Bangla 2nd Paper', fullMarks: 50, writtenMarks: 35, mcqMarks: 15, oralPracticalMarks: 0, passMarks: 17 },
  { code: '136', codeSource: 'bmeb', nameBn: 'ইংরেজি ১ম পত্র', nameEn: 'English 1st Paper', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
  { code: '137', codeSource: 'bmeb', nameBn: 'ইংরেজি ২য় পত্র', nameEn: 'English 2nd Paper', fullMarks: 50, writtenMarks: 50, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 17 },
  { code: '143', codeSource: 'bmeb', nameBn: 'বাংলাদেশ ও বিশ্বপরিচয়', nameEn: 'Bangladesh & Global Studies (BGS)', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '140', codeSource: 'bmeb', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি (আইসিটি)', nameEn: 'ICT', fullMarks: 50, writtenMarks: 25, mcqMarks: 15, oralPracticalMarks: 10, passMarks: 17 },
  { code: '113', codeSource: 'bmeb', nameBn: 'কৃষিশিক্ষা', nameEn: 'Agriculture', fullMarks: 100, writtenMarks: 50, mcqMarks: 25, oralPracticalMarks: 25, passMarks: 33 },
  { code: '', codeSource: 'none', nameBn: 'সাধারণ জ্ঞান', nameEn: 'General Knowledge', fullMarks: 50, writtenMarks: 50, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 17 },
];

/**
 * দাখিল সাধারণ বিভাগ (৯ম ও ১০ম শ্রেণি) — বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড (BMEB) অনুমোদিত বিষয় কোড ও আদর্শ মানবণ্টন।
 * মোট ১৪টি পত্র · পূর্ণমান ১৩৫০ (আইসিটি ৫০, ঐচ্ছিক কৃষিশিক্ষা ১০০সহ; প্রয়োজনে পৌরনীতি ১১১ বা গার্হস্থ্য বিজ্ঞান ১১৪ সেট করা যাবে)
 */
const DAKHIL_SENIOR_SUBJECTS: SubjectTemplate[] = [
  { code: '101', codeSource: 'bmeb', nameBn: 'কুরআন মাজিদ ও তাজবিদ', nameEn: 'Quran Majid & Tajvid', fullMarks: 100, writtenMarks: 60, mcqMarks: 40, oralPracticalMarks: 0, passMarks: 33 },
  { code: '102', codeSource: 'bmeb', nameBn: 'হাদিস শরিফ', nameEn: 'Hadith Sharif', fullMarks: 100, writtenMarks: 60, mcqMarks: 40, oralPracticalMarks: 0, passMarks: 33 },
  { code: '133', codeSource: 'bmeb', nameBn: 'আকাইদ ও ফিকহ', nameEn: 'Aqaid & Fiqh', fullMarks: 100, writtenMarks: 60, mcqMarks: 40, oralPracticalMarks: 0, passMarks: 33 },
  { code: '103', codeSource: 'bmeb', nameBn: 'আরবি ১ম পত্র', nameEn: 'Arabic 1st Paper', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
  { code: '104', codeSource: 'bmeb', nameBn: 'আরবি ২য় পত্র', nameEn: 'Arabic 2nd Paper', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
  { code: '134', codeSource: 'bmeb', nameBn: 'বাংলা ১ম পত্র', nameEn: 'Bangla 1st Paper', fullMarks: 100, writtenMarks: 60, mcqMarks: 40, oralPracticalMarks: 0, passMarks: 33 },
  { code: '135', codeSource: 'bmeb', nameBn: 'বাংলা ২য় পত্র', nameEn: 'Bangla 2nd Paper', fullMarks: 100, writtenMarks: 60, mcqMarks: 40, oralPracticalMarks: 0, passMarks: 33 },
  { code: '136', codeSource: 'bmeb', nameBn: 'ইংরেজি ১ম পত্র', nameEn: 'English 1st Paper', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
  { code: '137', codeSource: 'bmeb', nameBn: 'ইংরেজি ২য় পত্র', nameEn: 'English 2nd Paper', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
  { code: '108', codeSource: 'bmeb', nameBn: 'গণিত', nameEn: 'Mathematics', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '109', codeSource: 'bmeb', nameBn: 'ইসলামের ইতিহাস', nameEn: 'History of Islam', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '143', codeSource: 'bmeb', nameBn: 'বাংলাদেশ ও বিশ্বপরিচয়', nameEn: 'Bangladesh & Global Studies', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '140', codeSource: 'bmeb', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি (আইসিটি)', nameEn: 'ICT', fullMarks: 50, writtenMarks: 25, mcqMarks: 15, oralPracticalMarks: 10, passMarks: 17 },
  { code: '113', codeSource: 'bmeb', nameBn: 'কৃষিশিক্ষা (ঐচ্ছিক)', nameEn: 'Agriculture Studies (Elective)', fullMarks: 100, writtenMarks: 50, mcqMarks: 25, oralPracticalMarks: 25, passMarks: 33, isOptional: true },
];

export function getBoardSubjectsForClass(classId: string): SubjectTemplate[] {
  if (classId === 'play' || classId === 'nursery') {
    return PLAY_NURSERY_SUBJECTS;
  }
  if (classId === 'class-1' || classId === 'class-2') {
    return EBTEDAYEE_LOWER_SUBJECTS;
  }
  if (classId === 'class-3' || classId === 'class-4') {
    return EBTEDAYEE_UPPER_SUBJECTS;
  }
  if (classId === 'class-5') {
    return EBTEDAYEE_FIVE_SUBJECTS;
  }
  if (classId === 'class-6' || classId === 'class-7' || classId === 'class-8') {
    return DAKHIL_JUNIOR_SUBJECTS;
  }
  if (classId === 'class-9' || classId === 'class-10') {
    return DAKHIL_SENIOR_SUBJECTS;
  }
  return EBTEDAYEE_LOWER_SUBJECTS;
}

/**
 * Returns the canonical ExamSubject list for a class using the exact same IDs
 * written by `seedBoardSubjectsForClass` (`<classId>-subj-<n>`), so unseeded
 * classes (e.g. Class 3 or Class 5 before first Firestore seed) still resolve
 * official BMEB subjects, codes, and marks distribution seamlessly.
 */
export function buildCanonicalExamSubjectsForClass(classId: string): ExamSubject[] {
  return getBoardSubjectsForClass(classId).map((tpl, idx) => ({
    id: `${classId}-subj-${idx + 1}`.replace(/[^a-zA-Z0-9_-]/g, ''),
    classId,
    code: tpl.code,
    nameBn: tpl.nameBn,
    nameEn: tpl.nameEn,
    fullMarks: tpl.fullMarks,
    writtenMarks: tpl.writtenMarks,
    mcqMarks: tpl.mcqMarks,
    oralPracticalMarks: tpl.oralPracticalMarks,
    passMarks: tpl.passMarks,
    order: idx + 1,
    isOptional: tpl.isOptional,
    updatedAt: null,
  }));
}

export function getCurriculumMetaForClass(classId: string): CurriculumMeta {
  const subjects = getBoardSubjectsForClass(classId);
  const totalFullMarks = subjects.reduce((sum, s) => sum + s.fullMarks, 0);

  if (classId === 'play' || classId === 'nursery') {
    return {
      levelKey: 'pre_primary',
      labelBn: 'প্রাক-প্রাথমিক (প্লে–নার্সারি)',
      labelEn: 'Pre-Primary (Play–Nursery)',
      sourceTitleBn: 'আদর্শ প্রাতিষ্ঠানিক পাঠ্যক্রম',
      sourceTitleEn: 'Standard Institutional Curriculum',
      isBoardCoded: false,
      totalSubjects: subjects.length,
      totalFullMarks,
      noteBn: 'প্রাক-প্রাথমিক স্তরে মাদ্রাসা শিক্ষা বোর্ডের কোনো ৩-অঙ্কের বিষয় কোড নেই।',
      noteEn: 'No 3-digit BMEB subject codes apply at the Pre-Primary level.',
    };
  }
  if (classId === 'class-1' || classId === 'class-2') {
    return {
      levelKey: 'ebtedayee_lower',
      labelBn: 'ইবতেদায়ী (১ম–২য় শ্রেণি)',
      labelEn: 'Ebtedayee (Classes 1–2)',
      sourceTitleBn: 'বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড (BMEB) ইবতেদায়ী বিষয় কোড ও পাঠ্যক্রম',
      sourceTitleEn: 'BMEB Ebtedayee Board Subject Codes & Curriculum',
      isBoardCoded: true,
      totalSubjects: subjects.length,
      totalFullMarks,
      noteBn: 'ইবতেদায়ী ১ম–২য় শ্রেণিতে ৬টি বিষয়ে মোট ৬০০ নম্বর (বোর্ড কোড ৩০১–৩০৮)।',
      noteEn: 'Classes 1–2 cover 6 subjects (600 marks total; BMEB Ebtedayee codes 301–308).',
    };
  }
  if (classId === 'class-3' || classId === 'class-4' || classId === 'class-5') {
    return {
      levelKey: 'ebtedayee_upper',
      labelBn: 'ইবতেদায়ী (৩য়–৫ম শ্রেণি)',
      labelEn: 'Ebtedayee (Classes 3–5)',
      sourceTitleBn: 'বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড (BMEB) ইবতেদায়ী বিষয় কোড ও পাঠ্যক্রম',
      sourceTitleEn: 'BMEB Ebtedayee Board Subject Codes & Curriculum',
      isBoardCoded: true,
      totalSubjects: subjects.length,
      totalFullMarks,
      noteBn: 'ইবতেদায়ী ৩য়–৫ম শ্রেণিতে ৮টি বিষয়ে মোট ৮০০ নম্বর (বোর্ড কোড ৩০১–৩১৮)।',
      noteEn: 'Classes 3–5 cover 8 subjects (800 marks total; BMEB Ebtedayee codes 301–318).',
    };
  }
  if (classId === 'class-6' || classId === 'class-7' || classId === 'class-8') {
    return {
      levelKey: 'dakhil_junior',
      labelBn: 'দাখিল জুনিয়র (৬ষ্ঠ–৮ম শ্রেণি)',
      labelEn: 'Junior Dakhil (Classes 6–8)',
      sourceTitleBn: 'বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড (BMEB) অনুমোদিত বিষয় কোড ও মানবণ্টন',
      sourceTitleEn: 'Bangladesh Madrasah Education Board (BMEB) Subject Codes & Marks',
      isBoardCoded: true,
      totalSubjects: subjects.length,
      totalFullMarks,
      noteBn: 'দাখিল ৬ষ্ঠ–৮ম শ্রেণিতে ১৪টি বিষয়ে মোট ১২০০ নম্বর (বাংলা ২য়, ইংরেজি ২য়, আইসিটি ও সাধারণ জ্ঞান ৫০ করে; সাধারণ জ্ঞানের বোর্ড কোড নেই)।',
      noteEn: 'Classes 6–8 cover 14 subjects (1200 marks total; Bangla 2nd, English 2nd, ICT & General Knowledge are 50 marks each, GK has no board code).',
    };
  }
  if (classId === 'class-9' || classId === 'class-10') {
    return {
      levelKey: 'dakhil_senior',
      labelBn: 'দাখিল সাধারণ বিভাগ (৯ম–১০ম শ্রেণি)',
      labelEn: 'Dakhil General (Classes 9–10)',
      sourceTitleBn: 'বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড (BMEB) অনুমোদিত বিষয় কোড ও মানবণ্টন',
      sourceTitleEn: 'Bangladesh Madrasah Education Board (BMEB) Subject Codes & Marks',
      isBoardCoded: true,
      totalSubjects: subjects.length,
      totalFullMarks,
      noteBn: 'দাখিল সাধারণ বিভাগে ১৪টি পত্রে মোট ১৩৫০ নম্বর (আইসিটি ৫০, ঐচ্ছিক কৃষিশিক্ষা ১০০সহ)।',
      noteEn: 'Dakhil General covers 14 papers (1350 marks total; ICT 50, Agriculture elective 100).',
    };
  }

  return {
    levelKey: 'ebtedayee_lower',
    labelBn: 'ইবতেদায়ী পাঠ্যক্রম',
    labelEn: 'Ebtedayee Curriculum',
    sourceTitleBn: 'মাদ্রাসা পাঠ্যক্রম',
    sourceTitleEn: 'Madrasah Curriculum',
    isBoardCoded: false,
    totalSubjects: subjects.length,
    totalFullMarks,
    noteBn: 'এই শ্রেণিতে ৩-অঙ্কের বোর্ড বিষয় কোড প্রযোজ্য নয়।',
    noteEn: '3-digit board codes do not apply to this class.',
  };
}

export interface CurriculumMismatchReport {
  reasonCount: number;
  summaryBn: string;
  summaryEn: string;
  expectedSubjects: number;
  actualSubjects: number;
  expectedTotalMarks: number;
  actualTotalMarks: number;
  hasLegacyFabricatedCodes: boolean;
  hasWrongBoardCodes: boolean;
  hasWrongTotals: boolean;
}

const KNOWN_FABRICATED_CODE_PATTERN = /^(00[1-9]|01[0-9]|07[0-9]|080)$/;

/**
 * Checks whether a class's configured ExamSubjects still use legacy fabricated
 * codes (001–005, 011–018, 071–080), wrong Dakhil codes (e.g., 103 for Akaid,
 * 105 for Arabic 2nd), or mismatched subject count / total marks.
 */
export function detectCurriculumMismatch(
  classId: string,
  configured: ExamSubject[]
): CurriculumMismatchReport | null {
  if (configured.length === 0) return null;

  const isKnownClass = [
    'play',
    'nursery',
    'class-1',
    'class-2',
    'class-3',
    'class-4',
    'class-5',
    'class-6',
    'class-7',
    'class-8',
    'class-9',
    'class-10',
  ].includes(classId);
  if (!isKnownClass) return null;

  const expected = getBoardSubjectsForClass(classId);
  const meta = getCurriculumMetaForClass(classId);
  const expectedTotalMarks = meta.totalFullMarks;
  const actualTotalMarks = configured.reduce((sum, s) => sum + (Number(s.fullMarks) || 0), 0);

  let hasLegacyFabricatedCodes = false;
  let hasWrongBoardCodes = false;
  let hasWrongTotals = false;

  if (!meta.isBoardCoded) {
    // Play & Nursery: any numeric fabricated code like 001, 011
    if (configured.some((s) => (s.code || '').trim().length > 0)) {
      hasLegacyFabricatedCodes = true;
    }
  } else if (meta.levelKey === 'ebtedayee_lower' || meta.levelKey === 'ebtedayee_upper') {
    // Class 1–5: require BMEB Ebtedayee 3-digit board codes (301–318)
    for (const s of configured) {
      const code = (s.code || '').trim();
      const name = `${s.nameBn} ${s.nameEn}`.toLowerCase();
      if (KNOWN_FABRICATED_CODE_PATTERN.test(code)) {
        hasLegacyFabricatedCodes = true;
      }
      if (!code) {
        hasWrongBoardCodes = true;
      } else if ((name.includes('কুরআন') || name.includes('quran')) && code !== '301') {
        hasWrongBoardCodes = true;
      } else if ((name.includes('আকাইদ') || name.includes('aqaid') || name.includes('akaid')) && code !== '302') {
        hasWrongBoardCodes = true;
      } else if ((name.includes('আরবি') || name.includes('arabic') || name.includes('দুরুসুল')) && code !== '303') {
        hasWrongBoardCodes = true;
      } else if ((name.includes('বাংলাদেশ') || name.includes('বিশ্বপরিচয়') || name.includes('বিশ্বপরিচয়') || name.includes('global studies')) && code !== '318') {
        hasWrongBoardCodes = true;
      } else if ((name.includes('বাংলা') || name.includes('bangla')) && code !== '306') {
        hasWrongBoardCodes = true;
      } else if ((name.includes('ইংরেজি') || name.includes('english')) && code !== '307') {
        hasWrongBoardCodes = true;
      } else if ((name.includes('গণিত') || name.includes('math')) && code !== '308') {
        hasWrongBoardCodes = true;
      } else if ((name.includes('বিজ্ঞান') || name.includes('science')) && code !== '317') {
        hasWrongBoardCodes = true;
      }
    }
  } else {
    // Class 6–10: detect old 071–080 fabricated codes or swapped Dakhil codes
    for (const s of configured) {
      const code = (s.code || '').trim();
      const name = `${s.nameBn} ${s.nameEn}`.toLowerCase();
      if (KNOWN_FABRICATED_CODE_PATTERN.test(code)) {
        hasLegacyFabricatedCodes = true;
      }
      if ((name.includes('কুরআন') || name.includes('quran')) && code !== '101') {
        hasWrongBoardCodes = true;
      }
      if ((name.includes('হাদিস') || name.includes('hadith')) && code !== '102') {
        hasWrongBoardCodes = true;
      }
      if (name.includes('আকাইদ') || name.includes('akaid') || name.includes('aqaid')) {
        if (code !== '133') hasWrongBoardCodes = true;
      }
      if ((name.includes('আরবি ১ম') || name.includes('arabic 1st')) && code !== '103') {
        hasWrongBoardCodes = true;
      }
      if ((name.includes('আরবি ২য়') || name.includes('আরবি ২য়') || name.includes('arabic 2nd')) && code !== '104') {
        hasWrongBoardCodes = true;
      }
      if ((name.includes('বাংলা ১ম') || name.includes('bangla 1st')) && code !== '134') {
        hasWrongBoardCodes = true;
      }
      if ((name.includes('বাংলা ২য়') || name.includes('বাংলা ২য়') || name.includes('bangla 2nd')) && code !== '135') {
        hasWrongBoardCodes = true;
      }
      if ((name.includes('ইংরেজি ১ম') || name.includes('english 1st')) && code !== '136') {
        hasWrongBoardCodes = true;
      }
      if ((name.includes('ইংরেজি ২য়') || name.includes('ইংরেজি ২য়') || name.includes('english 2nd')) && code !== '137') {
        hasWrongBoardCodes = true;
      }
      if ((name.includes('গণিত') || name.includes('math')) && code !== '108') {
        hasWrongBoardCodes = true;
      }
      if ((name.includes('কৃষি') || name.includes('agricul')) && code !== '113') {
        hasWrongBoardCodes = true;
      }
      if ((name.includes('আইসিটি') || name.includes('তথ্য ও যোগাযোগ') || /\bict\b/.test(name)) && code !== '140') {
        hasWrongBoardCodes = true;
      }
      if ((name.includes('বিশ্বপরিচয়') || name.includes('বিশ্বপরিচয়') || name.includes('global studies') || /\bbgs\b/.test(name)) && code !== '143') {
        hasWrongBoardCodes = true;
      }
      if ((name.includes('সাধারণ জ্ঞান') || name.includes('general knowledge')) && code.length > 0) {
        hasLegacyFabricatedCodes = true;
      }
      if (code === '105') {
        hasWrongBoardCodes = true;
      }
    }
  }

  if (configured.length !== expected.length || actualTotalMarks !== expectedTotalMarks) {
    hasWrongTotals = true;
  }

  const reasons: string[] = [];
  if (hasLegacyFabricatedCodes) reasons.push('পুরনো মনগড়া বিষয় কোড রয়েছে');
  if (hasWrongBoardCodes) reasons.push('বোর্ড বিষয় কোডে অমিল রয়েছে');
  if (hasWrongTotals) {
    reasons.push(
      `বিষয়/মোট নম্বর আদর্শ নয় (বর্তমান ${configured.length}টি/${actualTotalMarks}, আদর্শ ${expected.length}টি/${expectedTotalMarks})`
    );
  }

  if (reasons.length === 0) return null;

  const enReasons: string[] = [];
  if (hasLegacyFabricatedCodes) enReasons.push('legacy non-standard subject codes');
  if (hasWrongBoardCodes) enReasons.push('mismatched BMEB codes');
  if (hasWrongTotals) {
    enReasons.push(
      `non-standard count/total (${configured.length}/${actualTotalMarks} vs ${expected.length}/${expectedTotalMarks})`
    );
  }

  return {
    reasonCount: reasons.length,
    summaryBn: reasons.join(' · '),
    summaryEn: enReasons.join(' · '),
    expectedSubjects: expected.length,
    actualSubjects: configured.length,
    expectedTotalMarks,
    actualTotalMarks,
    hasLegacyFabricatedCodes,
    hasWrongBoardCodes,
    hasWrongTotals,
  };
}

export function getGradeFromPercentage(pct: number): {
  grade: LetterGrade;
  gpa: number;
} {
  if (pct >= 80) return { grade: 'A+', gpa: 5.0 };
  if (pct >= 70) return { grade: 'A', gpa: 4.0 };
  if (pct >= 60) return { grade: 'A-', gpa: 3.5 };
  if (pct >= 50) return { grade: 'B', gpa: 3.0 };
  if (pct >= 40) return { grade: 'C', gpa: 2.0 };
  if (pct >= 33) return { grade: 'D', gpa: 1.0 };
  return { grade: 'F', gpa: 0.0 };
}

export function getGradeFromGpa(gpa: number, passed: boolean): LetterGrade {
  if (!passed || gpa < 1.0) return 'F';
  if (gpa >= 5.0) return 'A+';
  if (gpa >= 4.0) return 'A';
  if (gpa >= 3.5) return 'A-';
  if (gpa >= 3.0) return 'B';
  if (gpa >= 2.0) return 'C';
  return 'D';
}

/** Direct-total entry: one box, clamped to the subject full marks. */
export function subjectEntryFromTotal(
  subj: Pick<ExamSubject, 'fullMarks'> &
    Partial<Pick<ExamSubject, 'writtenMarks' | 'mcqMarks' | 'oralPracticalMarks'>>,
  rawTotal: number
): SubjectMarkEntry {
  const full = effectiveFullMarks(subj);
  const total = Math.max(
    0,
    Math.min(full, Math.round(rawTotal) || 0)
  );
  return { written: 0, mcq: 0, oral: 0, total, directTotal: true };
}

/** Part entry: each part clamped to its own full marks, total auto-sums. */
export function subjectEntryFromParts(
  subj: Pick<ExamSubject, 'writtenMarks' | 'mcqMarks' | 'oralPracticalMarks'>,
  parts: { written: number; mcq: number; oral: number }
): SubjectMarkEntry {
  const clamp = (v: number, max: number) =>
    Math.max(0, Math.min(max, Math.round(v) || 0));
  const written = clamp(parts.written, subj.writtenMarks);
  const mcq = clamp(parts.mcq, subj.mcqMarks);
  const oral = clamp(parts.oral, subj.oralPracticalMarks);
  return { written, mcq, oral, total: written + mcq + oral };
}

/**
 * Switch a draft entry to parts mode without losing the total: an existing
 * part breakdown that already sums to the total is kept as-is; a direct
 * total is distributed written -> MCQ -> oral within each part's full
 * marks. If the parts' full marks sum below the total (misconfigured
 * subject), the total itself is still preserved on the entry.
 */
export function subjectEntryToParts(
  subj: Pick<ExamSubject, 'fullMarks' | 'writtenMarks' | 'mcqMarks' | 'oralPracticalMarks'>,
  entry: SubjectMarkEntry
): SubjectMarkEntry {
  const full = effectiveFullMarks(subj);
  const total = Math.max(0, Math.min(full, Math.round(entry.total) || 0));
  const partsSum = (entry.written || 0) + (entry.mcq || 0) + (entry.oral || 0);
  if (!entry.directTotal && partsSum === total) {
    return { written: entry.written || 0, mcq: entry.mcq || 0, oral: entry.oral || 0, total };
  }
  if (partsSum === total && total > 0) {
    // Breakdown already matches the direct total; just drop the flag.
    return { written: entry.written || 0, mcq: entry.mcq || 0, oral: entry.oral || 0, total };
  }
  let remaining = total;
  const written = Math.min(subj.writtenMarks, remaining);
  remaining -= written;
  const mcq = Math.min(subj.mcqMarks, remaining);
  remaining -= mcq;
  const oral = Math.min(subj.oralPracticalMarks, remaining);
  remaining -= oral;
  return {
    written,
    mcq,
    oral,
    total,
    ...(remaining > 0 ? { directTotal: true } : {}),
  };
}

/**
 * Switch a draft entry to direct-total mode without losing the total (or
 * the part breakdown, so switching back restores it unchanged).
 */
export function subjectEntryToTotal(
  subj: Pick<ExamSubject, 'fullMarks'> &
    Partial<Pick<ExamSubject, 'writtenMarks' | 'mcqMarks' | 'oralPracticalMarks'>>,
  entry: SubjectMarkEntry
): SubjectMarkEntry {
  const full = effectiveFullMarks(subj);
  const total = Math.max(0, Math.min(full, Math.round(entry.total) || 0));
  return {
    written: entry.written || 0,
    mcq: entry.mcq || 0,
    oral: entry.oral || 0,
    total,
    directTotal: true,
  };
}

export function calculateStudentExamSummary(
  subjects: ExamSubject[],
  marksBySubject: Record<string, SubjectMarkEntry>
): {
  totalObtained: number;
  totalFullMarks: number;
  gpa: number;
  letterGrade: LetterGrade;
  passed: boolean;
} {
  if (subjects.length === 0) {
    return {
      totalObtained: 0,
      totalFullMarks: 0,
      gpa: 0,
      letterGrade: 'F',
      passed: false,
    };
  }

  let totalObtained = 0;
  let totalFullMarks = 0;
  let compulsoryGpaSum = 0;
  let compulsoryCount = 0;
  let optionalBonusGp = 0;
  let failedCompulsory = false;

  const hasCompulsory = subjects.some((s) => !s.isOptional);

  for (const subj of subjects) {
    const full = effectiveFullMarks(subj);
    const pass = effectivePassMarks(full, subj.passMarks);
    const entry = marksBySubject[subj.id];
    const obtained = entry
      ? Math.max(0, Math.min(full, entry.total || 0))
      : 0;
    totalObtained += obtained;
    totalFullMarks += full;

    const pct = full > 0 ? (obtained / full) * 100 : 0;
    const subjPassed = obtained >= pass;
    const subjGp = subjPassed ? getGradeFromPercentage(pct).gpa : 0;

    if (subj.isOptional && hasCompulsory) {
      if (subjPassed && subjGp > 2.0) {
        optionalBonusGp += subjGp - 2.0;
      }
    } else {
      compulsoryCount += 1;
      if (!subjPassed) {
        failedCompulsory = true;
      } else {
        compulsoryGpaSum += subjGp;
      }
    }
  }

  const passed = !failedCompulsory;
  const rawGpa =
    passed && compulsoryCount > 0
      ? Math.min(5.0, (compulsoryGpaSum + optionalBonusGp) / compulsoryCount)
      : 0.0;
  const gpa = passed ? Number(rawGpa.toFixed(2)) : 0.0;
  const letterGrade = getGradeFromGpa(gpa, passed);

  return {
    totalObtained,
    totalFullMarks,
    gpa,
    letterGrade,
    passed,
  };
}

/**
 * Recomputes a saved ExamResult dynamically against the current classSubjects
 * so editing a subject's fullMarks/passMarks immediately updates total marks,
 * percentage, GPA, grade, and pass/fail everywhere without re-saving results.
 */
export function recomputeExamResultWithSubjects(
  result: ExamResult,
  classSubjects: ExamSubject[]
): {
  totalObtained: number;
  totalFullMarks: number;
  averagePercent: number;
  gpa: number;
  letterGrade: LetterGrade;
  passed: boolean;
  isComplete: boolean;
  enteredCount: number;
} {
  if (classSubjects.length === 0) {
    const enteredCount = Object.keys(result.marksBySubject || {}).length;
    const totalFullMarks = Number(result.totalFullMarks) || 0;
    const totalObtained = Number(result.totalObtained) || 0;
    const pct =
      totalFullMarks > 0
        ? Math.round((totalObtained / totalFullMarks) * 1000) / 10
        : 0;
    return {
      totalObtained,
      totalFullMarks,
      averagePercent: pct,
      gpa: Number(result.gpa) || 0,
      letterGrade: result.letterGrade || 'F',
      passed: Boolean(result.passed),
      isComplete: enteredCount > 0,
      enteredCount,
    };
  }

  const marks = result.marksBySubject || {};
  const enteredCount = classSubjects.filter((s) => Boolean(marks[s.id])).length;
  const isComplete = enteredCount === classSubjects.length;
  const summary = calculateStudentExamSummary(classSubjects, marks);
  const averagePercent =
    summary.totalFullMarks > 0
      ? Math.round((summary.totalObtained / summary.totalFullMarks) * 1000) / 10
      : 0;

  return {
    ...summary,
    averagePercent,
    isComplete,
    enteredCount,
  };
}
