import { useMemo, useRef, useState } from 'react';
import { CalendarClock, Download, LayoutGrid, Plus, Printer, Trash2 } from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import { todayLocalDateKey } from '../../lib/calendar';
import { exportPrintablePdfFile, triggerSmartPrint } from '../../lib/printDocument';
import { examTermLabel, normalizeExamYear } from '../../lib/reportCard';
import {
  filterExamSchedules,
  formatClassLabel,
  generateSeatPlan,
} from '../../lib/v2/examPlanner';
import { ConfirmActionModal } from './ConfirmActionModal';
import type {
  AcademicClass,
  ExamScheduleEntry,
  ExamSchedulePayload,
  ExamTerm,
  LangMode,
  StudentAdmission,
} from '../../types/madrasa';

interface ExamPlannerPanelProps {
  lang: LangMode;
  madrasaName: string;
  academicYear: string;
  classes: AcademicClass[];
  students: StudentAdmission[];
  examSchedules: ExamScheduleEntry[];
  canManage: boolean;
  /** null = all classes; string[] = only these classIds may be created/deleted. */
  manageableClassIds?: string[] | null;
  onSaveSchedule: (payload: ExamSchedulePayload) => Promise<void>;
  onDeleteSchedule: (entry: ExamScheduleEntry) => Promise<void>;
  onNotify?: (msg: string) => void;
}

