import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Calendar,
  Clock,
  Download,
  Edit3,
  LayoutGrid,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { getAssetUrl } from '../lib/appVersion';
import { useBackLayer } from '../lib/backNavigation';
import { exportPrintablePdfFile, triggerSmartPrint } from '../lib/printDocument';
import {
  buildRoutineConflictMap,
  findRoutineConflictsForEntry,
  formatNumber,
  getTodayWeekdayKey,
  STANDARD_ROUTINE_TIME_SLOTS,
  toLatinDigits,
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
  canDelete?: boolean;
  /** Role preview / read-only: hides edit, delete, seed and standardize. */
  readOnly?: boolean;
  isPreviewMode?: boolean;
  editableClassIds: string[] | null;
  defaultClassId?: string;
  defaultDay?: WeekdayKey;
  defaultViewMode?: 'by_class' | 'by_teacher';
  currentUserName?: string;
  currentUserEmail?: string;
  lang: LangMode;
  onSaveRoutine: (
    routineId: string | null,
    payload: RoutineEntryPayload
  ) => Promise<void>;
  onDeleteRoutine: (routineId: string) => Promise<void>;
  onSeedDefaultRoutine: (classId: string) => Promise<void>;
  onStandardizeTimes?: () => Promise<void>;
  onPromptUnlock: () => void;
  onNotify?: (msg: string) => void;
}

