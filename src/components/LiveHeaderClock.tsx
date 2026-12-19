import { useEffect, useState } from 'react';
import { getDualCalendarSnapshot } from '../lib/calendar';
import type { LangMode } from '../types/madrasa';

interface LiveHeaderClockProps {
  hijriOffsetDays: number;
  lang: LangMode;
  onClick?: () => void;
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

function toBnDigits(input: string): string {
  return input
    .split('')
    .map((ch) => (ch >= '0' && ch <= '9' ? BN_DIGITS[Number(ch)] : ch))
    .join('');
}

function getBengaliDayPeriod(hour24: number): string {
  if (hour24 >= 4 && hour24 < 6) return 'ভোর';
  if (hour24 >= 6 && hour24 < 12) return 'সকাল';
  if (hour24 >= 12 && hour24 < 15) return 'দুপুর';
  if (hour24 >= 15 && hour24 < 18) return 'বিকাল';
  if (hour24 >= 18 && hour24 < 20) return 'সন্ধ্যা';
  return 'রাত';
}

/**
 * Isolated 1-second modern digital capsule clock (12h + seconds + period label)
 * styled to match the An-Nahda crest (#092C44 / #136F46 / #E5A913).
 */
export function LiveHeaderClock({
  hijriOffsetDays,
  lang,
  onClick,
}: LiveHeaderClockProps) {
  const [tick, setTick] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setTick(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const hour24 = tick.getHours();
  const hour12 = hour24 % 12 || 12;
  const hh = String(hour12).padStart(2, '0');
  const mm = String(tick.getMinutes()).padStart(2, '0');
  const ss = String(tick.getSeconds()).padStart(2, '0');

  const periodLabel =
    lang === 'bn' ? getBengaliDayPeriod(hour24) : hour24 >= 12 ? 'PM' : 'AM';
  const hhDisplay = lang === 'bn' ? toBnDigits(hh) : hh;
  const mmDisplay = lang === 'bn' ? toBnDigits(mm) : mm;
  const ssDisplay = lang === 'bn' ? toBnDigits(ss) : ss;

  const snap = getDualCalendarSnapshot(tick, hijriOffsetDays);
  const accessibleTime = `${hhDisplay}:${mmDisplay}:${ssDisplay} ${periodLabel}`;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        lang === 'bn'
          ? `বর্তমান সময় ${accessibleTime} (${snap.hijri.fullBn})`
          : `Current time ${accessibleTime}`
      }
      className="group inline-flex items-center gap-1.5 sm:gap-2 pl-2 pr-1.5 py-1 rounded-full bg-gradient-to-r from-[#092C44] to-[#0D3E5E] text-white shadow-sm ring-1 ring-[#E5A913]/35 hover:ring-[#E5A913]/70 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
    >
      <span
        className="relative flex h-2 w-2 shrink-0"
        aria-hidden="true"
      >
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
      </span>

      <span className="font-mono-tabular text-xs sm:text-[13px] font-bold tracking-wider leading-none text-white flex items-center">
        <span>{hhDisplay}</span>
        <span className="mx-[1px] text-[#E5A913]/90">:</span>
        <span>{mmDisplay}</span>
      </span>

      <span className="font-mono-tabular text-xs font-bold leading-none px-1.5 py-0.5 rounded-full bg-[#E5A913]/20 text-[#F7D154] ring-1 ring-[#E5A913]/40">
        {ssDisplay}
      </span>

      <span className="text-xs font-semibold leading-none text-emerald-100/95 pr-0.5">
        {periodLabel}
      </span>
    </button>
  );
}
