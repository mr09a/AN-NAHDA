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
 * Isolated 1-second architectural split timepiece card.
 * White/ivory face on the left with navy HH:MM + live emerald pulse,
 * paired with a compact navy+gold seconds & period compartment on the right.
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
      className="group inline-flex items-stretch rounded-xl bg-white border border-[#092C44]/15 shadow-2xs overflow-hidden hover:border-[#092C44]/40 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
    >
      {/* Left Ivory Dial Face: Live Dot + Crisp Navy HH:MM */}
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white">
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#136F46] opacity-70" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#136F46]" />
        </span>
        <span className="font-mono-tabular text-[13px] sm:text-sm font-extrabold tracking-wide text-[#092C44] leading-none flex items-center">
          <span>{hhDisplay}</span>
          <span
            className="mx-[1.5px] font-black text-[#C88A00]"
            style={{ opacity: tick.getSeconds() % 2 === 0 ? 1 : 0.4 }}
          >
            :
          </span>
          <span>{mmDisplay}</span>
        </span>
      </span>

      {/* Right Navy Compartment: Seconds + Day Period */}
      <span className="inline-flex items-center gap-1 px-2 py-1 bg-[#092C44] border-l-2 border-[#E5A913] text-white">
        <span className="font-mono-tabular text-xs font-bold leading-none text-[#F7D154]">
          {ssDisplay}
        </span>
        <span className="text-xs font-semibold leading-none text-emerald-200/95">
          {periodLabel}
        </span>
      </span>
    </button>
  );
}
