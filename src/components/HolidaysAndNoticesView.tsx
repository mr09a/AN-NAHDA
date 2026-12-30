import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  Pin,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useBackLayer } from '../lib/backNavigation';
import { toLocalDateKey } from '../lib/calendar';
import { getAssetUrl } from '../lib/appVersion';
import {
  formatMonthHeading,
  partitionHolidaysByScope,
  type HolidayTimeScope,
} from '../lib/holidayFilters';
import { exportPrintablePdfFile, triggerSmartPrint } from '../lib/printDocument';
import {
  formatNumber,
  HOLIDAY_CATEGORY_LABELS,
  NOTICE_AUDIENCE_LABELS,
} from '../lib/i18n';
import {
  FIELD_LIMITS,
  type ActivePortalRole,
  type HolidayCategory,
  type HolidayEntry,
  type HolidayEntryPayload,
  type LangMode,
  type NoticeAudience,
  type NoticeEntry,
  type NoticeEntryPayload,
} from '../types/madrasa';

interface HolidaysAndNoticesViewProps {
  madrasaName: string;
  academicYear: string;
  holidays: HolidayEntry[];
  notices: NoticeEntry[];
  canEdit: boolean;
  canDelete?: boolean;
  portalRole?: ActivePortalRole;
  lang: LangMode;
  onSaveHoliday: (
    holidayId: string | null,
    payload: HolidayEntryPayload
  ) => Promise<void>;
  onDeleteHoliday: (holidayId: string) => Promise<void>;
  onSeedDefaultHolidays: () => Promise<void>;
  onSaveNotice: (
    noticeId: string | null,
    payload: NoticeEntryPayload
  ) => Promise<void>;
  onDeleteNotice: (noticeId: string) => Promise<void>;
  onPromptUnlock: () => void;
  onNotify?: (msg: string) => void;
}

