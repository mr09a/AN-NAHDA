// Universal Print + Mobile WebView / APK Printable HTML & PDF Export Helper
import type { LangMode } from '../types/madrasa';
import { escapeHtml, sanitizeStylesheetUrl, stripUnsafeDomNodes } from './security';

export interface SmartPrintOptions {
  /** CSS selector or HTMLElement to capture for standalone printable export fallback */
  targetElement?: HTMLElement | null;
  /** Document title shown in print/save header and downloaded filename */
  title: string;
  lang: LangMode;
  onNotify?: (msg: string) => void;
  /** Force standalone printable HTML export directly (instead of attempting window.print first) */
  forceDownloadHtml?: boolean;
}

function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'annahda_document'
  );
}

function buildStandalonePrintableHtml(sourceEl: HTMLElement, title: string): string {
  const clone = sourceEl.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.no-print').forEach((el) => el.remove());
  stripUnsafeDomNodes(clone);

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
        return inlinedRules ? `${linkTag}\n<style>${inlinedRules}</style>` : linkTag;
      }
      const cssText = (node.textContent || '').replace(/<\/style/gi, '<\\/style');
      return `<style>${cssText}</style>`;
    })
    .filter(Boolean)
    .join('\n');

  const safeTitle = escapeHtml(title.slice(0, 140));

  return `<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet" />
  ${styleTags}
  <style>
    body {
      background: #f8fafc !important;
      color: #0f172a !important;
      font-family: "Hind Siliguri", system-ui, sans-serif;
      margin: 0;
      padding: 16px;
    }
    .ah-export-toolbar {
      max-width: 820px;
      margin: 0 auto 14px auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background: #092C44;
      color: #ffffff;
      padding: 10px 16px;
      border-radius: 12px;
      font-size: 13px;
    }
    .ah-export-btn {
      background: #E5A913;
      color: #092C44;
      border: none;
      border-radius: 8px;
      padding: 7px 14px;
      font-weight: 700;
      font-size: 12px;
      cursor: pointer;
    }
    .ah-sheet-wrap {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid #cbd5e1;
    }
    @media print {
      body {
        background: #ffffff !important;
        padding: 0 !important;
      }
      .ah-export-toolbar {
        display: none !important;
      }
      .ah-sheet-wrap {
        border: none !important;
        max-width: 100% !important;
      }
    }
  </style>
</head>
<body>
  <div class="ah-export-toolbar">
    <span><strong>${safeTitle}</strong></span>
    <button class="ah-export-btn" onclick="window.print()">প্রিন্ট / PDF সেভ করুন</button>
  </div>
  <div class="ah-sheet-wrap">
    ${clone.outerHTML}
  </div>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () {
        try { window.print(); } catch (e) {}
      }, 250);
    });
  </script>
</body>
</html>`;
}

export function exportPrintableHtmlFile(
  sourceEl: HTMLElement | null,
  title: string,
  lang: LangMode,
  onNotify?: (msg: string) => void
): boolean {
  const target =
    sourceEl ||
    (document.querySelector('.print-modal-sheet') as HTMLElement | null) ||
    (document.querySelector('.print-clean-container') as HTMLElement | null) ||
    (document.querySelector('main') as HTMLElement | null);

  if (!target) {
    onNotify?.(
      lang === 'bn'
        ? 'প্রিন্ট করার মতো কোনো ডকুমেন্ট পাওয়া যায়নি'
        : 'No printable document content found'
    );
    return false;
  }

  try {
    const html = buildStandalonePrintableHtml(target, title);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sanitizeFilename(title)}_${new Date().toISOString().slice(0, 10)}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    onNotify?.(
      lang === 'bn'
        ? 'প্রিন্ট / PDF ফাইল ডাউনলোড হয়েছে — Chrome বা Files অ্যাপে খুলে প্রিন্ট / Save as PDF করুন'
        : 'Printable document saved (.html) — open in Chrome or Files to Print / Save as PDF'
    );
    return true;
  } catch {
    onNotify?.(
      lang === 'bn'
        ? 'ডকুমেন্ট ফাইল তৈরি করা যায়নি'
        : 'Failed to generate printable document'
    );
    return false;
  }
}

export function triggerSmartPrint(options: SmartPrintOptions): void {
  const { targetElement, title, lang, onNotify, forceDownloadHtml } = options;

  if (forceDownloadHtml) {
    exportPrintableHtmlFile(targetElement || null, title, lang, onNotify);
    return;
  }

  // Native Android WebView bridge (supported in newly built APKs)
  const androidBridge = (
    window as unknown as {
      AndroidPrint?: { printPage?: (jobTitle?: string) => void };
    }
  ).AndroidPrint;

  if (androidBridge?.printPage) {
    try {
      androidBridge.printPage(title);
      return;
    } catch {
      // fall through to standard/fallback paths
    }
  }

  const activeEl = targetElement || null;
  const cleanupPrintMarker = () => {
    document.body.classList.remove('has-active-print-target');
    if (activeEl) activeEl.removeAttribute('data-print-active');
  };

  if (activeEl) {
    document.querySelectorAll('[data-print-active="true"]').forEach((el) => {
      el.removeAttribute('data-print-active');
    });
    activeEl.setAttribute('data-print-active', 'true');
    document.body.classList.add('has-active-print-target');
    window.addEventListener('afterprint', cleanupPrintMarker, { once: true });
  }

  let beforePrintFired = false;
  const onBeforePrint = () => {
    beforePrintFired = true;
  };
  window.addEventListener('beforeprint', onBeforePrint, { once: true });

  const startedAt = performance.now();
  try {
    window.print();
  } catch {
    window.removeEventListener('beforeprint', onBeforePrint);
    cleanupPrintMarker();
    exportPrintableHtmlFile(targetElement || null, title, lang, onNotify);
    return;
  }
  const elapsed = performance.now() - startedAt;

  // On desktop & real mobile Chrome, window.print() blocks JS or fires 'beforeprint'.
  // Inside embedded WebViews where window.print() is a silent no-op, elapsed < 120ms and beforePrintFired stays false.
  setTimeout(() => {
    window.removeEventListener('beforeprint', onBeforePrint);
    if (!beforePrintFired && elapsed < 120) {
      cleanupPrintMarker();
      exportPrintableHtmlFile(targetElement || null, title, lang, onNotify);
    } else if (!beforePrintFired) {
      cleanupPrintMarker();
    }
  }, 450);
  setTimeout(cleanupPrintMarker, 3000);
}
