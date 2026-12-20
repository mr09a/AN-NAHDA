import type {
  ExamSubject,
  LetterGrade,
  SubjectMarkEntry,
} from '../types/madrasa';

export interface SubjectTemplate {
  code: string;
  nameBn: string;
  nameEn: string;
  fullMarks: number;
  writtenMarks: number;
  mcqMarks: number;
  oralPracticalMarks: number;
  passMarks: number;
}

const PLAY_NURSERY_SUBJECTS: SubjectTemplate[] = [
  { code: '001', nameBn: 'কুরআন ও কায়দা', nameEn: 'Quran & Qaida', fullMarks: 100, writtenMarks: 50, mcqMarks: 0, oralPracticalMarks: 50, passMarks: 33 },
  { code: '002', nameBn: 'আরবি ও দোয়া-আদব', nameEn: 'Arabic & Dua-Adab', fullMarks: 100, writtenMarks: 50, mcqMarks: 0, oralPracticalMarks: 50, passMarks: 33 },
  { code: '003', nameBn: 'বাংলা', nameEn: 'Bangla', fullMarks: 100, writtenMarks: 70, mcqMarks: 0, oralPracticalMarks: 30, passMarks: 33 },
  { code: '004', nameBn: 'ইংরেজি', nameEn: 'English', fullMarks: 100, writtenMarks: 70, mcqMarks: 0, oralPracticalMarks: 30, passMarks: 33 },
  { code: '005', nameBn: 'গণিত', nameEn: 'Mathematics', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
];

const EBTEDAYEE_LOWER_SUBJECTS: SubjectTemplate[] = [
  { code: '011', nameBn: 'কুরআন মাজিদ ও তাজবিদ', nameEn: 'Quran Majid & Tajvid', fullMarks: 100, writtenMarks: 70, mcqMarks: 0, oralPracticalMarks: 30, passMarks: 33 },
  { code: '012', nameBn: 'আদ-দুরুসুল আরাবিয়্যাহ (আরবি)', nameEn: 'Ad-Durusul Arabiyyah (Arabic)', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
  { code: '013', nameBn: 'আকাইদ ও ফিকহ', nameEn: 'Akaid & Fiqh', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
  { code: '014', nameBn: 'আমার বাংলা বই (বাংলা)', nameEn: 'Bangla', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
  { code: '015', nameBn: 'ইংরেজি (English For Today)', nameEn: 'English', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
  { code: '016', nameBn: 'প্রাথমিক গণিত', nameEn: 'Mathematics', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
];

const EBTEDAYEE_UPPER_SUBJECTS: SubjectTemplate[] = [
  ...EBTEDAYEE_LOWER_SUBJECTS,
  { code: '017', nameBn: 'প্রাথমিক বিজ্ঞান', nameEn: 'Elementary Science', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '018', nameBn: 'বাংলাদেশ ও বিশ্বপরিচয়', nameEn: 'Bangladesh & Global Studies', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
];

const DAKHIL_JUNIOR_SUBJECTS: SubjectTemplate[] = [
  { code: '071', nameBn: 'কুরআন মাজিদ ও তাজবিদ', nameEn: 'Quran Majid & Tajvid', fullMarks: 100, writtenMarks: 60, mcqMarks: 20, oralPracticalMarks: 20, passMarks: 33 },
  { code: '072', nameBn: 'আকাইদ ও ফিকহ', nameEn: 'Akaid & Fiqh', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '073', nameBn: 'আরবি ১ম পত্র (লুগাতুল আরাবিয়্যাহ)', nameEn: 'Arabic 1st Paper', fullMarks: 100, writtenMarks: 80, mcqMarks: 0, oralPracticalMarks: 20, passMarks: 33 },
  { code: '074', nameBn: 'আরবি ২য় পত্র (কাওয়াইদুল আরাবিয়্যাহ)', nameEn: 'Arabic 2nd Paper', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
  { code: '075', nameBn: 'বাংলা ১ম ও ২য় পত্র', nameEn: 'Bangla 1st & 2nd Paper', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '076', nameBn: 'ইংরেজি ১ম ও ২য় পত্র', nameEn: 'English 1st & 2nd Paper', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
  { code: '077', nameBn: 'গণিত', nameEn: 'Mathematics', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '078', nameBn: 'সাধারণ বিজ্ঞান', nameEn: 'General Science', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '079', nameBn: 'বাংলাদেশ ও বিশ্বপরিচয়', nameEn: 'Bangladesh & Global Studies', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '080', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি (আইসিটি)', nameEn: 'ICT', fullMarks: 50, writtenMarks: 25, mcqMarks: 15, oralPracticalMarks: 10, passMarks: 17 },
];

const DAKHIL_SENIOR_SUBJECTS: SubjectTemplate[] = [
  { code: '101', nameBn: 'কুরআন মাজিদ ও তাজবিদ', nameEn: 'Quran Majid & Tajvid', fullMarks: 100, writtenMarks: 60, mcqMarks: 40, oralPracticalMarks: 0, passMarks: 33 },
  { code: '102', nameBn: 'হাদিস শরিফ', nameEn: 'Hadith Sharif', fullMarks: 100, writtenMarks: 60, mcqMarks: 40, oralPracticalMarks: 0, passMarks: 33 },
  { code: '103', nameBn: 'আকাইদ ও ফিকহ', nameEn: 'Akaid & Fiqh', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '104', nameBn: 'আরবি ১ম পত্র', nameEn: 'Arabic 1st Paper', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
  { code: '105', nameBn: 'আরবি ২য় পত্র', nameEn: 'Arabic 2nd Paper', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
  { code: '134', nameBn: 'বাংলা ১ম ও ২য় পত্র', nameEn: 'Bangla (1st & 2nd)', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '136', nameBn: 'ইংরেজি ১ম ও ২য় পত্র', nameEn: 'English (1st & 2nd)', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33 },
  { code: '108', nameBn: 'সাধারণ গণিত', nameEn: 'General Mathematics', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '109', nameBn: 'ইসলামের ইতিহাস', nameEn: 'Islamic History', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '117', nameBn: 'পৌরনীতি ও নাগরিকতা / সাধারণ বিজ্ঞান', nameEn: 'Civics / General Science', fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33 },
  { code: '140', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি (আইসিটি)', nameEn: 'ICT', fullMarks: 50, writtenMarks: 25, mcqMarks: 15, oralPracticalMarks: 10, passMarks: 17 },
  { code: '113', nameBn: 'কৃষি শিক্ষা / গার্হস্থ্য বিজ্ঞান', nameEn: 'Agriculture / Home Science', fullMarks: 100, writtenMarks: 50, mcqMarks: 25, oralPracticalMarks: 25, passMarks: 33 },
];

export function getBoardSubjectsForClass(classId: string): SubjectTemplate[] {
  if (classId === 'play' || classId === 'nursery') {
    return PLAY_NURSERY_SUBJECTS;
  }
  if (classId === 'class-1' || classId === 'class-2' || classId === 'class-3') {
    return EBTEDAYEE_LOWER_SUBJECTS;
  }
  if (classId === 'class-4' || classId === 'class-5') {
    return EBTEDAYEE_UPPER_SUBJECTS;
  }
  if (classId === 'class-6' || classId === 'class-7' || classId === 'class-8') {
    return DAKHIL_JUNIOR_SUBJECTS;
  }
  if (classId === 'class-9' || classId === 'class-10') {
    return DAKHIL_SENIOR_SUBJECTS;
  }
  return EBTEDAYEE_LOWER_SUBJECTS;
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
  subj: Pick<ExamSubject, 'fullMarks'>,
  rawTotal: number
): SubjectMarkEntry {
  const total = Math.max(
    0,
    Math.min(subj.fullMarks, Math.round(rawTotal) || 0)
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
  const total = Math.max(0, Math.min(subj.fullMarks, Math.round(entry.total) || 0));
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
  subj: Pick<ExamSubject, 'fullMarks'>,
  entry: SubjectMarkEntry
): SubjectMarkEntry {
  const total = Math.max(0, Math.min(subj.fullMarks, Math.round(entry.total) || 0));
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
  let gpaSum = 0;
  let failedAny = false;

  for (const subj of subjects) {
    const entry = marksBySubject[subj.id];
    const obtained = entry
      ? Math.max(0, Math.min(subj.fullMarks, entry.total || 0))
      : 0;
    totalObtained += obtained;
    totalFullMarks += subj.fullMarks;

    if (obtained < subj.passMarks) {
      failedAny = true;
    } else {
      const pct = (obtained / subj.fullMarks) * 100;
      gpaSum += getGradeFromPercentage(pct).gpa;
    }
  }

  const passed = !failedAny;
  const gpa = passed
    ? Number((gpaSum / subjects.length).toFixed(2))
    : 0.0;
  const letterGrade = getGradeFromGpa(gpa, passed);

  return {
    totalObtained,
    totalFullMarks,
    gpa,
    letterGrade,
    passed,
  };
}
