// এই ফাইলটি সেটিংস পেজের ডকুমেন্ট, শ্রেণি, বোর্ড বিষয় এবং মুছে ফেলার নিশ্চিতকরণ হ্যান্ডলার পরিচালনা করে।
import { formatNumber, toLatinDigits } from '../../lib/i18n';
import { effectiveFullMarks, effectivePassMarks } from '../../lib/reportCard';
import {
  FIELD_LIMITS,
  type AcademicClass,
  type DocumentType,
  type ExamSubject,
} from '../../types/madrasa';
import type { SettingsViewProps } from './settingsTypes';
import type { SettingsStateBag } from './useSettingsState';

export function useSettingsAcademicHandlers(props: SettingsViewProps, state: SettingsStateBag) {
  const {
    students = [],
    lang,
    onSaveDocType,
    onSaveClass,
    onSaveSubject,
  } = props;

  const {
    sortedClasses,
    sortedDocs,
    classSubjects,
    editingDocId,
    docNameBn,
    docNameEn,
    docRequired,
    docScope,
    docClassIds,
    editingClassId,
    classNameBn,
    classNameEn,
    classLevel,
    subjClassId,
    editingSubjId,
    subjCode,
    subjNameBn,
    subjNameEn,
    subjWritten,
    subjMcq,
    subjOral,
    subjFull,
    subjPass,
    setActionError,
    setEditingDocId,
    setDocNameBn,
    setDocNameEn,
    setDocRequired,
    setDocScope,
    setDocClassIds,
    setSavingDoc,
    setEditingClassId,
    setClassNameBn,
    setClassNameEn,
    setClassLevel,
    setClassPrevious,
    setSavingClass,
    setEditingSubjId,
    setSubjCode,
    setSubjNameBn,
    setSubjNameEn,
    setSubjWritten,
    setSubjMcq,
    setSubjOral,
    setSubjFull,
    setSubjPass,
    setSubjFormError,
    setSavingSubj,
    setDeletingKey,
    setConfirmDeleteKey,
  } = state;

  const startEditDoc = (d: DocumentType) => {
    setEditingDocId(d.id);
    setDocNameBn(d.nameBn);
    setDocNameEn(d.nameEn);
    setDocRequired(d.isRequired);
    setDocScope(d.applicableClassIds.length === 0 ? 'all' : 'selected');
    setDocClassIds(d.applicableClassIds);
    window.setTimeout(() => {
      document.getElementById('doc-edit-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const resetDocForm = () => {
    setEditingDocId(null);
    setDocNameBn('');
    setDocNameEn('');
    setDocRequired(true);
    setDocScope('all');
    setDocClassIds([]);
  };

  const handleDocSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docNameBn.trim()) return;
    setSavingDoc(true);
    setActionError(null);
    try {
      const existing = sortedDocs.find((d) => d.id === editingDocId);
      const nextOrder = existing
        ? existing.order
        : sortedDocs.length > 0
          ? sortedDocs[sortedDocs.length - 1].order + 1
          : 1;
      await onSaveDocType(editingDocId, {
        nameBn: docNameBn.trim(),
        nameEn: (docNameEn.trim() || docNameBn.trim()).slice(0, FIELD_LIMITS.DOC_NAME_MAX),
        isRequired: docRequired,
        applicableClassIds: docScope === 'all' ? [] : docClassIds,
        order: nextOrder,
      });
      resetDocForm();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'ডকুমেন্ট সংরক্ষণ করা যায়নি'
            : 'Failed to save document type'
      );
    } finally {
      setSavingDoc(false);
    }
  };

  const startEditClass = (c: AcademicClass) => {
    setEditingClassId(c.id);
    setClassNameBn(c.nameBn);
    setClassNameEn(c.nameEn);
    setClassLevel(c.level);
    setClassPrevious(
      String(students.filter((s) => s.classId === c.id && s.studentType === 'existing').length)
    );
    window.setTimeout(() => {
      document.getElementById('class-edit-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const resetClassForm = () => {
    setEditingClassId(null);
    setClassNameBn('');
    setClassNameEn('');
    setClassLevel('ebtedayee');
    setClassPrevious('0');
  };

  const handleClassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classNameBn.trim()) return;
    setSavingClass(true);
    setActionError(null);
    try {
      const existing = sortedClasses.find((c) => c.id === editingClassId);
      const nextOrder = existing
        ? existing.order
        : sortedClasses.length > 0
          ? sortedClasses[sortedClasses.length - 1].order + 1
          : 1;
      const verifiedExistingCount = editingClassId
        ? students.filter((s) => s.classId === editingClassId && s.studentType === 'existing').length
        : 0;
      await onSaveClass(editingClassId, {
        nameBn: classNameBn.trim(),
        nameEn: (classNameEn.trim() || classNameBn.trim()).slice(0, FIELD_LIMITS.CLASS_NAME_MAX),
        level: classLevel,
        order: nextOrder,
        targetSeats: existing?.targetSeats ?? 0,
        previousCount: verifiedExistingCount,
      });
      resetClassForm();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'শ্রেণি সংরক্ষণ করা যায়নি'
            : 'Failed to save class'
      );
    } finally {
      setSavingClass(false);
    }
  };

  const startEditSubject = (s: ExamSubject) => {
    const full = effectiveFullMarks(s);
    const pass = effectivePassMarks(full, s.passMarks);
    setEditingSubjId(s.id);
    setSubjCode(s.code);
    setSubjNameBn(s.nameBn);
    setSubjNameEn(s.nameEn);
    setSubjWritten(String(s.writtenMarks ?? 0));
    setSubjMcq(String(s.mcqMarks ?? 0));
    setSubjOral(String(s.oralPracticalMarks ?? 0));
    setSubjFull(String(full));
    setSubjPass(String(pass));
    setSubjFormError(null);
    window.setTimeout(() => {
      document.getElementById('subject-edit-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const resetSubjectForm = () => {
    setEditingSubjId(null);
    setSubjCode('');
    setSubjNameBn('');
    setSubjNameEn('');
    setSubjWritten('70');
    setSubjMcq('30');
    setSubjOral('0');
    setSubjFull('100');
    setSubjPass('33');
    setSubjFormError(null);
  };

  const applySubjFullPreset = (targetFull: number) => {
    const clamped = Math.max(10, Math.min(200, Math.round(targetFull)));
    setSubjFull(String(clamped));
    setSubjWritten(String(clamped));
    setSubjMcq('0');
    setSubjOral('0');
    setSubjPass(String(Math.max(1, Math.ceil(clamped * 0.33))));
    setSubjFormError(null);
  };

  const handleSubjFullChange = (rawVal: string) => {
    setSubjFull(rawVal);
    setSubjFormError(null);
    const targetFull = parseInt(toLatinDigits(rawVal), 10);
    if (!Number.isFinite(targetFull) || targetFull < 10) return;
    const clampedFull = Math.min(200, targetFull);
    const prevW = Math.max(0, parseInt(toLatinDigits(subjWritten), 10) || 0);
    const prevM = Math.max(0, parseInt(toLatinDigits(subjMcq), 10) || 0);
    const prevO = Math.max(0, parseInt(toLatinDigits(subjOral), 10) || 0);
    const prevSum = prevW + prevM + prevO;
    if (prevSum !== clampedFull) {
      setSubjWritten(String(clampedFull));
      setSubjMcq('0');
      setSubjOral('0');
    }
    const curPass = Math.max(0, parseInt(toLatinDigits(subjPass), 10) || 0);
    const prevStandardPass = Math.max(1, Math.ceil(Math.max(10, prevSum || 100) * 0.33));
    if (curPass > clampedFull || curPass === prevStandardPass || curPass === 33 || curPass === 17) {
      setSubjPass(String(Math.max(1, Math.ceil(clampedFull * 0.33))));
    }
  };

  const handleSubjPartChange = (part: 'written' | 'mcq' | 'oral', rawVal: string) => {
    setSubjFormError(null);
    const nextW = part === 'written' ? Math.max(0, parseInt(toLatinDigits(rawVal), 10) || 0) : Math.max(0, parseInt(toLatinDigits(subjWritten), 10) || 0);
    const nextM = part === 'mcq' ? Math.max(0, parseInt(toLatinDigits(rawVal), 10) || 0) : Math.max(0, parseInt(toLatinDigits(subjMcq), 10) || 0);
    const nextO = part === 'oral' ? Math.max(0, parseInt(toLatinDigits(rawVal), 10) || 0) : Math.max(0, parseInt(toLatinDigits(subjOral), 10) || 0);
    if (part === 'written') setSubjWritten(rawVal);
    else if (part === 'mcq') setSubjMcq(rawVal);
    else setSubjOral(rawVal);

    const prevSum =
      Math.max(0, parseInt(toLatinDigits(subjWritten), 10) || 0) +
      Math.max(0, parseInt(toLatinDigits(subjMcq), 10) || 0) +
      Math.max(0, parseInt(toLatinDigits(subjOral), 10) || 0);
    const nextSum = nextW + nextM + nextO;
    if (nextSum > 0) {
      setSubjFull(String(nextSum));
      const curPass = Math.max(0, parseInt(toLatinDigits(subjPass), 10) || 0);
      const prevStandard = Math.max(1, Math.ceil(Math.max(10, prevSum || 100) * 0.33));
      if (nextSum >= 10 && (curPass > nextSum || curPass === prevStandard || curPass === 33 || curPass === 17)) {
        setSubjPass(String(Math.max(1, Math.ceil(nextSum * 0.33))));
      }
    }
  };

  const handleSubjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjNameBn.trim()) return;
    let w = Math.max(0, parseInt(toLatinDigits(subjWritten), 10) || 0);
    const m = Math.max(0, parseInt(toLatinDigits(subjMcq), 10) || 0);
    const o = Math.max(0, parseInt(toLatinDigits(subjOral), 10) || 0);
    const typedFull = Math.max(0, parseInt(toLatinDigits(subjFull), 10) || 0);
    if (w + m + o <= 0 && typedFull >= 10) {
      w = typedFull;
    }
    const fullMarks = Math.max(10, w + m + o);
    const passMarks = Math.max(1, parseInt(toLatinDigits(subjPass), 10) || Math.ceil(fullMarks * 0.33));
    if (passMarks > fullMarks) {
      const msg =
        lang === 'bn'
          ? `পাস নম্বর (${formatNumber(passMarks, 'bn')}) পূর্ণমানের (${formatNumber(fullMarks, 'bn')}) বেশি হতে পারে না। পাস নম্বর ঠিক করে আবার সেভ করুন।`
          : `Pass marks (${passMarks}) cannot exceed full marks (${fullMarks}). Correct the pass marks and save again.`;
      setSubjFormError(msg);
      setActionError(msg);
      return;
    }

    setSavingSubj(true);
    setSubjFormError(null);
    setActionError(null);
    try {
      const existing = classSubjects.find((s) => s.id === editingSubjId);
      const nextOrder = existing
        ? existing.order
        : classSubjects.length > 0
          ? classSubjects[classSubjects.length - 1].order + 1
          : 1;
      await onSaveSubject(editingSubjId, {
        classId: subjClassId,
        code: subjCode.trim() || '100',
        nameBn: subjNameBn.trim(),
        nameEn: (subjNameEn.trim() || subjNameBn.trim()).slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
        fullMarks,
        writtenMarks: w,
        mcqMarks: m,
        oralPracticalMarks: o,
        passMarks,
        order: nextOrder,
      });
      resetSubjectForm();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'বিষয় সংরক্ষণ করা যায়নি'
            : 'Failed to save subject';
      setSubjFormError(msg);
      setActionError(msg);
    } finally {
      setSavingSubj(false);
    }
  };

  const handleConfirmDelete = async (key: string, fn: () => Promise<void>) => {
    setDeletingKey(key);
    setActionError(null);
    try {
      await fn();
      setConfirmDeleteKey(null);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'রেকর্ড মুছে ফেলা যায়নি'
            : 'Failed to delete item'
      );
    } finally {
      setDeletingKey(null);
    }
  };

  return {
    startEditDoc,
    resetDocForm,
    handleDocSubmit,
    startEditClass,
    resetClassForm,
    handleClassSubmit,
    startEditSubject,
    resetSubjectForm,
    applySubjFullPreset,
    handleSubjFullChange,
    handleSubjPartChange,
    handleSubjectSubmit,
    handleConfirmDelete,
  };
}
