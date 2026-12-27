// এই ফাইলটি রেজাল্ট পেজের 'এডমিট কার্ড' ট্যাব পরিচালনা করে: শ্রেণি বাছাই করে একক বা পুরো শ্রেণির প্রবেশপত্র খোলার ব্যবস্থা দেখায়।
import { FileText } from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import { EXAM_TERMS } from '../../lib/reportCard';
import { resolveCohortForClassYear } from '../../lib/promotionLifecycle';
import type {
  AcademicClass,
  ExamTerm,
  StudentAdmission,
  StudentEnrollmentHistory,
} from '../../types/madrasa';

interface ExamAdmitCardSectionProps {
  lang: 'bn' | 'en';
  examYear: string;
  selectedTerm: ExamTerm;
  yearOptions: string[];
  onChangeYear: (year: string) => void;
  onChangeTerm: (term: ExamTerm) => void;
  visibleClasses: AcademicClass[];
  selectedClassId: string;
  classObj?: AcademicClass;
  examTitle: string;
  students: StudentAdmission[];
  enrollmentHistory?: StudentEnrollmentHistory[];
  classStudents: StudentAdmission[];
  readOnlyGuardian: boolean;
  onSelectClass: (classId: string) => void;
  onOpenAdmitCards: (list: StudentAdmission[]) => void;
}

export function ExamAdmitCardSection({
  lang,
  examYear,
  selectedTerm,
  yearOptions,
  onChangeYear,
  onChangeTerm,
  visibleClasses,
  selectedClassId,
  classObj,
  examTitle,
  students,
  enrollmentHistory = [],
  classStudents,
  readOnlyGuardian,
  onSelectClass,
  onOpenAdmitCards,
}: ExamAdmitCardSectionProps) {
  return (
    <section className="no-print bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#092C44] flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#B48327]" />
            <span>
              {lang === 'bn' ? 'পরীক্ষার এডমিট কার্ড (প্রবেশপত্র)' : 'Exam Admit Cards'}
            </span>
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {lang === 'bn'
              ? 'শ্রেণি বাছাই করে একক বা পুরো শ্রেণির এডমিট কার্ড PDF ডাউনলোড বা প্রিন্ট করুন'
              : 'Select a class to download or print individual or full-class admit cards'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={examYear}
            onChange={(e) => onChangeYear(e.target.value)}
            aria-label={lang === 'bn' ? 'শিক্ষাবর্ষ' : 'Academic year'}
            className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
          >
            {yearOptions.map((year) => (
              <option key={year} value={year}>
                {lang === 'bn' ? formatNumber(year, 'bn') : year}
              </option>
            ))}
          </select>
          <select
            value={selectedTerm}
            onChange={(e) => onChangeTerm(e.target.value as ExamTerm)}
            aria-label={lang === 'bn' ? 'পরীক্ষার ধরন' : 'Exam term'}
            className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
          >
            {EXAM_TERMS.map((term) => (
              <option key={term.key} value={term.key}>
                {lang === 'bn' ? `${term.bn} পরীক্ষা` : `${term.en} Exam`}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {visibleClasses.map((cls) => {
          const count = resolveCohortForClassYear({
            classId: cls.id,
            academicYear: examYear,
            students,
            enrollmentHistory,
          }).length;
          const active = cls.id === selectedClassId;
          return (
            <button
              key={cls.id}
              type="button"
              onClick={() => onSelectClass(cls.id)}
              className={`min-h-[40px] px-3.5 py-1.5 text-xs font-bold rounded-lg border cursor-pointer transition ${
                active
                  ? 'bg-[#B48327] text-white border-[#B48327] shadow-xs'
                  : 'bg-slate-50 text-[#092C44] border-slate-200 hover:border-[#B48327] hover:bg-amber-50/60'
              }`}
            >
              {lang === 'bn' ? cls.nameBn : cls.nameEn}{' '}
              <span className={active ? 'text-amber-100' : 'text-slate-500'}>
                ({formatNumber(count, lang)})
              </span>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#092C44]">
              {lang === 'bn' ? classObj?.nameBn : classObj?.nameEn} — {examTitle}
            </p>
            <p className="text-xs text-slate-600">
              {lang === 'bn'
                ? `মোট শিক্ষার্থী: ${formatNumber(classStudents.length, 'bn')} জন`
                : `Total students: ${classStudents.length}`}
            </p>
          </div>
          {classStudents.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenAdmitCards(classStudents)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>
                {readOnlyGuardian
                  ? lang === 'bn'
                    ? 'এডমিট কার্ড দেখুন'
                    : 'Open Admit Card'
                  : lang === 'bn'
                    ? `পুরো শ্রেণির এডমিট কার্ড (${formatNumber(classStudents.length, 'bn')})`
                    : `All Admit Cards (${classStudents.length})`}
              </span>
            </button>
          )}
        </div>

        {classStudents.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            {lang === 'bn' ? 'এই শ্রেণিতে কোনো শিক্ষার্থী নেই।' : 'No students in this class.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white overflow-hidden">
            {classStudents.map((stu) => (
              <div
                key={stu.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <span className="inline-block min-w-[44px] font-bold text-[#092C44] tabular-nums">
                    {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(stu.classRoll ?? '—', lang)}
                  </span>
                  <span className="ml-2 font-semibold text-slate-900">
                    {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAdmitCards([stu])}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 cursor-pointer shrink-0"
                >
                  <FileText className="w-3.5 h-3.5 text-[#B48327]" />
                  <span>{lang === 'bn' ? 'এডমিট কার্ড' : 'Admit Card'}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
