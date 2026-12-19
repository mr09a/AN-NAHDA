import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { getDualCalendarSnapshot } from '../lib/calendar';
import type { LangMode } from '../types/madrasa';

interface LiveHeaderClockProps {
  hijriOffsetDays: number;
  lang: LangMode;
  onClick?: () => void;
}

/**
 * Isolated 1-second live clock showing HH:mm:ss without re-rendering App.tsx.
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

  const snap = getDualCalendarSnapshot(tick, hijriOffsetDays);
  const bnDigits = '০১২৩৪৫৬৭৮৯';
  const displayTime =
    lang === 'bn'
      ? snap.time24WithSeconds
          .split('')
          .map((ch) => (ch >= '0' && ch <= '9' ? bnDigits[Number(ch)] : ch))
          .join('')
      : snap.time24WithSeconds;

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 font-mono-tabular text-xs sm:text-sm font-bold text-[#092C44] hover:text-[#136F46] whitespace-nowrap shrink-0 cursor-pointer"
      aria-label={lang === 'bn' ? `বর্তমান সময় ${displayTime}` : `Current time ${displayTime}`}
    >
      <span className="md:hidden text-[#136F46] font-sans font-semibold truncate max-w-[110px]">
        {lang === 'bn' ? snap.hijri.weekdayArBn : snap.hijri.weekdayArScript} ·
      </span>
      <Clock className="w-3.5 h-3.5 text-[#136F46] shrink-0" aria-hidden="true" />
      <span className="tabular-nums tracking-tight">{displayTime}</span>
    </button>
  );
}