export function ExamPlannerPanel({
  lang,
  madrasaName,
  academicYear,
  classes,
  students,
  examSchedules,
  canManage,
  manageableClassIds = null,
  onSaveSchedule,
  onDeleteSchedule,
  onNotify,
}: ExamPlannerPanelProps) {
  const bn = lang === 'bn';
  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );
  const year = normalizeExamYear(academicYear || String(new Date().getFullYear()));

  const [subTab, setSubTab] = useState<'routine' | 'seat_plan'>('routine');
  const [term, setTerm] = useState<ExamTerm>('annual');
  const [classFilter, setClassFilter] = useState<string>(() => {
    if (Array.isArray(manageableClassIds) && manageableClassIds.length > 0) {
      const firstMatch = sortedClasses.find((c) => manageableClassIds.includes(c.id));
      if (firstMatch) return firstMatch.id;
    }
    return sortedClasses[0]?.id || 'all';
  });

  // Schedule creation form
  const [dateKey, setDateKey] = useState<string>(todayLocalDateKey());
  const [startTime, setStartTime] = useState<string>('10:00');
  const [endTime, setEndTime] = useState<string>('12:30');
  const [subjectBn, setSubjectBn] = useState<string>('');
  const [room, setRoom] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExamScheduleEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Seat plan state
  const [seatClassIds, setSeatClassIds] = useState<string[]>(() =>
    sortedClasses.slice(0, 4).map((c) => c.id)
  );
  const [roomsText, setRoomsText] = useState<string>('');

  const printRef = useRef<HTMLDivElement | null>(null);

  const visibleSchedules = useMemo(
    () => filterExamSchedules(examSchedules, { examYear: year, term, classId: classFilter }),
    [examSchedules, year, term, classFilter]
  );

  const canManageClass = (clsId: string) =>
    canManage && (manageableClassIds === null || manageableClassIds.includes(clsId));
  const canAddSelectedClass = canManageClass(classFilter);

  const parsedRooms = useMemo(() => {
    return roomsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [namePart, capPart] = line.split(/[:=,]/);
        return {
          name: (namePart || '').trim(),
          capacity: Math.max(1, Math.min(200, Number((capPart || '24').trim()) || 24)),
        };
      })
      .filter((r) => r.name.length > 0);
  }, [roomsText]);

  const seatPlans = useMemo(
    () =>
      generateSeatPlan({
        students,
        selectedClassIds: seatClassIds,
        rooms: parsedRooms,
      }),
    [students, seatClassIds, parsedRooms]
  );

  const totalSeated = seatPlans.reduce((sum, p) => sum + p.seats.length, 0);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!dateKey) {
      setFormError(bn ? 'পরীক্ষার তারিখ নির্বাচন করুন।' : 'Please select an exam date.');
      return;
    }
    if (!subjectBn.trim()) {
      setFormError(bn ? 'বিষয়ের নাম লিখুন।' : 'Please enter the subject name.');
      return;
    }
    if (startTime && endTime && endTime <= startTime) {
      setFormError(
        bn
          ? 'শেষের সময় শুরুর সময়ের চেয়ে পরে হতে হবে।'
          : 'End time must be after start time.'
      );
      return;
    }
    const targetClassId = classFilter !== 'all' ? classFilter : sortedClasses[0]?.id || '';
    if (!targetClassId) {
      setFormError(bn ? 'অন্তত একটি শ্রেণি থাকা প্রয়োজন।' : 'Select a valid class first.');
      return;
    }
    setSaving(true);
    try {
      await onSaveSchedule({
        examYear: year,
        term,
        classId: targetClassId,
        dateKey,
        startTime,
        endTime,
        subjectBn: subjectBn.trim(),
        subjectEn: subjectBn.trim(),
        room: room.trim(),
      });
      setSubjectBn('');
      setFormError(null);
      onNotify?.(bn ? 'পরীক্ষার রুটিন যুক্ত হয়েছে' : 'Exam schedule added');
    } catch (err) {
      const msg = err instanceof Error ? err.message : bn ? 'সংরক্ষণ করা যায়নি' : 'Save failed';
      setFormError(msg);
      onNotify?.(msg);
    } finally {
      setSaving(false);
    }
  };

  const toggleSeatClass = (cid: string) => {
    setSeatClassIds((prev) =>
      prev.includes(cid) ? prev.filter((id) => id !== cid) : [...prev, cid]
    );
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="font-display text-lg font-bold text-[#092C44] flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-[#136F46]" />
            <span>
              {bn ? 'পরীক্ষার রুটিন ও স্বয়ংক্রিয় সিট প্ল্যান' : 'Exam Routine & Seat Plan Generator'}
            </span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {bn
              ? 'ভিন্ন শ্রেণির শিক্ষার্থীদের মিশিয়ে আসন বিন্যাস ও প্রিন্টযোগ্য পরীক্ষার সময়সূচি'
              : 'Class-wise exam schedule and interleaved anti-copying room seat plans'}
          </p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('routine')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer ${
              subTab === 'routine' ? 'bg-[#092C44] text-white' : 'text-slate-700 hover:text-[#092C44]'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>{bn ? 'পরীক্ষার রুটিন' : 'Routine'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('seat_plan')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer ${
              subTab === 'seat_plan' ? 'bg-[#092C44] text-white' : 'text-slate-700 hover:text-[#092C44]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{bn ? 'সিট প্ল্যান' : 'Seat Plan'}</span>
          </button>
        </div>
      </div>

      {subTab === 'routine' ? (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center gap-2.5">
            <select
              value={term}
              onChange={(e) => setTerm(e.target.value as ExamTerm)}
              className="min-h-[40px] px-3 py-1.5 text-xs sm:text-sm font-semibold bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="first">{examTermLabel('first', lang)}</option>
              <option value="second">{examTermLabel('second', lang)}</option>
              <option value="annual">{examTermLabel('annual', lang)}</option>
            </select>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="min-h-[40px] px-3 py-1.5 text-xs sm:text-sm font-semibold bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="all">{bn ? 'সকল শ্রেণি' : 'All Classes'}</option>
              {sortedClasses.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {bn ? cls.nameBn : cls.nameEn || cls.nameBn}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() =>
                  exportPrintablePdfFile(
                    printRef.current,
                    `${madrasaName} - Exam_Routine_${term}_${year}`,
                    lang,
                    onNotify
                  )
                }
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{bn ? 'রুটিন ফাইল' : 'Download'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSmartPrint({
                    targetElement: printRef.current,
                    title: `${madrasaName} - Exam_Routine_${term}_${year}`,
                    lang,
                    onNotify,
                  })
                }
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{bn ? 'রুটিন প্রিন্ট' : 'Print Routine'}</span>
              </button>
            </div>
          </div>

          {canAddSelectedClass && (
            <form
              onSubmit={handleAdd}
              noValidate
              className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 p-4 rounded-xl bg-slate-50 border border-slate-200"
            >
              {formError && (
                <p
                  role="alert"
                  className="col-span-full px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-800"
                >
                  {formError}
                </p>
              )}
              <input
                type="date"
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                required
                className="min-h-[40px] px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
                className="min-h-[40px] px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
                className="min-h-[40px] px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                value={subjectBn}
                onChange={(e) => setSubjectBn(e.target.value)}
                placeholder={bn ? 'বিষয়ের নাম (যেমন: আরবি)' : 'Subject name'}
                required
                className="min-h-[40px] px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder={bn ? 'কক্ষ নং' : 'Room'}
                className="min-h-[40px] px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0f5838] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{bn ? 'যুক্ত করুন' : 'Add'}</span>
              </button>
            </form>
          )}

          <div ref={printRef} className="print-clean-container">
            <div className="hidden print-only border-b border-slate-300 pb-2 mb-3">
              <p className="font-display text-lg font-bold text-[#092C44]">{madrasaName}</p>
              <p className="text-xs text-slate-600">
                {examTermLabel(term, lang)} {year} · {bn ? 'পরীক্ষার সময়সূচি' : 'Exam Schedule'}
              </p>
            </div>
            {visibleSchedules.length === 0 ? (
              <p className="py-8 text-center text-xs sm:text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
                {bn
                  ? 'এই পরীক্ষার জন্য এখনো কোনো রুটিন যুক্ত করা হয়নি।'
                  : 'No exam schedule entries added for this term yet.'}
              </p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3">{bn ? 'তারিখ' : 'Date'}</th>
                      <th className="py-2.5 px-3">{bn ? 'সময়' : 'Time'}</th>
                      <th className="py-2.5 px-3">{bn ? 'শ্রেণি' : 'Class'}</th>
                      <th className="py-2.5 px-3">{bn ? 'বিষয়' : 'Subject'}</th>
                      <th className="py-2.5 px-3">{bn ? 'কক্ষ' : 'Room'}</th>
                      {canManage && <th className="no-print py-2.5 px-3 text-right">{bn ? 'মুছুন' : 'Remove'}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleSchedules.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#092C44] whitespace-nowrap">
                          {row.dateKey}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular whitespace-nowrap">
                          {row.startTime}–{row.endTime}
                        </td>
                        <td className="py-2.5 px-3">{formatClassLabel(classes, row.classId, lang)}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {bn ? row.subjectBn : row.subjectEn || row.subjectBn}
                        </td>
                        <td className="py-2.5 px-3">{row.room || '—'}</td>
                        {canManage && (
                          <td className="no-print py-2.5 px-3 text-right">
                            {canManageClass(row.classId) && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(row)}
                                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center p-2 text-red-700 hover:bg-red-50 rounded-xl cursor-pointer"
                                aria-label={bn ? 'মুছুন' : 'Delete'}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#092C44]">
                {bn ? 'যে শ্রেণিগুলোর সিট প্ল্যান হবে (টিক দিন):' : 'Select classes to interleave:'}
              </p>
              <div className="flex flex-wrap gap-2">
                {sortedClasses.map((cls) => {
                  const checked = seatClassIds.includes(cls.id);
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => toggleSeatClass(cls.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#136F46] text-white border-[#136F46]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {bn ? cls.nameBn : cls.nameEn || cls.nameBn}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#092C44]">
                {bn ? 'কক্ষ ও আসন সংখ্যা (প্রতি লাইনে নাম:সংখ্যা)' : 'Rooms & capacities (Name:Capacity per line)'}
              </label>
              <textarea
                value={roomsText}
                onChange={(e) => setRoomsText(e.target.value)}
                rows={3}
                placeholder={bn ? 'উদাহরণ:\nকক্ষ-১০১:24\nকক্ষ-১০২:24' : 'Example:\nRoom-101:24\nRoom-102:24'}
                className="w-full p-2.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
              />
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600 font-mono-tabular">
              {bn
                ? `মোট বিন্যস্ত শিক্ষার্থী: ${formatNumber(totalSeated, 'bn')} জন · কক্ষ: ${formatNumber(seatPlans.length, 'bn')}টি`
                : `Total seated: ${totalSeated} · Rooms: ${seatPlans.length}`}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  exportPrintablePdfFile(
                    printRef.current,
                    `${madrasaName} - Seat_Plan_${year}`,
                    lang,
                    onNotify
                  )
                }
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{bn ? 'ফাইল ডাউনলোড' : 'Download File'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSmartPrint({
                    targetElement: printRef.current,
                    title: `${madrasaName} - Seat_Plan_${year}`,
                    lang,
                    onNotify,
                  })
                }
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{bn ? 'সিট প্ল্যান প্রিন্ট' : 'Print Seat Plan'}</span>
              </button>
            </div>
          </div>

          <div ref={printRef} className="print-clean-container space-y-5">
            {seatPlans.length === 0 ? (
              <p className="py-8 text-center text-xs sm:text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
                {bn
                  ? 'অন্তত একটি শ্রেণি ও কক্ষ নির্ধারণ করুন।'
                  : 'Select at least one class and room to generate a seat plan.'}
              </p>
            ) : (
              seatPlans.map((plan) => (
                <div key={plan.roomName} className="border border-slate-300 rounded-xl overflow-hidden break-inside-avoid">
                  <div className="bg-[#092C44] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="font-bold">{plan.roomName}</span>
                    <span className="font-mono-tabular text-amber-300">
                      {bn
                        ? `${formatNumber(plan.seats.length, 'bn')} / ${formatNumber(plan.capacity, 'bn')} আসন`
                        : `${plan.seats.length} / ${plan.capacity} seats`}
                    </span>
                  </div>
                  {plan.seats.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500">{bn ? 'খালি কক্ষ' : 'Empty room'}</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 p-3">
                      {plan.seats.map((seat) => (
                        <div
                          key={`${plan.roomName}-${seat.seatNo}`}
                          className="p-2.5 border border-slate-200 rounded-lg bg-slate-50/70 text-xs"
                        >
                          <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono-tabular">
                            <span className="font-bold text-[#092C44]">
                              {bn ? `আসন ${formatNumber(seat.seatNo, 'bn')}` : `Seat ${seat.seatNo}`}
                            </span>
                            <span>
                              {bn ? `বেঞ্চ ${formatNumber(seat.benchNo, 'bn')}` : `Bench ${seat.benchNo}`} ·{' '}
                              {seat.position === 'left' ? (bn ? 'বাম' : 'L') : (bn ? 'ডান' : 'R')}
                            </span>
                          </div>
                          <p className="font-bold text-slate-900 mt-1 truncate">
                            {bn ? seat.nameBn : seat.nameEn}
                          </p>
                          <p className="text-[11px] text-[#136F46] font-semibold mt-0.5 font-mono-tabular">
                            {formatClassLabel(classes, seat.classId, lang)} ·{' '}
                            {bn ? 'রোল' : 'Roll'} {seat.classRoll ? formatNumber(seat.classRoll, lang) : '—'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        lang={lang}
        busy={deleting}
        title={bn ? 'পরীক্ষার রুটিন মুছবেন?' : 'Delete exam schedule?'}
        description={
          deleteTarget
            ? bn
              ? `${formatClassLabel(classes, deleteTarget.classId, lang)} · ${deleteTarget.subjectBn} (${deleteTarget.dateKey}) — এটি স্থায়ীভাবে মুছে যাবে।`
              : `${formatClassLabel(classes, deleteTarget.classId, lang)} · ${deleteTarget.subjectEn || deleteTarget.subjectBn} (${deleteTarget.dateKey}) will be permanently removed.`
            : ''
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          try {
            await onDeleteSchedule(deleteTarget);
            setDeleteTarget(null);
          } catch {
            onNotify?.(bn ? 'রুটিন মোছা যায়নি — আবার চেষ্টা করুন।' : 'Could not delete schedule.');
          } finally {
            setDeleting(false);
          }
        }}
      />
    </section>
  );
}
