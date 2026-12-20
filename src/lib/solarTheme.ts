import type { LangMode } from '../types/madrasa';

export type SolarPhase =
  | 'dawn'
  | 'morning'
  | 'noon'
  | 'afternoon'
  | 'dusk'
  | 'night';

export interface SolarClockTheme {
  /** Analog dial background fill */
  dialFill: string;
  /** Analog dial center pin inner fill */
  dialCenterFill: string;
  /** Analog dial outer rim stroke */
  dialStroke: string;
  /** Second progress arc stroke */
  progressColor: string;
  /** Cardinal 12/3/6/9 tick color */
  cardinalTick: string;
  /** Minor hour tick color */
  minorTick: string;
  /** Hour hand color */
  hourHand: string;
  /** Minute hand color */
  minuteHand: string;
  /** Second hand color */
  secondHand: string;
  /** Ambient radial aura/glow behind the analog clock */
  auraGradient: string;
  /** Drop-shadow glow CSS for the clock dial */
  dialGlowShadow: string;
  /** Digital HH:MM color */
  timeTextClass: string;
  /** Digital seconds color */
  secondsTextClass: string;
  /** Seconds unit color */
  unitTextClass: string;
  /** Day/night phase icon color */
  phaseIconColor: string;
  /** Day/night label text color */
  phaseTextClass: string;
}

export interface SolarAmbience {
  phase: SolarPhase;
  isDay: boolean;
  isNight: boolean;
  isTwilightOrNight: boolean;
  /** 0..1 solar elevation: 0 at sunrise/sunset, 1 at solar noon, -0.5 at midnight */
  elevation: number;
  /** Horizontal percent (8..92) representing sun/moon sky position */
  skyXPercent: number;
  /** Vertical percent (6..78) representing sun/moon altitude */
  skyYPercent: number;
  labelBn: string;
  labelEn: string;
  lightLevelBn: string;
  lightLevelEn: string;
  dayNightBn: string;
  dayNightEn: string;
  /** Outer application shell canvas background */
  shellBgClass: string;
  /** Root CSS hook for comfortable solar luminance across cards & text */
  surfaceClass: string;
  /** Directional radial sunlight / moonlight atmosphere behind content */
  ambientRadialCss: string;
  /** Top navigation header surface */
  headerBarClass: string;
  /** Header text tone */
  headerDarkSurface: boolean;
  /** Date + Solar + Clock strip surface */
  solarStripClass: string;
  /** Clock strip text tone */
  stripDarkSurface: boolean;
  /** Sidebar surface */
  sidebarClass: string;
  /** Mobile bottom navigation bar surface */
  mobileNavClass: string;
  /** Phase-synchronized analog & digital clock lighting palette */
  clock: SolarClockTheme;
}

