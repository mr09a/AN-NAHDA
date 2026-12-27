import { calculateStudentExamSummary, subjectEntryFromTotal } from '../curriculum';
import { formatNumber, toLatinDigits } from '../i18n';
import { isStudentMarksLockedForExam, resolveCohortForClassYear } from '../promotionLifecycle';
import { normalizeExamYear, resultTerm } from '../reportCard';
import type {
  AcademicClass,
  ExamResult,
  ExamScheduleEntry,
  ExamSubject,
  ExamTerm,
  StudentAdmission,
  StudentEnrollmentHistory,
  SubjectMarkEntry,
} from '../../types/madrasa';

export interface ParsedMarkCell {
  rawToken: string;
  value: number | null;
  isAbsent: boolean;
  isInvalid: boolean;
}

export interface ParsedMarkListRow {
  id: string;
  rawLine: string;
  serial: number | null;
  rawName: string;
  cells: ParsedMarkCell[];
  autoSplit: boolean;
}

export interface ParsedClassSection {
  id: string;
  rawClassHeader: string;
  rawSubjectHeaders: string[];
  classId: string | null;
  /** Index matches rawSubjectHeaders. Value is ExamSubject.id or null if unmatched/excluded. */
  subjectIds: Array<string | null>;
  excludedSubjectIndexes: number[];
  rows: ParsedMarkListRow[];
}

export type MatchStatus = 'matched' | 'ambiguous' | 'unmatched';

export interface StudentCandidate {
  student: StudentAdmission;
  score: number;
  reason: 'exact' | 'token' | 'multi_token' | 'fuzzy' | 'partial';
}

export interface ResolvedMarkListRow extends ParsedMarkListRow {
  status: MatchStatus;
  selectedStudentId: string | null;
  candidates: StudentCandidate[];
  duplicateStudent: boolean;
  included: boolean;
  /** Per subject column: previous saved mark (if different) and edited string value. */
  editedValues: string[];
  previousMarks: Array<number | null>;
  overMaxFlags: boolean[];
  invalidFlags: boolean[];
  absentFlags: boolean[];
}

export interface ResolvedClassSection {
  id: string;
  rawClassHeader: string;
  rawSubjectHeaders: string[];
  classId: string | null;
  subjectIds: Array<string | null>;
  excludedSubjectIndexes: number[];
  rows: ResolvedMarkListRow[];
  hasPermission: boolean;
}

