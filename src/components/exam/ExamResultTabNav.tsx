// এই ফাইলটি রেজাল্ট ও পরীক্ষা পেজের উপরের ৫টি আলাদা বিভাগ বোতাম (নম্বর এন্ট্রি, ট্রান্সক্রিপ্ট, এডমিট কার্ড, পরীক্ষার রুটিন ও সিট প্ল্যান, QR ও সনদপত্র) দেখায়।
import {
  Award,
  CalendarDays,
  Edit3,
  FileSpreadsheet,
  FileText,
  QrCode,
} from 'lucide-react';

export type ExamResultSectionKey =
  | 'marks'
  | 'merit'
  | 'transcript'
  | 'admit'
  | 'planner'
  | 'cards';

interface ExamResultTabNavProps {
  lang: 'bn' | 'en';
  readOnlyGuardian: boolean;
  activeSection: ExamResultSectionKey;
  onSelectSection: (section: ExamResultSectionKey) => void;
}

export function ExamResultTabNav({
  lang,
  readOnlyGuardian,
  activeSection,
  onSelectSection,
}: ExamResultTabNavProps) {
  return (
    <nav
      aria-label={lang === 'bn' ? 'রেজাল্ট বিভাগসমূহ' : 'Result sections'}
      className={`no-print grid gap-2 bg-white border border-slate-200 rounded-xl p-2 ${
        readOnlyGuardian ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
      }`}
    >
      {!readOnlyGuardian && (
        <button
          type="button"
          onClick={() => onSelectSection('marks')}
          className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-lg border transition cursor-pointer ${
            activeSection === 'marks'
              ? 'bg-[#092C44] text-white border-[#092C44] shadow-xs'
              : 'bg-slate-50 text-[#092C44] border-slate-200 hover:bg-slate-100'
          }`}
        >
          <Edit3 className="w-4 h-4 shrink-0" />
          <span>{lang === 'bn' ? 'নম্বর এন্ট্রি' : 'Marks Entry'}</span>
        </button>
      )}
      {!readOnlyGuardian && (
        <button
          type="button"
          onClick={() => onSelectSection('merit')}
          className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-lg border transition cursor-pointer ${
            activeSection === 'merit'
              ? 'bg-[#B48327] text-white border-[#B48327] shadow-xs'
              : 'bg-amber-50/70 text-[#092C44] border-amber-200 hover:bg-amber-100'
          }`}
        >
          <Award className="w-4 h-4 shrink-0" />
          <span>{lang === 'bn' ? 'মেধা তালিকা' : 'Merit List'}</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => onSelectSection('transcript')}
        className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-lg border transition cursor-pointer ${
          activeSection === 'transcript'
            ? 'bg-[#136F46] text-white border-[#136F46] shadow-xs'
            : 'bg-emerald-50/70 text-[#136F46] border-emerald-200 hover:bg-emerald-100'
        }`}
      >
        <FileSpreadsheet className="w-4 h-4 shrink-0" />
        <span>{lang === 'bn' ? 'ট্রান্সক্রিপ্ট' : 'Transcript'}</span>
      </button>
      <button
        type="button"
        onClick={() => onSelectSection('admit')}
        className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-lg border transition cursor-pointer ${
          activeSection === 'admit'
            ? 'bg-[#B48327] text-white border-[#B48327] shadow-xs'
            : 'bg-amber-50/70 text-[#092C44] border-amber-200 hover:bg-amber-100'
        }`}
      >
        <FileText className="w-4 h-4 shrink-0" />
        <span>{lang === 'bn' ? 'এডমিট কার্ড' : 'Admit Card'}</span>
      </button>
      {!readOnlyGuardian && (
        <button
          type="button"
          onClick={() => onSelectSection('planner')}
          className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-lg border transition cursor-pointer ${
            activeSection === 'planner'
              ? 'bg-[#092C44] text-white border-[#092C44] shadow-xs'
              : 'bg-sky-50/70 text-[#092C44] border-sky-200 hover:bg-sky-100'
          }`}
        >
          <CalendarDays className="w-4 h-4 shrink-0" />
          <span>{lang === 'bn' ? 'পরীক্ষার রুটিন ও সিট প্ল্যান' : 'Routine & Seat Plan'}</span>
        </button>
      )}
      {!readOnlyGuardian && (
        <button
          type="button"
          onClick={() => onSelectSection('cards')}
          className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-lg border transition cursor-pointer ${
            activeSection === 'cards'
              ? 'bg-[#136F46] text-white border-[#136F46] shadow-xs'
              : 'bg-slate-50 text-[#092C44] border-slate-200 hover:bg-slate-100'
          }`}
        >
          <QrCode className="w-4 h-4 shrink-0" />
          <span>{lang === 'bn' ? 'QR ও সনদপত্র' : 'QR & Certificates'}</span>
        </button>
      )}
    </nav>
  );
}
