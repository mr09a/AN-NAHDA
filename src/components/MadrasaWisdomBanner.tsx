import { useEffect, useState } from 'react';
import {
  BISMILLAH_AR,
  getWisdomQuoteIndexForHour,
  MADRASA_WISDOM_QUOTES,
  type SolarAmbience,
} from '../lib/solarTheme';
import type { LangMode } from '../types/madrasa';

interface MadrasaWisdomBannerProps {
  solar: SolarAmbience;
  lang: LangMode;
}

/**
 * Clean, serene Bismillah and hourly Quranic verse / Sahih hadith banner.
 * Keeps ONLY one quiet button named "পরিবর্তন" to switch to a random verified
 * quote (never repeating the active one). Zero counters or cluttered icons.
 */
export function MadrasaWisdomBanner({ solar, lang }: MadrasaWisdomBannerProps) {
  const [cursor, setCursor] = useState<number>(() => getWisdomQuoteIndexForHour(solar.hour));

  useEffect(() => {
    setCursor(getWisdomQuoteIndexForHour(solar.hour));
  }, [solar.hour]);

  const total = MADRASA_WISDOM_QUOTES.length;
  const safeIndex = total > 0 ? ((cursor % total) + total) % total : 0;
  const quote = MADRASA_WISDOM_QUOTES[safeIndex] ?? MADRASA_WISDOM_QUOTES[0];
  const isDark = solar.isTwilightOrNight;

  const handleChangeQuote = () => {
    if (total <= 1) return;
    let next = Math.floor(Math.random() * total);
    if (next === safeIndex) {
      next = (next + 1) % total;
    }
    setCursor(next);
  };

  return (
    <section
      aria-label={lang === 'bn' ? 'বিসমিল্লাহ ও কুরআন-সুন্নাহর সুবচন' : 'Bismillah and Quranic wisdom'}
      className={`madrasa-wisdom-banner no-print mb-3 w-full max-w-full min-w-0 overflow-hidden rounded-xl border px-3.5 py-2 sm:px-4 sm:py-2.5 transition-colors duration-500 ${
        isDark
          ? 'bg-[#0C1D2E]/82 border-[#D4AF37]/30 text-slate-100 shadow-xs'
          : 'bg-white/85 border-[#C9A449]/35 text-[#092C44]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-current/10 min-w-0">
        <p
          dir="rtl"
          lang="ar"
          className={`font-arabic text-[15px] sm:text-base font-bold break-words min-w-0 ${
            isDark ? 'text-[#F5DA8B]' : 'text-[#0F5A38]'
          }`}
        >
          {BISMILLAH_AR}
        </p>
        <button
          type="button"
          onClick={handleChangeQuote}
          className={`min-h-[30px] px-3 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            isDark
              ? 'border-[#E8C97A]/45 text-[#F5DA8B] bg-white/5 hover:bg-white/15'
              : 'border-[#C9A449]/55 text-[#0F5A38] bg-[#FFFDF7] hover:bg-emerald-50'
          }`}
        >
          {lang === 'bn' ? 'পরিবর্তন' : 'Change'}
        </button>
      </div>

      <div className="pt-1.5 min-w-0 flex flex-col md:flex-row md:items-baseline md:justify-between gap-x-4 gap-y-0.5">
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
            className={`ml-2 font-semibold whitespace-normal ${
              isDark ? 'text-[#7CE5BA]' : 'text-[#136F46]'
            }`}
          >
            ({lang === 'bn' ? quote.sourceBn : quote.sourceEn})
          </span>
        </p>
      </div>
    </section>
  );
}