/** Normalizes Bengali Unicode variants, zero-width chars, punctuation spacing, and case. */
export function normalizeTextForMatch(input: string): string {
  return (input || '')
    .normalize('NFC')
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
    .replace(/য়/g, 'য়')
    .replace(/ড়/g, 'ড়')
    .replace(/ঢ়/g, 'ঢ়')
    .replace(/[\u09BC]/g, '') // drop stray nukta if not composed
    .toLowerCase()
    .replace(/[.,;:!?()[\]{}"'“”‘’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Slightly more forgiving Bengali spelling key for common transliteration/vowel swaps. */
function relaxedBengaliKey(input: string): string {
  return normalizeTextForMatch(input)
    .replace(/ী/g, 'ি')
    .replace(/ূ/g, 'ু')
    .replace(/ণ/g, 'ন')
    .replace(/শ|ষ|স/g, 'স')
    .replace(/ছ/g, 'স')
    .replace(/য/g, 'জ')
    .replace(/ৌ/g, 'ো')
    .replace(/ৈ/g, 'ে')
    .replace(/া(?=[ক-হ])/g, '') // catches মাহাফুজ <-> মাহফুজ
    .replace(/হো/g, 'হু') // catches হোসাইন <-> হুছাইন
    .replace(/\s+/g, ' ')
    .trim();
}

const NAME_PREFIXES = new Set([
  'মো',
  'মোঃ',
  'মোসা',
  'মোসাঃ',
  'মোছাম্মৎ',
  'মুহাম্মদ',
  'মোহাম্মদ',
  'মাহাম্মদ',
  'md',
  'mst',
  'mohammad',
  'muhammad',
  'mr',
  'ms',
]);

function stripCommonPrefixes(name: string): string {
  const tokens = normalizeTextForMatch(name).split(' ').filter(Boolean);
  while (tokens.length > 1 && NAME_PREFIXES.has(tokens[0])) {
    tokens.shift();
  }
  return tokens.join(' ');
}

function getCoreTokens(name: string): string[] {
  return stripCommonPrefixes(name)
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

const CLASS_ALIASES: Array<{ match: RegExp; keyTokens: string[] }> = [
  { match: /(প্লে|play)/i, keyTokens: ['play', 'প্লে'] },
  { match: /(নার্সারি|নার্সারী|nursery)/i, keyTokens: ['nursery', 'নার্সারি', 'নার্সারী'] },
  { match: /(?:^|[\s,])(?:১ম|প্রথম|1st|class\s*1\b|one\b)/i, keyTokens: ['class-1', '১ম', 'প্রথম', 'class 1', '1'] },
  { match: /(?:^|[\s,])(?:২য়|২য়|দ্বিতীয়|দ্বিতীয়|2nd|class\s*2\b|two\b)/i, keyTokens: ['class-2', '২য়', '২য়', 'দ্বিতীয়', 'class 2', '2'] },
  { match: /(?:^|[\s,])(?:৩য়|৩য়|তৃতীয়|তৃতীয়|3rd|class\s*3\b|three\b)/i, keyTokens: ['class-3', '৩য়', '৩য়', 'তৃতীয়', 'class 3', '3'] },
  { match: /(?:^|[\s,])(?:৪র্থ|চতুর্থ|4th|class\s*4\b|four\b)/i, keyTokens: ['class-4', '৪র্থ', 'চতুর্থ', 'class 4', '4'] },
  { match: /(?:^|[\s,])(?:৫ম|পঞ্চম|5th|class\s*5\b|five\b)/i, keyTokens: ['class-5', '৫ম', 'পঞ্চম', 'class 5', '5'] },
  { match: /(?:^|[\s,])(?:৬ষ্ঠ|ষষ্ঠ|6th|class\s*6\b|six\b)/i, keyTokens: ['class-6', '৬ষ্ঠ', 'ষষ্ঠ', 'class 6', '6'] },
  { match: /(?:^|[\s,])(?:৭ম|সপ্তম|7th|class\s*7\b|seven\b)/i, keyTokens: ['class-7', '৭ম', 'সপ্তম', 'class 7', '7'] },
  { match: /(?:^|[\s,])(?:৮ম|অষ্টম|8th|class\s*8\b|eight\b)/i, keyTokens: ['class-8', '৮ম', 'অষ্টম', 'class 8', '8'] },
  { match: /(?:^|[\s,])(?:৯ম|নবম|9th|class\s*9\b|nine\b)/i, keyTokens: ['class-9', '৯ম', 'নবম', 'class 9', '9'] },
  { match: /(?:^|[\s,])(?:১০ম|দশম|10th|class\s*10\b|ten\b)/i, keyTokens: ['class-10', '১০ম', 'দশম', 'class 10', '10'] },
];

export function matchClassFromHeader(
  rawHeader: string,
  classes: AcademicClass[]
): AcademicClass | null {
  const norm = normalizeTextForMatch(rawHeader);
  if (!norm) return null;

  // 1. Direct name match
  for (const cls of classes) {
    const bn = normalizeTextForMatch(cls.nameBn);
    const en = normalizeTextForMatch(cls.nameEn);
    if ((bn && (norm === bn || norm.includes(bn) || bn.includes(norm))) || (en && (norm === en || norm.includes(en)))) {
      return cls;
    }
  }

  // 2. Alias match (e.g. "২য় শ্রেণি", "Class 1", "১ম")
  const latin = toLatinDigits(norm);
  for (const alias of CLASS_ALIASES) {
    if (alias.match.test(norm) || alias.match.test(latin)) {
      const idMatch = classes.find((c) => alias.keyTokens.includes(c.id.toLowerCase()));
      if (idMatch) return idMatch;
      const textMatch = classes.find((c) => {
        const bn = normalizeTextForMatch(c.nameBn);
        const en = normalizeTextForMatch(c.nameEn);
        return alias.keyTokens.some((tok) => bn.includes(tok) || en.includes(tok));
      });
      if (textMatch) return textMatch;
    }
  }
  return null;
}

const SUBJECT_SYNONYMS: Array<{ keys: string[]; targetTokens: string[] }> = [
  { keys: ['বাংলা', 'bangla', 'bengali'], targetTokens: ['বাংলা', 'bangla'] },
  { keys: ['গণিত', 'গনিত', 'অংক', 'অঙ্ক', 'math', 'mathematics'], targetTokens: ['গণিত', 'গনিত', 'math'] },
  { keys: ['ইংরেজি', 'ইংরেজী', 'english'], targetTokens: ['ইংরেজি', 'ইংরেজী', 'english'] },
  { keys: ['সাধারণ জ্ঞান', 'সাধারন জ্ঞান', 'জিকে', 'gk', 'general knowledge'], targetTokens: ['সাধারণ জ্ঞান', 'general knowledge', 'gk'] },
  { keys: ['কুরআন', 'কোরআন', 'quran', 'কায়দা', 'কায়দা', 'qaida', 'তাজবিদ', 'tajvid', 'tajweed'], targetTokens: ['কুরআন', 'quran'] },
  { keys: ['আকাইদ', 'আকাঈদ', 'ফিকহ', 'aqaid', 'akaid', 'fiqh'], targetTokens: ['আকাইদ', 'akaid', 'aqaid', 'ফিকহ', 'fiqh'] },
  { keys: ['আরবি', 'আরবী', 'arabic', 'দুরুসুল'], targetTokens: ['আরবি', 'arabic'] },
  { keys: ['বিজ্ঞান', 'science'], targetTokens: ['বিজ্ঞান', 'science'] },
  { keys: ['হাদিস', 'hadith'], targetTokens: ['হাদিস', 'hadith'] },
  { keys: ['বাওবি', 'বিশ্বপরিচয়', 'বিশ্বপরিচয়', 'সমাজ', 'bgs', 'global studies'], targetTokens: ['বিশ্বপরিচয়', 'bgs', 'global studies'] },
  { keys: ['আইসিটি', 'তথ্য', 'কম্পিউটার', 'ict'], targetTokens: ['আইসিটি', 'ict', 'তথ্য'] },
  { keys: ['কৃষি', 'কৃষিশিক্ষা', 'agriculture'], targetTokens: ['কৃষি', 'agriculture'] },
  { keys: ['দোয়া', 'দোয়া', 'আদব', 'dua', 'adab'], targetTokens: ['দোয়া', 'dua', 'আদব'] },
];

export function matchSubjectFromHeader(
  rawHeader: string,
  classSubjects: ExamSubject[]
): ExamSubject | null {
  const norm = normalizeTextForMatch(rawHeader);
  if (!norm || classSubjects.length === 0) return null;

  const wantsFirstPaper = /(১ম|1st|first|প্রথম)/i.test(toLatinDigits(norm));
  const wantsSecondPaper = /(২য়|২য়|2nd|second|দ্বিতীয়|দ্বিতীয়)/i.test(toLatinDigits(norm));

  const filterByPaper = (list: ExamSubject[]): ExamSubject[] => {
    if (wantsFirstPaper) {
      const p1 = list.filter((s) => /(১ম|1st|first)/i.test(normalizeTextForMatch(`${s.nameBn} ${s.nameEn}`)));
      if (p1.length > 0) return p1;
    }
    if (wantsSecondPaper) {
      const p2 = list.filter((s) => /(২য়|২য়|2nd|second)/i.test(normalizeTextForMatch(`${s.nameBn} ${s.nameEn}`)));
      if (p2.length > 0) return p2;
    }
    return list;
  };

  // 1. Exact match
  const exact = classSubjects.find(
    (s) => normalizeTextForMatch(s.nameBn) === norm || normalizeTextForMatch(s.nameEn) === norm
  );
  if (exact) return exact;

  // 2. Direct substring match
  const subMatches = filterByPaper(
    classSubjects.filter((s) => {
      const bn = normalizeTextForMatch(s.nameBn);
      const en = normalizeTextForMatch(s.nameEn);
      return (bn && (bn.includes(norm) || norm.includes(bn))) || (en && (en.includes(norm) || norm.includes(en)));
    })
  );
  if (subMatches.length === 1) return subMatches[0];
  if (subMatches.length > 1) return [...subMatches].sort((a, b) => a.order - b.order)[0];

  // 3. Synonym table match
  const relaxed = relaxedBengaliKey(norm);
  for (const syn of SUBJECT_SYNONYMS) {
    const headerHit = syn.keys.some(
      (k) => norm.includes(normalizeTextForMatch(k)) || relaxed.includes(relaxedBengaliKey(k))
    );
    if (!headerHit) continue;
    const candidates = filterByPaper(
      classSubjects.filter((s) => {
        const bn = normalizeTextForMatch(s.nameBn);
        const en = normalizeTextForMatch(s.nameEn);
        const rbn = relaxedBengaliKey(s.nameBn);
        return syn.targetTokens.some(
          (tok) => bn.includes(tok) || en.includes(tok) || rbn.includes(relaxedBengaliKey(tok))
        );
      })
    );
    if (candidates.length > 0) {
      return [...candidates].sort((a, b) => a.order - b.order)[0];
    }
  }

  return null;
}

function isAbsentToken(raw: string): boolean {
  const clean = normalizeTextForMatch(raw);
  return (
    clean === 'ab' ||
    clean === 'abs' ||
    clean === 'absent' ||
    clean === 'অনুপস্থিত' ||
    clean === 'অ' ||
    clean === 'অব' ||
    clean === 'অনু'
  );
}

function parseMarkToken(raw: string): ParsedMarkCell {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { rawToken: trimmed, value: null, isAbsent: false, isInvalid: true };
  if (isAbsentToken(trimmed)) {
    return { rawToken: trimmed, value: 0, isAbsent: true, isInvalid: false };
  }
  const latin = toLatinDigits(trimmed).replace(/[^\d.\-+]/g, '');
  if (!latin || !/^-?\d+(?:\.\d+)?$/.test(latin)) {
    return { rawToken: trimmed, value: null, isAbsent: false, isInvalid: true };
  }
  const num = Number(latin);
  if (!Number.isFinite(num) || num < 0) {
    return { rawToken: trimmed, value: null, isAbsent: false, isInvalid: true };
  }
  return { rawToken: trimmed, value: Math.round(num), isAbsent: false, isInvalid: false };
}

function isClassHeaderText(text: string): boolean {
  const norm = normalizeTextForMatch(text);
  if (!norm) return false;
  if (/(শ্রেণি|শ্রেণী|class)/i.test(norm)) return true;
  return /^(প্লে|নার্সারি|নার্সারী|play|nursery)$/i.test(norm);
}

function splitSubjectHeaderLine(line: string): string[] {
  return line
    .split(/\s*(?:[—–,\/|:;+\t]+|\s-\s|\sও\s)\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !/^(নাম|রোল|ক্রমিক|নং|sl|roll|name)$/i.test(normalizeTextForMatch(s)));
}

function looksLikeSubjectHeaderLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  // Student lines start with a serial number or contain numeric mark values
  if (/^[০-৯0-9]+\s*[।.|)\]]/.test(trimmed)) return false;
  const parts = splitSubjectHeaderLine(trimmed);
  if (parts.length === 0) return false;
  // If any part is purely numeric, it's probably a student row, not a header
  if (parts.some((p) => /^\d+$/.test(toLatinDigits(p)))) return false;
  return parts.every((p) => /[a-zA-Z\u0980-\u09FF]/.test(p));
}

/**
 * Splits accidentally concatenated WhatsApp/Messenger pastes such as:
 * "১ম শ্রেণিবাংলা — গণিত১। আবু হুজাইফা — ৮৯ — ৭৩২। তানভীর — ৯০ — ৮৭..."
 * Uses monotonic serial sequence detection so "৭৩২।" becomes "৭৩\n২।".
 */
function preprocessRawText(rawText: string): Array<{ text: string; autoSplit: boolean }> {
  const normalized = (rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '');

  const output: Array<{ text: string; autoSplit: boolean }> = [];
  for (const originalLine of normalized.split('\n')) {
    const trimmed = originalLine.trim();
    if (!trimmed) continue;

    // 1. Check if a class header is glued directly to subject header & first serial (e.g. "১ম শ্রেণিবাংলা — গণিত১। ...")
    let remaining = trimmed;
    let wasAutoSplit = false;

    const gluedClassMatch = remaining.match(
      /^((?:[০-৯0-9]+(?:ম|য়|য়|র্থ|ষ্ঠ)?|প্লে|নার্সারি|নার্সারী|প্রথম|দ্বিতীয়|দ্বিতীয়|তৃতীয়|তৃতীয়|চতুর্থ|পঞ্চম|ষষ্ঠ|সপ্তম|অষ্টম|নবম|দশম)\s*(?:শ্রেণি|শ্রেণী))\s*(.+)$/
    );
    if (gluedClassMatch && !/^[—–\-:]/.test(gluedClassMatch[2].trim())) {
      const afterClass = gluedClassMatch[2].trim();
      if (afterClass.length > 0 && !/^(এর|এ|-|—|–)/.test(afterClass)) {
        output.push({ text: gluedClassMatch[1].trim(), autoSplit: true });
        remaining = afterClass;
        wasAutoSplit = true;
      }
    }

    // 2. Check if line contains multiple student rows glued together with serial markers "১। ... ২। ... ৩। ..."
    const firstSerialMatch = remaining.match(/^(.*?)(?:^|\s|[^\d০-৯])([১1]\s*[।|])\s*/);
    if (!firstSerialMatch) {
      // Also check glued subject header right before "১।" (e.g. "বাংলা — গণিত১। আবু হুজাইফা...")
      const gluedSubjSerial = remaining.match(/^([^\d০-৯]+?)\s*([১1]\s*[।|].*)$/);
      if (gluedSubjSerial && !/^[০-৯0-9]/.test(remaining)) {
        output.push({ text: gluedSubjSerial[1].trim(), autoSplit: true });
        remaining = gluedSubjSerial[2].trim();
        wasAutoSplit = true;
      }
    } else if (firstSerialMatch[1].trim().length > 0 && !/^[০-৯0-9]+/.test(firstSerialMatch[1].trim())) {
      const beforeFirst = firstSerialMatch[1].trim();
      const restIdx = remaining.indexOf(firstSerialMatch[2]);
      if (restIdx > 0) {
        output.push({ text: beforeFirst, autoSplit: true });
        remaining = remaining.slice(restIdx).trim();
        wasAutoSplit = true;
      }
    }

    // Split sequential serial entries ONLY when the next serial matches expected = current + 1
    const latin = toLatinDigits(remaining);
    const startSerialMatch = latin.match(/^(\d+)\s*[।.|)\]]/);
    if (startSerialMatch) {
      let currentSerial = Number(startSerialMatch[1]);
      let cursor = 0;
      const pieces: string[] = [];

      while (cursor < remaining.length) {
        const nextSerial = currentSerial + 1;
        const nextBn = nextSerial
          .toString()
          .replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
        const restLatin = latin.slice(cursor + 1);
        // Find "<nextSerial>।" or "<nextSerial>|" or "<nextSerial>)" marker
        const pattern = new RegExp(`(${nextSerial}|${nextBn})\\s*[।|)]`);
        const m = restLatin.match(pattern);
        if (!m || m.index === undefined) {
          pieces.push(remaining.slice(cursor).trim());
          break;
        }
        const splitAt = cursor + 1 + m.index;
        // Guard against splitting mid-name when there's no separator or number before next serial
        pieces.push(remaining.slice(cursor, splitAt).trim());
        cursor = splitAt;
        currentSerial = nextSerial;
      }

      if (pieces.length > 1) {
        for (const p of pieces) {
          if (p) output.push({ text: p, autoSplit: true });
        }
        continue;
      }
    }

    output.push({ text: remaining, autoSplit: wasAutoSplit });
  }

  return output;
}

