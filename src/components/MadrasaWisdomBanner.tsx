import {
  BISMILLAH_AR,
  getWisdomQuoteForHour,
  type SolarAmbience,
} from '../lib/solarTheme';
import type { LangMode } from '../types/madrasa';

interface MadrasaWisdomBannerProps {
  solar: SolarAmbience;
  lang: LangMode;
}

/**
 * Clean, serene Bismillah and hourly Quranic verse / Sahih hadith banner.
 * No numeric counters or cluttered control icons — automatically rotates with
 * the hour and stays compact on mobile so the dashboard starts right below.
 */
export function MadrasaWisdomBanner({ solar, lang }: MadrasaWisdomBannerProps) {
  const quote = getWisdomQuoteForHour(solar.hour);
  const isDark = solar.isTwilightOrNight;

  return (
    <section
      aria-label={lang === 'bn' ? 'বিসমিল্লাহ ও কুরআন-সুন্নাহর সুবচন' : 'Bismillah and Quranic wisdom'}
      className={`madrasa-wisdom-banner no-print mb-3 w-full max-w-full min-w-0 overflow-hidden rounded-xl border px-3.5 py-2 sm:px-4 sm:py-2.5 transition-colors duration-500 ${
        isDark
          ? 'bg-[#0C1D2E]/82 border-[#D4AF37]/30 text-slate-100 shadow-xs'
          : 'bg-white/85 border-[#C9A449]/35 text-[#092C44]'
      }`}
    >
      <div className="text-center pb-1.5 border-b border-current/10">
        <p
          dir="rtl"
          lang="ar"
          className={`font-arabic text-[15px] sm:text-base font-bold break-words ${
            isDark ? 'text-[#F5DA8B]' : 'text-[#0F5A38]'
          }`}
        >
          {BISMILLAH_AR}
        </p>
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
