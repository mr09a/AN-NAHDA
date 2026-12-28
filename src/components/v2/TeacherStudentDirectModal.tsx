// এই ফাইলটি শিক্ষকদের জন্য ২ ধাপের (তথ্য পরিবর্তন → যাচাই ও সেভ) সরাসরি শিক্ষার্থী সংযোজন ও সম্পাদনা মডাল সরবরাহ করে; কোনো অনুমোদনের অপেক্ষা ছাড়াই সরাসরি সেভ হয়ে অ্যাক্টিভিটি লগে রেকর্ড হয়।
import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Edit3,
  UserPlus,
  X,
} from 'lucide-react';
import { useBackLayer } from '../../lib/backNavigation';
import { todayLocalDateKey } from '../../lib/calendar';
import { formatNumber, getApplicableDocs } from '../../lib/i18n';
import {
  diffStudentFormChanges,
  formatStudentChangeFieldValue,
  STUDENT_CHANGE_FIELD_LABELS,
} from '../../lib/studentChangeDiff';
import type {
  AcademicClass,
  DocumentType,
  LangMode,
  StudentAdmission,
  StudentFormPayload,
} from '../../types/madrasa';

interface TeacherStudentDirectModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  student: StudentAdmission | null;
  defaultClassId?: string;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  lang: LangMode;
  onClose: () => void;
  onSave: (input: {
    mode: 'add' | 'edit';
    existingStudent: StudentAdmission | null;
    payload: StudentFormPayload;
  }) => Promise<void>;
}

const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const GUARDIAN_RELATIONS = [
  'পিতা',
  'মাতা',
  'বড় ভাই',
  'ভাই',
  'বোন',
  'চাচা',
  'মামা',
  'দাদা',
  'নানা',
  'অন্যান্য',
];

function buildInitialForm(
  mode: 'add' | 'edit',
  student: StudentAdmission | null,
  defaultClassId: string | undefined,
  classes: AcademicClass[]
): StudentFormPayload {
  if (mode === 'edit' && student) {
    return {
      admissionNo: student.admissionNo || '',
      classRoll: student.classRoll || 1,
      studentType: student.studentType === 'existing' ? 'existing' : 'new',
      nameBn: student.nameBn || '',
      nameEn: student.nameEn || '',
      fatherName: student.fatherName || '',
      motherName: student.motherName || '',
      birthDate: student.birthDate || '',
      birthRegNo: student.birthRegNo || '',
      bloodGroup: student.bloodGroup || '',
      classId: student.classId || classes[0]?.id || 'play',
      section: student.section || 'ক',
      guardianName: student.guardianName || '',
      guardianRelation: student.guardianRelation || 'পিতা',
      guardianPhone: student.guardianPhone || '',
      guardianPhone2: student.guardianPhone2 || '',
      siblingGroupId: student.siblingGroupId || '',
      siblingFeeRole: student.siblingFeeRole || 'auto',
      address: student.address || '',
      admissionDate: student.admissionDate || todayLocalDateKey(),
      submittedDocIds: [...(student.submittedDocIds || [])],
      notes: student.notes || '',
    };
  }
  const fallbackClassId =
    defaultClassId && defaultClassId !== 'all'
      ? defaultClassId
      : classes[0]?.id || 'play';
  return {
    admissionNo: '',
    classRoll: 1,
    studentType: 'new',
    nameBn: '',
    nameEn: '',
    fatherName: '',
    motherName: '',
    birthDate: '',
    birthRegNo: '',
    bloodGroup: '',
    classId: fallbackClassId,
    section: 'ক',
    guardianName: '',
    guardianRelation: 'পিতা',
    guardianPhone: '',
    guardianPhone2: '',
    siblingGroupId: '',
    siblingFeeRole: 'auto',
    address: '',
    admissionDate: todayLocalDateKey(),
    submittedDocIds: [],
    notes: '',
  };
}

