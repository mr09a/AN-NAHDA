// Universal Print + Mobile WebView / APK Printable HTML & PDF Export Helper
import type { LangMode } from '../types/madrasa';
import { getAssetUrl, isNativeAndroidApp } from './appVersion';
import { todayLocalDateKey } from './calendar';
import { escapeHtml, sanitizeStylesheetUrl, stripUnsafeDomNodes } from './security';

export interface SmartPrintOptions {
  /** HTMLElement to capture for targeted printing or standalone printable export */
  targetElement?: HTMLElement | null;
  /** Document title shown in print/save header and downloaded filename */
  title: string;
  lang: LangMode;
  onNotify?: (msg: string) => void;
  /** Force standalone printable HTML export directly (instead of attempting window.print first) */
  forceDownloadHtml?: boolean;
}

export interface StandaloneHtmlOptions {
  includeToolbar?: boolean;
  autoPrint?: boolean;
}

let cachedMadrasaLogoDataUrl: string | null = null;
let logoPreloadStarted = false;

function imageElementToDataUrl(img: HTMLImageElement): string | null {
  try {
    if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
      return null;
    }
    // Embed up to 768px so centered watermarks stay razor-sharp in downloads & print
    const scale = Math.min(1, 768 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function warmPrintableLogo(): void {
  if (typeof window === 'undefined' || cachedMadrasaLogoDataUrl || logoPreloadStarted) {
    return;
  }
  logoPreloadStarted = true;

  const existingLogo = document.querySelector<HTMLImageElement>('img[src*="madrasa-logo"]');
  if (existingLogo) {
    const encoded = imageElementToDataUrl(existingLogo);
    if (encoded) {
      cachedMadrasaLogoDataUrl = encoded;
      return;
    }
  }

  const probe = new Image();
  probe.crossOrigin = 'anonymous';
  probe.onload = () => {
    const encoded = imageElementToDataUrl(probe);
    if (encoded) cachedMadrasaLogoDataUrl = encoded;
  };
  probe.src = getAssetUrl('assets/madrasa-logo.png');
}

function resolvePrintableLogoSrc(): string {
  if (cachedMadrasaLogoDataUrl) return cachedMadrasaLogoDataUrl;

  const domLogo = document.querySelector<HTMLImageElement>('img[src*="madrasa-logo"]');
  if (domLogo) {
    const encoded = imageElementToDataUrl(domLogo);
    if (encoded) {
      cachedMadrasaLogoDataUrl = encoded;
      return encoded;
    }
  }

  try {
    return new URL(getAssetUrl('assets/madrasa-logo.png'), window.location.href).href;
  } catch {
    return getAssetUrl('assets/madrasa-logo.png');
  }
}

function inlinePrintableImages(sourceEl: HTMLElement, cloneEl: HTMLElement): boolean {
  const sourceImgs = Array.from(sourceEl.querySelectorAll<HTMLImageElement>('img'));
  const cloneImgs = Array.from(cloneEl.querySelectorAll<HTMLImageElement>('img'));
  let hasLogoImg = false;

  cloneImgs.forEach((cloneImg, idx) => {
    const rawSrc = cloneImg.getAttribute('src') || '';
    const isLogo = /madrasa-logo/i.test(rawSrc);
    if (isLogo) hasLogoImg = true;

    const liveImg = sourceImgs[idx];
    const encoded =
      (liveImg ? imageElementToDataUrl(liveImg) : null) ||
      (isLogo ? resolvePrintableLogoSrc() : null);

    if (encoded) {
      cloneImg.setAttribute('src', encoded);
    } else if (rawSrc && !rawSrc.startsWith('data:')) {
      try {
        cloneImg.setAttribute('src', new URL(rawSrc, window.location.href).href);
      } catch {
        // leave src as-is
      }
    }

    cloneImg.removeAttribute('loading');
    const isWatermark = cloneImg.classList.contains('marksheet-watermark');
    cloneImg.style.display = isWatermark
      ? 'block'
      : cloneImg.style.display || 'inline-block';
    cloneImg.style.visibility = 'visible';
    cloneImg.style.opacity = isWatermark ? '0.22' : '1';
    if (isWatermark) {
      cloneImg.style.mixBlendMode = 'normal';
      cloneImg.style.filter = 'none';
    }
  });

  return hasLogoImg || cloneImgs.length > 0;
}

function hydrateDomPrintLogos(scope?: HTMLElement | null): void {
  const logoSrc = resolvePrintableLogoSrc();
  if (!logoSrc) return;
  const root = scope || document;
  root.querySelectorAll<HTMLImageElement>('img[src*="madrasa-logo"]').forEach((img) => {
    if (!img.complete || img.naturalWidth === 0 || logoSrc.startsWith('data:')) {
      if (img.src !== logoSrc && logoSrc.startsWith('data:')) {
        img.src = logoSrc;
      }
    }
    img.loading = 'eager';
  });
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'complete') {
    warmPrintableLogo();
  } else {
    window.addEventListener('load', warmPrintableLogo, { once: true });
  }
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'annahda_document'
  );
}

