import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Link2,
  MapPin,
  Phone,
  PlusCircle,
  ShieldAlert,
  Sparkles,
  Unlink,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useBackLayer } from '../lib/backNavigation';
import { todayLocalDateKey } from '../lib/calendar';
import { ConfirmActionModal } from './v2/ConfirmActionModal';
import {
  BLOOD_GROUP_OPTIONS,
  computeDocStatus,
  formatNumber,
  getApplicableDocs,
  getNextClassRoll,
  GUARDIAN_RELATION_OPTIONS,
  isActiveStudent,
  resolveSiblingFeePlan,
  studentMatchesSearch,
  toLatinDigits,
  UI_TEXT,
} from '../lib/i18n';
import {
  FIELD_LIMITS,
  type AcademicClass,
  type DocumentType,
  type LangMode,
  type SiblingFeeRole,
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
  const [siblingGroupId, setSiblingGroupId] = useState('');
  const [siblingFeeRole, setSiblingFeeRole] = useState<SiblingFeeRole>('auto');
  const [siblingSearch, setSiblingSearch] = useState('');
  const [address, setAddress] = useState('');
  const [admissionDate, setAdmissionDate] = useState('');
  const [submittedDocIds, setSubmittedDocIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingAction, setSavingAction] = useState<'close' | 'next'>('close');
  const [error, setError] = useState<string | null>(null);
  const [missingAttempted, setMissingAttempted] = useState(false);
  const [quickSavedNotice, setQuickSavedNotice] = useState<string | null>(null);
  const [guardianSyncSource, setGuardianSyncSource] = useState<'father' | 'mother' | 'none'>('father');
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const initialSnapshotRef = useRef<string>('');
  const [recentAddresses, setRecentAddresses] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('annahda_recent_addresses_v1');
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 5)
        : [];
    } catch {
      return [];
    }
  });
  const nameBnInputRef = useRef<HTMLInputElement | null>(null);

  // Protected inside-modal Danger Zone state (hidden by default)
  const [showAdvancedZone, setShowAdvancedZone] = useState(false);
  const [confirmDeleteStep, setConfirmDeleteStep] = useState<0 | 1>(0);
  const [deleting, setDeleting] = useState(false);
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [showBulkEntry, setShowBulkEntry] = useState(false);
  const [bulkNamesText, setBulkNamesText] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const [bulkSummary, setBulkSummary] = useState<string | null>(null);

  const rememberRecentAddress = (addr: string) => {
    const clean = addr.trim();
    if (clean.length < 3) return;
    setRecentAddresses((prev) => {
      const next = [clean, ...prev.filter((a) => a !== clean)].slice(0, 5);
      try {
        localStorage.setItem('annahda_recent_addresses_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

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
    setMissingAttempted(false);
    setQuickSavedNotice(null);

    if (studentToEdit) {
      setShowOptionalDetails(true);
      setShowBulkEntry(false);
      setBulkNamesText('');
      setBulkProgress(null);
      setBulkSummary(null);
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
      setSiblingGroupId(studentToEdit.siblingGroupId || '');
      setSiblingFeeRole(studentToEdit.siblingFeeRole || 'auto');
      setSiblingSearch('');
      setAddress(studentToEdit.address || '');
      setAdmissionDate(studentToEdit.admissionDate);
      setSubmittedDocIds(studentToEdit.submittedDocIds);
      setNotes(studentToEdit.notes);
      setGuardianSyncSource('none');
    } else {
      const initClassId = defaultClassId || allowedClasses[0]?.id || 'play';
      const nextRoll = computeSuggestedRoll(initClassId, 'existing');
      const clsObj = classes.find((c) => c.id === initClassId);
      setShowOptionalDetails(false);
      setShowBulkEntry(false);
      setBulkNamesText('');
      setBulkProgress(null);
      setBulkSummary(null);
      setStudentType('existing');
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
      setSiblingGroupId('');
      setSiblingFeeRole('auto');
      setSiblingSearch('');
      setAddress('');
      setAdmissionDate(todayLocalDateKey());
      setSubmittedDocIds([]);
      setNotes('');
      setGuardianSyncSource('father');
    }
    setError(null);
    setShowUnsavedConfirm(false);
    initialSnapshotRef.current = studentToEdit
      ? JSON.stringify([
          studentToEdit.studentType || 'new',
          studentToEdit.admissionNo,
          studentToEdit.classId,
          String(studentToEdit.classRoll ?? 1),
          studentToEdit.section || '',
          studentToEdit.nameBn,
          studentToEdit.nameEn,
          studentToEdit.fatherName || '',
          studentToEdit.motherName || '',
          studentToEdit.birthDate || '',
          studentToEdit.birthRegNo || '',
          studentToEdit.bloodGroup || '',
          studentToEdit.guardianName,
          studentToEdit.guardianRelation || 'পিতা',
          studentToEdit.guardianPhone,
          studentToEdit.guardianPhone2 || '',
          studentToEdit.siblingGroupId || '',
          studentToEdit.siblingFeeRole || 'auto',
          studentToEdit.admissionDate,
          [...(studentToEdit.submittedDocIds || [])].sort(),
          studentToEdit.address || '',
          studentToEdit.notes,
        ])
      : '';
  }, [isOpen, studentToEdit, defaultClassId]);

  const isDirty = (() => {
    if (!isOpen) return false;
    if (!studentToEdit) {
      return Boolean(
        nameBn.trim() ||
          nameEn.trim() ||
          fatherName.trim() ||
          motherName.trim() ||
          birthDate.trim() ||
          birthRegNo.trim() ||
          guardianName.trim() ||
          guardianPhone.trim() ||
          guardianPhone2.trim() ||
          address.trim() ||
          notes.trim() ||
          submittedDocIds.length > 0 ||
          bulkNamesText.trim()
      );
    }
    const current = JSON.stringify([
      studentType,
      admissionNo,
      classId,
      classRoll,
      section,
      nameBn,
      nameEn,
      fatherName,
      motherName,
      birthDate,
      birthRegNo,
      bloodGroup,
      guardianName,
      guardianRelation,
      guardianPhone,
      guardianPhone2,
      siblingGroupId,
      siblingFeeRole,
      admissionDate,
      [...submittedDocIds].sort(),
      address,
      notes,
    ]);
    return Boolean(initialSnapshotRef.current && current !== initialSnapshotRef.current);
  })();

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setShowUnsavedConfirm(true);
      return;
    }
    onClose();
  };

  useBackLayer(isOpen, 'student-editor-modal', requestClose);

  const draftSiblingResolution = useMemo(() => {
    const draftId = studentToEdit?.id || '__draft_student__';
    const draftStudent: StudentAdmission = {
      id: draftId,
      admissionNo: admissionNo || 'DRAFT',
      classRoll: Math.max(1, parseInt(toLatinDigits(classRoll), 10) || 1),
      studentType,
      nameBn: nameBn || (lang === 'bn' ? 'বর্তমান শিক্ষার্থী' : 'Current Student'),
      nameEn: nameEn || 'Current Student',
      fatherName,
      motherName,
      classId: classId || 'play',
      section,
      guardianName: guardianName || fatherName || 'Guardian',
      guardianRelation,
      guardianPhone,
      guardianPhone2,
      siblingGroupId,
      siblingFeeRole,
      admissionDate: admissionDate || todayLocalDateKey(),
      submittedDocIds,
      docStatus: 'pending',
      notes,
      createdBy: 'office',
      createdAt: null,
      updatedAt: null,
    };
    const mergedList = studentToEdit
      ? allStudents.map((s) => (s.id === studentToEdit.id ? draftStudent : s))
      : [...allStudents, draftStudent];
    const plan = resolveSiblingFeePlan(mergedList, classes);
    return plan.byStudentId.get(draftId) || null;
  }, [
    allStudents,
    classes,
    studentToEdit,
    admissionNo,
    classRoll,
    studentType,
    nameBn,
    nameEn,
    fatherName,
    motherName,
    classId,
    section,
    guardianName,
    guardianRelation,
    guardianPhone,
    guardianPhone2,
    siblingGroupId,
    siblingFeeRole,
    admissionDate,
    submittedDocIds,
    notes,
    lang,
  ]);

  const manualSiblingCandidates = useMemo(() => {
    const q = toLatinDigits(siblingSearch).trim().toLowerCase();
    if (!q) return [];
    const linkedIds = new Set((draftSiblingResolution?.siblings || []).map((s) => s.id));
    return allStudents
      .filter((s) => {
        if (!isActiveStudent(s)) return false;
        if (studentToEdit && s.id === studentToEdit.id) return false;
        if (linkedIds.has(s.id)) return false;
        return studentMatchesSearch(s, siblingSearch);
      })
      .slice(0, 8);
  }, [siblingSearch, allStudents, studentToEdit, draftSiblingResolution]);

  const applicableDocs = getApplicableDocs(docTypes, classId);
  const status = computeDocStatus(submittedDocIds, applicableDocs, studentType);
  const selectedClassObj = classes.find((c) => c.id === classId);
  const parsedRollNum = Math.max(1, parseInt(toLatinDigits(classRoll), 10) || 0);

  const duplicateRollStudent = useMemo(() => {
    if (!classId || parsedRollNum <= 0) return null;
    if (studentToEdit && !isActiveStudent(studentToEdit)) return null;
    return (
      allStudents.find(
        (s) =>
          isActiveStudent(s) &&
          s.classId === classId &&
          s.classRoll === parsedRollNum &&
          (!studentToEdit || s.id !== studentToEdit.id)
      ) || null
    );
  }, [allStudents, classId, parsedRollNum, studentToEdit]);

  const nextAvailableRoll = useMemo(() => {
    if (!classId) return 1;
    const cls = classes.find((c) => c.id === classId);
    const inClass = allStudents.filter((s) => isActiveStudent(s) && s.classId === classId);
    if (studentType === 'new') return getNextClassRoll(cls, inClass);
    const used = new Set(inClass.map((s) => s.classRoll || 0));
    let candidate = 1;
    while (used.has(candidate)) candidate += 1;
    return candidate;
  }, [allStudents, classId, classes, studentType]);

  const parsedBulkNames = useMemo(() => {
    return bulkNamesText
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*([0-9০-৯]+[.)।:-]\s*|[-*•]\s*)/, '').trim())
      .filter((line) => line.length > 0)
      .slice(0, 200);
  }, [bulkNamesText]);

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
    if (nextType === 'new') {
      setShowBulkEntry(false);
      setShowOptionalDetails(true);
    } else if (!studentToEdit) {
      setShowOptionalDetails(false);
    }
    if (!studentToEdit) {
      const nextRoll = computeSuggestedRoll(classId, nextType);
      const clsObj = classes.find((c) => c.id === classId);
      setClassRoll(String(nextRoll));
      setAdmissionNo(
        `${academicYear}-${String(clsObj?.order ?? 1).padStart(2, '0')}${String(nextRoll).padStart(3, '0')}`
      );
    }
  };

  const toggleDoc = (docId: string) => {
    setSubmittedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const isExistingType = studentType === 'existing';
  const digitsOnlyPhone = toLatinDigits(guardianPhone).replace(/\D/g, '');
  const normalizedBdPhone =
    digitsOnlyPhone.length === 13 && digitsOnlyPhone.startsWith('88')
      ? digitsOnlyPhone.slice(2)
      : digitsOnlyPhone;
  const phoneIsValid =
    /^01[3-9]\d{8}$/.test(normalizedBdPhone) && normalizedBdPhone !== '01700000000';

  const requiredStatus = {
    name: nameBn.trim().length > 0,
    parents: fatherName.trim().length > 0 && motherName.trim().length > 0,
    guardian: guardianName.trim().length > 0 && guardianRelation.trim().length > 0,
    phone: phoneIsValid,
    address: address.trim().length > 0,
  };
  const completedCount = Object.values(requiredStatus).filter(Boolean).length;
  const totalRequiredGroups = 5;

  const performSave = async (afterMode: 'close' | 'next') => {
    setError(null);
    setQuickSavedNotice(null);
    setMissingAttempted(true);

    const parsedRoll = Math.max(1, parseInt(toLatinDigits(classRoll), 10) || 1);
    if (!admissionNo.trim() || !nameBn.trim() || !classId) {
      setError(
        lang === 'bn'
          ? 'শিক্ষার্থীর নাম, ভর্তি নং এবং শ্রেণি বাধ্যতামূলক।'
          : 'Student Name, Admission No, and Class are required.'
      );
      return;
    }
    if (!isExistingType) {
      if (
        !fatherName.trim() ||
        !motherName.trim() ||
        !guardianName.trim() ||
        !guardianRelation.trim() ||
        !phoneIsValid ||
        !address.trim()
      ) {
        setError(
          lang === 'bn'
            ? 'নতুন ভর্তির ক্ষেত্রে পিতা-মাতা, অভিভাবক, সঠিক মোবাইল নম্বর এবং ঠিকানা বাধ্যতামূলক।'
            : 'For new admissions, parents, guardian, valid mobile number, and address are mandatory.'
        );
        return;
      }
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
    setSavingAction(afterMode);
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
          siblingGroupId: siblingGroupId.trim(),
          siblingFeeRole,
          address: address.trim(),
          admissionDate: admissionDate || todayLocalDateKey(),
          submittedDocIds,
          notes: notes.trim(),
        },
        studentToEdit ? studentToEdit.id : null
      );
      rememberRecentAddress(address);

      if (afterMode === 'next' && !studentToEdit) {
        const savedName = nameBn.trim();
        const nextRoll = parsedRoll + 1;
        const clsObj = classes.find((c) => c.id === classId);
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
        setGuardianName('');
        setGuardianRelation('পিতা');
        setGuardianPhone('');
        setGuardianPhone2('');
        setSiblingGroupId('');
        setSiblingFeeRole('auto');
        setSubmittedDocIds([]);
        setNotes('');
        setMissingAttempted(false);
        setGuardianSyncSource('father');
        setQuickSavedNotice(
          lang === 'bn'
            ? `"${savedName}" (রোল ${formatNumber(parsedRoll, 'bn')}) সংরক্ষিত হয়েছে — এখন পরবর্তী শিক্ষার্থী লিখুন`
            : `Saved "${savedName}" (Roll ${parsedRoll}) — ready for next student`
        );
        setTimeout(() => nameBnInputRef.current?.focus(), 60);
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save student record');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkSave = async () => {
    if (studentToEdit || !classId) return;
    if (parsedBulkNames.length === 0) {
      setError(
        lang === 'bn'
          ? 'প্রতি লাইনে একজন করে শিক্ষার্থীর নাম লিখুন বা পেস্ট করুন।'
          : 'Enter or paste at least one student name (one per line).'
      );
      return;
    }
    setError(null);
    setBulkSummary(null);
    setQuickSavedNotice(null);
    setBulkSaving(true);
    setBulkProgress({ done: 0, total: parsedBulkNames.length });

    const clsObj = classes.find((c) => c.id === classId);
    const usedRolls = new Set(
      allStudents
        .filter((s) => s.classId === classId && isActiveStudent(s))
        .map((s) => s.classRoll || 0)
        .filter((r) => r > 0)
    );
    const usedAdmNos = new Set(
      allStudents.map((s) => (s.admissionNo || '').trim().toLowerCase()).filter(Boolean)
    );
    let candidateRoll = Math.max(1, parseInt(toLatinDigits(classRoll), 10) || 1);
    const failedLines: string[] = [];
    let savedCount = 0;

    try {
      for (let i = 0; i < parsedBulkNames.length; i += 1) {
        const cleanName = parsedBulkNames[i].slice(0, FIELD_LIMITS.STUDENT_NAME_MAX);
        while (usedRolls.has(candidateRoll)) candidateRoll += 1;
        const assignedRoll = candidateRoll;
        let candidateAdm = `${academicYear}-${String(clsObj?.order ?? 1).padStart(2, '0')}${String(assignedRoll).padStart(3, '0')}`;
        let suffix = 1;
        while (usedAdmNos.has(candidateAdm.toLowerCase())) {
          candidateAdm = `${academicYear}-${String(clsObj?.order ?? 1).padStart(2, '0')}${String(assignedRoll).padStart(3, '0')}-${suffix}`;
          suffix += 1;
        }
        try {
          await onSave(
            {
              admissionNo: candidateAdm,
              classRoll: assignedRoll,
              studentType: 'existing',
              nameBn: cleanName,
              nameEn: '',
              fatherName: '',
              motherName: '',
              birthDate: '',
              birthRegNo: '',
              bloodGroup: '',
              classId,
              section: section.trim(),
              guardianName: '',
              guardianRelation: 'পিতা',
              guardianPhone: '',
              guardianPhone2: '',
              siblingGroupId: '',
              siblingFeeRole: 'auto',
              address: '',
              admissionDate: admissionDate || todayLocalDateKey(),
              submittedDocIds: [],
              notes: '',
            },
            null
          );
          usedRolls.add(assignedRoll);
          usedAdmNos.add(candidateAdm.toLowerCase());
          candidateRoll = assignedRoll + 1;
          savedCount += 1;
        } catch {
          failedLines.push(cleanName);
        }
        setBulkProgress({ done: i + 1, total: parsedBulkNames.length });
      }

      setClassRoll(String(candidateRoll));
      setAdmissionNo(
        `${academicYear}-${String(clsObj?.order ?? 1).padStart(2, '0')}${String(candidateRoll).padStart(3, '0')}`
      );
      setBulkNamesText(failedLines.join('\n'));
      if (failedLines.length === 0) {
        setBulkSummary(
          lang === 'bn'
            ? `✓ সফলভাবে ${formatNumber(savedCount, 'bn')} জন শিক্ষার্থী যুক্ত হয়েছে! বাকি তথ্য পরে ধীরে ধীরে যোগ করতে পারবেন।`
            : `✓ Added ${savedCount} students! You can fill in optional details later.`
        );
      } else {
        setBulkSummary(
          lang === 'bn'
            ? `${formatNumber(savedCount, 'bn')} জন যুক্ত হয়েছে, ${formatNumber(failedLines.length, 'bn')}টি সংরক্ষণ হয়নি — না-হওয়া নামগুলো বক্সে রাখা আছে।`
            : `Added ${savedCount}, failed ${failedLines.length} — remaining names are kept below.`
        );
      }
    } finally {
      setBulkSaving(false);
      setBulkProgress(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performSave('close');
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
      className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-start sm:items-center justify-center p-2.5 sm:p-4 pt-safe overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="animate-modal-pop bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[94dvh] flex flex-col my-auto overflow-hidden shadow-2xl">
        <div className="px-5 sm:px-6 py-4 bg-[#092C44] text-white flex items-center justify-between gap-4 border-b-2 border-[#E5A913]/60">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold">
              {studentToEdit
                ? lang === 'bn'
                  ? 'শিক্ষার্থীর তথ্য, অভিভাবক ও ডকুমেন্ট সম্পাদনা'
                  : 'Edit Student, Guardian & Documents'
                : isExistingType
                  ? lang === 'bn'
                    ? 'পূর্ববর্তী শিক্ষার্থী এন্ট্রি (শুধু নাম আবশ্যক)'
                    : 'Continuing Student Entry (Name Only Required)'
                  : lang === 'bn'
                    ? 'দ্রুত শিক্ষার্থী ভর্তি ফরম (পূর্ণ তথ্য আবশ্যক)'
                    : 'Fast Full-Info Admission Form'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {isExistingType
                ? lang === 'bn'
                  ? 'শুধু নাম দিলেই সংরক্ষণ হবে — পিতা-মাতা, মোবাইল বা ঠিকানা ফাঁকা থাকলে পরে নোটিফিকেশন থেকে পূরণ করতে পারবেন'
                  : 'Only student name is required — blank parent/phone/address fields will appear in Notifications to finish later'
                : lang === 'bn'
                  ? 'নাম, পিতা-মাতা, মোবাইল ও ঠিকানা বাধ্যতামূলক — ১-ট্যাপ শর্টকাটে দ্রুত পূরণ করুন'
                  : 'Name, parents, phone, and address are required — use 1-tap helpers for speed'}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="p-2 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label={t.cancel}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Required Fields Progress Strip */}
        <div className="px-5 sm:px-6 py-2.5 bg-[#F6F8FA] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { ok: requiredStatus.name, req: true, label: lang === 'bn' ? 'নাম' : 'Name' },
              { ok: requiredStatus.parents, req: !isExistingType, label: lang === 'bn' ? 'পিতা-মাতা' : 'Parents' },
              { ok: requiredStatus.guardian, req: !isExistingType, label: lang === 'bn' ? 'অভিভাবক' : 'Guardian' },
              { ok: requiredStatus.phone, req: !isExistingType, label: lang === 'bn' ? 'মোবাইল' : 'Phone' },
              { ok: requiredStatus.address, req: !isExistingType, label: lang === 'bn' ? 'ঠিকানা' : 'Address' },
            ].map((item) => (
              <span
                key={item.label}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold border transition-colors ${
                  item.ok
                    ? 'bg-emerald-50 border-[#136F46]/30 text-[#136F46]'
                    : item.req
                      ? 'bg-white border-slate-200 text-slate-600'
                      : 'bg-amber-50/60 border-amber-200/80 text-amber-800'
                }`}
              >
                {item.ok && <Check className="w-3 h-3 shrink-0" />}
                <span>{item.label}</span>
              </span>
            ))}
          </div>
          <span
            className={`font-mono-tabular font-bold ${
              completedCount === totalRequiredGroups
                ? 'text-[#136F46]'
                : isExistingType && requiredStatus.name
                  ? 'text-[#136F46]'
                  : 'text-[#092C44]'
            }`}
          >
            {isExistingType
              ? lang === 'bn'
                ? `প্রোফাইল: ${formatNumber(completedCount, 'bn')}/${formatNumber(totalRequiredGroups, 'bn')} (নাম দিলেই সেভ)`
                : `Profile: ${completedCount}/${totalRequiredGroups} (Name only needed)`
              : lang === 'bn'
                ? `পূর্ণতা: ${formatNumber(completedCount, 'bn')}/${formatNumber(totalRequiredGroups, 'bn')}`
                : `${completedCount}/${totalRequiredGroups} Complete`}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6 max-h-[78vh] overflow-y-auto">
          {quickSavedNotice && (
            <div className="text-xs font-bold text-[#136F46] bg-emerald-50 border border-emerald-300 rounded-xl p-3 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{quickSavedNotice}</span>
            </div>
          )}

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
                  onClick={() => handleTypeChange('existing')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    studentType === 'existing'
                      ? 'bg-[#136F46] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'bn' ? 'পূর্ববর্তী (শুধু নাম)' : 'Continuing (Name Only)'}
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeChange('new')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    studentType === 'new'
                      ? 'bg-[#092C44] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'bn' ? 'নতুন ভর্তি (পূর্ণ তথ্য)' : 'New Admission (Full)'}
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
                  type="text"
                  inputMode="numeric"
                  required
                  value={classRoll}
                  onChange={(e) => setClassRoll(e.target.value)}
                  className={`w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular font-bold bg-white border rounded-lg focus:outline-none ${
                    duplicateRollStudent
                      ? 'border-red-400 text-red-700 focus:border-red-600'
                      : 'border-slate-200 text-[#092C44] focus:border-[#092C44]'
                  }`}
                />
                {selectedClassObj && (
                  <p className="text-xs text-slate-500 mt-1">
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
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {['ক', 'খ', 'গ'].map((secOpt) => (
                    <button
                      key={secOpt}
                      type="button"
                      onClick={() => setSection(section === secOpt ? '' : secOpt)}
                      className={`px-2 py-0.5 text-xs font-semibold rounded border cursor-pointer transition-colors ${
                        section === secOpt
                          ? 'bg-[#092C44] text-white border-[#092C44]'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {secOpt}
                    </button>
                  ))}
                </div>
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

          {/* Quick Bulk Name Entry for Existing Students */}
          {!studentToEdit && isExistingType && (
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-emerald-950">
                  <p className="font-bold">
                    {lang === 'bn'
                      ? '⚡ দ্রুত নাম এন্ট্রি — আগে থেকে থাকা শিক্ষার্থীদের তালিকা'
                      : '⚡ Fast Name Entry — Existing Students'}
                  </p>
                  <p className="text-emerald-900/80 mt-0.5">
                    {lang === 'bn'
                      ? 'একাধিক শিক্ষার্থীর নাম একসাথে পেস্ট করে মাত্র এক ক্লিকে সবাইকে যোগ করতে পারেন।'
                      : 'Paste multiple names (one per line) to add everyone in one click.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowBulkEntry((v) => !v);
                    setBulkSummary(null);
                  }}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] cursor-pointer shrink-0"
                >
                  {showBulkEntry
                    ? lang === 'bn' ? 'একজন করে যোগ করুন' : 'Switch to Single'
                    : lang === 'bn' ? '📋 একসাথে অনেক নাম যোগ' : '📋 Bulk Paste Names'}
                </button>
              </div>

              {bulkSummary && (
                <p className="text-xs font-semibold text-emerald-950 bg-white border border-emerald-300 rounded-lg px-3 py-2" role="status">
                  {bulkSummary}
                </p>
              )}

              {showBulkEntry && (
                <div className="space-y-2.5 pt-1">
                  <textarea
                    rows={5}
                    value={bulkNamesText}
                    onChange={(e) => setBulkNamesText(e.target.value)}
                    disabled={bulkSaving}
                    placeholder={
                      lang === 'bn'
                        ? 'প্রতি লাইনে একটি করে নাম লিখুন বা পেস্ট করুন:\nমুহাম্মদ আব্দুল্লাহ\nআয়েশা সিদ্দিকা\nতানভীর আহমেদ'
                        : 'One student name per line:\nMuhammad Abdullah\nAyesha Siddika\nTanvir Ahmed'
                    }
                    className="w-full px-3 py-2.5 text-sm bg-white border border-emerald-300 rounded-lg focus:outline-none focus:border-[#136F46]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-900">
                      {parsedBulkNames.length > 0
                        ? lang === 'bn'
                          ? `মোট ${formatNumber(parsedBulkNames.length, 'bn')} জন যুক্ত হবে (অটো-রোল সহ)`
                          : `${parsedBulkNames.length} students will be added (auto-roll)`
                        : lang === 'bn'
                          ? 'পিতা-মাতা, মোবাইল বা ঠিকানা পরে ধীরে ধীরে যোগ করতে পারবেন।'
                          : 'Parents, mobile & address can be added later.'}
                    </span>
                    <button
                      type="button"
                      disabled={bulkSaving || parsedBulkNames.length === 0}
                      onClick={() => void handleBulkSave()}
                      className="min-h-[42px] px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-50 cursor-pointer"
                    >
                      {bulkSaving && bulkProgress
                        ? lang === 'bn'
                          ? `সংরক্ষণ হচ্ছে... (${formatNumber(bulkProgress.done, 'bn')}/${formatNumber(bulkProgress.total, 'bn')})`
                          : `Saving... (${bulkProgress.done}/${bulkProgress.total})`
                        : lang === 'bn'
                          ? 'সবাইকে একসাথে যোগ করুন'
                          : 'Add All Students'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Section 2: Student & Parent Information */}
          {(!showBulkEntry || studentToEdit || !isExistingType) && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#092C44]">
                {isExistingType && !studentToEdit
                  ? lang === 'bn' ? '২. শিক্ষার্থীর নাম (শুধু এইটুকু দিলেই হবে)' : '2. Student Name (Only Required Field)'
                  : lang === 'bn' ? '২. শিক্ষার্থী ও পিতা-মাতার তথ্য' : '2. Student & Parent Details'}
              </h3>
              <span className="text-xs text-slate-500">
                {isExistingType && !studentToEdit
                  ? lang === 'bn' ? 'রোল ও ভর্তি নং অটো বসানো আছে' : 'Roll & ID auto-filled'
                  : lang === 'bn' ? '* চিহ্নিত তথ্য বাধ্যতামূলক' : '* Mandatory fields'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {lang === 'bn' ? 'শিক্ষার্থীর নাম (বাংলায়) *' : 'Student Name (Bengali) *'}
                </label>
                <input
                  ref={nameBnInputRef}
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.STUDENT_NAME_MAX}
                  value={nameBn}
                  onChange={(e) => setNameBn(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: মুহাম্মদ আব্দুল্লাহ' : 'Student Bengali name'}
                  className={`w-full min-h-[42px] px-3 py-2 text-sm bg-white border rounded-lg focus:outline-none ${
                    missingAttempted && !nameBn.trim()
                      ? 'border-red-400 bg-red-50/30 focus:border-red-600'
                      : 'border-slate-200 focus:border-[#092C44]'
                  }`}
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
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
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
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>
            </div>

            {isExistingType && !studentToEdit && (
              <button
                type="button"
                onClick={() => setShowOptionalDetails((v) => !v)}
                className="w-full min-h-[42px] px-3.5 py-2 text-xs font-semibold text-[#092C44] bg-slate-50 border border-dashed border-slate-300 rounded-xl hover:bg-slate-100 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span>
                  {showOptionalDetails
                    ? lang === 'bn'
                      ? '− পিতা-মাতা, মোবাইল, ঠিকানা ও কাগজপত্র লুকিয়ে রাখুন'
                      : '− Hide optional parent, phone, address & docs'
                    : lang === 'bn'
                      ? '+ পরে যোগ করতে পারবেন: পিতা-মাতা, মোবাইল, ঠিকানা ও কাগজপত্র (ঐচ্ছিক)'
                      : '+ Optional: Add parent, phone, address & documents now'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform ${showOptionalDetails ? 'rotate-180' : ''}`}
                />
              </button>
            )}

            {(!isExistingType || studentToEdit || showOptionalDetails) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn'
                    ? isExistingType
                      ? 'পিতার নাম (ঐচ্ছিক)'
                      : 'পিতার নাম *'
                    : isExistingType
                      ? "Father's Name (Optional)"
                      : "Father's Name *"}
                </label>
                <input
                  type="text"
                  required={!isExistingType}
                  maxLength={FIELD_LIMITS.FATHER_NAME_MAX}
                  value={fatherName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFatherName(val);
                    if (guardianSyncSource === 'father') {
                      setGuardianName(val);
                      setGuardianRelation('পিতা');
                    }
                  }}
                  placeholder={lang === 'bn' ? 'যেমন: মাওলানা আব্দুর রহমান' : "Father's full name"}
                  className={`w-full min-h-[42px] px-3 py-2 text-sm bg-white border rounded-lg focus:outline-none ${
                    missingAttempted && !isExistingType && !fatherName.trim()
                      ? 'border-red-400 bg-red-50/30 focus:border-red-600'
                      : 'border-slate-200 focus:border-[#092C44]'
                  }`}
                />
              </div>

              <div className="lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn'
                    ? isExistingType
                      ? 'মাতার নাম (ঐচ্ছিক)'
                      : 'মাতার নাম *'
                    : isExistingType
                      ? "Mother's Name (Optional)"
                      : "Mother's Name *"}
                </label>
                <input
                  type="text"
                  required={!isExistingType}
                  maxLength={FIELD_LIMITS.MOTHER_NAME_MAX}
                  value={motherName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMotherName(val);
                    if (guardianSyncSource === 'mother') {
                      setGuardianName(val);
                      setGuardianRelation('মাতা');
                    }
                  }}
                  placeholder={lang === 'bn' ? 'যেমন: মোছাঃ ফাতেমা খাতুন' : "Mother's full name"}
                  className={`w-full min-h-[42px] px-3 py-2 text-sm bg-white border rounded-lg focus:outline-none ${
                    missingAttempted && !isExistingType && !motherName.trim()
                      ? 'border-red-400 bg-red-50/30 focus:border-red-600'
                      : 'border-slate-200 focus:border-[#092C44]'
                  }`}
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'জন্ম তারিখ (ঐচ্ছিক)' : 'Date of Birth (Optional)'}
                </label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'জন্ম নিবন্ধন নং (ঐচ্ছিক)' : 'Birth Reg No (Optional)'}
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

              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'রক্তের গ্রুপ (১ ট্যাপ)' : 'Blood Group'}
                </label>
                <div className="flex flex-wrap gap-1">
                  {BLOOD_GROUP_OPTIONS.map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => setBloodGroup(bloodGroup === bg ? '' : bg)}
                      className={`px-2 py-1 text-xs font-mono-tabular font-bold rounded border cursor-pointer transition-colors ${
                        bloodGroup === bg
                          ? 'bg-[#092C44] text-white border-[#092C44]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {bg}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            )}
          </div>
          )}

          {/* Section 3: Guardian, Full Address & Documents */}
          {(!isExistingType || studentToEdit || showOptionalDetails) && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#092C44]">
                <Phone className="w-3.5 h-3.5 text-[#136F46]" />
                <span>
                  {lang === 'bn'
                    ? '৩. অভিভাবক, মোবাইল নম্বর ও পূর্ণ ঠিকানা'
                    : '3. Guardian, Mobile Number & Full Address'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setGuardianSyncSource('father');
                    setGuardianRelation('পিতা');
                    if (fatherName.trim()) setGuardianName(fatherName);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                    guardianSyncSource === 'father'
                      ? 'bg-[#092C44] text-white border-[#092C44]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <UserCheck className="w-3 h-3" />
                  <span>{lang === 'bn' ? 'পিতাই অভিভাবক' : 'Father is Guardian'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGuardianSyncSource('mother');
                    setGuardianRelation('মাতা');
                    if (motherName.trim()) setGuardianName(motherName);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                    guardianSyncSource === 'mother'
                      ? 'bg-[#136F46] text-white border-[#136F46]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <UserCheck className="w-3 h-3" />
                  <span>{lang === 'bn' ? 'মাতাই অভিভাবক' : 'Mother is Guardian'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn'
                    ? isExistingType
                      ? 'অভিভাবকের নাম (ঐচ্ছিক)'
                      : 'অভিভাবকের নাম *'
                    : isExistingType
                      ? 'Guardian Name (Optional)'
                      : 'Guardian Name *'}
                </label>
                <input
                  type="text"
                  required={!isExistingType}
                  maxLength={FIELD_LIMITS.GUARDIAN_NAME_MAX}
                  value={guardianName}
                  onChange={(e) => {
                    setGuardianSyncSource('none');
                    setGuardianName(e.target.value);
                  }}
                  placeholder={lang === 'bn' ? 'যেমন: মাওলানা আব্দুর রহমান' : 'Guardian name'}
                  className={`w-full min-h-[42px] px-3 py-2 text-sm bg-white border rounded-lg focus:outline-none ${
                    missingAttempted && !isExistingType && !guardianName.trim()
                      ? 'border-red-400 bg-red-50/30 focus:border-red-600'
                      : 'border-slate-200 focus:border-[#092C44]'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn'
                    ? isExistingType
                      ? 'শিক্ষার্থীর সাথে সম্পর্ক'
                      : 'শিক্ষার্থীর সাথে সম্পর্ক *'
                    : isExistingType
                      ? 'Relationship'
                      : 'Relationship *'}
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
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                >
                  {GUARDIAN_RELATION_OPTIONS.map((opt) => (
                    <option key={opt.bn} value={opt.bn}>
                      {lang === 'bn' ? opt.bn : opt.en}
                    </option>
                  ))}
                  {!GUARDIAN_RELATION_OPTIONS.some((o) => o.bn === guardianRelation) && (
                    <option value="__custom__">
                      {lang === 'bn'
                        ? guardianRelation
                        : GUARDIAN_RELATION_OPTIONS.find((o) => o.bn === guardianRelation)?.en || guardianRelation}
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn'
                    ? isExistingType
                      ? 'অভিভাবকের মোবাইল ১ — login-এর জন্য (ঐচ্ছিক)'
                      : 'অভিভাবকের মোবাইল ১ — login-এর জন্য *'
                    : isExistingType
                      ? 'Guardian Mobile 1 — for login (Optional)'
                      : 'Guardian Mobile 1 — for login *'}
                </label>
                <input
                  type="tel"
                  required={!isExistingType}
                  maxLength={FIELD_LIMITS.GUARDIAN_PHONE_MAX}
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className={`w-full min-h-[42px] px-3 py-2 text-sm font-mono-tabular bg-white border rounded-lg focus:outline-none ${
                    missingAttempted && !isExistingType && !phoneIsValid
                      ? 'border-red-400 bg-red-50/30 focus:border-red-600'
                      : 'border-slate-200 focus:border-[#092C44]'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'অভিভাবকের মোবাইল ২ — এটিও login-এ চলবে (ঐচ্ছিক)' : 'Guardian Mobile 2 — also works for login (Optional)'}
                </label>
                <input
                  type="tel"
                  maxLength={FIELD_LIMITS.GUARDIAN_PHONE_MAX}
                  value={guardianPhone2}
                  onChange={(e) => setGuardianPhone2(e.target.value)}
                  placeholder="018XXXXXXXX"
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {lang === 'bn'
                    ? isExistingType
                      ? 'পূর্ণ ঠিকানা (ঐচ্ছিক - গ্রাম/বাসা, ডাকঘর, থানা ও জেলা)'
                      : 'পূর্ণ ঠিকানা (গ্রাম/বাসা, ডাকঘর, থানা ও জেলা) *'
                    : isExistingType
                      ? 'Full Address (Optional)'
                      : 'Full Address (Village/House, Post, Thana, District) *'}
                </span>
              </label>
              <textarea
                rows={2}
                required={!isExistingType}
                maxLength={FIELD_LIMITS.ADDRESS_MAX}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'যেমন: বাড়ি নং ১২, রোড ৪, মিরপুর-১০, ঢাকা-১২১৬'
                    : 'e.g. House 12, Road 4, Mirpur-10, Dhaka'
                }
                className={`w-full px-3 py-2 text-sm bg-white border rounded-lg focus:outline-none ${
                  missingAttempted && !isExistingType && !address.trim()
                    ? 'border-red-400 bg-red-50/30 focus:border-red-600'
                    : 'border-slate-200 focus:border-[#092C44]'
                }`}
              />
              {recentAddresses.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                    <Sparkles className="w-3 h-3 text-[#E5A913]" />
                    <span>{lang === 'bn' ? 'সাম্প্রতিক ঠিকানা (১ ট্যাপ):' : 'Recent:'}</span>
                  </span>
                  {recentAddresses.map((addrOpt) => (
                    <button
                      key={addrOpt}
                      type="button"
                      onClick={() => setAddress(addrOpt)}
                      className="px-2 py-0.5 text-xs font-medium text-[#092C44] bg-slate-100 border border-slate-200 rounded hover:bg-[#092C44] hover:text-white transition-colors truncate max-w-[200px] cursor-pointer"
                    >
                      {addrOpt}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Sibling Sub-Link & 100%/50% Fee Rule Panel */}
            <div className="bg-[#F6F8FA] border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#092C44] text-white flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">
                      {lang === 'bn'
                        ? 'সহোদর শিক্ষার্থী ছাড় নীতিমালা (১ম সন্তান পূর্ণ ফি · সহোদর ৫০% ছাড়)'
                        : 'Sibling Concession & Fee Rule (1st Child Full · Siblings 50% Off)'}
                    </h4>
                    <p className="text-xs text-slate-500">
                      {lang === 'bn'
                        ? 'পিতার নাম অথবা অভিভাবকের মোবাইল নম্বর মিলে গেলে স্বয়ংক্রিয়ভাবে সহোদর পরিবার হিসেবে সংযুক্ত হয়'
                        : 'Auto-linked by matching father name or guardian mobile number'}
                    </p>
                  </div>
                </div>

                {draftSiblingResolution?.isLinked && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold ${
                      draftSiblingResolution.effectiveRole === 'full'
                        ? 'bg-[#092C44] text-white'
                        : 'bg-[#136F46] text-white'
                    }`}
                  >
                    <Link2 className="w-3 h-3" />
                    <span>
                      {draftSiblingResolution.effectiveRole === 'full'
                        ? lang === 'bn'
                          ? '১ম সন্তান · পূর্ণ ফি'
                          : '1st Child · Full Fee'
                        : lang === 'bn'
                          ? '৫০% সহোদর ছাড়'
                          : 'Sibling · 50% Off'}
                    </span>
                  </span>
                )}
              </div>

              {draftSiblingResolution?.isLinked && (
                <div className="bg-white border border-emerald-200 rounded-lg p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#136F46]">
                      {lang === 'bn'
                        ? `সহোদর পরিবার শনাক্ত (${formatNumber(draftSiblingResolution.siblings.length, 'bn')} জন) — ${
                            draftSiblingResolution.matchReason === 'phone'
                              ? 'মোবাইল নম্বর মিলেছে'
                              : draftSiblingResolution.matchReason === 'father'
                                ? 'পিতার নাম মিলেছে'
                                : draftSiblingResolution.matchReason === 'manual'
                                  ? 'ম্যানুয়াল সংযোগ'
                                  : 'নম্বর ও নাম মিলেছে'
                          }`
                        : `Linked Family (${draftSiblingResolution.siblings.length} siblings)`}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSiblingGroupId(`solo-${studentToEdit?.id || Date.now()}`);
                        setSiblingFeeRole('full');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100 cursor-pointer"
                    >
                      <Unlink className="w-3 h-3" />
                      <span>{lang === 'bn' ? 'সংযোগ বিচ্ছিন্ন করুন' : 'Unlink'}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {draftSiblingResolution.siblings.map((sib) => {
                      const sibCls = classes.find((c) => c.id === sib.classId);
                      const isCurrent = sib.id === (studentToEdit?.id || '__draft_student__');
                      const isFull = sib.id === draftSiblingResolution.fullPayerId || sib.siblingFeeRole === 'full';
                      return (
                        <span
                          key={sib.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border ${
                            isCurrent
                              ? 'bg-[#092C44]/5 border-[#092C44]/30 font-bold text-[#092C44]'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          <span>{lang === 'bn' ? sib.nameBn : sib.nameEn || sib.nameBn}</span>
                          <span className="text-slate-400">
                            ({sibCls ? (lang === 'bn' ? sibCls.nameBn : sibCls.nameEn) : sib.classId})
                          </span>
                          <span
                            className={`font-bold ${
                              isFull ? 'text-[#092C44]' : 'text-[#136F46]'
                            }`}
                          >
                            {isFull
                              ? lang === 'bn'
                                ? 'পূর্ণ ফি'
                                : 'Full'
                              : lang === 'bn'
                                ? '৫০% ছাড়'
                                : '50% Off'}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'সহোদর ফি নীতিমালা' : 'Sibling Fee Rule'}
                  </label>
                  <select
                    value={siblingFeeRole}
                    onChange={(e) => setSiblingFeeRole(e.target.value as SiblingFeeRole)}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                  >
                    <option value="auto">
                      {lang === 'bn'
                        ? 'স্বয়ংক্রিয় (১ জন ১০০%, সহোদর ৫০%)'
                        : 'Auto (1 Full 100%, Siblings Half 50%)'}
                    </option>
                    <option value="full">
                      {lang === 'bn' ? 'পূর্ণ হার নির্ধারণ করুন (১০০%)' : 'Force Full Fee (100%)'}
                    </option>
                    <option value="half">
                      {lang === 'bn' ? 'অর্ধ-বেতন ছাড় নির্ধারণ করুন (৫০%)' : 'Force Half Fee (50%)'}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn'
                      ? 'অন্য শিক্ষার্থীর সাথে ম্যানুয়াল সংযোগ (ঐচ্ছিক)'
                      : 'Manual Sibling Link (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={siblingSearch}
                    onChange={(e) => setSiblingSearch(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'ভাই/বোনের নাম বা মোবাইল লিখে খুঁজুন...'
                        : 'Search sibling name or phone...'
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                  />
                </div>
              </div>

              {siblingGroupId.startsWith('solo-') && (
                <div className="flex items-center justify-between gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                  <span>
                    {lang === 'bn'
                      ? 'এই শিক্ষার্থীকে স্বয়ংক্রিয় সহোদর সংযোগ থেকে পৃথক রাখা হয়েছে।'
                      : 'Manually unlinked from auto sibling detection.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSiblingGroupId('');
                      setSiblingFeeRole('auto');
                    }}
                    className="font-semibold text-[#092C44] underline cursor-pointer"
                  >
                    {lang === 'bn' ? 'পুনরায় স্বয়ংক্রিয় করুন' : 'Reset Auto'}
                  </button>
                </div>
              )}

              {manualSiblingCandidates.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {manualSiblingCandidates.map((cand) => {
                    const candCls = classes.find((c) => c.id === cand.classId);
                    const sharedGid =
                      cand.siblingGroupId && !cand.siblingGroupId.startsWith('solo-')
                        ? cand.siblingGroupId
                        : `fam-${cand.id.slice(0, 12)}`;
                    return (
                      <div
                        key={cand.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {lang === 'bn' ? cand.nameBn : cand.nameEn || cand.nameBn}{' '}
                            <span className="text-xs font-normal text-slate-500">
                              ({(lang === 'bn' ? candCls?.nameBn : candCls?.nameEn) || cand.classId} · {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(cand.classRoll ?? '-', lang)})
                            </span>
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {lang === 'bn' ? 'পিতা:' : 'Father:'} {cand.fatherName || '-'} · {cand.guardianPhone}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSiblingGroupId(cand.siblingGroupId && !cand.siblingGroupId.startsWith('solo-') ? cand.siblingGroupId : sharedGid);
                            if (!cand.siblingGroupId && !fatherName.trim() && cand.fatherName) {
                              setFatherName(cand.fatherName);
                            }
                            if (!cand.siblingGroupId && !guardianPhone.trim() && cand.guardianPhone) {
                              setGuardianPhone(cand.guardianPhone);
                            }
                            setSiblingSearch('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#092C44] rounded-md hover:bg-[#0E3D5E] shrink-0 cursor-pointer"
                        >
                          <Link2 className="w-3 h-3" />
                          <span>{lang === 'bn' ? 'লিংক করুন' : 'Link'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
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
                          <p className="text-xs text-slate-500 mt-0.5">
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
          )}

          {(!showBulkEntry || studentToEdit || !isExistingType) && (
          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={requestClose}
              className="min-h-[44px] px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              {t.cancel}
            </button>
            {!studentToEdit && (
              <button
                type="button"
                disabled={saving || Boolean(duplicateRollStudent)}
                onClick={() => void performSave('next')}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] disabled:opacity-60 cursor-pointer active:scale-[0.98] transition-all"
              >
                <PlusCircle className="w-4 h-4 shrink-0" />
                <span>
                  {saving && savingAction === 'next'
                    ? lang === 'bn'
                      ? 'সেভ হচ্ছে...'
                      : 'Saving...'
                    : lang === 'bn'
                      ? 'সংরক্ষণ ও আরেকজন ভর্তি'
                      : 'Save & Add Next'}
                </span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving || Boolean(duplicateRollStudent)}
              className="min-h-[44px] px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer active:scale-[0.98] transition-all"
            >
              {saving && savingAction === 'close'
                ? lang === 'bn'
                  ? 'সেভ হচ্ছে...'
                  : 'Saving...'
                : t.save}
            </button>
          </div>
          )}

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
                      <p className="text-xs text-red-700 mt-0.5">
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
      <ConfirmActionModal
        open={showUnsavedConfirm}
        lang={lang}
        danger={false}
        title={lang === 'bn' ? 'সংরক্ষণ না করেই বের হবেন?' : 'Discard unsaved changes?'}
        description={
          lang === 'bn'
            ? 'আপনার লেখা তথ্যগুলো এখনো সংরক্ষণ করা হয়নি। বন্ধ করলে পরিবর্তনগুলো হারিয়ে যাবে।'
            : 'Your edits have not been saved yet. Closing now will discard them.'
        }
        confirmLabel={lang === 'bn' ? 'বাদ দিয়ে বন্ধ করুন' : 'Discard & Close'}
        cancelLabel={lang === 'bn' ? 'ফিরে যান' : 'Keep Editing'}
        onConfirm={() => {
          setShowUnsavedConfirm(false);
          onClose();
        }}
        onCancel={() => setShowUnsavedConfirm(false)}
      />
    </div>
  );
}