export function RoutineView({
  madrasaName,
  classes,
  routines,
  members,
  canEdit: canEditProp,
  canDelete,
  readOnly = false,
  isPreviewMode = false,
  editableClassIds,
  defaultClassId,
  defaultDay,
  defaultViewMode = 'by_class',
  currentUserName = '',
  currentUserEmail = '',
  lang,
  onSaveRoutine,
  onDeleteRoutine,
  onSeedDefaultRoutine,
  onStandardizeTimes,
  onPromptUnlock,
  onNotify,
}: RoutineViewProps) {
  const canEdit = canEditProp && !readOnly && !isPreviewMode;
  const effectiveCanDelete = canEdit && (canDelete ?? true);
  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );
  const classMap = useMemo(
    () => new Map(sortedClasses.map((c) => [c.id, c])),
    [sortedClasses]
  );
  const todayKey = getTodayWeekdayKey(new Date());

  const [viewMode, setViewMode] = useState<'by_class' | 'by_teacher'>(defaultViewMode);
  const [selectedClassId, setSelectedClassId] = useState<string>(
    defaultClassId || (editableClassIds && editableClassIds[0]) || sortedClasses[0]?.id || 'class-6'
  );
  const [selectedDay, setSelectedDay] = useState<WeekdayKey | 'all'>(
    defaultDay || (todayKey === 'fri' ? 'sat' : todayKey)
  );
  // Search results navigate here with a class/day: follow them.
  useEffect(() => {
    if (defaultClassId) setSelectedClassId(defaultClassId);
  }, [defaultClassId]);
  useEffect(() => {
    if (defaultDay) setSelectedDay(defaultDay);
  }, [defaultDay]);
  const [selectedTeacher, setSelectedTeacher] = useState<string>('all');
  const autoMatchedTeacherRef = useRef<boolean>(false);
  const [seeding, setSeeding] = useState(false);
  // আদর্শ রুটিন লোডের আগে সতর্কতা-সম্মতি: কোন শ্রেণির জন্য চাওয়া হয়েছে।
  const [confirmSeedClassId, setConfirmSeedClassId] = useState<string | null>(null);
  const [showAllConflicts, setShowAllConflicts] = useState(false);
  const [conflictFilter, setConflictFilter] = useState<'all' | 'teacher' | 'room' | 'class'>('all');
  const [standardizing, setStandardizing] = useState(false);
  const [confirmStandardize, setConfirmStandardize] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<RoutineEntry | null>(null);
  const [formDay, setFormDay] = useState<WeekdayKey>(todayKey === 'fri' ? 'sat' : todayKey);
  const [formPeriod, setFormPeriod] = useState<string>('1');
  const [formStartTime, setFormStartTime] = useState<string>('09:00');
  const [formEndTime, setFormEndTime] = useState<string>('09:15');
  const [formClassId, setFormClassId] = useState<string>(sortedClasses[0]?.id || 'class-6');
  const [formSubjectBn, setFormSubjectBn] = useState<string>('');
  const [formSubjectEn, setFormSubjectEn] = useState<string>('');
  const [formTeacherName, setFormTeacherName] = useState<string>('');
  const [formTeacherEmail, setFormTeacherEmail] = useState<string>('');
  // কক্ষ ডিফল্ট ফাঁকা: নিজে থেকে কক্ষ-১০১ বসালে অকারণে কক্ষ-সংঘর্ষ হয়।
  const [formRoom, setFormRoom] = useState<string>('');
  const [confirmConflictSave, setConfirmConflictSave] = useState(false);
  const [saving, setSaving] = useState(false);
  const [weeklyMatrixOpen, setWeeklyMatrixOpen] = useState(false);
  const [printMode, setPrintMode] = useState<'class' | 'teacher' | 'all'>('class');
  const [printTeacher, setPrintTeacher] = useState<string>('');
  const routineTableRef = useRef<HTMLElement | null>(null);
  const matrixSheetRef = useRef<HTMLDivElement | null>(null);

  useBackLayer(modalOpen, 'routine-slot-modal', () => setModalOpen(false));
  useBackLayer(confirmSeedClassId !== null, 'routine-seed-confirm', () =>
    setConfirmSeedClassId(null)
  );
  useBackLayer(weeklyMatrixOpen, 'routine-matrix-modal', () =>
    setWeeklyMatrixOpen(false)
  );

  const canModifyClass = (classId: string) =>
    canEdit && (!editableClassIds || editableClassIds.includes(classId));

  const dayOrderMap = useMemo(
    () => new Map(WEEKDAY_OPTIONS.map((w, i) => [w.key, i])),
    []
  );

  const isAssignedTeacherName = (value: string) => {
    const clean = value.trim();
    return (
      Boolean(clean) &&
      clean !== 'নির্ধারিত নয়' &&
      clean !== 'নির্ধারিত নয়' &&
      clean !== 'Unassigned'
    );
  };

  // Unique teachers across routine entries + registered staff members
  const teacherList = useMemo(() => {
    const map = new Map<string, { name: string; count: number; classes: Set<string> }>();
    // ক্লাস টিচাররা সবসময় টিচার তালিকায় থাকবেন, রুটিন খালি থাকলেও।
    for (const name of ['নীলুফা', 'রেজাউল করিম', 'উম্মে হাবিবা', 'ছাব্বির ইসলাম', 'জেরিন', 'মোক্তার ইসলাম', 'সেকেন্দার আলী', 'আল আমিন', 'মোঃ শহিদুজ্জামান', 'দুলি আক্তার']) {
      if (!map.has(name)) map.set(name, { name, count: 0, classes: new Set<string>() });
    }
    for (const r of routines) {
      const name = r.teacherName.trim();
      if (!isAssignedTeacherName(name)) continue;
      const existing = map.get(name) || { name, count: 0, classes: new Set<string>() };
      existing.count += 1;
      existing.classes.add(r.classId);
      map.set(name, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [routines]);

  const matchedSelfTeacherName = useMemo(() => {
    const emailLow = currentUserEmail.trim().toLowerCase();
    const nameLow = currentUserName.trim().toLowerCase();
    if (emailLow) {
      const byEmail = routines.find(
        (r) =>
          (r.teacherEmail || '').trim().toLowerCase() === emailLow &&
          isAssignedTeacherName(r.teacherName)
      );
      if (byEmail) return byEmail.teacherName.trim();
    }
    if (nameLow) {
      const byName = teacherList.find((t) => {
        const tl = t.name.trim().toLowerCase();
        return tl === nameLow || tl.includes(nameLow) || nameLow.includes(tl);
      });
      if (byName) return byName.name;
    }
    return '';
  }, [routines, teacherList, currentUserEmail, currentUserName]);

  useEffect(() => {
    if (defaultViewMode === 'by_teacher' && !autoMatchedTeacherRef.current && matchedSelfTeacherName) {
      autoMatchedTeacherRef.current = true;
      setSelectedTeacher(matchedSelfTeacherName);
    }
  }, [defaultViewMode, matchedSelfTeacherName]);

  const teacherNameSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const r of routines) {
      if (isAssignedTeacherName(r.teacherName)) set.add(r.teacherName.trim());
    }
    for (const m of members) {
      if (isAssignedTeacherName(m.displayName)) set.add(m.displayName.trim());
    }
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

  const buildMatrix = (slots: RoutineEntry[]) => {
    const workDays = WEEKDAY_OPTIONS.filter((w) => !w.isWeekend);
    const periodSet = new Set<number>();
    const map = new Map<string, RoutineEntry[]>();
    for (const slot of slots) {
      periodSet.add(slot.periodOrder);
      const key = `${slot.dayOfWeek}_${slot.periodOrder}`;
      map.set(key, [...(map.get(key) || []), slot]);
    }
    return { workDays, periods: Array.from(periodSet).sort((a, b) => a - b), map };
  };

  const effectivePrintTeacher =
    printTeacher || teacherList[0]?.name || '';
  const printTitle =
    printMode === 'teacher'
      ? `Teacher_Routine_${effectivePrintTeacher || 'teacher'}`
      : printMode === 'all'
        ? 'All_Classes_Weekly_Routine'
        : `Weekly_Routine_${classMap.get(selectedClassId)?.nameBn || selectedClassId}`;

  const renderMatrixTable = (
    slots: RoutineEntry[],
    variant: 'class' | 'teacher'
  ) => {
    const data = buildMatrix(slots);
    if (data.periods.length === 0) {
      return (
        <div className="py-8 text-center text-slate-500">
          {lang === 'bn'
            ? 'এখানে এখনো কোনো পিরিয়ড যোগ করা হয়নি।'
            : 'No routine periods added yet.'}
        </div>
      );
    }
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse border border-slate-300 text-xs">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300 text-[#092C44] font-bold">
              <th className="py-2.5 px-2.5 border-r border-slate-300 text-center w-16">
                {lang === 'bn' ? 'পিরিয়ড' : 'Period'}
              </th>
              {data.workDays.map((d) => (
                <th
                  key={d.key}
                  className="py-2.5 px-2.5 border-r border-slate-300 last:border-r-0 text-center"
                >
                  {lang === 'bn' ? d.bn : d.en}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-300">
            {data.periods.map((periodNum) => (
              <tr key={periodNum}>
                <td className="py-2.5 px-2 border-r border-slate-300 bg-slate-50 text-center font-mono-tabular font-bold text-[#092C44]">
                  {formatNumber(periodNum, lang)}
                </td>
                {data.workDays.map((d) => {
                  const cellSlots = data.map.get(`${d.key}_${periodNum}`) || [];
                  return (
                    <td
                      key={d.key}
                      className="py-2 px-2.5 border-r border-slate-300 last:border-r-0 align-top min-w-[115px]"
                    >
                      {cellSlots.length ? (
                        <div className="space-y-1.5">
                          {cellSlots.map((slot) => (
                            <div key={slot.id} className="space-y-0.5">
                              <p className="font-bold text-slate-900">
                                {lang === 'bn'
                                  ? slot.subjectBn
                                  : slot.subjectEn || slot.subjectBn}
                              </p>
                              <p className="text-xs font-medium text-[#136F46]">
                                {variant === 'teacher'
                                  ? (() => {
                                      const cls = classMap.get(slot.classId);
                                      return cls
                                        ? lang === 'bn'
                                          ? cls.nameBn
                                          : cls.nameEn
                                        : slot.classId;
                                    })()
                                  : slot.teacherName}
                              </p>
                              <p className="text-xs font-mono-tabular text-slate-500">
                                {slot.startTime}–{slot.endTime}
                                {slot.room ? ` · ${slot.room}` : ''}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const conflictMap = useMemo(() => buildRoutineConflictMap(routines), [routines]);

  const conflictHighlights = useMemo(() => {
    const items: Array<{
      id: string;
      dayOfWeek: WeekdayKey;
      dayLabel: string;
      periodOrder: number;
      type: 'teacher' | 'room' | 'class';
      matchedValue: string;
      otherSubjectBn: string;
      classIdA: string;
      classA: string;
      classB: string;
    }> = [];
    const seenPairs = new Set<string>();
    for (const r of routines) {
      const list = conflictMap.get(r.id);
      if (!list) continue;
      for (const c of list) {
        const pairKey = [r.id, c.otherEntryId].sort().join('_') + '_' + c.type;
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);
        const dayObj = WEEKDAY_OPTIONS.find((w) => w.key === r.dayOfWeek);
        const clsA = classMap.get(r.classId);
        const clsB = classMap.get(c.otherClassId);
        items.push({
          id: pairKey,
          dayOfWeek: r.dayOfWeek,
          dayLabel: dayObj ? (lang === 'bn' ? dayObj.bn : dayObj.en) : r.dayOfWeek,
          periodOrder: r.periodOrder,
          type: c.type,
          matchedValue: c.matchedValue,
          otherSubjectBn: c.otherSubjectBn,
          classIdA: r.classId,
          classA: clsA ? (lang === 'bn' ? clsA.nameBn : clsA.nameEn) : r.classId,
          classB: clsB ? (lang === 'bn' ? clsB.nameBn : clsB.nameEn) : c.otherClassId,
        });
      }
    }
    return items;
  }, [routines, conflictMap, classMap, lang]);

  const draftConflicts = useMemo(() => {
    if (!modalOpen) return [];
    return findRoutineConflictsForEntry(
      {
        id: editingEntry?.id || null,
        dayOfWeek: formDay,
        periodOrder: Math.max(1, Math.min(20, parseInt(toLatinDigits(formPeriod), 10) || 1)),
        startTime: formStartTime.trim() || '09:00',
        endTime: formEndTime.trim() || '09:15',
        classId: formClassId,
        teacherName: formTeacherName,
        room: formRoom,
        subjectBn: formSubjectBn,
      },
      routines
    );
  }, [
    modalOpen,
    editingEntry?.id,
    formDay,
    formPeriod,
    formStartTime,
    formEndTime,
    formClassId,
    formTeacherName,
    formRoom,
    formSubjectBn,
    routines,
  ]);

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
    const clampedPeriod = Math.min(10, nextPeriod);
    const [suggestedStart, suggestedEnd] = STANDARD_ROUTINE_TIME_SLOTS[clampedPeriod] || ['14:00', '14:45'];
    setFormPeriod(String(clampedPeriod));
    setFormStartTime(suggestedStart);
    setFormEndTime(suggestedEnd);
    setFormSubjectBn('');
    setFormSubjectEn('');
    setFormTeacherName(selectedTeacher !== 'all' ? selectedTeacher : '');
    setFormTeacherEmail('');
    setFormRoom('');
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

  useEffect(() => {
    setConfirmConflictSave(false);
  }, [
    modalOpen,
    formDay,
    formPeriod,
    formStartTime,
    formEndTime,
    formClassId,
    formTeacherName,
    formTeacherEmail,
    formRoom,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSubjectBn.trim() || !formTeacherName.trim()) return;
    const hasTeacherConflict = draftConflicts.some((c) => c.type === 'teacher');
    if (hasTeacherConflict && !confirmConflictSave) {
      setConfirmConflictSave(true);
      setActionError(
        lang === 'bn'
          ? 'শিক্ষকের সময়-সংঘর্ষ পাওয়া গেছে। অন্য ক্লাসের রুটিন বদলানো হয়নি — তবুও সেভ করতে চাইলে আবার “সংঘর্ষ জেনেও সংরক্ষণ করুন” চাপুন।'
          : 'Teacher time conflict detected. Existing routines were not modified — click confirm again if you still want to save.'
      );
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await onSaveRoutine(editingEntry?.id || null, {
        dayOfWeek: formDay,
        periodOrder: Math.max(1, Math.min(20, parseInt(toLatinDigits(formPeriod), 10) || 1)),
        startTime: formStartTime.trim() || '09:00',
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

  // বোতাম চাপলেই লোড নয়: আগে সতর্কতা দেখিয়ে সম্মতি নাও, কারণ টেমপ্লেট
  // বসলে ওই শ্রেণির হাতে-ঠিক-করা পুরনো রুটিন মুছে/বদলে যাবে।
  const requestSeedRoutine = () => {
    if (!canModifyClass(selectedClassId)) {
      onPromptUnlock();
      return;
    }
    setActionError(null);
    setConfirmSeedClassId(selectedClassId);
  };

  const handleSeedRoutine = async () => {
    const classId = confirmSeedClassId;
    if (!classId) return;
    if (!canModifyClass(classId)) {
      setConfirmSeedClassId(null);
      onPromptUnlock();
      return;
    }
    setSeeding(true);
    setActionError(null);
    try {
      await onSeedDefaultRoutine(classId);
      setConfirmSeedClassId(null);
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
  const confirmSeedClass = confirmSeedClassId
    ? classMap.get(confirmSeedClassId)
    : undefined;
  const confirmSeedExistingCount = confirmSeedClassId
    ? routines.filter((r) => r.classId === confirmSeedClassId).length
    : 0;

  return (
    <div className="space-y-6">
      {/* Header Control Bar */}
      <section className={`${weeklyMatrixOpen ? 'no-print ' : ''}bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#092C44]" />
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
              onClick={() => { setPrintMode('class'); setWeeklyMatrixOpen(true); }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'শ্রেণির রুটিন ছাপান' : 'Print Class Routine'}</span>
            </button>
            <button
              type="button"
              onClick={() => { setPrintMode('teacher'); setWeeklyMatrixOpen(true); }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'শিক্ষকের রুটিন ছাপান' : 'Print Teacher Routine'}</span>
            </button>
            <button
              type="button"
              onClick={() => { setPrintMode('all'); setWeeklyMatrixOpen(true); }}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'সব ক্লাস ছাপান' : 'Print All Classes'}</span>
            </button>
            <button
              type="button"
              onClick={() => exportRoutineCsv(routines, classes, lang, onNotify)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerSmartPrint({
                  targetElement: routineTableRef.current,
                  title: `${madrasaName} - Routine`,
                  lang,
                  onNotify,
                })
              }
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
            </button>
            {canEdit && routines.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  const ok = window.confirm(
                    lang === 'bn'
                      ? `পুরনো রুটিনের সব ${routines.length}টি পিরিয়ড মুছে ফেলা হবে। ক্লাস টিচারদের নাম টিচার তালিকায় থাকবে। নতুন সেশনে সহজে রুটিন তৈরি করা যাবে। মুছবেন?`
                      : `All ${routines.length} old routine periods will be deleted. Class teachers stay in the teacher list. Delete?`
                  );
                  if (!ok) return;
                  const typed = window.prompt(lang === 'bn' ? 'নিশ্চিত হতে "মুছুন" লিখুন' : 'Type DELETE to confirm');
                  if (typed !== (lang === 'bn' ? 'মুছুন' : 'DELETE')) return;
                  const ok2 = window.confirm(lang === 'bn' ? 'শেষবার জিজ্ঞেস করছি — সত্যিই সব পুরনো রুটিন মুছবেন? ফেরত আনা যাবে না।' : 'Final confirmation — delete all old routine?');
                  if (!ok2) return;
                  for (const r of routines) await onDeleteRoutine(r.id);
                  onNotify?.(lang === 'bn' ? 'পুরনো রুটিন মুছে ফেলা হয়েছে' : 'Old routine deleted');
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
              >
                <span>{lang === 'bn' ? 'পুরনো রুটিন মুছুন' : 'Delete Old Routine'}</span>
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={() => openAddModal()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'bn' ? 'নতুন ক্লাস / পিরিয়ড যোগ' : 'Add Class Slot'}</span>
              </button>
            )}
          </div>
        </div>

        {canEdit && (
          <section className="no-print bg-[#092C44] text-white rounded-xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold">{lang === 'bn' ? 'আদর্শ রুটিন তৈরি করুন' : 'Build Ideal Routine'}</h3>
            <p className="text-xs text-white/80">
              {lang === 'bn'
                ? 'সব শিক্ষক একসঙ্গে বসে ক্লাস বেছে নিন, তারপর পিরিয়ড যোগ করুন। শিক্ষকের নাম তালিকা থেকে বেছে নিলেই হবে, একই সময়ে দুই ক্লাস হলে সতর্ক করবে।'
                : 'Pick a class together, then add periods. Choose teachers from the list; conflicts are warned.'}
            </p>
            <div className="flex flex-wrap gap-2">
              {sortedClasses.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => { setSelectedClassId(c.id); openAddModal(c.id); }}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold bg-white text-[#092C44] rounded-lg hover:bg-amber-100 cursor-pointer"
                >
                  {lang === 'bn' ? c.nameBn : c.nameEn}
                </button>
              ))}
            </div>
            <div className="overflow-x-auto">
              {WEEKDAY_OPTIONS.filter((w) => !w.isWeekend).map((w) => (
                <div key={w.key} className="mb-4">
                  <h4 className="text-xs font-bold mb-1">{w[lang]}</h4>
                  <table className="w-full text-[11px] border-collapse">
                    <thead><tr>
                      <th className="border border-white/30 px-2 py-1 text-left">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
                      {[1,2,3,4,5,6,7,8].map((n) => (<th key={n} className="border border-white/30 px-2 py-1">{lang === 'bn' ? `পিরিয়ড ${n}` : `Period ${n}`}</th>))}
                    </tr></thead>
                    <tbody>
                      {sortedClasses.map((c) => (
                        <tr key={c.id}>
                          <td className="border border-white/30 px-2 py-1 font-semibold whitespace-nowrap">{lang === 'bn' ? c.nameBn : c.nameEn}</td>
                          {[1,2,3,4,5,6,7,8].map((n) => {
                            const entry = routines.find((r) => r.classId === c.id && r.dayOfWeek === w.key && r.periodOrder === n);
                            const conflict = entry && entry.teacherName.trim() && routines.some((r) => r.id !== entry.id && r.dayOfWeek === w.key && r.periodOrder === n && r.teacherName.trim() === entry.teacherName.trim());
                            return (
                              <td key={n} className={`border border-white/30 p-0 ${conflict ? 'bg-red-500/40' : ''}`}>
                                <button type="button" onClick={() => entry ? openEditModal(entry) : openAddModal(c.id, w.key)} className="w-full min-h-[44px] px-1 py-1 text-left hover:bg-white/10 cursor-pointer">
                                  {entry ? (<span>{entry.subjectBn}<br /><span className="text-white/70">{entry.teacherName}</span>{conflict ? <span className="block text-red-200 font-bold">{lang === 'bn' ? 'সংঘর্ষ!' : 'Conflict!'}</span> : null}</span>) : (<span className="text-white/50">+</span>)}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
            <p className="text-xs text-white/70">
              {lang === 'bn'
                ? 'ক্লাস টিচার: প্লে নীলুফা · নার্সারি রেজাউল করিম · ১ম উম্মে হাবিবা · ২য় ছাব্বির ইসলাম · ৩য় জেরিন · ৪র্থ মোক্তার ইসলাম · ৫ম সেকেন্দার আলী · ৬ষ্ঠ আল আমিন'
                : 'Class teachers are listed in the teacher list.'}
            </p>
          </section>
        )}

        {canEdit &&
          editableClassIds === null &&
          onStandardizeTimes &&
          routines.some((r) => {
            const slot = STANDARD_ROUTINE_TIME_SLOTS[r.periodOrder];
            return slot && (r.startTime !== slot[0] || r.endTime !== slot[1]);
          }) && (() => {
            const outOfSyncCount = routines.filter((r) => {
              const slot = STANDARD_ROUTINE_TIME_SLOTS[r.periodOrder];
              return slot && (r.startTime !== slot[0] || r.endTime !== slot[1]);
            }).length;
            return (
              <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                <div className="flex items-start gap-2 text-amber-950">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    {lang === 'bn'
                      ? `${formatNumber(outOfSyncCount, 'bn')}টি পিরিয়ডের সময় ৪৫ মিনিট মানক সূচির (সকাল ০৯:০০–১টা, টিফিন ১–২টা, দুপুর ২টা–৪টা) সাথে মিলছে না। বিষয়, শিক্ষক ও কক্ষ ঠিক রেখেই এক ক্লিকে সব ক্লাসের সময় একরূপ করুন।`
                      : `${outOfSyncCount} slots differ from the standard schedule (09:00–13:00, tiffin 13:00–14:00, 14:00–16:00). Align times without changing subjects, teachers, or rooms.`}
                  </span>
                </div>
                {confirmStandardize ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={standardizing}
                      onClick={async () => {
                        setStandardizing(true);
                        setActionError(null);
                        try {
                          await onStandardizeTimes();
                          setConfirmStandardize(false);
                        } catch (err) {
                          setActionError(
                            err instanceof Error
                              ? err.message
                              : lang === 'bn'
                                ? 'সময় হালনাগাদ করা যায়নি'
                                : 'Failed to standardize times'
                          );
                        } finally {
                          setStandardizing(false);
                        }
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg font-semibold text-white bg-[#092C44] hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
                    >
                      {standardizing
                        ? '...'
                        : lang === 'bn'
                          ? 'হ্যাঁ, সময় ঠিক করুন'
                          : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      disabled={standardizing}
                      onClick={() => setConfirmStandardize(false)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmStandardize(true)}
                    className="min-h-[36px] shrink-0 px-3 py-1.5 rounded-lg font-semibold text-[#092C44] bg-white border border-amber-300 hover:bg-amber-100 cursor-pointer"
                  >
                    {lang === 'bn'
                      ? 'সব ক্লাসে ৪৫ মিনিট সময় বসান'
                      : 'Align All Class Times'}
                  </button>
                )}
              </div>
            );
          })()}

        {/* Mode Switch + Filters */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex p-1 bg-slate-100 rounded-xl w-full md:w-auto">
            <button
              type="button"
              onClick={() => setViewMode('by_class')}
              className={`flex-1 md:flex-initial min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                viewMode === 'by_class'
                  ? 'bg-white text-[#092C44] shadow-xs'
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
                  ? 'bg-white text-[#092C44] shadow-xs'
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
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                >
                  {sortedClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'bn' ? c.nameBn : c.nameEn}
                    </option>
                  ))}
                </select>
                {false && canModifyClass(selectedClassId) && (
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={requestSeedRoutine}
                    className="no-print min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#092C44] bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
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
              <div className="flex flex-wrap items-center gap-2">
                {matchedSelfTeacherName && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedTeacher((cur) =>
                        cur === matchedSelfTeacherName ? 'all' : matchedSelfTeacherName
                      )
                    }
                    className={`min-h-[40px] px-3 py-1.5 text-xs font-bold rounded-lg border cursor-pointer transition-colors ${
                      selectedTeacher === matchedSelfTeacherName
                        ? 'bg-[#136F46] text-white border-[#136F46]'
                        : 'bg-emerald-50 text-[#136F46] border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    {selectedTeacher === matchedSelfTeacherName
                      ? lang === 'bn'
                        ? '✓ শুধু আমার ক্লাস'
                        : '✓ My Classes Only'
                      : lang === 'bn'
                        ? 'আমার ক্লাস দেখুন'
                        : 'My Classes'}
                  </button>
                )}
                <select
                  value={selectedTeacher}
                  onChange={(e) => setSelectedTeacher(e.target.value)}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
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
              </div>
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
                ? 'bg-[#092C44] text-white border-[#092C44]'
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
                    ? 'bg-[#092C44] text-white border-[#092C44]'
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

      {canEdit && conflictHighlights.length > 0 && (() => {
        const teacherCount = conflictHighlights.filter((c) => c.type === 'teacher').length;
        const roomCount = conflictHighlights.filter((c) => c.type === 'room').length;
        const sameClassCount = conflictHighlights.filter((c) => c.type === 'class').length;
        const filteredConflicts =
          conflictFilter === 'all'
            ? conflictHighlights
            : conflictHighlights.filter((c) => c.type === conflictFilter);
        return (
        <div className="no-print bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-2.5">
          <div className="flex items-start gap-2.5 text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs font-bold">
                {lang === 'bn'
                  ? `সতর্কতা: মোট ${formatNumber(conflictHighlights.length, 'bn')} জোড়া সংঘর্ষ রয়েছে (শিক্ষক: ${formatNumber(teacherCount, 'bn')} · কক্ষ: ${formatNumber(roomCount, 'bn')} · একই পিরিয়ড: ${formatNumber(sameClassCount, 'bn')})`
                  : `Schedule Alert: ${conflictHighlights.length} conflict pair(s) (Teacher: ${teacherCount} · Room: ${roomCount} · Same period: ${sameClassCount})`}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', bn: `সব (${formatNumber(conflictHighlights.length, 'bn')})`, en: `All (${conflictHighlights.length})` },
                    { id: 'teacher', bn: `শিক্ষক (${formatNumber(teacherCount, 'bn')})`, en: `Teacher (${teacherCount})` },
                    { id: 'room', bn: `কক্ষ (${formatNumber(roomCount, 'bn')})`, en: `Room (${roomCount})` },
                    { id: 'class', bn: `একই পিরিয়ড (${formatNumber(sameClassCount, 'bn')})`, en: `Same period (${sameClassCount})` },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      setConflictFilter(chip.id);
                      setShowAllConflicts(false);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer ${
                      conflictFilter === chip.id
                        ? 'bg-[#092C44] text-white border-[#092C44]'
                        : 'bg-white text-amber-950 border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    {lang === 'bn' ? chip.bn : chip.en}
                  </button>
                ))}
              </div>
              <div className="text-xs text-amber-900 space-y-1.5">
                {(showAllConflicts
                  ? filteredConflicts
                  : filteredConflicts.slice(0, 5)
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setViewMode('by_class');
                      setSelectedClassId(item.classIdA);
                      setSelectedDay(item.dayOfWeek);
                    }}
                    className="w-full text-left rounded-lg px-2.5 py-1.5 bg-amber-100/70 hover:bg-amber-200/80 transition-colors cursor-pointer crest-press flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>
                      • {item.dayLabel} ({lang === 'bn' ? 'পিরিয়ড' : 'P'} {formatNumber(item.periodOrder, lang)}):{' '}
                      <span className="font-semibold">{item.matchedValue}</span>{' '}
                      {item.type === 'teacher'
                        ? lang === 'bn'
                          ? `একই সময়ে দুই শ্রেণিতে নির্ধারিত (${item.classA} বনাম ${item.classB})`
                          : `double-booked (${item.classA} vs ${item.classB})`
                        : item.type === 'room'
                          ? lang === 'bn'
                            ? `একই কক্ষ দুই শ্রেণিতে ব্যবহৃত (${item.classA} বনাম ${item.classB})`
                            : `room double-booked (${item.classA} vs ${item.classB})`
                          : lang === 'bn'
                            ? `ও "${item.otherSubjectBn}" — একই শ্রেণির একই পিরিয়ডে দুটি বিষয় (${item.classA})`
                            : `and "${item.otherSubjectBn}" — two subjects in the same class period (${item.classA})`}
                    </span>
                    <span className="font-bold text-[#092C44] underline underline-offset-2 shrink-0">
                      {lang === 'bn' ? 'ঠিক করুন →' : 'Fix →'}
                    </span>
                  </button>
                ))}
                {filteredConflicts.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllConflicts((v) => !v)}
                    aria-expanded={showAllConflicts}
                    className="min-h-[36px] font-bold text-[#092C44] underline underline-offset-2 pt-0.5 cursor-pointer"
                  >
                    {showAllConflicts
                      ? lang === 'bn'
                        ? 'কম দেখুন'
                        : 'Show less'
                      : lang === 'bn'
                        ? `সব দেখুন (আরও ${formatNumber(filteredConflicts.length - 5, 'bn')} জোড়া)`
                        : `Show all (${filteredConflicts.length - 5} more pair(s))`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* VIEW 1: CLASS TIMETABLE */}
      {viewMode === 'by_class' && (
        <section
          ref={routineTableRef}
          className={`${weeklyMatrixOpen ? 'no-print ' : ''}bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container`}
        >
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
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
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
                {canEdit && (
                  <p className="text-sm text-slate-500">
                    {lang === 'bn'
                      ? 'আদর্শ আলিয়া রুটিন লোড করুন অথবা নিজে পিরিয়ড ও শিক্ষক যোগ করুন।'
                      : 'Load the default Alia routine or add periods manually.'}
                  </p>
                )}
              </div>
              {canEdit && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {totalSlotsInSelectedClass === 0 && (
                    <button
                      type="button"
                      onClick={requestSeedRoutine}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#092C44] bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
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
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'নতুন পিরিয়ড যোগ করুন' : 'Add Period'}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Clean Period Cards */}
              <div className="no-print md:hidden divide-y divide-slate-100">
                {classRoutines.map((entry) => {
                  const dayObj = WEEKDAY_OPTIONS.find((w) => w.key === entry.dayOfWeek);
                  const isConfirming = confirmDeleteId === entry.id;
                  const entryConflicts = canEdit ? conflictMap.get(entry.id) || [] : [];
                  return (
                    <div
                      key={entry.id}
                      className={`p-4 space-y-2 ${entryConflicts.length > 0 ? 'bg-amber-50/70' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-mono-tabular font-semibold text-[#092C44]">
                            {selectedDay === 'all' && dayObj
                              ? `${lang === 'bn' ? dayObj.bn : dayObj.en} · `
                              : ''}
                            {lang === 'bn' ? 'পিরিয়ড' : 'Period'} {formatNumber(entry.periodOrder, lang)} ·{' '}
                            {entry.startTime}–{entry.endTime}
                          </p>
                          <p className="text-sm font-bold text-slate-900 mt-0.5">
                            {lang === 'bn' ? entry.subjectBn : entry.subjectEn || entry.subjectBn}
                          </p>
                          <p className="text-xs text-[#136F46] font-medium mt-0.5">
                            {entry.teacherName}
                            {entry.room ? ` · ${entry.room}` : ''}
                          </p>
                          {entryConflicts.length > 0 && (
                            <p className="text-xs font-semibold text-amber-800 mt-1 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>
                                {entryConflicts
                                  .map((c) => {
                                    const otherCls = classMap.get(c.otherClassId);
                                    const otherLabel = otherCls
                                      ? lang === 'bn'
                                        ? otherCls.nameBn
                                        : otherCls.nameEn
                                      : c.otherClassId;
                                    return c.type === 'teacher'
                                      ? lang === 'bn'
                                        ? `শিক্ষক সংঘর্ষ (${otherLabel})`
                                        : `Teacher clash (${otherLabel})`
                                      : c.type === 'room'
                                        ? lang === 'bn'
                                          ? `কক্ষ সংঘর্ষ (${otherLabel})`
                                          : `Room clash (${otherLabel})`
                                        : lang === 'bn'
                                          ? `একই পিরিয়ডে দুটি বিষয় (${c.otherSubjectBn})`
                                          : `Two subjects in same period (${c.otherSubjectBn})`;
                                  })
                                  .join(' · ')}
                              </span>
                            </p>
                          )}
                        </div>
                        {canModifyClass(entry.classId) && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditModal(entry)}
                              className="p-1.5 text-slate-500 hover:text-[#092C44] rounded-lg border border-slate-200 bg-slate-50 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {effectiveCanDelete && (isConfirming ? (
                              <button
                                type="button"
                                disabled={deletingId === entry.id}
                                onClick={() => void handleDelete(entry.id)}
                                className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded cursor-pointer"
                              >
                                {deletingId === entry.id ? '...' : lang === 'bn' ? 'মুছুন' : 'Del'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(entry.id)}
                                className="p-1.5 text-slate-400 hover:text-red-700 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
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
                    const entryConflicts = canEdit ? conflictMap.get(entry.id) || [] : [];
                    return (
                      <tr
                        key={entry.id}
                        className={
                          entryConflicts.length > 0
                            ? 'bg-amber-50/70 hover:bg-amber-50'
                            : 'hover:bg-slate-50/70'
                        }
                      >
                        {selectedDay === 'all' && (
                          <td className="py-3 pl-6 pr-3 font-semibold text-slate-700 whitespace-nowrap">
                            {dayObj ? (lang === 'bn' ? dayObj.bn : dayObj.en) : entry.dayOfWeek}
                          </td>
                        )}
                        <td
                          className={`py-3 ${selectedDay === 'all' ? 'px-3' : 'pl-6 pr-3'} font-mono-tabular font-bold text-[#092C44] whitespace-nowrap`}
                        >
                          {formatNumber(entry.periodOrder, lang)}
                        </td>
                        <td className="py-3 px-3 font-mono-tabular text-slate-700 whitespace-nowrap">
                          {entry.startTime} – {entry.endTime}
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-900">
                          <div>{lang === 'bn' ? entry.subjectBn : entry.subjectEn || entry.subjectBn}</div>
                          {entryConflicts.length > 0 && (
                            <p className="no-print text-xs font-semibold text-amber-800 mt-0.5 inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>
                                {entryConflicts
                                  .map((c) => {
                                    const otherCls = classMap.get(c.otherClassId);
                                    const otherLabel = otherCls
                                      ? lang === 'bn'
                                        ? otherCls.nameBn
                                        : otherCls.nameEn
                                      : c.otherClassId;
                                    return c.type === 'teacher'
                                      ? lang === 'bn'
                                        ? `শিক্ষক সংঘর্ষ: ${otherLabel}`
                                        : `Teacher clash: ${otherLabel}`
                                      : c.type === 'room'
                                        ? lang === 'bn'
                                          ? `কক্ষ সংঘর্ষ: ${otherLabel}`
                                          : `Room clash: ${otherLabel}`
                                        : lang === 'bn'
                                          ? `একই পিরিয়ডে দুটি বিষয়: ${c.otherSubjectBn}`
                                          : `Two subjects in same period: ${c.otherSubjectBn}`;
                                  })
                                  .join(' · ')}
                              </span>
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 font-medium text-[#092C44]">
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
                                className="p-1.5 text-slate-500 hover:text-[#092C44] rounded hover:bg-slate-100 cursor-pointer"
                                title={lang === 'bn' ? 'সম্পাদনা' : 'Edit'}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              {effectiveCanDelete && (isConfirming ? (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={deletingId === entry.id}
                                    onClick={() => void handleDelete(entry.id)}
                                    className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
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
                                    className="px-2 py-1 text-xs text-slate-600 border border-slate-200 rounded cursor-pointer"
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
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </section>
      )}

      {/* VIEW 2: TEACHER-WISE SCHEDULE */}
      {viewMode === 'by_teacher' && (
        <div className={`${weeklyMatrixOpen ? 'no-print ' : ''}space-y-5`}>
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
                        ? 'bg-[#092C44] text-white border-[#092C44]'
                        : 'bg-white text-slate-900 border-slate-200 hover:border-[#092C44]'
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
                  ? 'এই ফিল্টারে কোনো শিক্ষকের ক্লাস পাওয়া যায়নি। নতুন পিরিয়ড যোগ করুন।'
                  : 'No teacher schedule entries found. Add routine slots to see teacher assignments.'}
              </div>
            ) : (
              <>
                {/* Mobile Cards for Teacher Schedule */}
                <div className="no-print md:hidden divide-y divide-slate-100">
                  {teacherRoutines.map((entry) => {
                    const cls = classMap.get(entry.classId);
                    const dayObj = WEEKDAY_OPTIONS.find((w) => w.key === entry.dayOfWeek);
                    const entryConflicts = canEdit ? conflictMap.get(entry.id) || [] : [];
                    return (
                      <div
                        key={entry.id}
                        onClick={() => {
                          if (canModifyClass(entry.classId)) openEditModal(entry);
                        }}
                        className={`p-4 space-y-1 cursor-pointer ${
                          entryConflicts.length > 0
                            ? 'bg-amber-50/70 hover:bg-amber-50'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular text-[#092C44] font-semibold">
                          <span>
                            {dayObj ? (lang === 'bn' ? dayObj.bn : dayObj.en) : entry.dayOfWeek} ·{' '}
                            {entry.startTime}–{entry.endTime}
                          </span>
                          <span>{cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : entry.classId}</span>
                        </div>
                        <p className="text-sm font-bold text-slate-900">
                          {lang === 'bn' ? entry.subjectBn : entry.subjectEn || entry.subjectBn}
                        </p>
                        <p className="text-xs text-[#136F46] font-medium">
                          {entry.teacherName} {entry.room ? `· ${entry.room}` : ''}
                        </p>
                        {entryConflicts.length > 0 && (
                          <p className="text-xs font-semibold text-amber-800 flex items-center gap-1 pt-0.5">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>
                              {entryConflicts
                                .map((c) => {
                                  const otherCls = classMap.get(c.otherClassId);
                                  const otherLabel = otherCls
                                    ? lang === 'bn'
                                      ? otherCls.nameBn
                                      : otherCls.nameEn
                                    : c.otherClassId;
                                  return c.type === 'teacher'
                                    ? lang === 'bn'
                                      ? `শিক্ষক সংঘর্ষ (${otherLabel})`
                                      : `Teacher clash (${otherLabel})`
                                    : c.type === 'room'
                                      ? lang === 'bn'
                                        ? `কক্ষ সংঘর্ষ (${otherLabel})`
                                        : `Room clash (${otherLabel})`
                                      : lang === 'bn'
                                        ? `একই পিরিয়ডে দুটি বিষয় (${c.otherSubjectBn})`
                                        : `Two subjects in same period (${c.otherSubjectBn})`;
                                })
                                .join(' · ')}
                            </span>
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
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
                        const entryConflicts = canEdit ? conflictMap.get(entry.id) || [] : [];
                        return (
                          <tr
                            key={entry.id}
                            onClick={() => {
                              if (canModifyClass(entry.classId)) openEditModal(entry);
                            }}
                            className={`cursor-pointer ${
                              entryConflicts.length > 0
                                ? 'bg-amber-50/70 hover:bg-amber-50'
                                : 'hover:bg-slate-50/80'
                            }`}
                          >
                            <td className="py-3 pl-6 pr-3 font-semibold text-[#092C44]">
                              <div>{entry.teacherName}</div>
                              {entryConflicts.length > 0 && (
                                <p className="no-print text-xs font-semibold text-amber-800 mt-0.5 inline-flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>
                                    {entryConflicts
                                      .map((c) => {
                                        const otherCls = classMap.get(c.otherClassId);
                                        return otherCls
                                          ? lang === 'bn'
                                            ? otherCls.nameBn
                                            : otherCls.nameEn
                                          : c.otherClassId;
                                      })
                                      .join(', ')}
                                  </span>
                                </p>
                              )}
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
              </>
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
                    type="text"
                    inputMode="numeric"
                    required
                    value={formPeriod}
                    onChange={(e) => {
                      setFormPeriod(e.target.value);
                      // পিরিয়ড বদলালে ওই পিরিয়ডের মানক সময় নিজে বসে যাবে।
                      const periodNum = parseInt(toLatinDigits(e.target.value), 10);
                      const slot = STANDARD_ROUTINE_TIME_SLOTS[periodNum];
                      if (slot) {
                        setFormStartTime(slot[0]);
                        setFormEndTime(slot[1]);
                      }
                    }}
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
                    {lang === 'bn' ? 'কক্ষ / ভবন (ঐচ্ছিক, ফাঁকা রাখা যাবে)' : 'Room (optional)'}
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

              {draftConflicts.length > 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 space-y-1.5">
                  <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      {lang === 'bn'
                        ? 'সতর্কতা: একই সময় বা পিরিয়ডে সংঘর্ষ পাওয়া গেছে!'
                        : 'Warning: Schedule overlap detected!'}
                    </span>
                  </p>
                  <div className="text-xs text-amber-900 space-y-0.5">
                    {draftConflicts.map((c) => {
                      const otherCls = classMap.get(c.otherClassId);
                      const otherLabel = otherCls
                        ? lang === 'bn'
                          ? otherCls.nameBn
                          : otherCls.nameEn
                        : c.otherClassId;
                      return (
                        <p key={`${c.otherEntryId}-${c.type}`}>
                          •{' '}
                          {c.type === 'teacher'
                            ? lang === 'bn'
                              ? `শিক্ষক "${c.matchedValue}" এই সময়ে ${otherLabel} (${c.otherSubjectBn}) ক্লাসে নির্ধারিত আছেন।`
                              : `Teacher "${c.matchedValue}" is already scheduled in ${otherLabel} (${c.otherSubjectEn || c.otherSubjectBn}).`
                            : c.type === 'room'
                              ? lang === 'bn'
                                ? `কক্ষ "${c.matchedValue}" এই সময়ে ${otherLabel} (${c.otherSubjectBn})-এর জন্য বরাদ্দ রয়েছে।`
                                : `Room "${c.matchedValue}" is already assigned to ${otherLabel}.`
                              : lang === 'bn'
                                ? `একই শ্রেণির এই পিরিয়ডে ইতিমধ্যে "${c.otherSubjectBn}" আছে — সংরক্ষণ করলে একই পিরিয়ডে দুটি বিষয় থাকবে।`
                                : `This class period already has "${c.otherSubjectEn || c.otherSubjectBn}" — saving will put two subjects in the same period.`}
                        </p>
                      );
                    })}
                  </div>
                </div>
              )}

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
                  className={`flex-1 min-h-[42px] py-2 text-xs font-semibold text-white rounded-xl disabled:opacity-60 cursor-pointer ${
                    confirmConflictSave
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-[#092C44] hover:bg-[#0E3D5E]'
                  }`}
                >
                  {saving
                    ? '...'
                    : confirmConflictSave
                      ? lang === 'bn'
                        ? 'সংঘর্ষ জেনেও সংরক্ষণ করুন'
                        : 'Save Despite Conflict'
                      : lang === 'bn'
                        ? 'রুটিন সংরক্ষণ করুন'
                        : 'Save Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* আদর্শ রুটিন লোডের সতর্কতা-সম্মতি: সম্মতি ছাড়া কিছুই বদলাবে না */}
      {confirmSeedClassId && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-label={lang === 'bn' ? 'আদর্শ রুটিন লোডের সতর্কতা' : 'Load default routine warning'}
        >
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-xl border border-amber-300">
            <div className="px-5 py-4 border-b border-amber-200 bg-amber-50 flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <h3 className="font-display font-bold text-sm text-amber-950">
                {lang === 'bn'
                  ? 'সতর্কতা: পুরনো রুটিন মুছে টেমপ্লেট বসবে'
                  : 'Warning: the old routine will be replaced by the template'}
              </h3>
            </div>
            <div className="p-5 space-y-3 text-sm text-slate-700 leading-relaxed">
              <p>
                {lang === 'bn'
                  ? confirmSeedExistingCount > 0
                    ? `${confirmSeedClass?.nameBn || confirmSeedClassId}-এর এখনকার ${formatNumber(confirmSeedExistingCount, 'bn')}টি পিরিয়ডের রুটিন মুছে গিয়ে আদর্শ আলিয়া রুটিনের টেমপ্লেট বসবে। হাতে ঠিক করা বিষয়, শিক্ষক ও কক্ষ আর থাকবে না।`
                    : `${confirmSeedClass?.nameBn || confirmSeedClassId}-এ আদর্শ আলিয়া রুটিনের টেমপ্লেট বসবে।`
                  : confirmSeedExistingCount > 0
                    ? `The current ${confirmSeedExistingCount} period(s) of ${confirmSeedClass?.nameEn || confirmSeedClassId} will be erased and replaced by the default Alia routine template. Hand-edited subjects, teachers and rooms will be lost.`
                    : `The default Alia routine template will be loaded for ${confirmSeedClass?.nameEn || confirmSeedClassId}.`}
              </p>
              <p className="font-semibold text-slate-900">
                {lang === 'bn'
                  ? 'নিশ্চিত হলেই নিচের বোতাম চাপুন। বাতিল করলে কিছুই বদলাবে না।'
                  : 'Only continue if you are sure. Cancelling changes nothing.'}
              </p>
              {actionError && (
                <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {actionError}
                </p>
              )}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => setConfirmSeedClassId(null)}
                  className="flex-1 min-h-[44px] py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 disabled:opacity-60 cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল, কিছু বদলাবেন না' : 'Cancel, change nothing'}
                </button>
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void handleSeedRoutine()}
                  className="flex-1 min-h-[44px] py-2 text-sm font-semibold text-white bg-red-600 rounded-xl hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                >
                  {seeding
                    ? '...'
                    : lang === 'bn'
                      ? 'হ্যাঁ, পুরনো মুছে টেমপ্লেট বসান'
                      : 'Yes, replace with template'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Weekly Timetable Matrix Modal */}
      {weeklyMatrixOpen && (
        <div
          className="print-modal-backdrop fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-safe overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div
            ref={matrixSheetRef}
            className="print-modal-sheet animate-modal-pop bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl my-auto"
          >
            <div className="no-print sticky top-0 z-20 px-3 sm:px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setWeeklyMatrixOpen(false)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
                </button>
                <span className="text-xs font-bold text-[#092C44] truncate">
                  {lang === 'bn'
                    ? printMode === 'teacher'
                      ? 'শিক্ষকের সাপ্তাহিক রুটিন ছাপান'
                      : printMode === 'all'
                        ? 'সব ক্লাসের সাপ্তাহিক রুটিন ছাপান'
                        : 'শ্রেণির সাপ্তাহিক রুটিন ছাপান'
                    : 'Weekly Routine Print'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    exportPrintablePdfFile(
                      matrixSheetRef.current,
                      `Weekly_Routine_${classMap.get(selectedClassId)?.nameBn || selectedClassId}`,
                      lang,
                      onNotify
                    )
                  }
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'PDF / ফাইল' : 'PDF / File'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerSmartPrint({
                      targetElement: matrixSheetRef.current,
                      title: `Weekly_Routine_${classMap.get(selectedClassId)?.nameBn || selectedClassId}`,
                      lang,
                      onNotify,
                    })
                  }
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print Grid'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWeeklyMatrixOpen(false)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200 cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-8 space-y-5 text-xs overflow-y-auto flex-1">
              <div className="h-1.5 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#E5A913] rounded-full" />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <img
                    src={getAssetUrl('assets/madrasa-logo.png')}
                    alt={madrasaName}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 object-contain shrink-0"
                  />
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#092C44]">
                      {madrasaName}
                    </h2>
                    <p className="text-xs font-semibold text-[#136F46]">
                      {lang === 'bn'
                        ? printMode === 'teacher'
                          ? `${effectivePrintTeacher} — শিক্ষকের সাপ্তাহিক রুটিন (শনি–বৃহঃ)`
                          : printMode === 'all'
                            ? 'সব ক্লাসের সাপ্তাহিক রুটিন (শনি–বৃহঃ)'
                            : `${selectedClass?.nameBn || ''} — সাপ্তাহিক ক্লাস রুটিন (শনি–বৃহঃ)`
                        : 'Weekly Routine (Sat–Thu)'}
                    </p>
                  </div>
                </div>
                <div className="no-print flex flex-wrap items-center gap-2">
                  {(['class', 'teacher', 'all'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPrintMode(mode)}
                      className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${printMode === mode ? 'bg-[#092C44] text-white border-[#092C44]' : 'bg-white text-slate-700 border-slate-200'}`}
                    >
                      {lang === 'bn'
                        ? mode === 'class'
                          ? 'শ্রেণি'
                          : mode === 'teacher'
                            ? 'শিক্ষক'
                            : 'সব ক্লাস'
                        : mode}
                    </button>
                  ))}
                  {printMode === 'class' && (
                    <select
                      value={selectedClassId}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                      className="min-h-[36px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      {sortedClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {lang === 'bn' ? c.nameBn : c.nameEn}
                        </option>
                      ))}
                    </select>
                  )}
                  {printMode === 'teacher' && (
                    <select
                      value={effectivePrintTeacher}
                      onChange={(e) => setPrintTeacher(e.target.value)}
                      className="min-h-[36px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      {teacherList.map((t) => (
                        <option key={t.name} value={t.name}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {printMode === 'all' ? (
                <div className="space-y-8">
                  {sortedClasses.map((cls) => (
                    <div key={cls.id} className="space-y-2" style={{ breakInside: 'avoid' }}>
                      <h3 className="text-sm font-bold text-[#092C44]">
                        {lang === 'bn' ? cls.nameBn : cls.nameEn}
                      </h3>
                      {renderMatrixTable(
                        routines.filter((r) => r.classId === cls.id),
                        'class'
                      )}
                    </div>
                  ))}
                </div>
              ) : printMode === 'teacher' ? (
                renderMatrixTable(
                  routines.filter(
                    (r) => r.teacherName.trim() === effectivePrintTeacher
                  ),
                  'teacher'
                )
              ) : (
                renderMatrixTable(
                  routines.filter((r) => r.classId === selectedClassId),
                  'class'
                )
              )}

              <div className="pt-8 flex items-center justify-between gap-6 text-xs text-slate-600">
                <div className="border-t border-slate-400 pt-1.5 px-4">
                  {lang === 'bn' ? 'শিক্ষা সচিব / রুটিন কমিটি' : 'Academic Coordinator'}
                </div>
                <div className="border-t border-slate-400 pt-1.5 px-4">
                  {lang === 'bn' ? 'অধ্যক্ষের স্বাক্ষর' : 'Principal Signature'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
