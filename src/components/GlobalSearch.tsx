import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Bell, Calendar, GraduationCap, Search, Users, X } from 'lucide-react';
import { isSearchableQuery, searchWorkspace, type GlobalSearchData, type GlobalSearchResult } from '../lib/globalSearch';

interface GlobalSearchProps extends GlobalSearchData {
  compact?: boolean;
  darkSurface?: boolean;
  onSelect: (result: GlobalSearchResult) => void;
}

const icons = {
  student: Users,
  class: GraduationCap,
  routine: Calendar,
  notice: Bell,
  holiday: Calendar,
};

export function GlobalSearch({ compact = false, darkSurface = false, onSelect, ...data }: GlobalSearchProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listId = useId();

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setDebouncedQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [query]);

  const effectiveQuery = query.trim() ? (debouncedQuery || query) : '';
  const results = useMemo(() => searchWorkspace(effectiveQuery, data), [effectiveQuery, data]);
  const showResults = (compact ? panelOpen : open) && isSearchableQuery(query);

  useEffect(() => {
    if (!compact || !panelOpen) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPanelOpen(false);
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [compact, panelOpen]);

  const choose = (result: GlobalSearchResult) => {
    setOpen(false);
    setPanelOpen(false);
    setQuery('');
    onSelect(result);
  };

  const renderSearchField = (autoOpenResults: boolean) => (
    <div className="relative w-full">
      <label htmlFor={`${listId}-input`} className="sr-only">
        {data.lang === 'bn' ? 'শিক্ষার্থী, শ্রেণি, শিক্ষক বা নোটিশ খুঁজুন' : 'Search students, classes, teachers or notices'}
      </label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
      <input
        ref={inputRef}
        id={`${listId}-input`}
        type="search"
        role="combobox"
        aria-expanded={showResults}
        aria-controls={listId}
        aria-activedescendant={showResults && results[activeIndex] ? `${listId}-${activeIndex}` : undefined}
        autoComplete="off"
        value={query}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          if (!compact) {
            window.setTimeout(() => setOpen(false), 150);
          }
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
          if (autoOpenResults) setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((index) => Math.min(index + 1, Math.max(results.length - 1, 0)));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex((index) => Math.max(index - 1, 0));
          } else if (event.key === 'Enter' && showResults && results[activeIndex]) {
            event.preventDefault();
            choose(results[activeIndex]);
          } else if (event.key === 'Escape') {
            setOpen(false);
            setPanelOpen(false);
            inputRef.current?.blur();
          }
        }}
        placeholder={
          data.allowGuardianPhoneSearch
            ? data.lang === 'bn'
              ? 'অভিভাবকের মোবাইল নম্বর, নাম, রোল বা শ্রেণি খুঁজুন…'
              : 'Search mobile number, name, roll, class or notice…'
            : data.lang === 'bn'
              ? 'নাম, রোল, শ্রেণি, শিক্ষক বা নোটিশ খুঁজুন…'
              : 'Search name, roll, class, teacher or notice…'
        }
        className="min-h-[44px] w-full appearance-none rounded-xl [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden border border-slate-300 bg-slate-50 py-2 pl-10 pr-10 text-sm sm:text-base text-slate-900 placeholder:text-slate-500 focus:border-[#136F46] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#136F46]/30"
      />
      {(query || compact) && (
        <button
          type="button"
          aria-label={query ? (data.lang === 'bn' ? 'খোঁজা মুছুন' : 'Clear search') : (data.lang === 'bn' ? 'বন্ধ করুন' : 'Close search')}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (query) {
              setQuery('');
              inputRef.current?.focus();
            } else {
              setPanelOpen(false);
              setOpen(false);
            }
          }}
          className="absolute right-0.5 top-1/2 flex min-h-[42px] min-w-[42px] -translate-y-1/2 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );

  const renderResultsList = (inlineInPopover: boolean) =>
    showResults ? (
      <div
        id={listId}
        role="listbox"
        aria-label={data.lang === 'bn' ? 'খোঁজার ফলাফল' : 'Search results'}
        className={
          inlineInPopover
            ? 'mt-2 max-h-[60dvh] overflow-y-auto divide-y divide-slate-100 border-t border-slate-100 pt-1.5'
            : 'absolute left-0 right-0 top-[calc(100%+8px)] z-50 max-h-[70dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl'
        }
      >
        {results.length === 0 ? (
          <p className="px-3 py-3 text-sm leading-relaxed text-slate-700" role="status">
            {data.lang === 'bn'
              ? 'কিছু পাওয়া যায়নি। নামের বানান, রোল বা ভর্তি নম্বর ঠিক করে আবার লিখুন।'
              : 'Nothing found. Check the spelling, roll or admission number and try again.'}
          </p>
        ) : (
          results.map((result, index) => {
            const Icon = icons[result.kind];
            return (
              <button
                key={result.id}
                id={`${listId}-${index}`}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(result)}
                className={`flex min-h-[52px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left cursor-pointer ${
                  index === activeIndex ? 'bg-emerald-50' : 'hover:bg-slate-50'
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#092C44]/5 text-[#092C44]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold text-slate-900">{result.title}</span>
                  <span className="block truncate text-xs text-slate-600">{result.subtitle}</span>
                </span>
              </button>
            );
          })
        )}
      </div>
    ) : null;

  if (compact) {
    return (
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => {
            setPanelOpen((prev) => !prev);
            setOpen(true);
          }}
          aria-expanded={panelOpen}
          aria-label={data.lang === 'bn' ? 'শিক্ষার্থী, শ্রেণি বা নোটিশ খুঁজুন' : 'Search workspace'}
          title={data.lang === 'bn' ? 'খুঁজুন' : 'Search'}
          className={`min-h-[42px] min-w-[42px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer shrink-0 active:scale-95 ${
            panelOpen
              ? 'bg-[#D4AF37] text-[#04182B] border-[#D4AF37]'
              : darkSurface
                ? 'text-slate-100 bg-white/10 border-white/20 hover:bg-white/20'
                : 'text-[#092C44] bg-slate-100/90 border-slate-200 hover:bg-slate-200/80'
          }`}
        >
          <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden xl:inline">{data.lang === 'bn' ? 'খুঁজুন' : 'Search'}</span>
        </button>

        {panelOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[1px] sm:bg-transparent sm:backdrop-blur-none"
              onClick={() => {
                setPanelOpen(false);
                setOpen(false);
              }}
              aria-hidden="true"
            />
            <div className="fixed inset-x-3 top-14 sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[400px] z-50 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl">
              {renderSearchField(true)}
              {renderResultsList(true)}
              {!isSearchableQuery(query) && (
                <p className="mt-2 px-1 text-xs text-slate-500">
                  {data.allowGuardianPhoneSearch
                    ? data.lang === 'bn'
                      ? 'অভিভাবকের মোবাইল নম্বর (যেমন: 017...), নাম, বা রোল (যেমন: ৫ বা রোল ৫) লিখুন — সাথে সাথে শিক্ষার্থী ও সহোদরের নাম দেখা যাবে।'
                      : 'Type a guardian mobile number (e.g. 017...), name, or roll (e.g. 5 or roll 5) to find students immediately.'
                    : data.lang === 'bn'
                      ? 'নাম বা শব্দের কমপক্ষে ২ অক্ষর লিখুন, অথবা শুধু রোলের অঙ্ক লিখুন (যেমন: ৫ বা রোল ৫) — শিক্ষার্থী, শ্রেণি, রুটিন বা নোটিশ সাথে সাথে দেখা যাবে।'
                      : 'Type at least 2 characters, or just a roll digit (e.g. 5 or roll 5), to search students, classes, routines, or notices.'}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full max-w-xl">
      {renderSearchField(true)}
      {renderResultsList(false)}
    </div>
  );
}