function stripScrollAndModalConstraints(el: HTMLElement): void {
  const nodes = [el, ...Array.from(el.querySelectorAll<HTMLElement>('*'))];
  for (const node of nodes) {
    if (typeof node.className === 'string' && node.className.length > 0) {
      const cleaned = node.className
        .split(/\s+/)
        .filter(
          (cls) =>
            cls &&
            cls !== 'animate-modal-pop' &&
            cls !== 'crest-tab-enter' &&
            cls !== 'crest-sheet-enter' &&
            cls !== 'overflow-hidden' &&
            cls !== 'overflow-y-auto' &&
            !/^max-h-\[/.test(cls)
        )
        .join(' ');
      node.className = cleaned;
    }
  }
}

export function buildStandalonePrintableHtml(
  sourceEl: HTMLElement,
  title: string,
  options: StandaloneHtmlOptions = {}
): string {
  const { includeToolbar = true, autoPrint = false } = options;
  const clone = sourceEl.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.no-print').forEach((el) => el.remove());
  stripUnsafeDomNodes(clone);
  stripScrollAndModalConstraints(clone);
  const hasAnyImage = inlinePrintableImages(sourceEl, clone);
  const fallbackLogoSrc = !hasAnyImage ? resolvePrintableLogoSrc() : '';

  // Collect inline styles, accessible CSSOM rules (for Tailwind v4 external chunks), & verified linked stylesheets
  const styleTags = Array.from(
    document.querySelectorAll('style, link[rel="stylesheet"]')
  )
    .map((node) => {
      if (node.tagName === 'LINK') {
        const link = node as HTMLLinkElement;
        const safeHref = sanitizeStylesheetUrl(link.href || '');
        let inlinedRules = '';
        try {
          const sheet = link.sheet;
          if (sheet && sheet.cssRules) {
            inlinedRules = Array.from(sheet.cssRules)
              .map((rule) => rule.cssText)
              .join('\n')
              .replace(/<\/style/gi, '<\\/style');
          }
        } catch {
          // Cross-origin stylesheet (e.g. Google Fonts); keep safe <link> tag fallback
        }
        const linkTag = safeHref ? `<link rel="stylesheet" href="${escapeHtml(safeHref)}" />` : '';
        return inlinedRules ? `<style>${inlinedRules}</style>` : linkTag;
      }
      const cssText = (node.textContent || '').replace(/<\/style/gi, '<\\/style');
      return `<style>${cssText}</style>`;
    })
    .filter(Boolean)
    .join('\n');

  const safeTitle = escapeHtml(title.slice(0, 140));
  const fallbackLetterhead = fallbackLogoSrc
    ? `<div class="ah-fallback-letterhead">
         <img src="${escapeHtml(fallbackLogoSrc)}" alt="An-Nahda Global Model Madrasa" />
         <div>
           <strong>আন-নাহদা গ্লোবাল মডেল মাদ্রাসা</strong>
           <span>${safeTitle}</span>
         </div>
       </div>`
    : '';

  const toolbarHtml = includeToolbar
    ? `<div class="ah-export-toolbar no-print">
         <div>
           <strong>${safeTitle}</strong>
           <span class="ah-export-sub">সরাসরি প্রিন্ট বা PDF সেভ করতে ডানের বাটনে চাপুন</span>
         </div>
         <button class="ah-export-btn" type="button" onclick="window.print()">প্রিন্ট / PDF সেভ করুন</button>
       </div>`
    : '';

  const autoPrintScript = autoPrint
    ? `<script>
         window.addEventListener('load', function () {
           setTimeout(function () {
             try { window.print(); } catch (e) {}
           }, 250);
         });
       </script>`
    : '';

  return `<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&family=Noto+Serif+Bengali:wght@400;600;700&display=swap" rel="stylesheet" />
  ${styleTags}
  <style>
    /* A4 portrait, full page. Explicit 210x297mm so Android Chrome
       cannot pick landscape and shrink the sheet into white space. */
    @page {
      size: 210mm 297mm;
      margin: 8mm;
    }
    html, body {
      background: #f1f5f9 !important;
      color: #0f172a !important;
      font-family: "Hind Siliguri", system-ui, sans-serif;
      margin: 0;
      padding: 14px;
      height: auto !important;
      overflow: visible !important;
    }
    .marksheet-sheet,
    .marksheet-sheet * {
      font-family: "Times New Roman", Times, "Noto Serif Bengali", "Hind Siliguri", Georgia, serif !important;
    }
    .marksheet-sheet .marksheet-watermark {
      filter: grayscale(100%) !important;
      opacity: 0.4 !important;
      mix-blend-mode: multiply !important;
    }
    .ah-export-toolbar {
      max-width: 920px;
      margin: 0 auto 14px auto;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background: #092C44;
      color: #ffffff;
      padding: 10px 16px;
      border-radius: 12px;
      font-size: 13px;
    }
    .ah-export-sub {
      display: block;
      font-size: 11px;
      color: #cbd5e1;
      margin-top: 2px;
    }
    .ah-export-btn {
      background: #E5A913;
      color: #092C44;
      border: none;
      border-radius: 8px;
      padding: 8px 16px;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
    }
    .ah-sheet-wrap {
      max-width: 920px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 12px;
      overflow: visible !important;
      border: 1px solid #cbd5e1;
      padding: 10px;
    }
    .ah-sheet-wrap .print-modal-sheet,
    .ah-sheet-wrap .print-clean-container {
      display: block !important;
      max-width: 100% !important;
      width: 100% !important;
      max-height: none !important;
      height: auto !important;
      overflow: visible !important;
      border: none !important;
      box-shadow: none !important;
      margin: 0 !important;
    }
    .ah-sheet-wrap .overflow-x-auto,
    .ah-sheet-wrap .overflow-y-auto {
      overflow: visible !important;
      max-height: none !important;
      height: auto !important;
    }
    .ah-fallback-letterhead {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 20px;
      border-bottom: 2px solid #092C44;
      background: #f8fafc;
    }
    .ah-fallback-letterhead img {
      width: 44px;
      height: 44px;
      object-fit: contain;
    }
    .ah-fallback-letterhead strong {
      display: block;
      font-size: 16px;
      color: #092C44;
    }
    .ah-fallback-letterhead span {
      display: block;
      font-size: 12px;
      color: #136F46;
      font-weight: 600;
    }
    .print-only {
      display: block !important;
    }
    .print-only.flex {
      display: flex !important;
    }
    .break-inside-avoid,
    .print-sheet-page {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .break-after-page,
    .print-sheet-page:not(:last-child) {
      break-after: page;
      page-break-after: always;
    }
    @media print {
      html, body {
        background: #ffffff !important;
        padding: 0 !important;
      }
      .ah-export-toolbar,
      .no-print {
        display: none !important;
      }
      .ah-sheet-wrap {
        border: none !important;
        border-radius: 0 !important;
        max-width: 100% !important;
        width: 100% !important;
        padding: 0 !important;
      }
      * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .print-sheet-page {
        width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
      }
      .marksheet-sheet {
        break-inside: avoid;
        page-break-inside: avoid;
        position: relative !important;
        width: 100% !important;
        max-width: none !important;
        height: 280mm;
        box-sizing: border-box;
        margin: 0 !important;
        display: flex !important;
        flex-direction: column;
        padding: 6px !important;
        border-radius: 2px !important;
        overflow: hidden;
      }
      .marksheet-sheet .marksheet-inner-frame {
        flex: 1 1 auto !important;
        display: flex !important;
        flex-direction: column !important;
        padding: 10px 14px !important;
        box-sizing: border-box;
      }
      .marksheet-sheet > * + *,
      .marksheet-sheet .marksheet-inner-frame > * + * {
        margin-top: 6px !important;
      }
      .marksheet-sheet .marksheet-body-zone {
        position: relative !important;
      }
      .marksheet-sheet .marksheet-watermark-layer {
        position: absolute !important;
        inset: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        pointer-events: none !important;
        z-index: 0 !important;
      }
      .marksheet-sheet .marksheet-watermark {
        position: static !important;
        transform: none !important;
        translate: none !important;
        display: block !important;
        visibility: visible !important;
        width: 62% !important;
        max-width: 460px !important;
        max-height: 98% !important;
        height: auto !important;
        aspect-ratio: 1 / 1 !important;
        object-fit: contain !important;
        margin: 0 !important;
        mix-blend-mode: normal !important;
        filter: none !important;
        opacity: 0.22 !important;
        z-index: 0 !important;
        pointer-events: none !important;
      }
      .marksheet-sheet .marksheet-inner-frame > *:last-child {
        margin-top: auto !important;
        padding-top: 18px !important;
      }
      .marksheet-sheet img:not(.marksheet-watermark):not(.marksheet-footer-qr):not(.marksheet-header-logo):not(.marksheet-header-qr) {
        width: 52px !important;
        height: 52px !important;
      }
      .marksheet-sheet .marksheet-header-row {
        display: flex !important;
        flex-wrap: nowrap !important;
        align-items: flex-start !important;
        justify-content: space-between !important;
        gap: 10px !important;
      }
      .marksheet-sheet .marksheet-header-left {
        min-width: 96px !important;
        display: flex !important;
        justify-content: center !important;
      }
      .marksheet-sheet .marksheet-header-right {
        min-width: 96px !important;
      }
      .marksheet-sheet .marksheet-header-logo {
        width: 82px !important;
        height: 82px !important;
      }
      .marksheet-sheet .marksheet-header-qr {
        width: 60px !important;
        height: 60px !important;
      }
      .marksheet-sheet .marksheet-footer-qr {
        width: 48px !important;
        height: 48px !important;
      }
      .marksheet-sheet h2 {
        font-size: 18px !important;
        line-height: 1.18 !important;
      }
      .marksheet-sheet .marksheet-info-row {
        display: grid !important;
        grid-template-columns: 1fr auto !important;
        gap: 12px !important;
        align-items: start !important;
        padding: 2px 0 !important;
      }
      .marksheet-sheet .marksheet-student-grid {
        display: grid !important;
        grid-template-columns: 1fr 1fr !important;
        gap: 4px 14px !important;
        font-size: 10.5px !important;
        line-height: 1.28 !important;
        padding: 6px 10px !important;
      }
      .marksheet-sheet .marksheet-summary-grid {
        display: grid !important;
        grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
        gap: 0 !important;
        padding: 0 !important;
        font-size: 10.5px !important;
      }
      .marksheet-sheet table.marksheet-grading-table {
        width: auto !important;
        font-size: 7.5px !important;
      }
      .marksheet-sheet table.marksheet-grading-table th,
      .marksheet-sheet table.marksheet-grading-table td {
        padding: 1px 4px !important;
        line-height: 1.12 !important;
        white-space: nowrap !important;
      }
      .marksheet-sheet .marksheet-bottom-boxes {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 10px !important;
        font-size: 9.5px !important;
      }
      .marksheet-sheet .marksheet-bottom-boxes th,
      .marksheet-sheet .marksheet-bottom-boxes td {
        padding: 2px 6px !important;
        line-height: 1.2 !important;
      }
      .marksheet-sheet .rounded-lg {
        padding: 7px 10px !important;
      }
      .marksheet-sheet .marksheet-print-optional {
        display: none !important;
      }
      .marksheet-sheet table:not(.marksheet-grading-table) {
        width: 100% !important;
        font-size: 11px !important;
      }
      .marksheet-sheet th,
      .marksheet-sheet td {
        padding: 3px 6px !important;
        line-height: 1.25 !important;
        overflow-wrap: break-word;
      }
      .marksheet-sheet[data-high-subject-count="true"] {
        padding: 6px !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] .marksheet-inner-frame {
        padding: 12px 14px !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] > * + *,
      .marksheet-sheet[data-high-subject-count="true"] .marksheet-inner-frame > * + * {
        margin-top: 8px !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] .marksheet-watermark-layer {
        margin: 0 !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] .marksheet-header-logo {
        width: 76px !important;
        height: 76px !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] .marksheet-header-qr {
        width: 58px !important;
        height: 58px !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] .marksheet-footer-qr {
        width: 40px !important;
        height: 40px !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] h2 {
        font-size: 18px !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] .marksheet-student-grid {
        font-size: 11px !important;
        line-height: 1.32 !important;
        padding: 7px 10px !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] table:not(.marksheet-grading-table) {
        font-size: 10.5px !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] .marksheet-subject-en {
        font-size: 9.5px !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] th,
      .marksheet-sheet[data-high-subject-count="true"] td {
        padding: 4.5px 6px !important;
        line-height: 1.24 !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] table.marksheet-grading-table {
        width: auto !important;
        font-size: 7.5px !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] table.marksheet-grading-table th,
      .marksheet-sheet[data-high-subject-count="true"] table.marksheet-grading-table td {
        padding: 1.5px 4px !important;
        line-height: 1.12 !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] .marksheet-bottom-boxes th,
      .marksheet-sheet[data-high-subject-count="true"] .marksheet-bottom-boxes td {
        padding: 2px 5px !important;
        font-size: 9.5px !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] .marksheet-summary-grid > div {
        padding: 9px 8px !important;
      }
      .marksheet-sheet[data-high-subject-count="true"] .marksheet-inner-frame > *:last-child,
      .marksheet-sheet[data-high-subject-count="true"] .marksheet-signature-footer {
        margin-top: auto !important;
        padding-top: 24px !important;
        padding-bottom: 10px !important;
      }
      img:not(.marksheet-watermark) {
        display: inline-block !important;
        visibility: visible !important;
        opacity: 1 !important;
      }
    }
  </style>
</head>
<body>
  ${toolbarHtml}
  <div class="ah-sheet-wrap">
    ${fallbackLetterhead}
    ${clone.outerHTML}
  </div>
  ${autoPrintScript}
</body>
</html>`;
}

function resolvePrintableTarget(sourceEl?: HTMLElement | null): HTMLElement | null {
  return (
    sourceEl ||
    (document.querySelector('[data-print-active="true"]') as HTMLElement | null) ||
    (document.querySelector('.print-modal-sheet') as HTMLElement | null) ||
    (document.querySelector('.print-clean-container') as HTMLElement | null) ||
    (document.querySelector('main') as HTMLElement | null)
  );
}

function triggerAnchorDownload(href: string, filename: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export interface DownloadTextFileOptions {
  content: string;
  filename: string;
  mimeType: string;
  lang: LangMode;
  onNotify?: (msg: string) => void;
  prependUtf8Bom?: boolean;
  successMessageBn?: string;
  successMessageEn?: string;
  /** Optional fallback title if running on an older APK without saveDocument */
  printFallbackTitle?: string;
  /** Element to mark as active print target before calling print fallback */
  printFallbackTarget?: HTMLElement | null;
}


/**
 * Share/save a generated file through the OS share sheet. This is the
 * fallback that keeps Print/PDF/Download buttons responsive inside an
 * Android WebView/Capacitor shell that has no native save/print bridge:
 * blob: downloads and window.print() are silent no-ops there.
 * Returns true when the share sheet was actually started.
 */
function tryShareTextFile(input: {
  blob: Blob;
  filename: string;
  mimeType: string;
  title: string;
  lang: LangMode;
  onNotify?: (msg: string) => void;
  onShareFailed: () => void;
}): boolean {
  const { blob, filename, mimeType, title, lang, onNotify, onShareFailed } = input;
  try {
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
      share?: (data: ShareData) => Promise<void>;
    };
    if (typeof File === 'undefined' || typeof nav.share !== 'function') return false;
    const file = new File([blob], filename, { type: `${mimeType};charset=utf-8` });
    if (typeof nav.canShare === 'function' && !nav.canShare({ files: [file] })) {
      return false;
    }
    void nav
      .share({ title, files: [file] })
      .then(() => {
        onNotify?.(
          lang === 'bn'
            ? 'ডকুমেন্ট শেয়ার / সেভ অপশন খোলা হয়েছে — সেখান থেকে ফাইল সেভ বা প্রিন্ট করুন'
            : 'Document share/save opened — save or print the file from there'
        );
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        onShareFailed();
      });
    return true;
  } catch {
    return false;
  }
}

/** Native print bridge attempt; onFailed runs when it is missing/rejects. */
function tryNativePrintFallback(input: {
  title: string;
  target?: HTMLElement | null;
  lang: LangMode;
  onNotify?: (msg: string) => void;
  onFailed: () => void;
}): boolean {
  const nativePrint = resolveNativePrint();
  if (!nativePrint) return false;
  try {
    markActivePrintTarget(input.target);
    const result = nativePrint(input.title);
    if (result && typeof result.catch === 'function') {
      result.catch(() => input.onFailed());
    }
    input.onNotify?.(
      input.lang === 'bn'
        ? "প্রিন্ট পর্দা খোলা হয়েছে — 'Save as PDF' বেছে সেভ করুন"
        : "Print dialog opened — choose 'Save as PDF' to save"
    );
    return true;
  } catch {
    input.onFailed();
    return true;
  }
}

export function downloadTextFile(options: DownloadTextFileOptions): boolean {
  const {
    content,
    filename,
    mimeType,
    lang,
    onNotify,
    prependUtf8Bom = true,
    successMessageBn,
    successMessageEn,
    printFallbackTitle,
    printFallbackTarget,
  } = options;

  try {
    const payload = prependUtf8Bom && !content.startsWith('\uFEFF') ? `\uFEFF${content}` : content;

    // 1. Native Android Capacitor bridge (saves cleanly into Downloads/An-Nahda/)
    const nativeSave = resolveNativeSaveDocument();
    if (nativeSave) {
      void Promise.resolve(
        nativeSave({
          filename,
          content: payload,
          mimeType,
        })
      )
        .then((res) => {
          const savedName = res?.filename || filename;
          const folder = res?.folder || 'Downloads/An-Nahda';
          onNotify?.(
            lang === 'bn'
              ? `ফাইল সেভ হয়েছে (${folder}): ${savedName}`
              : `Saved to ${folder}: ${savedName}`
          );
        })
        .catch((err: unknown) => {
          const errCode =
            err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
          if (errCode === 'save/cancelled') {
            return;
          }
          // Never leave the tap unanswered: share the file, then native
          // print, then a clear message.
          const blob = new Blob([payload], { type: `${mimeType};charset=utf-8` });
          const notifyFailed = () =>
            onNotify?.(
              lang === 'bn'
                ? 'ফাইল সেভ করা যায়নি — নতুন APK আপডেট দিয়ে আবার চেষ্টা করুন'
                : 'Could not save the file — please update the APK and try again'
            );
          const shared = tryShareTextFile({
            blob,
            filename,
            mimeType,
            title: printFallbackTitle || filename,
            lang,
            onNotify,
            onShareFailed: () => {
              if (
                !printFallbackTitle ||
                !tryNativePrintFallback({
                  title: printFallbackTitle,
                  target: printFallbackTarget,
                  lang,
                  onNotify,
                  onFailed: notifyFailed,
                })
              ) {
                notifyFailed();
              }
            },
          });
          if (!shared) {
            if (
              !printFallbackTitle ||
              !tryNativePrintFallback({
                title: printFallbackTitle,
                target: printFallbackTarget,
                lang,
                onNotify,
                onFailed: notifyFailed,
              })
            ) {
              notifyFailed();
            }
          }
        });
      return true;
    }

    const blob = new Blob([payload], { type: `${mimeType};charset=utf-8` });

    // 2. Older Android WebView APK (before saveDocument plugin update):
    // Android WebView DownloadManager ignores blob: URLs silently, so never fake a blob download.
    if (isNativeAndroidApp()) {
      const notifyFailed = () =>
        onNotify?.(
          lang === 'bn'
            ? 'এই অ্যাপে সরাসরি ফাইল সেভের ব্যবস্থা নেই — নতুন APK আপডেট দিন, তাহলে প্রিন্ট / PDF ও ফাইল ডাউনলোড কাজ করবে'
            : 'This app version cannot save files directly — update the APK for Print / PDF and file download'
        );
      const printOrNotify = () => {
        if (
          !printFallbackTitle ||
          !tryNativePrintFallback({
            title: printFallbackTitle,
            target: printFallbackTarget,
            lang,
            onNotify,
            onFailed: notifyFailed,
          })
        ) {
          notifyFailed();
        }
      };
      // 1) OS share sheet with the standalone file, 2) native print,
      // 3) a clear message. The button always reacts.
      const shared = tryShareTextFile({
        blob,
        filename,
        mimeType,
        title: printFallbackTitle || filename,
        lang,
        onNotify,
        onShareFailed: printOrNotify,
      });
      if (shared) return true;
      printOrNotify();
      return true;
    }

    // 3. Standard Web Browser (Desktop & Mobile Chrome/Safari/Edge)
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const url = URL.createObjectURL(blob);
      triggerAnchorDownload(url, filename);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } else {
      const dataUrl = `data:${mimeType};charset=utf-8,${encodeURIComponent(payload)}`;
      triggerAnchorDownload(dataUrl, filename);
    }

    onNotify?.(
      lang === 'bn'
        ? successMessageBn || `ডাউনলোড হয়েছে: ${filename}`
        : successMessageEn || `Downloaded: ${filename}`
    );
    return true;
  } catch {
    onNotify?.(
      lang === 'bn'
        ? 'ডকুমেন্ট ফাইল তৈরি করা যায়নি'
        : 'Failed to generate document file'
    );
    return false;
  }
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function openSavedDocument(uri: string, mimeType = 'application/pdf'): Promise<boolean> {
  const opener = resolveNativeOpenDocument();
  if (!opener || !uri) return false;
  try {
    await opener({ uri, mimeType });
    return true;
  } catch {
    return false;
  }
}

export interface DownloadBinaryFileOptions {
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
  lang: LangMode;
  onNotify?: (msg: string) => void;
  onSaved?: (info: { filename: string; folder?: string; uri?: string; mimeType: string }) => void;
}

/**
 * Direct binary file download (real .pdf, etc.) on BOTH Android APK and Web:
 * - Android APK: passes base64 bytes to Capacitor saveDocument -> MediaStore Downloads/An-Nahda
 *   with a clickable "ডাউনলোড হয়েছে" system notification & toast.
 * - Web Browser: triggers standard Blob <a download> directly (no print dialog).
 */
export async function downloadBinaryFile(options: DownloadBinaryFileOptions): Promise<boolean> {
  const { bytes, filename, mimeType, lang, onNotify, onSaved } = options;
  try {
    const nativeSave = resolveNativeSaveDocument();
    if (nativeSave) {
      const contentBase64 = uint8ArrayToBase64(bytes);
      const res = await nativeSave({
        filename,
        contentBase64,
        mimeType,
      });
      const savedName = res?.filename || filename;
      const folder = res?.folder || 'Downloads/An-Nahda';
      onNotify?.(
        lang === 'bn'
          ? `ডাউনলোড হয়েছে (${folder}): ${savedName}`
          : `Downloaded (${folder}): ${savedName}`
      );
      onSaved?.({ filename: savedName, folder, uri: res?.uri, mimeType });
      return true;
    }

    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
      type: mimeType,
    });

    if (isNativeAndroidApp()) {
      const shared = tryShareTextFile({
        blob,
        filename,
        mimeType,
        title: filename,
        lang,
        onNotify,
        onShareFailed: () => {
          onNotify?.(
            lang === 'bn'
              ? 'এই অ্যাপে সরাসরি PDF সেভের ব্যবস্থা নেই — নতুন APK আপডেট দিন'
              : 'This app version cannot save PDFs directly — please update the APK'
          );
        },
      });
      if (shared) return true;
      onNotify?.(
        lang === 'bn'
          ? 'এই অ্যাপে সরাসরি PDF সেভের ব্যবস্থা নেই — নতুন APK আপডেট দিন'
          : 'This app version cannot save PDFs directly — please update the APK'
      );
      return false;
    }

    const url = URL.createObjectURL(blob);
    triggerAnchorDownload(url, filename);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    onNotify?.(
      lang === 'bn'
        ? `ডাউনলোড হয়েছে: ${filename}`
        : `Downloaded: ${filename}`
    );
    onSaved?.({ filename, mimeType });
    return true;
  } catch {
    onNotify?.(
      lang === 'bn'
        ? 'PDF ফাইল সেভ করা যায়নি — আবার চেষ্টা করুন'
        : 'Could not save the PDF file — please try again'
    );
    return false;
  }
}

