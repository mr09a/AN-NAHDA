import type { BackdropIntensityMode, SolarAmbience } from '../lib/solarTheme';

interface MadrasaBackdropProps {
  solar: SolarAmbience;
  mode: BackdropIntensityMode;
}

/**
 * Subtle, print-safe atmospheric Madrasa background layer synchronized to all
 * 24 hourly solar palettes:
 * 1) 24-hour radial light glow
 * 2) Repeating 8-point Islamic geometric star lattice
 * 3) Delicate top-corner arabesque arch filigree
 * 4) Serene bottom horizon mosque dome, arch & minaret silhouette
 */
export function MadrasaBackdrop({ solar, mode }: MadrasaBackdropProps) {
  const isDark = solar.isTwilightOrNight;

  // Compute balanced opacity per mode & time of day so text stays razor-sharp
  const getLayerOpacity = (): { pattern: number; corner: number; skyline: number } => {
    if (mode === 'off') {
      return { pattern: 0, corner: 0, skyline: 0 };
    }
    if (mode === 'subtle') {
      return isDark
        ? { pattern: 0.055, corner: 0.14, skyline: 0.11 }
        : { pattern: 0.032, corner: 0.08, skyline: 0.055 };
    }
    if (mode === 'vivid') {
      return isDark
        ? { pattern: 0.14, corner: 0.3, skyline: 0.28 }
        : { pattern: 0.085, corner: 0.18, skyline: 0.14 };
    }
    // Default 'auto': gentler in daylight, quietly luminous at dawn/dusk/night
    return isDark
      ? { pattern: 0.095, corner: 0.22, skyline: 0.19 }
      : { pattern: 0.052, corner: 0.12, skyline: 0.085 };
  };

  const opacity = getLayerOpacity();

  // Harmonize stroke/fill tones with the current hour's sky temperature
  const strokeColor =
    solar.phase === 'dawn' || solar.phase === 'dusk'
      ? '#E5B769'
      : solar.phase === 'night'
        ? '#9CC5E8'
        : solar.phase === 'afternoon'
          ? '#9A6B22'
          : '#136F46';

  const skylineColor =
    solar.phase === 'dawn'
      ? '#5B3A29'
      : solar.phase === 'dusk'
        ? '#3E223A'
        : solar.phase === 'night'
          ? '#0E243B'
          : solar.phase === 'afternoon'
            ? '#8A5E22'
            : '#092C44';

  const skylineHighlight =
    solar.phase === 'dawn' || solar.phase === 'dusk'
      ? '#F3C87B'
      : solar.phase === 'night'
        ? '#7DD3FC'
        : '#C59B38';

  return (
    <div
      className={`madrasa-backdrop gpu-backdrop-layer no-print pointer-events-none fixed inset-0 overflow-hidden transition-opacity duration-700 solar-glow-${solar.phase} solar-glow-hour-${solar.hour}`}
      aria-hidden="true"
    >
      {mode !== 'off' && (
        <>
          {/* Layer 1: Repeating 8-point Islamic geometric star lattice */}
          <svg
            className="absolute inset-0 w-full h-full transition-opacity duration-700"
            style={{ opacity: opacity.pattern }}
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <pattern
                id="madrasa-islamic-tile"
                width="96"
                height="96"
                patternUnits="userSpaceOnUse"
              >
                {/* Outer square rotated 0° */}
                <rect
                  x="24"
                  y="24"
                  width="48"
                  height="48"
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="0.9"
                />
                {/* Inner square rotated 45° forming 8-point Rub el Hizb star */}
                <rect
                  x="24"
                  y="24"
                  width="48"
                  height="48"
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="0.9"
                  transform="rotate(45 48 48)"
                />
                {/* Center small octagon rosette */}
                <circle
                  cx="48"
                  cy="48"
                  r="10"
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="0.7"
                />
                <circle cx="48" cy="48" r="2.2" fill={strokeColor} />
                {/* Connecting lattice diamonds to neighbor tiles */}
                <path
                  d="M48 0 L56 14 L48 24 L40 14 Z M48 72 L56 82 L48 96 L40 82 Z M0 48 L14 40 L24 48 L14 56 Z M72 48 L82 40 L96 48 L82 56 Z"
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="0.65"
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#madrasa-islamic-tile)" />
          </svg>

          {/* Layer 2: Delicate symmetrical top-corner arabesque arch filigree */}
          <svg
            className="hidden sm:block absolute top-0 right-0 w-72 h-72 transition-opacity duration-700"
            style={{ opacity: opacity.corner }}
            viewBox="0 0 240 240"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M240 0 C180 12 138 54 128 112 C110 72 72 40 24 30"
              stroke={strokeColor}
              strokeWidth="1"
            />
            <path
              d="M240 22 C188 32 152 68 144 120 M240 44 C198 54 170 84 162 128"
              stroke={strokeColor}
              strokeWidth="0.7"
            />
            <path
              d="M178 44 Q190 56 178 68 Q166 56 178 44 Z"
              stroke={skylineHighlight}
              strokeWidth="0.9"
            />
            <circle cx="178" cy="56" r="2.2" fill={skylineHighlight} />
            <path
              d="M208 82 Q216 90 208 98 Q200 90 208 82 Z"
              stroke={strokeColor}
              strokeWidth="0.8"
            />
          </svg>

          <svg
            className="hidden lg:block absolute top-0 left-64 w-64 h-64 transition-opacity duration-700 -scale-x-100"
            style={{ opacity: opacity.corner * 0.85 }}
            viewBox="0 0 240 240"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M240 0 C180 12 138 54 128 112 C110 72 72 40 24 30"
              stroke={strokeColor}
              strokeWidth="1"
            />
            <path
              d="M240 22 C188 32 152 68 144 120"
              stroke={strokeColor}
              strokeWidth="0.7"
            />
            <path
              d="M178 44 Q190 56 178 68 Q166 56 178 44 Z"
              stroke={skylineHighlight}
              strokeWidth="0.9"
            />
          </svg>

          {/* Layer 3: Subtle bottom horizon mosque dome, arches & minarets silhouette */}
          <svg
            className="absolute inset-x-0 bottom-0 w-full h-36 sm:h-48 lg:h-56 transition-opacity duration-700"
            style={{ opacity: opacity.skyline }}
            viewBox="0 0 1440 220"
            preserveAspectRatio="xMidYMax slice"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Horizon soft rim highlight */}
            <path
              d="M0 198 L240 198 L240 156 Q270 112 300 156 L300 198 L540 198 L540 148 Q585 104 630 148 L630 198 L650 198 C650 118 690 74 720 62 C750 74 790 118 790 198 L810 198 L810 148 Q855 104 900 148 L900 198 L1140 198 L1140 156 Q1170 112 1200 156 L1200 198 L1440 198"
              fill="none"
              stroke={skylineHighlight}
              strokeWidth="1.2"
              opacity="0.55"
            />

            {/* Main mosque silhouette */}
            <path
              d="M0 220 L0 198 L205 198 L205 104 L212 88 L219 104 L219 198 L240 198 L240 160 Q270 118 300 160 L300 198 L390 198 Q420 152 450 198 L508 198 L508 74 L515 50 L522 74 L522 198 L542 198 L542 150 Q586 106 630 150 L630 198 L650 198 C650 120 690 76 720 64 C750 76 790 120 790 198 L810 198 L810 150 Q854 106 898 150 L898 198 L918 198 L918 74 L925 50 L932 74 L932 198 L990 198 Q1020 152 1050 198 L1140 198 L1140 160 Q1170 118 1200 160 L1200 198 L1221 198 L1221 104 L1228 88 L1235 104 L1235 198 L1440 198 L1440 220 Z"
              fill={skylineColor}
            />

            {/* Delicate finials / crescents atop central dome & twin minarets */}
            <g stroke={skylineHighlight} strokeWidth="1.2" fill="none" opacity="0.85">
              <line x1="720" y1="42" x2="720" y2="64" />
              <path d="M723 36 A6 6 0 1 0 723 47 A4.5 4.5 0 1 1 723 36 Z" fill={skylineHighlight} stroke="none" />
              <line x1="515" y1="36" x2="515" y2="50" />
              <circle cx="515" cy="34" r="2.2" fill={skylineHighlight} stroke="none" />
              <line x1="925" y1="36" x2="925" y2="50" />
              <circle cx="925" cy="34" r="2.2" fill={skylineHighlight} stroke="none" />
            </g>

            {/* Pointed arched windows carved softly along base */}
            <g fill={skylineHighlight} opacity="0.22">
              {[684, 708, 732, 756].map((cx) => (
                <path
                  key={cx}
                  d={`M${cx - 6} 198 L${cx - 6} 174 Q${cx} 162 ${cx + 6} 174 L${cx + 6} 198 Z`}
                />
              ))}
              {[566, 586, 606, 834, 854, 874].map((cx) => (
                <path
                  key={cx}
                  d={`M${cx - 5} 198 L${cx - 5} 180 Q${cx} 170 ${cx + 5} 180 L${cx + 5} 198 Z`}
                />
              ))}
            </g>
          </svg>
        </>
      )}
    </div>
  );
}