function parseStudentRow(
  line: string,
  expectedSubjectCount: number,
  autoSplit: boolean,
  rowId: string
): ParsedMarkListRow | null {
  let text = line.trim();
  if (!text) return null;

  let serial: number | null = null;
  const serialMatch = text.match(/^([০-৯0-9]+)\s*[।.|)\]]\s*(.+)$/);
  if (serialMatch) {
    serial = Number(toLatinDigits(serialMatch[1]));
    text = serialMatch[2].trim();
  }

  // Prefer delimiter-based splitting ("—", "–", "-", ",", "/", "|", "\t")
  const hasStrongDelim = /[—–,|/\t]|\s+-\s+/.test(text);
  let parts: string[] = [];

  if (hasStrongDelim) {
    parts = text
      .split(/\s*(?:[—–,|/\t]+|\s+-\s+)\s*/)
      .map((p) => p.trim())
      .filter(Boolean);
  } else {
    // Space-separated fallback: peel trailing numeric/absent tokens
    const tokens = text.split(/\s+/).filter(Boolean);
    const markTokens: string[] = [];
    while (tokens.length > 1) {
      const last = tokens[tokens.length - 1];
      if (isAbsentToken(last) || /^[০-৯0-9]+(?:\.[০-৯0-9]+)?$/.test(last)) {
        markTokens.unshift(tokens.pop()!);
      } else {
        break;
      }
    }
    if (markTokens.length > 0) {
      parts = [tokens.join(' '), ...markTokens];
    }
  }

  if (parts.length < 2) return null;

  // First non-pure-number part is the student name (handles optional roll column after serial).
  let nameIdx = 0;
  if (/^[০-৯0-9]+$/.test(parts[0]) && parts.length >= 3 && !/^[০-৯0-9]+$/.test(parts[1])) {
    if (serial === null) serial = Number(toLatinDigits(parts[0]));
    nameIdx = 1;
  }

  const rawName = parts[nameIdx].trim();
  if (!rawName || /^[০-৯0-9]+$/.test(rawName)) return null;

  const rawMarks = parts.slice(nameIdx + 1);
  if (rawMarks.length === 0) return null;

  const cells = rawMarks.map(parseMarkToken);
  // A line without a leading serial number is only a student row if at least one
  // column after the name is a valid number or absent marker. Otherwise a subject
  // header like "গণিত — সাধারণ জ্ঞান" would be misread as a student row.
  const hasRealMark = cells.some((c) => !c.isInvalid && (c.value !== null || c.isAbsent));
  if (serial === null && !hasRealMark) return null;

  // Pad missing cells only when fewer marks than headers
  while (expectedSubjectCount > 0 && cells.length < expectedSubjectCount) {
    cells.push({ rawToken: '', value: null, isAbsent: false, isInvalid: true });
  }

  return {
    id: rowId,
    rawLine: line,
    serial: Number.isFinite(serial) ? serial : null,
    rawName,
    cells,
    autoSplit,
  };
}