/**
 * Generates a real single- or multi-page A4 Portrait .pdf file directly in
 * the client (zero print dialog!) using html2canvas-pro (Tailwind v4 oklch safe,
 * HarfBuzz-shaped Bengali text, exact color watermark) + jsPDF, then delivers
 * it via downloadBinaryFile to Downloads/An-Nahda (APK) or browser Downloads.
 */
export async function exportPrintablePdfFile(
  sourceEl: HTMLElement | null,
  title: string,
  lang: LangMode,
  onNotify?: (msg: string) => void,
  options?: {
    onSaved?: (info: { filename: string; folder?: string; uri?: string; mimeType: string }) => void;
    onProgress?: (current: number, total: number) => void;
  }
): Promise<boolean> {
  const target = resolvePrintableTarget(sourceEl);
  if (!target) {
    onNotify?.(
      lang === 'bn'
        ? 'PDF তৈরির মতো কোনো ডকুমেন্ট পাওয়া যায়নি'
        : 'No document content found for PDF'
    );
    return false;
  }

  onNotify?.(lang === 'bn' ? 'PDF তৈরি হচ্ছে...' : 'Generating PDF...');

  let stage: HTMLDivElement | null = null;
  try {
    warmPrintableLogo();
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    }

    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
      import('html2canvas-pro'),
      import('jspdf'),
    ]);

    const rawPages = Array.from(target.querySelectorAll<HTMLElement>('.print-sheet-page')).filter(
      (el) => !el.classList.contains('no-print')
    );
    const pageEls = rawPages.length > 0 ? rawPages : [target];

    // Offscreen fixed A4 portrait width (794px @ 96dpi ≈ 210mm) so Mobile, Web & APK match identically
    const A4_WIDTH_MM = 210;
    const A4_HEIGHT_MM = 297;
    const MARGIN_MM = 8;
    const PRINT_W_MM = A4_WIDTH_MM - MARGIN_MM * 2; // 194mm
    const PRINT_H_MM = A4_HEIGHT_MM - MARGIN_MM * 2; // 281mm
    const RENDER_PX_WIDTH = 794; // ~210mm at 96dpi
    const INNER_PX_WIDTH = 733; // ~194mm at 96dpi

    stage = document.createElement('div');
    stage.setAttribute('aria-hidden', 'true');
    stage.style.position = 'fixed';
    stage.style.left = '-10000px';
    stage.style.top = '0';
    stage.style.width = `${RENDER_PX_WIDTH}px`;
    stage.style.background = '#ffffff';
    stage.style.zIndex = '-1';
    stage.style.pointerEvents = 'none';
    document.body.appendChild(stage);

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    for (let i = 0; i < pageEls.length; i += 1) {
      const orig = pageEls[i];
      options?.onProgress?.(i + 1, pageEls.length);

      stage.innerHTML = '';
      const clone = orig.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.no-print').forEach((el) => el.remove());
      stripScrollAndModalConstraints(clone);
      inlinePrintableImages(orig, clone);

      clone.style.width = `${INNER_PX_WIDTH}px`;
      clone.style.maxWidth = `${INNER_PX_WIDTH}px`;
      clone.style.margin = '0 auto';
      clone.style.boxShadow = 'none';
      clone.style.backgroundColor = '#ffffff';
      const isMarksheet = clone.classList.contains('marksheet-sheet');
      if (isMarksheet) {
        // Fill exact A4 printable aspect ratio (194:281) cleanly with signatures anchored at bottom
        const targetMinH = Math.round((INNER_PX_WIDTH * PRINT_H_MM) / PRINT_W_MM);
        clone.style.minHeight = `${targetMinH}px`;
        clone.style.display = 'flex';
        clone.style.flexDirection = 'column';
        const innerFrame = clone.querySelector<HTMLElement>('.marksheet-inner-frame');
        if (innerFrame) {
          innerFrame.style.flex = '1 1 auto';
          innerFrame.style.display = 'flex';
          innerFrame.style.flexDirection = 'column';
        }
        const sigFooter = clone.querySelector<HTMLElement>('.marksheet-signature-footer');
        if (sigFooter) {
          sigFooter.style.marginTop = 'auto';
        }
        const wm = clone.querySelector<HTMLElement>('.marksheet-watermark');
        if (wm) {
          wm.style.width = '62%';
          wm.style.maxWidth = '460px';
          wm.style.maxHeight = '98%';
          wm.style.opacity = '0.22';
          wm.style.filter = 'none';
          wm.style.mixBlendMode = 'normal';
        }
      }

      const wrapper = document.createElement('div');
      wrapper.style.width = `${INNER_PX_WIDTH}px`;
      wrapper.style.background = '#ffffff';
      wrapper.appendChild(clone);
      stage.appendChild(wrapper);

      // Give decoded images a tick before rasterizing
      await Promise.all(
        Array.from(wrapper.querySelectorAll('img')).map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((resolve) => {
                img.onload = resolve;
                img.onerror = resolve;
                setTimeout(resolve, 1000);
              })
        )
      );

      const canvas = await html2canvas(wrapper, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
        width: INNER_PX_WIDTH,
        windowWidth: RENDER_PX_WIDTH,
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.94);
      const canvasRatio = canvas.height / canvas.width;
      let drawW = PRINT_W_MM;
      let drawH = drawW * canvasRatio;
      if (drawH > PRINT_H_MM) {
        drawH = PRINT_H_MM;
        drawW = drawH / canvasRatio;
      }
      const x = MARGIN_MM + (PRINT_W_MM - drawW) / 2;
      const y = MARGIN_MM;

      if (i > 0) pdf.addPage('a4', 'portrait');
      pdf.addImage(imgData, 'JPEG', x, y, drawW, drawH, undefined, 'FAST');
    }

    const pdfArrayBuffer = pdf.output('arraybuffer');
    const pdfBytes = new Uint8Array(pdfArrayBuffer);
    const filename = `${sanitizeFilename(title)}_${todayLocalDateKey()}.pdf`;
    return await downloadBinaryFile({
      bytes: pdfBytes,
      filename,
      mimeType: 'application/pdf',
      lang,
      onNotify,
      onSaved: options?.onSaved,
    });
  } catch (err) {
    console.error('[exportPrintablePdfFile]', err);
    onNotify?.(
      lang === 'bn'
        ? 'PDF তৈরি করা যায়নি — আবার চেষ্টা করুন'
        : 'Failed to generate PDF — please try again'
    );
    return false;
  } finally {
    if (stage && stage.parentNode) {
      stage.parentNode.removeChild(stage);
    }
  }
}

