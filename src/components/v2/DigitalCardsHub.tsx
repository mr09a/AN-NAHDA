import { useEffect, useMemo, useRef, useState } from 'react';
import { Award, CreditCard, Download, IdCard, Printer, QrCode } from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import { todayLocalDateKey } from '../../lib/calendar';
import { formatNumber } from '../../lib/i18n';
import { exportPrintableHtmlFile, triggerSmartPrint } from '../../lib/printDocument';
import { examTermLabel, normalizeExamYear } from '../../lib/reportCard';
import { filterExamSchedules, formatClassLabel } from '../../lib/v2/examPlanner';
import {
  buildVerificationCode,
  buildVerificationPayload,
  generateQrDataUrl,
  type VerificationDocKind,
} from '../../lib/v2/qrVerify';
import type {
  AcademicClass,
  ExamScheduleEntry,
  ExamTerm,
  LangMode,
  StudentAdmission,
} from '../../types/madrasa';

interface DigitalCardsHubProps {
  lang: LangMode;
  madrasaNameBn: string;
  madrasaNameEn: string;
  academicYear: string;
  classes: AcademicClass[];
  students: StudentAdmission[];
  examSchedules?: ExamScheduleEntry[];
  /** Hide sensitive guardian phone on ID cards when viewer is a teacher. */
  showPrivateContact?: boolean;
  onNotify?: (msg: string) => void;
}

type HubMode = 'id_card' | 'admit_card' | 'certificate';
type CertKind = 'study_cert' | 'character_cert' | 'transfer_cert';

const CERT_LABELS: Record<CertKind, { bn: string; en: string }> = {
  study_cert: { bn: 'অধ্যয়ন প্রত্যয়নপত্র', en: 'Study Certificate' },
  character_cert: { bn: 'চারিত্রিক সনদপত্র', en: 'Character Certificate' },
  transfer_cert: { bn: 'ছাড়পত্র (টিসি)', en: 'Transfer Certificate (TC)' },
};