/** Parses pasted raw text into class/subject sections and student mark rows. */
export function parseMarkListText(
  rawText: string,
  classes: AcademicClass[],
  examSubjects: ExamSubject[],
  defaultClassId: string | null
): ParsedClassSection[] {
  const lines = preprocessRawText(rawText);
  const sections: ParsedClassSection[] = [];
  let sectionCounter = 0;
  let rowCounter = 0;

  const getCurrentSection = (): ParsedClassSection | null =>
    sections.length > 0 ? sections[sections.length - 1] : null;

  const ensureSection = (rawClassHeader: string, classId: string | null): ParsedClassSection => {
    sectionCounter += 1;
    const sec: ParsedClassSection = {
      id: `sec-${sectionCounter}`,
      rawClassHeader,
      rawSubjectHeaders: [],
      classId,
      subjectIds: [],
      excludedSubjectIndexes: [],
      rows: [],
    };
    sections.push(sec);
    return sec;
  };

  const applySubjectHeaders = (sec: ParsedClassSection, headers: string[]) => {
    sec.rawSubjectHeaders = headers;
    const classSubjs = sec.classId
      ? examSubjects.filter((s) => s.classId === sec.classId)
      : [];
    sec.subjectIds = headers.map((h) => matchSubjectFromHeader(h, classSubjs)?.id ?? null);
  };

  for (const item of lines) {
    const line = item.text.trim();
    if (!line) continue;

    // 1. Class header line?
    if (isClassHeaderText(line)) {
      const matchedClass = matchClassFromHeader(line, classes);
      // Could also have subjects on same line after ":" or "—"
      const colonSplit = line.split(/[:—–]/);
      const clsPart = colonSplit[0].trim();
      const matchedFromPart = matchedClass || matchClassFromHeader(clsPart, classes);
      const sec = ensureSection(clsPart, matchedFromPart?.id ?? defaultClassId);
      if (colonSplit.length > 1) {
        const rest = colonSplit.slice(1).join('—').trim();
        if (rest && looksLikeSubjectHeaderLine(rest)) {
          applySubjectHeaders(sec, splitSubjectHeaderLine(rest));
        }
      }
      continue;
    }

    const activeSec = getCurrentSection();

    // 2. Try parsing as a student row
    const maybeRow = parseStudentRow(
      line,
      activeSec ? activeSec.rawSubjectHeaders.length : 0,
      item.autoSplit,
      `row-${rowCounter + 1}`
    );

    if (maybeRow) {
      rowCounter += 1;
      const target = activeSec || ensureSection('', defaultClassId);
      // If no subject header existed yet, infer generic columns ("বিষয় ১", "বিষয় ২"...)
      if (target.rawSubjectHeaders.length === 0) {
        const colCount = maybeRow.cells.length;
        target.rawSubjectHeaders = Array.from(
          { length: colCount },
          (_, idx) => `বিষয় ${idx + 1}`
        );
        target.subjectIds = Array.from({ length: colCount }, () => null);
      } else if (maybeRow.cells.length > target.rawSubjectHeaders.length) {
        // Keep headers aligned if a row unexpectedly had an extra numeric column
        for (let i = target.rawSubjectHeaders.length; i < maybeRow.cells.length; i += 1) {
          target.rawSubjectHeaders.push(`বিষয় ${i + 1}`);
          target.subjectIds.push(null);
        }
      }
      target.rows.push(maybeRow);
      continue;
    }

    // 3. Otherwise treat as a subject header line
    if (looksLikeSubjectHeaderLine(line)) {
      const headers = splitSubjectHeaderLine(line);
      if (headers.length > 0) {
        const target =
          !activeSec || activeSec.rows.length > 0
            ? ensureSection('', activeSec?.classId ?? defaultClassId)
            : activeSec;
        applySubjectHeaders(target, headers);
      }
    }
  }

  return sections.filter((s) => s.rows.length > 0);
}