export function exportPrintableHtmlFile(
  sourceEl: HTMLElement | null,
  title: string,
  lang: LangMode,
  onNotify?: (msg: string) => void
): boolean {
  const target = resolvePrintableTarget(sourceEl);

  if (!target) {
    onNotify?.(
      lang === 'bn'
        ? 'ডাউনলোড করার মতো কোনো ডকুমেন্ট পাওয়া যায়নি'
        : 'No printable document content found'
    );
    return false;
  }

  try {
    const html = buildStandalonePrintableHtml(target, title, {
      includeToolbar: true,
      autoPrint: true,
    });
    const filename = `${sanitizeFilename(title)}_${todayLocalDateKey()}.html`;
    return downloadTextFile({
      content: html,
      filename,
      mimeType: 'text/html',
      lang,
      onNotify,
      printFallbackTitle: title,
      printFallbackTarget: target,
    });
  } catch {
    onNotify?.(
      lang === 'bn'
        ? 'ডকুমেন্ট ফাইল তৈরি করা যায়নি'
        : 'Failed to generate printable document'
    );
    return false;
  }
}

function cleanupPrintMarker(): void {
  if (typeof document === 'undefined') return;
  document.body.classList.remove('has-active-print-target');
  document.querySelectorAll('[data-print-active="true"]').forEach((el) => {
    el.removeAttribute('data-print-active');
  });
  document.querySelectorAll('[data-print-ancestor="true"]').forEach((el) => {
    el.removeAttribute('data-print-ancestor');
  });
}

