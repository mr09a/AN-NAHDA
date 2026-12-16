import { useId, useMemo, useRef, useState } from 'react';
import { Bell, Calendar, GraduationCap, Search, Users, X } from 'lucide-react';
import { searchWorkspace, type GlobalSearchData, type GlobalSearchResult } from '../lib/globalSearch';

interface GlobalSearchProps extends GlobalSearchData {
  onSelect: (result: GlobalSearchResult) => void;
}

const icons = {
  student: Users,
  class: GraduationCap,
  routine: Calendar,
  notice: Bell,
  holiday: Calendar,
};

export function GlobalSearch({ onSelect, ...data }: GlobalSearchProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listId = useId();
  const results = useMemo(() => searchWorkspace(query, data), [query, data]);
  const showResults = open && query.trim().length >= 2;

  const choose = (result: GlobalSearchResult) => {
    setOpen(false);
    setQuery('');
    onSelect(result);
  };

  return (
    <div className="relative w-full max-w-xl">
      <label htmlFor={`${listId}-input`} className="sr-only">
        {data.lang === 'bn' ? 'শিক্ষার্থী, শ্রেণি, শিক্ষক বা নোটিশ খুঁজুন' : 'Search students, classes, teachers or notices'}
      </label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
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
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
          setOpen(true);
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
            inputRef.current?.blur();
          }
        }}
        placeholder={data.lang === 'bn' ? 'নাম, রোল, শ্রেণি, শিক্ষক বা নোটিশ খুঁজুন' : 'Search name, roll, class, teacher or notice'}
        className="min-h-[48px] w-full appearance-none rounded-xl [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden border border-slate-300 bg-slate-50 py-2.5 pl-11 pr-11 text-base text-slate-900 placeholder:text-slate-500 focus:border-[#136F46] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#136F46]/30"
      />
      {query && (
        <button
          type="button"
          aria-label={data.lang === 'bn' ? 'খোঁজা মুছুন' : 'Clear search'}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setQuery('');
            inputRef.current?.focus();
          }}
          className="absolute right-1 top-1/2 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      )}

      {showResults && (
        <div
          id={listId}
          role="listbox"
          aria-label={data.lang === 'bn' ? 'খোঁজার ফলাফল' : 'Search results'}
          className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 max-h-[70dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
        >
          {results.length === 0 ? (
            <p className="px-3 py-4 text-base leading-relaxed text-slate-700" role="status">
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
                  className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${index === activeIndex ? 'bg-emerald-50' : 'hover:bg-slate-50'}`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#092C44]/5 text-[#092C44]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-base font-bold text-slate-900">{result.title}</span>
                    <span className="block truncate text-sm text-slate-600">{result.subtitle}</span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