/** Matches a raw student name strictly inside a given class's student roster. */
export function matchStudentInClass(
  rawName: string,
  classStudents: StudentAdmission[]
): { status: MatchStatus; candidates: StudentCandidate[]; winnerId: string | null } {
  const normRaw = normalizeTextForMatch(rawName);
  const strippedRaw = stripCommonPrefixes(rawName);
  const relaxedRaw = relaxedBengaliKey(strippedRaw);
  const rawTokens = getCoreTokens(rawName);

  if (!normRaw || classStudents.length === 0) {
    return { status: 'unmatched', candidates: [], winnerId: null };
  }

  const candidates: StudentCandidate[] = [];

  for (const student of classStudents) {
    const bnNorm = normalizeTextForMatch(student.nameBn);
    const enNorm = normalizeTextForMatch(student.nameEn || '');
    const bnStripped = stripCommonPrefixes(student.nameBn);
    const enStripped = stripCommonPrefixes(student.nameEn || '');
    const bnRelaxed = relaxedBengaliKey(bnStripped);
    const stuTokens = [...getCoreTokens(student.nameBn), ...getCoreTokens(student.nameEn || '')];

    let bestScore = 0;
    let reason: StudentCandidate['reason'] = 'partial';

    if (
      normRaw === bnNorm ||
      normRaw === enNorm ||
      strippedRaw === bnStripped ||
      (enStripped && strippedRaw === enStripped)
    ) {
      bestScore = 100;
      reason = 'exact';
    } else if (
      stuTokens.some((t) => t === strippedRaw) ||
      (rawTokens.length === 1 && stuTokens.includes(rawTokens[0]))
    ) {
      bestScore = 90;
      reason = 'token';
    } else if (
      rawTokens.length >= 2 &&
      rawTokens.every((rt) =>
        stuTokens.some((st) => st === rt || relaxedBengaliKey(st) === relaxedBengaliKey(rt))
      )
    ) {
      bestScore = 88;
      reason = 'multi_token';
    } else if (
      relaxedRaw.length >= 2 &&
      (bnRelaxed === relaxedRaw ||
        bnRelaxed.split(' ').some((t) => t === relaxedRaw) ||
        (rawTokens.length >= 1 &&
          rawTokens.every((rt) => {
            const rrt = relaxedBengaliKey(rt);
            return rrt.length >= 2 && bnRelaxed.includes(rrt);
          })))
    ) {
      bestScore = 78;
      reason = 'fuzzy';
    } else if (
      strippedRaw.length >= 2 &&
      (bnNorm.includes(strippedRaw) ||
        (enNorm && enNorm.includes(strippedRaw)) ||
        (bnStripped.length >= 3 && strippedRaw.includes(bnStripped)))
    ) {
      bestScore = 65;
      reason = 'partial';
    } else if (
      rawTokens.length >= 1 &&
      rawTokens.some(
        (rt) => rt.length >= 3 && stuTokens.some((st) => st.includes(rt) || rt.includes(st))
      )
    ) {
      bestScore = 58;
      reason = 'partial';
    }

    if (bestScore > 0) {
      candidates.push({ student, score: bestScore, reason });
    }
  }

  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      (a.student.classRoll ?? 9999) - (b.student.classRoll ?? 9999)
  );

  if (candidates.length === 0) {
    return { status: 'unmatched', candidates: [], winnerId: null };
  }
  if (candidates.length === 1) {
    return {
      status: 'matched',
      candidates,
      winnerId: candidates[0].student.id,
    };
  }
  const top = candidates[0];
  const second = candidates[1];
  if (top.score >= 88 && top.score - second.score >= 10) {
    return {
      status: 'matched',
      candidates: candidates.slice(0, 6),
      winnerId: top.student.id,
    };
  }
  // Ambiguous — ask user "কোনজন?"
  return {
    status: 'ambiguous',
    candidates: candidates.filter((c) => top.score - c.score <= 20).slice(0, 8),
    winnerId: null,
  };
}

