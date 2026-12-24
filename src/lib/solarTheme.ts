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
  hour: number;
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
  /** Arabic prayer / watch short label synchronized to the hour */
  watchAr: string;
  watchBn: string;
  /** Dignified hourly Arabic greeting / dua phrase */
  greetingAr: string;
  greetingBn: string;
  greetingEn: string;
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

export type BackdropIntensityMode = 'auto' | 'subtle' | 'vivid' | 'off';

export interface MadrasaAmbiencePrefs {
  backdropMode: BackdropIntensityMode;
  showWisdomBanner: boolean;
}

export const DEFAULT_MADRASA_AMBIENCE_PREFS: MadrasaAmbiencePrefs = {
  backdropMode: 'auto',
  showWisdomBanner: true,
};

const MADRASA_AMBIENCE_STORAGE_KEY = 'an_nahda_madrasa_ambience_v1';

export function loadMadrasaAmbiencePrefs(): MadrasaAmbiencePrefs {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_MADRASA_AMBIENCE_PREFS;
    }
    const raw = window.localStorage.getItem(MADRASA_AMBIENCE_STORAGE_KEY);
    if (!raw) return DEFAULT_MADRASA_AMBIENCE_PREFS;
    const parsed = JSON.parse(raw) as Partial<MadrasaAmbiencePrefs>;
    const validModes: BackdropIntensityMode[] = ['auto', 'subtle', 'vivid', 'off'];
    const backdropMode =
      parsed.backdropMode && validModes.includes(parsed.backdropMode)
        ? parsed.backdropMode
        : 'auto';
    return {
      backdropMode,
      showWisdomBanner:
        typeof parsed.showWisdomBanner === 'boolean' ? parsed.showWisdomBanner : true,
    };
  } catch {
    return DEFAULT_MADRASA_AMBIENCE_PREFS;
  }
}

export function saveMadrasaAmbiencePrefs(prefs: MadrasaAmbiencePrefs): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(MADRASA_AMBIENCE_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota/privacy failures
  }
}

export {
  BISMILLAH_AR,
  getWisdomQuoteForHour,
  getWisdomQuoteIndexForHour,
  MADRASA_WISDOM_QUOTES,
  WISDOM_CATEGORIES,
  type MadrasaWisdomQuote,
  type WisdomCategoryId,
  type WisdomCategoryMeta,
} from './madrasaWisdomCatalog';

interface HourlyAmbienceConfig {
  labelBn: string;
  labelEn: string;
  lightLevelBn: string;
  lightLevelEn: string;
  dayNightBn: string;
  dayNightEn: string;
  shellBgClass: string;
  headerBarClass: string;
  headerDarkSurface: boolean;
  solarStripClass: string;
  stripDarkSurface: boolean;
  sidebarClass: string;
  mobileNavClass: string;
  ambientRadialCss: string;
}

interface HourlyArabicMeta {
  watchAr: string;
  watchBn: string;
  greetingAr: string;
  greetingBn: string;
  greetingEn: string;
}