function markActivePrintTarget(activeEl?: HTMLElement | null): void {
  if (typeof document === 'undefined' || !activeEl) return;
  hydrateDomPrintLogos(activeEl);
  cleanupPrintMarker();
  activeEl.setAttribute('data-print-active', 'true');
  let parent = activeEl.parentElement;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    parent.setAttribute('data-print-ancestor', 'true');
    parent = parent.parentElement;
  }
  document.body.classList.add('has-active-print-target');
}

export function triggerSmartPrint(options: SmartPrintOptions): void {
  const { targetElement, title, lang, onNotify, forceDownloadHtml } = options;

  warmPrintableLogo();

  const activeEl = resolvePrintableTarget(targetElement);

  if (forceDownloadHtml) {
    exportPrintableHtmlFile(activeEl, title, lang, onNotify);
    return;
  }

  if (!activeEl) {
    onNotify?.(
      lang === 'bn'
        ? 'প্রিন্ট করার মতো কোনো ডকুমেন্ট পাওয়া যায়নি'
        : 'No printable document content found'
    );
    return;
  }

  // Last-resort fallback: hand over a standalone HTML file (native save,
  // OS share sheet, or browser download) so the tap always produces
  // something the user can open, print or save as PDF.
  const exportFileFallback = () => {
    cleanupPrintMarker();
    exportPrintableHtmlFile(activeEl, title, lang, onNotify);
  };

  hydrateDomPrintLogos(activeEl);

  if (activeEl) {
    markActivePrintTarget(activeEl);
    window.addEventListener('afterprint', cleanupPrintMarker, { once: true });
  }

  // Native Android print: Capacitor plugin (APK) or legacy WebView bridge.
  // window.print() is a no-op inside Android WebView, so the APK must go
  // through PrintManager, which opens the system print / Save-as-PDF screen.
  const nativePrintHtml = resolveNativePrintHtml();
  const nativePrint = resolveNativePrint();

  const runLiveNativePrintFallback = () => {
    const started = tryNativePrintFallback({
      title,
      target: activeEl,
      lang,
      onNotify,
      onFailed: exportFileFallback,
    });
    if (!started) {
      exportFileFallback();
      return;
    }
    setTimeout(cleanupPrintMarker, 20000);
  };

  if (nativePrintHtml) {
    try {
      const standaloneHtml = buildStandalonePrintableHtml(activeEl, title, {
        includeToolbar: false,
        autoPrint: false,
      });
      // The native print WebView can stall without ever resolving (large
      // HTML / image load inside the APK) — never leave the tap silent:
      // after 8s fall back to printing the live page, then to a file.
      let settled = false;
      const stallTimer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        runLiveNativePrintFallback();
      }, 8000);
      void nativePrintHtml({ html: standaloneHtml, title })
        .then(() => {
          if (settled) return;
          settled = true;
          window.clearTimeout(stallTimer);
          setTimeout(cleanupPrintMarker, 20000);
        })
        .catch(() => {
          if (settled) return;
          settled = true;
          window.clearTimeout(stallTimer);
          runLiveNativePrintFallback();
        });
      return;
    } catch {
      runLiveNativePrintFallback();
      return;
    }
  }

  if (nativePrint) {
    runLiveNativePrintFallback();
    return;
  }

  // Inside the Android app/WebView without a native print bridge,
  // window.print() silently does nothing — go straight to the
  // standalone-file share/save fallback instead of faking a dialog.
  if (isNativeAndroidApp()) {
    exportFileFallback();
    return;
  }

  // Web / mobile browser: open the browser print screen directly.
  // Do NOT second-guess with a timer: on mobile Chrome window.print()
  // returns immediately while the print preview is still opening and
  // beforeprint may not have fired yet.
  const previousTitle = document.title;
  document.title = title;
  const restoreTitle = () => {
    document.title = previousTitle;
  };
  window.addEventListener('afterprint', restoreTitle, { once: true });
  const runBrowserPrint = () => {
    try {
      window.print();
      onNotify?.(
        lang === 'bn'
          ? "প্রিন্ট পর্দা খোলা হয়েছে — PDF সেভ করতে ‘Save as PDF’ নির্বাচন করুন।"
          : "Print dialog opened — choose 'Save as PDF' to download."
      );
    } catch {
      window.removeEventListener('afterprint', restoreTitle);
      restoreTitle();
      // Print screen unavailable: deliver the standalone file instead.
      exportFileFallback();
    }
  };
  const fontsReady =
    typeof document !== 'undefined' &&
    'fonts' in document &&
    document.fonts &&
    typeof document.fonts.ready?.then === 'function'
      ? document.fonts.ready
      : null;
  if (fontsReady) {
    let printed = false;
    const printOnce = () => {
      if (printed) return;
      printed = true;
      runBrowserPrint();
    };
    const fallbackTimer = window.setTimeout(printOnce, 250);
    void fontsReady
      .then(() => {
        window.clearTimeout(fallbackTimer);
        printOnce();
      })
      .catch(() => {
        window.clearTimeout(fallbackTimer);
        printOnce();
      });
  } else {
    runBrowserPrint();
  }
  setTimeout(() => {
    restoreTitle();
    cleanupPrintMarker();
  }, 12000);
}