/** Validates row mark strings, over-max flags, previous saved marks, and duplicate students. */
export function recomputeSectionValidation(
  section: ResolvedClassSection,
  examSubjects: ExamSubject[],
  existingResults: ExamResult[],
  examYear: string,
  term: ExamTerm,
  editableClassIds: string[] | null
): ResolvedClassSection {
  const year = normalizeExamYear(examYear);
  const classSubjMap = new Map<string, ExamSubject>();
  for (const s of examSubjects) {
    if (s.classId === section.classId) classSubjMap.set(s.id, s);
  }

  const resultsByStu = new Map<string, ExamResult>();
  for (const r of existingResults) {
    if (
      r.classId === section.classId &&
      normalizeExamYear(r.examYear) === year &&
      resultTerm(r) === term
    ) {
      resultsByStu.set(r.studentId, r);
    }
  }

  const studentCounts = new Map<string, number>();
  for (const row of section.rows) {
    if (row.included && row.selectedStudentId) {
      studentCounts.set(
        row.selectedStudentId,
        (studentCounts.get(row.selectedStudentId) ?? 0) + 1
      );
    }
  }

  const rows = section.rows.map((row) => {
    const existingRes = row.selectedStudentId
      ? resultsByStu.get(row.selectedStudentId)
      : undefined;

    const overMaxFlags: boolean[] = [];
    const invalidFlags: boolean[] = [];
    const absentFlags: boolean[] = [];
    const previousMarks: Array<number | null> = [];

    section.subjectIds.forEach((subjId, idx) => {
      const excluded = section.excludedSubjectIndexes.includes(idx);
      const rawStr = (row.editedValues[idx] ?? '').trim();
      const subj = subjId ? classSubjMap.get(subjId) : undefined;
      const prevEntry = subjId ? existingRes?.marksBySubject?.[subjId] : undefined;
      previousMarks.push(prevEntry ? Number(prevEntry.total ?? 0) : null);

      if (excluded || !subjId) {
        overMaxFlags.push(false);
        invalidFlags.push(false);
        absentFlags.push(false);
        return;
      }

      if (!rawStr) {
        overMaxFlags.push(false);
        invalidFlags.push(true);
        absentFlags.push(false);
        return;
      }

      const parsed = parseMarkToken(rawStr);
      absentFlags.push(parsed.isAbsent);
      invalidFlags.push(parsed.isInvalid);
      overMaxFlags.push(
        Boolean(subj && parsed.value !== null && parsed.value > subj.fullMarks)
      );
    });

    const duplicateStudent = Boolean(
      row.included &&
        row.selectedStudentId &&
        (studentCounts.get(row.selectedStudentId) ?? 0) > 1
    );

    return {
      ...row,
      overMaxFlags,
      invalidFlags,
      absentFlags,
      previousMarks,
      duplicateStudent,
    };
  });

  const hasPermission = Boolean(
    section.classId &&
      (!editableClassIds || editableClassIds.includes(section.classId))
  );

  return {
    ...section,
    rows,
    hasPermission,
  };
}