const HOURLY_ARABIC_META: Record<number, HourlyArabicMeta> = {
  0: { watchAr: 'مُنْتَصَفُ اللَّيْلِ', watchBn: 'মধ্যরাত', greetingAr: 'لَيْلَةٌ مُبَارَكَةٌ', greetingBn: 'বরকতময় নিস্তব্ধ রাত', greetingEn: 'A blessed still night' },
  1: { watchAr: 'جَوْفُ اللَّيْلِ', watchBn: 'গভীর রাত', greetingAr: 'سُبْحَانَ اللهِ وَبِحَمْدِهِ', greetingBn: 'আল্লাহ পবিত্র ও প্রশংসাময়', greetingEn: 'Glory and praise to Allah' },
  2: { watchAr: 'السَّحَرُ', watchBn: 'শেষ রাত', greetingAr: 'أَسْتَغْفِرُ اللهَ الْعَظِيمَ', greetingBn: 'মহান আল্লাহর কাছে ক্ষমা প্রার্থনা', greetingEn: 'Seeking forgiveness from Allah' },
  3: { watchAr: 'التَّهَجُّدُ', watchBn: 'তাহাজ্জুদ', greetingAr: 'رَبِّ اغْفِرْ لِي وَلِوَالِدَيَّ', greetingBn: 'হে রব, আমাকে ও পিতা-মাতাকে ক্ষমা করুন', greetingEn: 'Lord, forgive me and my parents' },
  4: { watchAr: 'قَبْلَ الْفَجْرِ', watchBn: 'ঊষা', greetingAr: 'يَا حَيُّ يَا قَيُّومُ', greetingBn: 'হে চিরঞ্জীব, হে সর্বনিয়ন্তা', greetingEn: 'O Ever-Living, O Sustainer' },
  5: { watchAr: 'الْفَجْرُ', watchBn: 'ফজর', greetingAr: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ', greetingBn: 'আল্লাহর নামে আমাদের সকাল হলো', greetingEn: 'We enter morning with Allah' },
  6: { watchAr: 'الشُّرُوقُ', watchBn: 'সূর্যোদয়', greetingAr: 'صَبَاحُ الْخَيْرِ وَالنُّورِ', greetingBn: 'কল্যাণ ও আলোর সুপ্রভাত', greetingEn: 'Blessed morning of light' },
  7: { watchAr: 'الْبُكْرَةُ', watchBn: 'প্রভাত', greetingAr: 'بَارَكَ اللهُ فِي صَبَاحِكُمْ', greetingBn: 'আপনার প্রভাতে বরকত হোক', greetingEn: 'May your morning be blessed' },
  8: { watchAr: 'الضُّحَى', watchBn: 'সকাল', greetingAr: 'رَبِّ زِدْنِي عِلْمًا', greetingBn: 'হে রব, আমার ইলম বৃদ্ধি করুন', greetingEn: 'My Lord, increase me in knowledge' },
  9: { watchAr: 'الضُّحَى', watchBn: 'চাশত', greetingAr: 'تَوَكَّلْتُ عَلَى اللهِ', greetingBn: 'আমি আল্লাহর ওপর ভরসা করেছি', greetingEn: 'I place my trust in Allah' },
  10: { watchAr: 'النَّهَارُ', watchBn: 'বেলা', greetingAr: 'بِسْمِ اللهِ تَوَكَّلْنَا', greetingBn: 'আল্লাহর নামে কর্মযাত্রা', greetingEn: 'In the name of Allah we proceed' },
  11: { watchAr: 'قَبْلَ الظُّهْرِ', watchBn: 'মধ্যাহ্ন-পূর্ব', greetingAr: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ', greetingBn: 'সকল প্রশংসা জগতসমূহের রবের', greetingEn: 'All praise is due to Allah' },
  12: { watchAr: 'الظُّهْرُ', watchBn: 'যোহর', greetingAr: 'تَقَبَّلَ اللهُ طَاعَاتِكُمْ', greetingBn: 'আল্লাহ আপনার ইবাদত কবুল করুন', greetingEn: 'May Allah accept your good deeds' },
  13: { watchAr: 'الظُّهْرُ', watchBn: 'দুপুর', greetingAr: 'فِي أَمَانِ اللهِ', greetingBn: 'আল্লাহর নিরাপদ আশ্রয়ে', greetingEn: 'In the protection of Allah' },
  14: { watchAr: 'الظَّهِيرَةُ', watchBn: 'মধ্যাহ্ন-পর', greetingAr: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللهِ', greetingBn: 'আল্লাহ ছাড়া কোনো শক্তি নেই', greetingEn: 'All strength is from Allah' },
  15: { watchAr: 'الْعَصْرُ', watchBn: 'অপরাহ্ণ', greetingAr: 'مَسَاءُ الْخَيْرِ وَالْبَرَكَةِ', greetingBn: 'কল্যাণ ও বরকতের বিকাল', greetingEn: 'A blessed afternoon of goodness' },
  16: { watchAr: 'الْعَصْرُ', watchBn: 'আসর', greetingAr: 'وَالْعَصْرِ إِنَّ الْإِنْسَانَ لَفِي خُسْرٍ', greetingBn: 'সময়ের শপথ, কল্যাণ সত্য ও ধৈর্যে', greetingEn: 'By time, stand in truth and patience' },
  17: { watchAr: 'قَبْلَ الْمَغْرِبِ', watchBn: 'সূর্যাস্ত-পূর্ব', greetingAr: 'اللَّهُمَّ بَارِكْ لَنَا', greetingBn: 'হে আল্লাহ, আমাদের বরকত দান করুন', greetingEn: 'O Allah, bless us' },
  18: { watchAr: 'الْمَغْرِبُ', watchBn: 'মাগরিব', greetingAr: 'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ', greetingBn: 'আল্লাহর নামে আমাদের সন্ধ্যা হলো', greetingEn: 'We enter evening with Allah' },
  19: { watchAr: 'الْمَسَاءُ', watchBn: 'সন্ধ্যা', greetingAr: 'مَسَاءُ النُّورِ وَالسَّكِينَةِ', greetingBn: 'আলো ও প্রশান্তির সন্ধ্যা', greetingEn: 'Evening of light and serenity' },
  20: { watchAr: 'الْعِشَاءُ', watchBn: 'ইশা', greetingAr: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللهِ', greetingBn: 'আপনার ওপর শান্তি ও রহমত বর্ষিত হোক', greetingEn: 'Peace and mercy be upon you' },
  21: { watchAr: 'الْعِشَاءُ', watchBn: 'রাত', greetingAr: 'الْحَمْدُ لِلَّهِ عَلَى كُلِّ حَالٍ', greetingBn: 'সর্বাবস্থায় আল্লাহর প্রশংসা', greetingEn: 'Praise be to Allah in all states' },
  22: { watchAr: 'هَدْأَةُ اللَّيْلِ', watchBn: 'নিঝুম রাত', greetingAr: 'تُصْبِحُونَ عَلَى خَيْرٍ', greetingBn: 'কল্যাণময় শুভ রাত্রি', greetingEn: 'May you wake to goodness' },
  23: {
    watchAr: 'السُّكُونُ',
    watchBn: 'গভীর প্রহর',
    greetingAr: 'اللَّهُمَّ بِاسْمِكَ أَمُوتُ وَأَحْيَا',
    greetingBn: 'ঘুমানোর দোয়া · হে আল্লাহ, আপনার নামেই আমি ঘুমাই (মৃত্যুবরণ করি) ও জেগে উঠি',
    greetingEn: 'Bedtime dua · O Allah, in Your name I die (sleep) and I live (wake)',
  },
};

/**
 * 24 unique hourly atmospheres (00:00 – 23:00), each paired directly with
 * HOURLY_CLOCK_PALETTES[hour] so header, clock, strip, sidebar, canvas and
 * cards harmonize seamlessly with clear contrast at every hour of the day.
 * Dark outer theme: 18:00–06:59 | Daylight/Warm outer theme: 07:00–17:59.
 */
const HOURLY_AMBIENCE_CONFIGS: Record<number, HourlyAmbienceConfig> = {
  0: {
    labelBn: 'মধ্যরাত · নিস্তব্ধ প্রহর',
    labelEn: 'Midnight · Still Hour',
    lightLevelBn: 'মধ্যরাতের নীরব আলো',
    lightLevelEn: 'Quiet Midnight Light',
    dayNightBn: 'মধ্যরাত',
    dayNightEn: 'Midnight',
    shellBgClass: 'bg-[#060E1A]',
    headerBarClass: 'bg-[#040A13]/98 border-[#16273C] text-slate-100',
    headerDarkSurface: true,
    solarStripClass: 'bg-gradient-to-r from-[#040A14] via-[#0A1829] to-[#081F26] text-white border-t border-white/10 border-b border-slate-400/45',
    stripDarkSurface: true,
    sidebarClass: 'bg-[#050C16] text-slate-100 border-[#15253A]',
    mobileNavClass: 'bg-[#040A13]/98 border-[#16273C] text-slate-100',
    ambientRadialCss: 'radial-gradient(900px circle at 50% 8%, rgba(148,163,184,0.16), rgba(30,58,138,0.14) 48%, rgba(2,6,14,0.62) 86%)',
  },
  1: {
    labelBn: 'গভীর রাত · তারার প্রহর',
    labelEn: 'Deep Night · Starlight',
    lightLevelBn: 'নক্ষত্রখচিত রাতের আভা',
    lightLevelEn: 'Starlit Indigo Calm',
    dayNightBn: 'গভীর রাত',
    dayNightEn: 'Deep Night',
    shellBgClass: 'bg-[#0D1229]',
    headerBarClass: 'bg-[#080C1D]/98 border-[#20294F] text-slate-100',
    headerDarkSurface: true,
    solarStripClass: 'bg-gradient-to-r from-[#0A0E22] via-[#171E42] to-[#0F1B38] text-white border-t border-white/10 border-b border-indigo-400/45',
    stripDarkSurface: true,
    sidebarClass: 'bg-[#090E20] text-slate-100 border-[#1D2548]',
    mobileNavClass: 'bg-[#080C1D]/98 border-[#20294F] text-slate-100',
    ambientRadialCss: 'radial-gradient(900px circle at 62% 10%, rgba(129,140,248,0.18), rgba(49,46,129,0.16) 46%, rgba(4,6,18,0.60) 86%)',
  },
  2: {
    labelBn: 'শেষ রাত · শান্ত প্রহর',
    labelEn: 'Late Night · Sapphire Calm',
    lightLevelBn: 'নীলাভ শেষ রাতের ছায়া',
    lightLevelEn: 'Cool Sapphire Night',
    dayNightBn: 'শেষ রাত',
    dayNightEn: 'Late Night',
    shellBgClass: 'bg-[#0A182E]',
    headerBarClass: 'bg-[#071122]/98 border-[#1A3359] text-slate-100',
    headerDarkSurface: true,
    solarStripClass: 'bg-gradient-to-r from-[#061124] via-[#0F2A52] to-[#0B2B3B] text-white border-t border-white/10 border-b border-sky-400/45',
    stripDarkSurface: true,
    sidebarClass: 'bg-[#071225] text-slate-100 border-[#172F52]',
    mobileNavClass: 'bg-[#071122]/98 border-[#1A3359] text-slate-100',
    ambientRadialCss: 'radial-gradient(920px circle at 70% 10%, rgba(96,165,250,0.18), rgba(45,212,191,0.10) 48%, rgba(3,10,22,0.58) 86%)',
  },
  3: {
    labelBn: 'শেষ রাত · তাহাজ্জুদ প্রহর',
    labelEn: 'Tahajjud · Quiet Hour',
    lightLevelBn: 'নিভৃত শেষ রাতের আলো',
    lightLevelEn: 'Serene Emerald Night',
    dayNightBn: 'শেষ রাত',
    dayNightEn: 'Late Night',
    shellBgClass: 'bg-[#071F21]',
    headerBarClass: 'bg-[#051618]/98 border-[#163D40] text-slate-100',
    headerDarkSurface: true,
    solarStripClass: 'bg-gradient-to-r from-[#04171A] via-[#0B3538] to-[#0A3028] text-white border-t border-white/10 border-b border-teal-400/45',
    stripDarkSurface: true,
    sidebarClass: 'bg-[#05181B] text-slate-100 border-[#14373A]',
    mobileNavClass: 'bg-[#051618]/98 border-[#163D40] text-slate-100',
    ambientRadialCss: 'radial-gradient(920px circle at 40% 12%, rgba(45,212,191,0.18), rgba(16,185,129,0.12) 48%, rgba(2,14,15,0.56) 86%)',
  },
  4: {
    labelBn: 'ঊষা · ভোরের আগে',
    labelEn: 'Pre-Dawn · First Horizon',
    lightLevelBn: 'শেষ রাত ও ভোরের সন্ধি',
    lightLevelEn: 'Twilight Before Dawn',
    dayNightBn: 'শেষ রাত',
    dayNightEn: 'Pre-Dawn',
    shellBgClass: 'bg-[#1A1C33]',
    headerBarClass: 'bg-[#121426]/98 border-[#2E3254] text-slate-100',
    headerDarkSurface: true,
    solarStripClass: 'bg-gradient-to-r from-[#13152A] via-[#2A2648] to-[#1D3145] text-white border-t border-white/10 border-b border-violet-300/45',
    stripDarkSurface: true,
    sidebarClass: 'bg-[#131528] text-slate-100 border-[#292D4D]',
    mobileNavClass: 'bg-[#121426]/98 border-[#2E3254] text-slate-100',
    ambientRadialCss: 'radial-gradient(940px circle at 24% 16%, rgba(167,139,250,0.20), rgba(251,146,60,0.12) 48%, rgba(10,12,24,0.50) 86%)',
  },
  5: {
    labelBn: 'ফজর · স্নিগ্ধ ঊষা',
    labelEn: 'Fajr · Early Dawn',
    lightLevelBn: 'ফজরের প্রশান্ত আলো',
    lightLevelEn: 'Calm Fajr Glow',
    dayNightBn: 'ভোর',
    dayNightEn: 'Dawn',
    shellBgClass: 'bg-[#2C2338]',
    headerBarClass: 'bg-[#1F1829]/96 border-[#473759] text-slate-100',
    headerDarkSurface: true,
    solarStripClass: 'bg-gradient-to-r from-[#23192E] via-[#462B3D] to-[#263244] text-white border-t border-white/10 border-b border-orange-300/50',
    stripDarkSurface: true,
    sidebarClass: 'bg-[#211A2B] text-slate-100 border-[#3F314F]',
    mobileNavClass: 'bg-[#1F1829]/96 border-[#473759] text-slate-100',
    ambientRadialCss: 'radial-gradient(960px circle at 16% 18%, rgba(251,146,60,0.26), rgba(244,114,182,0.14) 48%, rgba(18,14,26,0.44) 86%)',
  },
  6: {
    labelBn: 'ভোর · সূর্যোদয়',
    labelEn: 'Dawn · Sunrise',
    lightLevelBn: 'সূর্যোদয়ের সোনালি আভা',
    lightLevelEn: 'Golden Sunrise Horizon',
    dayNightBn: 'ভোর',
    dayNightEn: 'Sunrise',
    shellBgClass: 'bg-[#CAD7E4]',
    headerBarClass: 'bg-[#E8EFF6]/96 border-amber-300/60 text-[#092C44]',
    headerDarkSurface: false,
    solarStripClass: 'bg-gradient-to-r from-[#2A1F16] via-[#4B321C] to-[#1A3B34] text-white border-t border-white/10 border-b border-amber-400/60',
    stripDarkSurface: true,
    sidebarClass: 'bg-[#EDF2F7] text-slate-800 border-slate-300',
    mobileNavClass: 'bg-[#E8EFF6]/96 border-amber-300/60 text-slate-800',
    ambientRadialCss: 'radial-gradient(980px circle at 12% 16%, rgba(245,158,11,0.28), rgba(251,191,36,0.12) 48%, rgba(15,23,42,0.10) 86%)',
  },
  7: {
    labelBn: 'সকাল · প্রভাত',
    labelEn: 'Early Morning',
    lightLevelBn: 'সতেজ প্রভাতের আলো',
    lightLevelEn: 'Fresh Morning Air',
    dayNightBn: 'সকাল',
    dayNightEn: 'Morning',
    shellBgClass: 'bg-[#E4F4EC]',
    headerBarClass: 'bg-[#F5FCF8]/96 border-emerald-200 text-[#064E3B]',
    headerDarkSurface: false,
    solarStripClass: 'bg-gradient-to-r from-[#D7F0E4] via-[#F2FAEB] to-[#D4EDE2] text-[#064E3B] border-t border-emerald-300/40 border-b border-emerald-500/40',
    stripDarkSurface: false,
    sidebarClass: 'bg-[#F6FCF9] text-slate-800 border-emerald-200',
    mobileNavClass: 'bg-[#F5FCF8]/96 border-emerald-200 text-slate-800',
    ambientRadialCss: 'radial-gradient(1040px circle at 18% 8%, rgba(16,185,129,0.18), rgba(250,204,21,0.14) 48%, transparent 80%)',
  },
  8: {
    labelBn: 'সকাল · পূর্বাকাশ',
    labelEn: 'Morning Light',
    lightLevelBn: 'স্নিগ্ধ সকালের রোদ',
    lightLevelEn: 'Crisp Morning Sunlight',
    dayNightBn: 'সকাল',
    dayNightEn: 'Morning',
    shellBgClass: 'bg-[#E5F2F2]',
    headerBarClass: 'bg-[#F6FAFA]/96 border-teal-200 text-[#092C44]',
    headerDarkSurface: false,
    solarStripClass: 'bg-gradient-to-r from-[#D7ECEC] via-[#FBF5DE] to-[#D8ECE7] text-[#092C44] border-t border-teal-300/40 border-b border-[#C59B38]/45',
    stripDarkSurface: false,
    sidebarClass: 'bg-[#F7FBFB] text-slate-800 border-teal-200',
    mobileNavClass: 'bg-[#F6FAFA]/96 border-teal-200 text-slate-800',
    ambientRadialCss: 'radial-gradient(1060px circle at 24% 8%, rgba(13,148,136,0.16), rgba(234,179,8,0.14) 48%, transparent 80%)',
  },
  9: {
    labelBn: 'সকাল · উজ্জ্বল বেলা',
    labelEn: 'Bright Morning',
    lightLevelBn: 'নির্মল সকালের সূর্যালোক',
    lightLevelEn: 'Clear Morning Sky',
    dayNightBn: 'সকাল',
    dayNightEn: 'Morning',
    shellBgClass: 'bg-[#E5F1FA]',
    headerBarClass: 'bg-[#F5FAFD]/96 border-sky-200 text-[#0C4A6E]',
    headerDarkSurface: false,
    solarStripClass: 'bg-gradient-to-r from-[#D9ECF8] via-[#FAF6E4] to-[#DCECF5] text-[#0C4A6E] border-t border-sky-300/45 border-b border-sky-500/35',
    stripDarkSurface: false,
    sidebarClass: 'bg-[#F7FBFE] text-slate-800 border-sky-200',
    mobileNavClass: 'bg-[#F5FAFD]/96 border-sky-200 text-slate-800',
    ambientRadialCss: 'radial-gradient(1080px circle at 32% 6%, rgba(2,132,199,0.16), rgba(245,158,11,0.12) 48%, transparent 80%)',
  },
  10: {
    labelBn: 'বেলা · কর্মমুখর সকাল',
    labelEn: 'Mid-Morning',
    lightLevelBn: 'উজ্জ্বল সবুজ-সোনালি আলো',
    lightLevelEn: 'Official Emerald Daylight',
    dayNightBn: 'দিন',
    dayNightEn: 'Day',
    shellBgClass: 'bg-[#E8F3EC]',
    headerBarClass: 'bg-[#F7FBF8]/96 border-[#C8DED0] text-[#064E3B]',
    headerDarkSurface: false,
    solarStripClass: 'bg-gradient-to-r from-[#DCEEE3] via-[#FCF6E0] to-[#DCEBE4] text-[#064E3B] border-t border-[#136F46]/20 border-b border-[#C59B38]/55',
    stripDarkSurface: false,
    sidebarClass: 'bg-[#F8FCF9] text-slate-800 border-[#C8DED0]',
    mobileNavClass: 'bg-[#F7FBF8]/96 border-[#C8DED0] text-slate-800',
    ambientRadialCss: 'radial-gradient(1100px circle at 38% 5%, rgba(202,138,4,0.16), rgba(19,111,70,0.10) 48%, transparent 80%)',
  },
  11: {
    labelBn: 'বেলা · প্রখর রোদ',
    labelEn: 'Late Morning',
    lightLevelBn: 'দীপ্ত মধ্যাহ্ন-পূর্ব আলো',
    lightLevelEn: 'Bright Pre-Noon Light',
    dayNightBn: 'দিন',
    dayNightEn: 'Day',
    shellBgClass: 'bg-[#EEF3F7]',
    headerBarClass: 'bg-[#FAFCFE]/98 border-amber-200 text-[#092C44]',
    headerDarkSurface: false,
    solarStripClass: 'bg-gradient-to-r from-[#E2ECF4] via-[#FEF5D4] to-[#E1EDF2] text-[#092C44] border-t border-amber-300/40 border-b border-amber-500/45',
    stripDarkSurface: false,
    sidebarClass: 'bg-[#FBFDFE] text-slate-800 border-slate-200',
    mobileNavClass: 'bg-[#FAFCFE]/98 border-amber-200 text-slate-800',
    ambientRadialCss: 'radial-gradient(1120px circle at 45% 3%, rgba(234,179,8,0.18), rgba(14,165,233,0.08) 50%, transparent 82%)',
  },
  12: {
    labelBn: 'দুপুর · পূর্ণ মধ্যাহ্ন',
    labelEn: 'Solar Noon',
    lightLevelBn: 'উজ্জ্বল দুপুরের আলো',
    lightLevelEn: 'Full Midday Clarity',
    dayNightBn: 'দুপুর',
    dayNightEn: 'Noon',
    shellBgClass: 'bg-[#F4F8FC]',
    headerBarClass: 'bg-[#FFFFFF]/98 border-slate-200 text-[#092C44]',
    headerDarkSurface: false,
    solarStripClass: 'bg-gradient-to-r from-[#DCEBF4] via-[#FCF8E4] to-[#DCF0E8] text-[#092C44] border-t border-[#136F46]/15 border-b border-[#D4AF37]/60',
    stripDarkSurface: false,
    sidebarClass: 'bg-[#FFFFFF] text-slate-800 border-slate-200',
    mobileNavClass: 'bg-[#FFFFFF]/98 border-slate-200 text-slate-800',
    ambientRadialCss: 'radial-gradient(1160px circle at 50% 2%, rgba(250,204,21,0.18), rgba(56,189,248,0.08) 52%, transparent 84%)',
  },
  13: {
    labelBn: 'দুপুর · যোহরের বেলা',
    labelEn: 'Early Afternoon',
    lightLevelBn: 'শান্ত মধ্যাহ্নের নীলাভ আলো',
    lightLevelEn: 'Clear Noon Sky Light',
    dayNightBn: 'দুপুর',
    dayNightEn: 'Midday',
    shellBgClass: 'bg-[#E9F3F8]',
    headerBarClass: 'bg-[#F7FBFD]/98 border-sky-200 text-[#0C4A6E]',
    headerDarkSurface: false,
    solarStripClass: 'bg-gradient-to-r from-[#DCECF5] via-[#FAF6E4] to-[#DCECF2] text-[#0C4A6E] border-t border-sky-300/35 border-b border-sky-500/40',
    stripDarkSurface: false,
    sidebarClass: 'bg-[#F9FCFE] text-slate-800 border-sky-200',
    mobileNavClass: 'bg-[#F7FBFD]/98 border-sky-200 text-slate-800',
    ambientRadialCss: 'radial-gradient(1100px circle at 58% 4%, rgba(14,165,233,0.16), rgba(250,204,21,0.12) 50%, transparent 82%)',
  },
  14: {
    labelBn: 'দুপুর · মধ্যাহ্ন-পর',
    labelEn: 'Midday Calm',
    lightLevelBn: 'সুষম দুপুরের নরম ছায়া',
    lightLevelEn: 'Balanced Warm Daylight',
    dayNightBn: 'দুপুর',
    dayNightEn: 'Afternoon',
    shellBgClass: 'bg-[#E5F0EC]',
    headerBarClass: 'bg-[#F5FAF8]/96 border-teal-200 text-[#115E59]',
    headerDarkSurface: false,
    solarStripClass: 'bg-gradient-to-r from-[#DCECE7] via-[#F7F1DC] to-[#D9ECE5] text-[#115E59] border-t border-teal-300/40 border-b border-amber-400/45',
    stripDarkSurface: false,
    sidebarClass: 'bg-[#F7FBF9] text-slate-800 border-teal-200',
    mobileNavClass: 'bg-[#F5FAF8]/96 border-teal-200 text-slate-800',
    ambientRadialCss: 'radial-gradient(1060px circle at 64% 6%, rgba(20,184,166,0.16), rgba(245,158,11,0.14) 48%, transparent 82%)',
  },
  15: {
    labelBn: 'বিকাল · অপরাহ্ণ',
    labelEn: 'Afternoon',
    lightLevelBn: 'উষ্ণ বিকালের মধুর আভা',
    lightLevelEn: 'Warm Honey Afternoon',
    dayNightBn: 'বিকাল',
    dayNightEn: 'Afternoon',
    shellBgClass: 'bg-[#E8DEC4]',
    headerBarClass: 'bg-[#F5EFE0]/96 border-amber-300/70 text-[#422006]',
    headerDarkSurface: false,
    solarStripClass: 'bg-gradient-to-r from-[#EAE0C3] via-[#FAF0CE] to-[#E2E6D7] text-[#422006] border-t border-amber-400/35 border-b border-amber-600/45',
    stripDarkSurface: false,
    sidebarClass: 'bg-[#F7F2E5] text-slate-800 border-amber-300/60',
    mobileNavClass: 'bg-[#F5EFE0]/96 border-amber-300/70 text-slate-800',
    ambientRadialCss: 'radial-gradient(1020px circle at 72% 8%, rgba(202,138,4,0.22), rgba(245,158,11,0.12) 48%, transparent 82%)',
  },
  16: {
    labelBn: 'বিকাল · আসরের প্রহর',
    labelEn: 'Asr · Golden Hour',
    lightLevelBn: 'সোনালি বিকালের আভা',
    lightLevelEn: 'Golden Amber Light',
    dayNightBn: 'বিকাল',
    dayNightEn: 'Afternoon',
    shellBgClass: 'bg-[#DFCEAF]',
    headerBarClass: 'bg-[#F2E7D2]/96 border-amber-400/70 text-[#451A03]',
    headerDarkSurface: false,
    solarStripClass: 'bg-gradient-to-r from-[#E5D4B3] via-[#F7E0B5] to-[#DCD9CA] text-[#451A03] border-t border-amber-500/35 border-b border-orange-600/50',
    stripDarkSurface: false,
    sidebarClass: 'bg-[#F4EBDA] text-slate-800 border-amber-300/80',
    mobileNavClass: 'bg-[#F2E7D2]/96 border-amber-400/70 text-slate-800',
    ambientRadialCss: 'radial-gradient(1000px circle at 80% 10%, rgba(217,119,6,0.26), rgba(245,158,11,0.14) 48%, transparent 82%)',
  },
  17: {
    labelBn: 'বিকাল · সূর্যাস্ত-পূর্ব',
    labelEn: 'Late Afternoon · Sunset',
    lightLevelBn: 'তাম্রবর্ণ সূর্যাস্তের আলো',
    lightLevelEn: 'Copper Sunset Glow',
    dayNightBn: 'বিকাল',
    dayNightEn: 'Sunset',
    shellBgClass: 'bg-[#D8BEAC]',
    headerBarClass: 'bg-[#EDE0D6]/96 border-orange-300/80 text-[#431407]',
    headerDarkSurface: false,
    solarStripClass: 'bg-gradient-to-r from-[#E3C8B8] via-[#F6D7C3] to-[#D6CCD2] text-[#431407] border-t border-orange-400/40 border-b border-orange-600/55',
    stripDarkSurface: false,
    sidebarClass: 'bg-[#F1E5DC] text-slate-800 border-orange-300/70',
    mobileNavClass: 'bg-[#EDE0D6]/96 border-orange-300/80 text-slate-800',
    ambientRadialCss: 'radial-gradient(960px circle at 88% 12%, rgba(234,88,12,0.26), rgba(244,63,94,0.14) 48%, transparent 82%)',
  },
  18: {
    labelBn: 'সন্ধ্যা · মাগরিব',
    labelEn: 'Maghrib · Dusk',
    lightLevelBn: 'রক্তিম গোধূলির আলো',
    lightLevelEn: 'Crimson Dusk Horizon',
    dayNightBn: 'সন্ধ্যা',
    dayNightEn: 'Dusk',
    shellBgClass: 'bg-[#26192C]',
    headerBarClass: 'bg-[#1A1120]/96 border-[#472B4D] text-slate-100',
    headerDarkSurface: true,
    solarStripClass: 'bg-gradient-to-r from-[#1F1426] via-[#40233D] to-[#291E36] text-white border-t border-white/10 border-b border-rose-400/50',
    stripDarkSurface: true,
    sidebarClass: 'bg-[#1D1323] text-slate-100 border-[#3D2542]',
    mobileNavClass: 'bg-[#1A1120]/96 border-[#472B4D] text-slate-100',
    ambientRadialCss: 'radial-gradient(940px circle at 90% 14%, rgba(244,63,94,0.24), rgba(251,146,60,0.16) 46%, rgba(16,10,22,0.48) 86%)',
  },
  19: {
    labelBn: 'সন্ধ্যা · শান্ত সাঁঝ',
    labelEn: 'Evening Twilight',
    lightLevelBn: 'বেগুনি সন্ধ্যার মৃদু আভা',
    lightLevelEn: 'Violet Evening Calm',
    dayNightBn: 'সন্ধ্যা',
    dayNightEn: 'Evening',
    shellBgClass: 'bg-[#1B1934]',
    headerBarClass: 'bg-[#121126]/98 border-[#312D59] text-slate-100',
    headerDarkSurface: true,
    solarStripClass: 'bg-gradient-to-r from-[#131129] via-[#2B2354] to-[#1A1E3D] text-white border-t border-white/10 border-b border-violet-400/45',
    stripDarkSurface: true,
    sidebarClass: 'bg-[#141328] text-slate-100 border-[#2B274F]',
    mobileNavClass: 'bg-[#121126]/98 border-[#312D59] text-slate-100',
    ambientRadialCss: 'radial-gradient(920px circle at 84% 12%, rgba(139,92,246,0.24), rgba(99,102,241,0.14) 46%, rgba(8,8,20,0.52) 86%)',
  },
  20: {
    labelBn: 'রাত · ইশার প্রহর',
    labelEn: 'Isha · Calm Night',
    lightLevelBn: 'নীলাভ রাতের প্রশান্ত আলো',
    lightLevelEn: 'Deep Blue-Teal Night',
    dayNightBn: 'রাত',
    dayNightEn: 'Night',
    shellBgClass: 'bg-[#0C1D30]',
    headerBarClass: 'bg-[#081422]/98 border-[#1B3757] text-slate-100',
    headerDarkSurface: true,
    solarStripClass: 'bg-gradient-to-r from-[#071526] via-[#10304E] to-[#0C2F3B] text-white border-t border-white/10 border-b border-sky-400/45',
    stripDarkSurface: true,
    sidebarClass: 'bg-[#091626] text-slate-100 border-[#18314E]',
    mobileNavClass: 'bg-[#081422]/98 border-[#1B3757] text-slate-100',
    ambientRadialCss: 'radial-gradient(920px circle at 82% 10%, rgba(56,189,248,0.18), rgba(45,212,191,0.10) 48%, rgba(4,12,24,0.54) 86%)',
  },
  21: {
    labelBn: 'রাত · শান্ত রজনী',
    labelEn: 'Quiet Night',
    lightLevelBn: 'সবুজাভ রাতের স্নিগ্ধ ছায়া',
    lightLevelEn: 'Emerald Night Serenity',
    dayNightBn: 'রাত',
    dayNightEn: 'Night',
    shellBgClass: 'bg-[#0A2025]',
    headerBarClass: 'bg-[#06161A]/98 border-[#183C44] text-slate-100',
    headerDarkSurface: true,
    solarStripClass: 'bg-gradient-to-r from-[#06191E] via-[#0E363A] to-[#093028] text-white border-t border-white/10 border-b border-emerald-400/45',
    stripDarkSurface: true,
    sidebarClass: 'bg-[#07181C] text-slate-100 border-[#15353C]',
    mobileNavClass: 'bg-[#06161A]/98 border-[#183C44] text-slate-100',
    ambientRadialCss: 'radial-gradient(920px circle at 80% 10%, rgba(16,185,129,0.18), rgba(56,189,248,0.10) 48%, rgba(3,12,16,0.56) 86%)',
  },
  22: {
    labelBn: 'রাত · নিঝুম প্রহর',
    labelEn: 'Late Evening',
    lightLevelBn: 'শীতল রাতের মৃদু আলো',
    lightLevelEn: 'Cool Cyan Night Glow',
    dayNightBn: 'রাত',
    dayNightEn: 'Night',
    shellBgClass: 'bg-[#08192A]',
    headerBarClass: 'bg-[#05111E]/98 border-[#16344E] text-slate-100',
    headerDarkSurface: true,
    solarStripClass: 'bg-gradient-to-r from-[#051424] via-[#0D2C44] to-[#112440] text-white border-t border-white/10 border-b border-cyan-400/45',
    stripDarkSurface: true,
    sidebarClass: 'bg-[#061321] text-slate-100 border-[#132E47]',
    mobileNavClass: 'bg-[#05111E]/98 border-[#16344E] text-slate-100',
    ambientRadialCss: 'radial-gradient(900px circle at 76% 9%, rgba(34,211,238,0.17), rgba(129,140,248,0.11) 48%, rgba(2,10,20,0.58) 86%)',
  },
  23: {
    labelBn: 'রাত · গভীর প্রহর',
    labelEn: 'Deep Night',
    lightLevelBn: 'গভীর রাতের ছায়া',
    lightLevelEn: 'Deep Night Shadow',
    dayNightBn: 'গভীর রাত',
    dayNightEn: 'Deep Night',
    shellBgClass: 'bg-[#0A1324]',
    headerBarClass: 'bg-[#060C18]/98 border-[#1B2B47] text-slate-100',
    headerDarkSurface: true,
    solarStripClass: 'bg-gradient-to-r from-[#060D1B] via-[#12203B] to-[#0D2433] text-white border-t border-white/10 border-b border-slate-300/45',
    stripDarkSurface: true,
    sidebarClass: 'bg-[#070E1C] text-slate-100 border-[#182742]',
    mobileNavClass: 'bg-[#060C18]/98 border-[#1B2B47] text-slate-100',
    ambientRadialCss: 'radial-gradient(900px circle at 74% 8%, rgba(147,197,253,0.17), rgba(45,212,191,0.10) 48%, rgba(2,7,18,0.60) 86%)',
  },
};

export function getSolarAmbience(
  date: Date = new Date(),
  _lang: LangMode = 'bn'
): SolarAmbience {
  const hour = Math.max(0, Math.min(23, date.getHours()));
  const hourFloat = hour + date.getMinutes() / 60;
  const isDay = hourFloat >= 6 && hourFloat < 18;
  const hourlyClock = HOURLY_CLOCK_PALETTES[hour] ?? HOURLY_CLOCK_PALETTES[0];
  const cfg = HOURLY_AMBIENCE_CONFIGS[hour] ?? HOURLY_AMBIENCE_CONFIGS[0];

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

  const arMeta = HOURLY_ARABIC_META[hour] ?? HOURLY_ARABIC_META[0];

  return {
    hour,
    phase,
    isDay,
    isNight: phase === 'night',
    isTwilightOrNight: phase === 'dawn' || phase === 'dusk' || phase === 'night',
    elevation,
    skyXPercent,
    skyYPercent,
    labelBn: cfg.labelBn,
    labelEn: cfg.labelEn,
    lightLevelBn: cfg.lightLevelBn,
    lightLevelEn: cfg.lightLevelEn,
    dayNightBn: cfg.dayNightBn,
    dayNightEn: cfg.dayNightEn,
    watchAr: arMeta.watchAr,
    watchBn: arMeta.watchBn,
    greetingAr: arMeta.greetingAr,
    greetingBn: arMeta.greetingBn,
    greetingEn: arMeta.greetingEn,
    shellBgClass: cfg.shellBgClass,
    surfaceClass: `solar-surface-${phase} solar-hour-${hour}`,
    ambientRadialCss: cfg.ambientRadialCss,
    headerBarClass: cfg.headerBarClass,
    headerDarkSurface: cfg.headerDarkSurface,
    solarStripClass: cfg.solarStripClass,
    stripDarkSurface: cfg.stripDarkSurface,
    sidebarClass: cfg.sidebarClass,
    mobileNavClass: cfg.mobileNavClass,
    clock: hourlyClock,
  };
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