function daysBetween(aKey: string, bKey: string): number {
  const a = new Date(`${aKey}T12:00:00`).getTime();
  const b = new Date(`${bKey}T12:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}

export function HolidaysAndNoticesView({
  madrasaName,
  academicYear,
  holidays,
  notices,
  canEdit,
  canDelete,
  portalRole = 'viewer',
  lang,
  onSaveHoliday,
  onDeleteHoliday,
  onSeedDefaultHolidays,
  onSaveNotice,
  onDeleteNotice,
  onPromptUnlock,
  onNotify,
}: HolidaysAndNoticesViewProps) {
  const effectiveCanDelete = canDelete ?? canEdit;
  const todayKey = toLocalDateKey(new Date());
  const [subTab, setSubTab] = useState<'holidays' | 'notices'>('holidays');
  const [timeScope, setTimeScope] = useState<HolidayTimeScope>('current_month');
  const [showPastInMonth, setShowPastInMonth] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<HolidayCategory | 'all'>('all');
  const [audienceFilter, setAudienceFilter] = useState<NoticeAudience | 'all'>('all');
  const [seeding, setSeeding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  // Holiday Modal State
  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<HolidayEntry | null>(null);
  const [hTitleBn, setHTitleBn] = useState('');
  const [hTitleEn, setHTitleEn] = useState('');
  const [hStartDate, setHStartDate] = useState(todayKey);
  const [hEndDate, setHEndDate] = useState(todayKey);
  const [hCategory, setHCategory] = useState<HolidayCategory>('govt');
  const [hNotes, setHNotes] = useState('');
  const [savingHoliday, setSavingHoliday] = useState(false);

  // Notice Modal State
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState<NoticeEntry | null>(null);
  const [nTitleBn, setNTitleBn] = useState('');
  const [nTitleEn, setNTitleEn] = useState('');
  const [nBodyBn, setNBodyBn] = useState('');
  const [nAudience, setNAudience] = useState<NoticeAudience>('all');
  const [nDateKey, setNDateKey] = useState(todayKey);
  const [nPinned, setNPinned] = useState(false);
  const [savingNotice, setSavingNotice] = useState(false);
  const holidaysListRef = useRef<HTMLElement | null>(null);

  useBackLayer(holidayModalOpen, 'holiday-modal', () => setHolidayModalOpen(false));
  useBackLayer(noticeModalOpen, 'notice-modal', () => setNoticeModalOpen(false));

  const holidayPartition = useMemo(
    () =>
      partitionHolidaysByScope(holidays, {
        todayKey,
        timeScope,
        categoryFilter,
      }),
    [holidays, todayKey, timeScope, categoryFilter]
  );

  const sortedHolidays = holidayPartition.activeHolidays;
  const currentMonthLabel = formatMonthHeading(todayKey, lang);

  const isPublicOrGuardian = portalRole === 'guardian' || portalRole === 'viewer';

  const visibleNotices = useMemo(() => {
    if (!isPublicOrGuardian) return notices;
    return notices.filter((n) => n.audience !== 'teachers');
  }, [notices, isPublicOrGuardian]);

  // সাধারণ দর্শককে অভিভাবক-নোটিশ ফিল্টার দেখানো হয় না; তাদের জন্য সবসময় সব নোটিশ।
  const effectiveAudienceFilter: NoticeAudience | 'all' =
    portalRole === 'viewer' ? 'all' : audienceFilter;

  const sortedNotices = useMemo(() => {
    return [...visibleNotices]
      .filter(
        (n) =>
          effectiveAudienceFilter === 'all' || n.audience === effectiveAudienceFilter
      )
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.dateKey.localeCompare(a.dateKey);
      });
  }, [visibleNotices, effectiveAudienceFilter]);

  const activeHolidayToday = useMemo(
    () => holidays.find((h) => todayKey >= h.startDate && todayKey <= h.endDate),
    [holidays, todayKey]
  );

  const nextUpcomingHoliday = useMemo(
    () =>
      [...holidays]
        .filter((h) => h.startDate > todayKey)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))[0] || null,
    [holidays, todayKey]
  );

  const openHolidayModal = (h?: HolidayEntry) => {
    if (!canEdit) {
      onPromptUnlock();
      return;
    }
    setEditingHoliday(h || null);
    setHTitleBn(h?.titleBn || '');
    setHTitleEn(h?.titleEn || '');
    setHStartDate(h?.startDate || todayKey);
    setHEndDate(h?.endDate || todayKey);
    setHCategory(h?.category || 'govt');
    setHNotes(h?.notes || '');
    setActionError(null);
    setHolidayModalOpen(true);
  };

  const handleSaveHolidaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hTitleBn.trim() || !hStartDate) return;
    setSavingHoliday(true);
    setActionError(null);
    try {
      await onSaveHoliday(editingHoliday?.id || null, {
        titleBn: hTitleBn.trim(),
        titleEn: hTitleEn.trim() || hTitleBn.trim(),
        startDate: hStartDate,
        endDate: hEndDate || hStartDate,
        category: hCategory,
        notes: hNotes.trim(),
      });
      setHolidayModalOpen(false);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'ছুটি সংরক্ষণ করা যায়নি'
            : 'Failed to save holiday'
      );
    } finally {
      setSavingHoliday(false);
    }
  };

  const openNoticeModal = (n?: NoticeEntry) => {
    if (!canEdit) {
      onPromptUnlock();
      return;
    }
    setEditingNotice(n || null);
    setNTitleBn(n?.titleBn || '');
    setNTitleEn(n?.titleEn || '');
    setNBodyBn(n?.bodyBn || '');
    setNAudience(n?.audience || 'all');
    setNDateKey(n?.dateKey || todayKey);
    setNPinned(Boolean(n?.isPinned));
    setActionError(null);
    setNoticeModalOpen(true);
  };

  const handleSaveNoticeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nTitleBn.trim() || !nBodyBn.trim()) return;
    setSavingNotice(true);
    setActionError(null);
    try {
      await onSaveNotice(editingNotice?.id || null, {
        titleBn: nTitleBn.trim(),
        titleEn: nTitleEn.trim() || nTitleBn.trim(),
        bodyBn: nBodyBn.trim(),
        audience: nAudience,
        dateKey: nDateKey || todayKey,
        isPinned: nPinned,
      });
      setNoticeModalOpen(false);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'নোটিশ সংরক্ষণ করা যায়নি'
            : 'Failed to save notice'
      );
    } finally {
      setSavingNotice(false);
    }
  };

  const handleSeedHolidays = async () => {
    if (!canEdit) {
      onPromptUnlock();
      return;
    }
    setSeeding(true);
    setActionError(null);
    try {
      await onSeedDefaultHolidays();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? '২০২৬–২০২৭ সরকারি ও ইসলামী ছুটি লোড করা যায়নি'
            : 'Failed to load default 2026–2027 holidays'
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleConfirmDelete = async (key: string, fn: () => Promise<void>) => {
    setDeletingKey(key);
    setActionError(null);
    try {
      await fn();
      setConfirmDeleteKey(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete');
    } finally {
      setDeletingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Today / Next Holiday Status Banner */}
      {(activeHolidayToday || nextUpcomingHoliday) && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {activeHolidayToday ? (
            <div>
              <p className="text-xs font-bold text-amber-800">
                {activeHolidayToday.category === 'exam'
                  ? lang === 'bn'
                    ? 'আজ পরীক্ষা চলছে — মাদ্রাসা বন্ধ নয়'
                    : 'Exams are running today — the madrasa is not closed'
                  : lang === 'bn'
                    ? 'আজ মাদ্রাসা সরকারি/নির্ধারিত ছুটিতে বন্ধ রয়েছে'
                    : 'Madrasa is closed today for an official holiday'}
              </p>
              <p className="text-base font-bold text-slate-900 mt-0.5">
                {lang === 'bn' ? activeHolidayToday.titleBn : activeHolidayToday.titleEn}
              </p>
              <p className="text-xs text-slate-600 mt-0.5 font-mono-tabular">
                {activeHolidayToday.startDate}
                {activeHolidayToday.endDate !== activeHolidayToday.startDate
                  ? ` – ${activeHolidayToday.endDate}`
                  : ''}
                {activeHolidayToday.notes ? ` · ${activeHolidayToday.notes}` : ''}
              </p>
            </div>
          ) : (
            nextUpcomingHoliday && (
              <div>
                <p className="text-xs font-semibold text-emerald-700">
                  {nextUpcomingHoliday.category === 'exam'
                    ? lang === 'bn'
                      ? 'পরবর্তী আসন্ন পরীক্ষা'
                      : 'Next Upcoming Exam'
                    : lang === 'bn'
                      ? 'পরবর্তী আসন্ন ছুটি'
                      : 'Next Upcoming Holiday'}{' '}
                  ·{' '}
                  <span className="font-mono-tabular">
                    {formatNumber(daysBetween(todayKey, nextUpcomingHoliday.startDate), lang)}{' '}
                    {lang === 'bn' ? 'দিন পর' : 'days away'}
                  </span>
                </p>
                <p className="text-base font-bold text-slate-900 mt-0.5">
                  {lang === 'bn' ? nextUpcomingHoliday.titleBn : nextUpcomingHoliday.titleEn}
                </p>
                <p className="text-xs text-slate-600 mt-0.5 font-mono-tabular">
                  {nextUpcomingHoliday.startDate}
                  {nextUpcomingHoliday.endDate !== nextUpcomingHoliday.startDate
                    ? ` – ${nextUpcomingHoliday.endDate}`
                    : ''}{' '}
                  · {HOLIDAY_CATEGORY_LABELS[nextUpcomingHoliday.category][lang]}
                </p>
              </div>
            )
          )}
          <div className="text-xs text-slate-500 font-mono-tabular shrink-0">
            {lang === 'bn' ? `শিক্ষাবর্ষ ${formatNumber(academicYear, 'bn')}` : `Session ${academicYear}`}
          </div>
        </section>
      )}

      {/* Control Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="inline-flex p-1 bg-slate-100 rounded-xl w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setSubTab('holidays')}
              className={`flex-1 lg:flex-initial min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                subTab === 'holidays'
                  ? 'bg-white text-[#092C44] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-4 h-4" />
              <span>
                {lang === 'bn'
                  ? `সরকারি ও মাদ্রাসা ছুটি (${formatNumber(holidayPartition.currentMonthTotal, 'bn')})`
                  : `Holidays (${holidayPartition.currentMonthTotal})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('notices')}
              className={`flex-1 lg:flex-initial min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                subTab === 'notices'
                  ? 'bg-white text-[#092C44] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Bell className="w-4 h-4" />
              <span>
                {lang === 'bn'
                  ? `অফিসিয়াল নোটিশ বোর্ড (${formatNumber(visibleNotices.length, 'bn')})`
                  : `Notice Board (${visibleNotices.length})`}
              </span>
            </button>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            {subTab === 'holidays' ? (
              <>
                {canEdit && (
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => void handleSeedHolidays()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#092C44] bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                    <span>
                      {seeding
                        ? '...'
                        : lang === 'bn'
                          ? '২০২৬–২০২৭ সরকারি ও ইসলামী ছুটি লোড'
                          : 'Load 2026–2027 Holidays'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    exportPrintablePdfFile(
                      holidaysListRef.current,
                      `${madrasaName} - Holidays_${academicYear}`,
                      lang,
                      onNotify
                    )
                  }
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'ফাইল' : 'File'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerSmartPrint({
                      targetElement: holidaysListRef.current,
                      title: `${madrasaName} - Holidays_${academicYear}`,
                      lang,
                      onNotify,
                    })
                  }
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openHolidayModal()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'নতুন ছুটি যোগ' : 'Add Holiday'}</span>
                  </button>
                )}
              </>
            ) : (
              canEdit && (
                <button
                  type="button"
                  onClick={() => openNoticeModal()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'নতুন নোটিশ প্রকাশ' : 'Publish Notice'}</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Filter Row */}
        {subTab === 'holidays' ? (
          <div className="space-y-3">
            {/* Time scope segmented control: default Current Month only */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    {
                      id: 'current_month' as const,
                      bn: `চলতি মাস (${formatNumber(holidayPartition.currentMonthTotal, 'bn')})`,
                      en: `This Month (${holidayPartition.currentMonthTotal})`,
                    },
                    {
                      id: 'upcoming' as const,
                      bn: `আসন্ন (${formatNumber(holidayPartition.upcomingTotal, 'bn')})`,
                      en: `Upcoming (${holidayPartition.upcomingTotal})`,
                    },
                    {
                      id: 'all_year' as const,
                      bn: `পূর্ণ বছর (${formatNumber(holidayPartition.totalInCategory, 'bn')})`,
                      en: `Full Year (${holidayPartition.totalInCategory})`,
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTimeScope(opt.id);
                      setShowPastInMonth(false);
                    }}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      timeScope === opt.id
                        ? 'bg-white text-[#092C44] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lang === 'bn' ? opt.bn : opt.en}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-500 font-medium">
                {timeScope === 'current_month'
                  ? currentMonthLabel
                  : timeScope === 'upcoming'
                    ? lang === 'bn'
                      ? 'আজ ও পরবর্তী ছুটিগুলো'
                      : 'Today & upcoming holidays'
                    : lang === 'bn'
                      ? `শিক্ষাবর্ষ ${formatNumber(academicYear, 'bn')}`
                      : `Session ${academicYear}`}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(['all', 'govt', 'islamic', 'madrasa', 'exam'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-[#092C44] text-white border-[#092C44]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cat === 'all'
                    ? lang === 'bn'
                      ? 'সব ধরন'
                      : 'All Types'
                    : HOLIDAY_CATEGORY_LABELS[cat][lang]}
                </button>
              ))}
            </div>
          </div>
        ) : portalRole === 'viewer' ? null : (
          <div className="flex flex-wrap gap-1.5">
            {(portalRole === 'guardian' ? (['all', 'guardians'] as const) : (['all', 'teachers', 'guardians'] as const)).map((aud) => (
              <button
                key={aud}
                type="button"
                onClick={() => setAudienceFilter(aud)}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                  audienceFilter === aud
                    ? 'bg-[#092C44] text-white border-[#092C44]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {aud === 'all'
                  ? lang === 'bn'
                    ? 'সকল নোটিশ'
                    : 'All Notices'
                  : NOTICE_AUDIENCE_LABELS[aud][lang]}
              </button>
            ))}
          </div>
        )}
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

      {/* TAB 1: HOLIDAYS LIST */}
      {subTab === 'holidays' && (
        <section
          ref={holidaysListRef}
          className="bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container"
        >
          <div className="hidden print-only px-6 py-4 border-b border-slate-300">
            <div className="flex items-center gap-3">
              <img
                src={getAssetUrl('assets/madrasa-logo.png')}
                alt={madrasaName}
                referrerPolicy="no-referrer"
                className="w-11 h-11 object-contain shrink-0"
              />
              <div>
                <h1 className="text-lg font-bold text-[#092C44]">{madrasaName}</h1>
                <p className="text-xs text-slate-600">
                  {lang === 'bn' ? `বার্ষিক ছুটির তালিকা · শিক্ষাবর্ষ ${formatNumber(academicYear, 'bn')}` : `Annual Holiday Calendar · Session ${academicYear}`}
                </p>
              </div>
            </div>
          </div>
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900">
              {timeScope === 'current_month'
                ? lang === 'bn'
                  ? `${currentMonthLabel} — সরকারি ও মাদ্রাসা ছুটি`
                  : `${currentMonthLabel} — Official Holidays`
                : timeScope === 'upcoming'
                  ? lang === 'bn'
                    ? `${madrasaName} — আসন্ন ছুটির তালিকা`
                    : `${madrasaName} — Upcoming Holidays`
                  : lang === 'bn'
                    ? `${madrasaName} — পূর্ণ বছরের ছুটির তালিকা`
                    : `${madrasaName} — Full-Year Holidays`}
            </h3>
            <span className="text-xs text-slate-500 font-mono-tabular">
              {lang === 'bn' ? 'শুক্রবার সাপ্তাহিক ছুটি' : 'Friday Weekly Off'}
            </span>
          </div>

          {sortedHolidays.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <CalendarDays className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="space-y-1">
                <p className="text-base font-semibold text-slate-800">
                  {holidays.length > 0
                    ? timeScope === 'current_month'
                      ? lang === 'bn'
                        ? `${currentMonthLabel} মাসে আর কোনো আসন্ন সরকারি বা মাদ্রাসা ছুটি বাকি নেই`
                        : `No remaining holidays in ${currentMonthLabel}`
                      : lang === 'bn'
                        ? 'এই ফিল্টারে কোনো ছুটি পাওয়া যায়নি'
                        : 'No holidays match this filter'
                    : lang === 'bn'
                      ? 'এখনো কোনো ছুটির তালিকা যুক্ত করা হয়নি'
                      : 'No holidays added yet'}
                </p>
                {holidays.length === 0 && canEdit && (
                  <p className="text-sm text-slate-500">
                    {lang === 'bn'
                      ? '১ ক্লিকে ২০২৬–২০২৭ সালের বাংলাদেশের সরকারি ও ইসলামী ছুটিগুলো লোড করুন অথবা নতুন ছুটি যোগ করুন।'
                      : 'Load 2026–2027 Bangladesh Govt & Islamic holidays in one click or add manually.'}
                  </p>
                )}
              </div>
              {holidays.length > 0 && timeScope === 'current_month' && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {holidayPartition.upcomingTotal > 0 && (
                    <button
                      type="button"
                      onClick={() => setTimeScope('upcoming')}
                      className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                    >
                      {lang === 'bn'
                        ? `আসন্ন ছুটি দেখুন (${formatNumber(holidayPartition.upcomingTotal, 'bn')})`
                        : `View Upcoming (${holidayPartition.upcomingTotal})`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTimeScope('all_year')}
                    className="min-h-[40px] px-4 py-2 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    {lang === 'bn' ? 'পূর্ণ বছর দেখুন' : 'View Full Year'}
                  </button>
                </div>
              )}
              {canEdit && holidays.length === 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleSeedHolidays()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#092C44] bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'bn'
                        ? '২০২৬–২০২৭ সরকারি ও ইসলামী ছুটি লোড করুন'
                        : 'Load 2026–2027 Holidays'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openHolidayModal()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'নতুন ছুটি যোগ করুন' : 'Add Holiday'}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sortedHolidays.map((h) => {
                const durationDays = Math.max(1, daysBetween(h.startDate, h.endDate) + 1);
                const diffFromToday = daysBetween(todayKey, h.startDate);
                const isOngoing = todayKey >= h.startDate && todayKey <= h.endDate;
                const isPast = h.endDate < todayKey;
                const delKey = `hol:${h.id}`;
                const isConfirming = confirmDeleteKey === delKey;

                return (
                  <div
                    key={h.id}
                    className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isPast ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <p className="text-sm font-bold text-slate-900">
                          {lang === 'bn' ? h.titleBn : h.titleEn || h.titleBn}
                        </p>
                        <span
                          className={`text-xs font-semibold ${
                            isOngoing
                              ? 'text-amber-700'
                              : isPast
                                ? 'text-slate-400'
                                : 'text-emerald-700'
                          }`}
                        >
                          ·{' '}
                          {isOngoing
                            ? h.category === 'exam'
                              ? lang === 'bn'
                                ? 'পরীক্ষা চলছে'
                                : 'Exam running'
                              : lang === 'bn'
                                ? 'চলমান ছুটি'
                                : 'Ongoing'
                            : isPast
                              ? lang === 'bn'
                                ? 'সম্পন্ন'
                                : 'Past'
                              : lang === 'bn'
                                ? `${formatNumber(diffFromToday, 'bn')} দিন পর`
                                : `In ${diffFromToday}d`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 font-mono-tabular">
                        {h.startDate}
                        {h.endDate !== h.startDate ? ` – ${h.endDate}` : ''} ·{' '}
                        {formatNumber(durationDays, lang)}{' '}
                        {lang === 'bn' ? 'দিন' : durationDays > 1 ? 'days' : 'day'} ·{' '}
                        <span className="font-sans font-medium text-[#092C44]">
                          {HOLIDAY_CATEGORY_LABELS[h.category][lang]}
                        </span>
                      </p>
                      {h.notes && <p className="text-xs text-slate-500">{h.notes}</p>}
                    </div>

                    {canEdit && (
                      <div className="no-print flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openHolidayModal(h)}
                          className="p-2 text-slate-500 hover:text-[#092C44] rounded-lg hover:bg-slate-100 cursor-pointer"
                          title={lang === 'bn' ? 'সম্পাদনা' : 'Edit'}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {effectiveCanDelete && (isConfirming ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingKey === delKey}
                              onClick={() =>
                                void handleConfirmDelete(delKey, () => onDeleteHoliday(h.id))
                              }
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                            >
                              {deletingKey === delKey
                                ? '...'
                                : lang === 'bn'
                                  ? 'মুছুন'
                                  : 'Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-2 py-1 text-xs text-slate-600 border border-slate-200 rounded cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteIdSafe(setConfirmDeleteKey, delKey)}
                            className="p-2 text-slate-400 hover:text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                            title={lang === 'bn' ? 'মুছুন' : 'Delete'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {timeScope === 'current_month' && holidayPartition.pastInCurrentMonth.length > 0 && (
            <div className="border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowPastInMonth((v) => !v)}
                className="no-print w-full min-h-[44px] px-6 py-3 flex items-center justify-between gap-2 text-xs font-semibold text-slate-600 bg-slate-50/70 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <span>
                  {lang === 'bn'
                    ? `${currentMonthLabel}-এর শেষ হওয়া ছুটি দেখুন (${formatNumber(holidayPartition.pastInCurrentMonth.length, 'bn')}টি)`
                    : `Ended holidays in ${currentMonthLabel} (${holidayPartition.pastInCurrentMonth.length})`}
                </span>
                {showPastInMonth ? (
                  <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                )}
              </button>
              {showPastInMonth && (
                <div className="divide-y divide-slate-100 bg-slate-50/30">
                  {holidayPartition.pastInCurrentMonth.map((h) => {
                    const durationDays = Math.max(1, daysBetween(h.startDate, h.endDate) + 1);
                    const delKey = `hol:${h.id}`;
                    const isConfirming = confirmDeleteKey === delKey;
                    return (
                      <div
                        key={h.id}
                        className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 opacity-75"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-sm font-semibold text-slate-700">
                            {lang === 'bn' ? h.titleBn : h.titleEn || h.titleBn}{' '}
                            <span className="text-xs font-normal text-slate-400">
                              · {lang === 'bn' ? 'সম্পন্ন' : 'Ended'}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500 font-mono-tabular">
                            {h.startDate}
                            {h.endDate !== h.startDate ? ` – ${h.endDate}` : ''} ·{' '}
                            {formatNumber(durationDays, lang)}{' '}
                            {lang === 'bn' ? 'দিন' : durationDays > 1 ? 'days' : 'day'} ·{' '}
                            <span className="font-sans">{HOLIDAY_CATEGORY_LABELS[h.category][lang]}</span>
                          </p>
                        </div>
                        {canEdit && (
                          <div className="no-print flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => openHolidayModal(h)}
                              className="p-2 text-slate-500 hover:text-[#092C44] rounded-lg hover:bg-slate-100 cursor-pointer"
                              title={lang === 'bn' ? 'সম্পাদনা' : 'Edit'}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            {effectiveCanDelete && (isConfirming ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={deletingKey === delKey}
                                  onClick={() =>
                                    void handleConfirmDelete(delKey, () => onDeleteHoliday(h.id))
                                  }
                                  className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                                >
                                  {deletingKey === delKey ? '...' : lang === 'bn' ? 'মুছুন' : 'Delete'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-2 py-1 text-xs text-slate-600 border border-slate-200 rounded cursor-pointer"
                                >
                                  ×
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteIdSafe(setConfirmDeleteKey, delKey)}
                                className="p-2 text-slate-400 hover:text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                                title={lang === 'bn' ? 'মুছুন' : 'Delete'}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: OFFICIAL NOTICE BOARD */}
      {subTab === 'notices' && (
        <section className="space-y-3">
          {sortedNotices.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <Bell className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-800">
                  {lang === 'bn'
                    ? 'কোনো অফিসিয়াল নোটিশ প্রকাশিত হয়নি'
                    : 'No official notices published yet'}
                </p>
                <p className="text-xs text-slate-500">
                  {lang === 'bn'
                    ? 'শিক্ষক, অভিভাবক বা অফিসিয়াল নির্দেশনা এখানে প্রকাশ করলে ড্যাশবোর্ডের সামনে দেখাবে।'
                    : 'Publish circulars or announcements for teachers, guardians, and office staff.'}
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => openNoticeModal()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'প্রথম নোটিশ প্রকাশ করুন' : 'Publish First Notice'}</span>
                </button>
              )}
            </div>
          ) : (
            sortedNotices.map((n) => {
              const delKey = `ntc:${n.id}`;
              const isConfirming = confirmDeleteKey === delKey;
              return (
                <article
                  key={n.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        {n.isPinned && (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                            <Pin className="w-3 h-3" />
                            <span>{lang === 'bn' ? 'পিন করা নোটিশ' : 'Pinned'}</span>
                          </span>
                        )}
                        {n.isPinned && <span>·</span>}
                        <span className="font-mono-tabular">{n.dateKey}</span>
                        <span>·</span>
                        <span className="font-semibold text-[#092C44]">
                          {NOTICE_AUDIENCE_LABELS[n.audience][lang]}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900">
                        {lang === 'bn' ? n.titleBn : n.titleEn || n.titleBn}
                      </h3>
                    </div>

                    {canEdit && (
                      <div className="no-print flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openNoticeModal(n)}
                          className="p-2 text-slate-500 hover:text-[#092C44] rounded-lg hover:bg-slate-100 cursor-pointer"
                          title={lang === 'bn' ? 'সম্পাদনা' : 'Edit'}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {effectiveCanDelete && (isConfirming ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingKey === delKey}
                              onClick={() =>
                                void handleConfirmDelete(delKey, () => onDeleteNotice(n.id))
                              }
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                            >
                              {deletingKey === delKey
                                ? '...'
                                : lang === 'bn'
                                  ? 'মুছুন'
                                  : 'Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-2 py-1 text-xs text-slate-600 border border-slate-200 rounded cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteIdSafe(setConfirmDeleteKey, delKey)}
                            className="p-2 text-slate-400 hover:text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                            title={lang === 'bn' ? 'মুছুন' : 'Delete'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                    {n.bodyBn}
                  </p>
                </article>
              );
            })
          )}
        </section>
      )}

      {/* Holiday Modal */}
      {holidayModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-slate-900">
                {editingHoliday
                  ? lang === 'bn'
                    ? 'ছুটির তথ্য সম্পাদনা'
                    : 'Edit Holiday'
                  : lang === 'bn'
                    ? 'নতুন সরকারি / মাদ্রাসা ছুটি যোগ'
                    : 'Add Holiday'}
              </h3>
              <button
                type="button"
                onClick={() => setHolidayModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveHolidaySubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'ছুটির শিরোনাম (বাংলায়) *' : 'Holiday Title (Bengali) *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.HOLIDAY_TITLE_MAX}
                  value={hTitleBn}
                  onChange={(e) => setHTitleBn(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: পবিত্র শবে কদর' : 'e.g. Shab-e-Qadr'}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'ইংরেজি শিরোনাম (ঐচ্ছিক)' : 'English Title (Optional)'}
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.HOLIDAY_TITLE_MAX}
                  value={hTitleEn}
                  onChange={(e) => setHTitleEn(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'শুরুর তারিখ *' : 'Start Date *'}
                  </label>
                  <input
                    type="date"
                    required
                    value={hStartDate}
                    onChange={(e) => {
                      setHStartDate(e.target.value);
                      if (hEndDate < e.target.value) setHEndDate(e.target.value);
                    }}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'শেষ তারিখ' : 'End Date'}
                  </label>
                  <input
                    type="date"
                    value={hEndDate}
                    min={hStartDate}
                    onChange={(e) => setHEndDate(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'ছুটির ধরন' : 'Category'}
                </label>
                <select
                  value={hCategory}
                  onChange={(e) => setHCategory(e.target.value as HolidayCategory)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {(['govt', 'islamic', 'madrasa', 'exam'] as const).map((cat) => (
                    <option key={cat} value={cat}>
                      {HOLIDAY_CATEGORY_LABELS[cat][lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'মন্তব্য / নির্দেশনা' : 'Notes'}
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={hNotes}
                  onChange={(e) => setHNotes(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: চাঁদ দেখার ওপর নির্ভরশীল' : 'Optional note'}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setHolidayModalOpen(false)}
                  className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={savingHoliday}
                  className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
                >
                  {savingHoliday ? '...' : lang === 'bn' ? 'সংরক্ষণ করুন' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Notice Modal */}
      {noticeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-slate-900">
                {editingNotice
                  ? lang === 'bn'
                    ? 'নোটিশ সম্পাদনা'
                    : 'Edit Notice'
                  : lang === 'bn'
                    ? 'নতুন অফিসিয়াল নোটিশ প্রকাশ'
                    : 'Publish Official Notice'}
              </h3>
              <button
                type="button"
                onClick={() => setNoticeModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNoticeSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'নোটিশের শিরোনাম *' : 'Notice Title *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.HOLIDAY_TITLE_MAX}
                  value={nTitleBn}
                  onChange={(e) => setNTitleBn(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: ১ম সাময়িক পরীক্ষার সময়সূচি প্রসঙ্গে' : 'Notice title'}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'প্রাপক / দর্শক' : 'Audience'}
                  </label>
                  <select
                    value={nAudience}
                    onChange={(e) => setNAudience(e.target.value as NoticeAudience)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    {(['all', 'teachers', 'guardians'] as const).map((aud) => (
                      <option key={aud} value={aud}>
                        {NOTICE_AUDIENCE_LABELS[aud][lang]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'প্রকাশের তারিখ' : 'Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={nDateKey}
                    onChange={(e) => setNDateKey(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'বিস্তারিত নোটিশ *' : 'Notice Details *'}
                </label>
                <textarea
                  required
                  rows={4}
                  maxLength={FIELD_LIMITS.NOTICE_BODY_MAX}
                  value={nBodyBn}
                  onChange={(e) => setNBodyBn(e.target.value)}
                  placeholder={lang === 'bn' ? 'নোটিশের পূর্ণ বিবরণ লিখুন...' : 'Write full announcement...'}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={nPinned}
                  onChange={(e) => setNPinned(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>
                  {lang === 'bn'
                    ? 'ড্যাশবোর্ডের সামনে পিন করে রাখুন'
                    : 'Pin to Home Dashboard'}
                </span>
              </label>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setNoticeModalOpen(false)}
                  className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={savingNotice}
                  className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
                >
                  {savingNotice ? '...' : lang === 'bn' ? 'প্রকাশ করুন' : 'Publish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function setConfirmDeleteIdSafe(
  setter: (val: string | null) => void,
  val: string
) {
  setter(val);
}
