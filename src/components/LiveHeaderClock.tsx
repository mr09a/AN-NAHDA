import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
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

const DIAL_TICKS = Array.from({ length: 12 }, (_, idx) => {
  const angleDeg = idx * 30;
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const isCardinal = idx % 3 === 0;
  const outerR = 14.8;
  const innerR = isCardinal ? 11.2 : 12.6;
  return {
    idx,
    isCardinal,
    x1: 18 + Math.cos(rad) * innerR,
    y1: 18 + Math.sin(rad) * innerR,
    x2: 18 + Math.cos(rad) * outerR,
    y2: 18 + Math.sin(rad) * outerR,
  };
});

const DIAL_RADIUS = 16;
const DIAL_CIRCUMFERENCE = 2 * Math.PI * DIAL_RADIUS;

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
  const minutes = tick.getMinutes();
  const seconds = tick.getSeconds();
  const isDay = hour24 >= 6 && hour24 < 18;

  const hh24 = String(hour24).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  const hhDisplay = lang === 'bn' ? toBnDigits(hh24) : hh24;
  const mmDisplay = lang === 'bn' ? toBnDigits(mm) : mm;
  const ssDisplay = lang === 'bn' ? toBnDigits(ss) : ss;

  const dayNightLabel =
    lang === 'bn' ? (isDay ? 'দিন' : 'রাত') : isDay ? 'Day' : 'Night';
  const secondsUnit = lang === 'bn' ? 'সে.' : 's';

  const snap = getDualCalendarSnapshot(tick, hijriOffsetDays);
  const accessibleTime = `${hhDisplay}:${mmDisplay}:${ssDisplay} (${dayNightLabel})`;

  const progressOffset = DIAL_CIRCUMFERENCE * (1 - seconds / 60);
  const secondHandAngle = seconds * 6;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        lang === 'bn'
          ? `বর্তমান ২৪ ঘণ্টার সময় ${accessibleTime} (${snap.hijri.fullBn})`
          : `Current 24-hour time ${accessibleTime}`
      }
      className="group inline-flex items-center gap-2.5 sm:gap-3 rounded-xl px-3 py-1.5 bg-gradient-to-r from-[#0A3138] via-[#0F493C] to-[#136F46] border border-[#C9A449]/70 text-white shadow-xs hover:border-[#E5C470] hover:from-[#0C3941] hover:to-[#167D4F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
    >
      {/* Left: 24-Hour Time & Day/Night Indicator */}
      <div className="flex items-center gap-2">
        <span className="font-mono-tabular text-sm sm:text-[15px] font-bold tracking-tight text-white leading-none">
          {hhDisplay}:{mmDisplay}
        </span>

        <span
          className={`inline-flex items-center gap-1 text-xs font-semibold leading-none ${
            isDay ? 'text-[#F0D995]' : 'text-[#CBEFD9]'
          }`}
        >
          {isDay ? (
            <Sun className="w-3.5 h-3.5 text-[#E8C97A] shrink-0" aria-hidden="true" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-[#E8C97A] shrink-0" aria-hidden="true" />
          )}
          <span>{dayNightLabel}</span>
        </span>
      </div>

      {/* Center: Mid-Marked Analog Seconds Clock Dial */}
      <div
        className="relative flex items-center justify-center w-8 h-8 shrink-0"
        aria-hidden="true"
      >
        <svg viewBox="0 0 36 36" className="w-full h-full overflow-visible">
          {/* Dial Face */}
          <circle
            cx="18"
            cy="18"
            r={DIAL_RADIUS}
            fill="#08242B"
            stroke="#C9A449"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />

          {/* Live 60-Second Sweep Ring */}
          <circle
            cx="18"
            cy="18"
            r={DIAL_RADIUS}
            fill="none"
            stroke="#E8C97A"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeDasharray={DIAL_CIRCUMFERENCE}
            strokeDashoffset={progressOffset}
            transform="rotate(-90 18 18)"
            opacity={seconds === 0 ? 0.3 : 0.92}
          />

          {/* 12 Mid-Marks around the Dial */}
          {DIAL_TICKS.map((t) => (
            <line
              key={t.idx}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.isCardinal ? '#E8C97A' : '#8EC3AE'}
              strokeWidth={t.isCardinal ? '1.35' : '0.85'}
              strokeLinecap="round"
            />
          ))}

          {/* Sweeping Second Hand */}
          <g transform={`rotate(${secondHandAngle} 18 18)`}>
            <line
              x1="18"
              y1="21.4"
              x2="18"
              y2="6.2"
              stroke="#F8FAFC"
              strokeWidth="1.45"
              strokeLinecap="round"
            />
          </g>

          {/* Center Pivot */}
          <circle cx="18" cy="18" r="2.1" fill="#E8C97A" />
          <circle cx="18" cy="18" r="0.9" fill="#08242B" />
        </svg>
      </div>

      {/* Right: Numeric Seconds */}
      <div className="flex items-baseline gap-1 pl-2 border-l border-[#E8C97A]/35">
        <span className="font-mono-tabular text-sm sm:text-[15px] font-bold text-white leading-none">
          {ssDisplay}
        </span>
        <span className="text-xs font-semibold text-[#E8C97A] leading-none">
          {secondsUnit}
        </span>
      </div>
    </button>
  );
}
