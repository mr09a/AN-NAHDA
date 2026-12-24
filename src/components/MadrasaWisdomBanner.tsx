import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Shuffle, SlidersHorizontal } from 'lucide-react';
import {
  BISMILLAH_AR,
  getWisdomQuoteIndexForHour,
  MADRASA_WISDOM_QUOTES,
  WISDOM_CATEGORIES,
  type SolarAmbience,
  type WisdomCategoryId,
} from '../lib/solarTheme';
import { formatNumber } from '../lib/i18n';
import type { LangMode } from '../types/madrasa';

interface MadrasaWisdomBannerProps {
  solar: SolarAmbience;
  lang: LangMode;
}

const COMPACT_STORAGE_KEY = 'annahda_wisdom_collapsed_v1';

/**
 * Slim, dignified Bismillah & browsable 108-item Quranic verse / Sahih hadith bar.
 * Topic tabs stay collapsed behind a quiet "বিষয়" toggle so the dashboard starts high
 * up on screen without scrolling clutter. Users can also collapse the entire bar to
 * a single Bismillah line. Hidden automatically in print.
 */
export function MadrasaWisdomBanner({ solar, lang }: MadrasaWisdomBannerProps) {
  const [selectedCategory, setSelectedCategory] = useState<WisdomCategoryId>('all');
  const [showTopics, setShowTopics] = useState<boolean>(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(COMPACT_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [cursor, setCursor] = useState<number>(() => getWisdomQuoteIndexForHour(solar.hour));

  const filteredQuotes = useMemo(() => {
    if (selectedCategory === 'all') return MADRASA_WISDOM_QUOTES;
    return MADRASA_WISDOM_QUOTES.filter((q) => q.category === selectedCategory);
  }, [selectedCategory]);

  // Gently resync with the hourly quote when the hour shifts (only while viewing "all")
  useEffect(() => {
    if (selectedCategory === 'all') {
      setCursor(getWisdomQuoteIndexForHour(solar.hour));
    }
  }, [solar.hour, selectedCategory]);

  const safeIndex =
    filteredQuotes.length > 0 ? ((cursor % filteredQuotes.length) + filteredQuotes.length) % filteredQuotes.length : 0;
  const quote = filteredQuotes[safeIndex] ?? MADRASA_WISDOM_QUOTES[0];
  const isDark = solar.isTwilightOrNight;

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COMPACT_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleSelectCategory = (cat: WisdomCategoryId) => {
    setSelectedCategory(cat);
    if (cat === 'all') {
      setCursor(getWisdomQuoteIndexForHour(solar.hour));
      return;
    }
    const hourMatchIdx = MADRASA_WISDOM_QUOTES.filter((q) => q.category === cat).findIndex((q) =>
      q.hours.includes(solar.hour)
    );
    setCursor(hourMatchIdx >= 0 ? hourMatchIdx : 0);
  };

  const handlePrev = () => {
    if (filteredQuotes.length <= 1) return;
    setCursor((prev) => (prev - 1 + filteredQuotes.length) % filteredQuotes.length);
  };

  const handleNext = () => {
    if (filteredQuotes.length <= 1) return;
    setCursor((prev) => (prev + 1) % filteredQuotes.length);
  };

  const handleShuffle = () => {
    if (filteredQuotes.length <= 1) return;
    let next = Math.floor(Math.random() * filteredQuotes.length);
    if (next === safeIndex) next = (next + 1) % filteredQuotes.length;
    setCursor(next);
  };

  const activeCategoryMeta = WISDOM_CATEGORIES.find((c) => c.id === selectedCategory);
  const btnCls = isDark
    ? 'text-slate-200 border-white/15 bg-white/5 hover:bg-white/12 hover:text-white'
    : 'text-slate-700 border-slate-200 bg-white/75 hover:bg-slate-100 hover:text-[#092C44]';

  return (
    <section
      aria-label={lang === 'bn' ? 'বিসমিল্লাহ ও কুরআন-সুন্নাহর সুবচন' : 'Bismillah and Quranic wisdom'}
      className={`madrasa-wisdom-banner no-print mb-3 w-full max-w-full min-w-0 overflow-hidden rounded-xl border px-3 py-2 sm:px-4 sm:py-2 transition-colors duration-500 ${
        isDark
          ? 'bg-[#0C1D2E]/82 border-[#D4AF37]/30 text-slate-100 shadow-xs'
          : 'bg-white/85 border-[#C9A449]/35 text-[#092C44]'
      }`}
    >
      {/* Slim Header Bar: Bismillah + controls (collapsible to 1 line) */}
      <div className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-w-0 ${collapsed ? '' : 'pb-1.5 border-b border-current/10'}`}>
        <div className="flex items-center gap-2 min-w-0 max-w-full">
          <p
            dir="rtl"
            lang="ar"
            className={`font-arabic text-[15px] sm:text-base font-bold break-words min-w-0 ${
              isDark ? 'text-[#F5DA8B]' : 'text-[#0F5A38]'
            }`}
          >
            {BISMILLAH_AR}
          </p>
          {collapsed && (
            <span className={`hidden sm:inline text-[11px] truncate ${isDark ? 'text-slate-300' : 'text-slate-500'}`}>
              · {lang === 'bn' ? quote.sourceBn : quote.sourceEn}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!collapsed && (
            <>
              <span
                className={`font-mono-tabular text-[11px] font-semibold mr-0.5 ${
                  isDark ? 'text-[#E8C97A]' : 'text-[#8A5E10]'
                }`}
                aria-live="polite"
              >
                {formatNumber(safeIndex + 1, lang)}/{formatNumber(filteredQuotes.length, lang)}
              </span>
              <button
                type="button"
                onClick={() => setShowTopics((v) => !v)}
                aria-expanded={showTopics}
                title={lang === 'bn' ? 'বিষয় অনুযায়ী বাছাই করুন' : 'Filter by topic'}
                className={`min-h-[26px] inline-flex items-center gap-1 px-2 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                  showTopics
                    ? isDark
                      ? 'bg-[#D4AF37]/20 border-[#E8C97A]/60 text-[#F5DA8B]'
                      : 'bg-[#0F5A38]/10 border-[#136F46]/40 text-[#0F5A38]'
                    : btnCls
                }`}
              >
                <SlidersHorizontal className="w-3 h-3 shrink-0" />
                <span className="hidden sm:inline">
                  {selectedCategory === 'all'
                    ? lang === 'bn'
                      ? 'বিষয়'
                      : 'Topics'
                    : lang === 'bn'
                      ? activeCategoryMeta?.labelBn
                      : activeCategoryMeta?.labelEn}
                </span>
              </button>
              <button
                type="button"
                onClick={handlePrev}
                title={lang === 'bn' ? 'আগের সুবচন' : 'Previous'}
                aria-label={lang === 'bn' ? 'আগের সুবচন' : 'Previous'}
                className={`min-h-[26px] min-w-[26px] inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer ${btnCls}`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleShuffle}
                title={lang === 'bn' ? 'যেকোনো সুবচন' : 'Shuffle quote'}
                aria-label={lang === 'bn' ? 'যেকোনো সুবচন' : 'Shuffle quote'}
                className={`min-h-[26px] min-w-[26px] inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer ${btnCls}`}
              >
                <Shuffle className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                title={lang === 'bn' ? 'পরবর্তী সুবচন' : 'Next'}
                aria-label={lang === 'bn' ? 'পরবর্তী সুবচন' : 'Next'}
                className={`min-h-[26px] min-w-[26px] inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer ${btnCls}`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            title={
              collapsed
                ? lang === 'bn'
                  ? 'সুবচন খুলুন'
                  : 'Expand verse'
                : lang === 'bn'
                  ? 'সংক্ষিপ্ত করুন'
                  : 'Collapse verse'
            }
            aria-label={
              collapsed
                ? lang === 'bn'
                  ? 'সুবচন খুলুন'
                  : 'Expand verse'
                : lang === 'bn'
                  ? 'সংক্ষিপ্ত করুন'
                  : 'Collapse verse'
            }
            className={`min-h-[26px] min-w-[26px] inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer ${btnCls}`}
          >
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Compact Verse Content */}
      {!collapsed && (
        <div className="pt-1.5 min-w-0">
          <div className="flex flex-col md:flex-row md:items-baseline md:justify-between gap-x-4 gap-y-0.5 min-w-0">
            <p
              dir="rtl"
              lang="ar"
              className={`font-arabic text-[16px] sm:text-[18px] font-bold break-words md:order-2 md:text-right ${
                isDark ? 'text-white' : 'text-[#092C44]'
              }`}
            >
              {quote.arabic}
            </p>
            <p
              className={`text-[11.5px] sm:text-xs leading-snug break-words md:order-1 min-w-0 ${
                isDark ? 'text-slate-100' : 'text-slate-700'
              }`}
            >
              <span>{lang === 'bn' ? quote.bn : quote.en}</span>
              <span
                className={`mx-1.5 ${isDark ? 'text-[#E8C97A]' : 'text-[#9A6B16]'}`}
                aria-hidden="true"
              >
                ·
              </span>
              <span
                className={`font-semibold whitespace-normal ${
                  isDark ? 'text-[#7CE5BA]' : 'text-[#136F46]'
                }`}
              >
                {lang === 'bn' ? quote.sourceBn : quote.sourceEn}
              </span>
            </p>
          </div>

          {/* Expandable Topic Filter Strip (hidden by default so dashboard stays high up) */}
          {showTopics && (
            <div
              className="mt-2 pt-1.5 border-t border-current/10 flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0"
              role="tablist"
              aria-label={lang === 'bn' ? 'সুবচনের বিষয় নির্বাচন' : 'Filter wisdom by topic'}
            >
              {WISDOM_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat.id;
                const label =
                  cat.id === 'all'
                    ? lang === 'bn'
                      ? `${cat.labelBn} (${formatNumber(MADRASA_WISDOM_QUOTES.length, 'bn')})`
                      : `${cat.labelEn} (${MADRASA_WISDOM_QUOTES.length})`
                    : lang === 'bn'
                      ? cat.labelBn
                      : cat.labelEn;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`text-[11px] sm:text-xs pb-0.5 border-b-2 transition-colors cursor-pointer ${
                      active
                        ? isDark
                          ? 'border-[#E8C97A] text-[#F5DA8B] font-semibold'
                          : 'border-[#136F46] text-[#0F5A38] font-semibold'
                        : isDark
                          ? 'border-transparent text-slate-300 font-medium hover:text-white'
                          : 'border-transparent text-slate-500 font-medium hover:text-[#092C44]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