/** Full parse + match pass over raw pasted text (100% local, 0 Firestore reads). */
export function resolveMarkList(input: {
  rawText: string;
  classes: AcademicClass[];
  students: StudentAdmission[];
  enrollmentHistory?: StudentEnrollmentHistory[];
  examSubjects: ExamSubject[];
  existingResults: ExamResult[];
  examYear: string;
  term: ExamTerm;
  defaultClassId: string | null;
  editableClassIds: string[] | null;
}): ResolvedClassSection[] {
  const {
    rawText,
    classes,
    students,
    enrollmentHistory = [],
    examSubjects,
    existingResults,
    examYear,
    term,
    defaultClassId,
    editableClassIds,
  } = input;

  const parsedSections = parseMarkListText(
    rawText,
    classes,
    examSubjects,
    defaultClassId
  );

  return parsedSections.map((sec) => {
    const classStudents = sec.classId
      ? resolveCohortForClassYear({
          classId: sec.classId,
          academicYear: examYear,
          students,
          enrollmentHistory,
        })
      : [];

    const rows: ResolvedMarkListRow[] = sec.rows.map((r) => {
      const m = matchStudentInClass(r.rawName, classStudents);
      const editedValues = sec.rawSubjectHeaders.map((_, idx) => {
        const cell = r.cells[idx];
        if (!cell) return '';
        if (cell.isAbsent) return 'Ab';
        if (cell.value !== null) return String(cell.value);
        return cell.rawToken;
      });
      return {
        ...r,
        status: m.status,
        selectedStudentId: m.winnerId,
        candidates: m.candidates,
        duplicateStudent: false,
        included: m.status === 'matched',
        editedValues,
        previousMarks: sec.rawSubjectHeaders.map(() => null),
        overMaxFlags: sec.rawSubjectHeaders.map(() => false),
        invalidFlags: sec.rawSubjectHeaders.map(() => false),
        absentFlags: sec.rawSubjectHeaders.map(() => false),
      };
    });

    return recomputeSectionValidation(
      {
        ...sec,
        rows,
        hasPermission: true,
      },
      examSubjects,
      existingResults,
      examYear,
      term,
      editableClassIds
    );
  });
}

export interface PreparedBatchPayload {
  entries: Array<{
    result: Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'>;
    studentName: string;
    changedSubjectIds?: string[];
  }>;
  studentCount: number;
  skippedCount: number;
  overwriteCount: number;
  classBreakdown: Array<{ classId: string; classNameBn: string; count: number }>;
  estimatedWrites: number;
  blockingErrors: string[];
}

/**
 * Builds ONE safe, merged batch payload across all resolved classes and subjects.
 * Preserves all existing untouched subject marks and never auto-publishes results.
 */