export function getSolarAmbience(
  date: Date = new Date(),
  _lang: LangMode = 'bn'
): SolarAmbience {
  const hour = date.getHours();
  const hourFloat = hour + date.getMinutes() / 60;
  const isDay = hourFloat >= 6 && hourFloat < 18;
  const hourlyClock = HOURLY_CLOCK_PALETTES[hour] ?? HOURLY_CLOCK_PALETTES[0];

  // Whole-hour boundaries guarantee 100% contrast alignment with HOURLY_CLOCK_PALETTES:
  // Dark strip: 18:00-06:59 (hours 18-23, 0-6) | Light strip: 07:00-17:59 (hours 7-17)
  let phase: SolarPhase = 'night';
  if (hour >= 5 && hour < 7) {
    phase = 'dawn';
  } else if (hour >= 7 && hour < 11) {
    phase = 'morning';
  } else if (hour >= 11 && hour < 15) {
    phase = 'noon';
  } else if (hour >= 15 && hour < 18) {
    phase = 'afternoon';
  } else if (hour === 18) {
    phase = 'dusk';
  } else {
    phase = 'night';
  }

  // Smooth sun progression 06:00 (left 10%) -> 12:00 (center top 50%) -> 18:00 (right 90%)
  const dayT = Math.max(0, Math.min(1, (hourFloat - 6) / 12));
  const elevation = isDay ? Math.sin(dayT * Math.PI) : -0.35;
  const skyXPercent = isDay ? Math.round(10 + dayT * 80) : 82;
  const skyYPercent = isDay ? Math.round(72 - elevation * 64) : 14;

  switch (phase) {
    case 'dawn':
      return {
        phase,
        isDay,
        isNight: false,
        isTwilightOrNight: true,
        elevation,
        skyXPercent: 14,
        skyYPercent: 68,
        labelBn: 'ভোর · সূর্যোদয়',
        labelEn: 'Dawn · Sunrise',
        lightLevelBn: 'স্নিগ্ধ ভোরের আলো',
        lightLevelEn: 'Soft Dawn Light',
        dayNightBn: isDay ? 'দিন' : 'ভোর',
        dayNightEn: isDay ? 'Day' : 'Dawn',
        shellBgClass: 'bg-[#DFE7EE]',
        surfaceClass: 'solar-surface-dawn',
        ambientRadialCss:
          'radial-gradient(920px circle at 12% 16%, rgba(251, 191, 36, 0.14), rgba(20, 83, 45, 0.05) 68%, transparent 100%)',
        headerBarClass: 'bg-[#EFF4F8]/95 border-slate-300/80 text-[#092C44]',
        headerDarkSurface: false,
        solarStripClass:
          'bg-gradient-to-r from-[#132E44] via-[#2A3F54] to-[#134D3E] text-white border-t border-white/10 border-b border-[#F59E0B]/55',
        stripDarkSurface: true,
        sidebarClass: 'bg-[#F3F7FA] text-slate-800 border-slate-200',
        mobileNavClass: 'bg-[#EFF4F8]/95 border-slate-300/80 text-slate-800',
        clock: hourlyClock,
      };

    case 'morning':
      return {
        phase,
        isDay: true,
        isNight: false,
        isTwilightOrNight: false,
        elevation,
        skyXPercent,
        skyYPercent,
        labelBn: 'সকাল · পূর্ব আকাশে সূর্য',
        labelEn: 'Morning Sunlight',
        lightLevelBn: 'সজীব সকালের রোদ',
        lightLevelEn: 'Fresh Morning Light',
        dayNightBn: 'দিন',
        dayNightEn: 'Day',
        shellBgClass: 'bg-[#E6EFEA]',
        surfaceClass: 'solar-surface-morning',
        ambientRadialCss: `radial-gradient(1020px circle at ${skyXPercent}% 8%, rgba(245, 198, 66, 0.13), rgba(19, 111, 70, 0.06) 46%, transparent 78%)`,
        headerBarClass: 'bg-[#F8FBFA]/95 border-slate-200 text-[#092C44]',
        headerDarkSurface: false,
        solarStripClass:
          'bg-gradient-to-r from-[#E2F0EA] via-[#FAF4DE] to-[#E1EFE7] text-[#092C44] border-t border-[#136F46]/15 border-b border-[#C59B38]/45',
        stripDarkSurface: false,
        sidebarClass: 'bg-[#F9FCFA] text-slate-800 border-slate-200',
        mobileNavClass: 'bg-[#F8FBFA]/95 border-slate-200 text-slate-800',
        clock: hourlyClock,
      };

    case 'noon':
      return {
        phase,
        isDay: true,
        isNight: false,
        isTwilightOrNight: false,
        elevation,
        skyXPercent,
        skyYPercent,
        labelBn: 'দুপুর · পূর্ণ সূর্যালোক',
        labelEn: 'Midday Sunlight',
        lightLevelBn: 'সুষম দুপুরের আলো',
        lightLevelEn: 'Balanced Midday Light',
        dayNightBn: 'দিন',
        dayNightEn: 'Day',
        shellBgClass: 'bg-[#E3EBF0]',
        surfaceClass: 'solar-surface-noon',
        ambientRadialCss: `radial-gradient(1080px circle at ${skyXPercent}% 2%, rgba(234, 179, 8, 0.10), rgba(14, 116, 144, 0.05) 48%, transparent 80%)`,
        headerBarClass: 'bg-[#F6F9FB]/96 border-slate-300/80 text-[#092C44]',
        headerDarkSurface: false,
        solarStripClass:
          'bg-gradient-to-r from-[#E4EEF2] via-[#F7F3E2] to-[#E2F0EC] text-[#092C44] border-t border-[#136F46]/20 border-b border-[#D4AF37]/50',
        stripDarkSurface: false,
        sidebarClass: 'bg-[#F8FAFC] text-slate-800 border-slate-200',
        mobileNavClass: 'bg-[#F6F9FB]/96 border-slate-300/80 text-slate-800',
        clock: hourlyClock,
      };

    case 'afternoon':
      return {
        phase,
        isDay: true,
        isNight: false,
        isTwilightOrNight: false,
        elevation,
        skyXPercent,
        skyYPercent,
        labelBn: 'বিকাল · পশ্চিম আকাশে রোদ',
        labelEn: 'Afternoon Sun',
        lightLevelBn: 'নরম সোনালী বিকাল',
        lightLevelEn: 'Soft Golden Afternoon',
        dayNightBn: 'দিন',
        dayNightEn: 'Day',
        shellBgClass: 'bg-[#EAE6DA]',
        surfaceClass: 'solar-surface-afternoon',
        ambientRadialCss: `radial-gradient(960px circle at ${skyXPercent}% 10%, rgba(217, 119, 6, 0.11), rgba(245, 158, 11, 0.05) 44%, transparent 78%)`,
        headerBarClass: 'bg-[#F7F4EC]/95 border-amber-300/60 text-[#092C44]',
        headerDarkSurface: false,
        solarStripClass:
          'bg-gradient-to-r from-[#ECE5D5] via-[#F9EED2] to-[#E5EBE3] text-[#092C44] border-t border-[#C9A449]/35 border-b border-[#D97706]/45',
        stripDarkSurface: false,
        sidebarClass: 'bg-[#F9F6EE] text-slate-800 border-amber-200/60',
        mobileNavClass: 'bg-[#F7F4EC]/95 border-amber-300/60 text-slate-800',
        clock: hourlyClock,
      };

    case 'dusk':
      return {
        phase,
        isDay: false,
        isNight: false,
        isTwilightOrNight: true,
        elevation: 0.05,
        skyXPercent: 88,
        skyYPercent: 68,
        labelBn: 'সন্ধ্যা · গোধূলি',
        labelEn: 'Dusk · Twilight',
        lightLevelBn: 'সন্ধ্যার মৃদু আলো',
        lightLevelEn: 'Soft Twilight',
        dayNightBn: 'সন্ধ্যা',
        dayNightEn: 'Dusk',
        shellBgClass: 'bg-[#1F3144]',
        surfaceClass: 'solar-surface-dusk',
        ambientRadialCss:
          'radial-gradient(900px circle at 88% 16%, rgba(217, 119, 6, 0.14), rgba(99, 102, 241, 0.08) 45%, rgba(15, 23, 42, 0.12) 80%)',
        headerBarClass: 'bg-[#142537]/95 border-[#2A445F] text-slate-100',
        headerDarkSurface: true,
        solarStripClass:
          'bg-gradient-to-r from-[#142436] via-[#342942] to-[#133A34] text-white border-t border-white/10 border-b border-[#EA580C]/45',
        stripDarkSurface: true,
        sidebarClass: 'bg-[#122334] text-slate-100 border-[#243E57]',
        mobileNavClass: 'bg-[#122334]/95 border-[#26425D] text-slate-100',
        clock: hourlyClock,
      };

    case 'night':
    default:
      return {
        phase: 'night',
        isDay: false,
        isNight: true,
        isTwilightOrNight: true,
        elevation: -0.4,
        skyXPercent: 82,
        skyYPercent: 14,
        labelBn: 'রাত · চাঁদনী আকাশ',
        labelEn: 'Night · Moonlit',
        lightLevelBn: 'চোখ-সহায়ক রাতের আলো',
        lightLevelEn: 'Eye-Friendly Night Mode',
        dayNightBn: 'রাত',
        dayNightEn: 'Night',
        shellBgClass: 'bg-[#162738]',
        surfaceClass: 'solar-surface-night',
        ambientRadialCss:
          'radial-gradient(880px circle at 84% 10%, rgba(203, 213, 225, 0.09), rgba(19, 111, 70, 0.07) 44%, rgba(5, 16, 28, 0.30) 85%)',
        headerBarClass: 'bg-[#0F2032]/96 border-[#233F5A] text-slate-100',
        headerDarkSurface: true,
        solarStripClass:
          'bg-gradient-to-r from-[#0A1929] via-[#102A42] to-[#0D352E] text-white border-t border-white/10 border-b border-[#7DD3FC]/35',
        stripDarkSurface: true,
        sidebarClass: 'bg-[#0E1E2F] text-slate-100 border-[#1F3A54]',
        mobileNavClass: 'bg-[#0F2032]/96 border-[#233F5A] text-slate-100',
        clock: hourlyClock,
      };
  }
}