export function DigitalCardsHub({
  lang,
  madrasaNameBn,
  madrasaNameEn,
  academicYear,
  classes,
  students,
  examSchedules = [],
  showPrivateContact = false,
  onNotify,
}: DigitalCardsHubProps) {
  const bn = lang === 'bn';
  const madrasaTitle = bn ? madrasaNameBn : madrasaNameEn || madrasaNameBn;
  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );

  const [mode, setMode] = useState<HubMode>('id_card');
  const [selectedClassId, setSelectedClassId] = useState<string>(sortedClasses[0]?.id || '');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('all');
  const [examTerm, setExamTerm] = useState<ExamTerm>('annual');
  const [certKind, setCertKind] = useState<CertKind>('study_cert');
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const printRef = useRef<HTMLDivElement | null>(null);

  const classStudents = useMemo(
    () =>
      students
        .filter(
          (s) =>
            s.classId === selectedClassId &&
            s.enrollmentStatus !== 'archived' &&
            s.enrollmentStatus !== 'dropped' &&
            s.enrollmentStatus !== 'transferred'
        )
        .sort((a, b) => (a.classRoll ?? 9999) - (b.classRoll ?? 9999)),
    [students, selectedClassId]
  );

  useEffect(() => {
    if (!selectedClassId && sortedClasses[0]?.id) {
      setSelectedClassId(sortedClasses[0].id);
    }
  }, [selectedClassId, sortedClasses]);

  const targetStudents = useMemo(() => {
    if (mode === 'certificate') {
      const picked = classStudents.find((s) => s.id === selectedStudentId) || classStudents[0];
      return picked ? [picked] : [];
    }
    if (selectedStudentId === 'all') return classStudents.slice(0, 40);
    const single = classStudents.find((s) => s.id === selectedStudentId);
    return single ? [single] : classStudents.slice(0, 40);
  }, [mode, classStudents, selectedStudentId]);

  const docKind: VerificationDocKind = mode === 'certificate' ? certKind : mode;
  const classExamRows = useMemo(
    () =>
      filterExamSchedules(examSchedules, {
        examYear: normalizeExamYear(academicYear || String(new Date().getFullYear())),
        term: examTerm,
        classId: selectedClassId,
      }),
    [examSchedules, academicYear, examTerm, selectedClassId]
  );

  const qrSignature = useMemo(
    () =>
      [
        docKind,
        mode,
        examTerm,
        academicYear,
        selectedClassId,
        madrasaNameEn || madrasaNameBn,
        targetStudents
          .map((s) => `${s.id}:${s.admissionNo || ''}:${s.classRoll ?? ''}:${s.nameEn || s.nameBn}`)
          .join('|'),
      ].join('::'),
    [docKind, mode, examTerm, academicYear, selectedClassId, madrasaNameEn, madrasaNameBn, targetStudents]
  );

  useEffect(() => {
    let active = true;
    const examLabel =
      mode === 'admit_card'
        ? `${examTermLabel(examTerm, 'en')} ${normalizeExamYear(academicYear || String(new Date().getFullYear()))}`
        : undefined;
    const clsName = formatClassLabel(classes, selectedClassId, 'en');

    Promise.all(
      targetStudents.map(async (stu) => {
        const payload = buildVerificationPayload({
          kind: docKind,
          madrasaName: madrasaNameEn || madrasaNameBn,
          academicYear,
          student: stu,
          className: clsName,
          examLabel,
        });
        const dataUrl = await generateQrDataUrl(payload, 140);
        return [stu.id, dataUrl] as const;
      })
    )
      .then((entries) => {
        if (!active) return;
        const next: Record<string, string> = {};
        for (const [id, url] of entries) next[id] = url;
        setQrMap(next);
      })
      .catch(() => {
        // Non-fatal: card remains printable with verification code text.
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrSignature]);

  const today = todayLocalDateKey();
  const classLabel = formatClassLabel(classes, selectedClassId, lang);

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#092C44] flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[#136F46]" />
            <span>
              {bn
                ? 'ডিজিটাল আইডি কার্ড, প্রবেশপত্র ও কিউআর সনদপত্র'
                : 'Digital ID Cards, Admit Cards & QR Certificates'}
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {bn
              ? 'প্রতিটি কার্ড ও সনদে যাচাইযোগ্য কিউআর কোড ও ইউনিক কোড যুক্ত থাকে'
              : 'Every card and certificate includes a scannable QR verification code'}
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl shrink-0">
          {(
            [
              { id: 'id_card', icon: IdCard, bn: 'আইডি কার্ড', en: 'ID Card' },
              { id: 'admit_card', icon: CreditCard, bn: 'প্রবেশপত্র', en: 'Admit Card' },
              { id: 'certificate', icon: Award, bn: 'প্রত্যয়ন / টিসি', en: 'Certificates' },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#092C44] text-white'
                    : 'text-slate-700 hover:text-[#092C44]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{bn ? item.bn : item.en}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="block space-y-1 text-xs font-semibold text-slate-600">
          <span>{bn ? 'শ্রেণি নির্বাচন করুন' : 'Class'}</span>
          <select
            value={selectedClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value);
              setSelectedStudentId('all');
            }}
            className="w-full min-h-[42px] px-3 py-2 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#092C44]"
          >
            {sortedClasses.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {bn ? cls.nameBn : cls.nameEn || cls.nameBn}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1 text-xs font-semibold text-slate-600">
          <span>{bn ? 'শিক্ষার্থী' : 'Student'}</span>
          <select
            value={mode === 'certificate' && selectedStudentId === 'all' ? (classStudents[0]?.id || '') : selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="w-full min-h-[42px] px-3 py-2 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#092C44]"
          >
            {mode !== 'certificate' && (
              <option value="all">
                {bn
                  ? `সকল শিক্ষার্থী (${formatNumber(classStudents.length, 'bn')} জন)`
                  : `All students (${classStudents.length})`}
              </option>
            )}
            {classStudents.map((stu) => (
              <option key={stu.id} value={stu.id}>
                {bn ? stu.nameBn : stu.nameEn || stu.nameBn}
                {stu.classRoll ? ` · ${bn ? 'রোল' : 'Roll'} ${formatNumber(stu.classRoll, lang)}` : ''}
              </option>
            ))}
          </select>
        </label>

        {mode === 'admit_card' && (
          <label className="block space-y-1 text-xs font-semibold text-slate-600">
            <span>{bn ? 'পরীক্ষার নাম' : 'Exam Term'}</span>
            <select
              value={examTerm}
              onChange={(e) => setExamTerm(e.target.value as ExamTerm)}
              className="w-full min-h-[42px] px-3 py-2 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#092C44]"
            >
              <option value="first">{examTermLabel('first', lang)}</option>
              <option value="second">{examTermLabel('second', lang)}</option>
              <option value="annual">{examTermLabel('annual', lang)}</option>
            </select>
          </label>
        )}

        {mode === 'certificate' && (
          <label className="block space-y-1 text-xs font-semibold text-slate-600">
            <span>{bn ? 'সনদের ধরন' : 'Certificate Type'}</span>
            <select
              value={certKind}
              onChange={(e) => setCertKind(e.target.value as CertKind)}
              className="w-full min-h-[42px] px-3 py-2 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#092C44]"
            >
              {(Object.keys(CERT_LABELS) as CertKind[]).map((key) => (
                <option key={key} value={key}>
                  {CERT_LABELS[key][lang]}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="flex items-end gap-2">
          <button
            type="button"
            disabled={targetStudents.length === 0}
            onClick={() =>
              exportPrintableHtmlFile(
                printRef.current,
                `${madrasaTitle} - ${mode}_${classLabel}_${today}`,
                lang,
                onNotify
              )
            }
            className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-bold text-[#092C44] bg-white border border-slate-300 rounded-xl hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>{bn ? 'ফাইল' : 'File'}</span>
          </button>
          <button
            type="button"
            disabled={targetStudents.length === 0}
            onClick={() =>
              triggerSmartPrint({
                targetElement: printRef.current,
                title: `${madrasaTitle} - ${mode}_${classLabel}_${today}`,
                lang,
                onNotify,
              })
            }
            className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>{bn ? 'প্রিন্ট / PDF' : 'Print / PDF'}</span>
          </button>
        </div>
      </div>

      {/* Printable Preview Sheet */}
      <div ref={printRef} className="print-clean-container space-y-4">
        {targetStudents.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
            {bn
              ? 'এই শ্রেণিতে কোনো সক্রিয় শিক্ষার্থী নেই।'
              : 'No active students found in this class.'}
          </div>
        ) : mode === 'id_card' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {targetStudents.map((stu) => {
              const code = buildVerificationCode('id_card', stu.id, academicYear);
              return (
                <article
                  key={stu.id}
                  className="rounded-xl border border-slate-300 bg-white overflow-hidden break-inside-avoid flex flex-col justify-between"
                >
                  <div className="bg-[#092C44] text-white px-4 py-3 flex items-center gap-3">
                    <img
                      src={getAssetUrl('assets/madrasa-logo.png')}
                      alt={madrasaTitle}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 object-contain bg-white rounded-md p-0.5 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold leading-tight truncate">
                        {madrasaTitle}
                      </p>
                      <p className="text-[11px] text-amber-300 mt-0.5">
                        {bn ? 'শিক্ষার্থী পরিচয়পত্র' : 'Student ID Card'} · {academicYear}
                      </p>
                    </div>
                  </div>
                  <div className="p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1 text-xs">
                      <p className="text-base font-bold text-[#092C44] leading-snug">
                        {bn ? stu.nameBn : stu.nameEn || stu.nameBn}
                      </p>
                      {stu.nameEn && bn && (
                        <p className="text-[11px] text-slate-500">{stu.nameEn}</p>
                      )}
                      <div className="pt-1 space-y-0.5 text-slate-700">
                        <p>
                          <span className="text-slate-500">{bn ? 'শ্রেণি:' : 'Class:'}</span>{' '}
                          <span className="font-semibold">{classLabel}</span>
                          {stu.section ? ` (${stu.section})` : ''}
                        </p>
                        <p className="font-mono-tabular">
                          <span className="text-slate-500 font-sans">{bn ? 'রোল:' : 'Roll:'}</span>{' '}
                          <span className="font-bold text-[#092C44]">
                            {stu.classRoll ? formatNumber(stu.classRoll, lang) : '—'}
                          </span>
                          {' · '}
                          <span className="text-slate-500 font-sans">{bn ? 'ভর্তি:' : 'ID:'}</span>{' '}
                          {stu.admissionNo || '—'}
                        </p>
                        {stu.bloodGroup && (
                          <p>
                            <span className="text-slate-500">{bn ? 'রক্তের গ্রুপ:' : 'Blood:'}</span>{' '}
                            <span className="font-bold text-red-700">{stu.bloodGroup}</span>
                          </p>
                        )}
                        {showPrivateContact && stu.guardianPhone && (
                          <p className="font-mono-tabular">
                            <span className="text-slate-500 font-sans">{bn ? 'যোগাযোগ:' : 'Phone:'}</span>{' '}
                            {stu.guardianPhone}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 flex flex-col items-center gap-2">
                      {(() => {
                        const photoUrl = (stu as typeof stu & { photoUrl?: string }).photoUrl;
                        const initials = (bn ? stu.nameBn : stu.nameEn || stu.nameBn)
                          .trim()
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((p) => p[0] || '')
                          .join('')
                          .toUpperCase();
                        return photoUrl ? (
                          <img
                            src={photoUrl}
                            alt={stu.nameBn}
                            referrerPolicy="no-referrer"
                            className="w-16 h-20 object-cover rounded-lg border-2 border-[#092C44]/25 bg-slate-50"
                          />
                        ) : (
                          <div
                            className="w-16 h-20 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-slate-400"
                            aria-label={bn ? 'শিক্ষার্থীর ছবির স্থান' : 'Student photo placeholder'}
                          >
                            <span className="font-display text-sm font-bold text-[#092C44]/60">
                              {initials || 'ST'}
                            </span>
                            <span className="text-[9px] mt-0.5 text-slate-400">
                              {bn ? 'ছবি' : 'Photo'}
                            </span>
                          </div>
                        );
                      })()}
                      <div className="text-center">
                        {qrMap[stu.id] ? (
                          <img
                            src={qrMap[stu.id]}
                            alt={`QR ${code}`}
                            className="w-14 h-14 border border-slate-200 rounded-md p-0.5 bg-white mx-auto"
                          />
                        ) : (
                          <div className="w-14 h-14 border border-slate-200 rounded-md bg-slate-50 flex items-center justify-center text-[9px] text-slate-400 mx-auto">
                            QR
                          </div>
                        )}
                        <p className="mt-0.5 font-mono-tabular text-[8px] text-slate-500">{code}</p>
                      </div>
                    </div>
                  </div>
                  <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-600">
                    <span>{bn ? `বৈধ: ${academicYear}` : `Valid: ${academicYear}`}</span>
                    <span className="font-semibold text-[#092C44]">
                      {bn ? 'অধ্যক্ষের স্বাক্ষর' : 'Principal Signature'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        ) : mode === 'admit_card' ? (
          <div className="space-y-4">
            {targetStudents.map((stu) => {
              const code = buildVerificationCode('admit_card', stu.id, academicYear);
              return (
                <article
                  key={stu.id}
                  className="rounded-xl border-2 border-[#092C44] bg-white p-5 space-y-4 break-inside-avoid"
                >
                  <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={getAssetUrl('assets/madrasa-logo.png')}
                        alt={madrasaTitle}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 object-contain shrink-0"
                      />
                      <div>
                        <h3 className="font-display text-lg font-bold text-[#092C44]">
                          {madrasaTitle}
                        </h3>
                        <p className="text-xs font-semibold text-[#136F46]">
                          {bn
                            ? `${examTermLabel(examTerm, 'bn')} পরীক্ষা ${formatNumber(academicYear, 'bn')} · প্রবেশপত্র`
                            : `${examTermLabel(examTerm, 'en')} Exam ${academicYear} · Admit Card`}
                        </p>
                      </div>
                    </div>
                    <div className="text-center shrink-0">
                      {qrMap[stu.id] && (
                        <img
                          src={qrMap[stu.id]}
                          alt={`QR ${code}`}
                          className="w-16 h-16 border border-slate-200 rounded-md p-0.5 bg-white mx-auto"
                        />
                      )}
                      <p className="font-mono-tabular text-[9px] text-slate-500 mt-0.5">{code}</p>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-x-6 gap-y-2 text-xs sm:text-sm">
                    <p>
                      <span className="text-slate-500">{bn ? 'নাম:' : 'Name:'}</span>{' '}
                      <strong className="text-slate-900">
                        {bn ? stu.nameBn : stu.nameEn || stu.nameBn}
                      </strong>
                    </p>
                    <p>
                      <span className="text-slate-500">{bn ? 'শ্রেণি:' : 'Class:'}</span>{' '}
                      <strong>{classLabel}</strong>
                    </p>
                    <p className="font-mono-tabular">
                      <span className="text-slate-500 font-sans">{bn ? 'রোল:' : 'Roll:'}</span>{' '}
                      <strong className="text-[#092C44]">
                        {stu.classRoll ? formatNumber(stu.classRoll, lang) : '—'}
                      </strong>
                    </p>
                  </div>

                  {classExamRows.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border border-slate-200">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                            <th className="py-1.5 px-2.5 text-left">{bn ? 'তারিখ' : 'Date'}</th>
                            <th className="py-1.5 px-2.5 text-left">{bn ? 'সময়' : 'Time'}</th>
                            <th className="py-1.5 px-2.5 text-left">{bn ? 'বিষয়' : 'Subject'}</th>
                            <th className="py-1.5 px-2.5 text-left">{bn ? 'কক্ষ' : 'Room'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {classExamRows.map((row) => (
                            <tr key={row.id}>
                              <td className="py-1.5 px-2.5 font-mono-tabular">{row.dateKey}</td>
                              <td className="py-1.5 px-2.5 font-mono-tabular">
                                {row.startTime}–{row.endTime}
                              </td>
                              <td className="py-1.5 px-2.5 font-semibold">
                                {bn ? row.subjectBn : row.subjectEn || row.subjectBn}
                              </td>
                              <td className="py-1.5 px-2.5">{row.room || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="flex items-end justify-between pt-5 text-xs text-slate-600">
                    <span>{bn ? `ইস্যু তারিখ: ${today}` : `Issued: ${today}`}</span>
                    <span className="border-t border-slate-400 pt-1 px-4 font-semibold text-slate-800">
                      {bn ? 'পরীক্ষা নিয়ন্ত্রক / অধ্যক্ষ' : 'Exam Controller / Principal'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          targetStudents.map((stu) => {
            const code = buildVerificationCode(certKind, stu.id, academicYear);
            const name = bn ? stu.nameBn : stu.nameEn || stu.nameBn;
            const bodyText =
              certKind === 'transfer_cert'
                ? bn
                  ? `এতদ্বারা প্রত্যয়ন করা যাচ্ছে যে, ${name} (ভর্তি নং: ${stu.admissionNo || '—'}, রোল: ${stu.classRoll ? formatNumber(stu.classRoll, 'bn') : '—'}) অত্র মাদ্রাসার ${classLabel} শ্রেণির শিক্ষার্থী ছিল। তাকে নিয়ম অনুযায়ী ছাড়পত্র প্রদান করা হলো।`
                  : `This certifies that ${name} (Adm No: ${stu.admissionNo || '—'}, Roll: ${stu.classRoll ?? '—'}) was a student of ${classLabel} at this madrasa and is hereby granted a Transfer Certificate.`
                : certKind === 'character_cert'
                  ? bn
                    ? `এতদ্বারা প্রত্যয়ন করা যাচ্ছে যে, ${name} অত্র মাদ্রাসার ${classLabel} শ্রেণির একজন নিয়মিত শিক্ষার্থী। আমার জানামতে তার আচরণ ও নৈতিক চরিত্র অত্যন্ত সন্তোষজনক। আমি তার উজ্জ্বল ভবিষ্যৎ কামনা করি।`
                    : `This certifies that ${name} is a regular student of ${classLabel} at this madrasa. To the best of my knowledge, their conduct and character are satisfactory. We wish them every success.`
                  : bn
                    ? `এতদ্বারা প্রত্যয়ন করা যাচ্ছে যে, ${name} (রোল: ${stu.classRoll ? formatNumber(stu.classRoll, 'bn') : '—'}) ${academicYear} শিক্ষাবর্ষে অত্র মাদ্রাসার ${classLabel} শ্রেণিতে নিয়মিত অধ্যয়নরত রয়েছে।`
                    : `This certifies that ${name} (Roll: ${stu.classRoll ?? '—'}) is currently enrolled as a regular student in ${classLabel} for the ${academicYear} academic session.`;

            return (
              <article
                key={stu.id}
                className="rounded-xl border-2 border-[#092C44] bg-white p-6 sm:p-8 space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-300 pb-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={getAssetUrl('assets/madrasa-logo.png')}
                      alt={madrasaTitle}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 object-contain shrink-0"
                    />
                    <div>
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-[#092C44]">
                        {madrasaTitle}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                        {CERT_LABELS[certKind][lang]} · {academicYear}
                      </p>
                    </div>
                  </div>
                  <div className="text-center shrink-0">
                    {qrMap[stu.id] && (
                      <img
                        src={qrMap[stu.id]}
                        alt={`QR ${code}`}
                        className="w-20 h-20 border border-slate-200 rounded-lg p-1 bg-white mx-auto"
                      />
                    )}
                    <p className="font-mono-tabular text-[10px] text-slate-600 mt-1">{code}</p>
                  </div>
                </div>

                <p className="text-base leading-8 text-slate-800">{bodyText}</p>

                <div className="flex items-end justify-between pt-8 text-xs sm:text-sm text-slate-600">
                  <p className="font-mono-tabular">
                    {bn ? `তারিখ: ${today}` : `Date: ${today}`}
                  </p>
                  <p className="border-t border-slate-400 pt-1.5 px-6 font-bold text-[#092C44]">
                    {bn ? 'অধ্যক্ষের স্বাক্ষর' : 'Principal Signature'}
                  </p>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