type NativePrintFn = (title: string) => Promise<unknown> | void;
type NativePrintHtmlFn = (options: { html: string; title: string }) => Promise<unknown>;

type NativeSaveDocumentResult = {
  saved?: boolean;
  filename?: string;
  folder?: string;
  uri?: string;
  mimeType?: string;
};

type NativeSaveDocumentFn = (options: {
  filename: string;
  content?: string;
  contentBase64?: string;
  mimeType: string;
}) => Promise<NativeSaveDocumentResult>;

type NativeOpenDocumentFn = (options: {
  uri: string;
  mimeType?: string;
}) => Promise<{ opened?: boolean }>;

function resolveNativePrintHtml(): NativePrintHtmlFn | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    Capacitor?: {
      Plugins?: {
        AnNahdaGoogleAuth?: {
          printHtml?: NativePrintHtmlFn;
        };
      };
    };
  };
  const pluginPrintHtml = w.Capacitor?.Plugins?.AnNahdaGoogleAuth?.printHtml;
  return typeof pluginPrintHtml === 'function'
    ? (options) => w.Capacitor!.Plugins!.AnNahdaGoogleAuth!.printHtml!(options)
    : null;
}

function resolveNativePrint(): NativePrintFn | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AndroidPrint?: { printPage?: (jobTitle?: string) => void };
    Capacitor?: {
      Plugins?: {
        AnNahdaGoogleAuth?: {
          printPage?: (options: { title: string }) => Promise<unknown>;
        };
      };
    };
  };
  const pluginPrint = w.Capacitor?.Plugins?.AnNahdaGoogleAuth?.printPage;
  if (typeof pluginPrint === 'function') {
    return (title) => w.Capacitor!.Plugins!.AnNahdaGoogleAuth!.printPage!({ title });
  }
  const bridgePrint = w.AndroidPrint?.printPage;
  if (typeof bridgePrint === 'function') {
    return (title) => w.AndroidPrint!.printPage!(title);
  }
  return null;
}

function resolveNativeSaveDocument(): NativeSaveDocumentFn | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    Capacitor?: {
      Plugins?: {
        AnNahdaGoogleAuth?: {
          saveDocument?: NativeSaveDocumentFn;
        };
      };
    };
  };
  const pluginSave = w.Capacitor?.Plugins?.AnNahdaGoogleAuth?.saveDocument;
  if (typeof pluginSave === 'function') {
    return (options) => w.Capacitor!.Plugins!.AnNahdaGoogleAuth!.saveDocument!(options);
  }
  return null;
}

function resolveNativeOpenDocument(): NativeOpenDocumentFn | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    Capacitor?: {
      Plugins?: {
        AnNahdaGoogleAuth?: {
          openDocument?: NativeOpenDocumentFn;
        };
      };
    };
  };
  const pluginOpen = w.Capacitor?.Plugins?.AnNahdaGoogleAuth?.openDocument;
  if (typeof pluginOpen === 'function') {
    return (options) => w.Capacitor!.Plugins!.AnNahdaGoogleAuth!.openDocument!(options);
  }
  return null;
}
