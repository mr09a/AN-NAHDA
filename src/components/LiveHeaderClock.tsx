import { useEffect, useState } from 'react';
import { Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import { getDualCalendarSnapshot } from '../lib/calendar';
import { formatNumber } from '../lib/i18n';
import { getSolarAmbience } from '../lib/solarTheme';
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
  const solar = getSolarAmbience(tick, lang);

  const hh24 = String(hour24).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  const hhDisplay = lang === 'bn' ? toBnDigits(hh24) : hh24;
  const mmDisplay = lang === 'bn' ? toBnDigits(mm) : mm;
  const ssDisplay = lang === 'bn' ? toBnDigits(ss) : ss;

  const dayNightLabel = lang === 'bn' ? solar.dayNightBn : solar.dayNightEn;
  const secondsUnit = lang === 'bn' ? 'সে.' : 's';

  const snap = getDualCalendarSnapshot(tick, hijriOffsetDays);
  const accessibleTime = `${hhDisplay}:${mmDisplay}:${ssDisplay} (${dayNightLabel})`;

  const progressOffset = DIAL_CIRCUMFERENCE * (1 - seconds / 60);
  const secondHandAngle = seconds * 6;
  const minuteHandAngle = minutes * 6 + seconds * 0.1;
  const hourHandAngle = ((hour24 % 12) + minutes / 60) * 30;

  const isDarkStrip = solar.stripDarkSurface;

  const PhaseIcon =
    solar.phase === 'dawn'
      ? Sunrise
      : solar.phase === 'dusk'
        ? Sunset
        : solar.isDay
          ? Sun
          : Moon;

  const clock = solar.clock;

  const renderAnalogDial = (sizeClass: string) => (
    <span
      className={`relative flex items-center justify-center ${sizeClass} shrink-0 rounded-full`}
      style={{ boxShadow: clock.dialGlowShadow }}
    >
      {/* Dynamic time-of-day radial light aura behind the analog dial */}
      <span
        className="absolute -inset-2 rounded-full pointer-events-none transition-all duration-700"
        style={{ background: clock.auraGradient }}
        aria-hidden="true"
      />
      <svg viewBox="0 0 36 36" className="relative z-10 w-full h-full overflow-visible">
        <circle
          cx="18"
          cy="18"
          r={DIAL_RADIUS}
          fill={clock.dialFill}
          stroke={clock.dialStroke}
          strokeOpacity="0.95"
          strokeWidth="1.35"
        />
        <circle
          cx="18"
          cy="18"
          r={DIAL_RADIUS}
          fill="none"
          stroke={clock.progressColor}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeDasharray={DIAL_CIRCUMFERENCE}
          strokeDashoffset={progressOffset}
          transform="rotate(-90 18 18)"
          opacity={seconds === 0 ? 0.35 : 0.96}
        />
        {DIAL_TICKS.map((t) => (
          <line
            key={t.idx}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={t.isCardinal ? clock.cardinalTick : clock.minorTick}
            strokeWidth={t.isCardinal ? '1.35' : '0.8'}
            strokeLinecap="round"
          />
        ))}
        <g transform={`rotate(${hourHandAngle} 18 18)`}>
          <line
            x1="18"
            y1="18.6"
            x2="18"
            y2="10.8"
            stroke={clock.hourHand}
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </g>
        <g transform={`rotate(${minuteHandAngle} 18 18)`}>
          <line
            x1="18"
            y1="19.2"
            x2="18"
            y2="7.8"
            stroke={clock.minuteHand}
            strokeWidth="1.35"
            strokeLinecap="round"
          />
        </g>
        <g transform={`rotate(${secondHandAngle} 18 18)`}>
          <line
            x1="18"
            y1="21.4"
            x2="18"
            y2="5.8"
            stroke={clock.secondHand}
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </g>
        <circle cx="18" cy="18" r="2.0" fill={clock.cardinalTick} />
        <circle cx="18" cy="18" r="0.85" fill={clock.dialCenterFill} />
      </svg>
    </span>
  );

  /**
   * Unified single-button time cluster (no nested boxes/pills):
   * 1) HH:MM -> 2) Analog Clock -> 3) Seconds -> 4) Day/Night
   */
  const renderOrderedTimeGroup = (compact = false) => (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        lang === 'bn'
          ? `বর্তমান ২৪ ঘণ্টার সময় ${accessibleTime} (${snap.hijri.fullBn})`
          : `Current 24-hour time ${accessibleTime}`
      }
      title={lang === 'bn' ? `${accessibleTime} · দৈনিক লগ খুলুন` : `${accessibleTime} · Open Daily Log`}
      className={`inline-flex items-center gap-2 sm:gap-2.5 shrink-0 cursor-pointer rounded-md px-1.5 py-0.5 transition-colors whitespace-nowrap ${
        isDarkStrip ? 'hover:bg-white/10' : 'hover:bg-[#092C44]/5'
      }`}
    >
      {/* 1. 24-Hour Time */}
      <span
        className={`font-mono-tabular text-sm sm:text-base font-extrabold tracking-tight transition-colors duration-500 ${clock.timeTextClass}`}
      >
        {hhDisplay}:{mmDisplay}
      </span>

      {/* 2. Analog Clock Dial Immediately After Time */}
      {renderAnalogDial(compact ? 'w-7 h-7' : 'w-8 h-8')}

      {/* 3. Seconds Counter After Clock */}
      <span
        className={`font-mono-tabular text-xs sm:text-sm font-bold inline-flex items-baseline gap-0.5 transition-colors duration-500 ${clock.secondsTextClass}`}
      >
        <span>{ssDisplay}</span>
        <span className={`text-xs ${clock.unitTextClass}`}>
          {secondsUnit}
        </span>
      </span>

      <span
        className={`w-px h-4 shrink-0 ${isDarkStrip ? 'bg-white/25' : 'bg-[#092C44]/20'}`}
        aria-hidden="true"
      />

      {/* 4. Arabic Watch + Day / Night Indicator at Far Right */}
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-bold transition-colors duration-500 ${clock.phaseTextClass}`}
        title={
          lang === 'bn'
            ? `${solar.watchBn} (${solar.watchAr}) · ${solar.greetingBn}`
            : `${solar.watchAr} · ${solar.greetingEn}`
        }
      >
        <PhaseIcon
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: clock.phaseIconColor }}
          aria-hidden="true"
        />
        <span
          dir="rtl"
          lang="ar"
          className="hidden sm:inline font-arabic text-[13px] font-bold leading-none"
        >
          {solar.watchAr}
        </span>
        <span className="hidden sm:inline opacity-55" aria-hidden="true">
          ·
        </span>
        <span>{dayNightLabel}</span>
      </span>
    </button>
  );

  return (
    <div className="w-full min-w-0 text-xs">
      {/* Desktop & Tablet (md+): Compact 2-row strip with clear harakat clearance */}
      <div className="hidden md:block space-y-0.5">
        <div className="flex items-center justify-between gap-4 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
            <span className={`font-bold whitespace-nowrap ${isDarkStrip ? 'text-white' : 'text-[#092C44]'}`}>
              {lang === 'bn' ? snap.gregorian.fullBn : snap.gregorian.fullEn}
            </span>
            <span className={isDarkStrip ? 'text-[#E8C97A] font-bold' : 'text-[#9A6B16] font-bold'} aria-hidden="true">
              ·
            </span>
            <span className={`font-semibold whitespace-nowrap ${isDarkStrip ? 'text-[#7CE5BA]' : 'text-[#0F5A38]'}`}>
              {lang === 'bn'
                ? `${formatNumber(snap.hijri.day, 'bn')} ${snap.hijri.monthBn} ${formatNumber(snap.hijri.year, 'bn')} হিজরি`
                : `${snap.hijri.day} ${snap.hijri.monthEn} ${snap.hijri.year} AH`}
            </span>
            <span className={isDarkStrip ? 'text-[#E8C97A] font-bold' : 'text-[#9A6B16] font-bold'} aria-hidden="true">
              ·
            </span>
            <span
              dir="rtl"
              lang="ar"
              className={`font-arabic text-[13px] font-bold whitespace-nowrap ${
                isDarkStrip ? 'text-[#F5DA8B]' : 'text-[#7A4E0B]'
              }`}
              title={snap.hijri.fullBn}
            >
              {snap.hijri.fullArScript}
            </span>
            <span
              className={`hidden xl:inline font-bold ${isDarkStrip ? 'text-[#E8C97A]' : 'text-[#9A6B16]'}`}
              aria-hidden="true"
            >
              ·
            </span>
            <span
              className={`hidden xl:inline font-medium whitespace-nowrap ${
                isDarkStrip ? 'text-slate-200' : 'text-slate-600'
              }`}
            >
              {lang === 'bn' ? solar.lightLevelBn : solar.lightLevelEn}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span
              className={`w-px h-4 shrink-0 ${isDarkStrip ? 'bg-white/20' : 'bg-slate-300'}`}
              aria-hidden="true"
            />
            {renderOrderedTimeGroup(true)}
          </div>
        </div>

        {/* Row 2 (Desktop): Visible Arabic greeting/dua + Bengali meaning */}
        <div
          className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 pt-1 border-t ${
            isDarkStrip ? 'border-white/12' : 'border-slate-300/60'
          }`}
        >
          <span
            className={`text-[11.5px] font-medium min-w-0 ${
              isDarkStrip ? 'text-slate-200' : 'text-slate-700'
            }`}
          >
            <span className={`font-semibold ${isDarkStrip ? 'text-[#7CE5BA]' : 'text-[#0F5A38]'}`}>
              {lang === 'bn' ? solar.watchBn : solar.dayNightEn}
            </span>
            <span className={isDarkStrip ? 'mx-1.5 text-[#E8C97A]' : 'mx-1.5 text-[#9A6B16]'} aria-hidden="true">
              ·
            </span>
            <span>{lang === 'bn' ? solar.greetingBn : solar.greetingEn}</span>
          </span>
          <span
            dir="rtl"
            lang="ar"
            className={`font-arabic text-[14px] font-bold tracking-normal ${
              isDarkStrip ? 'text-[#F8E7B2]' : 'text-[#092C44]'
            }`}
          >
            {solar.greetingAr}
          </span>
        </div>
      </div>

      {/* Mobile (< md): Ultra-compact wrap-safe layout */}
      <div className="md:hidden space-y-1 min-w-0">
        {/* Row 1: Dates */}
        <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-0.5 text-[11px] min-w-0">
          <span className={`font-bold ${isDarkStrip ? 'text-white' : 'text-[#092C44]'}`}>
            {lang === 'bn' ? snap.gregorian.fullBn : snap.gregorian.fullEn}
            <span className={`mx-1 ${isDarkStrip ? 'text-[#E8C97A]' : 'text-[#9A6B16]'}`} aria-hidden="true">
              ·
            </span>
            <span className={`font-semibold ${isDarkStrip ? 'text-[#7CE5BA]' : 'text-[#0F5A38]'}`}>
              {lang === 'bn'
                ? `${formatNumber(snap.hijri.day, 'bn')} ${snap.hijri.monthBn}`
                : `${snap.hijri.day} ${snap.hijri.monthEn}`}
            </span>
          </span>
          <span
            dir="rtl"
            lang="ar"
            className={`font-arabic text-[12px] font-bold ${
              isDarkStrip ? 'text-[#F5DA8B]' : 'text-[#7A4E0B]'
            }`}
          >
            {snap.hijri.dayAr} {snap.hijri.monthAr}
          </span>
        </div>

        {/* Row 2: Poetic light + live 24h clock */}
        <div
          className={`flex items-center justify-between gap-2 pt-0.5 border-t min-w-0 ${
            isDarkStrip ? 'border-white/12' : 'border-slate-300/60'
          }`}
        >
          <span
            className={`text-[11px] font-medium truncate min-w-0 flex-1 ${
              isDarkStrip ? 'text-slate-200' : 'text-slate-700'
            }`}
          >
            {lang === 'bn' ? solar.lightLevelBn : solar.lightLevelEn}
          </span>

          {renderOrderedTimeGroup(true)}
        </div>

        {/* Row 3: Compact visible Arabic dua/greeting + Bengali meaning */}
        <div
          className={`pt-1 border-t min-w-0 ${
            isDarkStrip ? 'border-white/12' : 'border-slate-300/60'
          }`}
        >
          <p
            dir="rtl"
            lang="ar"
            className={`font-arabic text-[14px] font-bold text-right break-words ${
              isDarkStrip ? 'text-[#F8E7B2]' : 'text-[#092C44]'
            }`}
          >
            {solar.greetingAr}
          </p>
          <p
            className={`text-[11px] leading-snug break-words ${
              isDarkStrip ? 'text-slate-200' : 'text-slate-700'
            }`}
          >
            {lang === 'bn' ? solar.greetingBn : solar.greetingEn}
          </p>
        </div>
      </div>
    </div>
  );
}