export function buildBatchFromResolvedSections(input: {
  sections: ResolvedClassSection[];
  classes: AcademicClass[];
  students: StudentAdmission[];
  examSubjects: ExamSubject[];
  existingResults: ExamResult[];
  examYear: string;
  term: ExamTerm;
  examTitle: string;
  examSchedules?: ExamScheduleEntry[];
  todayDateKey?: string;
  adminLockOverride?: boolean;
}): PreparedBatchPayload {
  const {
    sections,
    classes,
    students,
    examSubjects,
    existingResults,
    examYear,
    term,
    examTitle,
    examSchedules = [],
    todayDateKey,
    adminLockOverride = false,
  } = input;

  const year = normalizeExamYear(examYear);
  const studentById = new Map<string, StudentAdmission>(
    students.map((s) => [s.id, s])
  );
  const classById = new Map<string, AcademicClass>(classes.map((c) => [c.id, c]));

  const existingResultMap = new Map<string, ExamResult>();
  for (const r of existingResults) {
    if (normalizeExamYear(r.examYear) === year && resultTerm(r) === term) {
      existingResultMap.set(`${r.classId}::${r.studentId}`, r);
    }
  }

  // Merge all subject updates for each (classId, studentId) into ONE document.
  const mergedMarksByKey = new Map<
    string,
    {
      classId: string;
      student: StudentAdmission;
      existingResult?: ExamResult;
      nextMarks: Record<string, SubjectMarkEntry>;
      changedSubjectIds: Set<string>;
      overwroteAny: boolean;
    }
  >();

  let skippedCount = 0;
  let overwriteCount = 0;
  const blockingErrors: string[] = [];

  for (const sec of sections) {
    if (!sec.classId) {
      if (sec.rows.some((r) => r.included)) {
        blockingErrors.push(
          `${sec.rawClassHeader || 'একটি অংশ'}-এর শ্রেণি নির্বাচন করা হয়নি।`
        );
      }
      continue;
    }

    const activeColumns = sec.subjectIds
      .map((subjId, idx) => ({
        idx,
        subjId,
        excluded: sec.excludedSubjectIndexes.includes(idx),
      }))
      .filter((c) => !c.excluded);

    const includedRows = sec.rows.filter((r) => r.included);
    if (includedRows.length === 0) {
      skippedCount += sec.rows.length;
      continue;
    }

    if (!sec.hasPermission) {
      blockingErrors.push(
        `${classById.get(sec.classId)?.nameBn || sec.classId}-এর নম্বর পরিবর্তনের অনুমতি আপনার নেই।`
      );
      continue;
    }

    if (activeColumns.length === 0) {
      skippedCount += sec.rows.length;
      continue;
    }

    const classSubjMap = new Map<string, ExamSubject>(
      examSubjects.filter((s) => s.classId === sec.classId).map((s) => [s.id, s])
    );

    for (const col of activeColumns) {
      if (!col.subjId || !classSubjMap.has(col.subjId)) {
        blockingErrors.push(
          `${classById.get(sec.classId)?.nameBn || sec.classId}: "${sec.rawSubjectHeaders[col.idx]}" বিষয়টি তালিকা থেকে মেলাতে হবে অথবা বাদ দিতে হবে।`
        );
      }
    }

    for (const row of sec.rows) {
      if (!row.included) {
        skippedCount += 1;
        continue;
      }
      if (!row.selectedStudentId) {
        blockingErrors.push(`"${row.rawName}" — শিক্ষার্থী নির্বাচন করুন অথবা টিক তুলে বাদ দিন।`);
        continue;
      }
      if (row.duplicateStudent) {
        blockingErrors.push(`"${row.rawName}" — একই শ্রেণিতে এই শিক্ষার্থী দুইবার নির্বাচিত হয়েছে।`);
        continue;
      }
      const stu = studentById.get(row.selectedStudentId);
      if (!stu) {
        skippedCount += 1;
        continue;
      }
      if (
        isStudentMarksLockedForExam(stu, {
          examYear: year,
          classId: sec.classId,
          examSchedules,
          todayDateKey,
          adminOverride: adminLockOverride,
        })
      ) {
        blockingErrors.push(
          `${stu.nameBn} (${classById.get(sec.classId)?.nameBn || sec.classId}): ${formatNumber(year, 'bn')} শিক্ষাবর্ষে উত্তীর্ণ শিক্ষার্থীর নম্বর প্রথম সাময়িক পরীক্ষার নির্ধারিত তারিখ পর্যন্ত লক আছে।`
        );
        continue;
      }

      const key = `${sec.classId}::${stu.id}`;
      let bundle = mergedMarksByKey.get(key);
      if (!bundle) {
        const existingResult = existingResultMap.get(key);
        bundle = {
          classId: sec.classId,
          student: stu,
          existingResult,
          nextMarks: { ...(existingResult?.marksBySubject || {}) },
          changedSubjectIds: new Set<string>(),
          overwroteAny: false,
        };
        mergedMarksByKey.set(key, bundle);
      }

      for (const col of activeColumns) {
        if (!col.subjId) continue;
        const subj = classSubjMap.get(col.subjId);
        if (!subj) continue;
        const parsed = parseMarkToken(row.editedValues[col.idx] ?? '');
        if (parsed.isInvalid || parsed.value === null) {
          blockingErrors.push(
            `${stu.nameBn} (${subj.nameBn}): সঠিক নম্বর দিন অথবা সারিটি বাদ দিন।`
          );
          continue;
        }
        if (parsed.value > subj.fullMarks) {
          blockingErrors.push(
            `${stu.nameBn} (${subj.nameBn}): পূর্ণমান ${subj.fullMarks}-এর বেশি (${parsed.value}) দেওয়া যাবে না।`
          );
          continue;
        }

        const prevEntry = bundle.nextMarks[subj.id];
        if (prevEntry && Number(prevEntry.total ?? 0) !== parsed.value) {
          bundle.overwroteAny = true;
        }
        bundle.nextMarks[subj.id] = subjectEntryFromTotal(subj, parsed.value);
        bundle.changedSubjectIds.add(subj.id);
      }
    }
  }

  const classCountMap = new Map<string, number>();
  const entries: PreparedBatchPayload['entries'] = [];

  for (const bundle of mergedMarksByKey.values()) {
    if (bundle.overwroteAny) overwriteCount += 1;
    const classSubjects = examSubjects
      .filter((s) => s.classId === bundle.classId)
      .sort((a, b) => a.order - b.order);
    const summary = calculateStudentExamSummary(classSubjects, bundle.nextMarks);

    entries.push({
      studentName: bundle.student.nameBn,
      changedSubjectIds: Array.from(bundle.changedSubjectIds),
      result: {
        studentId: bundle.student.id,
        classId: bundle.classId,
        examYear: year,
        term,
        examTitle,
        marksBySubject: bundle.nextMarks,
        totalObtained: summary.totalObtained,
        totalFullMarks: summary.totalFullMarks,
        gpa: summary.gpa,
        letterGrade: summary.letterGrade,
        passed: summary.passed,
        // Safety: NEVER auto-publish results; preserve existing published state only.
        published: bundle.existingResult?.published ?? false,
        meritPosition: bundle.existingResult?.meritPosition ?? null,
      },
    });
    classCountMap.set(
      bundle.classId,
      (classCountMap.get(bundle.classId) ?? 0) + 1
    );
  }

  const classBreakdown = Array.from(classCountMap.entries()).map(
    ([classId, count]) => ({
      classId,
      classNameBn: classById.get(classId)?.nameBn || classId,
      count,
    })
  );

  return {
    entries,
    studentCount: entries.length,
    skippedCount,
    overwriteCount,
    classBreakdown,
    estimatedWrites: entries.length > 0 ? entries.length + 2 : 0, // +1 dailyLog +1 activityLog
    blockingErrors: Array.from(new Set(blockingErrors)),
  };
}
