import { useEffect, useRef } from 'react';

interface BackLayerEntry {
  id: string;
  onBack: () => void;
}

export interface NavHistoryEntry<
  TTab extends string = string,
  TSettings extends string = string
> {
  id: number;
  tab: TTab;
  filterClassId: string;
  filterMissingDocId: string;
  settingsSection?: TSettings;
  scrollY: number;
  ts: number;
}

const backStack: BackLayerEntry[] = [];
const backStackListeners = new Set<() => void>();
let gestureGuardArmed = false;
let pendingScrollCleanup: (() => void) | null = null;
let lastTappedEl: HTMLElement | null = null;
let lastTappedAt = 0;

/**
 * Returns the button/link/card/row the user most recently tapped or clicked
 * (within the last 1.5s), falling back to document.activeElement. This works
 * reliably on mobile touch WebViews where tapping a button does not focus it.
 */
export function getLastInteractionElement(): HTMLElement | null {
  if (
    lastTappedEl &&
    lastTappedEl.isConnected &&
    Date.now() - lastTappedAt <= 1500
  ) {
    return lastTappedEl;
  }
  if (
    typeof document !== 'undefined' &&
    typeof HTMLElement !== 'undefined' &&
    document.activeElement instanceof HTMLElement
  ) {
    if (
      document.activeElement !== document.body &&
      document.activeElement !== document.documentElement
    ) {
      return document.activeElement;
    }
  }
  return null;
}

