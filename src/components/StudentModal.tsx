import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, MapPin, Phone, ShieldAlert, X } from 'lucide-react';
import {
  BLOOD_GROUP_OPTIONS,
  computeDocStatus,
  formatNumber,
  getApplicableDocs,
  getNextClassRoll,
  GUARDIAN_RELATION_OPTIONS,
  toLatinDigits,
  UI_TEXT,
} from '../lib/i18n';
import {
  FIELD_LIMITS,
  type AcademicClass,
  type DocumentType,
  type LangMode,
  type StudentAdmission,
  type StudentFormPayload,
  type StudentType,
} from '../types/madrasa';

interface StudentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (payload: StudentFormPayload, existingId: string | null) => Promise<void>;
  onDelete?: (studentId: string) => Promise<void>;
  canDelete?: boolean;
  studentToEdit: StudentAdmission | null;
  classes: AcademicClass[];
  editableClassIds: string[] | null; // null = all classes allowed
  allStudents: StudentAdmission[];
  docTypes: DocumentType[];
  academicYear: string;
  defaultClassId?: string;
  lang: LangMode;
}

export function StudentModal({
  isOpen,
  onClose,
  onSave,
  onDelete,
  canDelete = false,
  studentToEdit,
  classes,
  editableClassIds,
  allStudents,
  docTypes,
  academicYear,
  defaultClassId,
  lang,
}: StudentModalProps) {
  const t = UI_TEXT[lang];
  const allowedClasses = useMemo(() => {
    const sorted = [...classes].sort((a, b) => a.order - b.order);
    if (!editableClassIds) return sorted;
    return sorted.filter((c) => editableClassIds.includes(c.id));
  }, [classes, editableClassIds]);

  const [studentType, setStudentType] = useState<StudentType>('new');
  const [admissionNo, setAdmissionNo] = useState('');
  const [classRoll, setClassRoll] = useState('1');
  const [nameBn, setNameBn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [birthRegNo, setBirthRegNo] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [classId, setClassId] = useState('');
  const [section, setSection] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianRelation, setGuardianRelation] = useState('পিতা');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [guardianPhone2, setGuardianPhone2] = useState('');
  const [address, setAddress] = useState('');
  const [admissionDate, setAdmissionDate] = useState('');
  const [submittedDocIds, setSubmittedDocIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Protected inside-modal Danger Zone state (hidden by default)
  const [showAdvancedZone, setShowAdvancedZone] = useState(false);
  const [confirmDeleteStep, setConfirmDeleteStep] = useState<0 | 1>(0);
  const [deleting, setDeleting] = useState(false);

  const computeSuggestedRoll = (targetClassId: string, type: StudentType): number => {
    const cls = classes.find((c) => c.id === targetClassId);
    const inClass = allStudents.filter((s) => s.classId === targetClassId);
    if (type === 'new') {
      return getNextClassRoll(cls, inClass);
    }
    const existingRolls = inClass
      .filter((s) => s.studentType === 'existing')
      .map((s) => s.classRoll || 0);
    return (existingRolls.length > 0 ? Math.max(...existingRolls) : 0) + 1;
  };

  useEffect(() => {
    if (!isOpen) return;
    setShowAdvancedZone(false);
    setConfirmDeleteStep(0);
    setDeleting(false);

    if (studentToEdit) {
      setStudentType(studentToEdit.studentType || 'new');
      setAdmissionNo(studentToEdit.admissionNo);
      setClassRoll(String(studentToEdit.classRoll ?? 1));
      setNameBn(studentToEdit.nameBn);
      setNameEn(studentToEdit.nameEn);
      setFatherName(studentToEdit.fatherName || '');
      setMotherName(studentToEdit.motherName || '');
      setBirthDate(studentToEdit.birthDate || '');
      setBirthRegNo(studentToEdit.birthRegNo || '');
      setBloodGroup(studentToEdit.bloodGroup || '');
      setClassId(studentToEdit.classId);
      setSection(studentToEdit.section);
      setGuardianName(studentToEdit.guardianName);
      setGuardianRelation(studentToEdit.guardianRelation || 'পিতা');
      setGuardianPhone(studentToEdit.guardianPhone);
      setGuardianPhone2(studentToEdit.guardianPhone2 || '');
      setAddress(studentToEdit.address || '');
      setAdmissionDate(studentToEdit.admissionDate);
      setSubmittedDocIds(studentToEdit.submittedDocIds);
      setNotes(studentToEdit.notes);
    } else {
      const initClassId = defaultClassId || allowedClasses[0]?.id || 'play';
      const nextRoll = computeSuggestedRoll(initClassId, 'new');
      const clsObj = classes.find((c) => c.id === initClassId);
      setStudentType('new');
      setClassId(initClassId);
      setClassRoll(String(nextRoll));
      setAdmissionNo(
        `${academicYear}-${String(clsObj?.order ?? 1).padStart(2, '0')}${String(nextRoll).padStart(3, '0')}`
      );
      setNameBn('');
      setNameEn('');
      setFatherName('');
      setMotherName('');
      setBirthDate('');
      setBirthRegNo('');
      setBloodGroup('');
      setSection('');
      setGuardianName('');
      setGuardianRelation('পিতা');
      setGuardianPhone('');
      setGuardianPhone2('');
      setAddress('');
      setAdmissionDate(new Date().toISOString().slice(0, 10));
      setSubmittedDocIds([]);
      setNotes('');
    }
    setError(null);
  }, [isOpen, studentToEdit, defaultClassId]);

  if (!isOpen) return null;

  const handleClassChange = (nextClassId: string) => {
    setClassId(nextClassId);
    if (!studentToEdit) {
      const nextRoll = computeSuggestedRoll(nextClassId, studentType);
      const clsObj = classes.find((c) => c.id === nextClassId);
      setClassRoll(String(nextRoll));
      setAdmissionNo(
        `${academicYear}-${String(clsObj?.order ?? 1).padStart(2, '0')}${String(nextRoll).padStart(3, '0')}`
      );
    }
  };

  const handleTypeChange = (nextType: StudentType) => {
    setStudentType(nextType);
    if (!studentToEdit) {
      const nextRoll = computeSuggestedRoll(classId, nextType);
      setClassRoll(String(nextRoll));
    }
  };

  const applicableDocs = getApplicableDocs(docTypes, classId);
  const status = computeDocStatus(submittedDocIds, applicableDocs, studentType);
  const selectedClassObj = classes.find((c) => c.id === classId);
  const parsedRollNum = Math.max(1, parseInt(classRoll, 10) || 0);

  const duplicateRollStudent = useMemo(() => {
    if (!classId || parsedRollNum <= 0) return null;
    return (
      allStudents.find(
        (s) =>
          s.classId === classId &&
          s.classRoll === parsedRollNum &&
          (!studentToEdit || s.id !== studentToEdit.id)
      ) || null
    );
  }, [allStudents, classId, parsedRollNum, studentToEdit]);

  const nextAvailableRoll = useMemo(() => {
    if (!classId) return 1;
    const cls = classes.find((c) => c.id === classId);
    const inClass = allStudents.filter((s) => s.classId === classId);
    if (studentType === 'new') return getNextClassRoll(cls, inClass);
    const used = new Set(inClass.map((s) => s.classRoll || 0));
    let candidate = 1;
    while (used.has(candidate)) candidate += 1;
    return candidate;
  }, [allStudents, classId, classes, studentType]);

  const toggleDoc = (docId: string) => {
    setSubmittedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedRoll = Math.max(1, parseInt(classRoll, 10) || 1);
    const digitsOnlyPhone = toLatinDigits(guardianPhone).replace(/\D/g, '');
    if (
      !admissionNo.trim() ||
      !nameBn.trim() ||
      !fatherName.trim() ||
      !motherName.trim() ||
      !birthDate.trim() ||
      !classId ||
      !guardianName.trim() ||
      !guardianRelation.trim() ||
      digitsOnlyPhone.length < 10 ||
      digitsOnlyPhone === '01700000000' ||
      !address.trim()
    ) {
      setError(
        lang === 'bn'
          ? 'অনুগ্রহ করে রোল, ভর্তি নং, শিক্ষার্থীর নাম, পিতার নাম, মাতার নাম, জন্ম তারিখ, শ্রেণি, অভিভাবকের নাম, সম্পর্ক, সঠিক মোবাইল নম্বর (কমপক্ষে ১০ সংখ্যা) এবং পূর্ণ ঠিকানা দিন।'
          : 'All essential fields are required: Roll, Admission No, Student Name, Father & Mother Name, Date of Birth, Class, Guardian Name & Relation, valid Mobile Number, and Full Address.'
      );
      return;
    }

    if (duplicateRollStudent) {
      setError(
        lang === 'bn'
          ? `এই শ্রেণিতে রোল ${formatNumber(parsedRoll, 'bn')} আগে থেকেই "${duplicateRollStudent.nameBn}"-এর নামে নিবন্ধিত আছে। অনুগ্রহ করে অন্য একটি খালি রোল দিন।`
          : `Roll ${parsedRoll} is already assigned to "${duplicateRollStudent.nameEn || duplicateRollStudent.nameBn}" in this class. Please choose a unique roll.`
      );
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          admissionNo: admissionNo.trim(),
          classRoll: parsedRoll,
          studentType,
          nameBn: nameBn.trim(),
          nameEn: nameEn.trim(),
          fatherName: fatherName.trim(),
          motherName: motherName.trim(),
          birthDate: birthDate.trim(),
          birthRegNo: birthRegNo.trim(),
          bloodGroup: bloodGroup.trim(),
          classId,
          section: section.trim(),
          guardianName: guardianName.trim(),
          guardianRelation: guardianRelation.trim(),
          guardianPhone: guardianPhone.trim(),
          guardianPhone2: guardianPhone2.trim(),
          address: address.trim(),
          admissionDate: admissionDate || new Date().toISOString().slice(0, 10),
          submittedDocIds,
          notes: notes.trim(),
        },
        studentToEdit ? studentToEdit.id : null
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save student record');
    } finally {
      setSaving(false);
    }
  };

  const handleProtectedDelete = async () => {
    if (!studentToEdit || !onDelete) return;
    setDeleting(true);
    setError(null);
    try {
      await onDelete(studentToEdit.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete student record');
      setDeleting(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl my-4 sm:my-8 overflow-hidden shadow-xl">
        <div className="px-5 sm:px-6 py-4 bg-[#092C44] text-white flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold">
              {studentToEdit
                ? lang === 'bn'
                  ? 'শিক্ষার্থীর তথ্য, অভিভাবক ও ডকুমেন্ট সম্পাদনা'
                  : 'Edit Student, Guardian & Documents'
                : lang === 'bn'
                  ? 'নতুন শিক্ষার্থী ভর্তি / পূর্ববর্তী এন্ট্রি'
                  : 'New Admission / Existing Student Entry'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {lang === 'bn'
                ? 'পূর্ববর্তী শিক্ষার্থীদের পরের রোল থেকেই নতুন ভর্তির রোল স্বয়ংক্রিয়ভাবে নির্ধারিত হয়'
                : 'New admission rolls continue sequentially right after existing class students'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label={t.cancel}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Class, Category & Roll */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#092C44]">
                {lang === 'bn' ? '১. শ্রেণি, ধরন ও রোল নির্ধারণ' : '1. Class, Category & Roll'}
              </h3>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => handleTypeChange('new')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    studentType === 'new'
                      ? 'bg-[#092C44] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'bn' ? 'নতুন ভর্তি' : 'New Admission'}
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeChange('existing')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    studentType === 'existing'
                      ? 'bg-[#092C44] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'bn' ? 'পূর্ববর্তী (পুরোনো)' : 'Continuing'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {lang === 'bn' ? 'শ্রেণি নির্বাচন করুন *' : 'Class *'}
                </label>
                <select
                  value={classId}
                  onChange={(e) => handleClassChange(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                >
                  {allowedClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {lang === 'bn' ? cls.nameBn : cls.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.classRoll} *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={5000}
                  value={classRoll}
                  onChange={(e) => setClassRoll(e.target.value)}
                  className={`w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular font-bold bg-white border rounded-lg focus:outline-none ${
                    duplicateRollStudent
                      ? 'border-red-400 text-red-700 focus:border-red-600'
                      : 'border-slate-200 text-[#092C44] focus:border-[#092C44]'
                  }`}
                />
                {selectedClassObj && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    {lang === 'bn'
                      ? `পূর্ববর্তী নিবন্ধিত: ${formatNumber(
                          allStudents.filter(
                            (s) => s.classId === selectedClassObj.id && s.studentType === 'existing'
                          ).length,
                          'bn'
                        )} জন`
                      : `Verified Prev: ${
                          allStudents.filter(
                            (s) => s.classId === selectedClassObj.id && s.studentType === 'existing'
                          ).length
                        }`}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {lang === 'bn' ? 'ভর্তি নং / আইডি *' : 'Admission No *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.ADMISSION_NO_MAX}
                  value={admissionNo}
                  onChange={(e) => setAdmissionNo(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {lang === 'bn' ? 'শাখা / শিফট' : 'Section'}
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.SECTION_MAX}
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: ক / সকাল' : 'e.g. A / Morning'}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>
            </div>

            {duplicateRollStudent && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                <span className="font-medium">
                  {lang === 'bn'
                    ? `রোল ${formatNumber(parsedRollNum, 'bn')} ইতিমধ্যে "${duplicateRollStudent.nameBn}"-এর নামে আছে।`
                    : `Roll ${parsedRollNum} is already assigned to "${duplicateRollStudent.nameEn || duplicateRollStudent.nameBn}".`}
                </span>
                <button
                  type="button"
                  onClick={() => setClassRoll(String(nextAvailableRoll))}
                  className="px-3 py-1.5 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                >
                  {lang === 'bn'
                    ? `খালি রোল (${formatNumber(nextAvailableRoll, 'bn')}) বসান`
                    : `Use Next Roll (${nextAvailableRoll})`}
                </button>
              </div>
            )}
          </div>

          {/* Section 2: Student & Parent Mandatory Information */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#092C44]">
                {lang === 'bn' ? '২. শিক্ষার্থী ও পিতা-মাতার তথ্য' : '2. Student & Parent Details'}
              </h3>
              <span className="text-[11px] text-slate-500">
                {lang === 'bn' ? '* চিহ্নিত তথ্য বাধ্যতামূলক' : '* Mandatory fields'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {lang === 'bn' ? 'শিক্ষার্থীর নাম (বাংলায়) *' : 'Student Name (Bengali) *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.STUDENT_NAME_MAX}
                  value={nameBn}
                  onChange={(e) => setNameBn(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: মুহাম্মদ আব্দুল্লাহ' : 'Student Bengali name'}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {lang === 'bn' ? 'শিক্ষার্থীর নাম (ইংরেজিতে - ঐচ্ছিক)' : 'Student Name (English)'}
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.STUDENT_NAME_MAX}
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="Muhammad Abdullah"
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {lang === 'bn' ? 'ভর্তির তারিখ (ইংরেজি)' : 'Admission Date'}
                </label>
                <input
                  type="date"
                  value={admissionDate}
                  onChange={(e) => setAdmissionDate(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'পিতার নাম *' : "Father's Name *"}
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.FATHER_NAME_MAX}
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: মাওলানা আব্দুর রহমান' : "Father's full name"}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'মাতার নাম *' : "Mother's Name *"}
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.MOTHER_NAME_MAX}
                  value={motherName}
                  onChange={(e) => setMotherName(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: মোছাঃ ফাতেমা খাতুন' : "Mother's full name"}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'রক্তের গ্রুপ' : 'Blood Group'}
                </label>
                <select
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                >
                  <option value="">{lang === 'bn' ? 'নির্বাচন...' : 'Select...'}</option>
                  {BLOOD_GROUP_OPTIONS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'জন্ম তারিখ *' : 'Date of Birth *'}
                </label>
                <input
                  type="date"
                  required
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>

              <div className="lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn'
                    ? 'অনলাইন জন্ম নিবন্ধন নম্বর (১৭ ডিজিট - ঐচ্ছিক)'
                    : 'Birth Registration Number (Optional)'}
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.BIRTH_REG_NO_MAX}
                  value={birthRegNo}
                  onChange={(e) => setBirthRegNo(e.target.value)}
                  placeholder="20151234567890123"
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Guardian, Full Address & Documents */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#092C44] border-b border-slate-200 pb-2">
              <Phone className="w-3.5 h-3.5 text-[#136F46]" />
              <span>
                {lang === 'bn'
                  ? '৩. অভিভাবক, মোবাইল নম্বর ও পূর্ণ ঠিকানা'
                  : '3. Guardian, Mobile Number & Full Address'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'অভিভাবকের নাম *' : 'Guardian Name *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.GUARDIAN_NAME_MAX}
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: মাওলানা আব্দুর রহমান' : 'Guardian name'}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'শিক্ষার্থীর সাথে সম্পর্ক *' : 'Relationship *'}
                </label>
                <select
                  value={
                    GUARDIAN_RELATION_OPTIONS.some((o) => o.bn === guardianRelation)
                      ? guardianRelation
                      : '__custom__'
                  }
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      setGuardianRelation(e.target.value);
                    }
                  }}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                >
                  {GUARDIAN_RELATION_OPTIONS.map((opt) => (
                    <option key={opt.bn} value={opt.bn}>
                      {lang === 'bn' ? opt.bn : `${opt.en} (${opt.bn})`}
                    </option>
                  ))}
                  {!GUARDIAN_RELATION_OPTIONS.some((o) => o.bn === guardianRelation) && (
                    <option value="__custom__">{guardianRelation}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'অভিভাবকের মোবাইল নম্বর *' : 'Guardian Mobile *'}
                </label>
                <input
                  type="tel"
                  required
                  maxLength={FIELD_LIMITS.GUARDIAN_PHONE_MAX}
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'বিকল্প জরুরি নম্বর (ঐচ্ছিক)' : 'Alt Phone (Optional)'}
                </label>
                <input
                  type="tel"
                  maxLength={FIELD_LIMITS.GUARDIAN_PHONE_MAX}
                  value={guardianPhone2}
                  onChange={(e) => setGuardianPhone2(e.target.value)}
                  placeholder="018XXXXXXXX"
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {lang === 'bn'
                    ? 'পূর্ণ ঠিকানা (গ্রাম/বাসা, ডাকঘর, থানা ও জেলা) *'
                    : 'Full Address (Village/House, Post, Thana, District) *'}
                </span>
              </label>
              <textarea
                rows={2}
                required
                maxLength={FIELD_LIMITS.ADDRESS_MAX}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'যেমন: বাড়ি নং ১২, রোড ৪, মিরপুর-১০, ঢাকা-১২১৬'
                    : 'e.g. House 12, Road 4, Mirpur-10, Dhaka'
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
              />
            </div>

            {studentType === 'new' && (
              <div className="border-t border-slate-200 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      {lang === 'bn'
                        ? 'জমা দেওয়া ডকুমেন্টের তালিকা (টিক দিন)'
                        : 'Document Submission Checklist'}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {lang === 'bn'
                        ? `প্রযোজ্য ${formatNumber(applicableDocs.length, 'bn')}টির মধ্যে ${formatNumber(
                            applicableDocs.filter((d) => submittedDocIds.includes(d.id)).length,
                            'bn'
                          )}টি জমা`
                        : `${applicableDocs.filter((d) => submittedDocIds.includes(d.id)).length} of ${applicableDocs.length} checked`}{' '}
                      ·{' '}
                      <span
                        className={
                          status === 'complete'
                            ? 'text-[#136F46] font-semibold'
                            : status === 'partial'
                              ? 'text-[#B45309] font-semibold'
                              : 'text-red-700 font-semibold'
                        }
                      >
                        {status === 'complete'
                          ? t.completeLabel
                          : status === 'partial'
                            ? t.partialLabel
                            : t.pendingLabel}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSubmittedDocIds(applicableDocs.map((d) => d.id))}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                    >
                      {lang === 'bn' ? 'সবগুলো জমা' : 'Check All'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubmittedDocIds([])}
                      className="px-2.5 py-1 text-xs font-medium text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                    >
                      {lang === 'bn' ? 'সব বাদ দিন' : 'Clear'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {applicableDocs.map((docItem) => {
                    const checked = submittedDocIds.includes(docItem.id);
                    return (
                      <button
                        key={docItem.id}
                        type="button"
                        onClick={() => toggleDoc(docItem.id)}
                        className={`flex items-start gap-3 p-3 text-left border rounded-lg transition-colors cursor-pointer ${
                          checked
                            ? 'bg-emerald-50/70 border-[#136F46]/40 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                            checked
                              ? 'bg-[#136F46] border-[#136F46] text-white'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold leading-snug">
                            {lang === 'bn' ? docItem.nameBn : docItem.nameEn}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {docItem.isRequired
                              ? lang === 'bn'
                                ? 'বাধ্যতামূলক'
                                : 'Required'
                              : lang === 'bn'
                                ? 'ঐচ্ছিক'
                                : 'Optional'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {lang === 'bn' ? 'অফিসিয়াল মন্তব্য / নোট (ঐচ্ছিক)' : 'Office Notes (Optional)'}
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.NOTES_MAX}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'যেমন: পূর্ববর্তী শ্রেণি থেকে প্রমোশন বা টিসি জমা দেওয়ার তারিখ'
                    : 'e.g. Promoted from previous class or TC submission note'
                }
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving || Boolean(duplicateRollStudent)}
              className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
            >
              {saving ? (lang === 'bn' ? 'সেভ হচ্ছে...' : 'Saving...') : t.save}
            </button>
          </div>

          {/* Protected Inside-Edit Danger Zone (Admin Only) */}
          {studentToEdit && canDelete && onDelete && (
            <div className="pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setShowAdvancedZone((prev) => !prev);
                  setConfirmDeleteStep(0);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>
                  {lang === 'bn'
                    ? 'অ্যাডভান্সড ব্যবস্থাপনা (ভর্তি রেকর্ড বাতিল / ডিলিট)'
                    : 'Advanced Record Management (Remove Student)'}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    showAdvancedZone ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showAdvancedZone && (
                <div className="mt-3 p-4 bg-red-50/70 border border-red-200 rounded-xl space-y-3">
                  <div className="flex items-start gap-2.5 text-xs text-red-800">
                    <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        {lang === 'bn'
                          ? 'সতর্কতা: শিক্ষার্থীর রেকর্ড স্থায়ীভাবে মুছে ফেলা'
                          : 'Warning: Permanently Remove Student Record'}
                      </p>
                      <p className="text-[11px] text-red-700 mt-0.5">
                        {lang === 'bn'
                          ? 'এটি করলে শিক্ষার্থীর রোল, ভর্তি ও ডকুমেন্টের তথ্য ক্লাউড থেকে মুছে যাবে এবং পুনরায় ফিরিয়ে আনা যাবে না।'
                          : 'This permanently deletes the student admission and document checklist from cloud storage.'}
                      </p>
                    </div>
                  </div>

                  {confirmDeleteStep === 0 ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteStep(1)}
                      className="px-3.5 py-2 text-xs font-semibold text-red-700 bg-white border border-red-300 rounded-lg hover:bg-red-100 cursor-pointer"
                    >
                      {lang === 'bn'
                        ? 'এই শিক্ষার্থীর রেকর্ড মুছতে চাই'
                        : 'I want to delete this record'}
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={() => void handleProtectedDelete()}
                        className="px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                      >
                        {deleting
                          ? lang === 'bn'
                            ? 'মুছে ফেলা হচ্ছে...'
                            : 'Deleting...'
                          : lang === 'bn'
                            ? `হ্যাঁ, ${studentToEdit.nameBn} (রোল ${formatNumber(
                                studentToEdit.classRoll ?? '-',
                                'bn'
                              )}) স্থায়ীভাবে মুছুন`
                            : `Confirm Delete ${studentToEdit.nameEn || studentToEdit.nameBn}`}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteStep(0);
                          setShowAdvancedZone(false);
                        }}
                        className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        {t.cancel}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
