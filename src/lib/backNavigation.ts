import { useEffect, useRef } from 'react';

interface BackLayerEntry {
  id: string;
  onBack: () => void;
}

const backStack: BackLayerEntry[] = [];

export function getBackStackDepth(): number {
  return backStack.length;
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

export function ensureBackHistoryGuard(stateTag = 'annahdaLayer'): void {
  if (typeof window === 'undefined') return;
  try {
    window.history.pushState({ annahdaGuard: true, tag: stateTag, ts: Date.now() }, '');
  } catch {
    // ignore history errors inside restricted frames
  }
}

/**
 * Registers an open modal / document preview / drawer on the global Back stack.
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
      }
    };
  }, [isOpen, id]);
}
