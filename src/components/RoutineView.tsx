import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Clock,
  Download,
  Edit3,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  formatNumber,
  getTodayWeekdayKey,
  WEEKDAY_OPTIONS,
} from '../lib/i18n';
import { exportRoutineCsv } from '../lib/workspaceService';
import {
  FIELD_LIMITS,
  type AcademicClass,
  type LangMode,
  type RoutineEntry,
  type RoutineEntryPayload,
  type WeekdayKey,
  type WorkspaceMember,
} from '../types/madrasa';

interface RoutineViewProps {
  madrasaName: string;
  classes: AcademicClass[];
  routines: RoutineEntry[];
  members: WorkspaceMember[];
  canEdit: boolean;
  editableClassIds: string[] | null;
  lang: LangMode;
  onSaveRoutine: (
    routineId: string | null,
    payload: RoutineEntryPayload
  ) => Promise<void>;
  onDeleteRoutine: (routineId: string) => Promise<void>;
  onSeedDefaultRoutine: (classId: string) => Promise<void>;
  onPromptUnlock: () => void;
}

export function RoutineView({
  madrasaName,
  classes,
  routines,
  members,
  canEdit,
  editableClassIds,
  lang,
  onSaveRoutine,
  onDeleteRoutine,
  onSeedDefaultRoutine,
  onPromptUnlock,
}: RoutineViewProps) {
  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );
  const classMap = useMemo(
    () => new Map(sortedClasses.map((c) => [c.id, c])),
    [sortedClasses]
  );
  const todayKey = getTodayWeekdayKey(new Date());

  const [viewMode, setViewMode] = useState<'by_class' | 'by_teacher'>('by_class');
  const [selectedClassId, setSelectedClassId] = useState<string>(
    sortedClasses[0]?.id || 'class-6'
  );
  const [selectedDay, setSelectedDay] = useState<WeekdayKey | 'all'>(
    todayKey === 'fri' ? 'sat' : todayKey
  );
  const [selectedTeacher, setSelectedTeacher] = useState<string>('all');
  const [seeding, setSeeding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<RoutineEntry | null>(null);
  const [formDay, setFormDay] = useState<WeekdayKey>(todayKey === 'fri' ? 'sat' : todayKey);
  const [formPeriod, setFormPeriod] = useState<string>('1');
  const [formStartTime, setFormStartTime] = useState<string>('08:30');
  const [formEndTime, setFormEndTime] = useState<string>('09:15');
  const [formClassId, setFormClassId] = useState<string>(sortedClasses[0]?.id || 'class-6');
  const [formSubjectBn, setFormSubjectBn] = useState<string>('');
  const [formSubjectEn, setFormSubjectEn] = useState<string>('');
  const [formTeacherName, setFormTeacherName] = useState<string>('');
  const [formTeacherEmail, setFormTeacherEmail] = useState<string>('');
  const [formRoom, setFormRoom] = useState<string>('কক্ষ-১০১');
  const [saving, setSaving] = useState(false);

  const canModifyClass = (classId: string) =>
    canEdit && (!editableClassIds || editableClassIds.includes(classId));

  const dayOrderMap = useMemo(
    () => new Map(WEEKDAY_OPTIONS.map((w, i) => [w.key, i])),
    []
  );

  // Unique teachers across routine entries + registered staff members
  const teacherList = useMemo(() => {
    const map = new Map<string, { name: string; count: number; classes: Set<string> }>();
    for (const r of routines) {
      const name = r.teacherName.trim();
      if (!name) continue;
      const existing = map.get(name) || { name, count: 0, classes: new Set<string>() };
      existing.count += 1;
      existing.classes.add(r.classId);
      map.set(name, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [routines]);

  const teacherNameSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const r of routines) if (r.teacherName.trim()) set.add(r.teacherName.trim());
    for (const m of members) if (m.displayName.trim()) set.add(m.displayName.trim());
    return Array.from(set).sort();
  }, [routines, members]);

  const classRoutines = useMemo(() => {
    return routines
      .filter((r) => r.classId === selectedClassId)
      .filter((r) => selectedDay === 'all' || r.dayOfWeek === selectedDay)
      .sort((a, b) => {
        const dDiff = (dayOrderMap.get(a.dayOfWeek) ?? 9) - (dayOrderMap.get(b.dayOfWeek) ?? 9);
        if (dDiff !== 0) return dDiff;
        return a.periodOrder - b.periodOrder;
      });
  }, [routines, selectedClassId, selectedDay, dayOrderMap]);

  const teacherRoutines = useMemo(() => {
    return routines
      .filter((r) => selectedTeacher === 'all' || r.teacherName.trim() === selectedTeacher)
      .filter((r) => selectedDay === 'all' || r.dayOfWeek === selectedDay)
      .sort((a, b) => {
        const dDiff = (dayOrderMap.get(a.dayOfWeek) ?? 9) - (dayOrderMap.get(b.dayOfWeek) ?? 9);
        if (dDiff !== 0) return dDiff;
        return a.periodOrder - b.periodOrder;
      });
  }, [routines, selectedTeacher, selectedDay, dayOrderMap]);

  const totalSlotsInSelectedClass = useMemo(
    () => routines.filter((r) => r.classId === selectedClassId).length,
    [routines, selectedClassId]
  );

  const openAddModal = (presetClassId?: string, presetDay?: WeekdayKey) => {
    if (!canEdit) {
      onPromptUnlock();
      return;
    }
    setEditingEntry(null);
    setFormClassId(presetClassId || selectedClassId || sortedClasses[0]?.id || 'class-6');
    setFormDay(presetDay || (selectedDay === 'all' ? 'sat' : selectedDay));
    const existingPeriods = routines.filter(
      (r) =>
        r.classId === (presetClassId || selectedClassId) &&
        r.dayOfWeek === (presetDay || (selectedDay === 'all' ? 'sat' : selectedDay))
    );
    const nextPeriod = existingPeriods.length > 0
      ? Math.max(...existingPeriods.map((p) => p.periodOrder)) + 1
      : 1;
    setFormPeriod(String(Math.min(10, nextPeriod)));
    setFormStartTime('08:30');
    setFormEndTime('09:15');
    setFormSubjectBn('');
    setFormSubjectEn('');
    setFormTeacherName(selectedTeacher !== 'all' ? selectedTeacher : '');
    setFormTeacherEmail('');
    setFormRoom('কক্ষ-১০১');
    setActionError(null);
    setModalOpen(true);
  };

  const openEditModal = (entry: RoutineEntry) => {
    if (!canModifyClass(entry.classId)) {
      onPromptUnlock();
      return;
    }
    setEditingEntry(entry);
    setFormDay(entry.dayOfWeek);
    setFormPeriod(String(entry.periodOrder));
    setFormStartTime(entry.startTime);
    setFormEndTime(entry.endTime);
    setFormClassId(entry.classId);
    setFormSubjectBn(entry.subjectBn);
    setFormSubjectEn(entry.subjectEn);
    setFormTeacherName(entry.teacherName);
    setFormTeacherEmail(entry.teacherEmail);
    setFormRoom(entry.room);
    setActionError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSubjectBn.trim() || !formTeacherName.trim()) return;
    setSaving(true);
    setActionError(null);
    try {
      await onSaveRoutine(editingEntry?.id || null, {
        dayOfWeek: formDay,
        periodOrder: Math.max(1, Math.min(20, parseInt(formPeriod, 10) || 1)),
        startTime: formStartTime.trim() || '08:30',
        endTime: formEndTime.trim() || '09:15',
        classId: formClassId,
        subjectBn: formSubjectBn.trim(),
        subjectEn: formSubjectEn.trim() || formSubjectBn.trim(),
        teacherName: formTeacherName.trim(),
        teacherEmail: formTeacherEmail.trim(),
        room: formRoom.trim(),
      });
      setModalOpen(false);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'রুটিন সংরক্ষণ করা যায়নি'
            : 'Failed to save routine entry'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSeedRoutine = async () => {
    if (!canModifyClass(selectedClassId)) {
      onPromptUnlock();
      return;
    }
    setSeeding(true);
    setActionError(null);
    try {
      await onSeedDefaultRoutine(selectedClassId);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'আদর্শ রুটিন লোড করা যায়নি'
            : 'Failed to seed default routine'
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setActionError(null);
    try {
      await onDeleteRoutine(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'রুটিন এন্ট্রি মুছে ফেলা যায়নি'
            : 'Failed to delete entry'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const selectedClass = classMap.get(selectedClassId);

  return (
    <div className="space-y-6">
      {/* Header Control Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#0B2545]" />
              <span>
                {lang === 'bn'
                  ? 'ক্লাস রুটিন ও শিক্ষক সময়সূচি'
                  : 'Class Routine & Teacher Schedule'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {lang === 'bn'
                ? 'কোন শিক্ষক কোন শ্রেণিতে কখন ও কোন কক্ষে ক্লাস নেবেন তা দেখুন ও পরিচালনা করুন'
                : 'Manage weekly class timetables and see which teacher teaches which class & time'}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportRoutineCsv(routines, classes, lang)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
            </button>
            <button
              type="button"
              onClick={() => openAddModal()}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'bn' ? 'নতুন ক্লাস / পিরিয়ড যোগ' : 'Add Class Slot'}</span>
            </button>
          </div>
        </div>

        {/* Mode Switch + Filters */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex p-1 bg-slate-100 rounded-xl w-full md:w-auto">
            <button
              type="button"
              onClick={() => setViewMode('by_class')}
              className={`flex-1 md:flex-initial min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                viewMode === 'by_class'
                  ? 'bg-white text-[#0B2545] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'শ্রেণিভিত্তিক রুটিন' : 'By Class'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('by_teacher')}
              className={`flex-1 md:flex-initial min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                viewMode === 'by_teacher'
                  ? 'bg-white text-[#0B2545] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'শিক্ষক অনুযায়ী সময়সূচি' : 'By Teacher'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {viewMode === 'by_class' ? (
              <>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B2545]"
                >
                  {sortedClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'bn' ? c.nameBn : c.nameEn}
                    </option>
                  ))}
                </select>
                {canModifyClass(selectedClassId) && (
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => void handleSeedRoutine()}
                    className="no-print min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B2545] bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                    <span>
                      {seeding
                        ? '...'
                        : lang === 'bn'
                          ? 'আদর্শ আলিয়া রুটিন লোড'
                          : 'Load Sample Routine'}
                    </span>
                  </button>
                )}
              </>
            ) : (
              <select
                value={selectedTeacher}
                onChange={(e) => setSelectedTeacher(e.target.value)}
                className="min-h-[40px] px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B2545]"
              >
                <option value="all">
                  {lang === 'bn'
                    ? `সকল শিক্ষক (${formatNumber(teacherList.length, 'bn')} জন)`
                    : `All Teachers (${teacherList.length})`}
                </option>
                {teacherList.map((tInfo) => (
                  <option key={tInfo.name} value={tInfo.name}>
                    {tInfo.name} ({formatNumber(tInfo.count, lang)}{' '}
                    {lang === 'bn' ? 'ক্লাস' : 'slots'})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Day Selector Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setSelectedDay('all')}
            className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
              selectedDay === 'all'
                ? 'bg-[#0B2545] text-white border-[#0B2545]'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {lang === 'bn' ? 'পুরো সপ্তাহ' : 'Full Week'}
          </button>
          {WEEKDAY_OPTIONS.filter((w) => !w.isWeekend).map((w) => {
            const active = selectedDay === w.key;
            const isToday = todayKey === w.key;
            return (
              <button
                key={w.key}
                type="button"
                onClick={() => setSelectedDay(w.key)}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0B2545] text-white border-[#0B2545]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {lang === 'bn' ? w.bn : w.en}
                {isToday && (
                  <span className={active ? 'text-amber-300' : 'text-emerald-700'}>
                    {' · '}
                    {lang === 'bn' ? 'আজ' : 'Today'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {actionError && (
        <div className="flex items-center justify-between gap-3 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="p-1 hover:bg-red-100 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* VIEW 1: CLASS TIMETABLE */}
      {viewMode === 'by_class' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container">
          <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                {selectedClass
                  ? lang === 'bn'
                    ? selectedClass.nameBn
                    : selectedClass.nameEn
                  : selectedClassId}{' '}
                —{' '}
                {selectedDay === 'all'
                  ? lang === 'bn'
                    ? 'সাপ্তাহিক রুটিন'
                    : 'Weekly Routine'
                  : WEEKDAY_OPTIONS.find((w) => w.key === selectedDay)?.[lang]}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {madrasaName} ·{' '}
                {lang === 'bn'
                  ? `মোট ${formatNumber(classRoutines.length, 'bn')}টি পিরিয়ড প্রদর্শিত`
                  : `${classRoutines.length} periods shown`}
              </p>
            </div>
          </div>

          {classRoutines.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Clock className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-800">
                  {totalSlotsInSelectedClass === 0
                    ? lang === 'bn'
                      ? 'এই শ্রেণির জন্য এখনো কোনো রুটিন তৈরি হয়নি'
                      : 'No routine created yet for this class'
                    : lang === 'bn'
                      ? 'নির্বাচিত দিনে কোনো ক্লাস নির্ধারিত নেই'
                      : 'No classes scheduled on this day'}
                </p>
                <p className="text-xs text-slate-500">
                  {lang === 'bn'
                    ? '১ ক্লিকে আদর্শ আলিয়া রুটিন লোড করুন অথবা নিজে পিরিয়ড ও শিক্ষক যোগ করুন।'
                    : 'Load the default Alia routine in one click or add periods manually.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {totalSlotsInSelectedClass === 0 && (
                  <button
                    type="button"
                    onClick={() => void handleSeedRoutine()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B2545] bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'bn' ? 'আদর্শ আলিয়া রুটিন লোড করুন' : 'Load Default Routine'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openAddModal()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'নতুন পিরিয়ড যোগ করুন' : 'Add Period'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    {selectedDay === 'all' && (
                      <th className="py-2.5 pl-6 pr-3">{lang === 'bn' ? 'বার' : 'Day'}</th>
                    )}
                    <th className={`py-2.5 ${selectedDay === 'all' ? 'px-3' : 'pl-6 pr-3'}`}>
                      {lang === 'bn' ? 'পিরিয়ড' : 'Period'}
                    </th>
                    <th className="py-2.5 px-3">{lang === 'bn' ? 'সময়' : 'Time'}</th>
                    <th className="py-2.5 px-3">{lang === 'bn' ? 'বিষয় / কিতাব' : 'Subject'}</th>
                    <th className="py-2.5 px-3">{lang === 'bn' ? 'নির্ধারিত শিক্ষক' : 'Teacher'}</th>
                    <th className="py-2.5 px-3">{lang === 'bn' ? 'কক্ষ' : 'Room'}</th>
                    <th className="no-print py-2.5 pl-3 pr-6 text-right">
                      {lang === 'bn' ? 'কার্যক্রম' : 'Actions'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classRoutines.map((entry) => {
                    const dayObj = WEEKDAY_OPTIONS.find((w) => w.key === entry.dayOfWeek);
                    const isConfirming = confirmDeleteId === entry.id;
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/70">
                        {selectedDay === 'all' && (
                          <td className="py-3 pl-6 pr-3 font-semibold text-slate-700 whitespace-nowrap">
                            {dayObj ? (lang === 'bn' ? dayObj.bn : dayObj.en) : entry.dayOfWeek}
                          </td>
                        )}
                        <td
                          className={`py-3 ${selectedDay === 'all' ? 'px-3' : 'pl-6 pr-3'} font-mono-tabular font-bold text-[#0B2545] whitespace-nowrap`}
                        >
                          {formatNumber(entry.periodOrder, lang)}
                        </td>
                        <td className="py-3 px-3 font-mono-tabular text-slate-700 whitespace-nowrap">
                          {entry.startTime} – {entry.endTime}
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-900">
                          {lang === 'bn' ? entry.subjectBn : entry.subjectEn || entry.subjectBn}
                        </td>
                        <td className="py-3 px-3 font-medium text-[#0B2545]">
                          {entry.teacherName}
                        </td>
                        <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                          {entry.room || '—'}
                        </td>
                        <td className="no-print py-3 pl-3 pr-6 text-right whitespace-nowrap">
                          {canModifyClass(entry.classId) ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(entry)}
                                className="p-1.5 text-slate-500 hover:text-[#0B2545] rounded hover:bg-slate-100 cursor-pointer"
                                title={lang === 'bn' ? 'সম্পাদনা' : 'Edit'}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              {isConfirming ? (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={deletingId === entry.id}
                                    onClick={() => void handleDelete(entry.id)}
                                    className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                                  >
                                    {deletingId === entry.id
                                      ? '...'
                                      : lang === 'bn'
                                        ? 'মুছুন'
                                        : 'Delete'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 text-[11px] text-slate-600 border border-slate-200 rounded cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(entry.id)}
                                  className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 cursor-pointer"
                                  title={lang === 'bn' ? 'মুছুন' : 'Delete'}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* VIEW 2: TEACHER-WISE SCHEDULE */}
      {viewMode === 'by_teacher' && (
        <div className="space-y-5">
          {/* Teacher Load Summary Cards */}
          {teacherList.length > 0 && (
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {teacherList.map((tInfo) => {
                const isSelected = selectedTeacher === tInfo.name;
                return (
                  <button
                    key={tInfo.name}
                    type="button"
                    onClick={() =>
                      setSelectedTeacher((cur) => (cur === tInfo.name ? 'all' : tInfo.name))
                    }
                    className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0B2545] text-white border-[#0B2545]'
                        : 'bg-white text-slate-900 border-slate-200 hover:border-[#0B2545]'
                    }`}
                  >
                    <p className="text-sm font-bold truncate">{tInfo.name}</p>
                    <p
                      className={`text-xs mt-1 font-mono-tabular ${
                        isSelected ? 'text-slate-200' : 'text-slate-600'
                      }`}
                    >
                      {lang === 'bn'
                        ? `সাপ্তাহিক ${formatNumber(tInfo.count, 'bn')} ক্লাস · ${formatNumber(tInfo.classes.size, 'bn')}টি শ্রেণি`
                        : `${tInfo.count} weekly slots · ${tInfo.classes.size} classes`}
                    </p>
                  </button>
                );
              })}
            </section>
          )}

          {/* Teacher Schedule Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                {selectedTeacher === 'all'
                  ? lang === 'bn'
                    ? 'সকল শিক্ষকের ক্লাস সময়সূচি'
                    : 'All Teachers Class Schedule'
                  : `${selectedTeacher} — ${
                      lang === 'bn' ? 'নির্ধারিত ক্লাস তালিকা' : 'Assigned Classes'
                    }`}
              </h3>
              <span className="text-xs font-mono-tabular text-slate-500">
                {formatNumber(teacherRoutines.length, lang)}{' '}
                {lang === 'bn' ? 'টি ক্লাস' : 'slots'}
              </span>
            </div>

            {teacherRoutines.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                {lang === 'bn'
                  ? 'এই ফিল্টারে কোনো শিক্ষকের ক্লাস পাওয়া যায়নি। "শ্রেণিভিত্তিক রুটিন" থেকে আদর্শ রুটিন লোড করুন বা নতুন পিরিয়ড যোগ করুন।'
                  : 'No teacher schedule entries found. Add routine slots to see teacher assignments.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 pl-6 pr-3">{lang === 'bn' ? 'শিক্ষকের নাম' : 'Teacher'}</th>
                      <th className="py-2.5 px-3">{lang === 'bn' ? 'বার' : 'Day'}</th>
                      <th className="py-2.5 px-3">{lang === 'bn' ? 'সময় (পিরিয়ড)' : 'Time'}</th>
                      <th className="py-2.5 px-3">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
                      <th className="py-2.5 px-3">{lang === 'bn' ? 'বিষয়' : 'Subject'}</th>
                      <th className="py-2.5 pr-6 pl-3">{lang === 'bn' ? 'কক্ষ' : 'Room'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {teacherRoutines.map((entry) => {
                      const cls = classMap.get(entry.classId);
                      const dayObj = WEEKDAY_OPTIONS.find((w) => w.key === entry.dayOfWeek);
                      return (
                        <tr
                          key={entry.id}
                          onClick={() => {
                            if (canModifyClass(entry.classId)) openEditModal(entry);
                          }}
                          className="hover:bg-slate-50/80 cursor-pointer"
                        >
                          <td className="py-3 pl-6 pr-3 font-semibold text-[#0B2545]">
                            {entry.teacherName}
                          </td>
                          <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                            {dayObj ? (lang === 'bn' ? dayObj.bn : dayObj.en) : entry.dayOfWeek}
                          </td>
                          <td className="py-3 px-3 font-mono-tabular text-slate-700 whitespace-nowrap">
                            {entry.startTime} – {entry.endTime} ({formatNumber(entry.periodOrder, lang)})
                          </td>
                          <td className="py-3 px-3 font-semibold text-slate-900 whitespace-nowrap">
                            {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : entry.classId}
                          </td>
                          <td className="py-3 px-3 text-slate-700">
                            {lang === 'bn' ? entry.subjectBn : entry.subjectEn || entry.subjectBn}
                          </td>
                          <td className="py-3 pr-6 pl-3 text-slate-500 whitespace-nowrap">
                            {entry.room || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Add / Edit Routine Entry Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-xl border border-slate-200 max-h-[90dvh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-slate-900">
                {editingEntry
                  ? lang === 'bn'
                    ? 'ক্লাস রুটিন সম্পাদনা'
                    : 'Edit Routine Slot'
                  : lang === 'bn'
                    ? 'নতুন ক্লাস ও শিক্ষক নির্ধারণ'
                    : 'Assign Class & Teacher Slot'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'শ্রেণি' : 'Class'}
                  </label>
                  <select
                    value={formClassId}
                    onChange={(e) => setFormClassId(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    {sortedClasses
                      .filter((c) => !editableClassIds || editableClassIds.includes(c.id))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {lang === 'bn' ? c.nameBn : c.nameEn}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'বার (দিন)' : 'Day of Week'}
                  </label>
                  <select
                    value={formDay}
                    onChange={(e) => setFormDay(e.target.value as WeekdayKey)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    {WEEKDAY_OPTIONS.filter((w) => !w.isWeekend).map((w) => (
                      <option key={w.key} value={w.key}>
                        {lang === 'bn' ? w.bn : w.en}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'পিরিয়ড নং' : 'Period #'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    required
                    value={formPeriod}
                    onChange={(e) => setFormPeriod(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'শুরু' : 'Start'}
                  </label>
                  <input
                    type="time"
                    required
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'শেষ' : 'End'}
                  </label>
                  <input
                    type="time"
                    required
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'বিষয় / কিতাবের নাম *' : 'Subject Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.SUBJECT_NAME_MAX}
                    value={formSubjectBn}
                    onChange={(e) => setFormSubjectBn(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: কুরআন মাজিদ / গণিত' : 'e.g. Quran / Math'}
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'ইংরেজি নাম (ঐচ্ছিক)' : 'English Title (Optional)'}
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.SUBJECT_NAME_MAX}
                    value={formSubjectEn}
                    onChange={(e) => setFormSubjectEn(e.target.value)}
                    placeholder="e.g. Mathematics"
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'শিক্ষকের নাম *' : 'Teacher Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    list="madrasa-teacher-suggestions"
                    maxLength={FIELD_LIMITS.STUDENT_NAME_MAX}
                    value={formTeacherName}
                    onChange={(e) => setFormTeacherName(e.target.value)}
                    placeholder={lang === 'bn' ? 'শিক্ষকের নাম লিখুন' : 'Teacher name'}
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <datalist id="madrasa-teacher-suggestions">
                    {teacherNameSuggestions.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'কক্ষ / ভবন' : 'Room'}
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.ROOM_MAX}
                    value={formRoom}
                    onChange={(e) => setFormRoom(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: কক্ষ-১০২' : 'Room 102'}
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-xl hover:bg-[#133866] disabled:opacity-60 cursor-pointer"
                >
                  {saving
                    ? '...'
                    : lang === 'bn'
                      ? 'রুটিন সংরক্ষণ করুন'
                      : 'Save Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
