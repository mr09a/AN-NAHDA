import { useMemo } from 'react';
import { getAssetUrl } from '../lib/appVersion';
import { getSolarAmbience } from '../lib/solarTheme';
import type { LangMode } from '../types/madrasa';

export type MadrasaLoaderVariant = 'splash' | 'panel' | 'skeleton' | 'inline';

interface MadrasaLoaderProps {
  variant?: MadrasaLoaderVariant;
  lang?: LangMode;
  messageBn?: string;
  messageEn?: string;
  subtextBn?: string;
  subtextEn?: string;
  className?: string;
}

/**
 * Madrasa-branded animated loader combining the official crest logo with
 * pulse rings, gradient orbit ring, bouncing dots, liquid-fill progress bar,
 * shimmering typography, and skeleton shimmer cards. Adapts automatically
 * to the current day/night solar ambience.
 */
export function MadrasaLoader({
  variant = 'panel',
  lang = 'bn',
  messageBn,
  messageEn,
  subtextBn,
  subtextEn,
  className = '',
}: MadrasaLoaderProps) {
  const solar = useMemo(() => getSolarAmbience(new Date(), lang), [lang]);
  const logoSrc = getAssetUrl('assets/madrasa-logo.png');
  const isDark = solar.stripDarkSurface;

  const title =
    lang === 'bn'
      ? messageBn || 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা'
      : messageEn || 'An-Nahda Global Model Madrasa';
  const sub =
    lang === 'bn'
      ? subtextBn || 'পর্দা ও তথ্য লোড হচ্ছে, অনুগ্রহ করে একটু অপেক্ষা করুন'
      : subtextEn || 'Loading screen & cloud records, please wait';

  if (variant === 'inline') {
    return (
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-2 ${className}`}
      >
        <span className="relative inline-flex w-6 h-6 items-center justify-center shrink-0">
          <span
            className="absolute inset-0 rounded-full border-2 border-transparent animate-crest-orbit"
            style={{
              borderTopColor: solar.clock.progressColor,
              borderRightColor: solar.clock.secondHand,
            }}
          />
          <img
            src={logoSrc}
            alt="An-Nahda"
            className="w-4 h-4 object-contain rounded-full"
          />
        </span>
        <span className="text-xs font-semibold">
          {lang === 'bn' ? messageBn || 'লোড হচ্ছে...' : messageEn || 'Loading...'}
        </span>
      </span>
    );
  }

  const renderEmblem = (size: 'lg' | 'md') => {
    const outer = size === 'lg' ? 'w-24 h-24 sm:w-28 sm:h-28' : 'w-20 h-20';
    const inner = size === 'lg' ? 'w-16 h-16 sm:w-[74px] sm:h-[74px]' : 'w-14 h-14';
    const imgSize = size === 'lg' ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-10 h-10';

    return (
      <div className={`relative ${outer} flex items-center justify-center shrink-0`}>
        {/* Soft solar radial glow behind the emblem */}
        <span
          className="absolute -inset-3 rounded-full blur-xl opacity-75 pointer-events-none"
          style={{ background: solar.clock.auraGradient }}
          aria-hidden="true"
        />

        {/* Pulse rings */}
        <span
          className="absolute inset-0 rounded-full loader-pulse-ring"
          style={{ borderColor: solar.clock.progressColor }}
          aria-hidden="true"
        />
        <span
          className="absolute inset-0 rounded-full loader-pulse-ring loader-pulse-ring-delay"
          style={{ borderColor: solar.clock.secondHand }}
          aria-hidden="true"
        />

        {/* Rotating gradient arc ring */}
        <span
          className="absolute inset-1 rounded-full animate-crest-orbit"
          style={{
            background: `conic-gradient(from 0deg, transparent 0deg, ${solar.clock.progressColor} 115deg, ${solar.clock.secondHand} 215deg, transparent 320deg)`,
            WebkitMask:
              'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px))',
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px))',
          }}
          aria-hidden="true"
        />

        {/* Orbiting luminous dot */}
        <span
          className="absolute inset-0 loader-orbit-spin"
          aria-hidden="true"
        >
          <span
            className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full shadow-md"
            style={{
              backgroundColor: solar.clock.progressColor,
              boxShadow: `0 0 10px ${solar.clock.progressColor}`,
            }}
          />
        </span>

        {/* Official Madrasa logo plate */}
        <div
          className={`relative ${inner} rounded-2xl flex items-center justify-center p-2 border shadow-md`}
          style={{
            backgroundColor: isDark ? 'rgba(15, 32, 50, 0.92)' : '#FFFFFF',
            borderColor: solar.clock.dialStroke,
          }}
        >
          <img
            src={logoSrc}
            alt="An-Nahda Global Model Madrasa"
            className={`${imgSize} object-contain`}
          />
        </div>
      </div>
    );
  };

  const renderDots = () => (
    <span className="inline-flex items-center gap-1.5" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-2 h-2 rounded-full loader-dot-bounce"
          style={{
            animationDelay: `${i * 0.16}s`,
            backgroundColor:
              i === 0
                ? solar.clock.dialStroke
                : i === 1
                  ? solar.clock.secondHand
                  : solar.clock.progressColor,
          }}
        />
      ))}
    </span>
  );

  const renderLiquidBar = () => (
    <div
      className="relative w-full max-w-[240px] h-1.5 rounded-full overflow-hidden"
      style={{
        backgroundColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(9,44,68,0.1)',
      }}
      aria-hidden="true"
    >
      <div
        className="absolute inset-y-0 left-0 w-1/2 rounded-full animate-crest-sweep"
        style={{
          background: `linear-gradient(90deg, ${solar.clock.dialFill}, ${solar.clock.secondHand}, ${solar.clock.progressColor})`,
        }}
      />
    </div>
  );

  if (variant === 'skeleton') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`space-y-4 animate-crest-fade-up ${className}`}
      >
        {/* Top branded loading hero banner */}
        <div
          className={`relative rounded-2xl border p-5 sm:p-6 overflow-hidden flex flex-col sm:flex-row items-center gap-5 ${
            isDark
              ? 'border-[#2B4863] bg-[#132638] text-white'
              : 'border-slate-200 bg-white text-[#092C44]'
          }`}
        >
          <div
            className="absolute top-0 inset-x-0 h-1"
            style={{
              background: `linear-gradient(90deg, #092C44 0%, ${solar.clock.secondHand} 52%, ${solar.clock.progressColor} 100%)`,
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none opacity-60"
            style={{ background: solar.ambientRadialCss }}
            aria-hidden="true"
          />

          <div className="relative z-10">{renderEmblem('md')}</div>

          <div className="relative z-10 flex-1 text-center sm:text-left space-y-2 min-w-0">
            <div className="inline-flex items-center gap-2 justify-center sm:justify-start">
              <span
                className={`text-xs font-bold tracking-wide ${
                  isDark ? 'text-[#F3D98B]' : 'text-[#136F46]'
                }`}
              >
                {lang === 'bn' ? 'বিসমিল্লাহির রাহমানির রাহিম' : 'Bismillahir Rahmanir Rahim'}
              </span>
              {renderDots()}
            </div>
            <h2
              className={`text-base sm:text-lg font-bold loader-text-shimmer ${
                isDark ? 'loader-text-shimmer-dark' : ''
              }`}
            >
              {title}
            </h2>
            <p className={`text-xs sm:text-sm ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {sub}
            </p>
            <div className="flex justify-center sm:justify-start pt-1">
              {renderLiquidBar()}
            </div>
          </div>
        </div>

        {/* Skeleton shimmer KPI grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className={`h-28 rounded-2xl border p-4 flex flex-col justify-between overflow-hidden relative ${
                isDark ? 'bg-[#152A3D] border-[#26415B]' : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="h-3 w-20 rounded-full loader-shimmer-block" />
                <img
                  src={logoSrc}
                  alt=""
                  aria-hidden="true"
                  className="w-6 h-6 object-contain opacity-20"
                />
              </div>
              <div className="space-y-2">
                <div className="h-6 w-16 rounded-lg loader-shimmer-block" />
                <div className="h-2.5 w-28 rounded-full loader-shimmer-block" />
              </div>
            </div>
          ))}
        </div>

        {/* Skeleton shimmer content panel */}
        <div
          className={`h-52 rounded-2xl border p-5 flex flex-col justify-between overflow-hidden relative ${
            isDark ? 'bg-[#152A3D] border-[#26415B]' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl loader-shimmer-block shrink-0" />
            <div className="space-y-1.5 flex-1">
              <div className="h-3.5 w-44 rounded-full loader-shimmer-block" />
              <div className="h-2.5 w-64 max-w-full rounded-full loader-shimmer-block" />
            </div>
          </div>
          <div className="space-y-2.5 mt-4">
            <div className="h-10 w-full rounded-xl loader-shimmer-block" />
            <div className="h-10 w-full rounded-xl loader-shimmer-block" />
            <div className="h-10 w-3/4 rounded-xl loader-shimmer-block" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`${
        variant === 'splash'
          ? 'min-h-[60dvh] flex items-center justify-center p-4'
          : 'py-8 px-4 flex items-center justify-center'
      } ${className}`}
    >
      <div
        className={`relative w-full max-w-sm rounded-3xl border p-7 text-center overflow-hidden shadow-lg animate-crest-fade-up ${
          isDark
            ? 'bg-[#132638] border-[#2B4863] text-white'
            : 'bg-white border-slate-200 text-[#092C44]'
        }`}
      >
        <div
          className="absolute top-0 inset-x-0 h-1"
          style={{
            background: `linear-gradient(90deg, #092C44 0%, ${solar.clock.secondHand} 50%, ${solar.clock.progressColor} 100%)`,
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none opacity-65"
          style={{ background: solar.ambientRadialCss }}
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col items-center">
          {renderEmblem(variant === 'splash' ? 'lg' : 'md')}

          <p
            className={`mt-5 text-xs font-bold tracking-wide ${
              isDark ? 'text-[#F3D98B]' : 'text-[#136F46]'
            }`}
          >
            {lang === 'bn' ? 'বিসমিল্লাহির রাহমানির রাহিম' : 'Bismillahir Rahmanir Rahim'}
          </p>

          <h2
            className={`mt-1 text-base sm:text-lg font-bold loader-text-shimmer ${
              isDark ? 'loader-text-shimmer-dark' : ''
            }`}
          >
            {title}
          </h2>

          <p
            className={`mt-1 text-xs leading-relaxed ${
              isDark ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            {sub}
          </p>

          <div className="mt-4 flex flex-col items-center gap-3 w-full">
            {renderLiquidBar()}
            {renderDots()}
          </div>
        </div>
      </div>
    </div>
  );
}