/**
 * Distinct, harmonious color palette for EVERY hour (00:00 through 23:00),
 * smoothly tracking midnight -> pre-dawn -> sunrise -> morning -> noon ->
 * afternoon -> golden hour -> sunset -> twilight -> moonlit night.
 * Paired with `stripDarkSurface` contrast so text always stays crisp.
 */
const HOURLY_CLOCK_PALETTES: Record<number, SolarClockTheme> = {
  // 00:00 - Midnight Deep Navy & Moon Silver
  0: { dialFill: '#06111F', dialCenterFill: '#030911', dialStroke: '#94A3B8', progressColor: '#E2E8F0', cardinalTick: '#FDE68A', minorTick: '#94A3B8', hourHand: '#E2E8F0', minuteHand: '#F8FAFC', secondHand: '#38BDF8', auraGradient: 'radial-gradient(circle, rgba(148,163,184,0.32) 0%, rgba(56,189,248,0.14) 55%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(148,163,184,0.34)', timeTextClass: 'text-slate-100', secondsTextClass: 'text-[#7DD3FC]', unitTextClass: 'text-[#CBD5E1]', phaseIconColor: '#E2E8F0', phaseTextClass: 'text-[#CBD5E1]' },
  // 01:00 - Deep Indigo Starlight
  1: { dialFill: '#0F1530', dialCenterFill: '#080B1C', dialStroke: '#818CF8', progressColor: '#C7D2FE', cardinalTick: '#FDE68A', minorTick: '#A5B4FC', hourHand: '#E0E7FF', minuteHand: '#FFFFFF', secondHand: '#60A5FA', auraGradient: 'radial-gradient(circle, rgba(129,140,248,0.34) 0%, rgba(96,165,250,0.14) 55%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(129,140,248,0.36)', timeTextClass: 'text-indigo-50', secondsTextClass: 'text-[#A5B4FC]', unitTextClass: 'text-[#C7D2FE]', phaseIconColor: '#C7D2FE', phaseTextClass: 'text-[#C7D2FE]' },
  // 02:00 - Royal Sapphire Calm
  2: { dialFill: '#0B1D3A', dialCenterFill: '#061021', dialStroke: '#60A5FA', progressColor: '#93C5FD', cardinalTick: '#FCD34D', minorTick: '#60A5FA', hourHand: '#DBEAFE', minuteHand: '#F8FAFC', secondHand: '#2DD4BF', auraGradient: 'radial-gradient(circle, rgba(96,165,250,0.34) 0%, rgba(45,212,191,0.14) 55%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(96,165,250,0.36)', timeTextClass: 'text-sky-50', secondsTextClass: 'text-[#5EEAD4]', unitTextClass: 'text-[#93C5FD]', phaseIconColor: '#93C5FD', phaseTextClass: 'text-[#BAE6FD]' },
  // 03:00 - Tahajjud Emerald Night
  3: { dialFill: '#072426', dialCenterFill: '#031315', dialStroke: '#2DD4BF', progressColor: '#99F6E4', cardinalTick: '#FDE68A', minorTick: '#5EEAD4', hourHand: '#CCFBF1', minuteHand: '#FFFFFF', secondHand: '#34D399', auraGradient: 'radial-gradient(circle, rgba(45,212,191,0.34) 0%, rgba(16,185,129,0.14) 55%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(45,212,191,0.34)', timeTextClass: 'text-teal-50', secondsTextClass: 'text-[#5EEAD4]', unitTextClass: 'text-[#99F6E4]', phaseIconColor: '#FDE68A', phaseTextClass: 'text-[#99F6E4]' },
  // 04:00 - Pre-Dawn Plum-Cyan
  4: { dialFill: '#1B1F3A', dialCenterFill: '#0D1020', dialStroke: '#A78BFA', progressColor: '#DDD6FE', cardinalTick: '#FDBA74', minorTick: '#93C5FD', hourHand: '#EDE9FE', minuteHand: '#FFFFFF', secondHand: '#FB923C', auraGradient: 'radial-gradient(circle, rgba(167,139,250,0.34) 0%, rgba(251,146,60,0.18) 55%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(167,139,250,0.36)', timeTextClass: 'text-violet-50', secondsTextClass: 'text-[#FDBA74]', unitTextClass: 'text-[#DDD6FE]', phaseIconColor: '#FDBA74', phaseTextClass: 'text-[#DDD6FE]' },
  // 05:00 - Fajr Rose-Amber Glow
  5: { dialFill: '#2B1F38', dialCenterFill: '#17101F', dialStroke: '#FB923C', progressColor: '#FED7AA', cardinalTick: '#FDE047', minorTick: '#FDA4AF', hourHand: '#FFEDD5', minuteHand: '#FFF7ED', secondHand: '#FB7185', auraGradient: 'radial-gradient(circle, rgba(251,146,60,0.42) 0%, rgba(244,114,182,0.20) 55%, transparent 76%)', dialGlowShadow: '0 0 15px rgba(251,146,60,0.40)', timeTextClass: 'text-[#FFF7ED]', secondsTextClass: 'text-[#FDBA74]', unitTextClass: 'text-[#FECDD3]', phaseIconColor: '#FBBF24', phaseTextClass: 'text-[#FED7AA]' },
  // 06:00 - Sunrise Gold Horizon
  6: { dialFill: '#2D2118', dialCenterFill: '#1A120D', dialStroke: '#F59E0B', progressColor: '#FDE68A', cardinalTick: '#FEF08A', minorTick: '#FDBA74', hourHand: '#FEF3C7', minuteHand: '#FFFFFF', secondHand: '#F97316', auraGradient: 'radial-gradient(circle, rgba(245,158,11,0.46) 0%, rgba(251,146,60,0.22) 52%, transparent 76%)', dialGlowShadow: '0 0 16px rgba(245,158,11,0.42)', timeTextClass: 'text-[#FFFBEB]', secondsTextClass: 'text-[#FCD34D]', unitTextClass: 'text-[#FDE68A]', phaseIconColor: '#FCD34D', phaseTextClass: 'text-[#FEF08A]' },
  // 07:00 - Fresh Morning Mint-Emerald
  7: { dialFill: '#0B3B2E', dialCenterFill: '#05221A', dialStroke: '#10B981', progressColor: '#6EE7B7', cardinalTick: '#FDE68A', minorTick: '#A7F3D0', hourHand: '#ECFDF5', minuteHand: '#FFFFFF', secondHand: '#FBBF24', auraGradient: 'radial-gradient(circle, rgba(16,185,129,0.34) 0%, rgba(250,204,21,0.16) 55%, transparent 76%)', dialGlowShadow: '0 0 13px rgba(16,185,129,0.32)', timeTextClass: 'text-[#064E3B]', secondsTextClass: 'text-[#047857]', unitTextClass: 'text-[#0F766E]', phaseIconColor: '#D97706', phaseTextClass: 'text-[#92400E]' },
  // 08:00 - Crisp Morning Teal-Gold
  8: { dialFill: '#0B3A42', dialCenterFill: '#062227', dialStroke: '#0D9488', progressColor: '#5EEAD4', cardinalTick: '#FCD34D', minorTick: '#99F6E4', hourHand: '#FDE68A', minuteHand: '#FFFFFF', secondHand: '#34D399', auraGradient: 'radial-gradient(circle, rgba(13,148,136,0.34) 0%, rgba(234,179,8,0.18) 54%, transparent 76%)', dialGlowShadow: '0 0 13px rgba(13,148,136,0.32)', timeTextClass: 'text-[#092C44]', secondsTextClass: 'text-[#0F766E]', unitTextClass: 'text-[#854D0E]', phaseIconColor: '#D97706', phaseTextClass: 'text-[#854D0E]' },
  // 09:00 - Morning Sky Cerulean
  9: { dialFill: '#0B3554', dialCenterFill: '#061E31', dialStroke: '#0284C7', progressColor: '#7DD3FC', cardinalTick: '#FDE047', minorTick: '#BAE6FD', hourHand: '#FDE68A', minuteHand: '#FFFFFF', secondHand: '#10B981', auraGradient: 'radial-gradient(circle, rgba(2,132,199,0.32) 0%, rgba(245,158,11,0.16) 54%, transparent 76%)', dialGlowShadow: '0 0 13px rgba(2,132,199,0.30)', timeTextClass: 'text-[#0C4A6E]', secondsTextClass: 'text-[#0369A1]', unitTextClass: 'text-[#92400E]', phaseIconColor: '#CA8A04', phaseTextClass: 'text-[#854D0E]' },
  // 10:00 - Madrasa Official Emerald-Gold
  10: { dialFill: '#0D4029', dialCenterFill: '#072417', dialStroke: '#C59B38', progressColor: '#FACC15', cardinalTick: '#FEF08A', minorTick: '#86EFAC', hourHand: '#FEF08A', minuteHand: '#FFFFFF', secondHand: '#34D399', auraGradient: 'radial-gradient(circle, rgba(202,138,4,0.34) 0%, rgba(19,111,70,0.20) 54%, transparent 76%)', dialGlowShadow: '0 0 13px rgba(19,111,70,0.32)', timeTextClass: 'text-[#064E3B]', secondsTextClass: 'text-[#136F46]', unitTextClass: 'text-[#8A5E10]', phaseIconColor: '#B45309', phaseTextClass: 'text-[#8A5E10]' },
  // 11:00 - Bright Solar Amber-Navy
  11: { dialFill: '#092C44', dialCenterFill: '#051927', dialStroke: '#EAB308', progressColor: '#FDE047', cardinalTick: '#FEF08A', minorTick: '#7DD3FC', hourHand: '#FDE68A', minuteHand: '#FFFFFF', secondHand: '#F59E0B', auraGradient: 'radial-gradient(circle, rgba(234,179,8,0.40) 0%, rgba(14,165,233,0.16) 54%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(234,179,8,0.36)', timeTextClass: 'text-[#092C44]', secondsTextClass: 'text-[#B45309]', unitTextClass: 'text-[#854D0E]', phaseIconColor: '#CA8A04', phaseTextClass: 'text-[#854D0E]' },
  // 12:00 - Zenith Solar Gold
  12: { dialFill: '#0B2F4A', dialCenterFill: '#061B2B', dialStroke: '#D4AF37', progressColor: '#FBBF24', cardinalTick: '#FEF08A', minorTick: '#BAE6FD', hourHand: '#FEF08A', minuteHand: '#FFFFFF', secondHand: '#2DD4BF', auraGradient: 'radial-gradient(circle, rgba(250,204,21,0.44) 0%, rgba(56,189,248,0.15) 54%, transparent 76%)', dialGlowShadow: '0 0 15px rgba(212,175,55,0.40)', timeTextClass: 'text-[#092C44]', secondsTextClass: 'text-[#0F766E]', unitTextClass: 'text-[#854D0E]', phaseIconColor: '#CA8A04', phaseTextClass: 'text-[#713F12]' },
  // 13:00 - Zohr Ocean Cyan-Gold
  13: { dialFill: '#0A3347', dialCenterFill: '#051C28', dialStroke: '#0EA5E9', progressColor: '#38BDF8', cardinalTick: '#FDE047', minorTick: '#7DD3FC', hourHand: '#FDE68A', minuteHand: '#FFFFFF', secondHand: '#FBBF24', auraGradient: 'radial-gradient(circle, rgba(14,165,233,0.34) 0%, rgba(250,204,21,0.18) 54%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(14,165,233,0.32)', timeTextClass: 'text-[#0C4A6E]', secondsTextClass: 'text-[#0369A1]', unitTextClass: 'text-[#92400E]', phaseIconColor: '#D97706', phaseTextClass: 'text-[#854D0E]' },
  // 14:00 - Warm Midday Jade
  14: { dialFill: '#0F3834', dialCenterFill: '#071F1D', dialStroke: '#14B8A6', progressColor: '#5EEAD4', cardinalTick: '#FDE68A', minorTick: '#99F6E4', hourHand: '#FEF3C7', minuteHand: '#FFFFFF', secondHand: '#F59E0B', auraGradient: 'radial-gradient(circle, rgba(20,184,166,0.34) 0%, rgba(245,158,11,0.16) 54%, transparent 76%)', dialGlowShadow: '0 0 13px rgba(20,184,166,0.32)', timeTextClass: 'text-[#115E59]', secondsTextClass: 'text-[#0F766E]', unitTextClass: 'text-[#92400E]', phaseIconColor: '#B45309', phaseTextClass: 'text-[#92400E]' },
  // 15:00 - Afternoon Soft Honey
  15: { dialFill: '#2E2A16', dialCenterFill: '#1A170C', dialStroke: '#CA8A04', progressColor: '#FACC15', cardinalTick: '#FEF08A', minorTick: '#FDE68A', hourHand: '#FEF3C7', minuteHand: '#FFFFFF', secondHand: '#F59E0B', auraGradient: 'radial-gradient(circle, rgba(202,138,4,0.38) 0%, rgba(245,158,11,0.18) 54%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(202,138,4,0.34)', timeTextClass: 'text-[#422006]', secondsTextClass: 'text-[#A16207]', unitTextClass: 'text-[#78350F]', phaseIconColor: '#D97706', phaseTextClass: 'text-[#92400E]' },
  // 16:00 - Asr Golden Amber
  16: { dialFill: '#332415', dialCenterFill: '#1D140C', dialStroke: '#D97706', progressColor: '#F59E0B', cardinalTick: '#FDE68A', minorTick: '#FDBA74', hourHand: '#FFEDD5', minuteHand: '#FFFFFF', secondHand: '#FB923C', auraGradient: 'radial-gradient(circle, rgba(217,119,6,0.40) 0%, rgba(245,158,11,0.20) 54%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(217,119,6,0.38)', timeTextClass: 'text-[#451A03]', secondsTextClass: 'text-[#B45309]', unitTextClass: 'text-[#78350F]', phaseIconColor: '#EA580C', phaseTextClass: 'text-[#9A3412]' },
  // 17:00 - Sunset Copper Glow
  17: { dialFill: '#3A1F19', dialCenterFill: '#21110D', dialStroke: '#EA580C', progressColor: '#FB923C', cardinalTick: '#FDE68A', minorTick: '#FDA4AF', hourHand: '#FFEDD5', minuteHand: '#FFF7ED', secondHand: '#F43F5E', auraGradient: 'radial-gradient(circle, rgba(234,88,12,0.42) 0%, rgba(244,63,94,0.20) 54%, transparent 76%)', dialGlowShadow: '0 0 15px rgba(234,88,12,0.40)', timeTextClass: 'text-[#431407]', secondsTextClass: 'text-[#C2410C]', unitTextClass: 'text-[#9A3412]', phaseIconColor: '#EA580C', phaseTextClass: 'text-[#9A3412]' },
  // 18:00 - Maghrib Crimson-Plum Dusk
  18: { dialFill: '#2C1B33', dialCenterFill: '#180E1C', dialStroke: '#F43F5E', progressColor: '#FDA4AF', cardinalTick: '#FDE68A', minorTick: '#FDBA74', hourHand: '#FFE4E6', minuteHand: '#FFF1F2', secondHand: '#FB923C', auraGradient: 'radial-gradient(circle, rgba(244,63,94,0.38) 0%, rgba(251,146,60,0.22) 54%, transparent 76%)', dialGlowShadow: '0 0 15px rgba(244,63,94,0.36)', timeTextClass: 'text-rose-50', secondsTextClass: 'text-[#FDA4AF]', unitTextClass: 'text-[#FDE68A]', phaseIconColor: '#FB923C', phaseTextClass: 'text-[#FED7AA]' },
  // 19:00 - Evening Violet Twilight
  19: { dialFill: '#1F1B3A', dialCenterFill: '#110E22', dialStroke: '#8B5CF6', progressColor: '#C4B5FD', cardinalTick: '#FDE68A', minorTick: '#A78BFA', hourHand: '#EDE9FE', minuteHand: '#FFFFFF', secondHand: '#E879F9', auraGradient: 'radial-gradient(circle, rgba(139,92,246,0.36) 0%, rgba(232,121,249,0.16) 54%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(139,92,246,0.36)', timeTextClass: 'text-violet-50', secondsTextClass: 'text-[#C4B5FD]', unitTextClass: 'text-[#DDD6FE]', phaseIconColor: '#FDE68A', phaseTextClass: 'text-[#DDD6FE]' },
  // 20:00 - Isha Deep Blue-Teal
  20: { dialFill: '#0C2138', dialCenterFill: '#061220', dialStroke: '#38BDF8', progressColor: '#7DD3FC', cardinalTick: '#FDE68A', minorTick: '#5EEAD4', hourHand: '#E0F2FE', minuteHand: '#FFFFFF', secondHand: '#2DD4BF', auraGradient: 'radial-gradient(circle, rgba(56,189,248,0.34) 0%, rgba(45,212,191,0.16) 54%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(56,189,248,0.34)', timeTextClass: 'text-sky-50', secondsTextClass: 'text-[#5EEAD4]', unitTextClass: 'text-[#BAE6FD]', phaseIconColor: '#FDE68A', phaseTextClass: 'text-[#BAE6FD]' },
  // 21:00 - Night Emerald Serenity
  21: { dialFill: '#09242B', dialCenterFill: '#041317', dialStroke: '#10B981', progressColor: '#6EE7B7', cardinalTick: '#FDE68A', minorTick: '#5EEAD4', hourHand: '#D1FAE5', minuteHand: '#FFFFFF', secondHand: '#38BDF8', auraGradient: 'radial-gradient(circle, rgba(16,185,129,0.32) 0%, rgba(56,189,248,0.14) 54%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(16,185,129,0.32)', timeTextClass: 'text-emerald-50', secondsTextClass: 'text-[#6EE7B7]', unitTextClass: 'text-[#A7F3D0]', phaseIconColor: '#FDE68A', phaseTextClass: 'text-[#BAE6FD]' },
  // 22:00 - Late Night Cool Cyan
  22: { dialFill: '#071B2E', dialCenterFill: '#030E18', dialStroke: '#22D3EE', progressColor: '#67E8F9', cardinalTick: '#E2E8F0', minorTick: '#67E8F9', hourHand: '#CFFAFE', minuteHand: '#F8FAFC', secondHand: '#818CF8', auraGradient: 'radial-gradient(circle, rgba(34,211,238,0.30) 0%, rgba(129,140,248,0.14) 54%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(34,211,238,0.32)', timeTextClass: 'text-cyan-50', secondsTextClass: 'text-[#67E8F9]', unitTextClass: 'text-[#BAE6FD]', phaseIconColor: '#E2E8F0', phaseTextClass: 'text-[#BAE6FD]' },
  // 23:00 - Quiet Midnight Silver-Indigo
  23: { dialFill: '#0D182C', dialCenterFill: '#060C17', dialStroke: '#93C5FD', progressColor: '#E2E8F0', cardinalTick: '#FDE68A', minorTick: '#A5B4FC', hourHand: '#E2E8F0', minuteHand: '#F8FAFC', secondHand: '#5EEAD4', auraGradient: 'radial-gradient(circle, rgba(147,197,253,0.30) 0%, rgba(45,212,191,0.14) 55%, transparent 76%)', dialGlowShadow: '0 0 14px rgba(147,197,253,0.32)', timeTextClass: 'text-slate-100', secondsTextClass: 'text-[#7CE5BA]', unitTextClass: 'text-[#BAE6FD]', phaseIconColor: '#F3D37A', phaseTextClass: 'text-[#CBD5E1]' },
};