function notifyBackStackListeners(): void {
  backStackListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeBackStack(listener: () => void): () => void {
  backStackListeners.add(listener);
  return () => {
    backStackListeners.delete(listener);
  };
}

export function getBackStackDepth(): number {
  return backStack.length;
}

export function getBackStackIds(): string[] {
  return backStack.map((item) => item.id);
}

export function clearBackStackForTests(): void {
  backStack.length = 0;
  gestureGuardArmed = false;
  lastTappedEl = null;
  lastTappedAt = 0;
  pendingScrollCleanup?.();
  pendingScrollCleanup = null;
  notifyBackStackListeners();
}

export function popTopBackLayer(): boolean {
  const top = backStack[backStack.length - 1];
  if (!top) return false;
  try {
    top.onBack();
  } catch {
    // ignore callback errors
  }
  return true;
}

export function ensureBackHistoryGuard(
  stateTag = 'annahdaLayer',
  fromUserGesture = false
): void {
  if (typeof window === 'undefined') return;
  try {
    window.history.pushState(
      { annahdaGuard: true, tag: stateTag, ts: Date.now() },
      ''
    );
    if (fromUserGesture) {
      gestureGuardArmed = true;
    }
  } catch {
    // ignore history errors inside restricted frames
  }
}

export function markBackGuardArmed(): void {
  gestureGuardArmed = true;
}

export function markBackGuardConsumed(): void {
  gestureGuardArmed = false;
}

/**
 * Installs a user-gesture-blessed history guard listener so modern Android
 * Chrome / WebView never skips mount-time pushState entries ("history
 * manipulation intervention").
 */
export function installGestureHistoryGuard(
  getTag: () => string = () => 'gestureGuard'
): () => void {
  if (typeof window === 'undefined') return () => {};

  const onInteraction = (ev: Event) => {
    const target = ev.target;
    if (typeof HTMLElement !== 'undefined' && target instanceof HTMLElement) {
      const interactive = target.closest(
        'button, a, [role="button"], tr.cursor-pointer, [data-back-origin]'
      );
      lastTappedEl = interactive instanceof HTMLElement ? interactive : target;
      lastTappedAt = Date.now();
    }
    if (gestureGuardArmed) return;
    try {
      const state = window.history.state as { annahdaGuard?: boolean } | null;
      if (state?.annahdaGuard) {
        gestureGuardArmed = true;
        return;
      }
      window.history.pushState(
        { annahdaGuard: true, tag: getTag(), ts: Date.now(), gesture: true },
        ''
      );
      gestureGuardArmed = true;
    } catch {
      // ignore restricted history environments
    }
  };

  window.addEventListener('pointerdown', onInteraction, { passive: true, capture: true });
  window.addEventListener('click', onInteraction, { passive: true, capture: true });
  window.addEventListener('keydown', onInteraction, { passive: true, capture: true });

  return () => {
    window.removeEventListener('pointerdown', onInteraction, { capture: true });
    window.removeEventListener('click', onInteraction, { capture: true });
    window.removeEventListener('keydown', onInteraction, { capture: true });
  };
}

/**
 * Restores exact scroll position (and optionally focuses/reveals the origin button)
 * when stepping back, retrying across async React layout frames while cancelling
 * immediately if the user starts scrolling manually.
 */
export function restoreScrollAndOrigin(
  scrollY: number,
  originEl?: HTMLElement | null
): () => void {
  pendingScrollCleanup?.();

  if (typeof window === 'undefined') return () => {};

  const targetY = Number.isFinite(scrollY) ? Math.max(0, Math.round(scrollY)) : 0;
  let cancelled = false;
  const timers: number[] = [];
  const rafs: number[] = [];

  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    timers.forEach((id) => window.clearTimeout(id));
    rafs.forEach((id) => {
      if (typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(id);
      }
    });
    window.removeEventListener('wheel', cancel);
    window.removeEventListener('touchmove', cancel);
    window.removeEventListener('pointerdown', cancel);
    if (pendingScrollCleanup === cancel) {
      pendingScrollCleanup = null;
    }
  };

  const applyScroll = (focusOrigin: boolean) => {
    if (cancelled) return;
    try {
      window.scrollTo({ top: targetY, behavior: 'auto' });
    } catch {
      try {
        window.scrollTo(0, targetY);
      } catch {
        // ignore
      }
    }

    if (focusOrigin && originEl && originEl.isConnected) {
      try {
        originEl.focus({ preventScroll: true });
      } catch {
        try {
          originEl.focus();
        } catch {
          // ignore
        }
      }
      if (typeof originEl.getBoundingClientRect === 'function') {
        const rect = originEl.getBoundingClientRect();
        const vh = window.innerHeight || 0;
        const outsideViewport = vh > 0 && (rect.bottom < 0 || rect.top > vh);
        if (outsideViewport && typeof originEl.scrollIntoView === 'function') {
          try {
            originEl.scrollIntoView({ block: 'center', behavior: 'auto' });
          } catch {
            // ignore
          }
        }
      }
    }
  };

  pendingScrollCleanup = cancel;
  window.addEventListener('wheel', cancel, { passive: true, once: true });
  window.addEventListener('touchmove', cancel, { passive: true, once: true });
  window.addEventListener('pointerdown', cancel, { passive: true, once: true });

  applyScroll(false);

  if (typeof window.requestAnimationFrame === 'function') {
    const r1 = window.requestAnimationFrame(() => {
      applyScroll(false);
      const r2 = window.requestAnimationFrame(() => {
        applyScroll(true);
      });
      rafs.push(r2);
    });
    rafs.push(r1);
  } else {
    applyScroll(true);
  }

  timers.push(window.setTimeout(() => applyScroll(true), 80));
  timers.push(
    window.setTimeout(() => {
      applyScroll(true);
      cancel();
    }, 220)
  );

  return cancel;
}

/**
 * Registers an open modal / document preview / drawer / drill-down on the global Back stack.
 * Hardware Back button, browser Back, and Escape-style flows close the topmost layer first.
 */
export function useBackLayer(
  isOpen: boolean,
  id: string,
  onClose: () => void
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    const entry: BackLayerEntry = {
      id,
      onBack: () => onCloseRef.current(),
    };

    const existingIdx = backStack.findIndex((item) => item.id === id);
    if (existingIdx >= 0) {
      backStack.splice(existingIdx, 1);
    }
    backStack.push(entry);
    notifyBackStackListeners();
    ensureBackHistoryGuard(id);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const top = backStack[backStack.length - 1];
        if (top && top.id === id) {
          e.preventDefault();
          top.onBack();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      const idx = backStack.indexOf(entry);
      if (idx >= 0) {
        backStack.splice(idx, 1);
        notifyBackStackListeners();
      }
    };
  }, [isOpen, id]);
}