export function TeacherStudentDirectModal({
  open,
  mode,
  student,
  defaultClassId,
  classes,
  docTypes,
  lang,
  onClose,
  onSave,
}: TeacherStudentDirectModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState<StudentFormPayload>(() =>
    buildInitialForm(mode, student, defaultClassId, classes)
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useBackLayer(open, 'teacher-student-direct-modal', onClose);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setForm(buildInitialForm(mode, student, defaultClassId, classes));
    setErrorMsg(null);
    setSaving(false);
  }, [open, mode, student, defaultClassId, classes]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving, onClose]);

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );
  const classNameMap = useMemo(
    () => new Map(sortedClasses.map((c) => [c.id, { nameBn: c.nameBn, nameEn: c.nameEn }])),
    [sortedClasses]
  );
  const docNameMap = useMemo(
    () => new Map(docTypes.map((d) => [d.id, { nameBn: d.nameBn, nameEn: d.nameEn }])),
    [docTypes]
  );
  const applicableDocs = useMemo(
    () => getApplicableDocs(docTypes, form.classId),
    [docTypes, form.classId]
  );

  const diff = useMemo(
    () => diffStudentFormChanges(mode === 'edit' ? student : null, form),
    [mode, student, form]
  );

  if (!open) return null;

  const isAdd = mode === 'add';
  const title = isAdd
    ? lang === 'bn'
      ? 'নতুন শিক্ষার্থী যোগ করুন'
      : 'Add New Student'
    : lang === 'bn'
      ? `শিক্ষার্থীর তথ্য সম্পাদনা — ${student?.nameBn || ''}`
      : `Edit Student — ${student?.nameEn || student?.nameBn || ''}`;

  const updateField = <K extends keyof StudentFormPayload>(
    key: K,
    value: StudentFormPayload[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrorMsg(null);
  };

  const toggleDoc = (docId: string) => {
    setForm((prev) => {
      const exists = prev.submittedDocIds.includes(docId);
      return {
        ...prev,
        submittedDocIds: exists
          ? prev.submittedDocIds.filter((id) => id !== docId)
          : [...prev.submittedDocIds, docId],
      };
    });
  };

  const handleGoReview = () => {
    setErrorMsg(null);
    if (!form.nameBn.trim()) {
      setErrorMsg(
        lang === 'bn'
          ? 'শিক্ষার্থীর বাংলা নাম অবশ্যই লিখতে হবে।'
          : 'Student Bangla name is required.'
      );
      return;
    }
    if (isAdd && form.studentType === 'new' && !form.guardianName.trim()) {
      setErrorMsg(
        lang === 'bn'
          ? 'নতুন শিক্ষার্থীর জন্য অভিভাবকের নাম লিখতে হবে।'
          : 'Guardian name is required for new students.'
      );
      return;
    }
    if (diff.changedFields.length === 0) {
      setErrorMsg(
        lang === 'bn'
          ? 'সেভ করতে অন্তত একটি তথ্য পরিবর্তন বা পূরণ করুন।'
          : 'Please modify at least one field before continuing.'
      );
      return;
    }
    setStep(2);
  };

  const handleConfirmSave = async () => {
    setErrorMsg(null);
    setSaving(true);
    try {
      await onSave({
        mode,
        existingStudent: isAdd ? null : student,
        payload: diff.sanitizedProposed,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'তথ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not save student details. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500';
  const labelCls = 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-emerald-50/70 dark:bg-emerald-950/30">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              {isAdd ? (
                <UserPlus className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              ) : (
                <Edit3 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              )}
              <span className="truncate">{title}</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {lang === 'bn'
                ? '২ ধাপে সরাসরি সংরক্ষণ — পরিবর্তন স্বয়ংক্রিয়ভাবে অ্যাক্টিভিটি লগে রেকর্ড হবে।'
                : 'Direct 2-step save — changes are automatically logged in Activity Log.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800 disabled:opacity-50"
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2-Step Indicator */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 1, label: lang === 'bn' ? '১. তথ্য পরিবর্তন / পূরণ' : '1. Edit / Fill Details' },
              { id: 2, label: lang === 'bn' ? '২. যাচাই ও সেভ' : '2. Review & Save' },
            ].map((item) => {
              const active = step === item.id;
              const done = step > item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-xl px-2.5 py-1.5 text-center text-xs font-semibold border transition-colors ${
                    done
                      ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : active
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {item.label}
                </div>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>
                    {lang === 'bn' ? 'শিক্ষার্থীর নাম (বাংলা) *' : 'Name (Bangla) *'}
                  </label>
                  <input
                    className={inputCls}
                    value={form.nameBn}
                    onChange={(e) => updateField('nameBn', e.target.value)}
                    placeholder={lang === 'bn' ? 'পূর্ণ বাংলা নাম' : 'Full Bangla name'}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {lang === 'bn' ? 'শিক্ষার্থীর নাম (ইংরেজি)' : 'Name (English)'}
                  </label>
                  <input
                    className={inputCls}
                    value={form.nameEn}
                    onChange={(e) => updateField('nameEn', e.target.value)}
                    placeholder="Full English name"
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {lang === 'bn' ? 'শ্রেণি (সব ক্লাস)' : 'Class'}
                  </label>
                  <select
                    className={inputCls}
                    value={form.classId}
                    onChange={(e) => updateField('classId', e.target.value)}
                  >
                    {sortedClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {lang === 'bn' ? cls.nameBn : cls.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>{lang === 'bn' ? 'রোল নং' : 'Roll No'}</label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    className={inputCls}
                    value={form.classRoll}
                    onChange={(e) =>
                      updateField('classRoll', Math.max(1, Number(e.target.value) || 1))
                    }
                  />
                </div>
                <div>
                  <label className={labelCls}>{lang === 'bn' ? 'শাখা' : 'Section'}</label>
                  <input
                    className={inputCls}
                    value={form.section}
                    onChange={(e) => updateField('section', e.target.value)}
                    placeholder="ক / A"
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {lang === 'bn' ? 'ভর্তি নং' : 'Admission No'}
                  </label>
                  <input
                    className={inputCls}
                    value={form.admissionNo}
                    onChange={(e) => updateField('admissionNo', e.target.value)}
                    placeholder="ADM-001"
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {lang === 'bn' ? 'শিক্ষার্থীর ধরন' : 'Student Type'}
                  </label>
                  <select
                    className={inputCls}
                    value={form.studentType}
                    onChange={(e) =>
                      updateField(
                        'studentType',
                        e.target.value === 'existing' ? 'existing' : 'new'
                      )
                    }
                  >
                    <option value="new">{lang === 'bn' ? 'নতুন শিক্ষার্থী' : 'New'}</option>
                    <option value="existing">
                      {lang === 'bn' ? 'পুরোনো শিক্ষার্থী' : 'Existing'}
                    </option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>
                    {lang === 'bn' ? 'ভর্তির তারিখ' : 'Admission Date'}
                  </label>
                  <input
                    type="date"
                    className={inputCls}
                    value={form.admissionDate}
                    onChange={(e) => updateField('admissionDate', e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    {lang === 'bn' ? 'রক্তের গ্রুপ' : 'Blood Group'}
                  </label>
                  <select
                    className={inputCls}
                    value={form.bloodGroup}
                    onChange={(e) => updateField('bloodGroup', e.target.value)}
                  >
                    <option value="">{lang === 'bn' ? 'নির্বাচন করুন' : 'Select'}</option>
                    {BLOOD_GROUPS.filter(Boolean).map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
                <h3 className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-2.5">
                  {lang === 'bn'
                    ? 'পিতা-মাতা, জন্ম ও অভিভাবকের তথ্য'
                    : 'Parents, Birth & Guardian Details'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className={labelCls}>
                      {lang === 'bn' ? 'পিতার নাম' : 'Father Name'}
                    </label>
                    <input
                      className={inputCls}
                      value={form.fatherName}
                      onChange={(e) => updateField('fatherName', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>
                      {lang === 'bn' ? 'মাতার নাম' : 'Mother Name'}
                    </label>
                    <input
                      className={inputCls}
                      value={form.motherName}
                      onChange={(e) => updateField('motherName', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>
                      {lang === 'bn' ? 'জন্ম তারিখ' : 'Birth Date'}
                    </label>
                    <input
                      type="date"
                      className={inputCls}
                      value={form.birthDate}
                      onChange={(e) => updateField('birthDate', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>
                      {lang === 'bn' ? 'জন্ম নিবন্ধন নম্বর' : 'Birth Reg No'}
                    </label>
                    <input
                      className={inputCls}
                      value={form.birthRegNo}
                      onChange={(e) => updateField('birthRegNo', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>
                      {lang === 'bn'
                        ? `অভিভাবকের নাম${isAdd && form.studentType === 'new' ? ' *' : ''}`
                        : 'Guardian Name'}
                    </label>
                    <input
                      className={inputCls}
                      value={form.guardianName}
                      onChange={(e) => updateField('guardianName', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>{lang === 'bn' ? 'সম্পর্ক' : 'Relation'}</label>
                    <select
                      className={inputCls}
                      value={form.guardianRelation}
                      onChange={(e) => updateField('guardianRelation', e.target.value)}
                    >
                      {GUARDIAN_RELATIONS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>
                      {lang === 'bn' ? 'অভিভাবকের মোবাইল' : 'Guardian Phone'}
                    </label>
                    <input
                      className={inputCls}
                      value={form.guardianPhone}
                      onChange={(e) => updateField('guardianPhone', e.target.value)}
                      placeholder="01XXXXXXXXX"
                    />
                  </div>
                  <div>
                    <label className={labelCls}>
                      {lang === 'bn' ? 'বিকল্প মোবাইল' : 'Alternate Phone'}
                    </label>
                    <input
                      className={inputCls}
                      value={form.guardianPhone2}
                      onChange={(e) => updateField('guardianPhone2', e.target.value)}
                      placeholder="01XXXXXXXXX"
                    />
                  </div>
                  <div>
                    <label className={labelCls}>
                      {lang === 'bn' ? 'ভাই-বোন গ্রুপ আইডি' : 'Sibling Group ID'}
                    </label>
                    <input
                      className={inputCls}
                      value={form.siblingGroupId || ''}
                      onChange={(e) => updateField('siblingGroupId', e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className={labelCls}>{lang === 'bn' ? 'ঠিকানা' : 'Address'}</label>
                    <input
                      className={inputCls}
                      value={form.address}
                      onChange={(e) => updateField('address', e.target.value)}
                      placeholder={
                        lang === 'bn' ? 'গ্রাম, ডাকঘর, উপজেলা, জেলা' : 'Village, Post, District'
                      }
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className={labelCls}>
                      {lang === 'bn' ? 'মন্তব্য / নোট' : 'Notes'}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      className={inputCls}
                      value={form.notes}
                      onChange={(e) => updateField('notes', e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {applicableDocs.length > 0 && (
                <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
                  <h3 className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-2">
                    {lang === 'bn' ? 'জমাকৃত কাগজপত্র' : 'Submitted Documents'}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {applicableDocs.map((d) => {
                      const checked = form.submittedDocIds.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => toggleDoc(d.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            checked
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                          }`}
                        >
                          {checked ? '✓ ' : ''}
                          {lang === 'bn' ? d.nameBn : d.nameEn}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                {lang === 'bn'
                  ? 'নিচের তথ্যগুলো মিলিয়ে দেখুন। “নিশ্চিত ও সেভ করুন” ক্লিক করলেই সরাসরি মূল তালিকায় আপডেট হবে এবং অ্যাক্টিভিটি লগে সংরক্ষিত থাকবে।'
                  : 'Review the changes below. Clicking "Confirm & Save" updates the student record immediately and records it in the Activity Log.'}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {isAdd
                      ? lang === 'bn'
                        ? 'নতুন শিক্ষার্থীর তথ্য সারসংক্ষেপ'
                        : 'New Student Summary'
                      : lang === 'bn'
                        ? 'পরিবর্তনের তালিকা (আগের → নতুন)'
                        : 'Change Summary (Before → New)'}
                  </span>
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatNumber(diff.changedFields.length, lang)}{' '}
                    {lang === 'bn' ? 'টি ফিল্ড' : 'field(s)'}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {diff.changedFields.map((key) => {
                    const label = STUDENT_CHANGE_FIELD_LABELS[key]?.[lang] || key;
                    const beforeVal = formatStudentChangeFieldValue(
                      key,
                      diff.beforeSnapshot[key],
                      lang,
                      { classNameMap, docNameMap }
                    );
                    const nextVal = formatStudentChangeFieldValue(
                      key,
                      diff.sanitizedProposed[key],
                      lang,
                      { classNameMap, docNameMap }
                    );
                    return (
                      <div
                        key={key}
                        className="px-3.5 py-2 grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-1 sm:gap-3 text-xs sm:text-sm"
                      >
                        <div className="font-semibold text-slate-700 dark:text-slate-300">
                          {label}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          {!isAdd && (
                            <>
                              <span className="line-through text-rose-600 dark:text-rose-400 break-words">
                                {beforeVal}
                              </span>
                              <span className="text-slate-400">→</span>
                            </>
                          )}
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400 break-words">
                            {nextVal}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80">
          {step === 1 ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleGoReview}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold"
              >
                <span>{lang === 'bn' ? 'পরবর্তী ধাপ: যাচাই' : 'Next: Review'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{lang === 'bn' ? 'তথ্যে ফিরে যান' : 'Back'}</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                <span>
                  {saving
                    ? lang === 'bn'
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'Saving...'
                    : lang === 'bn'
                      ? 'নিশ্চিত ও সেভ করুন'
                      : 'Confirm & Save'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
